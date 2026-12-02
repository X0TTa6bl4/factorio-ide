/** Панель источников сигнала: открытие, переход к выходу и смена тика. */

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

function scenario(source = "") {
  return {
    source,
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function book(name, source, bindings, seen) {
  return {
    migrated: true,
    selected: "block",
    pending: null,
    legacy: null,
    blocks: [{
      id: "block",
      name,
      source,
      stateEdit: null,
      bindings,
    }],
    nextBinding: bindings.length + 1,
    seenNetworks: seen,
    choice: null,
  };
}

function binding(id, port, network, color = "green") {
  return {
    id,
    direction: "out",
    port,
    networkId: `seen-${id}`,
    network,
    color,
  };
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

const FEED = `export class Feed extends EventCombinator {
  init() {
    this.setOutput({
      network: "red_2",
      signals: [{ signal: Signal.Signals.signal_A, constant: 5 }]
    });
  }
  main() {
    this.setOutput({
      network: "red_2",
      signals: [{ signal: Signal.Signals.signal_A, constant: -1 }]
    });
  }
}`;

const ROUTER = `export class Router extends EventCombinator {
  init() {
    this.setOutput({
      network: "north_out",
      signals: [{ signal: Signal.Signals.signal_C, constant: 4 }]
    });
    this.setOutput({
      network: "south_out",
      signals: [{ signal: Signal.Signals.signal_C, constant: 9 }]
    });
  }
  main() {}
}`;

function draft() {
  const tree = [
    {
      id: "f1",
      type: "folder",
      name: "Станции",
      children: [
        {
          id: "s1",
          type: "section",
          name: "Северная",
          scheme: `constant ready_north = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 2 }]
})
Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_B, constant: 3 }]
})
constant marker = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_B, constant: 4 }]
})
lamp watch = new Lamp({
  green_input: green_1,
  use_colors: false,
  condition: {
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
    operation: Lamp.Operation.GT,
    right_operand: { constant: 0 }
  }
})`,
          scenario: scenario(),
        },
        {
          id: "s2",
          type: "section",
          name: "Южная",
          scheme: `event feed = new EventCombinator({
  run: { every_tick: true, input_changed: false },
  state: {}
})
arithmetic dispatch = new Arithmetic({
  red_input: red_2,
  green_output: green_1,
  red_output: red_9,
  left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`,
          scenario: scenario(),
          book: book("feed", FEED, [binding("b1", "red_2", "red_2", "red")], [
            { id: "seen-b1", name: "red_2", color: "red" },
          ]),
        },
      ],
    },
    {
      id: "f2",
      type: "folder",
      name: "Управление",
      children: [
        {
          id: "s3",
          type: "global-section",
          name: "Диспетчерская",
          scheme: `event router = new EventCombinator({
  run: { every_tick: true, input_changed: false },
  state: {}
})`,
          scenario: scenario(),
          book: book("router", ROUTER, [
            binding("b1", "north_out", "green_1"),
            binding("b2", "south_out", "green_4"),
          ], [
            { id: "seen-b1", name: "green_1", color: "green" },
            { id: "seen-b2", name: "green_4", color: "green" },
          ]),
        },
      ],
    },
  ];
  const current = find(tree, "s1");
  return JSON.stringify({
    version: 1,
    revision: 1,
    scheme: current.scheme,
    scenario: current.scenario,
    active: "s1",
    tree,
  });
}

async function openEditor(width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript((payload) => {
    localStorage.setItem(payload.key, payload.raw);
  }, { key: draftStorageKey("/"), raw: draft() });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator("#document").waitFor();
  await page.locator("[data-section-name]").waitFor();
  return { context, page, errors };
}

async function showSignals(page) {
  const narrow = await page.evaluate(() => window.matchMedia("(max-width: 900px)").matches);
  if (narrow) await page.locator("[data-work-view='networks']").click();
  await page.locator("#live-signals").waitFor({ state: "attached" });
}

async function advance(page) {
  const before = await page.locator("#tick-value").textContent();
  await page.locator("#step").click();
  await page.waitForFunction((prev) => {
    const tick = document.querySelector("#tick-value")?.textContent ?? "";
    return tick !== prev && tick !== "—" && tick !== "";
  }, before);
}

async function reach(page, tick) {
  for (let guard = 0; guard < 6; guard += 1) {
    if ((await page.locator("#tick-value").textContent()) === tick) return;
    await advance(page);
  }
  assert.equal(await page.locator("#tick-value").textContent(), tick);
}

function valueButton(page, signal) {
  return page.locator(`#live-signals tr[data-scope='global'][data-network='green_1'][data-channel='${signal}'] [data-source-value]`);
}

async function openSources(page, signal) {
  await showSignals(page);
  const button = valueButton(page, signal);
  const narrow = await page.evaluate(() => window.matchMedia("(max-width: 900px)").matches);
  if (narrow) await button.evaluate((node) => node.click());
  else await button.click();
  await page.locator("#signal-sources").waitFor({ state: "visible" });
  return button;
}

async function sourceRows(page) {
  return page.locator("#signal-sources [data-source-row]").evaluateAll((nodes) => nodes.map((node) => ({
    path: node.querySelector("[data-source-field='path']")?.textContent ?? "",
    name: node.querySelector("[data-source-field='name']")?.textContent ?? "",
    port: node.querySelector("[data-source-field='port']")?.textContent ?? "",
    value: node.querySelector("[data-source-field='value']")?.textContent ?? "",
  })));
}

test("панель показывает вклады, переход к выходу и смену тика", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900);
  try {
    await showSignals(page);
    await reach(page, "1");
    const opener = await openSources(page, "signal-A");
    assert.equal(await page.locator("[data-source-network]").innerText(), "green_1");
    assert.match(await page.locator("[data-source-signal]").innerText(), /signal-A/);
    assert.equal(await page.locator("[data-source-tick]").innerText(), "1");
    assert.equal(await page.locator("[data-source-total]").innerText(), "7");
    assert.equal(await opener.innerText(), "7");
    const wide = await sourceRows(page);
    assert.deepEqual(wide, [
      { path: "Станции / Северная", name: "ready_north · Constant", port: "green_output", value: "+2" },
      { path: "Станции / Южная", name: "dispatch · Arithmetic", port: "green_output", value: "+5" },
    ]);
    const columns = await page.locator("#signal-sources [data-source-row]").first().evaluate((node) => {
      const field = (name) => node.querySelector(`[data-source-field='${name}']`).getBoundingClientRect();
      const path = field("path");
      const name = field("name");
      const port = field("port");
      const value = field("value");
      return {
        sameRow: Math.abs(path.top - value.top) < 4,
        order: path.left < name.left && name.left < port.left && port.left < value.left,
      };
    });
    assert.equal(columns.sameRow, true);
    assert.equal(columns.order, true);

    await page.locator("#signal-sources [data-source-row]").first().click();
    await page.waitForFunction(() => {
      const node = document.querySelector("#document");
      const dialog = document.querySelector("#signal-sources");
      if (!node || dialog?.open) return false;
      return document.activeElement === node && node.value.slice(node.selectionStart, node.selectionEnd).includes("green_output");
    });
    assert.equal(await page.locator("[data-section-name]").innerText(), "Северная");

    await openSources(page, "signal-A");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("#signal-sources")?.open !== true);
    await page.waitForFunction(() => document.activeElement?.dataset?.sourceValue === "true");
    assert.equal(await page.evaluate(() => document.activeElement?.dataset?.channel), "signal-A");

    await reach(page, "2");
    await openSources(page, "signal-A");
    assert.equal(await page.locator("[data-source-tick]").innerText(), "2");
    assert.equal(await page.locator("[data-source-total]").innerText(), "1");
    assert.deepEqual(await sourceRows(page), [
      { path: "Станции / Северная", name: "ready_north · Constant", port: "green_output", value: "+2" },
      { path: "Станции / Южная", name: "dispatch · Arithmetic", port: "green_output", value: "-1" },
    ]);
    await page.locator("#signal-sources button[value='cancel']").click();

    await page.locator("#back").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    await openSources(page, "signal-A");
    assert.equal(await page.locator("[data-source-total]").innerText(), "7");
    assert.deepEqual((await sourceRows(page)).map((row) => row.value), ["+2", "+5"]);
    await page.keyboard.press("Escape");

    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await reach(page, "1");
    await openSources(page, "signal-A");
    assert.equal(await page.locator("[data-source-tick]").innerText(), "1");
    assert.deepEqual((await sourceRows(page)).map((row) => row.value), ["+2", "+5"]);
    await page.keyboard.press("Escape");

    await openSources(page, "signal-B");
    const twins = await sourceRows(page);
    assert.equal(twins.length, 2);
    assert.equal(new Set(twins.map((row) => row.name)).size, 2);
    assert.equal(twins.every((row) => row.name.includes("Constant")), true);
    await page.keyboard.press("Escape");

    await openSources(page, "signal-C");
    assert.deepEqual(await sourceRows(page), [
      { path: "Управление / Диспетчерская", name: "router · EventCombinator", port: "north_out", value: "+4" },
    ]);
    await page.locator("#signal-sources [data-source-row]").click();
    await page.waitForFunction(() => document.querySelector("#events-view") && !document.querySelector("#events-view").hidden);
    const chip = page.locator("[data-event-wire-summary] [data-event-port='north_out']");
    await chip.waitFor();
    assert.equal(await chip.getAttribute("data-event-direction"), "out");
    assert.match(await chip.innerText(), /north_out/);
    await page.waitForFunction(() => document.activeElement?.dataset?.eventPort === "north_out");

    await page.setViewportSize({ width: 390, height: 800 });
    await showSignals(page);
    await openSources(page, "signal-A");
    const narrow = await page.locator("#signal-sources [data-source-row]").first().evaluate((node) => {
      const field = (name) => node.querySelector(`[data-source-field='${name}']`).getBoundingClientRect();
      const path = field("path");
      const name = field("name");
      const port = field("port");
      const value = field("value");
      return {
        topPair: Math.abs(path.top - name.top) < 4 && path.left < name.left,
        bottomPair: Math.abs(port.top - value.top) < 4 && port.top > path.top + 8 && port.left < value.left,
      };
    });
    assert.equal(narrow.topPair, true);
    assert.equal(narrow.bottomPair, true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("свёрнутая верхняя группа сохраняет тик нижней и фокус источника", { timeout: 120_000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900);
  try {
    await showSignals(page);
    await reach(page, "1");
    const globalToggle = page.locator("[data-signal-group='global']");
    const localToggle = page.locator("[data-signal-group='local']");
    await globalToggle.click();
    assert.equal(await globalToggle.getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("#signal-band-global").isHidden(), true);
    await reach(page, "2");
    assert.equal(await globalToggle.getAttribute("aria-expanded"), "false");
    assert.equal(await localToggle.getAttribute("aria-expanded"), "true");
    await globalToggle.focus();
    assert.equal(await page.evaluate(() => document.activeElement?.id), "signal-group-global");

    await page.locator(".fl-tree-node__name", { hasText: "Южная" }).click();
    await page.locator("#live-signals tr[data-scope='local']").first().waitFor();
    const shownTick = await page.locator("#tick-value").textContent();
    assert.equal(await page.locator("#live-signals tr[data-scope='local']").first().getAttribute("data-tick"), shownTick);
    await globalToggle.click();
    await openSources(page, "signal-A");
    assert.equal(await page.locator("[data-source-tick]").innerText(), shownTick);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.activeElement?.dataset?.sourceValue === "true");
    const focusedTick = await page.evaluate(() => document.activeElement?.closest("tr")?.dataset.tick ?? "");
    assert.equal(focusedTick, shownTick);
    assert.equal(await page.locator("[data-signal-group='global']").getAttribute("aria-expanded"), "true");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
