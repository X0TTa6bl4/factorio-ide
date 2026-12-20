/**
 * Счётчики публикации Simulation (шаг 0004/0500).
 */

const METRICS = Symbol.for("f-logic.publicationMetrics");

export function createEmptyPublicationMetrics() {
  return {
    historyCaptures: 0,
    runtimeCapture: 0,
    publicationReads: 0,
    boundaryDiffPasses: 0,
    boundaryDiffScanned: 0,
    aggregationCalls: 0,
    networksProcessed: 0,
    fullPublications: 0,
    publicationPrepares: 0,
    dirtyKeys: [],
  };
}

function metricsOf(simulation) {
  if (!simulation) return createEmptyPublicationMetrics();
  if (!simulation[METRICS]) simulation[METRICS] = createEmptyPublicationMetrics();
  return simulation[METRICS];
}

/**
 * @param {object | null | undefined} simulation
 */
export function readPublicationMetrics(simulation) {
  const metrics = metricsOf(simulation);
  return {
    ...metrics,
    dirtyKeys: [...(metrics.dirtyKeys ?? [])],
  };
}

/**
 * @param {object | null | undefined} simulation
 */
export function resetPublicationMetrics(simulation) {
  if (!simulation) return createEmptyPublicationMetrics();
  simulation[METRICS] = createEmptyPublicationMetrics();
  return simulation[METRICS];
}

export function noteRuntimeCapture(simulation) {
  if (!simulation) return;
  metricsOf(simulation).runtimeCapture += 1;
}

export function noteHistoryCapture(simulation) {
  if (!simulation) return;
  metricsOf(simulation).historyCaptures += 1;
}

export function notePublicationRead(simulation) {
  if (!simulation) return;
  metricsOf(simulation).publicationReads += 1;
}

export function notePublicationPrepare(simulation) {
  if (!simulation) return;
  metricsOf(simulation).publicationPrepares += 1;
}

export function noteBoundaryDiffPass(simulation, scanned = 0) {
  if (!simulation) return;
  const metrics = metricsOf(simulation);
  metrics.boundaryDiffPasses += 1;
  if (scanned > 0) metrics.boundaryDiffScanned += scanned;
}

export function noteAggregationCalls(simulation, count = 1) {
  if (!simulation) return;
  metricsOf(simulation).aggregationCalls += count;
}

export function noteNetworkProcessed(simulation) {
  if (!simulation) return;
  metricsOf(simulation).networksProcessed += 1;
}

export function noteFullPublication(simulation) {
  if (!simulation) return;
  metricsOf(simulation).fullPublications += 1;
}

export function noteDirtyKey(simulation, networkKey) {
  if (!simulation || !networkKey) return;
  const metrics = metricsOf(simulation);
  if (!metrics.dirtyKeys.includes(networkKey)) metrics.dirtyKeys.push(networkKey);
}