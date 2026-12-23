export const NETWORK_CATALOG_TEST_PATH = "test/integration/network-catalog.test.mjs";
export const RUNNER_AREA = "network-panel";
export const CATALOG_PREVIEW_HASH = "#network-connections-preview";
export const CATALOG_PAGE_PATH = `/ui/index.html${CATALOG_PREVIEW_HASH}`;
export const CATALOG_PREVIEW_ID = "network-connections-preview";
export const CATALOG_SIBLING_PREVIEW_ID = "live-signals-preview";
export const NETWORK_PANEL_MODULE_URL = "/ui/widgets/network-panel/index.mjs";

export const CAT_02_VIEWPORTS = Object.freeze([
  { label: "390", width: 390, height: 800 },
  { label: "1440", width: 1440, height: 900 },
]);

export const CAT_01_FIXTURE_SEQUENCE = Object.freeze([
  "overview",
  "empty",
  "no-signals",
  "zero-total",
  "ten-by-ten",
  "long-labels",
  "overview",
]);