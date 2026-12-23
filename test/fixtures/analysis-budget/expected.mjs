export const ANALYSIS_BUDGET_TEST_PATH = "test/performance/analysis-budget.test.mjs";
export const RUNNER_AREA = "network-panel";

export const CONFIGURE_PATH = "/factorio-ide/pages/configure/";
export const HEAVY_DEBOUNCE_MS = 1000;

/** Восемь счётчиков п. 2 контракта 0009. */
export const BUDGET_COUNTER_KEYS = Object.freeze([
  "configurationCheck",
  "sectionVisits",
  "fullTreeScans",
  "fullGraphKeys",
  "projectSerializations",
  "topologyBuilds",
  "contributionAggregations",
  "viewModelFullBuilds",
]);