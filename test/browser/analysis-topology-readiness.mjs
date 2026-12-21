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

export async function waitEditorTopologyPublished(page, timeoutMs = 120_000, options = {}) {
  const requireNetworkBlocks = options.requireNetworkBlocks === true;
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
  }, requireNetworkBlocks, { timeout: timeoutMs });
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