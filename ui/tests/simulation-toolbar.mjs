import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.mjs';

const require = createRequire('/opt/ui-check/package.json');
const { chromium } = require('playwright');
const uiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const controlsOnly = process.argv.includes('--controls');
const HARNESS = '/ui/tests/__toolbar-harness.html';

/** @type {typeof import('../scripts/simulation-toolbar.js')} */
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

let liveFragment = '';

async function loadFragment() {
  if (liveFragment) return liveFragment;
  const full = await readFile(path.join(uiRoot, 'components/compact-toolbar.html'), 'utf8');
  const cut = full.indexOf('<div class="fl-compact-gallery"');
  liveFragment = (cut >= 0 ? full.slice(0, cut) : full).trim();
  return liveFragment;
}

function buildPageHtml(toolbarHtml, moduleBody) {
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<link rel="stylesheet" href="/ui/styles/tokens.css">
<link rel="stylesheet" href="/ui/styles/components.css">
<link rel="stylesheet" href="/ui/styles/compact.css">
</head><body><div id="host">${toolbarHtml}</div>
<script type="module">${moduleBody}</script></body></html>`;
}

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
    tickText: () => root.querySelector('[data-demo-tick]')?.textContent?.trim() ?? '',
    rootText: () => host.textContent,
    button: (label) => [...root.querySelectorAll('button')].find((node) => node.getAttribute('aria-label') === label) ?? null,
    isDisabled: (label) => window.__api.button(label)?.disabled ?? true,
    ariaPressed: (label) => window.__api.button(label)?.getAttribute('aria-pressed'),
    speedValue: () => root.querySelector('[data-select-value]')?.value ?? '',
    speedLabel: () => root.querySelector('.fl-selectbox__value')?.textContent?.trim() ?? '',
    selectSpeed: () => root.querySelector('[data-value-only] button'),
    reasonText: () => root.querySelector('[data-toolbar-reason]')?.textContent?.trim() ?? '',
    tickDataText: () => root.querySelector('[data-toolbar-tick-data]')?.textContent?.trim() ?? '',
    activeId: () => document.activeElement?.id ?? document.activeElement?.getAttribute('aria-label') ?? '',
    activeIsToolbar: () => !!document.activeElement?.closest('[data-compact-toolbar]'),
    actionLabels: () => [...root.querySelectorAll('.fl-toolbar__actions > button, .fl-compact-toolbar__tail > button, .fl-compact-toolbar__tail > .fl-selectbox button')].map((node) => {
      const explicit = node.getAttribute('aria-label');
      if (explicit) return explicit;
      return (node.getAttribute('aria-labelledby') || '').split(/\\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent.trim() || '').join(' ');
    }),
    speedDisabled: () => root.querySelector('[data-value-only] button')?.disabled ?? true,
    toolbarFocused: () => {
      const active = document.activeElement;
      return active === root || root.contains(active);
    },
    toolbarRegionFocused: () => document.activeElement === root,
    reasonSurface: () => {
      const tick = root.querySelector('[data-demo-tick]')?.textContent ?? '';
      const speed = root.querySelector('.fl-selectbox__value')?.textContent ?? '';
      return root.textContent.replaceAll(tick, '').replaceAll(speed, '').replace(/\s+/g, ' ').trim();
    },
    widgetMounted: () => root.dataset.simulationToolbarReady === 'true',
    clickLabel: async (label) => { const node = window.__api.button(label); if (!node) throw new Error('button'); node.click(); },
    update: (model) => mounted.update(model),
    dispose: () => mounted.dispose(),
  };
  root.dataset.simulationToolbarReady = 'true';
  window.__toolbarReady = 'ok';
}
`;
}

function referenceObserverScript(sabotage) {
  return `
const host = document.getElementById('host');
const toolbar = host.querySelector('[data-compact-toolbar]');
const tick = host.querySelector('[data-demo-tick]');
tick.textContent = '10';
const commands = [];
toolbar.querySelector('[data-demo-step]').addEventListener('click', () => {
  commands.push({ type: 'step' });
});
toolbar.querySelector('[data-demo-step]').click();
if (${sabotage ? 'true' : 'false'}) tick.textContent = '11';
const shown = tick.textContent.trim();
window.__probe = { commands, shown };
window.__toolbarReady = 'ok';
`;
}

async function routeHarness(page, html) {
  await page.route(`**${HARNESS}`, async (route) => {
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
  });
}

async function openHarness(page, base, html) {
  await routeHarness(page, html);
  await page.goto(`${base}${HARNESS}`);
  await page.waitForFunction(() => window.__toolbarReady === 'ok' || window.__toolbarReady === 'mount-error', undefined, { timeout: 15000 });
  const state = await page.evaluate(() => window.__toolbarReady);
  return state;
}

async function probeModule(page, base) {
  await page.goto(`${base}/ui/`);
  return page.evaluate(async (origin) => {
    try {
      const url = `${origin}/ui/scripts/simulation-toolbar.js`;
      const mod = await import(url);
      if (typeof mod.mountSimulationToolbar !== 'function') {
        return { ok: false, reason: 'missing export mountSimulationToolbar' };
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: String(error?.message ?? error) };
    }
  }, base);
}

async function runTB00(base) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${base}/ui/compact.html`);
    await page.waitForFunction(() => document.documentElement.dataset.uiReady === 'true');
    const live = page.locator('[data-compact-toolbar]:not([data-toolbar-state])');
    assert.equal(await live.count(), 1, 'TB-00: один живой пульт');
    assert.equal((await live.locator('[data-demo-tick]').innerText()).trim(), '0', 'TB-00: начальный тик 0');

    const fragment = await loadFragment();
    {
      const html = buildPageHtml(fragment, referenceObserverScript(false));
      assert.equal(await openHarness(page, base, html), 'ok');
      const probe = await page.evaluate(() => window.__probe);
      assert.deepEqual(probe.commands, [{ type: 'step' }], 'TB-00: эталон step');
      assert.equal(probe.shown, '10', 'TB-00: эталон показывает 10');
    }
    {
      const html = buildPageHtml(fragment, referenceObserverScript(true));
      assert.equal(await openHarness(page, base, html), 'ok', 'TB-00: эталон с саботажем готов');
      const probe = await page.evaluate(() => window.__probe);
      assert.deepEqual(probe.commands, [{ type: 'step' }], 'TB-00: журнал step при саботаже');
      assert.equal(probe.shown, '11', 'TB-00: саботаж выставил 11');
      let tickMismatch = null;
      try {
        assert.equal(probe.shown, '10', 'TB-00: детектор расхождения 10 vs 11');
      } catch (error) {
        tickMismatch = error;
      }
      assert.ok(tickMismatch instanceof assert.AssertionError, 'TB-00: только расхождение показания, не сторонний сбой');
      assert.equal(tickMismatch?.actual, '11');
      assert.equal(tickMismatch?.expected, '10');
    }
    console.log('PASS TB-00 test-controls');
  } finally {
    await browser.close();
  }
}

async function withToolbar(page, base, { initial = P, handlerBody = 'return { ok: true };' }, fn) {
  const fragment = await loadFragment();
  const html = buildPageHtml(fragment, harnessScript({ initial, handlerBody }));
  assert.equal(await openHarness(page, base, html), 'ok', 'монтаж');
  const mountError = await page.evaluate(() => window.__mountError?.message ?? null);
  assert.equal(mountError, null, mountError ?? 'mount');
  return fn();
}

async function runTB01(page, base) {
  await withToolbar(page, base, { handlerBody: 'return { ok: true };' }, async () => {
    assert.equal(await page.evaluate(() => window.__api.tickText()), '10');
    const idle = { ...P, version: 2, playback: 'idle', tick: null, canBack: false };
    assert.equal(await page.evaluate((model) => window.__api.update(model), idle), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '—');
    assert.equal(await page.evaluate(() => window.__api.isDisabled('Шаг назад')), true);
    assert.equal(await page.evaluate(() => window.__api.isDisabled('Сбросить симуляцию')), true);
    const pause0 = { ...idle, version: 3, playback: 'paused', tick: 0, canBack: false };
    assert.equal(await page.evaluate((model) => window.__api.update(model), pause0), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '0');
    assert.equal(await page.evaluate(() => window.__api.isDisabled('Сбросить симуляцию')), false);
    assert.equal(await page.evaluate(() => window.__api.isDisabled('Шаг назад')), true);
    assert.deepEqual(await page.evaluate(() => window.__api.commands), []);
  });
  await withToolbar(page, base, { handlerBody: 'return { ok: true };' }, async () => {
    assert.equal(await page.evaluate(() => window.__api.isDisabled('Запустить')), false);
    assert.equal(await page.evaluate(() => window.__api.isDisabled('Шаг вперёд')), false);
    assert.equal(await page.evaluate(() => window.__api.isDisabled('Шаг назад')), false);
    assert.equal(await page.evaluate(() => window.__api.isDisabled('Сбросить симуляцию')), false);
    assert.equal(await page.evaluate(() => window.__api.speedValue()), '10');
    assert.match(await page.evaluate(() => window.__api.speedLabel()), /10/);
  });
  console.log('PASS TB-01');
}

async function runTB02(page, base) {
  for (const { label, handlerBody, accept } of [
    { label: 'success', handlerBody: 'return { ok: true };', accept: true },
    { label: 'denied', handlerBody: 'return { ok: false };', accept: false },
  ]) {
    await withToolbar(page, base, { handlerBody }, async () => {
      await page.evaluate(() => window.__api.clickLabel('Шаг вперёд'));
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
      assert.deepEqual(await page.evaluate(() => window.__api.commands), [{ type: 'step' }], label);
      assert.equal(await page.evaluate(() => window.__api.tickText()), '10', label);
      if (accept) {
        const next = { ...P, version: 2, tick: 11 };
        assert.equal(await page.evaluate((model) => window.__api.update(model), next), 'applied');
        assert.equal(await page.evaluate(() => window.__api.tickText()), '11', label);
      } else {
        assert.equal(await page.evaluate(() => window.__api.tickText()), '10', label);
      }
    });
  }
  console.log('PASS TB-02');
}

async function runTB03(page, base) {
  await withToolbar(page, base, { handlerBody: 'return { ok: true };' }, async () => {
    assert.equal(await page.evaluate(() => window.__api.button('Запустить')?.getAttribute('aria-label')), 'Запустить');
    await page.evaluate(() => window.__api.clickLabel('Запустить'));
    assert.equal(await page.evaluate(() => window.__api.button('Запустить')?.getAttribute('aria-label')), 'Запустить', 'до playing');
    assert.equal(await page.evaluate(() => window.__api.ariaPressed('Запустить')), 'false', 'до playing');
    const playing = { ...P, version: 2, playback: 'playing' };
    assert.equal(await page.evaluate((model) => window.__api.update(model), playing), 'applied');
    assert.equal(await page.evaluate(() => window.__api.button('Приостановить')?.getAttribute('aria-label')), 'Приостановить');
    assert.equal(await page.evaluate(() => window.__api.ariaPressed('Приостановить')), 'true');
    assert.equal(await page.evaluate(() => window.__api.isDisabled('Шаг вперёд')), true);
    assert.equal(await page.evaluate(() => window.__api.isDisabled('Шаг назад')), true);
    await page.evaluate(() => window.__api.clickLabel('Приостановить'));
    assert.equal(await page.evaluate(() => window.__api.button('Приостановить')?.getAttribute('aria-label')), 'Приостановить', 'до paused');
    const paused = { ...playing, version: 3, playback: 'paused' };
    assert.equal(await page.evaluate((model) => window.__api.update(model), paused), 'applied');
    assert.equal(await page.evaluate(() => window.__api.button('Запустить')?.getAttribute('aria-label')), 'Запустить');
    assert.equal(await page.evaluate(() => window.__api.ariaPressed('Запустить')), 'false');
    assert.deepEqual(await page.evaluate(() => window.__api.commands.map((item) => item.type)), ['play', 'pause']);
  });
  console.log('PASS TB-03');
}

async function runTB04(page, base) {
  await withToolbar(page, base, { handlerBody: 'return { ok: true };' }, async () => {
    await page.evaluate(() => window.__api.clickLabel('Шаг назад'));
    assert.equal(await page.evaluate(() => window.__api.tickText()), '10');
    assert.deepEqual(await page.evaluate(() => window.__api.commands), [{ type: 'back' }]);
    assert.equal(await page.evaluate((model) => window.__api.update(model), { ...P, version: 2, tick: 9 }), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '9');
    await page.evaluate(() => window.__api.clickLabel('Сбросить симуляцию'));
    assert.equal(await page.evaluate(() => window.__api.tickText()), '9');
    assert.deepEqual(await page.evaluate(() => window.__api.commands.map((item) => item.type)), ['back', 'reset']);
    assert.equal(await page.evaluate((model) => window.__api.update(model), { ...P, version: 3, playback: 'idle', tick: null, canBack: false }), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '—');
  });
  await withToolbar(page, base, { initial: { ...P, canBack: false }, handlerBody: 'return { ok: true };' }, async () => {
    assert.equal(await page.evaluate(() => window.__api.isDisabled('Шаг назад')), true);
  });
  console.log('PASS TB-04');
}

async function runTB05(page, base) {
  const states = [
    { analysis: 'empty', version: 2 },
    { analysis: 'pending', version: 3 },
    { analysis: 'invalid', version: 4 },
  ];
  const reasons = [];
  await withToolbar(page, base, { handlerBody: 'return { ok: true };' }, async () => {
    for (const item of states) {
      const model = { ...P, ...item, failedTick: null };
      assert.equal(await page.evaluate((m) => window.__api.update(m), model), 'applied');
      assert.equal(await page.evaluate(() => window.__api.tickText()), '—', `${item.analysis}: показание тика`);
      for (const label of ['Запустить', 'Шаг вперёд', 'Шаг назад', 'Сбросить симуляцию']) {
        assert.ok(await page.evaluate((name) => window.__api.isDisabled(name), label), `${item.analysis} ${label}`);
      }
      assert.ok(await page.evaluate(() => window.__api.speedDisabled()), `${item.analysis} speed`);
      const reason = await page.evaluate(() => window.__api.reasonSurface());
      assert.ok(reason.length > 0, `${item.analysis}: причина видна`);
      reasons.push(reason);
    }
    assert.equal(new Set(reasons).size, 3, 'три разные причины');
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...P, version: 5 }), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '10');
    assert.deepEqual(await page.evaluate(() => window.__api.commands), []);
  });
  console.log('PASS TB-05');
}

async function runTB06(page, base) {
  await withToolbar(page, base, { handlerBody: 'return { ok: true };' }, async () => {
    const errorModel = { ...P, version: 2, playback: 'error', tick: 14, failedTick: 15, canBack: false };
    assert.equal(await page.evaluate((m) => window.__api.update(m), errorModel), 'applied');
    assert.match(await page.evaluate(() => window.__api.rootText()), /15\s*ERR/);
    assert.match(await page.evaluate(() => window.__api.tickDataText() || window.__api.rootText()), /Данные тика 14/);
    await page.evaluate(() => window.__api.clickLabel('Шаг назад'));
    assert.match(await page.evaluate(() => window.__api.rootText()), /15\s*ERR/);
    assert.notEqual(await page.evaluate(() => window.__api.tickText()), '14', 'первый Back не меняет показание тика');
    assert.deepEqual(await page.evaluate(() => window.__api.commands.map((item) => item.type)), ['back']);
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...errorModel, version: 3, playback: 'paused', failedTick: null }), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '14');
    assert.ok(!(await page.evaluate(() => window.__api.rootText())).includes('ERR'));
    const lost = { ...P, version: 4, playback: 'lost', tick: null, canBack: false, failedTick: null };
    assert.equal(await page.evaluate((m) => window.__api.update(m), lost), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '—');
    const lostReason = await page.evaluate(() => window.__api.reasonSurface());
    assert.ok(lostReason.length > 0, 'lost: видна причина');
    assert.match(lostReason, /сброс/i, 'lost: пояснение о сбросе');
    assert.equal(await page.evaluate(() => window.__api.isDisabled('Сбросить симуляцию')), false);
    for (const label of ['Запустить', 'Шаг вперёд', 'Шаг назад']) {
      assert.ok(await page.evaluate((name) => window.__api.isDisabled(name), label), `lost ${label}`);
    }
    assert.ok(await page.evaluate(() => window.__api.speedDisabled()), 'lost speed');
    await page.evaluate(() => window.__api.clickLabel('Сбросить симуляцию'));
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...lost, version: 5, playback: 'idle' }), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '—');
    assert.deepEqual(await page.evaluate(() => window.__api.commands.map((item) => item.type)), ['back', 'reset']);
  });
  console.log('PASS TB-06');
}

async function selectSpeedValue(page, value) {
  await page.evaluate(async (v) => {
    const select = window.__api.root.querySelector('[data-value-only]');
    select.querySelector('button').click();
    const option = [...select.querySelectorAll('[role="option"]')].find((node) => node.dataset.value === String(v));
    option?.click();
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }, value);
}

async function runTB07(page, base) {
  await withToolbar(page, base, {
    handlerBody: `
      if (command.type === 'speed' && command.value === 4) {
        const accepted = window.__speedAccept;
        window.__api.toolbar.update({ ...accepted, version: accepted.version + 1, speed: 4 });
      }
      return { ok: true };
    `,
  }, async () => {
    let accepted = { ...P };
    await page.evaluate((model) => { window.__speedAccept = model; }, accepted);
    assert.equal(await page.evaluate(() => window.__api.speedValue()), '10');
    for (const value of [1, 2, 4, 10]) {
      assert.equal(await page.evaluate(() => window.__api.speedValue()), String(accepted.speed), `до выбора ${value}`);
      await selectSpeedValue(page, value);
      if (value === 4) {
        accepted = { ...accepted, version: accepted.version + 1, speed: 4 };
        await page.evaluate((model) => { window.__speedAccept = model; }, accepted);
        assert.equal(await page.evaluate(() => window.__api.speedValue()), '4', 'синхронное подтверждение 4');
      } else {
        assert.equal(await page.evaluate(() => window.__api.speedValue()), String(accepted.speed), `до подтверждения ${value}`);
        accepted = { ...accepted, version: accepted.version + 1, speed: value };
        assert.equal(await page.evaluate((m) => window.__api.update(m), accepted), 'applied');
        await page.evaluate((model) => { window.__speedAccept = model; }, accepted);
        assert.equal(await page.evaluate(() => window.__api.speedValue()), String(accepted.speed), `после подтверждения ${value}`);
      }
    }
    assert.deepEqual(
      await page.evaluate(() => window.__api.commands),
      [{ type: 'speed', value: 1 }, { type: 'speed', value: 2 }, { type: 'speed', value: 4 }, { type: 'speed', value: 10 }],
    );
    await selectSpeedValue(page, 10);
    assert.equal((await page.evaluate(() => window.__api.commands)).length, 4, 'повтор 10 без команды');
    await page.evaluate(() => {
      const select = window.__api.root.querySelector('[data-value-only]');
      const hidden = select.querySelector('[data-select-value]');
      hidden.value = '2';
      hidden.dispatchEvent(new Event('change', { bubbles: true }));
    });
    assert.equal(await page.evaluate(() => window.__api.speedValue()), '10', 'программная смена без снимка');
    assert.equal((await page.evaluate(() => window.__api.commands)).length, 4);
  });
  console.log('PASS TB-07');
}

function validV4(base9) {
  return { ...base9, version: 4, tick: 8, playback: 'paused', failedTick: null };
}

async function runTB08(page, base) {
  const fragment = await loadFragment();
  await withToolbar(page, base, { initial: { ...P, version: 0 }, handlerBody: 'return { ok: true };' }, async () => {
    assert.equal(await page.evaluate(() => window.__api.tickText()), '10', 'монтаж version 0');
    assert.equal(await page.evaluate(() => window.__api.widgetMounted()), true);
  });
  {
    const html = buildPageHtml(fragment, harnessScript({ initial: { ...P, speed: 3 }, handlerBody: 'return { ok: true };' }));
    await routeHarness(page, html);
    await page.goto(`${base}${HARNESS}`);
    await page.waitForFunction(() => window.__toolbarReady === 'mount-error', undefined, { timeout: 5000 });
    assert.equal(await page.evaluate(() => window.__mountError?.name), 'TypeError', 'монтаж speed 3');
    const widgetState = await page.evaluate(() => ({
      ready: document.querySelector('[data-compact-toolbar]')?.dataset?.simulationToolbarReady ?? null,
      api: typeof window.__api,
      tick: document.querySelector('[data-demo-tick]')?.textContent?.trim() ?? '',
    }));
    assert.equal(widgetState.ready, null, 'виджет не помечен готовым');
    assert.equal(widgetState.api, 'undefined', 'API виджета не создан');
    assert.equal(widgetState.tick, '0', 'тик из разметки без update виджета');
    assert.equal(await page.evaluate(() => typeof window.__api), 'undefined', 'нет API виджета');
  }
  await withToolbar(page, base, { handlerBody: 'return { ok: true };' }, async () => {
    assert.equal(await page.evaluate(() => window.__api.tickText()), '10');
    assert.equal(await page.evaluate(() => window.__api.widgetMounted()), true);
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...P, version: 3, tick: 9 }), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '9');
    const stale = [
      { ...P, version: 3, tick: 77 },
      { ...P, version: 2, tick: 77 },
      { sessionId: '00000000-0000-4000-8000-000000000002', version: 4, analysis: 'ready', playback: 'paused', tick: 8, failedTick: null, canBack: false, speed: 10 },
    ];
    for (const model of stale) {
      assert.equal(await page.evaluate((m) => window.__api.update(m), model), 'ignored');
      assert.equal(await page.evaluate(() => window.__api.tickText()), '9');
    }
    const base9 = { ...P, version: 3, tick: 9 };
    const defects = [
      { speed: 0 },
      { speed: 3 },
      { speed: 11 },
      { speed: '2' },
      { tick: -1 },
      { tick: 10.5 },
      { tick: Number.MAX_SAFE_INTEGER + 1 },
      { playback: 'paused', tick: null },
      { playback: 'paused', failedTick: 15 },
      { playback: 'error', tick: 14, failedTick: 16 },
      { analysis: 'weird' },
      { playback: 'weird' },
      { canBack: 'true' },
      { version: -1 },
      { version: 1.5 },
    ];
    for (const patch of defects) {
      assert.equal(await page.evaluate((m) => window.__api.update(m), { ...validV4(base9), ...patch }), 'resync');
      assert.equal(await page.evaluate(() => window.__api.tickText()), '9');
      await assertPausedTick9Actions(page, `TB-08 defect ${JSON.stringify(patch)}`);
    }
    assert.equal(await page.evaluate((m) => window.__api.update(m), validV4(base9)), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '8');
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...P, version: 5, tick: 0 }), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '0');
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...P, version: 6, tick: Number.MAX_SAFE_INTEGER }), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), String(Number.MAX_SAFE_INTEGER));
    const hi = { ...P, version: Number.MAX_SAFE_INTEGER, tick: 9 };
    assert.equal(await page.evaluate((m) => window.__api.update(m), hi), 'applied');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '9');
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...P, version: 5 }), 'ignored', 'меньшая version после MAX_SAFE_INTEGER');
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...P, version: Number.MAX_SAFE_INTEGER + 1 }), 'resync');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '9', 'небезопасная version не меняет показание');
    await assertPausedTick9Actions(page, 'TB-08 unsafe version +1');
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...P, version: Number.MAX_SAFE_INTEGER + 2, tick: 0 }), 'resync');
    assert.equal(await page.evaluate(() => window.__api.tickText()), '9', 'небезопасная version не меняет показание');
    await assertPausedTick9Actions(page, 'TB-08 unsafe version +2');
  });
  console.log('PASS TB-08');
}

async function assertPausedTick9Actions(page, label) {
  assert.equal(await page.evaluate(() => window.__api.isDisabled('Запустить')), false, `${label}: Play доступен`);
  assert.equal(await page.evaluate(() => window.__api.isDisabled('Шаг вперёд')), false, `${label}: Step доступен`);
  assert.equal(await page.evaluate(() => window.__api.isDisabled('Шаг назад')), false, `${label}: Back доступен`);
  assert.equal(await page.evaluate(() => window.__api.isDisabled('Сбросить симуляцию')), false, `${label}: Reset доступен`);
  assert.equal(await page.evaluate(() => window.__api.speedDisabled()), false, `${label}: скорость доступна`);
  assert.equal(await page.evaluate(() => window.__api.speedValue()), '10', `${label}: скорость 10`);
}

async function runTB09(page, base) {
  const fragment = await loadFragment();
  const bump = JSON.stringify({ ...P, version: 9 });
  const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<link rel="stylesheet" href="/ui/styles/tokens.css"><link rel="stylesheet" href="/ui/styles/components.css"><link rel="stylesheet" href="/ui/styles/compact.css">
</head><body><div id="a"></div><div id="b"></div><script type="module">
import { mountWidgets } from '/ui/scripts/widgets.js';
import { mountSimulationToolbar } from '/ui/scripts/simulation-toolbar.js';
const initial = ${JSON.stringify(P)};
const fragment = ${JSON.stringify(fragment)};
function ariaBroken(root) {
  const broken = [];
  for (const attribute of ['for','aria-labelledby','aria-describedby','aria-controls']) {
    for (const el of root.querySelectorAll(\`[\${attribute}]\`)) {
      for (const id of el.getAttribute(attribute).split(/\\s+/).filter(Boolean)) {
        const target = document.getElementById(id);
        if (!target || !root.contains(target)) broken.push(id);
      }
    }
  }
  return broken;
}
function mountInto(hostId) {
  const shell = document.getElementById(hostId);
  shell.innerHTML = fragment.replaceAll('compact-speed', hostId + '-speed').replaceAll('compact-speed-name', hostId + '-speed-name');
  mountWidgets(shell);
  const root = shell.querySelector('[data-compact-toolbar]');
  const commands = [];
  const toolbar = mountSimulationToolbar(root, initial, (cmd) => { commands.push(structuredClone(cmd)); return { ok: true }; });
  root.dataset.simulationToolbarReady = 'true';
  return { commands, toolbar, shell, root, ariaBroken: ariaBroken(root) };
}
const first = mountInto('a');
const second = mountInto('b');
window.__remount = () => mountInto('a');
window.__dual = { first, second };
window.__toolbarReady = 'ok';
</script></body></html>`;
  await routeHarness(page, html);
  await page.goto(`${base}${HARNESS}`);
  await page.waitForFunction(() => window.__toolbarReady === 'ok');
  const ids = await page.evaluate(() => [...document.querySelectorAll('[id]')].map((node) => node.id));
  assert.equal(ids.length, new Set(ids).size, 'нет дублей id');
  assert.deepEqual(await page.evaluate(() => window.__dual.first.ariaBroken), []);
  assert.deepEqual(await page.evaluate(() => window.__dual.second.ariaBroken), []);
  assert.deepEqual(await page.evaluate(() => window.__dual.second.commands), []);
  await page.evaluate(() => window.__dual.first.root.querySelector('[aria-label="Шаг вперёд"]').click());
  assert.deepEqual(await page.evaluate(() => window.__dual.first.commands), [{ type: 'step' }]);
  assert.deepEqual(await page.evaluate(() => window.__dual.second.commands), []);
  const disposed = await page.evaluate((model) => {
    window.__dual.first.toolbar.dispose();
    window.__dual.first.toolbar.dispose();
    return window.__dual.first.toolbar.update(model);
  }, JSON.parse(bump));
  assert.equal(disposed, 'ignored');
  await page.evaluate(() => window.__dual.first.root.querySelector('[aria-label="Шаг вперёд"]')?.click());
  assert.deepEqual(await page.evaluate(() => window.__dual.first.commands), [{ type: 'step' }], 'после dispose без новых команд');
  await page.evaluate((model) => {
    window.__dual.first.toolbar.update(model);
  }, { ...P, version: 99 });
  await page.evaluate(() => window.__dual.first.root.querySelector('[aria-label="Шаг вперёд"]')?.click());
  assert.deepEqual(await page.evaluate(() => window.__dual.first.commands), [{ type: 'step' }], 'update снятого экземпляра');
  await page.evaluate(() => {
    document.getElementById('a').replaceChildren();
    window.__dual.first = window.__remount();
    window.__dual.first.root.querySelector('[aria-label="Шаг вперёд"]').click();
  });
  assert.deepEqual(await page.evaluate(() => window.__dual.first.commands), [{ type: 'step' }], 'повторный монтаж');
  assert.deepEqual(await page.evaluate(() => window.__dual.second.commands), []);
  console.log('PASS TB-09');
}

async function toolbarFit(page, rootSelector) {
  return page.locator(rootSelector).evaluate((root) => {
    const box = (node) => {
      const rect = node.getBoundingClientRect();
      return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
    };
    const controls = [
      ...root.querySelectorAll(':scope > .fl-toolbar__actions > button'),
      ...root.querySelectorAll(':scope > .fl-compact-toolbar__tail > .fl-selectbox, :scope > .fl-compact-toolbar__tail > button, :scope > .fl-compact-toolbar__tail > output'),
    ].map(box).filter((item) => item.w > 0 && item.h > 0);
    const tick = root.querySelector('output');
    const tickRect = tick.getBoundingClientRect();
    return { controls, tick: { sw: tick.scrollWidth, cw: tick.clientWidth, r: tickRect.right }, view: innerWidth };
  });
}

function overlaps(a, b) {
  return a.x < b.x + b.w - 1 && a.x + a.w > b.x + 1 && a.y < b.y + b.h - 1 && a.y + a.h > b.y + 1;
}

async function runTB10(page, base) {
  await withToolbar(page, base, { handlerBody: 'return { ok: true };' }, async () => {
    await page.evaluate(() => window.__api.button('Шаг вперёд').focus());
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => window.__api.activeId()), 'Шаг вперёд');
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...P, version: 2, tick: 11 }), 'applied');
    assert.equal(await page.evaluate(() => window.__api.activeId()), 'Шаг вперёд');
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...P, version: 3, playback: 'playing', tick: 11 }), 'applied');
    assert.equal(await page.evaluate(() => window.__api.activeId()), 'Приостановить');
    assert.deepEqual(await page.evaluate(() => window.__api.actionLabels()), ['Шаг назад', 'Приостановить', 'Шаг вперёд', 'Скорость 10', 'Сбросить симуляцию']);
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...P, version: 4, analysis: 'pending' }), 'applied');
    assert.ok(await page.evaluate(() => window.__api.toolbarRegionFocused()), 'фокус на области пульта при pending');
    await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<button id="external-focus">вне</button>'); document.getElementById('external-focus').focus(); });
    assert.equal(await page.evaluate((m) => window.__api.update(m), { ...P, version: 5, analysis: 'ready', playback: 'paused', tick: 11 }), 'applied');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'external-focus');
  });
  await withToolbar(page, base, { handlerBody: 'return { ok: true };' }, async () => {
    await page.evaluate(() => window.__api.button('Запустить').focus());
    await page.keyboard.press('Space');
    assert.deepEqual(await page.evaluate(() => window.__api.commands.map((item) => item.type)), ['play']);
    const speedButton = page.locator('#host [data-value-only] button');
    await speedButton.click();
    assert.equal(await speedButton.evaluate((node) => node === document.activeElement), true, 'TB-10: фокус на кнопке скорости');
    assert.equal(await page.evaluate(() => window.__api.root.querySelector('[data-value-only]')?.dataset.open), 'true', 'TB-10: список скорости открыт');
    await speedButton.press('Home');
    await speedButton.press('Enter');
    assert.deepEqual(await page.evaluate(() => window.__api.commands.filter((item) => item.type === 'speed')), [{ type: 'speed', value: 1 }]);
  });
  const touch = await page.context().browser().newPage({ hasTouch: true, viewport: { width: 390, height: 700 } });
  await withToolbar(touch, base, { handlerBody: 'return { ok: true };' }, async () => {
    await touch.tap('[aria-label="Шаг вперёд"]');
    assert.deepEqual(await touch.evaluate(() => window.__api.commands), [{ type: 'step' }]);
  });
  await touch.close();
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 700 });
    await withToolbar(page, base, { handlerBody: 'return { ok: true };' }, async () => {
      const fit = await toolbarFit(page, '#host [data-compact-toolbar]');
      for (let index = 1; index < fit.controls.length; index += 1) {
        assert.equal(overlaps(fit.controls[index - 1], fit.controls[index]), false, `pause ${width}`);
      }
      assert.ok(fit.tick.sw <= fit.tick.cw + 1, `tick clip ${width}`);
    });
    await withToolbar(page, base, { initial: { ...P, version: 2, playback: 'error', tick: 14, failedTick: 15, canBack: false }, handlerBody: 'return { ok: true };' }, async () => {
      const fit = await toolbarFit(page, '#host [data-compact-toolbar]');
      for (let index = 1; index < fit.controls.length; index += 1) {
        assert.equal(overlaps(fit.controls[index - 1], fit.controls[index]), false, `error ${width}`);
      }
      assert.ok(fit.tick.sw <= fit.tick.cw + 1, `error tick ${width}`);
    });
  }
  console.log('PASS TB-10');
}

async function assertLiveToolbarSteps(page, label) {
  const live = page.locator('[data-compact-toolbar]:not([data-toolbar-state])').first();
  const tick = live.locator('[data-demo-tick], output').first();
  assert.equal((await tick.innerText()).trim(), '0', `${label}: старт 0`);
  await live.locator('[data-demo-step], [aria-label="Шаг вперёд"]').click();
  assert.equal((await tick.innerText()).trim(), '1', `${label}: шаг → 1`);
  await live.locator('[data-demo-back], [aria-label="Шаг назад"]').click();
  assert.equal((await tick.innerText()).trim(), '0', `${label}: назад → 0`);
}

async function pageLoadedToolbarModule(page) {
  return page.evaluate(() => performance.getEntriesByType('resource').some((entry) => /\/scripts\/simulation-toolbar\.js(?:$|\?)/.test(entry.name)));
}

function toolbarReasonFromText(rootText, tickText, speedText) {
  return String(rootText ?? '')
    .replaceAll(String(tickText ?? ''), '')
    .replaceAll(String(speedText ?? ''), '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function assertWorkingWidgetOnPage(page, label) {
  assert.equal(await pageLoadedToolbarModule(page), true, `${label}: страница загрузила simulation-toolbar.js`);
  const live = page.locator('[data-compact-toolbar]:not([data-toolbar-state])').first();
  assert.equal(await live.count(), 1, `${label}: один живой пульт`);
  await assertLiveToolbarSteps(page, label);
  const play = live.locator('[data-demo-play], [aria-label="Запустить"], [aria-label="Приостановить"]').first();
  await play.click();
  assert.equal(await play.getAttribute('aria-label'), 'Приостановить', `${label}: после Play виджет показывает Приостановить`);
  assert.equal(await live.locator('[aria-label="Шаг вперёд"]').isDisabled(), true, `${label}: Step выключен во время Play`);
  assert.equal(await live.locator('[aria-label="Шаг назад"]').isDisabled(), true, `${label}: Back выключен во время Play`);
  await play.click();
  assert.equal(await play.getAttribute('aria-label'), 'Запустить', `${label}: после Pause снова Запустить`);
}

async function runTB11(page, base) {
  const compactSrc = await readFile(path.join(uiRoot, 'scripts/compact.js'), 'utf8');
  const catalogSrc = await readFile(path.join(uiRoot, 'scripts/catalog.js'), 'utf8');
  assert.match(compactSrc, /from\s+['"]\.\/simulation-toolbar\.js['"]/, 'compact.js импортирует simulation-toolbar.js');
  assert.match(compactSrc, /\bmountSimulationToolbar\s*\(/, 'compact.js вызывает mountSimulationToolbar');
  assert.match(catalogSrc, /from\s+['"]\.\/compact\.js['"]/, 'catalog.js использует compact.js');
  assert.match(catalogSrc, /\bmountCompact\s*\(/, 'catalog.js вызывает mountCompact');
  assert.doesNotMatch(compactSrc, /current\s*\+=\s*1/, 'compact.js не должен инкрементировать тик в обработчике step');
  for (const pathSuffix of ['/ui/compact.html', '/ui/index.html#compact']) {
    await page.goto(`${base}${pathSuffix}`);
    await page.waitForFunction(() => document.documentElement.dataset.uiReady === 'true');
    await assertWorkingWidgetOnPage(page, pathSuffix);
  }
  await page.goto(`${base}/ui/index.html#compact`);
  await page.waitForFunction(() => document.documentElement.dataset.uiReady === 'true');
  for (const state of ['pending', 'error', 'lost']) {
    const sample = page.locator(`[data-toolbar-state="${state}"]`);
    assert.equal(await sample.count(), 1, `галерея ${state}`);
    const snapshot = await sample.evaluate((root) => ({
      text: root.innerText,
      tick: root.querySelector('[data-demo-tick], output')?.textContent?.trim() ?? '',
      speed: root.querySelector('.fl-selectbox__value, .fl-compact-speed')?.textContent?.trim() ?? '',
      resetDisabled: root.querySelector('[aria-label="Сбросить симуляцию"]')?.disabled ?? true,
    }));
    if (state === 'pending') assert.match(snapshot.text, /—/, state);
    if (state === 'error') {
      assert.match(snapshot.text, /15\s*ERR/, state);
      assert.match(snapshot.text, /Данные тика 14|14/, state);
    }
    if (state === 'lost') {
      assert.equal(snapshot.tick, '—', 'lost: вместо тика —');
      assert.equal(snapshot.resetDisabled, false, 'lost: Reset доступен');
      const reason = toolbarReasonFromText(snapshot.text, snapshot.tick, snapshot.speed);
      assert.ok(reason.length > 0, 'lost: видна причина');
      assert.match(reason, /сброс/i, 'lost: пояснение о сбросе');
    }
  }
  console.log('PASS TB-11');
}

const server = await startServer();
const base = `http://127.0.0.1:${server.address().port}`;
let outcome = 0;

try {
  if (controlsOnly) {
    await runTB00(base);
  } else {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const moduleStatus = await probeModule(page, base);
      const cases = [
        ['TB-01', runTB01],
        ['TB-02', runTB02],
        ['TB-03', runTB03],
        ['TB-04', runTB04],
        ['TB-05', runTB05],
        ['TB-06', runTB06],
        ['TB-07', runTB07],
        ['TB-08', runTB08],
        ['TB-09', runTB09],
        ['TB-10', runTB10],
        ['TB-11', runTB11],
      ];
      let failed = 0;
      if (!moduleStatus.ok) {
        console.error(`MODULE: ${moduleStatus.reason}`);
        for (const [id] of cases) {
          console.error(`FAIL ${id}: ui/scripts/simulation-toolbar.js — ${moduleStatus.reason}`);
          failed += 1;
        }
      } else {
        for (const [id, run] of cases) {
          try {
            await run(page, base);
          } catch (error) {
            failed += 1;
            console.error(`FAIL ${id}: ${error?.stack ?? error}`);
          }
        }
      }
      if (failed > 0) {
        console.error(`FAIL toolbar: ${failed} case(s)`);
        outcome = 1;
      } else {
        console.log('PASS toolbar TB-01–11');
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
}

process.exit(outcome);