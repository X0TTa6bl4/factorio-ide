/** Счётчики main при применении графа (контракт CUT-06 / BG-GRAPH). */

export function createGraphApplyMetrics() {
  return {
    fullGraphKeys: 0,
    probeSectionBundles: 0,
    inspectSectionsOnMain: 0,
    acceptedRequestIds: [],
  };
}

export function readGraphApplyMetrics(metrics) {
  return {
    fullGraphKeys: metrics.fullGraphKeys,
    probeSectionBundles: metrics.probeSectionBundles,
    inspectSectionsOnMain: metrics.inspectSectionsOnMain,
    acceptedRequestIds: [...metrics.acceptedRequestIds],
  };
}