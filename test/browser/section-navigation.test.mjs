/** Дерево разделов: переключение, позиция редактора, узкий экран, провода и диагностика. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";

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
    await stations.locator("summary").click();
    await stations.locator("[data-tree-action='folder']").click();
    await nameDialog(page, "Грузовые");
    const cargo = nodeOf(page, "Грузовые");
    await cargo.locator("[data-tree-toggle]").click();
    assert.equal(await cargo.locator("[data-tree-toggle]").getAttribute("aria-expanded"), "false");
    await cargo.locator("[data-tree-toggle]").click();
    assert.equal(await cargo.locator("[data-tree-toggle]").getAttribute("aria-expanded"), "true");
    await cargo.locator("summary").click();
    const actions = await cargo.locator("[data-tree-action]").allTextContents();
    assert.deepEqual(actions.map((item) => item.trim()), ["Новая папка", "Новый раздел", "Переименовать", "Переместить…"]);
    await cargo.locator("[data-tree-action='section']").click();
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
    await page.waitForFunction(() => document.querySelectorAll("#event-block option").length >= 2);
    await page.locator("#event-block").selectOption({ index: 1 });
    const firstBlock = await page.locator("#event-block option").first().innerText();
    const picked = await page.locator("#event-block option:checked").innerText();
    assert.notEqual(picked, firstBlock);
    await page.locator(".fl-tree-node__name", { hasText: "Основная схема" }).click();
    await page.locator(".fl-tree-node__name", { hasText: "Северная" }).click();
    assert.equal(await page.locator("#event-block option:checked").innerText(), picked);
    assert.equal(await page.locator("[data-section-name]").innerText(), "Северная");

    await page.locator("[data-tree-root='folder']").click();
    await nameDialog(page, "Архив");
    const northern = nodeOf(page, "Северная");
    await northern.locator("summary").click();
    await northern.locator("[data-tree-action='move']").click();
    await page.locator("#tree-move-dialog").getByRole("button", { name: "Архив", exact: true }).click();
    await page.waitForFunction(() => {
      const row = [...document.querySelectorAll(".fl-tree-node__name")].find((node) => node.textContent === "Северная");
      const parent = row?.closest("[data-tree-node]")?.parentElement?.closest("[data-tree-node]");
      return parent?.querySelector("[data-tree-toggle]")?.textContent === "Архив";
    });
    await northern.locator("summary").click();
    await northern.locator("[data-tree-action='rename']").click();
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
