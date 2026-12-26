import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { startServer } from './server.mjs';
const require = createRequire('/opt/ui-check/package.json');
const { chromium, firefox, webkit } = require('playwright');
const axe = require.resolve('axe-core/axe.min.js');
const output = process.env.UI_ARTIFACTS ?? '/artifacts';
await mkdir(output, { recursive: true });
const server = await startServer();
const base = `http://127.0.0.1:${server.address().port}`;
const results = [];

function overlaps(a, b) {
 return a.x < b.x + b.w - 1 && a.x + a.w > b.x + 1 && a.y < b.y + b.h - 1 && a.y + a.h > b.y + 1;
}

async function toolbarFit(toolbar) {
 return toolbar.evaluate(root => {
  const box = node => {
   const rect = node.getBoundingClientRect();
   return { x: rect.x, y: rect.y, r: rect.right, b: rect.bottom, w: rect.width, h: rect.height, label: node.getAttribute('aria-label') || node.className };
  };
  const controls = [
   ...root.querySelectorAll(':scope > .fl-toolbar__actions > button'),
   ...root.querySelectorAll(':scope > .fl-compact-toolbar__tail > .fl-selectbox, :scope > .fl-compact-toolbar__tail > .fl-compact-speed, :scope > .fl-compact-toolbar__tail > button, :scope > .fl-compact-toolbar__tail > output'),
  ].map(box).filter(item => item.w > 0 && item.h > 0);
  const tick = root.querySelector('output');
  const tickRect = tick.getBoundingClientRect();
  const rootRect = root.getBoundingClientRect();
  const speed = root.querySelector('.fl-selectbox, .fl-compact-speed');
  return {
   controls,
   tick: { text: tick.textContent.trim(), sw: tick.scrollWidth, cw: tick.clientWidth, w: tickRect.width, r: tickRect.right },
   speed: speed ? speed.getBoundingClientRect().width : 0,
   root: { l: rootRect.left, r: rootRect.right },
   view: window.innerWidth,
  };
 });
}

function assertToolbar(fit, label) {
 assert.ok(fit.controls.length >= 6, `${label} controls ${fit.controls.length}`);
 const centers = fit.controls.map(item => item.y + item.h / 2);
 assert.ok(Math.max(...centers) - Math.min(...centers) < 6, `${label} row ${JSON.stringify(fit.controls)}`);
 for (let index = 1; index < fit.controls.length; index += 1) {
  assert.equal(overlaps(fit.controls[index - 1], fit.controls[index]), false, `${label} ${JSON.stringify(fit.controls)}`);
  assert.ok(fit.controls[index].x >= fit.controls[index - 1].x + fit.controls[index - 1].w - 1, `${label} order`);
 }
 assert.ok(fit.tick.sw <= fit.tick.cw + 1, `${label} tick clip ${JSON.stringify(fit.tick)}`);
 assert.ok(fit.tick.r <= fit.view + 1 && fit.root.l >= -1 && fit.root.r <= fit.view + 1, `${label} viewport ${JSON.stringify(fit)}`);
 assert.ok(fit.speed >= 32 && fit.speed < 56, `${label} speed ${fit.speed}`);
}

async function checkWave3(page, origin, name, artifacts) {
 const widths = [320, 327, 390, 1440];
 for (const width of widths) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`${origin}/ui/compact.html`);
  await page.waitForFunction(() => document.documentElement.dataset.uiReady === 'true');
  const live = page.locator('[data-compact-toolbar]');
  const tick = live.locator('[data-demo-tick]');
  const reserved = await tick.evaluate(node => node.getBoundingClientRect().width);
  await tick.evaluate(node => { node.textContent = '999'; });
  const three = await tick.evaluate(node => node.getBoundingClientRect().width);
  await tick.evaluate(node => { node.textContent = '1000'; });
  const four = await tick.evaluate(node => node.getBoundingClientRect().width);
  await tick.evaluate(node => { node.textContent = '100000000'; });
  const long = await tick.evaluate(node => {
   const rect = node.getBoundingClientRect();
   return { w: rect.width, sw: node.scrollWidth, cw: node.clientWidth, text: node.textContent.trim() };
  });
  assert.ok(Math.abs(three - reserved) < 1.5, `${name} ${width} reserve ${reserved} ${three}`);
  assert.ok(four > three + 0.5, `${name} ${width} grow ${three} ${four}`);
  assert.ok(long.w > four + 0.5 && long.sw <= long.cw + 1 && long.text === '100000000', `${name} ${width} long ${JSON.stringify(long)}`);
  await tick.evaluate(node => { node.textContent = '0'; });
  const labels = await live.locator('.fl-toolbar__actions > button, .fl-compact-toolbar__tail > button, .fl-compact-toolbar__tail > .fl-selectbox button').evaluateAll(nodes => nodes.map(node => {
   const explicit = node.getAttribute('aria-label');
   if (explicit) return explicit;
   return (node.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map(id => document.getElementById(id)?.textContent.trim() || '').join(' ');
  }));
  assert.deepEqual(labels, ['Шаг назад', 'Запустить', 'Шаг вперёд', 'Скорость 10', 'Сбросить симуляцию']);
  assertToolbar(await toolbarFit(live), `${name} live ${width}`);
  if (width >= 1200) {
   const speed = await live.locator('.fl-selectbox').evaluate(node => node.getBoundingClientRect().width);
   assert.ok(speed >= 32 && speed < 56, `${name} speed ${speed}`);
  }
  const format = page.locator('[data-demo-format]');
  const editLabels = await page.locator('.fl-compact-edit button').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
  assert.deepEqual(editLabels, ['Форматировать код', 'Отменить правку', 'Повторить правку']);
  await page.locator('.fl-compact-editor textarea').fill('Circuit({})');
  await format.focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('[data-demo-undo]').evaluate(node => node === document.activeElement), true);
  await page.locator('[data-work-view="events"]').click();
  assert.equal(await format.isDisabled(), true);
  await page.locator('[data-work-view="code"]').click();
  assert.equal(await format.isDisabled(), false);
  await page.goto(`${origin}/ui/`);
  await page.waitForFunction(() => document.documentElement.dataset.uiReady === 'true');
  const zero = page.locator('[data-diagnostic-state="0"]');
  assert.equal(await zero.locator('.fl-diagnostic__badge').count(), 0);
  assert.match(await zero.innerText(), /Код проверен/);
  const one = page.locator('[data-diagnostic-state="1"]');
  assert.equal((await one.locator('.fl-diagnostic__count').innerText()).trim(), '1');
  const oneButton = one.locator('.fl-diagnostic__trigger');
  assert.equal(await oneButton.getAttribute('aria-expanded'), 'false');
  await oneButton.focus();
  await page.keyboard.press('Enter');
  await one.locator('.fl-diagnostic__panel').waitFor({ state: 'visible' });
  assert.equal(await oneButton.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Escape');
  await one.locator('.fl-diagnostic__panel').waitFor({ state: 'hidden' });
  assert.equal(await oneButton.getAttribute('aria-expanded'), 'false');
  assert.equal(await oneButton.evaluate(node => node === document.activeElement), true);
  const many = page.locator('[data-diagnostic-state="many"]');
  assert.equal((await many.locator('.fl-diagnostic__count').innerText()).trim(), '3');
  assert.match(await many.locator('.fl-diagnostic__trigger').getAttribute('aria-label'), /3 ошибки/);
  const opened = page.locator('[data-diagnostic-state="open"]');
  assert.equal(await opened.locator('.fl-diagnostic__trigger').getAttribute('aria-expanded'), 'true');
  assert.equal(await opened.locator('.fl-diagnostic__panel p').count(), 3);
  assert.equal((await page.locator('[data-toolbar-state="pause-dash"] output').innerText()).trim(), '—');
  assert.equal(await page.locator('[data-toolbar-state="pause-dash"] [aria-label="Шаг назад"]').isDisabled(), true);
  assert.equal(await page.locator('[data-toolbar-state="pause-0"] [aria-label="Запустить"]').getAttribute('aria-pressed'), 'false');
  assert.equal((await page.locator('[data-toolbar-state="pause-0"] output').innerText()).trim(), '0');
  assert.equal(await page.locator('[data-toolbar-state="play-999"] [aria-label="Приостановить"]').getAttribute('aria-pressed'), 'true');
  assert.equal((await page.locator('[data-toolbar-state="play-999"] output').innerText()).trim(), '999');
  assert.equal((await page.locator('[data-toolbar-state="tick-1000"] output').innerText()).trim(), '1000');
  assert.equal((await page.locator('[data-toolbar-state="tick-long"] output').innerText()).trim(), '100000000');
  for (const state of ['pause-dash', 'pause-0', 'play-999', 'tick-1000']) assertToolbar(await toolbarFit(page.locator(`[data-toolbar-state="${state}"]`)), `${name} ${state} ${width}`);
  const longState = await toolbarFit(page.locator('[data-toolbar-state="tick-long"]'));
  assert.equal(longState.tick.text, '100000000', `${name} long text`);
  assert.ok(longState.tick.sw <= longState.tick.cw + 1, `${name} long clip ${JSON.stringify(longState.tick)}`);
  assert.equal(overlaps(longState.controls[0], longState.controls[1]), false, `${name} long overlap`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  assert.equal(overflow, false, `${name} catalog ${width}`);
  if (name === 'chromium' && [320, 1440].includes(width)) {
   await page.locator('[data-diagnostic-samples]').evaluate(node => node.scrollIntoView({ block: 'start' }));
   await page.screenshot({ path: `${artifacts}/wave3-diagnostics-${width}.png` });
   await page.locator('[data-toolbar-state="tick-long"]').evaluate(node => node.scrollIntoView({ block: 'center' }));
   await page.screenshot({ path: `${artifacts}/wave3-toolbar-${width}.png` });
  }
 }
 await page.emulateMedia({ reducedMotion: 'reduce' });
 await page.setViewportSize({ width: 390, height: 800 });
 await page.goto(`${origin}/ui/docs.html`);
 await page.waitForFunction(() => document.documentElement.dataset.uiReady === 'true');
 for (const width of [320, 327, 390, 1440]) {
  await page.setViewportSize({ width, height: 800 });
  const row = await page.locator('[data-doc-header]').evaluate(header => {
   const boxes = [...header.children].map(node => node.getBoundingClientRect()).filter(rect => rect.width > 0 && rect.height > 0);
   const centers = boxes.map(rect => (rect.top + rect.bottom) / 2);
   let overlap = false;
   for (let left = 0; left < boxes.length; left += 1) {
    for (let right = left + 1; right < boxes.length; right += 1) {
     const a = boxes[left];
     const b = boxes[right];
     if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) overlap = true;
    }
   }
   const headerBox = header.getBoundingClientRect();
   return { h: headerBox.height, spread: Math.max(...centers) - Math.min(...centers), overlap, right: Math.max(...boxes.map(rect => rect.right)), view: window.innerWidth };
  });
  assert.ok(row.h <= 72, `${name} docs header ${width} ${row.h}`);
  assert.ok(row.spread < 4, `${name} docs line ${width} ${row.spread}`);
  assert.equal(row.overlap, false, `${name} docs overlap ${width}`);
  assert.ok(row.right <= row.view + 1, `${name} docs edge ${width}`);
 }
 const menuText = await page.locator('[data-doc-header] .fl-menu__items').evaluate(node => node.textContent);
 assert.match(menuText, /В редактор/);
 assert.equal(menuText.includes('Документация'), false);
 assert.equal(menuText.includes('Очистить'), false);
 const duration = await page.locator('.fl-diagnostic__panel').count();
 assert.equal(duration, 0);
 await page.goto(`${origin}/ui/`);
 await page.waitForFunction(() => document.documentElement.dataset.uiReady === 'true');
 const motion = await page.locator('.fl-diagnostic__panel').first().evaluate(node => getComputedStyle(node).transitionDuration);
 assert.equal(motion, '0s');
 await page.goto(`${origin}/ui/docs.html`);
 await page.waitForFunction(() => document.documentElement.dataset.uiReady === 'true');
 await page.setViewportSize({ width: 390, height: 800 });
 await page.getByRole('button', { name: 'Разделы' }).click();
 const close = page.locator('[data-doc-close]');
 assert.equal(await close.getAttribute('aria-label'), 'Закрыть разделы');
 assert.equal((await close.innerText()).trim(), '');
 assert.equal(await close.locator('svg').count(), 1);
 const closeBox = await close.boundingBox();
 assert.ok(closeBox.width >= 40 && closeBox.height >= 40);
 await close.focus();
 await page.keyboard.press('Enter');
 await page.waitForFunction(() => !document.querySelector('[data-doc-dialog]').open);
 assert.equal(await page.locator('[data-doc-menu]').evaluate(node => node === document.activeElement), true);
 if (name === 'chromium') {
  await page.screenshot({ path: `${artifacts}/wave3-docs-390.png` });
  await page.setViewportSize({ width: 327, height: 800 });
  await page.screenshot({ path: `${artifacts}/wave3-docs-327.png` });
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.screenshot({ path: `${artifacts}/wave3-docs-1440.png` });
 }
 await page.emulateMedia({ reducedMotion: 'no-preference' });
}

try {
 for (const [name, engine] of Object.entries({chromium, firefox, webkit})) {
  const browser = await engine.launch();
  try {
   const page = await browser.newPage();
   const errors = [];
   page.on('pageerror', error => errors.push(error.message));
   for (const prefix of ['/ui/', '/factorio-ide/ui/']) {
    const gutterWidths = [];
    for (const width of [320, 390, 768, 900, 901, 1440, 1920]) {
     await page.setViewportSize({width, height:600});
     await page.goto(`${base}${prefix}compact.html`);
     await page.waitForFunction(() => document.documentElement.dataset.uiReady === 'true');
     const work = page.locator('[data-compact-workbench]');
     const views = work.locator('[data-work-view]');
     const area = work.locator('.fl-compact-editor textarea');
     const shape = await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
      const broken = [];
      for (const attr of ['for','aria-controls','aria-labelledby','aria-describedby']) for (const el of document.querySelectorAll(`[${attr}]`)) for (const id of el.getAttribute(attr).split(/\s+/)) if (!document.getElementById(id)) broken.push(id);
      return {duplicates:ids.filter((id,i) => ids.indexOf(id)!==i), broken, overflow:document.documentElement.scrollWidth > innerWidth, vertical:document.scrollingElement.scrollHeight > innerHeight};
     });
     assert.deepEqual(shape, {duplicates:[],broken:[],overflow:false,vertical:false});
     const toolbar = page.locator('[data-compact-toolbar]');
     const play = toolbar.locator('[data-demo-play]');
     const size = await play.boundingBox();
     await play.click();
     assert.equal(await play.getAttribute('aria-label'), 'Приостановить');
     const after = await play.boundingBox();
     assert.equal(size.width,after.width); assert.equal(size.height,after.height);
     const step = toolbar.locator('[data-demo-step]');
     const back = toolbar.locator('[data-demo-back]');
     assert.equal(await step.isDisabled(), true, `${name} ${prefix} ${width}: Step disabled during play`);
     assert.equal(await back.isDisabled(), true, `${name} ${prefix} ${width}: Back disabled during play`);
     await play.click();
     assert.equal(await play.getAttribute('aria-label'), 'Запустить');
     await step.click();
     assert.equal(await toolbar.locator('[data-demo-tick]').textContent(),'1');
     await back.click();
     assert.equal(await toolbar.locator('[data-demo-tick]').textContent(),'0');
     const speed = page.locator('[data-value-only]');
     await speed.locator('button').click();
     assert.equal(await speed.locator('.fl-selectbox__title').textContent(),'Скорость');
     const menu = await speed.locator('.fl-selectbox__popover').boundingBox();
     assert.ok(Math.abs(menu.width - 144) < 1); assert.ok(menu.x >= -1 && menu.x + menu.width <= width + 1);
     await speed.locator('button').press('Home');
     await speed.locator('button').press('Enter');
     assert.equal(await speed.locator('.fl-selectbox__value').textContent(),'1');
     await views.filter({hasText:'Сети'}).click();
     assert.equal(await work.locator('.fl-compact-networks').isVisible(), width <=900);
     if (width <=900) assert.equal(await area.isVisible(),false);
     await views.filter({hasText:'Код'}).click();
     await area.fill(Array.from({length:120},(_,i) => `// Строка ${i+1}: длинный текст для прокрутки`).join('\n'));
     await area.evaluate(el => { el.scrollTop = 350; el.dispatchEvent(new Event('scroll')); });
     assert.ok(await work.locator('.fl-editor__gutter').evaluate(el => el.scrollTop > 0));
     const before = await area.evaluate(el => el.scrollTop);
     await work.locator('.fl-editor__gutter').dispatchEvent('wheel', {deltaY:80, deltaMode:0});
     await page.waitForTimeout(60);
     assert.ok(await area.evaluate(el => el.scrollTop) > before);
     const scrolling = await work.evaluate(el => { const a=el.querySelector('textarea'),g=el.querySelector('.fl-editor__gutter'); return {a:a.scrollTop,g:g.scrollTop, ah:a.clientHeight,gh:g.clientHeight,as:a.scrollHeight,gs:g.scrollHeight}; });
     assert.ok(Math.abs(scrolling.a-scrolling.g)<2,JSON.stringify({name,prefix,width,...scrolling}));
     const gutterShape = await work.locator('.fl-editor__gutter').evaluate(el => {
      const box = el.getBoundingClientRect();
      const node = el.firstChild;
      const parts = el.textContent.split('\n');
      const range = document.createRange();
      let cursor = 0;
      let extra = 0;
      const right = new Set();
      if (node && node.nodeType === Node.TEXT_NODE) {
       for (const line of parts) {
        if (line) {
         range.setStart(node, cursor);
         range.setEnd(node, cursor + line.length);
         const rects = [...range.getClientRects()].filter(item => item.width > 0.5);
         if (rects.length > 1) extra += 1;
         for (const item of rects) right.add(Math.round(item.right));
        }
        cursor += line.length + 1;
       }
      }
      return {w: box.width, extra, rights: right.size, scroll: el.scrollWidth, client: el.clientWidth, area: el.parentElement.getBoundingClientRect().width};
     });
     assert.equal(gutterShape.extra, 0, JSON.stringify({name, prefix, width, gutterShape}));
     assert.ok(gutterShape.rights <= 2, JSON.stringify({name, prefix, width, gutterShape}));
     assert.ok(gutterShape.w < 40 && gutterShape.w * 4 < gutterShape.area, JSON.stringify({name, prefix, width, gutterShape}));
     assert.ok(gutterShape.scroll <= gutterShape.client + 1, JSON.stringify({name, prefix, width, gutterShape}));
     gutterWidths.push(gutterShape.w);
     const longText = await area.inputValue();
     await area.fill('Edited');
     await work.locator('[data-demo-undo]').click();
     assert.equal(await area.inputValue(),longText);
     await work.locator('[data-demo-redo]').click();
     assert.equal(await area.inputValue(),'Edited');
     await work.locator('[data-demo-error]').click();
     await work.locator('[data-demo-jump]').click();
     assert.equal(await area.evaluate(el => el===document.activeElement),true);
     await views.filter({hasText:'События'}).click();
     assert.equal(await work.locator('.fl-compact-events').isVisible(),true);
     await work.locator('[data-demo-check]').click();
     await work.locator('[data-demo-stop]').click();
     assert.match(await work.locator('[data-event-status]').textContent(),/остановлена/);
     await views.filter({hasText:'Код'}).click();
     await page.addScriptTag({path:axe});
     const violations = await page.evaluate(async () => (await axe.run(document,{rules:{'color-contrast':{enabled:true}}})).violations.map(v => ({id:v.id, nodes:v.nodes.map(n=>n.target)})));
     assert.deepEqual(violations,[]);
     if(name==='chromium' && prefix==='/ui/' && [320,390,1440].includes(width)) {
      await area.fill('Circuit({\n  networks: [red_1, green_1],\n  devices: [],\n})');
      if (width > 900) await views.filter({hasText:'Сети'}).click();
      await page.screenshot({path:`${output}/compact-${width}.png`});
      await views.filter({hasText:'События'}).click();
      await page.screenshot({path:`${output}/events-${width}.png`});
     }
     results.push({browser:name,prefix,width,height:600,ok:true});
    }
    assert.equal(gutterWidths.length, 7);
    assert.ok(gutterWidths.every((value) => Math.abs(value - gutterWidths[0]) < 1), JSON.stringify({name, prefix, gutterWidths}));
   }
   await page.setViewportSize({width:390,height:900});
   await page.goto(`${base}/ui/compact.html`); await page.waitForFunction(()=>document.documentElement.dataset.uiReady==='true');
   await page.locator('[data-work-view="networks"]').click();
   await page.setViewportSize({width:1440,height:900});
   await page.waitForTimeout(60);
   assert.equal(await page.locator('.fl-compact-editor textarea').isVisible(),true);
   assert.equal(await page.locator('.fl-compact-networks').isVisible(),true);
   const touch = await browser.newPage({viewport:{width:390,height:900},hasTouch:true});
   await touch.goto(`${base}/ui/compact.html`);
   await touch.waitForFunction(()=>document.documentElement.dataset.uiReady==='true');
   await touch.locator('[data-work-view="events"]').tap();
   assert.equal(await touch.locator('.fl-compact-events').isVisible(),true);
   await touch.getByText('Настройки и подключения',{exact:true}).tap();
   assert.equal(await touch.getByRole('spinbutton',{name:'Лимит исполнителя, мс'}).isVisible(),true);
   await touch.locator('[data-work-view="networks"]').tap();
   assert.equal(await touch.locator('.fl-compact-networks').isVisible(),true);
   await touch.close();
   await checkWave3(page, base, name, output);
   assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
 }
 await writeFile(`${output}/compact-report.json`, JSON.stringify(results,null,2));
 console.log(`PASS: ${results.length} viewport/path/browser combinations, controls, menus, panels, history, scrolling, axe`);
} finally { server.close(); }
