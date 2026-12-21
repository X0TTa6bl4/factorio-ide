/** Готовность редактора и отказ от legacy planner (BG-READY). */

import { draftStorageKey } from "../../../src/draft-store.js";
import { EDITOR_ENTRY_PATHS } from "./expected.mjs";

const ROOT_SCHEME_MARK = "Signal.Signals.signal_A";

function scenario() {
  return { source: "", everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
}

function baseDraft() {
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
    active: "north",
    scheme,
    scenario: scen,
    tree: [
      { id: "north", type: "section", name: "North", scheme, scenario: scen, children: [] },
      { id: "south", type: "section", name: "South", scheme: constantSouth(), scenario: scen, children: [] },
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

export async function waitEditorTopologyPublished(page, timeoutMs = 120_000) {
  await page.waitForFunction(() => {
    const stepOk = document.querySelector("#step")?.disabled === false;
    if (!stepOk) return false;
    const pending = document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? true;
    if (pending) return false;
    const bridge = window.__analysisEditorBridge;
    if (bridge?.isReady?.() !== true) return false;
    return true;
  }, { timeout: timeoutMs });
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
  await waitEditorTopologyPublished(page, options.readyTimeoutMs ?? 90_000);
  await page.waitForFunction(
    () => document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length > 0,
    { timeout: options.readyTimeoutMs ?? 90_000 },
  );
  return page;
}

/** Контроль I06: черновик под неверным ключом не подхватывается на `/`. */
export async function openEditorEntryWrongDraftKey(context, port, pathname = "/") {
  const page = await context.newPage();
  const wrongKey = draftStorageKey("/__analysis-ready-wrong-draft-key__");
  const rightKey = draftStorageKey(pathname);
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
  return page;
}

export async function readReadinessProbe(page) {
  return page.evaluate(() => {
    const bridge = window.__analysisEditorBridge;
    const planner = document.__topologyPlanner;
    const plannerPending = Boolean(planner?.pendingRevision?.());
    const metricsPending = Boolean(document.__flProjectAnalysisMetrics?.pendingTopology?.());
    return {
      bridgeInstalled: Boolean(bridge),
      ready: bridge?.isReady?.() ?? false,
      acceptedRevision: bridge?.readAcceptedRevision?.() ?? null,
      journal: bridge?.readJournal?.() ?? null,
      usesPlannerPending: metricsPending,
      legacyPlannerPendingOnly: plannerPending && !metricsPending,
      plannerRecalc: planner?.recalcCount ?? null,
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

export async function deliverStaleBridgeResponse(page, staleRevision) {
  return page.evaluate((revision) => {
    const bridge = window.__analysisEditorBridge;
    if (!bridge?.deliverStaleForTest) {
      return { delivered: false, reason: "no-bridge" };
    }
    return bridge.deliverStaleForTest(revision);
  }, staleRevision);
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

export async function waitFreshBridgeReady(page, previousAcceptedRevision, timeoutMs = 60_000) {
  await page.waitForFunction((prev) => {
    const bridge = window.__analysisEditorBridge;
    const next = bridge?.readAcceptedRevision?.() ?? null;
    return bridge?.isReady?.() === true && next != null && next !== prev;
  }, previousAcceptedRevision, { timeout: timeoutMs });
  return { ready: true };
}

export async function waitFreshAcceptedPublication(page, {
  previousAccepted,
  sinceMs,
  journalLengthBefore,
  requireWorkerInspect = false,
  timeoutMs = 120_000,
}) {
  await page.waitForFunction((args) => {
    const bridge = window.__analysisEditorBridge;
    const probe = globalThis.__flWorkerMessageProbe;
    if (!bridge) return false;
    const accepted = bridge.readAcceptedRevision?.();
    const journal = bridge.readJournal?.();
    const requests = journal?.requests ?? [];
    const journalGrew = requests.length > args.journalBefore;
    const freshRequest = requests.find(
      (row) => (row.acceptedAt ?? 0) >= args.since && String(row.graphKey ?? "") !== "stale-graph",
    );
    const freshAccepted = Boolean(accepted && accepted !== args.prev);
    if (!freshAccepted || bridge.isReady?.() !== true) return false;
    if (!journalGrew && !freshRequest) return false;
    if (!args.requireInspect) return true;
    if (!probe) return false;
    const inspectOut = probe.outbound.some(
      (row) => row.kind === "inspect-project" && row.at >= args.since,
    );
    const inspectIn = probe.inbound.some(
      (row) => row.kind === "result" && row.at >= args.since,
    );
    return inspectOut && inspectIn;
  }, {
    prev: previousAccepted,
    since: sinceMs,
    journalBefore: journalLengthBefore,
    requireInspect: requireWorkerInspect,
  }, { timeout: timeoutMs });
  return { ready: true };
}

export { EDITOR_ENTRY_PATHS };