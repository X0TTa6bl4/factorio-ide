export const RUN_R = "run-R";
export const RUN_R_NEXT = "run-R-next";

export const ANALYSIS_GRAPH_KEY = "graph-main";
export const ANALYSIS_SCOPE = "section-main";

export const NETWORK_V10 = 10;
export const NETWORK_V11 = 11;
export const NETWORK_V12 = 12;
export const NETWORK_B_START = 1;

export function analysisBaseline(overrides = {}) {
  return {
    textRevision: "text-1",
    scope: ANALYSIS_SCOPE,
    requestId: "req-1",
    generation: 1,
    treeRevision: 10,
    dependencyRevision: 20,
    sourceRevision: 30,
    expectedGraphKey: ANALYSIS_GRAPH_KEY,
    deltaBase: 0,
    graphKey: ANALYSIS_GRAPH_KEY,
    index: [{ from: 1, to: 5 }],
    ...overrides,
  };
}