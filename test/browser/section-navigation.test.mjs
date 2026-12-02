/** Дерево разделов: переключение, позиция редактора, узкий экран, провода и диагностика. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { layoutStorageKey } from "../../pages/configure/panel-state.js";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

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

function url(pathname) {
  return `http://127.0.0.1:${port}${pathname}`;
}

function scenario() {
  return { source: "", everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
}

function constant(name, wire, value) {
  const portName = wire.startsWith("green") ? "green_output" : "red_output";
  return `constant ${name} = new Constant({
  enabled: true,
  ${portName}: ${wire},
  signals: [{ signal: Signal.Signals.signal_A, constant: ${value} }]
})`;
}

function draftBody(tree, active) {
  const section = find(tree, active);
  return JSON.stringify({
    version: 1,
    revision: 1,
    scheme: section.scheme,
    scenario: section.scenario,
    active,
    tree,
  });
}

function find(nodes, id) {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const nested = find(node.children, id);
      if (nested) return nested;
    }
  }
  return null;
}

function section(spec) {
  return {
    id: spec.id,
    type: spec.type,
    name: spec.name,
    scheme: spec.scheme,
    scenario: scenario(),
  };
}

async function openPage(context, pathname = "/") {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url(pathname));
  await page.locator("#document").waitFor();
  await page.locator("[data-section-name]").waitFor();
  return { page, errors };
}

async function shell(page) {
  return page.evaluate(() => {
    const box = (selector) => {
      const rect = document.querySelector(selector).getBoundingClientRect();
      return {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    };
    return {
      tools: box(".fl-screen__tools"),
      work: box("[data-workbench]"),
      buttons: [...document.querySelectorAll("#toolbar button")].map((node) => node.id),
    };
  });
}

async function nameDialog(page, value) {
  const dialog = page.locator("#tree-name-dialog");
  await dialog.waitFor({ state: "visible" });
  await dialog.locator("#tree-name-input").fill(value);
  await dialog.locator("button[value='ok']").click();
  await dialog.waitFor({ state: "hidden" });
}

function nodeOf(page, name) {
  return page.getByRole("button", { name, exact: true }).locator("xpath=ancestor::li[@data-tree-node][1]");
}

function ownMenu(node) {
  return node.locator("> .fl-tree-row [data-tree-menu]");
}

test("дерево переключает раздел, возвращает черновик и не сдвигает панели", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const { page, errors } = await openPage(context);
    assert.equal(await page.locator("[data-section-name]").innerText(), "Основная схема");
    assert.equal(await page.locator("[data-tree-open]").isVisible(), false);
    assert.equal(await page.locator("#project-tree").isVisible(), true);
    const parked = await shell(page);

    await page.locator("[data-tree-root='folder']").click();
    await nameDialog(page, "Станции");
    const stations = nodeOf(page, "Станции");
    await stations.locator("[data-tree-menu]").click();
    await page.locator("#tree-row-menu [data-tree-action='folder']").click();
    await nameDialog(page, "Грузовые");
    const cargo = nodeOf(page, "Грузовые");
    await cargo.locator("[data-tree-toggle]").click();
    assert.equal(await cargo.locator("[data-tree-toggle]").getAttribute("aria-expanded"), "false");
    await cargo.locator("[data-tree-toggle]").click();
    assert.equal(await cargo.locator("[data-tree-toggle]").getAttribute("aria-expanded"), "true");
    await cargo.locator("[data-tree-menu]").click();
    const actions = await page.locator("#tree-row-menu [data-tree-action]").allTextContents();
    assert.deepEqual(actions.map((item) => item.trim()), ["Новая папка", "Новый раздел", "Переименовать", "Переместить…"]);
    await page.locator("#tree-row-menu [data-tree-action='section']").click();
    await nameDialog(page, "Северная");

    const beforeSwitch = await shell(page);
    await page.locator(".fl-tree-node__name", { hasText: "Северная" }).click();
    assert.equal(await page.locator("[data-section-name]").innerText(), "Северная");
    assert.equal(await page.locator("#document").inputValue(), "");
    const afterSwitch = await shell(page);
    assert.deepEqual(afterSwitch.tools, beforeSwitch.tools);
    assert.deepEqual(afterSwitch.work, beforeSwitch.work);
    assert.deepEqual(afterSwitch.buttons, parked.buttons);

    const draft = `${Array.from({ length: 40 }, (_, index) => `// строка ${index} черновика северной станции`).join("\n")}\n`;
    const area = page.locator("#document");
    await area.fill(draft);
    const place = await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(12, 22);
      node.scrollTop = node.scrollHeight > node.clientHeight + 30 ? 96 : 0;
      return { start: node.selectionStart, end: node.selectionEnd, scroll: node.scrollTop };
    });
    await page.locator(".fl-tree-node__name", { hasText: "Основная схема" }).click();
    assert.match(await area.inputValue(), /Arithmetic/);
    await page.locator(".fl-tree-node__name", { hasText: "Северная" }).click();
    assert.equal(await page.locator("[data-section-name]").innerText(), "Северная");
    const restored = await area.evaluate((node) => ({
      value: node.value,
      start: node.selectionStart,
      end: node.selectionEnd,
      scroll: node.scrollTop,
    }));
    assert.equal(restored.value, draft);
    assert.equal(restored.start, place.start);
    assert.equal(restored.end, place.end);
    assert.equal(restored.scroll, place.scroll);
    await page.locator("[data-work-view='events']").click();
    assert.equal(await page.locator("[data-section-name]").innerText(), "Северная");
    assert.equal(await page.locator("#events-view").isVisible(), true);
    await page.locator(".fl-tree-node__name", { hasText: "Основная схема" }).click();
    assert.equal(await page.locator("[data-section-name]").innerText(), "Основная схема");
    await page.locator(".fl-tree-node__name", { hasText: "Северная" }).click();
    await page.locator("[data-work-view='code']").click();
    assert.equal(await area.evaluate((node) => node.scrollTop), place.scroll);

    await page.locator("[data-work-view='code']").click();
    const events = `event east = new EventCombinator({ state: {} })\nevent west = new EventCombinator({ state: {} })\n`;
    await area.fill(events);
    await page.locator("[data-work-view='events']").click();
    await page.waitForFunction(() => document.querySelectorAll("#event-block [role='option']").length >= 2);
    const options = page.locator("#event-block [role='option']");
    const firstBlock = await options.first().innerText();
    await page.locator("#event-block .fl-selectbox__control").click();
    await options.nth(1).click();
    const picked = await page.locator("#event-block [role='option'][aria-selected='true']").innerText();
    assert.notEqual(picked, firstBlock);
    await page.locator(".fl-tree-node__name", { hasText: "Основная схема" }).click();
    await page.locator(".fl-tree-node__name", { hasText: "Северная" }).click();
    assert.equal(await page.locator("#event-block [role='option'][aria-selected='true']").innerText(), picked);
    assert.equal(await page.locator("[data-section-name]").innerText(), "Северная");

    await page.locator("[data-tree-root='folder']").click();
    await nameDialog(page, "Архив");
    const northern = nodeOf(page, "Северная");
    await northern.locator("[data-tree-menu]").click();
    await page.locator("#tree-row-menu [data-tree-action='move']").click();
    await page.locator("#tree-move-dialog").getByRole("button", { name: "Архив", exact: true }).click();
    await page.waitForFunction(() => {
      const row = [...document.querySelectorAll(".fl-tree-node__name")].find((node) => node.textContent === "Северная");
      const parent = row?.closest("[data-tree-node]")?.parentElement?.closest("[data-tree-node]");
      return parent?.querySelector("[data-tree-toggle]")?.textContent === "Архив";
    });
    await northern.locator("[data-tree-menu]").click();
    await page.locator("#tree-row-menu [data-tree-action='rename']").click();
    const longName = `Северная ${"станция ".repeat(8)}контур`.slice(0, 100);
    await nameDialog(page, longName);
    await page.waitForFunction((name) => document.querySelector("[data-section-name]")?.textContent === name, longName);
    assert.equal(await page.locator("[data-section-name]").innerText(), longName);

    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 700 });
      await page.waitForFunction((narrow) => {
        if (!narrow) return true;
        const header = document.querySelector(".fl-topbar");
        return header?.classList.contains("fl-topbar--collapsed") || header?.classList.contains("fl-topbar--logo-off");
      }, width <= 900);
      const idle = await shell(page);
      const truncated = await page.locator("#section-title").evaluate((node) => {
        const style = getComputedStyle(node);
        return style.textOverflow === "ellipsis"
          && style.whiteSpace === "nowrap"
          && node.scrollWidth > node.clientWidth + 1;
      });
      assert.equal(truncated, true, `${width}`);
      const opener = page.locator("[data-tree-open]");
      await opener.focus();
      await opener.click();
      await page.waitForFunction(() => document.querySelector("#project-tree")?.dataset.open === "true");
      const opened = await shell(page);
      assert.deepEqual(opened.tools, idle.tools, `${width} панель`);
      assert.deepEqual(opened.work, idle.work, `${width} область`);
      assert.equal(await page.evaluate(() => document.activeElement?.closest("#project-tree") !== null), true);
      const path = await page.locator("[data-tree-section][aria-current='true']").getAttribute("title");
      assert.match(path, /Архив/);
      assert.match(path, new RegExp(longName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      await page.keyboard.press("Tab");
      assert.equal(await page.evaluate(() => document.activeElement?.closest("#project-tree") !== null), true);
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.activeElement?.matches("[data-tree-open]"));
      assert.equal(await page.locator("#project-tree").isVisible(), false);
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("общий снимок сетей, предложение провода и переход из диагностики", { timeout: 180_000 }, async () => {
  const northScheme = `${constant("north", "green_2", 2)}
event gate = new EventCombinator({
  run: { every_tick: true, input_changed: false },
  state: {}
})`;
  const tree = [
    {
      id: "f1",
      type: "folder",
      name: "Станции",
      children: [
        section({ id: "s2", type: "section", name: "Северная", scheme: northScheme }),
        section({ id: "s3", type: "section", name: "Южная", scheme: constant("south", "green_3", 3) }),
      ],
    },
    section({ id: "s4", type: "global-section", name: "Диспетчерская", scheme: constant("hub", "green_1", 7) }),
  ];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.addInitScript((payload) => {
      localStorage.setItem(payload.key, payload.raw);
    }, { key: draftStorageKey("/"), raw: draftBody(tree, "s2") });
    const { page, errors } = await openPage(context);
    assert.equal(await page.locator("[data-section-name]").innerText(), "Северная");

    await page.locator("[data-work-view='events']").click();
    await page.locator("[data-event-edit-bindings]:visible").click();
    const wires = page.locator("[data-event-wire-list]");
    await wires.waitFor({ state: "visible" });
    const wireText = await wires.innerText();
    assert.match(wireText, /green_1/);
    assert.match(wireText, /Глобальная сеть/);
    assert.match(wireText, /green_2/);
    assert.equal(wireText.includes("green_3"), false);
    await page.locator("#event-bindings-dialog button[value='cancel']").click();

    await page.locator("[data-work-view='code']").click();
    const area = page.locator("#document");
    await area.click();
    await area.evaluate((node) => {
      const at = node.value.indexOf("green_2");
      node.setSelectionRange(at, at + "green_2".length);
    });
    await page.keyboard.type("g");
    const menu = page.locator("[data-suggest='caret']");
    await menu.waitFor({ state: "visible" });
    const names = await menu.locator("[data-value]").evaluateAll((nodes) => nodes.map((node) => node.dataset.value));
    assert.equal(names.includes("green_1"), true);
    assert.equal(names.includes("green_new"), true);
    assert.equal(names.includes("green_3"), false);
    await menu.locator("[data-value='green_new']").click();
    await page.waitForFunction(() => document.querySelector("#document").value.includes("green_3"));
    assert.equal((await area.inputValue()).includes("green_2"), false);
    await page.locator("#undo").click();
    if (!(await area.inputValue()).includes("green_2")) await page.locator("#undo").click();
    assert.match(await area.inputValue(), /green_output:\s*green_2/);

    await area.evaluate((node) => {
      const at = node.value.indexOf("green_2");
      node.focus();
      node.setSelectionRange(at, at + "green_2".length);
    });
    await page.keyboard.type("g");
    await menu.waitFor({ state: "visible" });
    await menu.locator("[data-value='green_1']").click();
    await page.waitForFunction(() => /green_output:\s*green_1/.test(document.querySelector("#document").value));
    assert.equal((await area.inputValue()).includes("green_3"), false);
    await page.locator("#undo").click();
    if (!(await area.inputValue()).includes("green_2")) await page.locator("#undo").click();
    assert.match(await area.inputValue(), /green_output:\s*green_2/);

    const running = await shell(page);
    await page.locator("#play").click();
    await page.waitForFunction(() => {
      const tick = document.querySelector("#tick-value")?.textContent ?? "";
      return tick !== "" && tick !== "—";
    });
    const tick = await page.locator("#tick-value").innerText();
    assert.equal(await page.locator("[data-network-group='global']").innerText(), "Глобальные сети");
    assert.equal(await page.locator("[data-network-group='local']").innerText(), "Сети раздела");
    const globalNames = await page.locator("#live-signals tr[data-scope='global']").evaluateAll((nodes) => nodes.map((node) => node.dataset.network));
    const localNames = await page.locator("#live-signals tr[data-scope='local']").evaluateAll((nodes) => nodes.map((node) => node.dataset.network));
    assert.deepEqual(globalNames, ["green_1"]);
    assert.deepEqual(localNames, ["green_2"]);
    assert.equal(localNames.includes("green_3"), false);

    await page.locator(".fl-tree-node__name", { hasText: "Южная" }).click();
    assert.equal(await page.locator("#tick-value").innerText(), tick);
    const south = await shell(page);
    assert.deepEqual(south.tools, running.tools);
    assert.deepEqual(south.buttons, running.buttons);
    const southLocal = await page.locator("#live-signals tr[data-scope='local']").evaluateAll((nodes) => nodes.map((node) => node.dataset.network));
    const southGlobal = await page.locator("#live-signals tr[data-scope='global']").evaluateAll((nodes) => nodes.map((node) => node.dataset.network));
    assert.deepEqual(southGlobal, ["green_1"]);
    assert.deepEqual(southLocal, ["green_3"]);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("диагностика открывает раздел и строку", { timeout: 120_000 }, async () => {
  const broken = `${constant("kept", "red_1", 1)}
???`;
  const tree = [
    section({ id: "s2", type: "section", name: "Северная", scheme: constant("north", "green_2", 2) }),
    section({ id: "s5", type: "section", name: "Склад", scheme: broken }),
  ];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.addInitScript((payload) => {
      localStorage.setItem(payload.key, payload.raw);
    }, { key: draftStorageKey("/"), raw: draftBody(tree, "s2") });
    const { page, errors } = await openPage(context);
    await page.locator("#status-list").click();
    await page.locator("[data-notice]", { hasText: "Склад" }).locator("[data-jump]").click();
    assert.equal(await page.locator("[data-section-name]").innerText(), "Склад");
    assert.equal(await page.locator("[data-work-view='code']").getAttribute("aria-expanded"), "true");
    const jumped = await page.locator("#document").evaluate((node) => ({
      value: node.value,
      start: node.selectionStart,
      focused: document.activeElement === node,
    }));
    assert.match(jumped.value, /\?\?\?/);
    assert.equal(jumped.focused, true);
    assert.ok(jumped.start > 0, `каретка ${jumped.start}`);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("меню строки, место создания и свёрнутые папки", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const { page, errors } = await openPage(context);
    const tools = await page.locator(".fl-project-tree__tools button").evaluateAll((nodes) => nodes.map((node) => ({
      name: node.getAttribute("aria-label"),
      text: node.textContent.trim(),
      icon: Boolean(node.querySelector("svg")),
    })));
    assert.deepEqual(tools, [
      { name: "Новый раздел", text: "", icon: true },
      { name: "Новая папка", text: "", icon: true },
      { name: "Свернуть всё", text: "", icon: true },
    ]);

    await page.locator("[data-tree-root='folder']").click();
    await nameDialog(page, "Папка");
    const folder = nodeOf(page, "Папка");
    await folder.locator(".fl-tree-folder").waitFor();
    assert.equal(await folder.locator("[data-tree-toggle]").getAttribute("aria-description"), "Папка");
    await ownMenu(folder).click();
    await page.locator("#tree-row-menu [data-tree-action='section']").click();
    await nameDialog(page, "Станция");
    const station = nodeOf(page, "Станция");
    await station.locator(".fl-tree-sheet").waitFor();
    assert.match(await station.locator("[data-tree-section]").getAttribute("aria-description"), /Локальный раздел/);

    const rootRow = nodeOf(page, "Основная схема");
    const beforeRoot = await rootRow.boundingBox();
    const beforeFolder = await folder.boundingBox();
    await ownMenu(folder).click();
    const firstMenu = page.locator("#tree-row-menu");
    await firstMenu.waitFor({ state: "visible" });
    assert.equal(await firstMenu.getAttribute("aria-label"), "Действия, Папка");
    await ownMenu(station).click();
    assert.equal(await page.locator(".fl-tree-menu:visible").count(), 1);
    assert.equal(await firstMenu.getAttribute("aria-label"), "Действия, Станция");
    assert.equal(await ownMenu(folder).getAttribute("aria-expanded"), "false");
    assert.equal(await ownMenu(station).getAttribute("aria-expanded"), "true");
    const afterRoot = await rootRow.boundingBox();
    const afterFolder = await folder.boundingBox();
    assert.deepEqual(
      { x: Math.round(afterRoot.x), y: Math.round(afterRoot.y), height: Math.round(afterRoot.height) },
      { x: Math.round(beforeRoot.x), y: Math.round(beforeRoot.y), height: Math.round(beforeRoot.height) },
    );
    assert.deepEqual(
      { x: Math.round(afterFolder.x), y: Math.round(afterFolder.y), height: Math.round(afterFolder.height) },
      { x: Math.round(beforeFolder.x), y: Math.round(beforeFolder.y), height: Math.round(beforeFolder.height) },
    );
    const overlay = await page.evaluate(() => {
      const menu = document.querySelector("#tree-row-menu");
      const host = document.querySelector("[data-tree-body]");
      const menuBox = menu.getBoundingClientRect();
      const hostBox = host.getBoundingClientRect();
      return {
        inBody: menu.parentElement === document.body,
        fixed: getComputedStyle(menu).position === "fixed",
        pastList: menuBox.right > hostBox.right + 1,
        insideWindow: menuBox.left >= 0 && menuBox.top >= 0 && menuBox.right <= window.innerWidth + 1 && menuBox.bottom <= window.innerHeight + 1,
      };
    });
    assert.equal(overlay.inBody, true);
    assert.equal(overlay.fixed, true);
    assert.equal(overlay.pastList, true);
    assert.equal(overlay.insideWindow, true);

    await page.locator("#tree-row-menu [data-tree-action='folder']").click();
    await nameDialog(page, "Рядом");
    await page.waitForFunction(() => {
      const stationNode = [...document.querySelectorAll("[data-tree-section]")].find((node) => node.querySelector(".fl-tree-node__name")?.textContent === "Станция");
      const siblings = [...stationNode.closest("ul").children];
      return siblings.some((item) => item.querySelector("[data-tree-toggle]")?.textContent?.includes("Рядом"));
    });
    await ownMenu(folder).click();
    await page.locator("#tree-row-menu [data-tree-action='section']").click();
    await nameDialog(page, "Внутри");
    await page.waitForFunction(() => {
      const created = [...document.querySelectorAll(".fl-tree-node__name")].find((node) => node.textContent === "Внутри");
      const folderNode = created?.closest("ul")?.parentElement?.closest("[data-tree-node]");
      return folderNode?.querySelector("[data-tree-toggle]")?.textContent?.includes("Папка") === true;
    });

    await ownMenu(station).click();
    await page.locator("#tree-row-menu [data-tree-action='rename']").click();
    await page.locator("#tree-name-dialog").waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    await page.locator("#tree-name-dialog").waitFor({ state: "hidden" });
    await page.waitForFunction(() => {
      const active = document.activeElement;
      return active?.matches("[data-tree-menu]")
        && active.closest("[data-tree-node]")?.querySelector(".fl-tree-node__name")?.textContent === "Станция";
    });
    await ownMenu(station).click();
    await page.locator(".fl-project-tree__title").click();
    await page.locator("#tree-row-menu").waitFor({ state: "hidden" });

    assert.equal(await page.locator("[data-section-name]").innerText(), "Основная схема");
    await page.locator("[data-tree-collapse]").click();
    const folded = () => [...document.querySelectorAll("[data-tree-toggle]")].every((node) => node.getAttribute("aria-expanded") === "false");
    assert.equal(await page.evaluate(folded), true);
    await page.waitForFunction(() => document.querySelector("#step")?.disabled === false);
    const beforeTick = await page.locator("#tick-value").textContent();
    await page.locator("#step").click();
    await page.waitForFunction((prev) => {
      const value = document.querySelector("#tick-value")?.textContent ?? "";
      return value !== prev && value !== "—";
    }, beforeTick);
    assert.equal(await page.evaluate(folded), true);
    assert.equal(await page.locator("[data-section-name]").innerText(), "Основная схема");

    await page.setViewportSize({ width: 390, height: 700 });
    await page.locator("[data-tree-open]").click();
    await page.waitForFunction(() => document.querySelector("#project-tree")?.dataset.open === "true");
    await page.locator("#project-tree [data-tree-menu]").first().click();
    await page.locator("#tree-row-menu").waitFor({ state: "visible" });
    const menuBox = await page.locator("#tree-row-menu").boundingBox();
    assert.ok(menuBox.x >= 0 && menuBox.y >= 0 && menuBox.x + menuBox.width <= 391 && menuBox.y + menuBox.height <= 701);
    await page.keyboard.press("Escape");
    await page.locator("#tree-row-menu").waitFor({ state: "hidden" });
    assert.equal(await page.locator("#project-tree").isVisible(), true);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("#project-tree")?.dataset.open !== "true");
    assert.equal(await page.locator("#project-tree").isVisible(), false);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("пустой список папок сохраняется и сбрасывается вместе с проектом", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const { page, errors } = await openPage(context);
    await page.locator("[data-tree-root='folder']").click();
    await nameDialog(page, "Внешняя");
    await page.locator("[data-tree-root='folder']").click();
    await nameDialog(page, "Внутренняя");
    await page.locator("[data-tree-collapse]").click();
    await page.waitForFunction(() => [...document.querySelectorAll("[data-tree-toggle]")].every((node) => node.getAttribute("aria-expanded") === "false"));
    await page.reload();
    await page.locator("[data-tree-toggle]").first().waitFor();
    assert.equal(await page.evaluate(() => [...document.querySelectorAll("[data-tree-toggle]")].every((node) => node.getAttribute("aria-expanded") === "false")), true);
    const stored = await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), layoutStorageKey("/"));
    assert.deepEqual(stored.folders, []);

    await page.locator("[data-topbar-menu] summary").click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("wooden_chest")
      && document.querySelectorAll("[data-tree-toggle]").length === 0);
    const cleared = await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key) ?? "null"), layoutStorageKey("/"));
    assert.equal(cleared?.folders, undefined);
    await page.locator("[data-tree-root='folder']").click();
    await nameDialog(page, "Снова");
    assert.equal(await nodeOf(page, "Снова").locator("[data-tree-toggle]").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("#toolbar").getAttribute("data-playback"), "paused");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("переименование: слой страницы, Enter, ошибка и возврат", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const { page, errors } = await openPage(context);
    await page.locator("[data-tree-root='section']").click();
    await nameDialog(page, "Северная");
    await page.locator(".fl-tree-node__name", { hasText: "Северная" }).click();
    assert.equal(await page.locator("[data-section-name]").innerText(), "Северная");
    await nodeOf(page, "Северная").locator("[data-tree-menu]").click();
    await page.locator("#tree-row-menu [data-tree-action='rename']").click();
    const dialog = page.locator("#tree-name-dialog");
    await dialog.waitFor({ state: "visible" });
    const chrome = await dialog.evaluate((node) => {
      const input = node.querySelector("#tree-name-input");
      const probeAt = (target) => {
        const rect = target.getBoundingClientRect();
        const x = rect.left + Math.min(24, rect.width / 2);
        const y = rect.top + rect.height / 2;
        const probe = document.createElement("div");
        probe.style.cssText = "position:fixed;z-index:2147483647;width:14px;height:14px;background:red;pointer-events:auto;";
        probe.style.left = `${x - 7}px`;
        probe.style.top = `${y - 7}px`;
        document.body.append(probe);
        const covered = document.elementFromPoint(x, y) === probe;
        probe.style.pointerEvents = "none";
        const through = document.elementFromPoint(x, y);
        probe.remove();
        return covered && (through === target || target.contains(through));
      };
      const save = node.querySelector("#tree-name-submit");
      const actions = [...node.querySelectorAll(".fl-dialog__actions button")]
        .sort((left, right) => left.getBoundingClientRect().x - right.getBoundingClientRect().x)
        .map((button) => button.textContent.trim());
      return {
        modal: node.matches(":modal"),
        fixed: getComputedStyle(node).position,
        title: node.querySelector("#tree-name-title")?.textContent,
        labelled: node.getAttribute("aria-labelledby") === "tree-name-title",
        headButtons: node.querySelectorAll(".fl-panel__head button").length,
        actions,
        selected: document.activeElement === input && input.selectionStart === 0 && input.selectionEnd === input.value.length,
        value: input.value,
        fieldReachable: probeAt(input),
        saveReachable: probeAt(save),
      };
    });
    assert.equal(chrome.modal, false);
    assert.equal(chrome.fixed, "fixed");
    assert.equal(chrome.title, "Переименовать");
    assert.equal(chrome.labelled, true);
    assert.equal(chrome.headButtons, 0);
    assert.deepEqual(chrome.actions, ["Отмена", "Сохранить"]);
    assert.equal(chrome.selected, true);
    assert.equal(chrome.value, "Северная");
    assert.equal(chrome.fieldReachable, true);
    assert.equal(chrome.saveReachable, true);

    await dialog.locator("#tree-name-input").evaluate((node) => {
      node.value = "Север\u0001ная";
      node.focus();
    });
    await dialog.locator("#tree-name-submit").click();
    assert.equal(await dialog.isVisible(), true);
    assert.equal(await dialog.locator("#tree-name-input").inputValue(), "Север\u0001ная");
    assert.equal(await dialog.locator("#tree-name-error").isVisible(), true);

    const longName = `Северная ${"станция ".repeat(6)}контур`;
    await dialog.locator("#tree-name-input").fill(longName);
    await page.keyboard.press("Enter");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await page.locator(".fl-tree-node__name", { hasText: longName }).innerText(), longName);
    assert.match(await page.locator("#section-title").innerText(), new RegExp(longName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    await page.locator(".fl-tree-node__name", { hasText: "Основная схема" }).click();
    assert.equal(await page.locator("[data-section-name]").innerText(), "Основная схема");
    await page.locator(".fl-tree-node__name", { hasText: longName }).click();
    assert.match(await page.locator("#section-title").innerText(), new RegExp(longName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

    await page.setViewportSize({ width: 390, height: 700 });
    await page.locator("[data-tree-open]").click();
    await page.waitForFunction(() => document.querySelector("#project-tree")?.dataset.open === "true");
    const narrowTitle = await page.locator("#section-title").evaluate((node, name) => ({
      text: node.textContent.includes(name),
      ellipsis: getComputedStyle(node).textOverflow === "ellipsis" && getComputedStyle(node).whiteSpace === "nowrap",
    }), longName);
    assert.equal(narrowTitle.text, true);
    assert.equal(narrowTitle.ellipsis, true);
    await page.locator("#project-tree [data-tree-section][aria-current='true']").locator("xpath=ancestor::li[@data-tree-node][1]").locator("[data-tree-menu]").click();
    await page.locator("#tree-row-menu [data-tree-action='rename']").click();
    await dialog.waitFor({ state: "visible" });
    await dialog.locator("#tree-name-input").fill("Черновик");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await page.locator("#project-tree").isVisible(), true);
    assert.match(await page.locator("#section-title").innerText(), new RegExp(longName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    await page.waitForFunction((name) => {
      const active = document.activeElement;
      return active?.matches("[data-tree-menu]")
        && active.closest("[data-tree-node]")?.querySelector(".fl-tree-node__name")?.textContent === name;
    }, longName);

    await page.locator("#project-tree [data-tree-menu][aria-expanded='false']").last().click();
    await page.locator("#tree-row-menu [data-tree-action='rename']").click();
    await dialog.waitFor({ state: "visible" });
    await dialog.locator("#tree-name-input").fill("Черновик");
    await dialog.getByRole("button", { name: "Отмена" }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.match(await page.locator("#section-title").innerText(), new RegExp(longName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
