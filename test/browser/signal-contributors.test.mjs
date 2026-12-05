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
          name: "North",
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
          name: "South",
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
          name: "Dispatch",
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

async function openEditor(width, height, raw = draft()) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript((payload) => {
    localStorage.setItem(payload.key, payload.raw);
  }, { key: draftStorageKey("/"), raw });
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

function signalRow(page, signal, network = "green_1", scope = "global") {
  return page.locator(`#live-signals tr.fl-live-signals__row[data-scope='${scope}'][data-network='${network}'][data-channel='${signal}']`);
}

function disclosureButton(page, signal, network = "green_1", scope = "global") {
  return signalRow(page, signal, network, scope).locator("[data-signal-disclosure]");
}

async function expandSignal(page, signal, network = "green_1", scope = "global") {
  await showSignals(page);
  const button = disclosureButton(page, signal, network, scope);
  await button.waitFor();
  if ((await button.getAttribute("aria-expanded")) !== "true") {
    const narrow = await page.evaluate(() => window.matchMedia("(max-width: 900px)").matches);
    if (narrow) await button.evaluate((node) => node.click());
    else await button.click();
  }
  const id = await button.getAttribute("aria-controls");
  await page.locator(`#${id}`).waitFor({ state: "visible" });
  return button;
}

async function contributionRows(page, signal, network = "green_1", scope = "global") {
  const id = await disclosureButton(page, signal, network, scope).getAttribute("aria-controls");
  return page.locator(`#${id} .fl-live-signals__sources div`).evaluateAll((nodes) => nodes.map((node) => ({
    name: node.querySelector("[data-source-jump]")?.textContent ?? "",
    value: node.querySelector("dd")?.textContent ?? "",
  })));
}

async function contributionFit(page, signal, network = "green_1", scope = "global") {
  const id = await disclosureButton(page, signal, network, scope).getAttribute("aria-controls");
  return page.locator(`#${id} .fl-live-signals__sources div`).first().evaluate((node) => {
    const name = node.querySelector("dt").getBoundingClientRect();
    const value = node.querySelector("dd").getBoundingClientRect();
    const box = node.getBoundingClientRect();
    const panel = document.querySelector("#networks-column").getBoundingClientRect();
    return {
      sameRow: Math.abs(name.top - value.top) < 4,
      order: name.left < value.left,
      inside: box.left >= panel.left - 1 && box.right <= panel.right + 1,
      contained: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
      value: node.querySelector("dd")?.textContent ?? "",
    };
  });
}

function zeroDraft() {
  const tree = [
    {
      id: "f1",
      type: "folder",
      name: "Yard",
      children: [
        {
          id: "s1",
          type: "section",
          name: "Test1",
          scheme: `arithmetic plus = new Arithmetic({
  green_output: green_1,
  left_operand: { constant: 1 },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`,
          scenario: scenario(),
        },
        {
          id: "s2",
          type: "global-section",
          name: "Test2",
          scheme: `constant seed = new Constant({
  enabled: true,
  green_output: green_9,
  signals: [{ signal: Signal.Signals.signal_B, constant: 1 }]
})
decider minus = new Decider({
  green_input: green_9,
  green_output: green_1,
  conditions: [{
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_B },
    operation: Decider.Operation.GT,
    right_operand: { constant: 0 }
  }],
  when_true: [{ signal: Signal.Signals.signal_A, constant: -1 }]
})`,
          scenario: scenario(),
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

test("строка сигнала раскрывает вклады, переход и смену тика", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900);
  try {
    await showSignals(page);
    await reach(page, "1");
    const row = signalRow(page, "signal-A");
    const opener = await expandSignal(page, "signal-A");
    assert.equal(await opener.getAttribute("aria-expanded"), "true");
    assert.equal(await row.locator(".fl-live-signals__value").innerText(), "7");
    assert.equal(await row.getAttribute("data-tick"), "1");
    assert.deepEqual(await contributionRows(page, "signal-A"), [
      { name: "North.C1", value: "+2" },
      { name: "South.A1", value: "+5" },
    ]);
    const wide = await contributionFit(page, "signal-A");
    assert.equal(wide.sameRow, true);
    assert.equal(wide.order, true);
    assert.equal(wide.inside, true);
    const separated = await page.evaluate(() => {
      const bodies = [...document.querySelectorAll("#signal-band-global tbody")].filter((body) => body.querySelector("[data-network]"));
      const table = document.querySelector("[data-signal-table='global']").getBoundingClientRect();
      const pair = [...document.querySelectorAll("#signal-band-global tr[data-network='green_1'].fl-live-signals__row")];
      const cell = pair[0]?.querySelector("td");
      return {
        groups: bodies.length,
        full: bodies.every((body) => Math.abs(body.getBoundingClientRect().width - table.width) < 2),
        lines: bodies.slice(1).every((body) => {
          const cells = [...(body.querySelector("tr")?.children ?? [])];
          return cells.length > 0 && cells.every((cell) => getComputedStyle(cell).boxShadow.includes("inset"));
        }),
        sameNetwork: pair.length > 1 && pair.every((item) => item.parentElement === pair[0].parentElement),
        innerBorder: cell ? getComputedStyle(cell).borderBottomWidth : "",
      };
    });
    assert.ok(separated.groups >= 2);
    assert.equal(separated.full, true);
    assert.equal(separated.lines, true);
    assert.equal(separated.sameNetwork, true);
    assert.equal(separated.innerBorder, "0px");
    await row.hover();
    const hover = await row.evaluate((node) => [...node.children].map((cell) => getComputedStyle(cell).backgroundColor));
    assert.equal(new Set(hover).size, 1);

    const id = await opener.getAttribute("aria-controls");
    await page.locator(`#${id} [data-source-jump]`).first().click();
    await page.waitForFunction(() => {
      const node = document.querySelector("#document");
      if (!node) return false;
      return document.activeElement === node && node.value.slice(node.selectionStart, node.selectionEnd).includes("green_output");
    });
    assert.equal(await page.locator("[data-section-name]").innerText(), "North");

    await showSignals(page);
    const keyboard = await expandSignal(page, "signal-A");
    await keyboard.focus();
    await page.keyboard.press("Enter");
    assert.equal(await keyboard.getAttribute("aria-expanded"), "false");
    assert.equal(await page.evaluate(() => document.activeElement?.dataset?.signalDisclosure), "true");
    await page.keyboard.press(" ");
    assert.equal(await keyboard.getAttribute("aria-expanded"), "true");
    assert.equal(await page.evaluate(() => document.activeElement?.closest("tr")?.dataset.channel), "signal-A");

    await page.evaluate(() => {
      document.querySelector("#signal-filter").dispatchEvent(new Event("input", { bubbles: true }));
    });
    assert.equal(await page.evaluate(() => document.activeElement?.closest("tr")?.dataset.channel), "signal-A");
    assert.equal(await disclosureButton(page, "signal-A").getAttribute("aria-expanded"), "true");

    await reach(page, "2");
    assert.equal(await disclosureButton(page, "signal-A").getAttribute("aria-expanded"), "true");
    assert.equal(await signalRow(page, "signal-A").getAttribute("data-tick"), "2");
    assert.equal(await signalRow(page, "signal-A").locator(".fl-live-signals__value").innerText(), "1");
    assert.deepEqual(await contributionRows(page, "signal-A"), [
      { name: "North.C1", value: "+2" },
      { name: "South.A1", value: "−1" },
    ]);

    await page.locator("#back").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    assert.equal(await signalRow(page, "signal-A").locator(".fl-live-signals__value").innerText(), "7");
    assert.deepEqual((await contributionRows(page, "signal-A")).map((item) => item.value), ["+2", "+5"]);

    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await reach(page, "1");
    assert.equal(await disclosureButton(page, "signal-A").getAttribute("aria-expanded"), "true");
    assert.equal(await signalRow(page, "signal-A").getAttribute("data-tick"), "1");
    assert.deepEqual((await contributionRows(page, "signal-A")).map((item) => item.value), ["+2", "+5"]);

    await expandSignal(page, "signal-B");
    const twins = await contributionRows(page, "signal-B");
    assert.equal(twins.length, 2);
    assert.deepEqual(twins.map((item) => item.name), ["North.C2", "North.C3"]);

    const signalC = await expandSignal(page, "signal-C");
    assert.deepEqual(await contributionRows(page, "signal-C"), [
      { name: "router · EventCombinator", value: "+4" },
    ]);
    const eventId = await signalC.getAttribute("aria-controls");
    await page.locator(`#${eventId} [data-source-jump]`).click();
    await page.waitForFunction(() => document.querySelector("#events-view") && !document.querySelector("#events-view").hidden);
    assert.equal(await page.locator("[data-event-wire-summary]").count(), 0);
    await page.waitForFunction(() => document.activeElement?.id === "event-source" && document.activeElement?.dataset.eventPort === "north_out");
    assert.equal(await page.locator("#event-block .fl-selectbox__value").innerText(), "router");

    await page.setViewportSize({ width: 390, height: 800 });
    await showSignals(page);
    const focused = await expandSignal(page, "signal-A");
    const narrow = await contributionFit(page, "signal-A");
    assert.equal(narrow.contained, true);
    assert.equal(narrow.sameRow, true);
    assert.equal(narrow.inside, true);
    assert.equal(await page.locator("#signal-sources").count(), 0);
    await focused.focus();
    await page.evaluate(() => {
      const input = document.querySelector("#signal-filter");
      input.value = "нет-такого-сигнала";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.waitForFunction(() => document.activeElement?.id === "signal-filter");
    await page.evaluate(() => {
      const input = document.querySelector("#signal-filter");
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    assert.equal(await disclosureButton(page, "signal-A").getAttribute("aria-expanded"), "true");

    await disclosureButton(page, "signal-A").focus();
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.value = `${area.value}\n`;
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.waitForFunction(() => document.querySelector("#signal-panel")?.dataset.run === "stale");
    assert.equal(await page.locator("[data-signal-disclosure][aria-expanded='true']").count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "signal-filter");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("свёрнутая верхняя группа сохраняет тик нижней и фокус строки", { timeout: 120_000 }, async () => {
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

    await page.locator(".fl-tree-node__name", { hasText: "South" }).click();
    await page.locator("#live-signals tr[data-scope='local']").first().waitFor();
    const shownTick = await page.locator("#tick-value").textContent();
    assert.equal(await page.locator("#live-signals tr[data-scope='local']").first().getAttribute("data-tick"), shownTick);
    await globalToggle.click();
    const opener = await expandSignal(page, "signal-A");
    assert.equal(await signalRow(page, "signal-A").getAttribute("data-tick"), shownTick);
    await opener.focus();
    const focusedTick = await page.evaluate(() => document.activeElement?.closest("tr")?.dataset.tick ?? "");
    assert.equal(focusedTick, shownTick);
    assert.equal(await page.evaluate(() => document.activeElement?.dataset?.signalDisclosure), "true");
    assert.equal(await page.locator("[data-signal-group='global']").getAttribute("aria-expanded"), "true");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("итог 0 показывает Test1.A1 +1 и Test2.D2 −1", { timeout: 120_000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900, zeroDraft());
  try {
    await showSignals(page);
    await reach(page, "1");
    const row = signalRow(page, "signal-A");
    await row.waitFor();
    assert.equal(await row.getAttribute("data-value"), "0");
    assert.equal(await row.locator(".fl-live-signals__value").innerText(), "0");
    await expandSignal(page, "signal-A");
    assert.deepEqual(await contributionRows(page, "signal-A"), [
      { name: "Test1.A1", value: "+1" },
      { name: "Test2.D2", value: "−1" },
    ]);
    await disclosureButton(page, "signal-A").focus();
    await reach(page, "2");
    assert.equal(await disclosureButton(page, "signal-A").getAttribute("aria-expanded"), "true");
    assert.equal(await row.getAttribute("data-tick"), "2");
    assert.equal(await row.locator(".fl-live-signals__value").innerText(), "0");
    assert.deepEqual(await contributionRows(page, "signal-A"), [
      { name: "Test1.A1", value: "+1" },
      { name: "Test2.D2", value: "−1" },
    ]);
    await page.setViewportSize({ width: 390, height: 800 });
    await showSignals(page);
    const narrow = await contributionFit(page, "signal-A");
    assert.equal(narrow.contained, true);
    assert.equal(narrow.sameRow, true);
    assert.equal(narrow.order, true);
    assert.equal(narrow.inside, true);
    assert.equal(narrow.value, "+1");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
