import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { startServer } from '/workspace/ui/tests/server.mjs';

const require = createRequire('/opt/ui-check/package.json');
const { chromium } = require('playwright');
const uiRoot = '/workspace/ui';
const HARNESS = '/ui/tests/__toolbar-harness.html';
const P = {
  sessionId: '00000000-0000-4000-8000-000000000001',
  version: 1,
  analysis: 'ready',
  playback: 'paused',
  tick: 10,
  failedTick: null,
  canBack: true,
  speed: 10,
};

let liveFragment = await readFile(path.join(uiRoot, 'components/compact-toolbar.html'), 'utf8');
const cut = liveFragment.indexOf('<div class="fl-compact-gallery"');
liveFragment = (cut >= 0 ? liveFragment.slice(0, cut) : liveFragment).trim();

function harnessScript({ initial, handlerBody }) {
  return `
import { mountWidgets } from '/ui/scripts/widgets.js';
import { mountSimulationToolbar } from '/ui/scripts/simulation-toolbar.js';
const initial = ${JSON.stringify(initial)};
const host = document.getElementById('host');
mountWidgets(host);
const commands = [];
let mounted;
try {
  mounted = mountSimulationToolbar(host.querySelector('[data-compact-toolbar]'), initial, async (command) => {
    commands.push(structuredClone(command));
    ${handlerBody}
  });
} catch (error) {
  window.__mountError = error;
  window.__toolbarReady = 'mount-error';
}
const root = host.querySelector('[data-compact-toolbar]');
if (mounted) {
  window.__api = {
    commands,
    toolbar: mounted,
    root,
    button: (label) => [...root.querySelectorAll('button')].find((node) => node.getAttribute('aria-label') === label) ?? null,
    activeId: () => document.activeElement?.id ?? document.activeElement?.getAttribute('aria-label') ?? '',
  };
  window.__toolbarReady = 'ok';
}
`;
}

function buildPageHtml(toolbarHtml, moduleBody) {
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<link rel="stylesheet" href="/ui/styles/tokens.css">
<link rel="stylesheet" href="/ui/styles/components.css">
<link rel="stylesheet" href="/ui/styles/compact.css">
</head><body><div id="host">${toolbarHtml}</div>
<script type="module">${moduleBody}</script></body></html>`;
}

async function openHarness(page, base, html) {
  await page.route(`**${HARNESS}`, async (route) => {
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
  });
  await page.goto(`${base}${HARNESS}`);
  await page.waitForFunction(() => window.__toolbarReady === 'ok', undefined, { timeout: 15000 });
}

async function stepEnterCheck(page, label) {
  await page.evaluate(() => window.__api.button('Шаг вперёд').focus());
  const pre = await page.evaluate(() => ({
    active: window.__api.activeId(),
    kb: window.__api.root.dataset.simulationToolbarKb ?? '',
  }));
  await page.keyboard.press('Enter');
  const post = await page.evaluate(() => {
    const stepBtn = window.__api.button('Шаг вперёд');
    const ae = document.activeElement;
    return {
      active: window.__api.activeId(),
      commands: JSON.stringify(window.__api.commands),
      stepDisabled: stepBtn?.disabled ?? null,
      aeTag: ae?.tagName ?? '',
      aeIsStep: ae === stepBtn,
    };
  });
  console.log(label, { pre, post });
}

const server = await startServer();
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${base}/ui/`);
await page.evaluate(async (origin) => {
  await import(`${origin}/ui/scripts/simulation-toolbar.js`);
}, base);

const html = buildPageHtml(liveFragment, harnessScript({ initial: P, handlerBody: 'return { ok: true };' }));
await openHarness(page, base, html);
await stepEnterCheck(page, 'post-probe');

await browser.close();
server.close();