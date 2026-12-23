#!/usr/bin/env node
/** Одноразовая диагностика стенда port@1000 (не часть манифеста). */
import { startServer } from "./server.mjs";
import { draftStorageKey } from "../src/draft-store.js";
import { productionBrowserContextOptions } from "../test/browser/editor-browser-profile.mjs";
import { createRequire } from "node:module";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

function constant(index, wire = "red_1") {
  return `Constant(
\tenabled: true,
\tred_output: ${wire},
\tsignals: [{ signal: Signal.Signals.signal_clock, constant: ${index} }]
)`;
}

function manyConstants(count, wire = "red_1") {
  return Array.from({ length: count }, (_, index) => constant(index + 1, wire)).join("\n\n");
}

function snapshot(scheme, activeId = "s1") {
  const scenario = { source: "", everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
  const schemes = {
    s1: activeId === "s1" ? scheme : manyConstants(30),
    s2: activeId === "s2" ? scheme : manyConstants(30),
    s3: activeId === "s3" ? scheme : manyConstants(30),
    s4: activeId === "s4" ? scheme : manyConstants(30),
  };
  return {
    active: activeId === "g1" ? "s4" : activeId,
    scheme,
    scenario,
    tree: [
      { id: "s1", type: "section", name: "A", scheme: schemes.s1, scenario },
      { id: "s2", type: "section", name: "B", scheme: schemes.s2, scenario },
      { id: "s3", type: "section", name: "C", scheme: schemes.s3, scenario },
      { id: "s4", type: "global-section", name: "Global", scheme: schemes.s4, scenario },
    ],
  };
}

const baseScheme = manyConstants(30);
const debounceMs = 1000;
const packed = snapshot(baseScheme, "s1");
const draftKey = draftStorageKey("/factorio-ide/pages/configure/");
const draft = {
  format: "f-logic-draft",
  version: 1,
  revision: 1,
  active: "s1",
  scheme: baseScheme,
  scenario: packed.scenario,
  tree: packed.tree,
};

const server = await startServer({ host: "127.0.0.1", port: 0 });
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext(productionBrowserContextOptions());
const page = await context.newPage();
await page.addInitScript(({ key, body, debounce }) => {
  window.__topologyDebounceMs = debounce;
  localStorage.setItem(key, body);
}, { key: draftKey, body: JSON.stringify(draft), debounce: debounceMs });
await page.goto(`${origin}/factorio-ide/pages/configure/`);
await page.locator("#document").waitFor();
await page.waitForFunction((expected) => document.querySelector("#document")?.value === expected, baseScheme, {
  timeout: 15_000,
});
await page.waitForFunction(
  () => {
    const metrics = document.__flProjectAnalysisMetrics;
    if (!metrics?.pendingTopology) return false;
    if (metrics.pendingTopology()) return false;
    const bridge = window.__analysisEditorBridge;
    return bridge?.isReady?.() === true;
  },
  undefined,
  { timeout: 25_000 },
);

const probe = await page.evaluate(async ({ debounce, tree }) => {
  const field = document.querySelector("#document");
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const emitInput = () => field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: " " }));
  const snap = () => ({
    fieldHead: field.value.slice(0, 120),
    fieldWire: (field.value.match(/red_output: (red_\d+)/u) || [])[1],
    editorWire: (window.__configAnalysis ? null : null),
  });
  const journal = [];
  for (let index = 0; index < 4; index += 1) {
    const wire = `red_${index + 2}`;
    field.value = field.value.replace(/red_output: red_\d+/u, `red_output: ${wire}`);
    field.focus();
    emitInput();
    journal.push({ step: index, wire, afterInput: snap(), pending: document.__flProjectAnalysisMetrics?.pendingTopology?.() });
    await sleep(120);
  }
  await sleep(debounce + 120);
  await sleep(8000);
  const bridge = window.__analysisEditorBridge;
  const accepted = bridge?.readAcceptedRevision?.() ?? "";
  const [graphPart, sourcePart] = accepted.split("\u0000");
  let acceptedS1Wire = null;
  try {
    const sections = JSON.parse(sourcePart || "[]");
    const scheme = sections.find((row) => row.id === "s1")?.scheme ?? "";
    acceptedS1Wire = (scheme.match(/red_output: (red_\d+)/u) || [])[1] ?? null;
  } catch {
    acceptedS1Wire = "parse-error";
  }
  let fieldGraphKey = "";
  let needsHeavy = null;
  try {
    const { createEditorTopologyPlanner } = await import(`/factorio-ide/src/incremental-topology.js?${Date.now()}`);
    const planner = createEditorTopologyPlanner();
    const fieldSnap = { scheme: field.value, active: "s1", tree };
    planner.applyHeavyLocal(fieldSnap);
    const sync = planner.sync(fieldSnap, { pendingRevision: "x", refreshPresentation: false });
    fieldGraphKey = sync.graphKey?.includes("red_5") ? "has-red_5" : sync.graphKey?.includes("red_2") ? "has-red_2" : "no-port-change";
    needsHeavy = sync.needsHeavy;
  } catch (error) {
    fieldGraphKey = String(error);
  }
  return {
    editorStatus: document.querySelector("#editor-status")?.dataset?.kind ?? null,
    fieldGraphKey,
    journal,
    fieldFinalWire: (field.value.match(/red_output: (red_\d+)/u) || [])[1],
    pending: document.__flProjectAnalysisMetrics?.pendingTopology?.(),
    bridgeReady: bridge?.isReady?.(),
    acceptedS1Wire,
    graphHasRed5: graphPart.includes("red:red_5:red_output"),
    acceptedHasRed5: accepted.includes("red:red_5:red_output"),
    acceptedSnippet: accepted.slice(0, 400),
    heavyJournal: bridge?.readJournal?.(),
    telemetry: bridge?.controller?.readTelemetry?.(),
    needsHeavy,
  };
}, { debounce: debounceMs, tree: packed.tree });

console.log(JSON.stringify(probe, null, 2));
await browser.close();
await new Promise((resolve) => server.close(resolve));