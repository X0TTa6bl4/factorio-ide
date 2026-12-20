/** Приёмка разделов: две станции, общий тик, файл, глобальный провод и перенос. */

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { normalizeDraftSnapshot } from "../../src/project-sections.js";
import { compileProjectSections } from "../../src/section-compile.js";
import { confirmAppDialog } from "./app-dialog-helpers.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");
const media = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.cursor/tasks/_archive/0007-epic-_-project-sections/0004-task-_-trial-acceptance/media",
);

let server;
let browser;
let port;

function url(pathname) {
  return `http://127.0.0.1:${port}${pathname}`;
}

function constant(name, wire, value, signal = "signal_A") {
  const portName = wire.startsWith("green") ? "green_output" : "red_output";
  return `constant ${name} = new Constant({
  enabled: true,
  ${portName}: ${wire},
  signals: [{ signal: Signal.Signals.${signal}, constant: ${value} }]
})`;
}

function stationScheme(ready) {
  const signals = ready ? "[{ signal: Signal.Signals.signal_A, constant: 1 }]" : "[]";
  return `Constant({
  enabled: true,
  green_output: green_ready,
  signals: ${signals}
})

Decider({
  red_input: red_pick,
  green_output: green_seen,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_C },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Signals.signal_B, constant: 1 }]
})

event choose = new EventCombinator({
  state: {}
})
`;
}

function gateSource(mark = "") {
  return `export class StationGate extends EventCombinator {
  main() {
    ${mark}
    const ready = Network.green_ready.get(Signal.Signals.signal_A);
    if (ready !== 0) Network.red_pick.set(Signal.Signals.signal_C, 1);
  }
}
`;
}

function rollSource(name, seedMark, scale, shift) {
  return `export class ${name} extends EventCombinator {
  init() {
    Network.red_1.set(Signal.Signals.signal_B, ${seedMark});
  }
  main() {
    Network.red_1.set(Signal.Signals.signal_B, this.tick + ${shift});
  }
}
`;
}

function readerScheme() {
  return `Decider({
  green_input: green_1,
  green_output: green_note,
  conditions: [{
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Signals.signal_B, constant: 1 }]
})
`;
}

function idleScheme() {
  return `${constant("idle", "red_9", 0)}
event clock = new EventCombinator({
  state: { started: false }
})`;
}

function clockSource() {
  return `export class Clock extends EventCombinator {
  main() {}
}
`;
}

function noteSource() {
  return `export class Note extends EventCombinator {
  main() {}
}
`;
}

function eventScheme(name) {
  return `event ${name} = new EventCombinator({
  state: {}
})`;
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

async function openEditor(width = 1440, height = 900) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript(() => {
    window.__configAnalysisNoWorker = true;
    window.__topologyDebounceMs = 0;
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url("/"));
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

function localNetworkBlock(page, network = "green_1") {
  return page.locator(`#live-signals div.fl-network-block[data-scope="local"][data-network="${network}"]`);
}

function globalNetworkBlock(page, network = "green_1") {
  return page.locator(`#live-signals div.fl-network-block[data-scope="global"][data-network="${network}"]`);
}

async function shot(page, name) {
  mkdirSync(media, { recursive: true });
  await page.screenshot({ path: path.join(media, name), fullPage: false });
}

async function nameDialog(page, value, type) {
  const dialog = page.locator("#tree-name-dialog");
  await dialog.waitFor({ state: "visible" });
  await dialog.locator("#tree-name-input").fill(value);
  if (type) await dialog.locator(`input[value='${type}']`).check();
  await dialog.locator("button[value='ok']").click();
  await dialog.waitFor({ state: "hidden" });
}

async function clickMenu(node) {
  await node.locator(".fl-tree-row").first().locator("[data-tree-menu]").click();
}

function rowActions(node) {
  return node.page().locator("#tree-row-menu");
}

function nodeOf(page, name) {
  return page.locator("[data-tree-toggle], [data-tree-section]").filter({ hasText: name }).locator("xpath=ancestor::li[@data-tree-node][1]");
}

async function addFolder(page, parentName, name) {
  if (parentName) {
    const parent = nodeOf(page, parentName);
    await clickMenu(parent);
    await rowActions(parent).locator("[data-tree-action='folder']").click();
  } else {
    await page.locator("[data-tree-root='folder']").click();
  }
  await nameDialog(page, name);
}

async function addSection(page, parentName, name, type) {
  if (parentName) {
    const parent = nodeOf(page, parentName);
    await clickMenu(parent);
    await rowActions(parent).locator("[data-tree-action='section']").click();
  } else {
    await page.locator("[data-tree-root='section']").click();
  }
  await nameDialog(page, name, type ?? "section");
}

async function openSection(page, name) {
  const current = (await page.locator("[data-section-name]").innerText()).trim();
  if (current === name) return;
  const button = page.locator("[data-tree-section] .fl-tree-node__name", { hasText: name });
  await button.click();
  await page.waitForFunction((expected) => document.querySelector("[data-section-name]")?.textContent === expected, name);
}

async function showCode(page) {
  const code = page.locator("[data-work-view='code']");
  if (await code.count()) await code.click();
  await page.locator("#document").waitFor();
}

async function fillScheme(page, text) {
  await showCode(page);
  const revision = await page.locator("#editor-status").getAttribute("data-revision");
  await page.locator("#document").fill(text);
  try {
    await page.waitForFunction((previous) => {
      const status = document.querySelector("#editor-status");
      return status?.dataset.kind === "ok"
        && document.querySelector("#document-state")?.textContent === "Код проверен"
        && (previous === null || status.dataset.revision !== previous)
        && document.querySelector("#step")?.disabled === false;
    }, revision, { timeout: 60_000 });
  } catch (error) {
    const state = await page.locator("#document-state").innerText().catch(() => "");
    const label = await page.locator("#status-list").getAttribute("aria-label").catch(() => "");
    const notices = await page.locator("[data-notice]").allInnerTexts().catch(() => []);
    const section = await page.locator("[data-section-name]").innerText().catch(() => "");
    throw new Error(`«${section}»: статус «${state}», список «${label}», замечания ${JSON.stringify(notices)}`, { cause: error });
  }
}

async function showEvents(page) {
  await page.locator("[data-work-view='events']").click();
  await page.locator("#event-source").waitFor();
}

async function openEventBindings(page) {
  await page.locator("#event-bindings-dialog").evaluate((node) => {
    if (!node.open) node.show();
  });
}

async function bindCreatedOutput(page, name) {
  await openEventBindings(page);
  const dialog = page.locator("#event-bindings-dialog");
  await dialog.waitFor();
  await dialog.getByRole("button", { name: "Пишет в" }).click();
  await dialog.getByRole("button", { name: `Новый провод ${name}` }).click();
  await dialog.getByRole("button", { name: "Закрыть" }).click();
  await page.waitForFunction(() => document.querySelector("#event-bindings-dialog")?.open !== true);
}

async function bindWires(page, inputs, outputs) {
  await openEventBindings(page);
  const dialog = page.locator("#event-bindings-dialog");
  await dialog.waitFor();
  if (inputs.length > 0) {
    await dialog.getByRole("button", { name: "Читает из" }).click();
    for (const name of inputs) {
      await dialog.locator("[data-event-wire-search]").fill(name);
      await dialog.locator("label").filter({ hasText: name }).locator("input").check();
    }
  }
  if (outputs.length > 0) {
    await dialog.getByRole("button", { name: "Пишет в" }).click();
    for (const name of outputs) {
      await dialog.locator("[data-event-wire-search]").fill(name);
      await dialog.locator("label").filter({ hasText: name }).locator("input").check();
    }
  }
  await dialog.getByRole("button", { name: "Закрыть" }).click();
  await page.waitForFunction(() => document.querySelector("#event-bindings-dialog")?.open !== true);
}

async function fillEvent(page, source) {
  await showEvents(page);
  await page.locator("#event-source").fill(source);
  await page.locator("#event-source").evaluate((node) => {
    node.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
  await page.waitForFunction(() => document.querySelector("[data-event-edit-status]")?.textContent === "Код проверен");
  await page.locator("#event-source").blur();
  await page.waitForFunction(() => document.querySelector("[data-event-edit-status]")?.textContent === "Код проверен");
}

async function oneStep(page) {
  const before = await page.locator("#tick-value").evaluate((node) => ({
    text: node.textContent,
    current: node.dataset.current,
  }));
  await page.locator("#step").click();
  try {
    await page.waitForFunction((prev) => {
      const node = document.querySelector("#tick-value");
      const value = node?.textContent ?? "";
      if (value === "—") return false;
      if (value !== prev.text) return true;
      return prev.current !== "true" && node?.dataset.current === "true";
    }, before, { timeout: 20000 });
  } catch (error) {
    const scheme = await page.locator("#document-state").textContent();
    const detail = await page.locator("#status-list").getAttribute("aria-label");
    throw new Error(`Шаг с «${before.text}» не опубликован. ${scheme}. ${detail ?? ""}`, { cause: error });
  }
}

async function stepTo(page, tick) {
  for (let guard = 0; guard < 12; guard += 1) {
    const stable = await page.evaluate((target) => {
      const node = document.querySelector("#tick-value");
      return node?.textContent === String(target) && node.dataset.current === "true";
    }, tick);
    if (stable) return;
    await oneStep(page);
  }
  const now = await page.locator("#tick-value").textContent();
  throw new Error(`Не дошли до границы ${tick}, сейчас «${now}».`);
}

async function channel(page, network, name, scope) {
  await showSignals(page);
  const hyphen = name;
  const underscored = name.replace(/-/g, "_");
  let root = "#live-signals";
  if (scope === "local") root = "#signal-band-local";
  else if (scope === "global") root = "#signal-band-global";
  const block = scope
    ? `${root} div.fl-network-block[data-network="${network}"][data-scope="${scope}"]`
    : `${root} div.fl-network-block[data-network="${network}"]`;
  let row = page.locator(`${block} .fl-live-signals__row[data-channel="${hyphen}"], ${block} .fl-live-signals__row[data-channel="${underscored}"]`);
  if (await row.count() === 0 && !scope) {
    row = page.locator(`#live-signals .fl-live-signals__row[data-network="${network}"][data-channel="${hyphen}"], #live-signals .fl-live-signals__row[data-network="${network}"][data-channel="${underscored}"]`);
  }
  if (await row.count() === 0) return 0;
  return Number(await row.first().getAttribute("data-value"));
}

async function retype(page, name) {
  const node = nodeOf(page, name);
  await clickMenu(node);
  await rowActions(node).locator("[data-tree-action='retype']").click();
  const dialog = page.locator("#tree-type-dialog");
  await dialog.waitFor({ state: "visible" });
  return dialog;
}

async function applyRetype(page) {
  await page.locator("#tree-type-apply").click();
  await page.locator("#tree-type-dialog").waitFor({ state: "hidden" });
}

async function savedSnapshot(page) {
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  const raw = await page.evaluate((key) => localStorage.getItem(key), draftStorageKey("/"));
  assert.equal(typeof raw, "string", "черновик ещё не записан");
  const snapshot = normalizeDraftSnapshot(JSON.parse(raw));
  assert.ok(snapshot, "черновик страницы не собрался");
  return snapshot;
}

function sectionWalk(snapshot) {
  const names = [];
  const visit = (nodes) => {
    for (const node of nodes ?? []) {
      if (node.type === "section" || node.type === "global-section") names.push(node.name);
      if (node.children) visit(node.children);
    }
  };
  visit(snapshot.tree);
  return names;
}

function compiledIdentity(snapshot) {
  const compiled = compileProjectSections(snapshot, { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  return {
    devices: compiled.devices.map((device) => ({
      id: device.id,
      sectionId: device.sectionId,
      name: device.name,
      kind: device.kind,
    })),
    events: compiled.events.map((event) => ({
      id: event.id,
      sectionId: event.sectionId,
      name: event.name,
      source: event.source,
    })),
  };
}

test("две станции выбираются в одном тике, каретка и файл сохраняются", { timeout: 240000 }, async () => {
  const { context, page, errors } = await openEditor();
  try {
    await addSection(page, null, "NorthStation");
    await openSection(page, "NorthStation");
    await fillScheme(page, stationScheme(true));
    await fillEvent(page, gateSource());
    await bindWires(page, ["green_ready"], ["red_pick"]);
    await addSection(page, null, "SouthStation");
    await openSection(page, "SouthStation");
    await fillScheme(page, stationScheme(false));
    await fillEvent(page, gateSource());
    await bindWires(page, ["green_ready"], ["red_pick"]);

    await openSection(page, "NorthStation");
    await showCode(page);
    const northText = await page.locator("#document").inputValue();
    const caretAt = northText.indexOf("green_ready");
    await page.locator("#document").evaluate((node, at) => {
      node.focus();
      node.setSelectionRange(at, at + "green_ready".length);
    }, caretAt);
    await openSection(page, "SouthStation");
    await fillEvent(page, gateSource("// правка южного сценария"));
    assert.match(await page.locator("#event-source").inputValue(), /правка южного сценария/);
    await openSection(page, "NorthStation");
    await showCode(page);
    const restored = await page.locator("#document").evaluate((node) => ({
      value: node.value,
      start: node.selectionStart,
      end: node.selectionEnd,
    }));
    assert.equal(restored.value, northText);
    assert.equal(restored.start, caretAt);
    assert.equal(restored.end, caretAt + "green_ready".length);

    await stepTo(page, 0);
    assert.equal(await channel(page, "red_pick", "signal-C", "local"), 0);
    assert.equal(await channel(page, "green_seen", "signal-B", "local"), 0);
    const tick = await page.locator("#tick-value").innerText();
    await page.locator("[data-work-view='events']").click();
    assert.equal(await page.locator("#tick-value").innerText(), tick);
    await showCode(page);
    assert.equal(await page.locator("#tick-value").innerText(), tick);
    await openSection(page, "SouthStation");
    assert.equal(await page.locator("#tick-value").innerText(), tick);
    assert.equal(await channel(page, "red_pick", "signal-C", "local"), 0);

    await stepTo(page, 1);
    assert.equal(await channel(page, "red_pick", "signal-C", "local"), 0);
    await openSection(page, "NorthStation");
    assert.equal(await page.locator("#tick-value").innerText(), "1");
    assert.equal(await channel(page, "red_pick", "signal-C", "local"), 1);
    assert.equal(await channel(page, "green_seen", "signal-B", "local"), 0);
    await stepTo(page, 2);
    assert.equal(await channel(page, "green_seen", "signal-B", "local"), 1);
    await openSection(page, "SouthStation");
    assert.equal(await page.locator("#tick-value").innerText(), "2");
    assert.equal(await channel(page, "red_pick", "signal-C", "local"), 0);
    assert.equal(await channel(page, "green_seen", "signal-B", "local"), 0);

    await addSection(page, null, "Link", "global-section");
    await openSection(page, "Link");
    await fillScheme(page, constant("link", "green_link", 1));
    await openSection(page, "NorthStation");
    await stepTo(page, 1);
    assert.equal(await channel(page, "green_link", "signal-A", "global"), 1);
    assert.equal(await channel(page, "red_pick", "signal-C", "local"), 1);
    const sharedTick = await page.locator("#tick-value").innerText();
    await openSection(page, "SouthStation");
    assert.equal(await page.locator("#tick-value").innerText(), sharedTick);
    assert.equal(await channel(page, "green_link", "signal-A", "global"), 1);
    assert.equal(await channel(page, "red_pick", "signal-C", "local"), 0);
    await shot(page, "stations-1440.png");
    await page.setViewportSize({ width: 390, height: 700 });
    await page.locator("[data-tree-open]").click();
    await page.locator("#project-tree").waitFor({ state: "visible" });
    await shot(page, "stations-390.png");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.keyboard.press("Escape");

    await page.locator("[data-topbar-menu] summary").click();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Сохранить" }).click();
    const download = await downloadPromise;
    const filePath = path.join(media, "stations-draft.json");
    await download.saveAs(filePath);
    const exported = JSON.parse(readFileSync(filePath, "utf8"));
    assert.equal(exported.format, "f-logic-draft");
    const exportedNames = JSON.stringify(exported.tree);
    assert.match(exportedNames, /NorthStation/);
    assert.match(exportedNames, /SouthStation/);
    assert.match(exportedNames, /Link/);

    await page.reload();
    await page.locator("[data-section-name]").waitFor();
    await openSection(page, "NorthStation");
    assert.match(await page.locator("#document").inputValue(), /green_ready/);
    await openSection(page, "SouthStation");
    assert.match(await page.locator("#document").inputValue(), /signals: \[\]/);
    await openSection(page, "NorthStation");
    await stepTo(page, 1);
    const keptTick = await page.locator("#tick-value").innerText();

    const fresh = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const imported = await fresh.newPage();
    await imported.goto(url("/"));
    await imported.locator("#document").waitFor();
    await imported.locator("[data-draft-file]").setInputFiles(filePath);
    await confirmAppDialog(imported);
    await imported.locator("[data-tree-section]").filter({ hasText: "SouthStation" }).waitFor();
    await openSection(imported, "NorthStation");
    assert.match(await imported.locator("#document").inputValue(), /green_ready/);
    await openSection(imported, "SouthStation");
    assert.match(await imported.locator("#document").inputValue(), /South|signals: \[\]/);
    await fresh.close();

    await openSection(page, "SouthStation");
    await showCode(page);
    const broken = `${await page.locator("#document").inputValue()}\n???`;
    await page.locator("#document").fill(broken);
    await page.waitForFunction(() => (document.querySelector("#document-state")?.textContent ?? "") !== "Код проверен");
    await openSection(page, "NorthStation");
    await page.waitForFunction(() => {
      const node = document.querySelector("#tick-value");
      return node?.textContent === "—"
        && node.dataset.current === "false"
        && document.querySelector("#signal-panel")?.dataset.run === "none"
        && !document.querySelector("#live-signals [data-value]");
    });
    assert.equal(await page.locator("#stale-note, [data-run-pending]").count(), 0);
    assert.equal(await page.locator("#tick-value").innerText(), "—");
    assert.doesNotMatch(await page.locator("#signal-panel").innerText(), /\{/);
    await showCode(page);
    await page.locator("#status-list").click();
    await page.locator("[data-notice]", { hasText: "SouthStation" }).locator("[data-jump]").click();
    assert.equal(await page.locator("[data-section-name]").innerText(), "SouthStation");
    const jumped = await page.locator("#document").evaluate((node) => ({
      value: node.value,
      start: node.selectionStart,
    }));
    assert.match(jumped.value, /\?\?\?/);
    assert.ok(jumped.start > 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("старый файл без дерева открывается одним разделом", { timeout: 120000 }, async () => {
  const scheme = constant("legacy", "green_9", 9);
  const { context, page, errors } = await openEditor();
  try {
    const importLegacy = page.locator("[data-draft-file]").setInputFiles({
      name: "f-logic-draft.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({
        format: "f-logic-draft",
        version: 1,
        scheme,
        scenario: {
          source: "",
          everyTick: true,
          inputChanged: false,
          stateText: "{}",
          timeoutMs: "1000",
        },
      })),
    });
    await importLegacy;
    await confirmAppDialog(page);
    await page.waitForFunction((text) => document.querySelector("#document")?.value === text, scheme);
    assert.equal(await page.locator("[data-section-name]").innerText(), "Main");
    assert.equal(await page.locator("[data-tree-section]").count(), 1);
    await stepTo(page, 0);
    assert.equal(await channel(page, "green_9", "signal-A"), 9);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("локальные 2 и 5 складываются в глобальную 7 и снова разделяются", { timeout: 240000 }, async () => {
  const { context, page, errors } = await openEditor();
  try {
    await openSection(page, "Main");
    await fillScheme(page, idleScheme());
    await fillEvent(page, clockSource());
    await addFolder(page, null, "Станции");
    await addFolder(page, "Станции", "Грузовые");
    await addSection(page, "Грузовые", "North");
    await openSection(page, "North");
    await fillScheme(page, `${constant("north", "green_1", 2)}\n${eventScheme("note")}`);
    await fillEvent(page, noteSource());
    await addSection(page, "Грузовые", "South");
    await openSection(page, "South");
    await fillScheme(page, constant("south", "green_1", 5));

    await openSection(page, "North");
    await stepTo(page, 0);
    assert.equal(await channel(page, "green_1", "signal-A", "local"), 2);
    const splitTick = await page.locator("#tick-value").innerText();
    await openSection(page, "South");
    assert.equal(await page.locator("#tick-value").innerText(), splitTick);
    assert.equal(await channel(page, "green_1", "signal-A", "local"), 5);
    assert.equal(await globalNetworkBlock(page).count(), 0);

    await addSection(page, null, "Dispatch");
    await openSection(page, "Dispatch");
    await fillScheme(page, readerScheme());
    await openSection(page, "North");
    await stepTo(page, 0);
    assert.equal(await channel(page, "green_1", "signal-A", "local"), 2);
    await openSection(page, "South");
    assert.equal(await channel(page, "green_1", "signal-A", "local"), 5);
    await openSection(page, "Dispatch");
    assert.equal(await channel(page, "green_1", "signal-A", "local"), 0);
    const dialog = await retype(page, "Dispatch");
    assert.match(await dialog.innerText(), /Станут глобальными/);
    assert.match(await dialog.innerText(), /green_1/);
    await applyRetype(page);
    await addSection(page, null, "Empty");
    await openSection(page, "North");
    await stepTo(page, 0);
    assert.equal(await channel(page, "green_1", "signal-A", "global"), 7);
    assert.equal(await globalNetworkBlock(page).count(), 1);
    for (const name of ["North", "South", "Dispatch", "Empty"]) {
      await openSection(page, name);
      assert.equal(await page.locator("#tick-value").innerText(), "0");
      assert.equal(await channel(page, "green_1", "signal-A", "global"), 7);
      assert.equal(await localNetworkBlock(page).count(), 0);
      const color = await page.locator("#signal-band-global details[data-network='green_1'][data-scope='global'] summary .fl-wire-name").evaluate((node) => getComputedStyle(node).color);
      assert.equal(color, "rgb(164, 199, 233)");
    }
    await shot(page, "global-green-1440.png");

    const back = await retype(page, "Dispatch");
    assert.match(await back.innerText(), /Станут локальными/);
    await applyRetype(page);
    await openSection(page, "North");
    await stepTo(page, 0);
    assert.equal(await channel(page, "green_1", "signal-A", "local"), 2);
    await openSection(page, "South");
    assert.equal(await channel(page, "green_1", "signal-A", "local"), 5);
    await openSection(page, "Dispatch");
    assert.equal(await channel(page, "green_1", "signal-A", "local"), 0);
    assert.equal(await globalNetworkBlock(page).count(), 0);

    await addSection(page, null, "Ledger", "global-section");
    await openSection(page, "Ledger");
    await fillScheme(page, readerScheme());
    const again = await retype(page, "Dispatch");
    assert.match(await again.innerText(), /Станут глобальными/);
    await applyRetype(page);
    await openSection(page, "North");
    await stepTo(page, 0);
    assert.equal(await channel(page, "green_1", "signal-A", "global"), 7);
    const stay = await retype(page, "Dispatch");
    assert.match(await stay.innerText(), /Останутся глобальными/);
    assert.match(await stay.innerText(), /green_1/);
    await applyRetype(page);
    await openSection(page, "South");
    await stepTo(page, 0);
    assert.equal(await channel(page, "green_1", "signal-A", "global"), 7);
    await openSection(page, "Dispatch");
    assert.equal(await channel(page, "green_1", "signal-A", "global"), 7);
    assert.equal(await channel(page, "green_1", "signal-A", "local"), 0);

    await openSection(page, "North");
    await showEvents(page);
    await openEventBindings(page);
    const wires = page.locator("#event-bindings-dialog");
    await wires.waitFor();
    await wires.getByRole("button", { name: "Новый провод green_2" }).click();
    const created = wires.locator("label").filter({ hasText: "green_2" });
    assert.equal((await created.innerText()).includes("Глобальная сеть"), false);
    await wires.getByRole("button", { name: "Читает из" }).click();
    const shared = wires.locator("label").filter({ hasText: "green_1" });
    assert.match(await shared.innerText(), /Глобальная сеть/);
    await wires.getByRole("button", { name: "Закрыть" }).click();

    await showCode(page);
    const probe = constant("probe", "green_8", 4, "signal_B");
    const beforeProbe = await page.locator("#document").inputValue();
    await page.locator("#document").fill(`${beforeProbe}\n${probe}`);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("#document").evaluate((node) => {
      const at = node.value.indexOf("green_8");
      node.focus();
      node.setSelectionRange(at, at + "green_8".length);
    });
    await page.keyboard.type("g");
    const menu = page.locator("[data-suggest='caret']");
    await menu.waitFor({ state: "visible" });
    await menu.locator("[data-value='green_1']").click();
    await page.waitForFunction(() => /green_output:\s*green_1/.test(document.querySelector("#document").value));
    await page.locator(".fl-editor__paint .net-global").first().waitFor();
    await stepTo(page, 0);
    assert.equal(await channel(page, "green_1", "signal-A", "global"), 7);
    assert.equal(await channel(page, "green_1", "signal-B", "global"), 4);
    assert.equal(await localNetworkBlock(page).count(), 0);
    assert.equal(await page.locator("#live-signals div.fl-network-block[data-scope='local'][data-network='green_2']").count(), 1);
    assert.equal(await page.locator("#live-signals .fl-live-signals__row[data-network='green_1'][data-channel='signal-A']").count(), 1);
    assert.equal(await page.locator("#live-signals .fl-live-signals__row[data-network='green_1'][data-channel='signal-B']").count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("перенос станции сохраняет ID, исходники и сигналы тиков 0–5", { timeout: 240000 }, async () => {
  const { context, page, errors } = await openEditor();
  try {
    await openSection(page, "Main");
    await fillScheme(page, idleScheme());
    await fillEvent(page, clockSource());
    await addFolder(page, null, "Станции");
    await addFolder(page, null, "Архив");
    await addSection(page, "Станции", "North");
    await openSection(page, "North");
    await fillScheme(page, `${constant("north", "green_1", 2)}\n${eventScheme("roll")}`);
    await fillEvent(page, rollSource("NorthRoll", 2, 1000, 0));
    await bindCreatedOutput(page, "red_1");
    await addSection(page, "Станции", "South");
    await openSection(page, "South");
    await fillScheme(page, `${constant("south", "green_1", 5)}\n${eventScheme("mark")}`);
    await fillEvent(page, rollSource("SouthMark", 5, 100, 1));
    await bindCreatedOutput(page, "red_1");

    async function sample() {
      const rows = [];
      await openSection(page, "North");
      for (let tick = 0; tick <= 5; tick += 1) {
        await stepTo(page, tick);
        await openSection(page, "North");
        const north = {
          green: await channel(page, "green_1", "signal-A", "local"),
          red: await channel(page, "red_1", "signal-B", "local"),
        };
        const seen = await page.locator("#tick-value").innerText();
        await openSection(page, "South");
        assert.equal(await page.locator("#tick-value").innerText(), seen);
        const south = {
          green: await channel(page, "green_1", "signal-A", "local"),
          red: await channel(page, "red_1", "signal-B", "local"),
        };
        rows.push({ tick: Number(seen), north, south });
      }
      return rows;
    }

    const beforeOrder = sectionWalk(await savedSnapshot(page));
    assert.ok(beforeOrder.indexOf("North") < beforeOrder.indexOf("South"), beforeOrder.join(" | "));
    const beforeIdentity = compiledIdentity(await savedSnapshot(page));
    const beforeRows = await sample();
    assert.ok(beforeRows.every((row) => row.north.green === 2 && row.south.green === 5));
    assert.ok(beforeRows.some((row) => row.north.red !== row.south.red));

    const northNode = nodeOf(page, "North");
    await clickMenu(northNode);
    await rowActions(northNode).locator("[data-tree-action='move']").click();
    const moveDialog = page.locator("#tree-move-dialog");
    await moveDialog.waitFor({ state: "visible" });
    await moveDialog.evaluate((dialog) => {
      const button = [...dialog.querySelectorAll("button")].find((item) => item.textContent.trim() === "Архив");
      if (!button) throw new Error([...dialog.querySelectorAll("button")].map((item) => item.textContent).join(" | "));
      button.click();
    });
    await moveDialog.waitFor({ state: "hidden" });
    await page.waitForFunction(() => {
      const node = [...document.querySelectorAll("[data-tree-section]")].find((item) => item.querySelector(".fl-tree-node__name")?.textContent === "North");
      return (node?.getAttribute("title") ?? "").includes("Архив");
    });
    const movedTitle = await page.locator("[data-tree-section]").filter({ hasText: "North" }).getAttribute("title");
    const afterOrder = sectionWalk(await savedSnapshot(page));
    assert.match(movedTitle ?? "", /Архив/, `путь «${movedTitle}», обход ${afterOrder.join(" | ")}`);
    assert.ok(afterOrder.indexOf("South") < afterOrder.indexOf("North"), afterOrder.join(" | "));
    const afterIdentity = compiledIdentity(await savedSnapshot(page));
    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelector("#signal-panel")?.dataset.run === "none");
    const afterRows = await sample();
    assert.deepEqual(afterIdentity, beforeIdentity);
    assert.deepEqual(afterRows, beforeRows);
    const northEvent = beforeIdentity.events.find((event) => event.name === "roll");
    const southEvent = beforeIdentity.events.find((event) => event.name === "mark");
    assert.notEqual(northEvent.id, southEvent.id);
    assert.match(northEvent.source, /NorthRoll/);
    assert.match(southEvent.source, /SouthMark/);
    writeFileSync(path.join(media, "move-trace.json"), `${JSON.stringify({
      seed: 1,
      beforeOrder,
      afterOrder,
      devices: beforeIdentity.devices,
      events: beforeIdentity.events.map((event) => ({
        id: event.id,
        sectionId: event.sectionId,
        name: event.name,
        source: event.source,
      })),
      ticks: beforeRows,
    }, null, 2)}\n`);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
