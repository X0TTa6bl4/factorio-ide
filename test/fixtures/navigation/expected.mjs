export const RUNNER_AREA = "network-panel";
export const NAVIGATION_TEST_PATH = "test/module/navigation.test.mjs";
export const NAVIGATION_TARGETS_TEST_PATH = "test/contract/navigation-targets.test.mjs";

/** Сообщение заглушки до IMPLEMENTATION 0005/0100 (сверять в RED-логах). */
export const NAVIGATION_STUB_MARKER =
  "navigation resolve-target не реализован (этап IMPLEMENTATION 0005/0100)";

/** Сообщение заглушки до IMPLEMENTATION 0005/0200 (сверять в RED-логах). */
export const NAVIGATION_TARGETS_STUB_MARKER =
  "navigation event-targets не реализован (этап IMPLEMENTATION 0005/0200)";

/** Сообщение заглушки до IMPLEMENTATION 0005/0300 (сверять в RED-логах при marker-RED). */
export const NAVIGATION_BROWSER_STUB_MARKER =
  "navigation browser-open-port не реализован (этап IMPLEMENTATION 0005/0300)";

export const NAV_SESSION = "nav-session-0100";
export const NAVIGATION_BROWSER_TEST_PATH = "test/integration/navigation-browser.test.mjs";