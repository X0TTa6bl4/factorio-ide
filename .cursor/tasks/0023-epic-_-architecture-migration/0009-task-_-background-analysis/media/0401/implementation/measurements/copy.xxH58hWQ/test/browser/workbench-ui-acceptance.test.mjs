/** Сквозная приёмка эпика 0009: проект, ширины, ввод, настройки, пауза и замеры 0011. */

import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { preferencesStorageKey } from "../../src/preferences.js";
import { chooseSelect } from "./choose-select.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const media = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.cursor/tasks/_archive/0009-epic-_-workbench-ui-polish/0013-task-_-ui-acceptance/media",
);
const LONG_NAME = "LongNorthernNameForNarrowHeaderEllipsisCheck0013";
const WIDTHS = [320, 390, 900, 901, 1024, 1440];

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

let server;
let browser;
let port;

function pageUrl(pathname) {
  return `http://127.0.0.1:${port}${pathname}`;
}

function constant(name, wire, value) {
  const portName = wire.startsWith("green") ? "green_output" : "red_output";
  return `constant ${name} = new Constant({
  enabled: true,
  ${portName}: ${wire},
  signals: [{ signal: Signal.Signals.signal_A, constant: ${value} }]
})`;
}

function shot(page, name) {
  return page.screenshot({ path: path.join(media, name), fullPage: false });
}

function nodeOf(page, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escaped}(?:\\s*Глобальный раздел)?$`);
  return page.locator("[data-tree-toggle], [data-tree-section]").filter({ hasText: pattern }).locator("xpath=ancestor::li[@data-tree-node][1]");
}

async function clickMenu(node) {
  await node.locator(".fl-tree-row").first().locator("[data-tree-menu]").click();
  await node.page().locator("#tree-row-menu").waitFor({ state: "visible" });
}

async function openRetype(page) {
  await clickMenu(page.locator("[data-tree-section][aria-current='true']").locator("xpath=ancestor::li[@data-tree-node][1]"));
  await page.locator("#tree-row-menu [data-tree-action='retype']").click();
}

async function nameDialog(page, value, type) {
  const dialog = page.locator("#tree-name-dialog");
  await dialog.waitFor({ state: "visible" });
  await dialog.locator("#tree-name-input").fill(value);
  if (type) await dialog.locator(`input[value='${type}']`).check();
  await dialog.locator("button[value='ok']").click();
  await dialog.waitFor({ state: "hidden" });
}

async function addFolder(page, parentName, name) {
  if (parentName) {
    const parent = nodeOf(page, parentName);
    await clickMenu(parent);
    await page.locator("#tree-row-menu").locator("[data-tree-action='folder']").click();
  } else {
    await page.locator("[data-tree-root='folder']").click();
  }
  await nameDialog(page, name);
}

async function addSection(page, parentName, name, type) {
  if (parentName) {
    const parent = nodeOf(page, parentName);
    await clickMenu(parent);
    await page.locator("#tree-row-menu").locator("[data-tree-action='section']").click();
  } else {
    await page.locator("[data-tree-root='section']").click();
  }
  await nameDialog(page, name, type ?? "section");
}

async function openSection(page, name) {
  const current = (await page.locator("[data-section-name]").innerText()).trim();
  if (current === name) return;
  await nodeOf(page, name).locator("[data-tree-section]").click();
  await page.waitForFunction((expected) => document.querySelector("[data-section-name]")?.textContent === expected, name);
}

async function fillScheme(page, text) {
  await page.locator("[data-work-view='code']").click();
  const revision = await page.locator("#editor-status").getAttribute("data-revision");
  await page.locator("#document").fill(text);
  await page.waitForFunction((previous) => {
    const status = document.querySelector("#editor-status");
    return status?.dataset.kind === "ok"
      && document.querySelector("#document-state")?.textContent === "Код проверен"
      && status.dataset.revision !== previous
      && document.querySelector("#step")?.disabled === false;
  }, revision ?? "", { timeout: 120_000 });
}

async function fillEvent(page, source) {
  await page.locator("[data-work-view='events']").click();
  await page.locator("#event-source").waitFor();
  await page.locator("#event-source").fill(source);
  await page.waitForFunction(() => document.querySelector("[data-event-edit-status]")?.textContent === "Код проверен");
}

async function metrics(page) {
  return page.evaluate(() => {
    const take = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        hidden: node.hidden || style.display === "none" || rect.width < 1,
      };
    };
    const selected = document.querySelector("[data-tree-section][aria-current='true']");
    let selectedReachable = false;
    if (selected) {
      const rect = selected.getBoundingClientRect();
      const x = Math.min(Math.max(rect.left + 12, 1), window.innerWidth - 2);
      const y = Math.min(Math.max(rect.top + rect.height / 2, 1), window.innerHeight - 2);
      const hit = document.elementFromPoint(x, y);
      selectedReachable = Boolean(hit && (selected === hit || selected.contains(hit)));
    }
    const status = document.querySelector("#editor-status");
    const root = document.documentElement;
    return {
      viewport: window.innerWidth,
      horizontalScroll: root.scrollWidth > root.clientWidth + 1,
      scrollWidth: root.scrollWidth,
      clientWidth: root.clientWidth,
      networks: document.querySelector("[data-workbench]")?.dataset.networks ?? "",
      narrow: document.querySelector("[data-workbench]")?.dataset.narrow ?? "",
      primary: document.querySelector("[data-workbench]")?.dataset.primary ?? "",
      center: take("#code-panel"),
      events: take("#events-view"),
      eventField: take("#event-source"),
      eventSide: take(".fl-event-side"),
      eventLayout: document.querySelector("[data-event-work]")?.dataset.eventLayout ?? "",
      networksColumn: take("#networks-column"),
      codeField: take("#document"),
      selectedName: selected?.querySelector(".fl-tree-node__name")?.textContent ?? "",
      selectedReachable,
      statusHeight: status ? Math.round(status.getBoundingClientRect().height) : null,
    };
  });
}

async function setNetworks(page, open) {
  const narrow = await page.evaluate(() => matchMedia("(max-width: 900px)").matches);
  if (narrow) {
    await page.locator(`[data-work-view='${open ? "networks" : "code"}']`).click();
    if (open) await page.locator("#signal-filter").waitFor({ state: "visible" });
    else await page.locator("#document").waitFor({ state: "visible" });
    return;
  }
  const expanded = await page.locator("[data-work-view='networks']").getAttribute("aria-expanded");
  if ((expanded === "true") !== open) await page.locator("[data-work-view='networks']").click();
  await page.waitForFunction((want) => {
    const column = document.querySelector("#networks-column");
    const style = column ? getComputedStyle(column) : null;
    const shown = Boolean(column && !column.hidden && style.display !== "none" && column.getBoundingClientRect().width > 40);
    return shown === want;
  }, open);
}

async function openCommand(page, selector) {
  const button = page.locator(selector);
  if (await button.count() > 0 && await button.isVisible()) {
    await button.click();
    return;
  }
  const dialogId = {
    "[data-event-edit-bindings]": "#event-bindings-dialog",
    "[data-event-example]": "#event-example-dialog",
    "[data-event-open-settings]": "#event-settings",
  }[selector];
  await page.locator(dialogId).evaluate((node) => {
    if (!node.open) node.show();
  });
}

async function openSettings(page) {
  await page.locator("[data-topbar-menu] summary").click();
  await page.getByRole("button", { name: "Настройки", exact: true }).click();
  await page.locator("[data-settings-screen]").waitFor();
  return page.locator("[data-settings-panel='editor']");
}

test.before(async () => {
  mkdirSync(media, { recursive: true });
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("сквозная приёмка рабочего пространства", { timeout: 360_000 }, async () => {
  const report = {
    environment: {
      browser: "Playwright Chromium, headless",
      realPhone: false,
      realKeyboard: false,
      pointerDesktop: "мышь и клавиатура Playwright",
      touch: "эмуляция hasTouch и visualViewport, не физический телефон",
      cursor: {
        repeated: false,
        source: "0010",
        fact: "Инструмент выбора Cursor в этом прогоне не включался. По записи 0010 окна имени и настроек открываются через dialog.show() в слое страницы: указатель доходит до поля имени, «Сохранить» и «Переносить длинные строки». Жест, который кладёт элемент в черновик чата, не отправлялся. Раскрытый список типа остаётся popover и может закрывать метку выбора.",
      },
    },
    entries: [],
    project: null,
    widths: [],
    keyboard: null,
    touch: null,
    settings: null,
    retype: null,
    panelReturn: null,
    pause: null,
    guides: null,
    controls: [],
  };

  try {
    for (const pathname of ["/", "/pages/configure/", "/factorio-ide/"]) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(pageUrl(pathname));
      await page.locator("#document").waitFor();
      await page.locator("[data-section-name]").waitFor();
      const entry = await page.evaluate(() => ({
        views: [...document.querySelectorAll("[data-work-view]")].map((node) => node.getAttribute("aria-label")),
        tree: document.querySelector("[data-tree-open]")?.getAttribute("aria-label") ?? "",
        statusHeight: Math.round(document.querySelector("#editor-status")?.getBoundingClientRect().height ?? -1),
      }));
      entry.pathname = pathname;
      entry.errors = errors;
      report.entries.push(entry);
      assert.deepEqual(entry.views.slice(0, 3), ["Код", "Сети", "События"], pathname);
      assert.equal(entry.tree, "Дерево", pathname);
      assert.equal(entry.statusHeight, 0, pathname);
      assert.deepEqual(errors, [], pathname);
      await context.close();
    }

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(() => {
      window.__configAnalysisNoWorker = true;
      window.__topologyDebounceMs = 0;
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(pageUrl("/"));
    await page.locator("#document").waitFor();
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");

    await addFolder(page, null, "Станции");
    await addFolder(page, "Станции", "Грузовые");
    await addSection(page, "Грузовые", LONG_NAME);
    await openSection(page, LONG_NAME);
    await fillScheme(page, `${constant("north", "green_1", 2)}\nevent note = new EventCombinator({\n  \n  state: {}\n})`);
    await fillEvent(page, "export class Note extends EventCombinator {\n  main() {}\n}\n");
    await addSection(page, "Грузовые", "South");
    await openSection(page, "South");
    await fillScheme(page, constant("south", "green_1", 5));
    await addSection(page, null, "Link", "global-section");
    await openSection(page, "Link");
    await fillScheme(page, constant("link", "green_link", 1));
    await addSection(page, null, "Empty");
    await openSection(page, "Empty");
    await fillScheme(page, constant("spare", "red_empty", 0));
    await openSection(page, LONG_NAME);
    await page.locator("[data-work-view='code']").click();
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
      && document.querySelector("#live-signals .fl-live-signals__row[data-network='green_link'][data-scope='global']")
      && document.querySelector("#live-signals .fl-live-signals__row[data-network='green_1'][data-scope='local']"));
    report.project = {
      route: "/",
      sections: [LONG_NAME, "South", "Link", "Empty"],
      folders: ["Станции", "Грузовые"],
      globalWire: "green_link",
      event: "note",
      tick: "0",
    };

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width <= 390 ? 700 : 900 });
      const narrow = width <= 900;
      if (narrow) {
        await page.locator("[data-tree-open]").click();
        await page.locator("#project-tree[data-open='true']").waitFor();
      }
      await nodeOf(page, LONG_NAME).scrollIntoViewIfNeeded();
      const tree = await metrics(page);
      assert.equal(tree.selectedReachable, true, `${width} дерево`);
      assert.equal(tree.selectedName, LONG_NAME, `${width} выбранный раздел`);
      assert.equal(tree.horizontalScroll, false, `${width} дерево, горизонтальный скролл`);
      if (narrow) {
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => document.querySelector("#project-tree")?.dataset.open !== "true");
      }

      await page.locator("[data-work-view='code']").click();
      await page.locator("#document").waitFor({ state: "visible" });
      await setNetworks(page, true);
      const codeOpen = await metrics(page);
      await setNetworks(page, false);
      const codeClosed = await metrics(page);
      await page.locator("[data-work-view='events']").click();
      await page.locator("#event-source").waitFor({ state: "visible" });
      const eventsClosed = await metrics(page);
      await setNetworks(page, true);
      const eventsOpen = await metrics(page);
      if (narrow) {
        await page.locator("[data-work-view='events']").click();
        await page.locator("#event-source").waitFor({ state: "visible" });
      }
      await openCommand(page, "[data-event-edit-bindings]");
      const bindings = page.locator("#event-bindings-dialog");
      await bindings.waitFor();
      const dialogBox = await bindings.boundingBox();
      assert.ok(dialogBox.x >= -1 && dialogBox.x + dialogBox.width <= width + 1, `${width} подключения`);
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.querySelector("#event-bindings-dialog")?.open !== true);
      await setNetworks(page, true);
      await page.locator("#signal-filter").waitFor({ state: "visible" });
      const networks = await metrics(page);
      await shot(page, `layout-${width}.png`);

      for (const [label, sample] of [["код и сети", codeOpen], ["код без сетей", codeClosed], ["события без сетей", eventsClosed], ["события и сети", eventsOpen], ["сети", networks]]) {
        assert.equal(sample.horizontalScroll, false, `${width} ${label}`);
      }
      assert.equal(codeClosed.statusHeight, 0, `${width} статус`);
      if (width >= 901) {
        assert.equal(codeOpen.networksColumn.hidden, false, `${width} колонка сетей`);
        assert.ok(codeOpen.networksColumn.width > 40, JSON.stringify(codeOpen.networksColumn));
        assert.equal(codeOpen.codeField.hidden, false, `${width} код рядом с сетями`);
        assert.equal(eventsClosed.networksColumn.hidden, true, `${width} сети закрыты`);
      }
      if (width === 901 || width === 1024) {
        assert.equal(eventsOpen.eventLayout, "stack", JSON.stringify(eventsOpen));
        assert.equal(eventsOpen.eventSide, null, `${width} сводка событий`);
        assert.ok(eventsOpen.eventField.width > 140, JSON.stringify(eventsOpen.eventField));
      }
      if (width <= 900) {
        assert.equal(networks.narrow, "networks", `${width} вид сетей`);
        assert.equal(networks.codeField.hidden, true, `${width} код скрыт видом сетей`);
        assert.equal(codeClosed.codeField.hidden, false, `${width} код`);
        assert.equal(eventsClosed.eventField.hidden, false, `${width} сценарий`);
      }
      if (width === 390) {
        assert.equal(await page.locator(".fl-section-bar").count(), 0);
        assert.equal(await page.locator("[data-section-name]").evaluate((node) => node.textContent.length > 0), true);
      }
      report.widths.push({ width, tree, codeOpen, codeClosed, eventsClosed, eventsOpen, networks, bindings: { width: Math.round(dialogBox.width), x: Math.round(dialogBox.x) } });
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("[data-work-view='code']").click();
    await setNetworks(page, true);
    const beforeKeys = await page.evaluate(() => ["code", "networks", "events"].map((name) => {
      const rect = document.querySelector(`[data-work-view='${name}']`).getBoundingClientRect();
      return { name, x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    }));
    await page.locator("[data-work-view='code']").focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("data-work-view")), "code");
    const afterKeys = await page.evaluate(() => ["code", "networks", "events"].map((name) => {
      const rect = document.querySelector(`[data-work-view='${name}']`).getBoundingClientRect();
      return { name, x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    }));
    assert.deepEqual(afterKeys, beforeKeys);
    const outline = await page.locator("[data-work-view='code']").evaluate((node) => {
      const style = getComputedStyle(node);
      return { style: style.outlineStyle, width: style.outlineWidth, offset: style.outlineOffset, color: style.outlineColor };
    });
    await page.locator("[data-work-view='networks']").focus();
    const networksBefore = await page.locator("[data-work-view='networks']").getAttribute("aria-expanded");
    await page.keyboard.press("Enter");
    await page.waitForFunction((previous) => document.querySelector("[data-work-view='networks']")?.getAttribute("aria-expanded") !== previous, networksBefore);
    await page.locator("[data-work-view='networks']").focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction((previous) => document.querySelector("[data-work-view='networks']")?.getAttribute("aria-expanded") === previous, networksBefore);
    await clickMenu(nodeOf(page, "South"));
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("#tree-row-menu")?.hidden === true);
    await shot(page, "keyboard-1440.png");
    report.keyboard = { route: "/", input: "клавиатура", tabReturns: "code", boxesStable: true, outline, escapeClosesRowMenu: true };

    const draftKey = draftStorageKey("/");
    await page.waitForFunction((key) => (localStorage.getItem(key) ?? "").includes("LongNorthern"), draftKey);
    const storedDraft = await page.evaluate((key) => localStorage.getItem(key), draftKey);
    const touchContext = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true });
    await touchContext.addInitScript(KEYBOARD);
    await touchContext.addInitScript((payload) => localStorage.setItem(payload.key, payload.value), { key: draftKey, value: storedDraft });
    const touch = await touchContext.newPage();
    const touchErrors = [];
    touch.on("pageerror", (error) => touchErrors.push(error.message));
    await touch.goto(pageUrl("/"));
    await touch.locator("#document").waitFor();
    await touch.waitForFunction((name) => document.querySelector("[data-section-name]")?.textContent === name, LONG_NAME);
    assert.equal(await touch.evaluate(() => matchMedia("(pointer: coarse)").matches), true);
    await touch.locator("[data-tree-open]").tap();
    await touch.locator("#project-tree[data-open='true']").waitFor();
    assert.equal(await nodeOf(touch, LONG_NAME).locator(".fl-tree-node__name").innerText(), LONG_NAME);
    await touch.keyboard.press("Escape");
    const field = touch.locator("#document");
    await field.tap();
    const beforeType = await field.inputValue();
    await touch.keyboard.type("Z");
    assert.equal(await field.inputValue(), `${beforeType}Z`);
    await touch.getByRole("button", { name: "Отменить правку" }).tap();
    assert.equal(await field.inputValue(), beforeType);
    const lines = Array.from({ length: 40 }, (_, index) => `// row ${index} ${"token ".repeat(4)}`);
    await field.fill(`${lines.join("\n")}\n`);
    await field.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
      node.scrollTop = 0;
    });
    await touch.evaluate(() => window.__setVisibleViewport({ width: 390, height: 340, offsetTop: 220, offsetLeft: 0, scale: 1 }));
    await touch.waitForFunction(() => getComputedStyle(document.body).top === "220px" && document.querySelector("#document").scrollTop > 10);
    await shot(touch, "keyboard-emulated-390.png");
    await shot(touch, "touch-390.png");
    assert.deepEqual(touchErrors, []);
    report.touch = {
      route: "/",
      input: "касание Playwright и эмуляция visualViewport",
      realPhone: false,
      coarse: true,
      typedAndUndone: true,
      caretScrolled: true,
      shellTop: "220px",
    };
    await touchContext.close();

    await page.locator("[data-work-view='code']").click();
    const dialog = await openSettings(page);
    await dialog.getByRole("radio", { name: "20" }).check();
    await dialog.getByRole("checkbox", { name: "Переносить длинные строки" }).check();
    assert.equal(await page.locator("#document").evaluate((node) => getComputedStyle(node).fontSize), "20px");
    await dialog.getByRole("button", { name: "Сбросить настройки" }).click();
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#document")).fontSize === "12px"
      && document.documentElement.dataset.codeWrap === "off");
    assert.equal(await dialog.getByRole("radio", { name: "12" }).isChecked(), true);
    assert.equal(await dialog.getByRole("checkbox", { name: "Переносить длинные строки" }).isChecked(), false);
    await shot(page, "settings-1440.png");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("[data-settings-screen]")?.hidden !== false);
    await page.reload();
    await page.locator("#document").waitFor();
    await page.locator("[data-tree-section]").first().waitFor();
    await page.waitForFunction((key) => getComputedStyle(document.querySelector("#document")).fontSize === "12px"
      && document.documentElement.dataset.codeWrap === "off"
      && (localStorage.getItem(key) ?? "").includes("LongNorthern"), draftKey);
    const preferences = await page.evaluate((key) => localStorage.getItem(key), preferencesStorageKey("/"));
    report.settings = { route: "/", reset: true, fontSize: "12px", wrap: "off", stored: preferences };
    assert.match(preferences, /"fontSize":12/);
    assert.match(preferences, /"wrap":false/);

    await openSection(page, "Empty");
    let typeDialog = page.locator("#tree-type-dialog");
    await openRetype(page);
    await typeDialog.waitFor({ state: "visible" });
    assert.equal(await typeDialog.locator("input[value='global-section']").isChecked(), true);
    const modal = await typeDialog.evaluate((node) => node.matches(":modal"));
    await page.keyboard.press("Escape");
    await typeDialog.waitFor({ state: "hidden" });
    assert.equal(await nodeOf(page, "Empty").getAttribute("data-node-type"), "section");
    await openRetype(page);
    await typeDialog.waitFor({ state: "visible" });
    await typeDialog.locator("#tree-type-apply").click();
    await page.waitForFunction(() => document.querySelector("[data-tree-section][aria-current='true']")?.closest("[data-tree-node]")?.dataset.nodeType === "global-section");
    await openRetype(page);
    await typeDialog.waitFor({ state: "visible" });
    assert.equal(await typeDialog.locator("input[value='section']").isChecked(), true);
    await typeDialog.locator("#tree-type-apply").click();
    await page.waitForFunction(() => document.querySelector("[data-tree-section][aria-current='true']")?.closest("[data-tree-node]")?.dataset.nodeType === "section");
    report.retype = { route: "/", section: "Empty", escapeKeepsLocal: true, appliedBothWays: true, typeDialogModal: modal };

    await openSection(page, LONG_NAME);
    await setNetworks(page, true);
    await page.locator("[data-signal-group='local']").click();
    assert.equal(await page.locator("[data-signal-group='local']").getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("[data-signal-group='global']").getAttribute("aria-expanded"), "true");
    await nodeOf(page, "Станции").locator(".fl-tree-row").first().locator("[data-tree-toggle]").click();
    assert.equal(await nodeOf(page, "Станции").locator(".fl-tree-row").first().locator("[data-tree-toggle]").getAttribute("aria-expanded"), "false");
    await chooseSelect(page, "speed", "10");
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "running");
    await page.locator("[data-topbar-menu] summary").click();
    const docLink = page.locator("[data-topbar-menu] a[href*='pages/docs']");
    await docLink.waitFor({ state: "visible" });
    const docsHref = await docLink.getAttribute("href");
    assert.ok(docsHref);
    await page.goto(new URL(docsHref, page.url()).href);
    await page.waitForFunction(() => document.querySelector("[data-docs]")?.dataset.docsMounted === "true", undefined, { timeout: 60_000 });
    await page.getByRole("button", { name: "Меню" }).click();
    await page.getByRole("link", { name: "В редактор" }).click();
    await page.waitForFunction(() => document.querySelector("[data-signal-group='local']")?.getAttribute("aria-expanded") === "false"
      && document.querySelector("[data-signal-group='global']")?.getAttribute("aria-expanded") === "true"
      && document.querySelector("#toolbar")?.dataset.playback === "paused");
    await page.locator("[data-tree-open], #project-tree").first().waitFor();
    if (await page.locator("#project-tree").isHidden()) await page.locator("[data-tree-open]").click();
    assert.equal(await nodeOf(page, "Станции").locator(".fl-tree-row").first().locator("[data-tree-toggle]").getAttribute("aria-expanded"), "false");
    const pausedTick = await page.locator("#tick-value").textContent();
    await page.waitForTimeout(400);
    assert.equal(await page.locator("#tick-value").textContent(), pausedTick);
    report.panelReturn = {
      route: "/ → документация → редактор",
      localSignals: "collapsed",
      globalSignals: "open",
      folder: "Станции collapsed",
      playback: "paused",
      tick: pausedTick,
    };

    await page.locator("[data-work-view='code']").click();
    await page.locator("#document").waitFor({ state: "visible" });
    await chooseSelect(page, "speed", "10");
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "running"
      && Number(document.querySelector("#tick-value")?.textContent) >= 1);
    const moving = Number(await page.locator("#tick-value").textContent());
    await page.locator("#document").click();
    await page.waitForFunction((current) => document.querySelector("#toolbar")?.dataset.playback === "running"
      && Number(document.querySelector("#tick-value")?.textContent) > current, moving);
    await page.evaluate(() => window.dispatchEvent(new FocusEvent("blur")));
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused"
      && document.querySelector("#play")?.getAttribute("aria-label") === "Запустить");
    const blurred = await page.locator("#tick-value").textContent();
    await page.waitForTimeout(400);
    assert.equal(await page.locator("#tick-value").textContent(), blurred);
    await page.evaluate(() => window.dispatchEvent(new FocusEvent("focus")));
    await page.waitForTimeout(400);
    assert.equal(await page.locator("#tick-value").textContent(), blurred);
    assert.equal(await page.locator("#toolbar").getAttribute("data-playback"), "paused");
    report.pause = {
      route: "/",
      fieldClickKeepsRunning: true,
      windowBlurPauses: true,
      tickAfterBlur: blurred,
      focusDoesNotResume: true,
    };

    report.controls = [await measureControls(page, 1440), await measureControls(page, 390)];
    for (const sample of report.controls) assert.deepEqual(sample.discrepancies, [], JSON.stringify(sample.discrepancies));
    assert.deepEqual(errors, []);
    await context.close();

    const docsContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const docs = await docsContext.newPage();
    const docErrors = [];
    docs.on("pageerror", (error) => docErrors.push(error.message));
    await docs.goto(pageUrl("/pages/docs/index.html#event-entities"));
    await docs.locator("[data-doc-article='event-entities']:not([hidden])").waitFor();
    assert.equal(await docs.locator("#event-entity-station").textContent(), "Станция");
    assert.equal(await docs.locator("#event-entity-train").textContent(), "Поезд");
    const oldLinks = [];
    for (const [from, to] of [["trains", "event-entity-station"], ["trains-example", "event-entity-station"], ["trains-limits", "event-entity-limits"]]) {
      await docs.goto(pageUrl(`/pages/docs/index.html#${from}`));
      await docs.locator(`#${to}`).waitFor();
      oldLinks.push({ from, to, hash: new URL(docs.url()).hash });
      assert.equal(new URL(docs.url()).hash, `#${to}`);
    }
    await docs.setViewportSize({ width: 390, height: 844 });
    await docs.goto(pageUrl("/pages/docs/index.html#event-entity-station"));
    await docs.locator("#event-entity-station").waitFor();
    const guideFit = await docs.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    assert.equal(guideFit, true);
    await shot(docs, "docs-station-390.png");
    assert.deepEqual(docErrors, []);
    report.guides = { route: "/pages/docs/", station: true, train: true, oldLinks, horizontalScroll: false };
    await docsContext.close();
    report.ok = true;
  } catch (error) {
    report.ok = false;
    report.error = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    writeFileSync(path.join(media, "matrix.json"), `${JSON.stringify(report, null, 2)}\n`);
  }
});

test("сигналы одного провода группируются", { timeout: 90_000 }, async () => {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const signals = [...letters].map((letter, index) => {
    const value = letter === "Z" ? 2147483647 : index + 1;
    return `    { signal: Signal.Signals.signal_${letter}, constant: ${value} }`;
  });
  signals.push("    { signal: Signal.Environment.crude_oil, constant: 2 }");
  signals.push("    { signal: Signal.Fluids.crude_oil, constant: 7 }");
  const scheme = `Constant({
  enabled: true,
  red_output: red_1,
  signals: [
${signals.join(",\n")}
  ]
})
Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 8 }]
})`;
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    window.__configAnalysisNoWorker = true;
    window.__topologyDebounceMs = 0;
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(pageUrl("/"));
    await page.locator("#document").waitFor();
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await addSection(page, null, "Link", "global-section");
    await openSection(page, "Link");
    await fillScheme(page, constant("link", "green_link", 1));
    await openSection(page, "Main");
    await fillScheme(page, scheme);
    await setNetworks(page, true);
    const source = await page.locator("#document").inputValue();
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
      && document.querySelector("#signal-band-global [data-network='green_link'][data-scope='global'][data-channel='signal-A']")
      && document.querySelector("#signal-band-local [data-network='red_1'][data-channel='signal-Z']")
      && document.querySelector("#signal-band-local [data-type='fluid'][data-channel='crude-oil']"));

    const grouped = await page.evaluate(() => {
      const local = document.querySelector("#signal-band-local");
      const block = (name) => local?.querySelector(`.fl-network-block[data-network='${name}']`) ?? null;
      const redBlock = block("red_1");
      const greenBlock = block("green_1");
      const red = [...(redBlock?.querySelectorAll("[data-channel]") ?? [])];
      const green = [...(greenBlock?.querySelectorAll("[data-channel]") ?? [])];
      return {
        redRows: red.length,
        greenRows: green.length,
        redNames: redBlock?.querySelectorAll(".fl-wire-name").length ?? 0,
        greenNames: greenBlock?.querySelectorAll(".fl-wire-name").length ?? 0,
        differentBodies: Boolean(redBlock && greenBlock && redBlock !== greenBlock),
        sameRedBody: red.length > 0 && red.every((row) => row.closest(".fl-network-block") === redBlock),
        globalInLocal: local?.querySelectorAll(".fl-network-block[data-network='green_link']").length ?? 0,
        localInGlobal: document.querySelectorAll("#signal-band-global .fl-network-block[data-scope='local']").length,
      };
    });
    assert.ok(grouped.redRows > 1);
    assert.equal(grouped.greenRows, 1);
    assert.equal(grouped.redNames, 1);
    assert.equal(grouped.greenNames, 1);
    assert.equal(grouped.sameRedBody, true);
    assert.equal(grouped.differentBodies, true);
    assert.equal(grouped.globalInLocal, 0);
    assert.equal(grouped.localInGlobal, 0);
    assert.equal(await page.locator("#signal-band-local [data-network='red_1'][data-channel='signal-A']").getAttribute("data-value"), "1");
    assert.equal(await page.locator("#signal-band-local [data-network='green_1'][data-channel='signal-A']").getAttribute("data-value"), "8");
    const entity = page.locator("#signal-band-local [data-type='entity'][data-channel='crude-oil']");
    const fluid = page.locator("#signal-band-local [data-type='fluid'][data-channel='crude-oil']");
    assert.notEqual(await entity.getAttribute("data-signal"), await fluid.getAttribute("data-signal"));
    assert.match(await entity.locator(".fl-live-signals__name").innerText(), /entity/);
    assert.match(await fluid.locator(".fl-live-signals__name").innerText(), /fluid/);

    await page.locator("#signal-filter").fill("signal-B");
    await page.waitForFunction(() => document.querySelectorAll("#signal-band-local [data-channel]").length === 1
      && document.querySelector("#signal-band-local [data-channel='signal-B']")
      && document.querySelectorAll("#signal-band-local .fl-network-block[data-network='green_1']").length === 0
      && document.querySelector("#signal-band-global")?.textContent?.includes("Нет сигналов по фильтру"));
    assert.equal(await page.locator("#signal-band-local .fl-network-block[data-network='red_1'] .fl-wire-name").count(), 1);
    assert.equal(await page.locator("#document").inputValue(), source);
    await page.locator("#signal-filter").fill("entity");
    await page.waitForFunction(() => document.querySelectorAll("#signal-band-local [data-channel='crude-oil']").length === 1
      && document.querySelector("#signal-band-local [data-type='entity']"));
    await page.locator("#signal-filter").fill("");
    await page.waitForFunction(() => document.querySelectorAll("#signal-band-local [data-channel][data-network='red_1']").length > 1
      && document.querySelector("#signal-band-local .fl-network-block[data-network='green_1']"));

    const before = await page.locator("#signal-scroll").evaluate((node) => {
      node.scrollTop = 48;
      return { top: node.scrollTop, overflow: node.scrollHeight > node.clientHeight + 4 };
    });
    assert.equal(before.overflow, true);
    assert.ok(before.top >= 40);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1"
      && document.querySelector("#signal-band-local .fl-live-signals__row[data-channel='signal-Z']")?.dataset.value === "2147483647");
    assert.equal(await page.locator("#signal-scroll").evaluate((node) => node.scrollTop), before.top);

    await page.locator("#signal-group-local").click();
    await page.waitForFunction(() => document.querySelector("#signal-group-local")?.getAttribute("aria-expanded") === "false"
      && document.querySelector("#signal-band-local")?.open === false);
    assert.equal(await page.locator("#signal-group-global").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("#signal-band-global .fl-live-signals__row[data-network='green_link']").count(), 1);
    await page.locator("#signal-group-local").click();
    await page.waitForFunction(() => document.querySelector("#signal-group-local")?.getAttribute("aria-expanded") === "true"
      && document.querySelector("#signal-band-local .fl-live-signals__row[data-network='red_1']"));

    await page.setViewportSize({ width: 320, height: 700 });
    await setNetworks(page, true);
    await page.locator("#signal-band-local .fl-live-signals__row[data-channel='signal-Z']").scrollIntoViewIfNeeded();
    const narrow = await page.evaluate(() => {
      const textLines = (node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0).length;
      };
      const value = document.querySelector("#signal-band-local .fl-live-signals__row[data-channel='signal-Z'] .fl-live-signals__value");
      const identity = document.querySelector("#signal-band-local .fl-live-signals__row[data-network='red_1'][data-channel='signal-A'] .fl-live-signals__name");
      const crude = document.querySelector("#signal-band-local .fl-live-signals__row[data-type='entity'][data-channel='crude-oil'] .fl-live-signals__name");
      const panel = document.querySelector("#networks-column").getBoundingClientRect();
      const box = value.getBoundingClientRect();
      const crudeBox = crude.getBoundingClientRect();
      return {
        documentOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        valueWrap: getComputedStyle(value).whiteSpace,
        valueText: value.textContent,
        valueLines: textLines(value),
        idLines: textLines(identity),
        crudeLines: textLines(crude),
        crudeText: crude.textContent,
        crudeInside: crudeBox.left >= panel.left - 1 && crudeBox.right <= panel.right + 1 && crudeBox.height > 0,
        valueInside: box.left >= panel.left - 1 && box.right <= panel.right + 1 && box.width > 20,
        names: document.querySelectorAll("#signal-band-local details[data-network='red_1'] summary .fl-wire-name").length,
      };
    });
    assert.equal(narrow.documentOverflow, false);
    assert.equal(narrow.valueWrap, "nowrap");
    assert.equal(narrow.valueText, "2147483647");
    assert.equal(narrow.valueLines, 1, JSON.stringify(narrow));
    assert.equal(narrow.idLines, 1, JSON.stringify(narrow));
    assert.ok(narrow.crudeLines >= 1 && narrow.crudeLines <= 2, JSON.stringify(narrow));
    assert.match(narrow.crudeText, /crude-oil/);
    assert.equal(narrow.crudeInside, true);
    assert.equal(narrow.valueInside, true);
    assert.equal(narrow.names, 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

async function measureControls(page, width) {
  await page.setViewportSize({ width, height: 900 });
  await page.locator("[data-work-view='code']").click();
  await page.locator("#document").waitFor({ state: "visible" });
  await page.mouse.move(2, 2);
  if (width > 900) await setNetworks(page, true);
  await page.waitForFunction(() => {
    const open = document.querySelector("#code-panel > .fl-panel__head [data-work-view='code']");
    const closed = document.querySelector("#code-panel > .fl-panel__head [data-work-view][aria-expanded='false']");
    return getComputedStyle(open).backgroundColor === "rgb(41, 46, 40)"
      && getComputedStyle(closed).backgroundColor === "rgba(0, 0, 0, 0)";
  });
  const expectedButton = width <= 900 ? 26 : 36;
  const sample = await page.evaluate(() => {
    const button = document.querySelector("#code-panel > .fl-panel__head [data-work-view='code']");
    const closed = document.querySelector("#code-panel > .fl-panel__head [data-work-view][aria-expanded='false']");
    const head = document.querySelector("#code-panel > .fl-panel__head");
    const field = document.querySelector("#scheme-view .fl-editor");
    const buttonBox = button.getBoundingClientRect();
    const headBox = head.getBoundingClientRect();
    const row = [...head.querySelectorAll("button")].map((node) => node.getBoundingClientRect()).filter((box) => box.width > 0);
    const fieldBox = field.getBoundingClientRect();
    const cell = document.querySelector("#signal-panel .fl-live-signals__value");
    const buttonStyle = getComputedStyle(button);
    const closedStyle = getComputedStyle(closed);
    return {
      button: Math.round(buttonBox.width),
      buttonHeight: Math.round(buttonBox.height),
      padding: buttonStyle.padding,
      openColor: buttonStyle.color,
      openBackground: buttonStyle.backgroundColor,
      closedColor: closedStyle.color,
      closedBackground: closedStyle.backgroundColor,
      below: Math.round(fieldBox.top - Math.max(...row.map((box) => box.bottom))),
      side: Math.round(Math.min(...row.map((box) => box.left)) - headBox.left),
      cellPadding: cell ? getComputedStyle(cell).padding : "",
      signalMode: document.querySelectorAll("#signal-mode").length,
      horizontalScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  });
  await page.mouse.move(2, 2);
  await page.locator("#code-panel > .fl-panel__head [data-work-view='events']").hover();
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#code-panel > .fl-panel__head [data-work-view='events']")).backgroundColor === "rgb(50, 56, 47)");
  await page.mouse.move(2, 2);
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#code-panel > .fl-panel__head [data-work-view='events']")).backgroundColor === "rgba(0, 0, 0, 0)");
  const codeButton = page.locator("#code-panel > .fl-panel__head [data-work-view='code']");
  const beforeFocus = await codeButton.boundingBox();
  await codeButton.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  const focused = await codeButton.evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      outline: style.outlineWidth,
      offset: style.outlineOffset,
      color: style.outlineColor,
      visible: node.matches(":focus-visible"),
      active: document.activeElement === node,
    };
  });
  const afterFocus = await codeButton.boundingBox();
  focused.shifted = beforeFocus.x !== afterFocus.x || beforeFocus.y !== afterFocus.y
    || beforeFocus.width !== afterFocus.width || beforeFocus.height !== afterFocus.height;
  await page.locator("[data-work-view='events']").click();
  await page.locator("#event-source").waitFor({ state: "visible" });
  const block = await page.locator("#event-block .fl-selectbox__control").evaluate((node) => {
    const style = getComputedStyle(node);
    return { height: style.height, padding: style.padding, background: style.backgroundColor, color: style.color, border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}` };
  });
  await openCommand(page, "[data-event-edit-bindings]");
  await page.locator("#event-bindings-dialog").getByRole("button", { name: "Пишет в" }).click();
  await page.mouse.move(0, 0);
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#event-bindings-dialog [data-event-direction='out']")).borderTopColor === "rgb(231, 182, 108)");
  const direction = await page.locator("#event-bindings-dialog [data-event-direction]").evaluateAll((nodes) => nodes.map((node) => {
    const style = getComputedStyle(node);
    return { pressed: node.getAttribute("aria-pressed"), color: style.color, border: style.borderTopColor, background: style.backgroundColor, width: style.borderTopWidth };
  }));
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("[data-event-open-debug], #event-debug-dialog").count(), 0);
  await openCommand(page, "[data-event-example]");
  const template = await page.locator("#event-example-template .fl-selectbox__control").evaluate((node) => {
    const style = getComputedStyle(node);
    return { height: style.height, padding: style.padding, background: style.backgroundColor, color: style.color, border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}` };
  });
  await page.keyboard.press("Escape");
  const settings = await openSettings(page);
  const formatType = await settings.locator("[data-format-type] .fl-selectbox__control").evaluate((node) => {
    const style = getComputedStyle(node);
    return { height: style.height, padding: style.padding, background: style.backgroundColor, color: style.color, border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}` };
  });
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelector("[data-settings-screen]")?.hidden !== false);
  await page.locator("[data-topbar-menu] summary").click();
  const drawerClose = await page.locator("[data-drawer-close]").count();
  await page.keyboard.press("Escape");
  await shot(page, `controls-${width}.png`);

  const discrepancies = [];
  const expectEqual = (actual, expected, label) => {
    if (actual !== expected) discrepancies.push({ width, label, actual, expected });
  };
  expectEqual(sample.button, expectedButton, "кнопка Код, ширина");
  expectEqual(sample.buttonHeight, expectedButton, "кнопка Код, высота");
  expectEqual(sample.openColor, "rgb(231, 182, 108)", "открытая кнопка, текст");
  expectEqual(sample.openBackground, "rgb(41, 46, 40)", "открытая кнопка, фон");
  expectEqual(sample.closedColor, "rgb(168, 177, 159)", "закрытая кнопка, текст");
  expectEqual(sample.closedBackground, "rgba(0, 0, 0, 0)", "закрытая кнопка, фон");
  expectEqual(sample.cellPadding, "4px 8px", "ячейка сетей");
  expectEqual(sample.signalMode, 0, "бейдж Схема");
  expectEqual(sample.horizontalScroll, false, "горизонтальный скролл");
  expectEqual(focused.active, true, "фокус на Код после Tab");
  expectEqual(focused.outline, "1px", "контур Tab");
  expectEqual(focused.offset, "1px", "смещение Tab");
  expectEqual(focused.color, "rgb(168, 177, 159)", "цвет Tab");
  expectEqual(focused.shifted, false, "сдвиг от Tab");
  expectEqual(block.height, `${expectedButton}px`, "селект блока");
  expectEqual(template.height, "42px", "селект примера");
  expectEqual(template.padding, "9px 11px", "селект примера, padding");
  expectEqual(formatType.height, "42px", "селект типа");
  expectEqual(formatType.padding, "9px 11px", "селект типа, padding");
  expectEqual(formatType.background, "rgb(18, 21, 18)", "селект типа, фон");
  expectEqual(drawerClose, 0, "крестик меню");
  if (sample.below !== 8) discrepancies.push({ width, label: "отступ над полем", actual: sample.below, expected: 8 });
  if (sample.side !== 6) discrepancies.push({ width, label: "боковой отступ шапки", actual: sample.side, expected: 6 });
  const pressed = { color: "rgb(231, 182, 108)", border: "rgb(231, 182, 108)", background: "rgb(41, 46, 40)", width: "1px" };
  const idle = { color: "rgb(168, 177, 159)", border: "rgb(62, 69, 59)", background: "rgb(41, 46, 40)", width: "1px" };
  for (const [label, rows] of [["направление", direction]]) {
    for (const row of rows) {
      const wanted = row.pressed === "true" ? pressed : idle;
      for (const key of Object.keys(wanted)) {
        if (row[key] !== wanted[key]) discrepancies.push({ width, label: `${label} ${row.pressed} ${key}`, actual: row[key], expected: wanted[key] });
      }
    }
  }
  return { width, sample, block, template, formatType, direction, focused, drawerClose, discrepancies };
}
