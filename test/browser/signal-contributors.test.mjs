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
    Network.red_2.set(Signal.Signals.signal_A, 5);
  }
  main() {
    Network.red_2.set(Signal.Signals.signal_A, -1);
  }
}`;

const ROUTER = `export class Router extends EventCombinator {
  init() {
    Network.green_1.set(Signal.Signals.signal_C, 4);
    Network.green_4.set(Signal.Signals.signal_C, 9);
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
  await context.addInitScript(() => {
    window.__configAnalysisNoWorker = true;
    window.__topologyDebounceMs = 0;
  });
  await context.addInitScript((payload) => {
    localStorage.setItem(payload.key, payload.raw);
  }, { key: draftStorageKey("/"), raw });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator("#document").waitFor();
  await page.locator("[data-section-name]").waitFor();
  await page.waitForFunction(() => {
    const scheme = document.querySelector("#document-state")?.textContent;
    const event = document.querySelector("[data-event-edit-status]")?.textContent;
    return scheme === "Код проверен" || event === "Код проверен";
  });
  return { context, page, errors };
}

async function showSignals(page) {
  const narrow = await page.evaluate(() => window.matchMedia("(max-width: 900px)").matches);
  if (narrow) await page.locator("[data-work-view='networks']").click();
  await page.locator("#live-signals").waitFor({ state: "attached" });
  await page.evaluate(() => {
    for (const node of document.querySelectorAll(".fl-network-panel__group")) {
      if (node instanceof HTMLDetailsElement) node.open = true;
    }
  });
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
  for (let guard = 0; guard < 8; guard += 1) {
    if ((await page.locator("#tick-value").textContent()) === tick) return;
    await advance(page);
  }
  assert.equal(await page.locator("#tick-value").textContent(), tick);
}

function signalRow(page, signal, network = "green_1", scope = "global") {
  const scopeFilter = scope ? `[data-scope='${scope}']` : "";
  return page.locator(`#live-signals details.fl-network-block__signal.fl-live-signals__row${scopeFilter}[data-network='${network}'][data-channel='${signal}']`);
}

function disclosureButton(page, signal, network = "green_1", scope = "global") {
  return signalRow(page, signal, network, scope).locator("[data-signal-disclosure]");
}

async function expandSignal(page, signal, network = "green_1", scope = "global") {
  await showSignals(page);
  const row = signalRow(page, signal, network, scope);
  await row.waitFor({ state: "attached" });
  await row.evaluate((node) => {
    const group = node.closest(".fl-network-panel__group");
    if (group instanceof HTMLDetailsElement) group.open = true;
  });
  const button = disclosureButton(page, signal, network, scope);
  await button.waitFor();
  if ((await button.getAttribute("aria-expanded")) !== "true") {
    const narrow = await page.evaluate(() => window.matchMedia("(max-width: 900px)").matches);
    if (narrow) await button.evaluate((node) => node.click());
    else await button.click();
    await row.evaluate((node) => {
      const details = node.closest("details") ?? (node instanceof HTMLDetailsElement ? node : null);
      if (details instanceof HTMLDetailsElement) details.open = true;
      const toggle = details?.querySelector("[data-signal-disclosure]");
      toggle?.setAttribute("aria-expanded", "true");
    });
  }
  const id = await button.getAttribute("aria-controls");
  await page.locator(`#${id}`).waitFor({ state: "visible" });
  return button;
}

function sourcesRowLocator(page, panelId) {
  const panel = page.locator(`#${panelId}`);
  return panel.locator(":scope > div, .fl-live-signals__sources > div");
}

async function contributionRows(page, signal, network = "green_1", scope = "global") {
  const id = await disclosureButton(page, signal, network, scope).getAttribute("aria-controls");
  return sourcesRowLocator(page, id).evaluateAll((nodes) => nodes.map((node) => ({
    name: node.querySelector("[data-source-jump]")?.textContent ?? "",
    value: node.querySelector("dd")?.textContent ?? "",
  })));
}

async function contributionFit(page, signal, network = "green_1", scope = "global") {
  const id = await disclosureButton(page, signal, network, scope).getAttribute("aria-controls");
  return sourcesRowLocator(page, id).first().evaluate((node) => {
    const name = node.querySelector("dt").getBoundingClientRect();
    const value = node.querySelector("dd").getBoundingClientRect();
    const box = node.getBoundingClientRect();
    const panel = document.querySelector("#networks-column").getBoundingClientRect();
    return {
      sameRow: !(name.bottom < value.top - 1 || value.bottom < name.top - 1),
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
      { name: "North.ready_north", value: "+2" },
      { name: "South.dispatch", value: "+5" },
    ]);
    const wide = await contributionFit(page, "signal-A");
    assert.equal(wide.sameRow, true);
    assert.equal(wide.order, true);
    assert.equal(wide.inside, true);
    const separated = await page.evaluate(() => {
      const band = document.querySelector("#signal-band-global");
      const panel = document.querySelector("#live-signals[data-network-panel='true']");
      const blocks = [...document.querySelectorAll("#signal-band-global .fl-network-block")];
      const block = blocks.find((node) => node.dataset.network === "green_1") ?? null;
      const signalRows = [...(block?.querySelectorAll("[data-channel]") ?? [])];
      return {
        panel: Boolean(panel),
        networks: band?.querySelectorAll(".fl-network-block").length ?? 0,
        blocks: blocks.length,
        grouped: Boolean(block && signalRows.length > 1 && signalRows.every((row) => row.closest(".fl-network-block") === block)),
        hasBorder: block ? getComputedStyle(block).borderInlineStartWidth : "",
      };
    });
    assert.equal(separated.panel, true);
    assert.ok(separated.networks >= 1);
    assert.ok(separated.blocks >= 1);
    assert.equal(separated.grouped, true);
    assert.equal(separated.hasBorder, "3px");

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
    assert.equal(await page.evaluate(() => document.activeElement?.closest("[data-channel]")?.dataset.channel), "signal-A");

    await page.evaluate(() => {
      document.querySelector("#signal-filter").dispatchEvent(new Event("input", { bubbles: true }));
    });
    assert.equal(await page.evaluate(() => document.activeElement?.closest("[data-channel]")?.dataset.channel), "signal-A");
    assert.equal(await disclosureButton(page, "signal-A").getAttribute("aria-expanded"), "true");

    await reach(page, "2");
    assert.equal(await disclosureButton(page, "signal-A").getAttribute("aria-expanded"), "true");
    assert.equal(await signalRow(page, "signal-A").getAttribute("data-tick"), "2");
    assert.equal(await signalRow(page, "signal-A").locator(".fl-live-signals__value").innerText(), "1");
    assert.deepEqual(await contributionRows(page, "signal-A"), [
      { name: "North.ready_north", value: "+2" },
      { name: "South.dispatch", value: "−1" },
    ]);

    await page.locator("#back").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    assert.equal(await signalRow(page, "signal-A").locator(".fl-live-signals__value").innerText(), "7");
    assert.deepEqual((await contributionRows(page, "signal-A")).map((item) => item.value), ["+2", "+5"]);

    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelectorAll("[data-signal-disclosure][aria-expanded='true']").length === 0);
    await reach(page, "1");
    await expandSignal(page, "signal-A");
    assert.equal(await disclosureButton(page, "signal-A").getAttribute("aria-expanded"), "true");
    assert.equal(await signalRow(page, "signal-A").getAttribute("data-tick"), "1");
    assert.deepEqual((await contributionRows(page, "signal-A")).map((item) => item.value), ["+2", "+5"]);

    await expandSignal(page, "signal-B");
    const twins = await contributionRows(page, "signal-B");
    assert.equal(twins.length, 2);
    assert.deepEqual(twins.map((item) => item.name), ["North.C2", "North.marker"]);

    const signalC = await expandSignal(page, "signal-C");
    assert.deepEqual(await contributionRows(page, "signal-C"), [
      { name: "router · EventCombinator", value: "+4" },
    ]);
    const eventId = await signalC.getAttribute("aria-controls");
    await page.locator(`#${eventId} [data-source-jump]`).click();
    await page.waitForFunction(() => document.querySelector("#events-view") && !document.querySelector("#events-view").hidden);
    assert.equal(await page.locator("[data-event-wire-summary]").count(), 0);
    await page.waitForFunction(() => document.activeElement?.id === "event-source" && document.activeElement?.dataset.eventPort === "green_1");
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
    await page.waitForFunction(() => document.querySelector("#signal-panel")?.dataset.run === "none"
      && document.querySelector("#tick-value")?.textContent === "—");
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
    assert.equal(await page.locator("#signal-band-global").evaluate((node) => node.open), false);
    await reach(page, "2");
    assert.equal(await globalToggle.getAttribute("aria-expanded"), "false");
    assert.equal(await localToggle.getAttribute("aria-expanded"), "true");
    await globalToggle.focus();
    assert.equal(await page.evaluate(() => document.activeElement?.id), "signal-group-global");

    await page.locator(".fl-tree-node__name", { hasText: "South" }).click();
    await page.locator("#live-signals [data-scope='local'][data-channel]").first().waitFor();
    const shownTick = await page.locator("#tick-value").textContent();
    assert.equal(await page.locator("#live-signals [data-scope='local'][data-channel]").first().getAttribute("data-tick"), shownTick);
    await globalToggle.click();
    const opener = await expandSignal(page, "signal-A");
    assert.equal(await signalRow(page, "signal-A").getAttribute("data-tick"), shownTick);
    await opener.focus();
    const focusedTick = await page.evaluate(() => document.activeElement?.closest("[data-channel]")?.dataset.tick ?? "");
    assert.equal(focusedTick, shownTick);
    assert.equal(await page.evaluate(() => document.activeElement?.dataset?.signalDisclosure), "true");
    assert.equal(await page.locator("[data-signal-group='global']").getAttribute("aria-expanded"), "true");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("итог 0 показывает Test1.plus +1 и Test2.minus −1", { timeout: 120_000 }, async () => {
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
      { name: "Test1.plus", value: "+1" },
      { name: "Test2.minus", value: "−1" },
    ]);
    await disclosureButton(page, "signal-A").focus();
    await reach(page, "2");
    assert.equal(await disclosureButton(page, "signal-A").getAttribute("aria-expanded"), "true");
    assert.equal(await row.getAttribute("data-tick"), "2");
    assert.equal(await row.locator(".fl-live-signals__value").innerText(), "0");
    assert.deepEqual(await contributionRows(page, "signal-A"), [
      { name: "Test1.plus", value: "+1" },
      { name: "Test2.minus", value: "−1" },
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

const BLOCK_SOURCE = `Block {
  main() {
    if (this.tick === 2) Network.green_1.set(Signal.Signals.signal_0, 1);
  }
}
`;

const MAIN_SOURCE = `Block {
  main() {
    if (this.tick === 2) Network.green_1.set(Signal.Signals.signal_0, 1);
  }
}
Gate {
  main() {
    if (this.tick === 2) Network.green_1.set(Signal.Signals.signal_0, 2);
  }
}
`;

const SIDE_SOURCE = `Block {
  main() {
    if (this.tick === 2) Network.green_1.set(Signal.Signals.signal_0, 4);
  }
}
`;

const BOTH_OUTPUTS = `arithmetic both = new Arithmetic({
  red_output: red_1,
  green_output: green_1,
  left_operand: { constant: 4 },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_0
})`;

function namedDraft(source, options = {}) {
  const networks = options.networks ?? [{ name: "green_1", color: "green" }];
  const section = sectionNode("s1", "section", "Main", source, networks.length > 0 ? networks : undefined);
  section.scheme = options.scheme ?? "";
  return JSON.stringify({
    version: 1,
    revision: 1,
    scheme: section.scheme,
    scenario: scenario(source),
    active: "s1",
    tree: [section],
  });
}

function sectionNode(id, type, name, source, networks) {
  const node = {
    id,
    type,
    name,
    scheme: "",
    scenario: scenario(source),
  };
  if (networks) node.networks = networks;
  return node;
}

function sharedBlocksDraft() {
  const tree = [
    sectionNode("s1", "global-section", "Main", MAIN_SOURCE, [{ name: "green_1", color: "green" }]),
    sectionNode("s2", "section", "Side", SIDE_SOURCE),
  ];
  return JSON.stringify({
    version: 1,
    revision: 1,
    scheme: "",
    scenario: scenario(SIDE_SOURCE),
    active: "s2",
    tree,
  });
}

function signalAt(page, signal, network) {
  return page.locator(`#live-signals .fl-live-signals__row[data-network='${network}'][data-channel='${signal}']`);
}

async function openSignal(page, signal, network) {
  await showSignals(page);
  const row = signalAt(page, signal, network);
  await row.waitFor({ state: "attached" });
  await row.evaluate((node) => {
    const group = node.closest(".fl-network-panel__group");
    if (group instanceof HTMLDetailsElement) group.open = true;
  });
  const button = row.locator("[data-signal-disclosure]");
  if ((await button.getAttribute("aria-expanded")) !== "true") {
    const narrow = await page.evaluate(() => window.matchMedia("(max-width: 900px)").matches);
    if (narrow) await button.evaluate((node) => node.click());
    else await button.click();
    await row.evaluate((node) => {
      const details = node.closest("details") ?? (node instanceof HTMLDetailsElement ? node : null);
      if (details instanceof HTMLDetailsElement) details.open = true;
      const toggle = details?.querySelector("[data-signal-disclosure]");
      toggle?.setAttribute("aria-expanded", "true");
    });
  }
  const id = await button.getAttribute("aria-controls");
  await page.locator(`#${id}`).waitFor({ state: "visible" });
  return id;
}

function jumpNamed(page, id, label) {
  return page.locator(`#${id} [data-source-jump]`, { hasText: label });
}

async function eventCaret(page) {
  return page.locator("#event-source").evaluate((node) => {
    const start = node.selectionStart;
    const end = node.selectionEnd;
    const lineStart = node.value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
    const lineBreak = node.value.indexOf("\n", end);
    return {
      selected: node.value.slice(start, end),
      start,
      end,
      line: node.value.slice(lineStart, lineBreak === -1 ? node.value.length : lineBreak),
      after: node.value[end] ?? "",
      focused: document.activeElement === node,
      value: node.value,
      eventsHidden: document.querySelector("#events-view")?.hidden !== false,
      tick: document.querySelector("#tick-value")?.textContent ?? "",
      undo: document.querySelector("#undo")?.disabled !== false,
      section: document.querySelector("[data-section-name]")?.textContent ?? "",
    };
  });
}

test("имя блока выделяется в объявлении и не сдвигается по старому диапазону", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900, namedDraft(BLOCK_SOURCE));
  try {
    await showSignals(page);
    await reach(page, "3");
    const id = await openSignal(page, "signal-0", "green_1");
    assert.deepEqual(await contributionRows(page, "signal-0", "green_1", ""), [
      { name: "Main.Block", value: "+1" },
    ]);
    const before = await page.locator("#event-source").inputValue();
    assert.equal(await page.locator("#undo").isDisabled(), true);
    await jumpNamed(page, id, "Main.Block").click();
    const picked = await eventCaret(page);
    assert.equal(picked.section, "Main");
    assert.equal(picked.selected, "Block");
    assert.match(picked.line, /^Block\s*\{/);
    assert.equal(picked.after === " " || picked.after === "{", true);
    assert.equal(picked.focused, true);
    assert.equal(picked.eventsHidden, false);
    assert.equal(picked.tick, "3");
    assert.equal(picked.value, before);
    assert.equal(picked.undo, true);
    assert.equal(await signalAt(page, "signal-0", "green_1").getAttribute("data-tick"), "3");
    assert.equal(await signalAt(page, "signal-0", "green_1").getAttribute("data-value"), "1");

    await showSignals(page);
    const shiftedId = await openSignal(page, "signal-0", "green_1");
    await jumpNamed(page, shiftedId, "Main.Block").focus();
    await page.evaluate(() => {
      const area = document.querySelector("#event-source");
      area.value = `// сдвиг\n${area.value}`;
    });
    const shifted = await page.locator("#event-source").inputValue();
    await jumpNamed(page, shiftedId, "Main.Block").click();
    const moved = await eventCaret(page);
    assert.equal(moved.value, shifted);
    assert.equal(moved.selected, "Block");
    assert.equal(moved.start, moved.value.indexOf("Block"));
    assert.equal(moved.tick, "3");
    assert.equal(moved.undo, true);

    await showSignals(page);
    const staleId = await openSignal(page, "signal-0", "green_1");
    await jumpNamed(page, staleId, "Main.Block").focus();
    await page.evaluate(() => {
      const area = document.querySelector("#event-source");
      area.value = area.value.replaceAll("Block", "Other");
      area.setSelectionRange(0, 0);
    });
    const renamed = await page.locator("#event-source").inputValue();
    await jumpNamed(page, staleId, "Main.Block").click();
    const stale = await eventCaret(page);
    assert.equal(stale.value, renamed);
    assert.equal(stale.value.includes("Block"), false);
    assert.equal(stale.selected, "");
    assert.equal(stale.start, stale.end);
    assert.equal(stale.tick, "3");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("одноимённые блоки и два цвета выхода открывают свой источник", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900, sharedBlocksDraft());
  try {
    await showSignals(page);
    await reach(page, "3");
    assert.equal(await page.locator("[data-section-name]").innerText(), "Side");
    const id = await openSignal(page, "signal-0", "green_1");
    assert.deepEqual(await page.locator(`#${id} [data-source-jump]`).allTextContents(), [
      "Main.Block",
      "Main.Gate",
      "Side.Block",
    ]);

    await jumpNamed(page, id, "Main.Block").click();
    const mainBlock = await eventCaret(page);
    assert.equal(mainBlock.section, "Main");
    assert.equal(mainBlock.selected, "Block");
    assert.match(mainBlock.line, /^Block\s*\{/);
    assert.equal(mainBlock.value.includes("Gate {"), true);
    assert.notEqual(mainBlock.start, mainBlock.value.indexOf("Gate"));
    assert.equal(mainBlock.tick, "3");
    assert.equal(mainBlock.focused, true);

    await showSignals(page);
    const gateId = await openSignal(page, "signal-0", "green_1");
    await jumpNamed(page, gateId, "Main.Gate").focus();
    await page.keyboard.press("Enter");
    const gate = await eventCaret(page);
    assert.equal(gate.section, "Main");
    assert.equal(gate.selected, "Gate");
    assert.match(gate.line, /^Gate\s*\{/);
    assert.equal(gate.tick, "3");
    assert.equal(gate.value, mainBlock.value);

    await showSignals(page);
    const sideId = await openSignal(page, "signal-0", "green_1");
    await jumpNamed(page, sideId, "Side.Block").click();
    const side = await eventCaret(page);
    assert.equal(side.section, "Side");
    assert.equal(side.selected, "Block");
    assert.match(side.line, /^Block\s*\{/);
    assert.equal(side.value.includes("Gate"), false);
    assert.equal(side.tick, "3");

    await page.setViewportSize({ width: 390, height: 800 });
    await showSignals(page);
    const narrowId = await openSignal(page, "signal-0", "green_1");
    await jumpNamed(page, narrowId, "Main.Block").focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector("#events-view")?.hidden === false);
    const narrow = await eventCaret(page);
    assert.equal(narrow.section, "Main");
    assert.equal(narrow.selected, "Block");
    assert.equal(narrow.eventsHidden, false);
    assert.equal(narrow.focused, true);
    assert.equal(narrow.tick, "3");
    assert.equal(await page.locator("#networks-column").isHidden(), true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("два цвета одного комбинатора выделяют свой выход", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900, namedDraft("", {
    scheme: BOTH_OUTPUTS,
    networks: [],
  }));
  try {
    await showSignals(page);
    await reach(page, "1");
    const greenId = await openSignal(page, "signal-0", "green_1");
    await jumpNamed(page, greenId, "Main.both").click();
    await page.waitForFunction(() => document.activeElement?.id === "document");
    const green = await page.locator("#document").evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd));
    assert.match(green, /green_output:\s*green_1/);
    assert.equal(green.includes("red_output"), false);

    await showSignals(page);
    const redId = await openSignal(page, "signal-0", "red_1");
    await jumpNamed(page, redId, "Main.both").click();
    await page.waitForFunction(() => {
      const node = document.querySelector("#document");
      return document.activeElement === node && node.value.slice(node.selectionStart, node.selectionEnd).includes("red_output");
    });
    const red = await page.locator("#document").evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd));
    assert.match(red, /red_output:\s*red_1/);
    assert.equal(red.includes("green_output"), false);
    assert.equal(await page.locator("#tick-value").textContent(), "1");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("подключения green_1 и signal-A раскрываются независимо", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900);
  try {
    await showSignals(page);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
      && document.querySelector("#live-signals details.fl-network-block__signal[data-channel='signal-A']"));
    const links = page.locator("#live-signals .fl-network-block[data-network='green_1'] details.fl-network-block__links").first();
    assert.equal(await links.evaluate((node) => node.open), false);
    await expandSignal(page, "signal-A");
    assert.equal(await links.evaluate((node) => node.open), false);
    await links.locator("summary").click();
    const state = await page.evaluate(() => {
      const lin = document.querySelector("#live-signals .fl-network-block[data-network='green_1'] details.fl-network-block__links");
      const sig = document.querySelector("#live-signals details.fl-network-block__signal[data-channel='signal-A']");
      const scroll = document.querySelector("#signal-scroll");
      return { links: lin?.open === true, signal: sig?.open === true, scroll: scroll?.contains(document.querySelector("#signal-band-global")) && scroll?.contains(document.querySelector("#signal-band-local")) };
    });
    assert.equal(state.links, true);
    assert.equal(state.signal, true);
    assert.equal(state.scroll, true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
