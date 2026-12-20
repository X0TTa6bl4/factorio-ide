/** Шапка кода, каретка и подсказки в видимой области, включая сжатый visual viewport. */

import assert from "node:assert/strict";
import test from "node:test";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { closeSettings, waitSettingsClosed } from "./settings-screen-helpers.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");
const SHOTS = ".cursor/tasks/_archive/0004-epic-_-ui-minimization-round/0035-task-_-mobile-keyboard-code-controls/media";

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
  window.__clearVisibleViewport = () => {
    state.override = null;
    fake.dispatchEvent(new Event("resize"));
  };
})();`;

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

async function openEditor(pathname, width, height, { touch = false, keyboard = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (keyboard) await page.addInitScript(KEYBOARD);
  await page.goto(`http://127.0.0.1:${port}${pathname}`);
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
  return { context, page, errors };
}

async function headerMetrics(page) {
  return page.evaluate(() => {
    const head = document.querySelector("#code-panel > .fl-panel__head");
    const box = head.getBoundingClientRect();
    const buttons = [...head.querySelectorAll("button")].map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        name: node.getAttribute("aria-label") || node.textContent.trim(),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        top: Math.round(rect.top),
        left: Math.round(rect.left),
        right: Math.round(rect.right),
      };
    });
    const scroller = document.scrollingElement;
    const before = scroller.scrollTop;
    scroller.scrollTop = before + 240;
    const documentScrolls = scroller.scrollTop > before + 1;
    scroller.scrollTop = before;
    return {
      height: Math.round(box.height),
      top: box.top,
      bottom: box.bottom,
      left: box.left,
      right: box.right,
      buttons,
      documentScrolls,
      wrapControl: head.querySelector("[aria-label*='перенос' i], [data-wrap]") != null,
    };
  });
}

test("шапка ниже, в одну строку, на обоих адресах", { timeout: 120_000 }, async () => {
  const shots = [
    ["/", 1440, 900, "after-1440.png"],
    ["/", 390, 844, "after-390.png"],
    ["/", 320, 700, "after-320.png"],
    ["/pages/configure/", 390, 844, "after-configure-390.png"],
  ];
  for (const [pathname, width, height, name] of shots) {
    const { context, page, errors } = await openEditor(pathname, width, height);
    try {
      const metrics = await headerMetrics(page);
      const label = `${pathname} ${width}x${height}`;
      assert.equal(metrics.documentScrolls, false, label);
      assert.equal(metrics.wrapControl, false, label);
      assert.ok(metrics.top >= -1 && metrics.bottom <= height + 1, label);
      assert.ok(metrics.left >= -1 && metrics.right <= width + 1, label);
      const visible = metrics.buttons.filter((button) => button.width > 0 && button.height > 0);
      const names = visible.map((button) => button.name);
      const compact = width <= 900 || height <= 500;
      const expected = compact
        ? ["Код", "Сети", "События", "Дерево", "Форматировать код", "Отменить правку", "Повторить правку"]
        : ["Код", "Сети", "События", "Форматировать код", "Отменить правку", "Повторить правку"];
      assert.deepEqual(names, expected, label);
      const tops = visible.map((button) => button.top);
      assert.ok(Math.max(...tops) - Math.min(...tops) <= 4, `${label} ${JSON.stringify(visible)}`);
      const undo = visible.find((button) => button.name === "Отменить правку");
      const code = visible.find((button) => button.name === "Код");
      const icon = compact ? 26 : 32;
      const view = compact ? 26 : 36;
      assert.equal(undo.width, icon, label);
      assert.equal(undo.height, icon, label);
      assert.equal(code.width, view, label);
      assert.equal(code.height, view, label);
      assert.ok(metrics.height <= (compact ? 40 : 50), `${label} высота ${metrics.height}`);
      assert.ok(metrics.height >= (compact ? 30 : 40), `${label} высота ${metrics.height}`);
      for (const button of metrics.buttons) {
        assert.ok(button.right <= width + 1, `${label} ${button.name}`);
      }
      await page.screenshot({ path: `${SHOTS}/${name}` });
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("грубый указатель сохраняет зону нажатия", async () => {
  const { context, page, errors } = await openEditor("/", 390, 844, { touch: true });
  try {
    assert.equal(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), true);
    const metrics = await headerMetrics(page);
    assert.ok(metrics.height < 41, `высота ${metrics.height}`);
    for (const button of metrics.buttons) assert.ok(button.height >= 24 && button.height <= 28, button.name);
    const undo = metrics.buttons.find((button) => button.name === "Отменить правку");
    assert.equal(undo.width, 26);
    const tops = metrics.buttons.map((button) => button.top);
    assert.ok(Math.max(...tops) - Math.min(...tops) <= 4);
    await page.screenshot({ path: `${SHOTS}/after-touch-390.png` });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("длинный код и сценарий прокручиваются под неподвижной шапкой", async () => {
  for (const pathname of ["/", "/pages/configure/"]) {
    const { context, page, errors } = await openEditor(pathname, 390, 844);
    try {
      const lines = Array.from({ length: 80 }, (_, index) => `// line ${index} ${"token ".repeat(8)}`);
      await page.locator("#document").fill(lines.join("\n"));
      await page.locator("#document").evaluate((node) => {
        node.scrollTop = node.scrollHeight;
      });
      const scheme = await page.evaluate(() => {
        const field = document.querySelector("#document");
        const head = document.querySelector("#code-panel > .fl-panel__head").getBoundingClientRect();
        const box = field.getBoundingClientRect();
        return {
          scrolled: field.scrollTop > 20,
          documentScroll: document.scrollingElement.scrollTop,
          headAbove: head.bottom <= box.top + 1,
          headVisible: head.top >= -1 && head.bottom <= window.innerHeight,
        };
      });
      assert.equal(scheme.scrolled, true, pathname);
      assert.equal(scheme.documentScroll, 0, pathname);
      assert.equal(scheme.headAbove, true, pathname);
      assert.equal(scheme.headVisible, true, pathname);

      await page.locator("[data-work-view='events']").click();
      await page.waitForFunction(() => document.querySelector("#events-view").hidden === false);
      await page.locator("#event-source").fill(lines.join("\n"));
      await page.locator("#event-source").evaluate((node) => {
        node.scrollTop = node.scrollHeight;
      });
      const events = await page.evaluate(() => {
        const field = document.querySelector("#event-source");
        const head = document.querySelector("#code-panel > .fl-panel__head").getBoundingClientRect();
        return {
          scrolled: field.scrollTop > 20,
          documentScroll: document.scrollingElement.scrollTop,
          headVisible: head.top >= -1 && head.bottom <= window.innerHeight,
          schemeKept: document.querySelector("#document").value.includes("line 70"),
        };
      });
      assert.equal(events.scrolled, true, pathname);
      assert.equal(events.documentScroll, 0, pathname);
      assert.equal(events.headVisible, true, pathname);
      assert.equal(events.schemeKept, true, pathname);
      if (pathname === "/") await page.screenshot({ path: `${SHOTS}/after-events-390.png` });
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("сжатая видимая область держит шапку, каретку, подсказки и фокус", { timeout: 120_000 }, async () => {
  const { context, page, errors } = await openEditor("/", 390, 844, { keyboard: true });
  try {
    const lines = Array.from({ length: 60 }, (_, index) => `// row ${index}`);
    const field = page.locator("#document");
    await field.fill(`${lines.join("\n")}\n`);
    await field.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
      node.scrollTop = 0;
    });
    const beforeScroll = await page.evaluate(() => document.scrollingElement.scrollTop);
    await page.evaluate(() => window.__setVisibleViewport({ width: 390, height: 340, offsetTop: 220, offsetLeft: 0, scale: 1 }));
    await page.waitForFunction(() => {
      const area = document.querySelector("#document");
      const top = getComputedStyle(document.body).top;
      const height = Math.round(document.body.getBoundingClientRect().height);
      return top === "220px" && height === 340 && area.scrollTop > 10;
    });
    for (let step = 0; step < 4; step += 1) {
      await page.evaluate(() => window.__setVisibleViewport({ width: 390, height: 340, offsetTop: 220, offsetLeft: 0, scale: 1 }));
    }
    const shell = await page.evaluate(() => {
      const body = document.body.getBoundingClientRect();
      const head = document.querySelector("#code-panel > .fl-panel__head").getBoundingClientRect();
      const area = document.querySelector("#document");
      const box = area.getBoundingClientRect();
      return {
        scroll: document.scrollingElement.scrollTop,
        focused: document.activeElement === area,
        caretScroll: area.scrollTop,
        headInside: head.top >= body.top - 1 && head.bottom <= body.bottom + 1 && head.left >= body.left - 1,
        caretBelowHead: box.top >= head.bottom - 1,
        bodyTop: Math.round(body.top),
        bodyHeight: Math.round(body.height),
      };
    });
    assert.equal(shell.scroll, beforeScroll);
    assert.equal(shell.focused, true);
    assert.equal(shell.bodyTop, 220);
    assert.equal(shell.bodyHeight, 340);
    assert.equal(shell.headInside, true);
    assert.equal(shell.caretBelowHead, true);
    assert.ok(shell.caretScroll > 10, `прокрутка каретки ${shell.caretScroll}`);

    await field.fill("Arith");
    await field.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
    await page.keyboard.press("Control+Space");
    const menu = page.locator("[data-suggest='caret']");
    await menu.waitFor({ state: "visible" });
    const menuBox = await page.evaluate(() => {
      const node = document.querySelector("[data-suggest='caret']");
      const body = document.body.getBoundingClientRect();
      const rect = node.getBoundingClientRect();
      const before = document.scrollingElement.scrollTop;
      node.scrollTop = 30;
      return {
        inside: rect.top >= body.top - 1 && rect.bottom <= body.bottom + 1 && rect.left >= -1 && rect.right <= body.right + 1,
        documentScroll: document.scrollingElement.scrollTop,
        unchanged: document.scrollingElement.scrollTop === before,
        contain: getComputedStyle(node).overscrollBehavior,
        focused: document.activeElement === document.querySelector("#document"),
      };
    });
    assert.equal(menuBox.inside, true, JSON.stringify(menuBox));
    assert.equal(menuBox.documentScroll, 0);
    assert.equal(menuBox.unchanged, true);
    assert.match(menuBox.contain, /contain/);
    assert.equal(menuBox.focused, true);
    await page.screenshot({ path: `${SHOTS}/after-keyboard-390.png` });

    await page.getByRole("button", { name: "Меню" }).click();
    await page.getByRole("button", { name: "Настройки" }).click();
    await page.locator("[data-settings-screen]").waitFor();
    const settingsFit = await page.evaluate(() => {
      const node = document.querySelector("[data-settings-screen]");
      if (!node || node.hidden) return false;
      const rect = node.getBoundingClientRect();
      return rect.width > 200 && rect.height > 200;
    });
    assert.equal(settingsFit, true);
    await closeSettings(page);
    await waitSettingsClosed(page);
    assert.equal(await page.evaluate(() => document.querySelector("[data-settings-screen]")?.hidden !== false), true);

    const text = await field.inputValue();
    await field.focus();
    await page.keyboard.type("Z");
    await page.waitForFunction((previous) => {
      const area = document.querySelector("#document");
      const status = document.querySelector("#editor-status");
      const label = document.querySelector("#status-list")?.getAttribute("aria-label") ?? "";
      return area?.value === `${previous}Z`
        && status?.dataset.kind === "error"
        && status.dataset.revision !== ""
        && label.includes("ошибк");
    }, text);
    await page.locator("#undo").click();
    await page.waitForFunction((previous) => {
      const area = document.querySelector("#document");
      const status = document.querySelector("#editor-status");
      const label = document.querySelector("#status-list")?.getAttribute("aria-label") ?? "";
      return area?.value === previous
        && document.activeElement === area
        && area.selectionStart === previous.length
        && area.selectionEnd === previous.length
        && status?.dataset.kind === "error"
        && status.dataset.revision !== ""
        && label.includes("ошибк");
    }, text);
    assert.equal(await field.inputValue(), text);
    await page.locator("#redo").click();
    await page.waitForFunction((previous) => document.querySelector("#document")?.value === `${previous}Z`, text);
    await page.keyboard.press("Control+Z");
    await page.waitForFunction((previous) => {
      const area = document.querySelector("#document");
      return area?.value === previous && document.activeElement === area;
    }, text);
    await page.locator("#undo").click();
    await page.waitForFunction(() => document.querySelector("#document")?.value.startsWith("// row 0")
      && document.querySelector("#document-state")?.textContent === "Код проверен");

    await page.evaluate(() => window.__clearVisibleViewport());
    await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue("--fl-vv-height") === "");
    const restored = await page.evaluate(() => ({
      height: Math.round(document.body.getBoundingClientRect().height),
      top: getComputedStyle(document.body).top,
      scroll: document.scrollingElement.scrollTop,
    }));
    assert.equal(restored.height, 844);
    assert.equal(restored.top, "0px");
    assert.equal(restored.scroll, 0);

    await page.setViewportSize({ width: 844, height: 390 });
    const landscape = await headerMetrics(page);
    assert.ok(landscape.bottom <= 390 + 1);
    assert.ok(landscape.height <= 40);
    const fieldHeight = await page.locator("#document").evaluate((node) => node.getBoundingClientRect().height);
    assert.ok(fieldHeight > 40, `поле ${fieldHeight}`);
    await page.screenshot({ path: `${SHOTS}/after-landscape.png` });
    await page.setViewportSize({ width: 390, height: 844 });
    const portrait = await headerMetrics(page);
    assert.ok(portrait.bottom <= 844);
    assert.equal(portrait.documentScrolls, false);

    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    await page.evaluate(() => window.__setVisibleViewport({ width: 390, height: 300, offsetTop: 100, offsetLeft: 0, scale: 1 }));
    await page.waitForTimeout(50);
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--fl-vv-height")), "");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("клик по диагностике не выбирает подсказку", { timeout: 120_000 }, async () => {
  for (const pathname of ["/", "/pages/configure/"]) {
    const { context, page, errors } = await openEditor(pathname, 844, 390);
    try {
      const field = page.locator("#document");
      await field.fill("Arithmetic({");
      await field.evaluate((node) => {
        node.focus();
        node.setSelectionRange(node.value.length, node.value.length);
      });
      await page.keyboard.press("Control+Space");
      await page.locator("[data-suggest='caret']").waitFor({ state: "visible" });
      await page.locator("#status-list").waitFor({ state: "visible" });
      const before = await field.inputValue();
      await page.locator("#status-list").click();
      await page.waitForFunction(() => document.querySelector("#diagnostics")?.hidden === false);
      assert.equal(await field.inputValue(), before);
      await page.keyboard.press("Escape");
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});
