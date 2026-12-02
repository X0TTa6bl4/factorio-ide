/** Размер кода и визуальный перенос: слои, текст, документация и повторное открытие. */

import assert from "node:assert/strict";
import test from "node:test";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { preferencesStorageKey } from "../../src/preferences.js";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const SHOTS = ".cursor/tasks/0004-epic-_-ui-minimization-round/0033-task-_-editor-display-settings/media";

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

async function openSettings(page) {
  await page.getByRole("button", { name: "Меню" }).click();
  await page.getByRole("button", { name: "Настройки" }).click();
  const dialog = page.getByRole("dialog", { name: "Настройки" });
  await dialog.waitFor();
  return dialog;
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
      gutterLines: gutter.textContent.split("\n").length,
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

      const dialog = await openSettings(page);
      await dialog.getByRole("radio", { name: "12" }).check();
      assert.equal(await dialog.locator("[data-settings-preview]").count(), 1);
      await dialog.getByRole("radio", { name: "20" }).check();
      await dialog.getByRole("checkbox", { name: "Переносить длинные строки" }).check();
      assert.equal(await dialog.locator("[data-settings-preview]").evaluate((node) => getComputedStyle(node).fontSize), "20px");
      assert.match(await dialog.locator("[data-settings-preview]").evaluate((node) => getComputedStyle(node).whiteSpace), /pre-wrap/);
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
        return !document.querySelector("[data-display-settings]")?.open && document.activeElement === summary;
      });

      const source = `${"A".repeat(180)}\nsecond`;
      await area.fill(source);
      await page.waitForFunction(() => document.querySelector("#gutter")?.textContent?.includes("\n02"));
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
        return node.scrollWidth <= node.clientWidth + 2 && gutter.textContent.includes("\n02");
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
      await page.waitForFunction(() => document.querySelector("#gutter")?.textContent?.includes("\n02"));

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
      await page.waitForFunction(() => document.querySelector(".fl-editor__paint .err, .fl-editor__paint .err-point"));
      const marked = await layerState(page);
      assert.ok(marked.point && marked.first);
      assert.ok(marked.point.top >= marked.first.top - 2 && marked.point.top < marked.first.bottom + 2, `${width} mark ${marked.point.top}`);
      assert.equal(marked.gutterLines, 1);
      assert.equal(marked.value, await area.inputValue());

      const resetDialog = await openSettings(page);
      await resetDialog.getByRole("button", { name: "По умолчанию" }).click();
      assert.equal(await area.inputValue(), "arithmetic adder = new Arithmetic({ left_operand: { constant: 20 } })");
      await page.waitForFunction(() => getComputedStyle(document.querySelector("#document")).fontSize === "12px"
        && document.documentElement.dataset.codeWrap === "off");
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("документация берёт тот же размер и не меняет пример", { timeout: 120_000 }, async () => {
  const { context, page, errors } = await openPage("/factorio-ide/pages/docs/index.html#editor", 390);
  try {
    await page.locator("#editor").waitFor();
    const sample = page.locator(".fl-docs__code textarea").first();
    const text = await sample.inputValue();
    const dialog = await openSettings(page);
    await dialog.getByRole("radio", { name: "18" }).check();
    await dialog.getByRole("checkbox", { name: "Переносить длинные строки" }).check();
    await page.keyboard.press("Escape");
    const font = await sample.evaluate((node) => getComputedStyle(node).fontSize);
    assert.equal(font, "18px");
    assert.equal(await sample.inputValue(), text);
    const token = page.locator(".fl-docs__token").first();
    if (await token.count()) assert.equal(await token.evaluate((node) => getComputedStyle(node).fontSize), "18px");
    await page.reload();
    await page.locator("#editor").waitFor();
    assert.equal(await page.locator(".fl-docs__code textarea").first().evaluate((node) => getComputedStyle(node).fontSize), "18px");
    assert.equal(await page.locator(".fl-docs__code textarea").first().inputValue(), text);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.codeWrap), "on");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("крестик настроек остаётся на экране в конце списка", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openPage("/", 390);
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Меню" }).click();
    const menu = page.locator("[data-topbar-menu] summary");
    await page.getByRole("button", { name: "Настройки" }).click();
    const dialog = page.locator("[data-display-settings]");
    await dialog.waitFor();
    await dialog.locator("form").evaluate((form) => { form.scrollTop = form.scrollHeight; });
    await dialog.getByRole("button", { name: "По умолчанию" }).waitFor();
    const close = await dialog.getByRole("button", { name: "Закрыть" }).boundingBox();
    assert.ok(close.y >= 0 && close.y + close.height <= 844);
    await dialog.getByRole("button", { name: "Закрыть" }).click();
    await page.waitForFunction(() => document.querySelector("[data-display-settings]")?.open !== true);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Меню" }).click();
    await page.getByRole("button", { name: "Настройки" }).click();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.activeElement === document.querySelector("[data-topbar-menu] summary"));
    assert.equal(await menu.evaluate((node) => document.activeElement === node), true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
