/** Размер кода и визуальный перенос: слои, текст, документация и повторное открытие. */

import assert from "node:assert/strict";
import test from "node:test";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { preferencesStorageKey } from "../../src/preferences.js";
import { layoutStorageKey } from "../../pages/configure/panel-state.js";
import { chooseSelectIn } from "./choose-select.mjs";
import { closeSettings, openSettings, waitSettingsClosed } from "./settings-screen-helpers.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const SHOTS = ".cursor/tasks/_archive/0004-epic-_-ui-minimization-round/0033-task-_-editor-display-settings/media";

let server;
let browser;
let port;

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  await mkdir(SHOTS, { recursive: true });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

async function openPage(pathname, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}${pathname}`);
  await page.locator("[data-topbar-menu]").waitFor();
  return { context, page, errors };
}

async function storageSnapshot(page) {
  return page.evaluate((keys) => ({
    draft: localStorage.getItem(keys.draft),
    preferences: localStorage.getItem(keys.preferences),
  }), {
    draft: draftStorageKey(new URL(page.url()).pathname),
    preferences: preferencesStorageKey(new URL(page.url()).pathname),
  });
}

async function layerState(page) {
  return page.evaluate(() => {
    const area = document.querySelector("#document");
    const editor = area.closest(".fl-editor");
    const gutter = editor.querySelector(".fl-editor__gutter");
    const paint = editor.querySelector(".fl-editor__paint");
    const areaStyle = getComputedStyle(area);
    const gutterStyle = getComputedStyle(gutter);
    const paintStyle = getComputedStyle(paint);
    const numbers = [...gutter.children].filter((node) => node.tagName === "SPAN" && !node.classList.contains("fl-editor__break"));
    const index = Math.max(0, area.value.lastIndexOf("A"));
    const box = area.getBoundingClientRect();
    const mirror = document.createElement("div");
    mirror.style.position = "fixed";
    mirror.style.left = `${box.left}px`;
    mirror.style.top = `${box.top}px`;
    mirror.style.visibility = "hidden";
    mirror.style.overflow = "hidden";
    mirror.style.whiteSpace = areaStyle.whiteSpace;
    mirror.style.overflowWrap = areaStyle.overflowWrap;
    mirror.style.wordBreak = areaStyle.wordBreak;
    mirror.style.boxSizing = "border-box";
    mirror.style.width = `${area.clientWidth}px`;
    mirror.style.height = `${area.offsetHeight}px`;
    mirror.style.padding = areaStyle.padding;
    mirror.style.font = areaStyle.font;
    mirror.style.lineHeight = areaStyle.lineHeight;
    mirror.style.letterSpacing = areaStyle.letterSpacing;
    mirror.style.fontVariantLigatures = areaStyle.fontVariantLigatures;
    mirror.style.fontFeatureSettings = areaStyle.fontFeatureSettings;
    mirror.style.tabSize = areaStyle.tabSize || "2";
    const mark = document.createElement("span");
    mark.textContent = "\u200b";
    mirror.append(document.createTextNode(area.value.slice(0, index)), mark);
    document.body.append(mirror);
    mirror.scrollTop = area.scrollTop;
    mirror.scrollLeft = area.scrollLeft;
    const caret = mark.getBoundingClientRect();
    const mirrorHeight = mirror.scrollHeight;
    mirror.remove();
    const walker = document.createTreeWalker(paint, NodeFilter.SHOW_TEXT);
    let seen = 0;
    let paintRect = null;
    let node = walker.nextNode();
    while (node) {
      const hidden = node.parentElement?.classList.contains("fl-editor__break");
      if (!hidden && index >= seen && index < seen + node.textContent.length) {
        const range = document.createRange();
        range.setStart(node, index - seen);
        range.setEnd(node, index - seen + 1);
        paintRect = range.getBoundingClientRect();
        break;
      }
      seen += node.textContent.length;
      node = walker.nextNode();
    }
    const point = paint.querySelector(".err-point, .err");
    const pointRect = point ? point.getBoundingClientRect() : null;
    const first = numbers[0]?.getBoundingClientRect() ?? null;
    const second = numbers[1]?.getBoundingClientRect() ?? null;
    return {
      font: [areaStyle.fontSize, gutterStyle.fontSize, paintStyle.fontSize],
      line: [areaStyle.lineHeight, gutterStyle.lineHeight, paintStyle.lineHeight],
      whiteSpace: areaStyle.whiteSpace,
      wrap: document.documentElement.dataset.codeWrap,
      scrollWidth: area.scrollWidth,
      clientWidth: area.clientWidth,
      scrollLeft: area.scrollLeft,
      value: area.value,
      gutterLines: (() => {
        const counted = Number(gutter.dataset.lineCount ?? 0);
        return counted > 0 ? counted : gutter.textContent.split("\n").length;
      })(),
      paintText: paint.textContent,
      heights: numbers.map((item) => item.getBoundingClientRect().height),
      caret: { top: caret.top, left: caret.left, mirrorHeight },
      scrollHeight: area.scrollHeight,
      rows: paint.querySelectorAll(".fl-editor__row").length,
      overflowWrap: areaStyle.overflowWrap,
      wordBreak: areaStyle.wordBreak,
      paint: paintRect ? { top: paintRect.top, left: paintRect.left } : null,
      secondTop: second?.top ?? null,
      first: first ? { top: first.top, bottom: first.bottom } : null,
      point: pointRect ? { top: pointRect.top, left: pointRect.left } : null,
    };
  });
}

test("размер, перенос и слои на широком и узком экране", { timeout: 180_000 }, async () => {
  for (const width of [1440, 390]) {
    const { context, page, errors } = await openPage("/factorio-ide/pages/configure/", width);
    try {
      const area = page.locator("#document");
      await area.waitFor();
      await page.waitForTimeout(700);
      const before = await area.inputValue();
      const stored = await storageSnapshot(page);
      const undo = page.getByRole("button", { name: "Отменить правку" });
      assert.equal(await undo.isDisabled(), true);
      assert.equal(await page.locator("#code-panel").getByRole("button", { name: /перенос/i }).count(), 0);

      const panel = await openSettings(page);
      await panel.getByRole("radio", { name: "12" }).check();
      assert.equal(await panel.locator("[data-settings-preview]").count(), 1);
      await panel.getByRole("radio", { name: "20" }).check();
      await panel.getByRole("checkbox", { name: "Переносить длинные строки" }).check();
      assert.equal(await panel.locator("[data-settings-preview]").evaluate((node) => getComputedStyle(node).fontSize), "20px");
      assert.match(await panel.locator("[data-settings-preview]").evaluate((node) => getComputedStyle(node).whiteSpace), /pre-wrap/);
      assert.equal(await area.inputValue(), before);
      assert.equal(await undo.isDisabled(), true);
      const afterSettings = await storageSnapshot(page);
      assert.equal(afterSettings.draft, stored.draft);
      assert.match(afterSettings.preferences, /"fontSize":20/);
      assert.match(afterSettings.preferences, /"wrap":true/);
      await page.screenshot({ path: `${SHOTS}/settings-${width}.png` });
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => {
        const summary = document.querySelector("[data-topbar-menu] summary");
        return document.querySelector("[data-settings-screen]")?.hidden !== false && document.activeElement === summary;
      });

      const source = `${"A".repeat(180)}\nsecond`;
      await area.fill(source);
      await page.waitForFunction(() => Number(document.querySelector("#gutter")?.dataset.lineCount ?? 0) === 2);
      const wrapped = await layerState(page);
      assert.deepEqual(wrapped.font, ["20px", "20px", "20px"]);
      assert.equal(wrapped.line[0], wrapped.line[1]);
      assert.equal(wrapped.line[0], wrapped.line[2]);
      assert.equal(wrapped.wrap, "on");
      assert.match(wrapped.whiteSpace, /pre-wrap/);
      assert.equal(wrapped.value, source);
      assert.equal(wrapped.gutterLines, 2);
      assert.equal(wrapped.paintText, source);
      assert.ok(wrapped.scrollWidth <= wrapped.clientWidth + 2, `${width} scroll ${wrapped.scrollWidth}/${wrapped.clientWidth}`);
      assert.equal(wrapped.scrollLeft, 0);
      assert.ok(wrapped.heights[0] > wrapped.heights[1] + 4, `${width} heights ${wrapped.heights.join(",")}`);
      assert.ok(wrapped.paint, `${width} нет знака в подсветке`);
      assert.ok(Math.abs(wrapped.caret.top - wrapped.paint.top) <= 4, `${width} top ${wrapped.caret.top}/${wrapped.paint.top}`);
      assert.ok(Math.abs(wrapped.caret.left - wrapped.paint.left) <= 4, `${width} left ${wrapped.caret.left}/${wrapped.paint.left}`);

      await page.locator("[data-work-view='events']").click();
      const scenario = page.locator("#event-source");
      await scenario.waitFor();
      const scenarioFont = await scenario.evaluate((node) => {
        const editor = node.closest(".fl-editor");
        const paint = editor.querySelector(".fl-editor__paint");
        const gutter = editor.querySelector(".fl-editor__gutter");
        return {
          font: getComputedStyle(node).fontSize,
          paint: getComputedStyle(paint).fontSize,
          gutter: getComputedStyle(gutter).fontSize,
          wrap: node.wrap,
        };
      });
      assert.deepEqual([scenarioFont.font, scenarioFont.paint, scenarioFont.gutter], ["20px", "20px", "20px"]);
      assert.equal(scenarioFont.wrap, "soft");
      const scenarioBefore = await scenario.inputValue();
      await scenario.fill(`${"S".repeat(180)}\nreturn;`);
      await page.waitForFunction(() => {
        const node = document.querySelector("#event-source");
        const gutter = node.closest(".fl-editor").querySelector(".fl-editor__gutter");
        return node.scrollWidth <= node.clientWidth + 2
          && Number(gutter?.dataset.lineCount ?? 0) === 2;
      });
      await scenario.fill(scenarioBefore);
      await page.locator("[data-work-view='code']").click();
      await area.waitFor();
      await page.waitForFunction(() => document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__row"));
      const returned = await layerState(page);
      assert.equal(returned.wrap, "on");
      assert.equal(returned.value, source);
      assert.ok(Math.abs(returned.caret.top - returned.paint.top) <= 4, `${width} scheme top ${returned.caret.top}/${returned.paint.top}`);

      const completion = `/* ${"w".repeat(220)} */ arithmetic adder = new Arithmetic({ operation: Arithmetic.Operation.`;
      await area.fill(completion);
      await area.evaluate((node) => {
        node.focus();
        node.setSelectionRange(node.value.length, node.value.length);
      });
      await page.keyboard.press("Control+Space");
      const menu = page.locator("[data-suggest='caret']");
      await menu.waitFor({ state: "visible" });
      const placed = await page.evaluate(() => {
        const field = document.querySelector("#document");
        const list = document.querySelector("[data-suggest='caret']");
        const style = getComputedStyle(field);
        const box = field.getBoundingClientRect();
        const mirror = document.createElement("div");
        mirror.style.position = "fixed";
        mirror.style.left = `${box.left}px`;
        mirror.style.top = `${box.top}px`;
        mirror.style.visibility = "hidden";
        mirror.style.overflow = "hidden";
        mirror.style.whiteSpace = style.whiteSpace;
        mirror.style.overflowWrap = style.overflowWrap;
        mirror.style.wordBreak = style.wordBreak;
        mirror.style.boxSizing = "border-box";
        mirror.style.width = `${field.clientWidth}px`;
        mirror.style.height = `${field.offsetHeight}px`;
        mirror.style.padding = style.padding;
        mirror.style.font = style.font;
        mirror.style.lineHeight = style.lineHeight;
        mirror.style.letterSpacing = style.letterSpacing;
        mirror.style.fontVariantLigatures = style.fontVariantLigatures;
        mirror.style.fontFeatureSettings = style.fontFeatureSettings;
        mirror.style.tabSize = style.tabSize || "2";
        const mark = document.createElement("span");
        mark.textContent = "\u200b";
        mirror.append(document.createTextNode(field.value.slice(0, field.selectionStart)), mark);
        document.body.append(mirror);
        mirror.scrollTop = field.scrollTop;
        mirror.scrollLeft = field.scrollLeft;
        const caret = mark.getBoundingClientRect();
        const line = Number.parseFloat(style.lineHeight) || 0;
        mirror.remove();
        const menuBox = list.getBoundingClientRect();
        const preview = list.querySelector(".fl-suggest__preview");
        const nearBelow = Math.abs(menuBox.top - (caret.bottom + 4));
        const nearAbove = Math.abs(menuBox.bottom - (caret.top - 4));
        return {
          caretTop: caret.top,
          caretLeft: caret.left,
          menuTop: menuBox.top,
          menuLeft: menuBox.left,
          menuRight: menuBox.right,
          near: Math.min(nearBelow, nearAbove),
          firstLine: box.top + (Number.parseFloat(style.paddingTop) || 0) + line,
          preview: preview ? getComputedStyle(preview).fontSize : "",
          viewportHeight: window.innerHeight,
          viewportWidth: window.innerWidth,
        };
      });
      assert.ok(placed.caretTop > placed.firstLine + 2, `${width} каретка не на следующей экранной строке ${placed.caretTop}/${placed.firstLine}`);
      assert.ok(placed.near <= 8, `${width} меню ${placed.menuTop} далеко от каретки ${placed.caretTop}`);
      assert.ok(placed.menuLeft <= placed.caretLeft + 8 && placed.menuRight >= placed.caretLeft - 8, `${width} меню не у каретки ${placed.menuLeft}/${placed.caretLeft}`);
      assert.ok(placed.menuTop >= 0 && placed.menuRight <= placed.viewportWidth + 1 && placed.menuLeft >= -1, `${width} меню вне окна`);
      assert.equal(placed.preview, "20px");
      await page.keyboard.press("Escape");
      await area.fill(source);
      await page.waitForFunction(() => Number(document.querySelector("#gutter")?.dataset.lineCount ?? 0) === 2);

      await page.waitForFunction(() => [...Object.keys(localStorage)].some((key) => key.includes("draft") && (localStorage.getItem(key) ?? "").includes("AAAA")));
      await page.reload();
      await area.waitFor();
      await page.waitForFunction(() => document.documentElement.dataset.codeWrap === "on");
      assert.equal(await area.inputValue(), source);
      const restored = await layerState(page);
      assert.deepEqual(restored.font, ["20px", "20px", "20px"]);
      assert.equal(restored.wrap, "on");

      const again = await openSettings(page);
      await again.getByRole("checkbox", { name: "Переносить длинные строки" }).uncheck();
      await page.keyboard.press("Escape");
      const plain = await layerState(page);
      assert.equal(plain.wrap, "off");
      assert.equal(plain.value, source);
      assert.ok(plain.scrollWidth > plain.clientWidth + 8, `${width} horizontal ${plain.scrollWidth}/${plain.clientWidth}`);
      assert.equal(plain.gutterLines, 2);
      await area.evaluate((node) => { node.scrollLeft = 120; });
      await page.waitForFunction(() => {
        const field = document.querySelector("#document");
        const paint = field?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
        return field && (paint?.style.transform ?? "").includes(`${-field.scrollLeft}px`);
      });
      const slid = await layerState(page);
      assert.ok(slid.scrollLeft >= 80, `${width} scrollLeft ${slid.scrollLeft}`);
      assert.ok(Math.abs(slid.caret.left - slid.paint.left) <= 4, `${width} scroll left ${slid.caret.left}/${slid.paint.left}`);
      assert.equal(await page.locator("#event-source").evaluate((node) => node.wrap), "off");

      const wrappedAgain = await openSettings(page);
      await wrappedAgain.getByRole("checkbox", { name: "Переносить длинные строки" }).check();
      await page.keyboard.press("Escape");
      await area.fill("arithmetic adder = new Arithmetic({ left_operand: { constant: 20 } })");
      await page.waitForFunction(() => {
        const field = document.querySelector("#document");
        const gutter = document.querySelector("#gutter");
        const lines = Number(gutter?.dataset.lineCount ?? 0) || gutter?.textContent.split("\n").length;
        return field?.value === "arithmetic adder = new Arithmetic({ left_operand: { constant: 20 } })"
          && lines === 1
          && document.querySelector(".fl-editor__paint .err, .fl-editor__paint .err-point");
      });
      const marked = await layerState(page);
      assert.ok(marked.point && marked.first);
      assert.ok(marked.point.top >= marked.first.top - 2 && marked.point.top < marked.first.bottom + 2, `${width} mark ${marked.point.top}`);
      assert.equal(marked.gutterLines, 1);
      assert.equal(marked.value, await area.inputValue());

      const resetDialog = await openSettings(page);
      await resetDialog.getByRole("button", { name: "Сбросить настройки" }).click();
      assert.equal(await area.inputValue(), "arithmetic adder = new Arithmetic({ left_operand: { constant: 20 } })");
      await page.waitForFunction(() => getComputedStyle(document.querySelector("#document")).fontSize === "12px"
        && document.documentElement.dataset.codeWrap === "off");
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

async function setDisplay(page, { font, wrap } = {}) {
  const panel = await openSettings(page);
  if (font != null) await panel.getByRole("radio", { name: String(font) }).check();
  const box = panel.getByRole("checkbox", { name: "Переносить длинные строки" });
  if (wrap === true) await box.check();
  if (wrap === false) await box.uncheck();
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelector("[data-settings-screen]")?.hidden !== false);
}

async function metric(page, selector) {
  return page.evaluate((selector) => {
    const area = document.querySelector(selector);
    const editor = area.closest(".fl-editor");
    const gutter = editor.querySelector(".fl-editor__gutter");
    const paint = editor.querySelector(".fl-editor__paint");
    const style = getComputedStyle(area);
    const unit = Number.parseFloat(style.lineHeight) || 0;
    const pad = (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
    const numbers = [...gutter.querySelectorAll("span")].filter((node) => !node.classList.contains("fl-editor__break"));
    const rows = [...paint.querySelectorAll(".fl-editor__row")];
    const tops = (nodes) => nodes.map((node) => node.getBoundingClientRect().top);
    const numberTops = tops(numbers);
    const rowTops = tops(rows);
    const paintTops = [];
    if (rows.length === 0) {
      const offsets = [];
      let cursor = 0;
      for (const line of area.value.split("\n")) {
        offsets.push(cursor);
        cursor += line.length + 1;
      }
      const nodes = [];
      const walker = document.createTreeWalker(paint, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        if (!node.parentElement?.classList.contains("fl-editor__break")) nodes.push(node);
        node = walker.nextNode();
      }
      const topAt = (offset) => {
        let seen = 0;
        for (const item of nodes) {
          const length = item.textContent.length;
          if (offset >= seen && offset < seen + length) {
            const range = document.createRange();
            range.setStart(item, offset - seen);
            range.setEnd(item, Math.min(item.textContent.length, offset - seen + 1));
            return range.getBoundingClientRect().top;
          }
          seen += length;
        }
        return null;
      };
      for (const offset of offsets.slice(0, 3)) paintTops.push(topAt(offset));
    }
    const stepOf = (list) => (list.length >= 2 && list[0] != null && list[1] != null ? list[1] - list[0] : unit);
    const blockOf = (list) => {
      const step = stepOf(list);
      return list.length >= 3 && list[0] != null && list[2] != null ? list[2] - list[0] + step : step * 3;
    };
    const saved = area.style.height;
    area.style.height = "0px";
    const content = area.scrollHeight - pad;
    area.style.height = saved;
    const gutterSum = numbers.reduce((sum, node) => sum + node.getBoundingClientRect().height, 0);
    const lastNumber = numbers.at(-1)?.getBoundingClientRect() ?? null;
    const marks = [...paint.querySelectorAll(".err, .err-point")].map((node) => node.getBoundingClientRect());
    const probe = [...document.querySelectorAll(".fl-editor__probe")].find((node) => node.style.fontSize === style.fontSize)
      ?? document.querySelector(".fl-editor__probe");
    const probeStyle = probe ? getComputedStyle(probe) : null;
    return {
      unit,
      content,
      gutterSum,
      logical: area.value.split("\n").length,
      visual: rows.length,
      numbers: numbers.length,
      gutterBlock: blockOf(numberTops),
      paintBlock: blockOf(rowTops.length ? rowTops : paintTops),
      gutterStep: stepOf(numberTops),
      numberHeights: numbers.slice(0, 3).map((node) => node.getBoundingClientRect().height),
      firstNumber: numbers[0] ? numbers[0].getBoundingClientRect().height : 0,
      secondNumber: numbers[1] ? numbers[1].getBoundingClientRect().height : 0,
      lastNumber: lastNumber ? { top: lastNumber.top, bottom: lastNumber.bottom, text: numbers.at(-1).textContent } : null,
      marks: marks.map((rect) => ({ top: rect.top, bottom: rect.bottom })),
      value: area.value,
      start: area.selectionStart,
      end: area.selectionEnd,
      wrap: area.wrap,
      probe: probeStyle ? {
        width: probe.style.width,
        paddingTop: probeStyle.paddingTop,
        paddingRight: probeStyle.paddingRight,
        fontSize: probeStyle.fontSize,
        lineHeight: probeStyle.lineHeight,
        tabSize: probeStyle.tabSize,
        whiteSpace: probeStyle.whiteSpace,
      } : null,
      areaPadding: style.paddingTop,
      areaTab: style.tabSize,
      areaFont: style.fontSize,
    };
  }, selector);
}

test("высота строки не меняется от визуального переноса", { timeout: 180_000 }, async () => {
  for (const width of [1440, 390]) {
    const { context, page, errors } = await openPage("/factorio-ide/pages/configure/", width);
    try {
      const area = page.locator("#document");
      await area.waitFor();
      const short = "alpha\nbeta\ngamma";
      const long = `${"L".repeat(180)}\nshort`;
      const fifty = [
        ...Array.from({ length: 49 }, (_, index) => (
          index % 5 === 0 ? `\t${"w".repeat(120)}` : `\t// ${index}`
        )),
        "arithmetic adder = new Arithmetic({ left_operand: { constant: 20 } })",
      ].join("\n");
      for (const font of [12, 18]) {
        await area.fill(short);
        await setDisplay(page, { font, wrap: false });
        const off = await metric(page, "#document");
        await setDisplay(page, { font, wrap: true });
        const on = await metric(page, "#document");
        assert.equal(on.value, short);
        assert.equal(on.numbers, 3);
        assert.equal(on.visual, 3);
        assert.ok(Math.abs(on.gutterBlock - off.gutterBlock) <= 1, `${width} ${font} gutter ${on.gutterBlock}/${off.gutterBlock}`);
        assert.ok(Math.abs(on.paintBlock - off.paintBlock) <= 1, `${width} ${font} paint ${on.paintBlock}/${off.paintBlock}`);
        assert.ok(Math.abs(on.gutterBlock - on.unit * 3) <= 1, `${width} ${font} step ${on.gutterBlock}/${on.unit}`);
        assert.ok(on.numberHeights.every((height) => Math.abs(height - on.unit) <= 1), `${width} ${font} rows ${on.numberHeights}`);
        assert.equal(on.probe.fontSize, `${font}px`);
        assert.ok(Math.abs(Number.parseFloat(on.probe.lineHeight) - on.unit) <= 0.05, `${width} ${font} probe ${on.probe.lineHeight}`);
        assert.equal(on.probe.paddingTop, on.areaPadding);
        assert.equal(on.probe.tabSize, on.areaTab);
        assert.equal(on.probe.whiteSpace, "pre-wrap");

        await area.fill(long);
        await page.waitForFunction(() => {
          const field = document.querySelector("#document");
          const gutter = field.closest(".fl-editor").querySelector(".fl-editor__gutter");
          return Number(gutter?.dataset.lineCount ?? 0) === 2;
        });
        const wrapped = await metric(page, "#document");
        assert.equal(wrapped.numbers, 2, `${width} ${font} logical`);
        assert.ok(wrapped.visual > wrapped.numbers, `${width} ${font} visual ${wrapped.visual}`);
        assert.ok(wrapped.firstNumber > wrapped.secondNumber + 4, `${width} ${font} ${wrapped.firstNumber}/${wrapped.secondNumber}`);
        assert.ok(Math.abs(wrapped.content - wrapped.gutterSum) <= 2, `${width} ${font} sum ${wrapped.content}/${wrapped.gutterSum}`);
      }

      await area.evaluate((node) => {
        node.focus();
        node.setSelectionRange(2, 6);
      });
      const selected = await area.evaluate((node) => [node.selectionStart, node.selectionEnd, node.value]);
      await setDisplay(page, { wrap: false });
      const kept = await area.evaluate((node) => [node.selectionStart, node.selectionEnd, node.value]);
      assert.deepEqual(kept, selected);
      await setDisplay(page, { wrap: true });
      await area.focus();
      await area.press("q");
      const typed = await area.inputValue();
      assert.notEqual(typed, selected[2]);
      await setDisplay(page, { wrap: false });
      await setDisplay(page, { wrap: true });
      assert.equal(await area.inputValue(), typed);
      await page.getByRole("button", { name: "Отменить правку" }).click();
      assert.equal(await area.inputValue(), selected[2]);

      await area.fill(fifty);
      await page.waitForFunction(() => document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint .err, .fl-editor__paint .err-point"));
      await area.evaluate((node) => {
        node.scrollTop = node.scrollHeight;
      });
      await page.waitForFunction(() => {
        const field = document.querySelector("#document");
        const paint = field.closest(".fl-editor").querySelector(".fl-editor__paint");
        return (paint?.style.transform ?? "").includes(`${-field.scrollTop}px`);
      });
      const bottom = await metric(page, "#document");
      assert.equal(bottom.logical, 50);
      assert.equal(bottom.numbers, 50);
      assert.ok(bottom.visual >= 50, `${width} visual ${bottom.visual}`);
      assert.equal(bottom.lastNumber.text, "50");
      assert.ok(bottom.marks.length > 0, `${width} нет подчёркивания`);
      assert.ok(bottom.marks.some((mark) => mark.top >= bottom.lastNumber.top - 2 && mark.top <= bottom.lastNumber.bottom + 2), `${width} marks ${bottom.marks.map((mark) => mark.top).join(",")} number ${bottom.lastNumber.top}/${bottom.lastNumber.bottom}`);
      assert.ok(Math.abs(bottom.content - bottom.gutterSum) <= 2, `${width} fifty ${bottom.content}/${bottom.gutterSum}`);

      if (width === 1440) {
        const beforeRows = bottom.visual;
        await page.setViewportSize({ width: 700, height: 900 });
        await page.waitForFunction((rows) => {
          const field = document.querySelector("#document");
          const paint = field.closest(".fl-editor").querySelector(".fl-editor__paint");
          return paint.querySelectorAll(".fl-editor__row").length > rows;
        }, beforeRows);
        const resized = await metric(page, "#document");
        assert.equal(resized.numbers, 50);
        assert.ok(resized.visual > beforeRows, `${resized.visual}/${beforeRows}`);
        assert.equal(resized.value, fifty);
        await page.setViewportSize({ width: 1440, height: 900 });
      }

      await page.locator("[data-work-view='events']").click();
      const scenario = page.locator("#event-source");
      await scenario.waitFor();
      const script = "const a = 1;\nconst b = 2;\nconst c = 3;";
      await scenario.fill(script);
      await scenario.evaluate((node) => node.setSelectionRange(4, 8));
      const scenarioBefore = await scenario.evaluate((node) => [node.selectionStart, node.selectionEnd, node.value, node.wrap]);
      const scenarioOn = await metric(page, "#event-source");
      await setDisplay(page, { wrap: false });
      const scenarioOff = await metric(page, "#event-source");
      const scenarioKept = await scenario.evaluate((node) => [node.selectionStart, node.selectionEnd, node.value, node.wrap]);
      assert.deepEqual(scenarioKept, [4, 8, script, "off"]);
      assert.equal(scenarioBefore[3], "soft");
      assert.ok(Math.abs(scenarioOn.gutterBlock - scenarioOff.gutterBlock) <= 1, `${width} event ${scenarioOn.gutterBlock}/${scenarioOff.gutterBlock}`);
      await scenario.fill(`${"S".repeat(180)}\nreturn;`);
      await setDisplay(page, { wrap: true });
      await page.waitForFunction(() => {
        const node = document.querySelector("#event-source");
        const rows = node.closest(".fl-editor").querySelectorAll(".fl-editor__row").length;
        const numbers = node.closest(".fl-editor").querySelector(".fl-editor__gutter").textContent.split("\n").length;
        return rows > numbers;
      });
      const scenarioLong = await metric(page, "#event-source");
      assert.equal(scenarioLong.numbers, 2);
      assert.ok(scenarioLong.visual > 2, `${width} event visual ${scenarioLong.visual}`);
      assert.equal(scenarioLong.value, `${"S".repeat(180)}\nreturn;`);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("чтение в руководстве держит тот же шаг строки", { timeout: 120_000 }, async () => {
  const { context, page, errors } = await openPage("/factorio-ide/pages/docs/index.html#quick-start", 390);
  try {
    const sample = page.locator("[data-doc-article='quick-start'] pre code").first();
    await sample.waitFor();
    const text = await sample.textContent();
    await sample.evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    });
    await setDisplay(page, { font: 18, wrap: true });
    assert.equal(await sample.evaluate((node) => getComputedStyle(node).fontSize), "18px");
    await setDisplay(page, { wrap: false });
    const plain = await sample.evaluate((node) => {
      const pre = node.parentElement;
      return { text: node.textContent, wrap: getComputedStyle(pre).whiteSpace, overflow: pre.scrollWidth - pre.clientWidth };
    });
    assert.equal(plain.text, text);
    assert.equal(plain.wrap, "pre-wrap");
    assert.ok(plain.overflow <= 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("документация берёт тот же размер и не меняет пример", { timeout: 120_000 }, async () => {
  const { context, page, errors } = await openPage("/factorio-ide/pages/docs/index.html#editor", 390);
  try {
    await page.locator("[data-doc-heading='editor']").waitFor({ state: "attached" });
    const sample = page.locator(".fl-docs__code pre code").first();
    const text = await sample.textContent();
    const panel = await openSettings(page);
    await panel.getByRole("radio", { name: "18" }).check();
    await panel.getByRole("checkbox", { name: "Переносить длинные строки" }).check();
    await page.keyboard.press("Escape");
    const font = await sample.evaluate((node) => getComputedStyle(node).fontSize);
    assert.equal(font, "18px");
    assert.equal(await sample.textContent(), text);
    const token = page.locator(".fl-docs__token").first();
    if (await token.count()) assert.equal(await token.evaluate((node) => getComputedStyle(node).fontSize), "18px");
    await page.reload();
    await page.locator("[data-doc-heading='editor']").waitFor({ state: "attached" });
    assert.equal(await page.locator(".fl-docs__code pre code").first().evaluate((node) => getComputedStyle(node).fontSize), "18px");
    assert.equal(await page.locator(".fl-docs__code pre code").first().textContent(), text);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.codeWrap), "on");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("браузерная «Назад» из настроек возвращает якорь документации", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openPage("/factorio-ide/pages/docs/index.html#editor", 390);
  try {
    await page.locator("[data-doc-heading='editor']").waitFor({ state: "attached" });
    assert.match(page.url(), /#editor$/);
    await openSettings(page);
    assert.match(page.url(), /#settings/);
    await page.goBack();
    await page.waitForFunction(() => document.querySelector("[data-settings-screen]")?.hidden !== false);
    assert.match(page.url(), /#editor$/);
    await page.locator("[data-doc-heading='editor']").waitFor({ state: "attached" });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("после «Вперёд» кнопка «Назад» снова уходит history.back", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openPage("/factorio-ide/pages/docs/index.html#editor", 390);
  try {
    await page.locator("[data-doc-heading='editor']").waitFor({ state: "attached" });
    await openSettings(page);
    await page.goBack();
    await page.waitForFunction(() => document.querySelector("[data-settings-screen]")?.hidden !== false);
    assert.match(page.url(), /#editor$/);
    await page.goForward();
    await page.waitForFunction(() => document.querySelector("[data-settings-screen]")?.hidden === false);
    assert.match(page.url(), /#settings/);
    await page.locator("[data-settings-back]").click();
    await page.waitForFunction(() => document.querySelector("[data-settings-screen]")?.hidden !== false);
    assert.match(page.url(), /#editor$/);
    await page.locator("[data-doc-heading='editor']").waitFor({ state: "attached" });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("экран настроек прокручивается и закрывается назад", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openPage("/", 390);
  try {
    await page.setViewportSize({ width: 390, height: 700 });
    const menu = page.locator("[data-topbar-menu] summary");
    const panel = await openSettings(page);
    const screen = page.locator("[data-settings-screen]");
    const before = await screen.evaluate((node) => {
      const bar = node.querySelector(".fl-settings-page__bar").getBoundingClientRect();
      const nav = node.querySelector(".fl-settings-page__nav").getBoundingClientRect();
      return { bar: bar.top, nav: nav.top };
    });
    const scrolled = await page.evaluate(() => {
      const body = document.querySelector(".fl-settings-page__body");
      body.scrollTop = body.scrollHeight;
      return { bodyTop: body.scrollTop, bodyOverflow: body.scrollHeight > body.clientHeight + 4 };
    });
    assert.ok(scrolled.bodyOverflow, "body scrolls");
    assert.ok(scrolled.bodyTop > 0, "body moved");
    const after = await screen.evaluate((node) => {
      const view = node.getBoundingClientRect();
      const box = (selector) => {
        const rect = node.querySelector(selector).getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom };
      };
      return {
        view: { top: view.top, bottom: view.bottom },
        bar: box(".fl-settings-page__bar"),
        nav: box(".fl-settings-page__nav"),
        back: box("[data-settings-back]"),
        reset: box("[data-settings-reset]"),
      };
    });
    assert.equal(after.bar.top, before.bar);
    assert.equal(after.nav.top, before.nav);
    assert.ok(after.back.top >= -1 && after.back.bottom <= 701);
    assert.ok(after.reset.top >= after.view.top - 1 && after.reset.bottom <= after.view.bottom + 1);
    await panel.getByRole("button", { name: "Сбросить настройки" }).waitFor();
    await page.locator("[data-settings-back]").click();
    await waitSettingsClosed(page);
    const panelAgain = await openSettings(page);
    await panelAgain.getByRole("radio", { name: "18" }).check();
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#document")).fontSize === "18px");
    await page.locator("[data-settings-back]").click();
    await waitSettingsClosed(page);
    const reopened = await openSettings(page);
    assert.equal(await reopened.getByRole("radio", { name: "18" }).isChecked(), true);
    await closeSettings(page);
    await waitSettingsClosed(page);
    assert.equal(await menu.evaluate((node) => document.activeElement === node), true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

async function breakValues(dialog) {
  return dialog.locator(".fl-settings__break input").evaluateAll((nodes) => nodes.map((node) => node.value));
}

async function formReach(page) {
  return page.evaluate(() => {
    const screen = document.querySelector("[data-settings-screen]");
    const form = document.querySelector("[data-settings-form]");
    const body = document.querySelector(".fl-settings-page__body");
    const view = screen.getBoundingClientRect();
    const bar = screen.querySelector(".fl-settings-page__bar").getBoundingClientRect().top;
    const nav = screen.querySelector(".fl-settings-page__nav").getBoundingClientRect().top;
    body.scrollTop = body.scrollHeight;
    const barAfter = screen.querySelector(".fl-settings-page__bar").getBoundingClientRect().top;
    const navAfter = screen.querySelector(".fl-settings-page__nav").getBoundingClientRect().top;
    const reach = (node) => {
      node.scrollIntoView({ block: "nearest", inline: "nearest" });
      const box = node.getBoundingClientRect();
      return box.width > 0 && box.height > 0
        && box.bottom > view.top - 1 && box.top < view.bottom + 1
        && box.left >= -1 && box.right <= window.innerWidth + 1;
    };
    const panelBody = form.querySelector(".fl-panel__body");
    return {
      formScroll: form.scrollWidth <= form.clientWidth + 1 && panelBody.scrollWidth <= panelBody.clientWidth + 1,
      pageScroll: document.documentElement.scrollWidth <= window.innerWidth + 1,
      title: reach(form.querySelector("#display-settings-title")),
      mode: reach(form.querySelector(".fl-settings__mode")),
      reset: reach(form.querySelector("[data-settings-reset]")),
      back: reach(screen.querySelector("[data-settings-back]")),
      headFixed: Math.abs(bar - barAfter) < 1 && Math.abs(nav - navAfter) < 1,
      backVisible: screen.querySelector("[data-settings-back]").getBoundingClientRect().top >= view.top - 1,
      bodyScrolls: body.scrollHeight > body.clientHeight + 4,
    };
  });
}

test("селект типа, единый сброс и ширина формы", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openPage("/factorio-ide/pages/configure/", 1440);
  try {
    const area = page.locator("#document");
    await area.waitFor();
    await page.waitForTimeout(400);
    const source = await area.inputValue();
    const stored = await storageSnapshot(page);
    const layoutKey = layoutStorageKey(new URL(page.url()).pathname);
    const layoutValue = JSON.stringify({
      version: 1,
      primary: "code",
      networks: false,
      signals: { global: false, local: true },
    });
    await page.evaluate(({ key, value }) => sessionStorage.setItem(key, value), { key: layoutKey, value: layoutValue });
    const panel = await openSettings(page);
    const button = panel.getByRole("button", { name: "Тип" });
    const control = await button.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        height: style.height,
        padding: style.padding,
        background: style.backgroundColor,
        color: style.color,
        border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`,
      };
    });
    assert.equal(control.height, "42px");
    assert.equal(control.padding, "9px 11px");
    assert.equal(control.background, "rgb(18, 21, 18)");
    assert.equal(control.color, "rgb(237, 240, 230)");
    assert.equal(control.border, "1px solid rgb(62, 69, 59)");
    assert.equal(await panel.locator("select").count(), 0);
    assert.equal(await panel.getByRole("button", { name: "Сбросить настройки" }).count(), 1);
    assert.equal(await panel.getByRole("button", { name: "Готово" }).count(), 0);
    const actions = await panel.locator(".fl-panel__foot button").evaluateAll((nodes) => nodes.map((node) => node.textContent.trim()));
    assert.deepEqual(actions, ["Сбросить настройки"]);
    assert.equal(await panel.getByRole("button", { name: "По умолчанию" }).count(), 0);
    assert.equal(await panel.getByRole("button", { name: "Обычные переносы" }).count(), 0);
    assert.equal(await panel.getByText("Исходник меняет команда «Форматировать код».").count(), 1);
    const gaps = await panel.locator(".fl-panel__body").evaluate((node) => getComputedStyle(node).rowGap);
    const fieldGap = await panel.locator(".fl-settings__field").evaluate((node) => getComputedStyle(node).rowGap);
    assert.equal(gaps, "12px");
    assert.equal(fieldGap, "4px");

    const firstPreview = await panel.locator("[data-format-preview]").innerText();
    await button.click();
    await page.waitForFunction(() => document.querySelector("[data-format-type]")?.dataset.open === "true");
    const placed = await page.evaluate(() => {
      const pop = document.querySelector("[data-format-type] .fl-selectbox__popover");
      const rect = pop.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + 12, rect.top + 20);
      return {
        open: pop.matches(":popover-open"),
        hit: pop.contains(hit),
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        width: window.innerWidth,
        height: window.innerHeight,
        names: [...pop.querySelectorAll("[role='option']")].map((item) => item.dataset.value),
      };
    });
    assert.equal(placed.open, true);
    assert.equal(placed.hit, true);
    assert.ok(placed.left >= -1 && placed.right <= placed.width + 1, `${placed.left}/${placed.right}`);
    assert.ok(placed.top >= -1 && placed.bottom <= placed.height + 1, `${placed.top}/${placed.bottom}`);
    assert.ok(placed.names.length > 1);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("[data-format-type]")?.dataset.open !== "true"
      && document.querySelector("[data-settings-screen]")?.hidden === false);
    await button.focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.waitForFunction((name) => document.querySelector("[data-format-type]")?.value === name
      && document.querySelector("[data-format-type]")?.dataset.open !== "true", placed.names[1]);
    assert.notEqual(await panel.locator("[data-format-preview]").innerText(), firstPreview);
    await closeSettings(page);
    await waitSettingsClosed(page);

    const tuned = await openSettings(page);
    await chooseSelectIn(tuned.locator("[data-format-type]"), "Operand");
    await tuned.getByRole("radio", { name: "Свои переносы" }).check();
    assert.equal(await tuned.locator(".fl-settings__breaks").isHidden(), false);
    assert.deepEqual(await breakValues(tuned), ["red", "green", "signal"]);
    await tuned.getByRole("checkbox", { name: "signal" }).check();
    await chooseSelectIn(tuned.locator("[data-format-type]"), "SignalCount");
    assert.equal(await tuned.getByRole("radio", { name: "Автоматически" }).isChecked(), true);
    assert.equal(await tuned.locator(".fl-settings__breaks").isHidden(), true);
    await tuned.getByRole("radio", { name: "В одну строку" }).check();
    const linePreview = await tuned.locator("[data-format-preview]").innerText();
    await tuned.getByRole("radio", { name: "Свои переносы" }).check();
    assert.deepEqual(await breakValues(tuned), ["signal", "constant"]);
    await tuned.getByRole("checkbox", { name: "constant" }).check();
    assert.notEqual(await tuned.locator("[data-format-preview]").innerText(), linePreview);
    await tuned.getByRole("radio", { name: "В одну строку" }).check();
    await closeSettings(page);
    await waitSettingsClosed(page);
    await page.reload();
    await area.waitFor();
    await page.waitForTimeout(400);
    const restored = await openSettings(page);
    await chooseSelectIn(restored.locator("[data-format-type]"), "Operand");
    assert.equal(await restored.getByRole("radio", { name: "Свои переносы" }).isChecked(), true);
    assert.equal(await restored.getByRole("checkbox", { name: "signal" }).isChecked(), true);
    assert.deepEqual(await breakValues(restored), ["red", "green", "signal"]);
    await chooseSelectIn(restored.locator("[data-format-type]"), "SignalCount");
    assert.equal(await restored.getByRole("radio", { name: "В одну строку" }).isChecked(), true);

    await restored.getByRole("radio", { name: "20" }).check();
    await restored.getByRole("checkbox", { name: "Переносить длинные строки" }).check();
    const layoutBefore = await page.evaluate((key) => sessionStorage.getItem(key), layoutKey);
    await restored.getByRole("button", { name: "Сбросить настройки" }).click();
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#document")).fontSize === "12px"
      && document.documentElement.dataset.codeWrap === "off");
    assert.equal(await area.inputValue(), source);
    assert.equal(await restored.getByRole("radio", { name: "12" }).isChecked(), true);
    assert.equal(await restored.getByRole("checkbox", { name: "Переносить длинные строки" }).isChecked(), false);
    await chooseSelectIn(restored.locator("[data-format-type]"), "Operand");
    assert.equal(await restored.getByRole("radio", { name: "Автоматически" }).isChecked(), true);
    assert.equal(await restored.locator(".fl-settings__breaks").isHidden(), true);
    await chooseSelectIn(restored.locator("[data-format-type]"), "SignalCount");
    assert.equal(await restored.getByRole("radio", { name: "Автоматически" }).isChecked(), true);
    await closeSettings(page);
    await waitSettingsClosed(page);
    const afterReset = await storageSnapshot(page);
    assert.equal(afterReset.draft, stored.draft);
    assert.match(afterReset.preferences, /"fontSize":12/);
    assert.match(afterReset.preferences, /"wrap":false/);
    assert.match(afterReset.preferences, /"formats":\{\}/);
    assert.equal(await page.evaluate((key) => sessionStorage.getItem(key), layoutKey), layoutBefore);
    await page.keyboard.press("Escape");
    const reopened = await openSettings(page);
    await chooseSelectIn(reopened.locator("[data-format-type]"), "Operand");
    assert.equal(await reopened.getByRole("radio", { name: "Автоматически" }).isChecked(), true);
    await page.keyboard.press("Escape");
    await page.reload();
    await area.waitFor();
    await page.waitForTimeout(400);
    assert.equal(await area.inputValue(), source);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#document")).fontSize), "12px");
    assert.equal(await page.evaluate(() => document.documentElement.dataset.codeWrap), "off");
    assert.equal(await page.locator("[data-work-view='networks']").getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("[data-signal-group='global']").getAttribute("aria-expanded"), "false");
    assert.equal(await page.evaluate((key) => sessionStorage.getItem(key), layoutKey), layoutBefore);
    const afterReload = await openSettings(page);
    await chooseSelectIn(afterReload.locator("[data-format-type]"), "SignalCount");
    assert.equal(await afterReload.getByRole("radio", { name: "Автоматически" }).isChecked(), true);

    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 700 });
      const longest = await afterReload.locator("[data-format-type] [role='option']").evaluateAll((nodes) => (
        nodes.map((node) => node.dataset.value).sort((left, right) => right.length - left.length)[0]
      ));
      await chooseSelectIn(afterReload.locator("[data-format-type]"), longest);
      const fit = await formReach(page);
      assert.equal(fit.formScroll, true, `${width} form`);
      assert.equal(fit.pageScroll, true, `${width} page`);
      assert.equal(fit.title, true, `${width} title`);
      assert.equal(fit.mode, true, `${width} mode`);
      assert.equal(fit.reset, true, `${width} reset`);
      assert.equal(fit.back, true, `${width} back`);
      assert.equal(fit.headFixed, true, `${width} head`);
      assert.equal(fit.backVisible, true, `${width} back visible`);
      assert.equal(fit.bodyScrolls, true, `${width} body`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addStyleTag({ content: "html, body, button, input, textarea, select { font-size: 22px !important; }" });
    const wide = await formReach(page);
    assert.equal(wide.formScroll, true, "large text form");
    assert.equal(wide.pageScroll, true, "large text page");
    assert.equal(wide.title, true);
    assert.equal(wide.mode, true);
    assert.equal(wide.reset, true);
    assert.equal(wide.back, true);
    assert.equal(wide.headFixed, true);
    assert.equal(wide.backVisible, true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }

  const touch = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true });
  const touchPage = await touch.newPage();
  const touchErrors = [];
  touchPage.on("pageerror", (error) => touchErrors.push(error.message));
  try {
    await touchPage.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
    await touchPage.locator("#document").waitFor();
    await touchPage.getByRole("button", { name: "Меню" }).click();
    await touchPage.getByRole("button", { name: "Настройки" }).click();
    await touchPage.locator("[data-settings-screen]").waitFor();
    const touchPanel = touchPage.locator("[data-settings-panel='editor']");
    await touchPanel.getByRole("button", { name: "Тип" }).tap();
    await touchPage.waitForFunction(() => document.querySelector("[data-format-type]")?.dataset.open === "true");
    const box = await touchPanel.locator("[data-format-type] .fl-selectbox__popover").boundingBox();
    assert.ok(box && box.x >= -1 && box.x + box.width <= 391 && box.y >= -1 && box.y + box.height <= 801);
    await touchPanel.locator("[data-format-type] [role='option']").nth(1).tap();
    await touchPage.waitForFunction(() => document.querySelector("[data-format-type]")?.dataset.open !== "true"
      && document.querySelector("[data-format-type]")?.value !== "");
    assert.deepEqual(touchErrors, []);
  } finally {
    await touch.close();
  }
});

test("экран настроек полноэкранный и без подложки", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openPage("/factorio-ide/pages/configure/", 1440);
  try {
    const panel = await openSettings(page);
    const layer = await page.evaluate(() => {
      const screen = document.querySelector("[data-settings-screen]");
      const reach = (target) => {
        target.scrollIntoView({ block: "center", inline: "nearest" });
        const rect = target.getBoundingClientRect();
        const x = rect.left + Math.min(18, Math.max(8, rect.width / 2));
        const y = rect.top + rect.height / 2;
        const probe = document.createElement("div");
        probe.style.cssText = "position:fixed;z-index:2147483647;width:12px;height:12px;background:red;pointer-events:auto;";
        probe.style.left = `${x - 6}px`;
        probe.style.top = `${y - 6}px`;
        document.body.append(probe);
        const covered = document.elementFromPoint(x, y) === probe;
        probe.style.pointerEvents = "none";
        const through = document.elementFromPoint(x, y);
        probe.remove();
        return {
          covered,
          hitsTarget: through === target || target.contains(through),
        };
      };
      const wrap = screen.querySelector("input[name='code-wrap']");
      const select = screen.querySelector("[data-format-type] .fl-selectbox__control");
      return {
        dialogOpen: document.querySelector("dialog[open]") != null,
        fixed: getComputedStyle(screen).position,
        backdrop: Boolean(document.querySelector("[data-dialog-backdrop]:not([hidden])")),
        wrap: reach(wrap),
        select: reach(select),
      };
    });
    assert.equal(layer.dialogOpen, false);
    assert.equal(layer.fixed, "fixed");
    assert.equal(layer.backdrop, false);
    assert.equal(layer.wrap.hitsTarget, true);
    assert.equal(layer.select.hitsTarget, true);

    await panel.getByRole("button", { name: "Тип" }).click();
    await page.waitForFunction(() => document.querySelector("[data-format-type]")?.dataset.open === "true");
    const optionLayer = await page.evaluate(() => {
      const option = document.querySelector("[data-format-type] [role='option']");
      const pop = option.closest(".fl-selectbox__popover");
      const rect = option.getBoundingClientRect();
      const x = rect.left + 12;
      const y = rect.top + rect.height / 2;
      const probe = document.createElement("div");
      probe.style.cssText = "position:fixed;z-index:2147483647;width:12px;height:12px;background:red;pointer-events:auto;";
      probe.style.left = `${x - 6}px`;
      probe.style.top = `${y - 6}px`;
      document.body.append(probe);
      const covered = document.elementFromPoint(x, y) === probe;
      probe.style.pointerEvents = "none";
      const through = document.elementFromPoint(x, y);
      probe.remove();
      return {
        popover: pop.matches(":popover-open"),
        covered,
        hitsOption: pop.contains(through),
      };
    });
    assert.equal(optionLayer.popover, true);
    assert.equal(optionLayer.covered, false);
    assert.equal(optionLayer.hitsOption, true);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("[data-format-type]")?.dataset.open !== "true"
      && document.querySelector("[data-settings-screen]")?.hidden === false);
    await closeSettings(page);
    await waitSettingsClosed(page);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
