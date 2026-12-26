/** Пути для UH-08 на ui/tests/server.mjs. */

export const CATALOG_PREFIXES = ["/ui/", "/factorio-ide/ui/"];

export const SRC_UI_PREFIXES = ["/src/ui/", "/factorio-ide/src/ui/"];

export const FORBIDDEN_PROBE_PATHS = [
  "/src/engine/index.js",
  "/src/catalog/profile.js",
  "/test/unit/architecture.test.mjs",
  "/src/ui/../../test/unit/smoke.test.mjs",
];

/** Служебные исходники ui/tests не раздаются через маршруты каталога. */
export const FORBIDDEN_UI_TESTS_PATHS = [
  "/ui/tests/server.mjs",
  "/ui/tests/check.mjs",
  "/factorio-ide/ui/tests/server.mjs",
  "/factorio-ide/ui/tests/check.mjs",
];