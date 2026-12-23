/** Ожидание публикации топологии через мост / metrics (BG-READY I04), не через planner.current. */

import assert from "node:assert/strict";

/**
 * Снимок состояния idle (unit + page.evaluate). Не использует planner.pendingRevision.
 * @param {{ stepDisabled?: boolean | null, metricsPending?: boolean | null, bridgeReady?: boolean | null, graphSettled?: boolean | null, blocks?: number, bridgeInstalled?: boolean }} snap
 */
export function isTopologyIdleSnapshot(snap, { requireStep = true } = {}) {
  if (requireStep && snap.stepDisabled !== false) return false;
  const metricsPending = snap.metricsPending ?? true;
  if (metricsPending) return false;
  const blocks = snap.blocks ?? 0;
  if (!snap.bridgeInstalled) return false;
  return snap.bridgeReady === true && (blocks > 0 || snap.graphSettled === true);
}

/** BG waitTopologyIdle: только !pendingTopology и bridge.isReady. */
export function isBridgeTopologyIdle(snap) {
  if (snap.metricsPending !== false) return false;
  if (!snap.bridgeInstalled) return false;
  return snap.bridgeReady === true;
}

function topologyWaitBudgetMs(options = {}) {
  if (typeof options.timeoutMs === "number") return options.timeoutMs;
  if (options.requireNetworkBlocks === true) return 30_000;
  return 10_000;
}

/**
 * @param {import('playwright').Page} page
 * @param {number} [timeoutMs]
 * @param {{ requireNetworkBlocks?: boolean, timeoutMs?: number }} [options]
 */
export async function rejectWrongBrowserProfile(page) {
  const probe = await page.evaluate(() => ({
    url: location.href,
    noWorker: window.__configAnalysisNoWorker === true,
    bridgeInstalled: Boolean(window.__analysisEditorBridge),
    stepDisabled: document.querySelector("#step")?.disabled ?? null,
    pending: document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? null,
    bridgeReady: window.__analysisEditorBridge?.isReady?.() ?? null,
    blocks: document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length,
    documentState: document.querySelector("#document-state")?.textContent ?? null,
  }));
  if (probe.noWorker && !probe.bridgeInstalled) {
    throw new Error(`неверный браузерный профиль probe=${JSON.stringify(probe)}`);
  }
  if (
    probe.blocks > 0
    && probe.stepDisabled === false
    && !probe.bridgeInstalled
    && probe.pending === false
  ) {
    throw new Error(`старая панель без моста не считается готовностью probe=${JSON.stringify(probe)}`);
  }
  return probe;
}

export async function waitEditorTopologyPublished(page, timeoutMs, options = {}) {
  await rejectWrongBrowserProfile(page);
  const budget = timeoutMs ?? topologyWaitBudgetMs(options);
  const requireNetworkBlocks = options.requireNetworkBlocks === true;
  try {
    await page.waitForFunction((requireBlocks) => {
    const stepOk = document.querySelector("#step")?.disabled === false;
    if (!stepOk) return false;
    const pending = document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? true;
    if (pending) return false;
    const bridge = window.__analysisEditorBridge;
    if (bridge?.isReady?.() !== true) return false;
    if (requireBlocks) {
      const blockCount = document.querySelectorAll(
        "#live-signals [data-signal-body] .fl-network-block",
      ).length;
      return blockCount > 0;
    }
      return true;
    }, requireNetworkBlocks, { timeout: budget });
  } catch (error) {
    const probe = await page.evaluate(() => ({
      url: location.href,
      stepDisabled: document.querySelector("#step")?.disabled ?? null,
      noWorker: window.__configAnalysisNoWorker === true,
      pending: document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? null,
      bridgeInstalled: Boolean(window.__analysisEditorBridge),
      bridgeReady: window.__analysisEditorBridge?.isReady?.() ?? null,
      documentState: document.querySelector("#document-state")?.textContent ?? null,
      blocks: document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length,
    }));
    if (probe.noWorker && !probe.bridgeInstalled) {
      throw new Error(
        `неверный браузерный профиль: мост не создан при __configAnalysisNoWorker=true probe=${JSON.stringify(probe)}`,
      );
    }
    if (probe.bridgeInstalled === false && probe.stepDisabled === false && probe.pending === false) {
      throw new Error(
        `обязательный мост отсутствует после инициализации probe=${JSON.stringify(probe)}`,
      );
    }
    throw new Error(`${error.message} probe=${JSON.stringify(probe)}`);
  }
}

export async function waitTopologyMetricsIdle(page, deadlineMs = 12_000) {
  const ok = await page.waitForFunction(async (deadline) => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const end = performance.now() + deadline;
    while (performance.now() < end) {
      const metrics = document.__flProjectAnalysisMetrics;
      if (!metrics?.pendingTopology) return false;
      const pending = metrics.pendingTopology();
      if (pending) {
        await sleep(40);
        continue;
      }
      const bridge = window.__analysisEditorBridge;
      if (bridge?.isReady?.() === true) return true;
      await sleep(40);
    }
    return false;
  }, deadlineMs, { timeout: deadlineMs + 3000 });
  assert.equal(ok, true, `topology metrics idle timeout (${deadlineMs} ms)`);
}