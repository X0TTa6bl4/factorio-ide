/** Готовность редактора и отказ от legacy planner (BG-READY). */

import { draftStorageKey } from "../../../src/draft-store.js";
import { EDITOR_ENTRY_PATHS } from "./expected.mjs";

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
  return {
    format: "f-logic-draft",
    version: 1,
    active: "north",
    scheme,
    tree: [
      { id: "north", type: "section", name: "North", scheme, children: [] },
      { id: "south", type: "section", name: "South", scheme: constantSouth(), children: [] },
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

export async function openEditorEntry(context, port, pathname, options = {}) {
  const debounceMs = options.debounceMs ?? 1000;
  const page = await context.newPage();
  const configureKey = draftStorageKey("/factorio-ide/pages/configure/");
  await page.addInitScript(({ key, body, debounce }) => {
    window.__topologyDebounceMs = debounce;
    window.__configAnalysisNoWorker = false;
    if (body) localStorage.setItem(key, body);
  }, {
    key: configureKey,
    body: pathname === "/" || pathname.includes("configure") ? JSON.stringify(baseDraft()) : null,
    debounce: debounceMs,
  });
  const url = `http://127.0.0.1:${port}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
  await page.goto(url);
  await page.waitForFunction(() => document.querySelector("#document") && document.querySelector("#step"));
  await page.waitForFunction(() => Boolean(document.querySelector("#document"))
    && document.querySelector("#step")?.disabled === false
    && Boolean(document.__topologyPlanner?.current), { timeout: 90_000 });
  return page;
}

export async function readReadinessProbe(page) {
  return page.evaluate(() => {
    const bridge = window.__analysisEditorBridge;
    const planner = document.__topologyPlanner;
    return {
      bridgeInstalled: Boolean(bridge),
      ready: bridge?.isReady?.() ?? false,
      acceptedRevision: bridge?.readAcceptedRevision?.() ?? null,
      journal: bridge?.readJournal?.() ?? null,
      usesPlannerPending: typeof planner?.pendingRevision === "function"
        && Boolean(planner.pendingRevision()),
      plannerRecalc: planner?.recalcCount ?? null,
      networkCount: planner?.current?.networks?.length ?? 0,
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

export async function deliverStaleBridgeResponse(page, staleRevision) {
  return page.evaluate((revision) => {
    const bridge = window.__analysisEditorBridge;
    if (!bridge?.deliverStaleForTest) {
      return { delivered: false, reason: "no-bridge" };
    }
    return bridge.deliverStaleForTest(revision);
  }, staleRevision);
}

export async function waitBridgeReady(page, timeoutMs = 5_000) {
  try {
    await page.waitForFunction(() => window.__analysisEditorBridge?.isReady?.() === true, { timeout: timeoutMs });
    return { ready: true };
  } catch {
    return { ready: false };
  }
}

export async function filterLiveSignals(page) {
  await page.locator("#signal-filter").fill("green");
  await page.waitForFunction(() => (document.__topologyPlanner?.current?.networks?.length ?? 0) > 0, {
    timeout: 60_000,
  });
}

export { EDITOR_ENTRY_PATHS };