/** Сквозная приёмка эпика 0020: глобальные разделы, владение сетями и панель «Сети». */

import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { startServer } from "../../dev/server.mjs";
import { draftStorageKey, packWorkbench } from "../../src/draft-store.js";
import { focusDraftSection } from "../../src/project-sections.js";
import {
  compileProjectSections,
  previewSectionWires,
  stabilizeNetworkRecords,
} from "../../src/section-compile.js";
import { layoutStorageKey } from "../../pages/configure/panel-state.js";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const media = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.cursor/tasks/0020-epic-_-global-sections-and-networks/0005-task-_-acceptance/media",
);

let server;
let browser;
let port;

function url(pathname) {
  return `http://127.0.0.1:${port}${pathname}`;
}

function scenario(source = "") {
  return {
    source,
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

const UNDECLARED_GLOBAL_GREEN = "Глобальная сеть green_1 не объявлена";

function section(spec) {
  const node = {
    id: spec.id,
    type: spec.type ?? "section",
    name: spec.name,
    scheme: spec.scheme ?? "",
    scenario: spec.scenario ?? scenario(),
    ...(spec.networks ? { networks: spec.networks } : {}),
  };
  if (spec.book) node.book = spec.book;
  return node;
}

function many(color, count, start) {
  return Array.from({ length: count }, (_, index) => {
    const number = start + index;
    const port = color.startsWith("green") ? "green_output" : "red_output";
    const wire = `${color}_${number}`;
    return `constant ${color}n${number} = new Constant({ enabled: true, ${port}: ${wire}, signals: [{ signal: Signal.Signals.signal_A, constant: ${number} }] })`;
  }).join("\n");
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

const LINK_EVENT = `export class LinkRef extends EventCombinator {
  main() {
    const seen = Network.green_1.get(Signal.Signals.signal_A);
    if (seen > 0) Network.red_1.set(Signal.Signals.signal_B, 1);
  }
}
`;

const DEPOT_SCHEME = `constant depot_ready = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 5 }]
})
arithmetic DepotReadyAdd0 = new Arithmetic({
  green_input: green_1,
  green_output: green_1,
  left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_B
})`;

const STATION_SCHEME = `Constant({
  enabled: true,
  green_output: green_2,
  signals: []
})
Decider({
  green_input: green_1,
  conditions: [{
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})
Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 3 }]
})
event link = new EventCombinator({
  state: {}
})`;

const DISPATCH_EMPTY = `constant dispatch_feed = new Constant({
  enabled: true,
  green_output: green_1,
  signals: []
})`;

const DISPATCH_FEED = `Constant({
  enabled: true,
  green_output: green_1,
  signals: []
})
Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})`;

const RESERVE_HOLD = `constant hold = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 9 }]
})`;

const DISPATCH_IDLE = `event idle = new EventCombinator({
  state: {}
})`;

const DEPOT_LOCAL_ONLY = `constant depot_ready = new Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 5 }]
})`;

const STATION_NO_GREEN = `constant keep = new Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})`;

function acceptanceTree(dispatchScheme = "") {
  return [
    section({ id: "s1", type: "global-section", name: "Dispatch", scheme: dispatchScheme }),
    section({ id: "s2", type: "global-section", name: "Reserve", scheme: "" }),
    section({ id: "s3", type: "section", name: "Depot", scheme: DEPOT_SCHEME }),
    section({
      id: "s4",
      type: "section",
      name: "Station",
      scheme: STATION_SCHEME,
      scenario: scenario(LINK_EVENT),
    }),
  ];
}

function draftBody(tree, active, schemeOverride) {
  const current = find(tree, active);
  return JSON.stringify({
    version: 1,
    revision: 1,
    scheme: schemeOverride ?? current.scheme,
    scenario: current.scenario,
    active,
    tree,
  });
}

function ownerSectionId(snapshot, network = "green_1") {
  const dispatch = find(snapshot.tree, "s1");
  const record = dispatch?.networks?.find((item) => item.name === network);
  if (record?.ownerSectionId) return record.ownerSectionId;
  const compiled = compileProjectSections(snapshot, { seed: 2 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  return compiled.plan.wires.find((item) => item.name === network && item.scope === "global")?.ownerSectionId ?? null;
}

test.before(async () => {
  mkdirSync(media, { recursive: true });
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

async function openDraft(context, pathname, raw) {
  await context.addInitScript(() => {
    window.__configAnalysisNoWorker = true;
    window.__topologyDebounceMs = 0;
  });
  await context.addInitScript((payload) => {
    localStorage.setItem(payload.key, payload.raw);
  }, { key: draftStorageKey(pathname), raw });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url(pathname));
  await page.locator("#document").waitFor();
  await page.locator("[data-section-name]").waitFor();
  return { page, errors };
}

async function dismissDraftConflict(page) {
  const dialog = page.locator("#draft-conflict");
  if (await dialog.isVisible()) {
    await page.getByRole("button", { name: "Оставить этот текст" }).click();
    await dialog.waitFor({ state: "hidden" });
  }
}

async function openSection(page, name) {
  const current = (await page.locator("[data-section-name]").innerText()).trim();
  if (current === name) return;
  if (await page.locator("#project-tree").isHidden()) {
    await page.locator("[data-tree-open]").click();
    await page.locator("#project-tree").waitFor({ state: "visible" });
  }
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escaped}(?:\\s*Глобальный раздел)?$`);
  const button = page.locator("[data-tree-section] .fl-tree-node__name").filter({ hasText: pattern });
  await button.waitFor({ state: "visible" });
  await button.click();
  await page.waitForFunction((expected) => document.querySelector("[data-section-name]")?.textContent === expected, name);
}

async function fillScheme(page, text) {
  const code = page.locator("[data-work-view='code']");
  if (await code.count()) await code.click();
  await page.locator("#document").fill(text);
  await page.waitForFunction(() => {
    const status = document.querySelector("#editor-status");
    if (!status?.hidden) {
      const kind = status.dataset.kind;
      if (kind === "error" || kind === "errors" || kind === "ok") return true;
    }
    return document.querySelector("#document-state")?.textContent === "Код проверен";
  });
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

async function connectionTexts(page, network, scope = "global") {
  await showSignals(page);
  return page.locator(`#live-signals div.fl-network-block[data-network='${network}'][data-scope='${scope}'] [data-connection-jump]`).allTextContents();
}

async function stepOnce(page) {
  const before = await page.locator("#tick-value").textContent();
  await page.locator("#step").click();
  await page.waitForFunction((prev) => {
    const tick = document.querySelector("#tick-value")?.textContent ?? "";
    return tick !== prev && tick !== "—" && tick !== "";
  }, before, { timeout: 60_000 });
}

async function waitForStoredNetworkRecord(page, pathname, network = "green_1", present = true) {
  await page.waitForTimeout(450);
  await page.waitForFunction(({ key, net, expectPresent }) => {
    const raw = localStorage.getItem(key);
    if (!raw) return !expectPresent;
    try {
      const parsed = JSON.parse(raw);
      const walk = (nodes) => {
        for (const node of nodes ?? []) {
          if (node.id === "s1") return node;
          const nested = walk(node.children);
          if (nested) return nested;
        }
        return null;
      };
      const owner = walk(parsed.tree);
      const has = Boolean(owner?.networks?.some((item) => item.name === net));
      return has === expectPresent;
    } catch {
      return !expectPresent;
    }
  }, { key: draftStorageKey(pathname), net: network, expectPresent: present }, { timeout: 120_000 });
}

async function savedSnapshot(page, pathname = "/") {
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await page.waitForFunction((key) => localStorage.getItem(key) !== null, draftStorageKey(pathname));
  const raw = await page.evaluate((key) => localStorage.getItem(key), draftStorageKey(pathname));
  assert.equal(typeof raw, "string", "черновик не записан");
  const parsed = JSON.parse(raw);
  const packed = packWorkbench({
    scheme: parsed.scheme,
    scenario: parsed.scenario,
    book: parsed.book,
    active: parsed.active,
    tree: parsed.tree,
  });
  assert.ok(packed);
  return packed;
}

async function peekRawDraft(page, pathname = "/") {
  const raw = await page.evaluate((key) => localStorage.getItem(key), draftStorageKey(pathname));
  assert.equal(typeof raw, "string");
  return raw;
}

function ownerHasNetworkRecord(raw, network = "green_1") {
  const parsed = JSON.parse(raw);
  const owner = find(parsed.tree, "s1");
  return Boolean(owner?.networks?.some((item) => item.name === network));
}

async function openDiagnostics(page) {
  await page.waitForFunction(() => {
    const trigger = document.querySelector("#status-list");
    return Boolean(trigger && !trigger.hidden);
  });
  if ((await page.locator("#status-list").getAttribute("aria-expanded")) !== "true") {
    await page.locator("#status-list").click();
  }
  await page.locator("#diagnostics-list").waitFor({ state: "visible" });
}

async function assertDiagnosticNotice(page, message, present = true) {
  if (!present) {
    if (await page.locator("#status-list").isHidden()) return;
    await openDiagnostics(page);
    assert.equal(
      await page.locator("#diagnostics-list [data-notice]", { hasText: message }).count(),
      0,
      `ожидали отсутствие «${message}» в #diagnostics-list`,
    );
    return;
  }
  await page.waitForFunction(() => !document.querySelector("#status-list")?.hidden, undefined, { timeout: 60_000 });
  await openDiagnostics(page);
  await page.locator("#diagnostics-list [data-notice]", { hasText: message }).first().waitFor({ state: "visible" });
}

async function assertSignalScrollPersistence(page) {
  const beforeScroll = await page.evaluate(() => {
    const scroller = document.querySelector("#signal-scroll");
    scroller.scrollTop = 48;
    return scroller.scrollTop;
  });
  assert.ok(beforeScroll > 20, `прокрутка ${beforeScroll}`);
  await stepOnce(page);
  const afterScroll = await page.evaluate(() => document.querySelector("#signal-scroll").scrollTop);
  assert.equal(afterScroll, beforeScroll);
}

async function showEvents(page) {
  await page.locator("[data-work-view='events']").click();
  await page.waitForFunction(() => document.querySelector("#events-view")?.hidden === false
    || document.querySelector("[data-work-view='events']")?.getAttribute("aria-expanded") === "true");
  await page.locator("#event-source").waitFor({ state: "attached" });
}

async function fillEventSource(page, source) {
  await showEvents(page);
  await page.locator("#event-source").fill(source, { force: true });
  await page.waitForFunction(() => document.querySelector("[data-event-edit-status]")?.textContent === "Код проверен");
}

async function clearEventBindings(page) {
  await showEvents(page);
  await page.locator("#event-bindings-dialog").evaluate((node) => {
    if (!node.open) node.show();
  });
  const dialog = page.locator("#event-bindings-dialog");
  await dialog.waitFor();
  await dialog.evaluate((node) => {
    for (const input of node.querySelectorAll("input[type=checkbox]:checked")) {
      input.checked = false;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  await dialog.getByRole("button", { name: "Закрыть" }).click();
  await page.waitForFunction(() => document.querySelector("#event-bindings-dialog")?.open !== true);
  await fillEventSource(page, "");
}

async function bindEventWires(page, inputs, outputs) {
  await showEvents(page);
  await page.locator("#event-bindings-dialog").evaluate((node) => {
    if (!node.open) node.show();
  });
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

async function assertIndependentGroupCollapse(page) {
  await page.evaluate(() => {
    for (const node of document.querySelectorAll("#live-signals .fl-network-panel__group")) {
      if (node instanceof HTMLDetailsElement) node.open = true;
    }
  });
  await page.locator("#signal-group-global").click();
  const bands = await page.evaluate(() => {
    const groups = [...document.querySelectorAll("#live-signals .fl-network-panel__group")];
    return { globalOpen: groups[0]?.open, localOpen: groups[1]?.open };
  });
  assert.equal(bands.globalOpen, false);
  assert.equal(bands.localOpen, true);
}

async function expandSignal(page, signal, network = "green_1", scope = "global") {
  await showSignals(page);
  const row = page.locator(`#live-signals .fl-live-signals__row[data-network='${network}'][data-channel='${signal}'][data-scope='${scope}']`);
  await row.waitFor({ state: "attached" });
  const button = row.locator("[data-signal-disclosure]");
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
  const id = await button.getAttribute("aria-controls");
  await page.locator(`#${id}`).waitFor({ state: "visible" });
  return id;
}

async function contributionNames(page, signal, network = "green_1", scope = "global") {
  const id = await expandSignal(page, signal, network, scope);
  return page.locator(`#${id} [data-source-jump]`).allTextContents();
}

async function catalogPreview(catalogPage) {
  await catalogPage.goto(url("/ui/index.html#network-connections-preview"));
  await catalogPage.locator("#network-connections-preview").waitFor();
  await catalogPage.waitForFunction(() => Boolean(
    document.querySelector("#network-connections-preview .fl-network-block__identity"),
  ), undefined, { timeout: 90_000 });
  return catalogPage.locator("#network-connections-preview").innerText();
}

async function runScenario(pathname) {
  const tree = acceptanceTree();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { page, errors } = await openDraft(context, pathname, draftBody(tree, "s3"));
  try {
    await openSection(page, "Depot");
    await showSignals(page);
    assert.equal(await localNetworkBlock(page).count(), 1);
    assert.equal(await page.locator("#live-signals div.fl-network-block[data-scope='global'][data-network='green_1']").count(), 0);

    await openSection(page, "Station");
    await showSignals(page);
    assert.equal(await localNetworkBlock(page).count(), 1);
    assert.equal(await page.locator("#live-signals div.fl-network-block[data-scope='global'][data-network='green_1']").count(), 0);

    await openSection(page, "Dispatch");
    await fillScheme(page, DISPATCH_EMPTY);
    await page.waitForTimeout(1200);
    await page.waitForFunction(() => document.querySelector("#editor-status")?.dataset.kind === "ok"
      && document.querySelector("#step")?.disabled === false, undefined, { timeout: 60_000 });
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.dataset.current === "true", undefined, { timeout: 60_000 });
    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—");
    await showSignals(page);
    await page.waitForFunction(() => document.querySelectorAll("#live-signals div.fl-network-block[data-network='green_1'][data-scope='global'] [data-connection-jump]").length >= 1, undefined, { timeout: 60_000 });
    await showSignals(page);
    const idleGlobal = await page.locator("#live-signals details[data-network='green_1'][data-scope='global']").count();
    assert.equal(idleGlobal, 1);
    assert.equal(await page.locator("#live-signals .fl-live-signals__row[data-scope='global'][data-network='green_1'][data-value]").count(), 0);
    let connections = await connectionTexts(page, "green_1", "global");
    assert.ok(connections.length >= 3, `подключения green_1: ${connections.join(" | ")}`);
    assert.ok(connections.some((text) => text.includes("DepotReadyAdd0")));
    assert.ok(connections.some((text) => text.includes("D2")));
    let snap = await savedSnapshot(page, pathname);
    assert.equal(ownerSectionId(snap), "s1");

    await openSection(page, "Reserve");
    await fillScheme(page, RESERVE_HOLD);
    snap = await savedSnapshot(page, pathname);
    assert.equal(ownerSectionId(snap), "s1");
    connections = await connectionTexts(page, "green_1", "global");
    assert.ok(connections.some((text) => text.includes("hold")));

    await openSection(page, "Dispatch");
    await fillScheme(page, DISPATCH_FEED);
    await waitForStoredNetworkRecord(page, pathname, "green_1", true);
    assert.equal(ownerHasNetworkRecord(await peekRawDraft(page, pathname)), true);
    await openSection(page, "Dispatch");
    await stepOnce(page);
    const declaredSnap = await savedSnapshot(page, pathname);

    const jump = page.locator("#live-signals div.fl-network-block[data-network='green_1'][data-scope='global'] [data-connection-jump]", { hasText: "D2" });
    await jump.evaluate((node) => {
      const links = node.closest("details.fl-network-block__links");
      if (links instanceof HTMLDetailsElement) links.open = true;
    });
    await jump.click();
    assert.equal(await page.locator("[data-section-name]").innerText(), "Station");
    assert.equal(await page.locator("#scheme-view").isVisible(), true);
    await openSection(page, "Station");
    await expandSignal(page, "signal-A", "green_1", "global");
    const signalValue = await page.locator("#live-signals .fl-live-signals__row[data-scope='global'][data-network='green_1'][data-channel='signal-A']").getAttribute("data-value");
    assert.ok(Number(signalValue) >= 7, `сумма green_1.signal-A: ${signalValue}`);
    const names = await contributionNames(page, "signal-A", "green_1", "global");
    assert.ok(names.some((name) => name.includes("Dispatch")));
    assert.ok(names.some((name) => name.includes("Depot")));
    assert.ok(names.some((name) => name.includes("Reserve")));

    const beforeReset = await connectionTexts(page, "green_1", "global");
    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelector("#signal-panel")?.dataset.run === "none");
    const afterReset = await connectionTexts(page, "green_1", "global");
    assert.deepEqual(afterReset.sort(), beforeReset.sort());

    await openSection(page, "Station");
    await fillEventSource(page, LINK_EVENT);
    await page.waitForFunction(({ key }) => {
      const raw = localStorage.getItem(key);
      if (!raw) return false;
      const station = JSON.parse(raw).tree?.find((node) => node.id === "s4");
      return String(station?.scenario?.source ?? "").includes("Network.green_1");
    }, { key: draftStorageKey(pathname) });
    await openSection(page, "Reserve");
    await fillScheme(page, "");
    await openSection(page, "Dispatch");
    assert.equal(ownerHasNetworkRecord(await peekRawDraft(page, pathname)), true);
    await fillScheme(page, DISPATCH_IDLE);
    await page.waitForFunction(({ key }) => {
      const raw = localStorage.getItem(key);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      const dispatch = parsed.tree?.find((node) => node.id === "s1");
      const reserve = parsed.tree?.find((node) => node.id === "s2");
      return /event idle/.test(dispatch?.scheme ?? "") && reserve?.scheme === "";
    }, { key: draftStorageKey(pathname) });
    await waitForStoredNetworkRecord(page, pathname, "green_1", true);
    const idleRaw = await peekRawDraft(page, pathname);
    const idleSnap = structuredClone(declaredSnap);
    idleSnap.tree = JSON.parse(JSON.stringify(declaredSnap.tree));
    const idleOwnerNets = find(JSON.parse(idleRaw).tree, "s1")?.networks;
    if (idleOwnerNets?.length) find(idleSnap.tree, "s1").networks = idleOwnerNets.map((item) => ({ ...item }));
    find(idleSnap.tree, "s1").scheme = DISPATCH_IDLE;
    find(idleSnap.tree, "s2").scheme = "";
    const undeclaredSnap = stabilizeNetworkRecords({
      ...focusDraftSection(idleSnap, "s1"),
      scheme: DISPATCH_IDLE,
      scenario: scenario(),
    });
    assert.ok(undeclaredSnap);
    assert.equal(
      previewSectionWires(undeclaredSnap).diagnostics.some((item) => item.message === UNDECLARED_GLOBAL_GREEN),
      true,
    );

    assert.equal(ownerHasNetworkRecord(await peekRawDraft(page, pathname)), true);

    await openSection(page, "Dispatch");
    await openSection(page, "Depot");
    await page.waitForFunction(() => {
      const kind = document.querySelector("#editor-status")?.dataset.kind;
      return kind === "error" || kind === "errors";
    }, undefined, { timeout: 90_000 });
    await assertDiagnosticNotice(page, UNDECLARED_GLOBAL_GREEN, true);
    await page.reload();
    await page.locator("#document").waitFor();
    await dismissDraftConflict(page);
    assert.equal(ownerHasNetworkRecord(await peekRawDraft(page, pathname)), false);

    await openSection(page, "Dispatch");
    await fillScheme(page, DISPATCH_FEED);
    await waitForStoredNetworkRecord(page, pathname, "green_1", true);
    snap = await savedSnapshot(page, pathname);
    await openSection(page, "Depot");
    assert.equal(
      previewSectionWires(snap).diagnostics.some((item) => item.message === UNDECLARED_GLOBAL_GREEN),
      false,
    );
    await assertDiagnosticNotice(page, UNDECLARED_GLOBAL_GREEN, false);

    await openSection(page, "Station");
    await bindEventWires(page, ["green_1"], ["red_1"]);
    await openSection(page, "Dispatch");
    await stepOnce(page);
    await showSignals(page);
    const eventJump = page.locator(
      "#live-signals div.fl-network-block[data-network='green_1'][data-scope='global'] [data-connection-jump]",
      { hasText: "link" },
    );
    assert.ok(
      (await eventJump.count()) >= 1,
      `нет data-connection-jump к событию link (вход): ${(await connectionTexts(page, "green_1", "global")).join(" | ")}`,
    );
    await eventJump.first().evaluate((node) => {
      const links = node.closest("details.fl-network-block__links");
      if (links instanceof HTMLDetailsElement) links.open = true;
    });
    await eventJump.first().click();
    await page.waitForFunction(
      () => document.querySelector("[data-section-name]")?.textContent === "Station",
      undefined,
      { timeout: 30_000 },
    );
    await page.locator("#events-view").waitFor({ state: "visible", timeout: 60_000 });

    await openSection(page, "Reserve");
    await fillScheme(page, RESERVE_HOLD);
    await openSection(page, "Depot");
    await fillScheme(page, `${DEPOT_SCHEME}\n${many("red", 36, 2)}`);
    await openSection(page, "Station");
    await fillScheme(page, STATION_SCHEME);
    await fillEventSource(page, LINK_EVENT);
    await bindEventWires(page, ["green_1"], ["red_1"]);

    await openSection(page, "Reserve");
    await fillScheme(page, "");
    await openSection(page, "Dispatch");
    await fillScheme(page, DISPATCH_IDLE);
    await openSection(page, "Depot");
    await fillScheme(page, DEPOT_LOCAL_ONLY);
    await openSection(page, "Station");
    await clearEventBindings(page);
    await fillScheme(page, STATION_NO_GREEN);
    await waitForStoredNetworkRecord(page, pathname, "green_1", false);
    await savedSnapshot(page, pathname);
    const clearedRaw = await peekRawDraft(page, pathname);
    const ownerNode = find(JSON.parse(clearedRaw).tree, "s1");
    assert.equal(ownerNode && Object.hasOwn(ownerNode, "networks"), false);

    await page.reload();
    await page.locator("#document").waitFor();
    await dismissDraftConflict(page);
    await waitForStoredNetworkRecord(page, pathname, "green_1", false);
    const reopenedRaw = await peekRawDraft(page, pathname);
    const reopenedOwner = find(JSON.parse(reopenedRaw).tree, "s1");
    assert.equal(reopenedOwner && Object.hasOwn(reopenedOwner, "networks"), false);
    await showSignals(page);
    assert.equal(await page.locator("#live-signals details[data-network='green_1'][data-scope='global']").count(), 0);

    await openSection(page, "Dispatch");
    await fillScheme(page, `${DISPATCH_FEED}\n${many("red", 36, 2)}`);
    await openSection(page, "Reserve");
    await fillScheme(page, RESERVE_HOLD);
    await openSection(page, "Depot");
    await fillScheme(page, `${DEPOT_SCHEME}\n${many("red", 36, 2)}`);
    await openSection(page, "Station");
    await fillScheme(page, STATION_SCHEME);
    await fillEventSource(page, LINK_EVENT);
    await bindEventWires(page, ["green_1"], []);

    const legacyTree = [
      section({
        id: "s1",
        type: "global-section",
        name: "Dispatch",
        scheme: DISPATCH_IDLE,
        networks: [{ name: "green_1", color: "green" }],
      }),
      section({
        id: "s2",
        type: "section",
        name: "Station",
        scheme: `constant pick = new Constant({ enabled: true, green_output: green_1, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] })`,
        scenario: scenario("const x = Network.green_1;\n"),
      }),
    ];
    const legacyCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const legacy = await openDraft(legacyCtx, pathname, draftBody(legacyTree, "s2", legacyTree[1].scheme));
    try {
      let legacySnap = await savedSnapshot(legacy.page, pathname);
      assert.equal(
        previewSectionWires(legacySnap).diagnostics.some((item) => item.code === "undeclared-global-network"),
        true,
      );
      await openSection(legacy.page, "Dispatch");
      await fillScheme(legacy.page, `${DISPATCH_IDLE}\n${DISPATCH_EMPTY}`);
      legacySnap = await savedSnapshot(legacy.page, pathname);
      assert.equal(
        previewSectionWires(legacySnap).diagnostics.some((item) => item.code === "undeclared-global-network"),
        false,
      );
    } finally {
      await legacyCtx.close();
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await openSection(page, "Dispatch");
    await fillScheme(page, `${DISPATCH_FEED}\n${many("red", 80, 2)}`);
    await openSection(page, "Depot");
    await fillScheme(page, `${DEPOT_SCHEME}\n${many("red", 80, 2)}`);
    await showSignals(page);
    const panelLinks = await connectionTexts(page, "green_1", "global");
    await assertSignalScrollPersistence(page);
    await assertIndependentGroupCollapse(page);
    await page.screenshot({ path: path.join(media, `networks-1440${pathname.replace(/\//g, "-") || "-"}.png`), fullPage: false });

    const catalogPage = await context.newPage();
    const catalogText = await catalogPreview(catalogPage);
    await catalogPage.close();
    assert.ok(panelLinks.length >= 3, `панель: Dispatch (${panelLinks.join(" | ")})`);
    assert.ok(panelLinks.some((text) => text.includes("DepotReadyAdd0")), `панель: Depot (${panelLinks.join(" | ")})`);
    assert.ok(catalogText.includes("C1") || catalogText.includes("signal-A"), `каталог: демо-сети (${catalogText.slice(0, 160)})`);

    await page.setViewportSize({ width: 390, height: 800 });
    await page.locator("[data-work-view='networks']").click({ force: true });
    await page.locator("#signal-scroll").waitFor({ state: "attached", timeout: 15_000 });
    await page.evaluate(() => {
      for (const node of document.querySelectorAll(".fl-network-panel__group")) {
        if (node instanceof HTMLDetailsElement) node.open = true;
      }
    });
    const phone = await page.evaluate(() => {
      const scroller = document.querySelector("#signal-scroll");
      return {
        scrolls: scroller.scrollHeight > scroller.clientHeight + 1,
        overflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
      };
    });
    assert.equal(phone.overflow, true);
    if (phone.scrolls) {
      await assertSignalScrollPersistence(page);
      await assertIndependentGroupCollapse(page);
    }
    await page.screenshot({ path: path.join(media, `networks-390${pathname.replace(/\//g, "-") || "-"}.png`), fullPage: false });

    assert.equal(await page.locator("[data-work-view='overview']").count(), 0);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
}

test("сквозной сценарий глобальных сетей и разделов", { timeout: 360_000 }, async () => {
  mkdirSync(media, { recursive: true });
  await runScenario("/");
  await runScenario("/factorio-ide/");
});

test("старый выбор «Обзор» открывает «Код» и «Сети»", { timeout: 120_000 }, async () => {
  for (const pathname of ["/", "/factorio-ide/"]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      await context.addInitScript((key) => {
        sessionStorage.setItem(key, JSON.stringify({
          version: 1,
          primary: "overview",
          networks: false,
          narrow: "overview",
        }));
      }, layoutStorageKey(pathname));
      const tree = acceptanceTree(DISPATCH_FEED);
      const { page, errors } = await openDraft(context, pathname, draftBody(tree, "s1"));
      assert.equal(await page.locator("[data-work-view='overview']").count(), 0);
      assert.equal(await page.locator("[data-work-view='code']").getAttribute("aria-expanded"), "true");
      assert.equal(await page.locator("#scheme-view").isVisible(), true);
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }
});

test.after(async () => {
  let head;
  try {
    head = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  } catch {
    head = "unknown";
  }
  writeFileSync(path.join(media, "tree-head.txt"), `${head}\n`);
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});