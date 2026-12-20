/** Chromium + реальный Worker для CUT-02 (без fast-hooks). */

import { draftStorageKey } from "../../../src/draft-store.js";
import { CONFIGURE_PATH, STANDARD_DEBOUNCE_MS } from "./expected.mjs";

export function sampleDraft(scheme, activeId = "s1") {
  return {
    format: "f-logic-draft",
    version: 1,
    active: activeId,
    scheme,
    tree: [
      {
        id: "s1",
        type: "section",
        name: "Line",
        scheme,
        children: [],
      },
    ],
  };
}

export function constantBlock(index, wire = "red_1") {
  return `Constant({
  enabled: true,
  red_output: ${wire},
  signals: [{ signal: Signal.Signals.signal_clock, constant: ${index} }]
})`;
}

export async function openConfigureRealWorker(context, port, options = {}) {
  const scheme = options.scheme ?? constantBlock(1, "red_1");
  const debounce = options.debounceMs ?? STANDARD_DEBOUNCE_MS;
  const draft = sampleDraft(scheme);
  const page = await context.newPage();
  const draftKey = draftStorageKey(CONFIGURE_PATH);
  await page.addInitScript(({ key, body, debounceMs }) => {
    window.__topologyDebounceMs = debounceMs;
    window.__configAnalysisNoWorker = false;
    localStorage.setItem(key, body);
  }, { key: draftKey, body: JSON.stringify(draft), debounceMs: debounce });
  await page.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
  await page.waitForFunction(() => document.querySelector("#step")?.disabled === false
    && Boolean(document.__topologyPlanner?.current), { timeout: 240_000 });
  return page;
}

export async function readWorkerIntegrationProbe(page) {
  return page.evaluate(async () => {
    const host = document.__configAnalysis;
    const bridge = window.__analysisEditorBridge;
    return {
      bridgeInstalled: Boolean(bridge),
      acceptedRevision: bridge?.readAcceptedRevision?.() ?? null,
      consumerRevision: bridge?.readConsumerRevision?.() ?? null,
      workerActive: host?.active === true && window.__configAnalysisNoWorker !== true,
      debounceMs: Number(window.__topologyDebounceMs ?? 0),
      plannerRecalc: document.__topologyPlanner?.recalcCount ?? null,
      diagnosticsKind: document.querySelector("#editor-status")?.dataset.kind ?? null,
      documentState: document.querySelector("#document-state")?.textContent ?? null,
      panelNetworks: document.__topologyPlanner?.current?.networks?.length ?? 0,
    };
  });
}

export async function replaceRedOutput(page, wireName) {
  const field = page.locator("#document");
  await field.evaluate((area, name) => {
    area.value = area.value.replace(/red_output: red_\d+/u, `red_output: ${name}`);
    area.focus();
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  }, wireName);
}

export async function dispatchInput(page) {
  await page.locator("#document").evaluate((field) => {
    field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  });
}

export async function waitHeavyGraphSettled(page, minWaitMs = STANDARD_DEBOUNCE_MS) {
  const started = Date.now();
  await page.waitForTimeout(Math.min(400, minWaitMs));
  await page.waitForFunction(async (deadlineMs) => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const end = performance.now() + deadlineMs;
    while (performance.now() < end) {
      const bridge = window.__analysisEditorBridge;
      if (bridge?.isGraphSettled?.()) return true;
      const pending = document.__topologyPlanner?.pendingRevision?.() ?? "";
      const metricsPending = document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? false;
      if (!pending && !metricsPending && document.querySelector("#document-state")?.textContent === "Код проверен") {
        return true;
      }
      await sleep(50);
    }
    return false;
  }, Math.max(0, minWaitMs - (Date.now() - started)) + 4000, { timeout: minWaitMs + 15_000 });
}

export async function readRevisionUnity(page) {
  return page.evaluate(() => {
    const bridge = window.__analysisEditorBridge;
  const revision = bridge?.readConsumerRevision?.() ?? null;
    const diagnostics = bridge?.readDiagnosticsRevision?.() ?? revision;
    const panel = bridge?.readPanelRevision?.() ?? revision;
    const index = bridge?.readIndexRevision?.() ?? revision;
    return { revision, diagnostics, panel, index };
  });
}

export async function setBrokenPort(page) {
  await page.locator("#document").evaluate((area) => {
    area.value = area.value.replace(/red_output: red_\d+/u, "red_output: red_");
    area.focus();
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  });
}

export async function readWireOwner(page, wire = "red_1") {
  return page.evaluate((name) => {
    const wires = document.__topologyPlanner?.current?.networks ?? [];
    const row = wires.find((item) => item.name === name && item.color === "red");
    return row?.ownerSectionId ?? null;
  }, wire);
}