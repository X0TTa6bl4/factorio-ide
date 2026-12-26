import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { startServer } from '/workspace/ui/tests/server.mjs';
const require = createRequire('/opt/ui-check/package.json');
const { chromium } = require('playwright');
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

const results = {};
const server = await startServer();
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const page = await browser.newPage();

await page.goto(`${base}/ui/compact.html`);
await page.waitForFunction(() => document.documentElement.dataset.uiReady === 'true');
const t0 = (await page.locator('[data-demo-tick]').first().innerText()).trim();
await page.evaluate(() => {
  document.querySelector('[data-compact-toolbar] [aria-label="Шаг вперёд"]')?.focus();
  document.querySelector('.fl-editor textarea')?.focus();
});
await page.keyboard.press('Enter');
await page.keyboard.press('Space');
const t1 = (await page.locator('[data-demo-tick]').first().innerText()).trim();
results.KEY_LEAK = t0 === t1 ? 'ok' : `${t0}->${t1}`;

const frag = (await readFile('/workspace/ui/components/compact-toolbar.html', 'utf8')).split('<div class="fl-compact-gallery"')[0].trim();
const mod = `
import { mountWidgets } from '/ui/scripts/widgets.js';
import { mountSimulationToolbar } from '/ui/scripts/simulation-toolbar.js';
const initial = ${JSON.stringify(P)};
const host = document.getElementById('host');
mountWidgets(host);
const mounted = mountSimulationToolbar(host.querySelector('[data-compact-toolbar]'), initial, async () => ({ ok: true }));
window.__api = {
  root: host.querySelector('[data-compact-toolbar]'),
  update: (m) => mounted.update(m),
  speedBtn: () => window.__api.root.querySelector('[data-value-only] button'),
};
`;
const html = `<!doctype html><html><head><link rel="stylesheet" href="/ui/styles/tokens.css"><link rel="stylesheet" href="/ui/styles/components.css"><link rel="stylesheet" href="/ui/styles/compact.css"></head><body><div id="host">${frag}</div><script type="module">${mod}</script></body></html>`;
await page.route('**/tb.html', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: html }));
await page.goto(`${base}/tb.html`);
await page.waitForFunction(() => window.__api);
await page.evaluate(() => window.__api.speedBtn().focus());
await page.evaluate((m) => window.__api.update(m), { ...P, version: 2, playback: 'playing', tick: 10 });
results.FOCUS_PLAY = (await page.evaluate(() => document.activeElement === window.__api.speedBtn())) ? 'ok' : 'moved';

await page.evaluate(() => {
  const ext = document.createElement('button');
  ext.id = 'external-focus';
  document.body.append(ext);
  ext.focus();
});
await page.evaluate((m) => window.__api.update(m), { ...P, version: 3, analysis: 'pending' });
results.FOCUS_OUTSIDE_BUTTON = (await page.evaluate(() => document.activeElement.id)) === 'external-focus' ? 'ok' : 'stole';

await page.goto(`${base}/tb.html`);
await page.waitForFunction(() => window.__api);
await page.evaluate(() => {
  (window.__api.root.querySelector('[data-demo-step]') || window.__api.root.querySelector('[aria-label="Шаг вперёд"]'))?.focus();
  const note = document.createElement('p');
  note.id = 'outside-text';
  note.textContent = 'вне пульта';
  document.body.prepend(note);
});
await page.click('#outside-text');
await page.evaluate((m) => window.__api.update(m), { ...P, version: 4, analysis: 'pending' });
results.FOCUS_OUTSIDE_TEXT = await page.evaluate(() => {
  const ae = document.activeElement;
  return ae === document.body || ae === document.documentElement ? 'ok' : ae.id || ae.getAttribute('aria-label');
});

results.SESSION = await page.evaluate(async () => {
  const { mountSimulationToolbar } = await import('/ui/scripts/simulation-toolbar.js');
  const { mountWidgets } = await import('/ui/scripts/widgets.js');
  const host = document.createElement('div');
  host.innerHTML = document.getElementById('host').innerHTML;
  mountWidgets(host);
  const root = host.querySelector('[data-compact-toolbar]');
  const tick = root.querySelector('[data-demo-tick]');
  const before = tick?.textContent;
  try {
    mountSimulationToolbar(root, {
      sessionId: 'not-a-uuid', version: 1, analysis: 'ready', playback: 'paused', tick: 10, failedTick: null, canBack: true, speed: 10,
    }, async () => ({}));
    return 'mounted';
  } catch (e) {
    const unchanged = tick?.textContent === before;
    return unchanged && e?.name === 'TypeError' ? 'ok' : `${e?.name}:${unchanged}`;
  }
});

console.log(JSON.stringify(results, null, 2));
await browser.close();
server.close();