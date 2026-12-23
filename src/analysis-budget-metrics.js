/** Счётчики стоимости анализа на main (CUT-06 / BG-DRAFT). */

function bag() {
  if (typeof globalThis === "undefined") return null;
  const pageBag = globalThis.__flAnalysisBudgetMetrics;
  if (pageBag && typeof pageBag === "object") return pageBag;
  return null;
}

export function createAnalysisBudgetMetrics() {
  return {
    sectionVisits: 0,
    fullTreeScans: 0,
    fullGraphKeys: 0,
    projectSerializations: 0,
    topologyBuilds: 0,
    contributionAggregations: 0,
    viewModelFullBuilds: 0,
  };
}

export function noteMainBudgetMetric(key, delta = 1) {
  const metrics = bag();
  if (!metrics || !(key in metrics)) return;
  if (metrics[key] == null) metrics[key] = 0;
  metrics[key] += delta;
}

export function noteWorkerBudgetMetrics(workerMetrics) {
  if (!workerMetrics || typeof workerMetrics !== "object") return;
  if (typeof globalThis === "undefined") return;
  const prev = globalThis.__flAnalysisBudgetWorkerMetrics ?? createAnalysisBudgetMetrics();
  const next = { ...prev };
  for (const [key, value] of Object.entries(workerMetrics)) {
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    next[key] = (next[key] ?? 0) + value;
  }
  globalThis.__flAnalysisBudgetWorkerMetrics = next;
}

export function resetWorkerBudgetMetrics() {
  if (typeof globalThis !== "undefined") {
    globalThis.__flAnalysisBudgetWorkerMetrics = createAnalysisBudgetMetrics();
  }
}