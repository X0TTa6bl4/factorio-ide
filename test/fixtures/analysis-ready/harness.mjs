/** Готовность редактора и отказ от legacy planner (BG-READY). */

import { draftStorageKey } from "../../../src/draft-store.js";
import {
  waitEditorTopologyPublished,
  rejectWrongBrowserProfile,
} from "../../browser/analysis-topology-readiness.mjs";
import { EDITOR_ENTRY_PATHS } from "./expected.mjs";

const ROOT_SCHEME_MARK = "Signal.Signals.signal_A";
const OPEN_BUDGET_MS = 30_000;
const FRESH_PUBLICATION_BUDGET_MS = 30_000;

function scenario() {
  return { source: "", everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
}

export function baseDraft() {
  const scheme = `Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 3 }]
})
Constant({
  enabled: true,
  green_output: green_2,
  signals: []
})`;
  const scen = scenario();
  return {
    format: "f-logic-draft",
    version: 1,
    revision: 1,
    active: "s1",
    scheme,
    scenario: scen,
    tree: [
      { id: "s1", type: "section", name: "North", scheme, scenario: scen },
      { id: "s2", type: "section", name: "South", scheme: constantSouth(), scenario: scen },
    ],
  };
}

function constantSouth() {
  return `Constant({
  enabled: true,
  green_output: green_2,
  signals: []
})`;
}

export const ANALYSIS_READY_ROOT_SCHEME_MARK = ROOT_SCHEME_MARK;

export async function collectReadinessFailureProbe(page) {
  return page.evaluate(() => {
    const bridge = window.__analysisEditorBridge;
    const metrics = document.__flProjectAnalysisMetrics;
    const journal = bridge?.readJournal?.() ?? null;
    const lastReq = journal?.requests?.length ? journal.requests[journal.requests.length - 1] : null;
    return {
      url: location.href,
      profileNoWorker: window.__configAnalysisNoWorker === true,
      stepDisabled: document.querySelector("#step")?.disabled ?? null,
      pending: metrics?.pendingTopology?.() ?? null,
      bridgeInstalled: Boolean(bridge),
      bridgeReady: bridge?.isReady?.() ?? null,
      acceptedRevision: bridge?.readAcceptedRevision?.() ?? null,
      requestId: lastReq?.requestId ?? lastReq?.id ?? null,
      networkCount: document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length,
      documentState: document.querySelector("#document-state")?.textContent ?? null,
      debounceMs: Number(window.__topologyDebounceMs ?? -1),
      gateHeld: globalThis.__flWorkerTransportGate?.heldCount?.() ?? 0,
    };
  });
}

export async function openEditorEntry(context, port, pathname, options = {}) {
  const debounceMs = options.debounceMs ?? 1000;
  const page = await context.newPage();
  const draftKey = draftStorageKey(
    pathname.includes("configure") ? "/factorio-ide/pages/configure/" : pathname,
  );
  await page.addInitScript(({ key, body, debounce }) => {
    window.__topologyDebounceMs = debounce;
    window.__configAnalysisNoWorker = false;
    if (body) localStorage.setItem(key, body);
  }, {
    key: draftKey,
    body: pathname === "/" || pathname.includes("configure") ? JSON.stringify(baseDraft()) : null,
    debounce: debounceMs,
  });
  const url = `http://127.0.0.1:${port}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
  await page.goto(url);
  await page.waitForFunction(() => document.querySelector("#document") && document.querySelector("#step"));
  await rejectWrongBrowserProfile(page);
  await waitEditorTopologyPublished(page, options.readyTimeoutMs ?? OPEN_BUDGET_MS);
  await page.waitForFunction(
    () => document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length > 0,
    undefined,
    { timeout: options.readyTimeoutMs ?? OPEN_BUDGET_MS },
  );
  const expectedScheme = baseDraft().scheme;
  const loaded = await page.locator("#document").inputValue();
  const storageProbe = await page.evaluate((key) => ({
    url: location.href,
    pathname: location.pathname,
    draftKey: key,
    stored: localStorage.getItem(key),
    keys: Object.keys(localStorage),
  }), draftKey);
  if (loaded.includes("Decider(") || loaded.includes("CONFIGURATION_EXAMPLE")) {
    throw new Error(
      `открыт CONFIGURATION_EXAMPLE вместо фикстуры analysis-ready: ${JSON.stringify({
        loaded: loaded.slice(0, 220),
        expected: expectedScheme.slice(0, 220),
        storageProbe,
      })}`,
    );
  }
  if (loaded !== expectedScheme) {
    throw new Error(
      `черновик не загружен: ожидалась схема baseDraft(), получено ${JSON.stringify({
        loaded: loaded.slice(0, 220),
        expected: expectedScheme.slice(0, 220),
        storageProbe,
      })}`,
    );
  }
  return page;
}

export function wrongDraftStorageKeys(pathname = "/") {
  return {
    wrongKey: draftStorageKey("/__analysis-ready-wrong-draft-key__"),
    rightKey: draftStorageKey(pathname),
  };
}

/** Контроль I06: черновик под неверным ключом не подхватывается на `/`. */
export async function openEditorEntryWrongDraftKey(context, port, pathname = "/") {
  const page = await context.newPage();
  const { wrongKey, rightKey } = wrongDraftStorageKeys(pathname);
  await page.addInitScript(({ wrongKey: bad, rightKey: good, body, debounce }) => {
    window.__topologyDebounceMs = debounce;
    window.__configAnalysisNoWorker = false;
    localStorage.setItem(bad, body);
    localStorage.removeItem(good);
  }, {
    wrongKey,
    rightKey,
    body: JSON.stringify(baseDraft()),
    debounce: 1000,
  });
  await page.goto(`http://127.0.0.1:${port}${pathname}`);
  await page.waitForFunction(() => document.querySelector("#document") && document.querySelector("#step"));
  await rejectWrongBrowserProfile(page);
  return page;
}

export async function readReadinessProbe(page) {
  return page.evaluate(() => {
    const bridge = window.__analysisEditorBridge;
    const metricsPending = Boolean(document.__flProjectAnalysisMetrics?.pendingTopology?.());
    return {
      bridgeInstalled: Boolean(bridge),
      ready: bridge?.isReady?.() ?? false,
      acceptedRevision: bridge?.readAcceptedRevision?.() ?? null,
      journal: bridge?.readJournal?.() ?? null,
      usesPlannerPending: metricsPending,
      legacyPlannerPendingOnly: false,
      networkCount: document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length,
      schemeMarkPresent: document.querySelector("#document")?.value?.includes("Signal.Signals.signal_A") ?? false,
      sectionLabel: document.querySelector("[data-section-name]")?.textContent?.trim() ?? "",
      debounceMs: Number(window.__topologyDebounceMs ?? -1),
    };
  });
}

export async function editDocumentSpace(page) {
  await page.locator("#document").evaluate((area) => {
    area.value = `${area.value} `;
    area.focus();
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: " " }));
  });
}

/** Смена порта в схеме (heavy), не пробел (BG-READY.01). */
export async function editDocumentPort(page) {
  await page.locator("#document").evaluate((area) => {
    if (/red_output:\s*red_\d+/u.test(area.value)) {
      area.value = area.value.replace(/red_output:\s*red_\d+/u, "red_output: red_9");
    } else if (/green_output:\s*green_\d+/u.test(area.value)) {
      area.value = area.value.replace(/green_output:\s*green_\d+/u, "green_output: green_9");
    } else {
      throw new Error("editDocumentPort: в схеме нет red_/green_ порта");
    }
    area.focus();
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  });
}

export async function replayCapturedInspectProjectResult(page) {
  return page.evaluate(() => globalThis.__flWorkerTransportGate?.replayLastInspectResult?.() ?? { ok: false });
}

export async function readTransportGateProbe(page) {
  return page.evaluate(() => {
    const gate = globalThis.__flWorkerTransportGate;
    return {
      held: gate?.heldCount?.() ?? 0,
      heldRows: gate?.heldSnapshot?.() ?? [],
      lastInspect: gate?.lastInspectSnapshot?.() ?? null,
      replay: gate?.readReplayProbe?.() ?? null,
    };
  });
}

export async function readProjectSessionId(page) {
  return page.evaluate(() => document.flProjectIdentity?.snapshot?.()?.identity?.projectId ?? null);
}

export async function assertNoForceReadyWithoutInspect(page, { staleAt, previousAccepted }) {
  const premature = await page.evaluate(({ deliveredAt, prev }) => {
    const bridge = window.__analysisEditorBridge;
    const probe = globalThis.__flWorkerMessageProbe;
    const inspect = probe?.outbound?.some(
      (row) => row.kind === "inspect-project" && row.at >= deliveredAt,
    );
    if (bridge?.isReady?.() && bridge.readAcceptedRevision?.() !== prev && !inspect) {
      return { forceOnly: true, accepted: bridge.readAcceptedRevision?.() };
    }
    return { forceOnly: false };
  }, { deliveredAt: staleAt, prev: previousAccepted });
  if (premature?.forceOnly) {
    throw new Error(`force-mark без inspect-project: ${JSON.stringify(premature)}`);
  }
}

export async function waitFreshBridgeReady(page, previousAcceptedRevision, timeoutMs = FRESH_PUBLICATION_BUDGET_MS) {
  try {
    await page.waitForFunction((prev) => {
      const bridge = window.__analysisEditorBridge;
      const next = bridge?.readAcceptedRevision?.() ?? null;
      return bridge?.isReady?.() === true && next != null && next !== prev;
    }, previousAcceptedRevision, { timeout: timeoutMs });
    return { ready: true };
  } catch (error) {
    const probe = await collectReadinessFailureProbe(page);
    throw new Error(`${error.message} probe=${JSON.stringify(probe)}`);
  }
}

export async function waitFreshAcceptedPublication(page, {
  previousAccepted,
  timeoutMs = FRESH_PUBLICATION_BUDGET_MS,
} = {}) {
  try {
    await page.waitForFunction((prev) => {
      const bridge = window.__analysisEditorBridge;
      if (!bridge) return false;
      const accepted = bridge.readAcceptedRevision?.();
      return bridge.isReady?.() === true && accepted && accepted !== prev;
    }, previousAccepted, { timeout: timeoutMs });
    return { ready: true };
  } catch (error) {
    const probe = await collectReadinessFailureProbe(page);
    throw new Error(`${error.message} probe=${JSON.stringify(probe)}`);
  }
}

export { EDITOR_ENTRY_PATHS };