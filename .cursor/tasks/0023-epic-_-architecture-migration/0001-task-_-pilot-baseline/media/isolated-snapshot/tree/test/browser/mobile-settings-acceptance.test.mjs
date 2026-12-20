/** Приёмка 0038: настройки, диагностика, тик и боковое меню одним сценарием. */

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { preferencesStorageKey } from "../../src/preferences.js";
import { chooseSelectIn } from "./choose-select.mjs";
import { confirmAppDialog } from "./app-dialog-helpers.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const media = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.cursor/tasks/_archive/0004-epic-_-ui-minimization-round/0038-task-_-mobile-settings-acceptance/media",
);

const KEYBOARD = `(() => {
  const real = window.visualViewport;
  const state = { override: null };
  const listeners = new Map();
  const fake = {
    get width() { return state.override?.width ?? real?.width ?? window.innerWidth; },
    get height() { return state.override?.height ?? real?.height ?? window.innerHeight; },
    get offsetTop() { return state.override?.offsetTop ?? real?.offsetTop ?? 0; },
    get offsetLeft() { return state.override?.offsetLeft ?? real?.offsetLeft ?? 0; },
    get pageTop() { return this.offsetTop; },
    get pageLeft() { return this.offsetLeft; },
    get scale() { return state.override?.scale ?? real?.scale ?? 1; },
    addEventListener(type, fn) {
      const list = listeners.get(type) ?? new Set();
      list.add(fn);
      listeners.set(type, list);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(event) {
      listeners.get(event.type)?.forEach((fn) => fn(event));
      return true;
    },
  };
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => fake });
  window.__setVisibleViewport = (next) => {
    state.override = next;
    fake.dispatchEvent(new Event("resize"));
    fake.dispatchEvent(new Event("scroll"));
  };
})();`;

const broken = `Arithmetic({
  red_input: blue_1,
  left_operand: { constant: 1 }
})`;

const WORK = [
  "/",
  "/pages/configure/",
  "/pages/event/",
  "/pages/debugger/",
  "/pages/circuit/",
  "/pages/networks/",
  "/pages/project/",
  "/pages/examples/",
];

let server;
let browser;
let port;

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

function pageUrl(pathname) {
  return `http://127.0.0.1:${port}${pathname}`;
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(media, name), fullPage: false });
}

async function openMenu(page) {
  await page.locator("[data-topbar-menu] summary").click();
  await page.waitForFunction(() => {
    const root = document.querySelector("[data-topbar-menu]");
    const panel = root?.querySelector(".fl-menu__drawer");
    if (!root?.open || !panel) return false;
    const box = panel.getBoundingClientRect();
    return box.width > 0 && box.x >= -1 && box.right <= window.innerWidth + 1;
  });
}

async function closeMenu(page) {
  if (await page.locator("[data-topbar-menu]").evaluate((node) => node.open)) {
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("[data-topbar-menu]")?.open !== true);
  }
}

async function openSettings(page) {
  await openMenu(page);
  await page.getByRole("button", { name: "Настройки" }).click();
  await page.locator("[data-settings-screen]").waitFor();
  return page.locator("[data-settings-panel='editor']");
}

test("сквозной сценарий настроек, диагностики и раскладки", { timeout: 300_000 }, async () => {
  mkdirSync(media, { recursive: true });
  const matrix = {
    realKeyboard: false,
    realPhone: false,
    keyboardEmulation: "visualViewport override",
  };
  matrix.scenario = await walkScenario();
  matrix.keyboard = await walkKeyboard();
  matrix.pages = await walkPages();
  writeFileSync(path.join(media, "matrix.json"), `${JSON.stringify(matrix, null, 2)}\n`);
});

async function walkScenario() {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const prefKey = preferencesStorageKey("/factorio-ide/");
  const draftKey = draftStorageKey("/factorio-ide/");
  try {
    await page.goto(pageUrl("/factorio-ide/"));
    await page.locator("#document").waitFor();
    await page.waitForFunction(() => {
      const status = document.querySelector("#editor-status");
      const step = document.querySelector("#step");
      return status?.dataset.kind === "ok" && status.dataset.revision !== "" && step?.disabled === false;
    });
    const area = page.locator("#document");
    const before = await area.inputValue();
    const dialog = await openSettings(page);
    await dialog.getByRole("radio", { name: "20" }).check();
    await dialog.getByRole("checkbox", { name: "Переносить длинные строки" }).check();
    await chooseSelectIn(dialog.locator("[data-format-type]"), "Operand");
    const preview = dialog.locator("[data-format-preview]");
    const ordinary = await preview.innerText();
    await dialog.getByRole("radio", { name: "Свои переносы" }).check();
    await dialog.getByRole("checkbox", { name: "signal" }).check();
    const custom = await preview.innerText();
    assert.notEqual(custom, ordinary);
    assert.match(custom, /\n/);
    assert.equal(await area.inputValue(), before);
    await dialog.getByRole("radio", { name: "По полю на строку" }).check();
    assert.match(await preview.innerText(), /red: true,\n/);
    await preview.scrollIntoViewIfNeeded();
    await shot(page, "settings-1440.png");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("[data-settings-screen]")?.hidden !== false
      && document.activeElement === document.querySelector("[data-topbar-menu] summary"));

    const shown = await page.evaluate(() => {
      const field = document.querySelector("#document");
      const gutter = document.querySelector(".fl-editor__gutter");
      const paint = document.querySelector(".fl-editor__paint");
      return {
        size: getComputedStyle(field).fontSize,
        gutter: getComputedStyle(gutter).fontSize,
        paint: getComputedStyle(paint).fontSize,
        wrap: document.documentElement.dataset.codeWrap,
        whiteSpace: getComputedStyle(field).whiteSpace,
      };
    });
    assert.equal(shown.size, "20px");
    assert.equal(shown.gutter, "20px");
    assert.equal(shown.paint, "20px");
    assert.equal(shown.wrap, "on");
    assert.match(shown.whiteSpace, /pre-wrap/);
    assert.equal(await area.inputValue(), before);

    await page.locator("#format").click();
    const formatted = await area.inputValue();
    assert.notEqual(formatted, before);
    assert.match(formatted, /left_operand: \{\n/);
    await page.getByRole("button", { name: "Отменить правку" }).click();
    assert.equal(await area.inputValue(), before);

    await area.focus();
    await area.evaluate((node) => node.setSelectionRange(node.value.length, node.value.length));
    await page.keyboard.type("Z");
    assert.equal(await area.inputValue(), `${before}Z`);
    await page.getByRole("button", { name: "Отменить правку" }).click();
    assert.equal(await area.inputValue(), before);
    assert.equal(await page.locator("#scheme-view .fl-editor").evaluate((node) => getComputedStyle(node).outlineStyle), "none");

    await area.click({ position: { x: 24, y: 24 } });
    assert.equal(await page.locator("#scheme-view .fl-editor").evaluate((node) => getComputedStyle(node).outlineStyle), "none");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "document");
    assert.equal(await page.locator("#scheme-view .fl-editor").getAttribute("data-focus-source"), "keyboard");
    assert.equal(await page.locator("#scheme-view .fl-editor").evaluate((node) => getComputedStyle(node).outlineStyle), "solid");
    const frame = await page.locator("#scheme-view .fl-editor").evaluate((node) => {
      const style = getComputedStyle(node);
      return { width: style.outlineWidth, offset: style.outlineOffset, color: style.outlineColor };
    });
    assert.equal(frame.width, "1px");
    assert.equal(frame.offset, "-1px");
    assert.equal(frame.color, "rgb(168, 177, 159)");
    const viewBoxes = () => page.evaluate(() => {
      const take = (selector) => {
        const rect = document.querySelector(selector).getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      };
      return {
        code: take("[data-work-view='code']"),
        networks: take("[data-work-view='networks']"),
        events: take("[data-work-view='events']"),
      };
    });
    const beforeFocus = await viewBoxes();
    await page.locator("[data-work-view='code']").evaluate((node) => node.focus({ focusVisible: true }));
    const button = await page.locator("[data-work-view='code']").evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        outline: style.outlineStyle,
        width: style.outlineWidth,
        offset: style.outlineOffset,
        color: style.outlineColor,
        ink: style.color,
        background: style.backgroundColor,
      };
    });
    assert.equal(button.outline, "solid");
    assert.equal(button.width, "1px");
    assert.equal(button.offset, "1px");
    assert.equal(button.color, "rgb(168, 177, 159)");
    assert.equal(button.ink, "rgb(231, 182, 108)");
    assert.equal(button.background, "rgb(41, 46, 40)");
    assert.deepEqual(await viewBoxes(), beforeFocus);

    await area.fill(broken);
    await page.waitForFunction(() => document.querySelector("#status-count")?.textContent?.trim() === "3"
      && (document.querySelector("[data-status-line]")?.textContent ?? "") === "");
    assert.match(await page.locator("#status-list").getAttribute("aria-label"), /3 ошибки/);
    assert.doesNotMatch(await page.locator("#status-list").innerText(), /ошибк/);
    if (await page.locator("#document-diagnostic").getAttribute("data-open") !== "true") {
      await page.locator("#status-list").click();
    }
    await page.locator("#diagnostics [data-code='missing-field'] [data-jump]").first().click();
    const caret = await area.evaluate((node) => ({
      collapsed: node.selectionStart === node.selectionEnd,
      char: node.value[node.selectionStart] ?? "",
    }));
    assert.equal(caret.collapsed, true);
    assert.equal(caret.char, ")");
    const underlined = await page.locator(".fl-editor__paint .err").allTextContents();
    assert.ok(underlined.includes(")"), underlined.join(""));
    await shot(page, "editor-1440.png");

    await page.waitForFunction((key) => localStorage.getItem(key)?.includes("blue_1"), draftKey);
    const storedBeforeReload = await page.evaluate((key) => localStorage.getItem(key), prefKey);
    assert.match(storedBeforeReload, /"fontSize":20/);
    assert.match(storedBeforeReload, /"wrap":true/);
    assert.match(storedBeforeReload, /"Operand":\{"mode":"fields"\}/);
    assert.equal(storedBeforeReload.includes("blue_1"), false);
    const draftRaw = await page.evaluate((key) => localStorage.getItem(key), draftKey);
    assert.equal(draftRaw.includes("fontSize"), false);
    assert.notEqual(prefKey, draftKey);

    await page.reload();
    await page.locator("#document").waitFor();
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("blue_1")
      && getComputedStyle(document.querySelector("#document")).fontSize === "20px"
      && document.documentElement.dataset.codeWrap === "on");
    assert.equal(await page.locator("#document").inputValue(), broken);

    await openMenu(page);
    const trigger = await page.locator("[data-topbar-menu] summary").boundingBox();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Сохранить" }).click(),
    ]);
    assert.equal(download.suggestedFilename(), "f-logic-draft.json");
    const file = JSON.parse(readFileSync(await download.path(), "utf8"));
    assert.equal(file.scheme, broken);
    assert.equal(file.format, "f-logic-draft");
    const afterDownload = await page.locator("[data-topbar-menu] summary").boundingBox();
    assert.ok(Math.abs(trigger.x - afterDownload.x) < 1 && Math.abs(trigger.y - afterDownload.y) < 1);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), prefKey), storedBeforeReload);
    await closeMenu(page);

    await openMenu(page);
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await confirmAppDialog(page);
    await page.waitForFunction((sample) => document.querySelector("#document")?.value === sample, before);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), prefKey), storedBeforeReload);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#document")).fontSize), "20px");

    const reserved = await tickSample(page, "999");
    const grown = await tickSample(page, "1000");
    assert.notEqual(reserved.background, "rgba(0, 0, 0, 0)");
    assert.match(reserved.numeric, /tabular-nums/);
    assert.equal(reserved.ellipsis, false);
    assert.ok(grown.w > reserved.w + 0.5);
    assert.ok(grown.resetX < reserved.resetX - 0.5);
    assert.ok(Math.abs(grown.r - reserved.r) < 1.5);
    const play = await page.locator("#play").boundingBox();
    const speed = await page.locator("#speed .fl-selectbox__control").boundingBox();
    assert.ok(Math.abs(speed.height - play.height) <= 1);
    assert.ok(speed.width < 64);
    await shot(page, "tick-1000-1440.png");

    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForFunction(() => document.querySelector("[data-topbar-menu] summary")?.closest(".fl-compact-toolbar"));
    const narrow = await page.locator("[data-topbar-menu] summary").boundingBox();
    await openMenu(page);
    const narrowOpen = await page.locator("[data-topbar-menu] summary").boundingBox();
    assert.ok(Math.abs(narrow.x - narrowOpen.x) < 1 && Math.abs(narrow.y - narrowOpen.y) < 1);
    await shot(page, "menu-390.png");
    await closeMenu(page);
    const fit = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    assert.equal(fit, true);
    await shot(page, "editor-390.png");

    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForFunction(() => document.querySelector("[data-topbar-menu] summary")?.closest(".fl-compact-toolbar"));
    const land = await page.locator("[data-topbar-menu] summary").boundingBox();
    await openMenu(page);
    const landOpen = await page.locator("[data-topbar-menu] summary").boundingBox();
    assert.ok(Math.abs(land.x - landOpen.x) < 1 && Math.abs(land.y - landOpen.y) < 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
    await shot(page, "landscape-844.png");
    await closeMenu(page);

    assert.deepEqual(errors, []);
    return {
      fontSize: shown.size,
      wrap: shown.wrap,
      counter: "3",
      caret: caret.char,
      collapsed: caret.collapsed,
      preferencesKey: prefKey,
      draftKey,
      tickGrow: Number((grown.w - reserved.w).toFixed(2)),
      speedHeight: Math.round(speed.height),
      playHeight: Math.round(play.height),
    };
  } finally {
    await context.close();
  }
}

async function tickSample(page, text) {
  return page.locator("#toolbar").evaluate((root, value) => {
    const tick = root.querySelector("#tick-value");
    tick.textContent = value;
    const tickRect = tick.getBoundingClientRect();
    const reset = root.querySelector("#reset").getBoundingClientRect();
    const style = getComputedStyle(tick);
    return {
      w: tickRect.width,
      r: tickRect.right,
      resetX: reset.x,
      background: style.backgroundColor,
      numeric: style.fontVariantNumeric,
      ellipsis: style.textOverflow === "ellipsis",
    };
  }, text);
}

async function walkKeyboard() {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(KEYBOARD);
  try {
    await page.goto(pageUrl("/"));
    await page.waitForFunction(() => {
      const status = document.querySelector("#editor-status");
      const step = document.querySelector("#step");
      return status?.dataset.kind === "ok" && status.dataset.revision !== "" && step?.disabled === false;
    });
    assert.equal(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), true);
    const buttons = await page.locator("#code-panel > .fl-panel__head button").evaluateAll((nodes) => nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return { name: node.getAttribute("aria-label") || node.textContent.trim(), height: box.height };
    }));
    for (const button of buttons) assert.ok(button.height >= 24 && button.height <= 28, `${button.name} ${button.height}`);

    const panel = await openSettings(page);
    const screen = page.locator("[data-settings-screen]");
    await panel.locator("[data-settings-preview]").scrollIntoViewIfNeeded();
    const previewBox = await panel.locator("[data-settings-preview]").boundingBox();
    const dialogBox = await screen.boundingBox();
    assert.ok(previewBox.y >= dialogBox.y - 1);
    assert.ok(previewBox.y + previewBox.height <= dialogBox.y + dialogBox.height + 1);
    await shot(page, "settings-390.png");
    await page.keyboard.press("Escape");

    const lines = Array.from({ length: 50 }, (_, index) => `// row ${index} ${"token ".repeat(6)}`);
    const field = page.locator("#document");
    await field.fill(`${lines.join("\n")}\n`);
    await field.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
      node.scrollTop = 0;
    });
    await page.evaluate(() => window.__setVisibleViewport({ width: 390, height: 340, offsetTop: 220, offsetLeft: 0, scale: 1 }));
    await page.waitForFunction(() => {
      const area = document.querySelector("#document");
      const top = getComputedStyle(document.body).top;
      return top === "220px" && area.scrollTop > 10;
    });
    await field.fill("Arith");
    await field.evaluate((node) => node.setSelectionRange(node.value.length, node.value.length));
    await page.keyboard.press("Control+Space");
    await page.locator("[data-suggest='caret']").waitFor({ state: "visible" });
    const hint = await page.evaluate(() => {
      const node = document.querySelector("[data-suggest='caret']");
      const body = document.body.getBoundingClientRect();
      const rect = node.getBoundingClientRect();
      const head = document.querySelector("#code-panel > .fl-panel__head").getBoundingClientRect();
      return {
        inside: rect.top >= body.top - 1 && rect.bottom <= body.bottom + 1,
        headInside: head.top >= body.top - 1 && head.bottom <= body.bottom + 1,
        focused: document.activeElement?.id === "document",
      };
    });
    assert.equal(hint.inside, true);
    assert.equal(hint.headInside, true);
    assert.equal(hint.focused, true);
    await shot(page, "keyboard-emulated-390.png");
    await page.goto(pageUrl("/pages/docs/index.html#quick-start"));
    const sample = page.locator("[data-doc-article='quick-start'] pre").first();
    await sample.waitFor();
    await sample.focus();
    assert.equal(await sample.evaluate((node) => document.activeElement === node), true);
    await shot(page, "docs-focus-keyboard-390.png");
    await sample.click({ position: { x: 12, y: 24 } });
    const manual = await sample.evaluate((node) => {
      const code = node.querySelector("code");
      const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
      const first = walker.nextNode();
      const range = document.createRange();
      range.setStart(first, 0);
      range.setEnd(first, Math.min(5, first.textContent.length));
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      return {
        text: selection.toString(),
        select: getComputedStyle(code).userSelect,
      };
    });
    assert.equal(manual.text.length, 5);
    assert.notEqual(manual.select, "none");
    await shot(page, "docs-focus-390.png");
    assert.deepEqual(errors, []);
    return { emulated: true, coarse: true, hintInside: true, focusOutline: "solid" };
  } finally {
    await context.close();
  }
}

async function walkPages() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const rows = [];
  try {
    const paths = ["/", ...WORK.filter((item) => item !== "/"), "/pages/docs/"];
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 800 });
      for (const pathname of paths) {
        await page.goto(pageUrl(pathname));
        await page.locator("[data-topbar-menu] summary").waitFor();
        await page.waitForFunction(() => document.querySelector("[data-open-settings]"));
        const docs = pathname === "/pages/docs/";
        const toolbar = await page.locator("#toolbar").count() > 0;
        if (width === 390 && toolbar) {
          await page.waitForFunction(() => document.querySelector("[data-topbar-menu] summary")?.closest(".fl-compact-toolbar"));
        }
        if (width === 390 && !toolbar) {
          await page.waitForFunction(() => document.querySelector("[data-topbar-menu] summary")?.closest(".fl-topbar"));
        }
        const before = await page.locator("[data-topbar-menu] summary").boundingBox();
        await openMenu(page);
        const after = await page.locator("[data-topbar-menu] summary").boundingBox();
        assert.ok(Math.abs(before.x - after.x) < 1 && Math.abs(before.y - after.y) < 1, `${pathname} ${width}`);
        const names = await page.locator("[data-topbar-menu] .fl-menu__items").evaluate((node) => (
          [...node.querySelectorAll("a, button")].map((item) => (item.getAttribute("aria-label") || item.textContent).trim())
        ));
        if (docs) {
          assert.deepEqual(names, ["В редактор", "Настройки"], `${pathname} ${width}`);
        } else if (names.includes("Сохранить")) {
          assert.deepEqual(
            names,
            ["Документация", "Проекты", "Настройки", "Сохранить", "Загрузить", "Очистить проект"],
            `${pathname} ${width}`,
          );
        } else {
          assert.deepEqual(names, ["Документация", "Настройки", "Проекты", "Очистить проект"], `${pathname} ${width}`);
        }
        assert.equal(await page.locator(".fl-menu__drawer").evaluate((node) => node.tagName), "DIV");
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, pathname);
        if (pathname === "/" && width === 1440) await shot(page, "menu-1440.png");
        await closeMenu(page);
        rows.push({ pathname, width, stable: true, items: names.length });
      }
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(pageUrl("/"));
    await page.locator("[data-topbar-menu] summary").waitFor();
    await page.waitForFunction(() => document.querySelector("[data-open-settings]"));
    await openMenu(page);
    assert.equal(await page.locator(".fl-menu__drawer").evaluate((node) => getComputedStyle(node).transitionDuration), "0s");
    await closeMenu(page);
    assert.deepEqual(errors, []);
    return rows;
  } finally {
    await context.close();
  }
}
