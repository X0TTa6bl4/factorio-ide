/**
 * Карта --changed для pages/configure/page.js (RUN-F3).
 * Независимый эталон путей — отдельно от selectRunnerTests.
 */

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

export const CONFIGURE_PAGE_SRC = "pages/configure/page.js";
export const UNKNOWN_CONFIGURE_SRC = "pages/configure/absent-entry.js";

/** Прямой browser-потребитель рабочего входа configure. */
export const CONFIGURE_PAGE_PRODUCER = "test/browser/configure-page.test.mjs";

export const CONFIGURE_PAGE_CONTRACTS = [
  "test/contract/analysis-graph.test.mjs",
  "test/contract/publication-keys.test.mjs",
  "test/contract/projection-schema.test.mjs",
  "test/contract/projection-versions.test.mjs",
  "test/contract/navigation-targets.test.mjs",
];

/** Редактор, модули и интеграции сети/анализа; runner-cli намеренно исключён. */
export const CONFIGURE_PAGE_CONSUMERS = [
  "test/unit/architecture.test.mjs",
  "test/unit/editor/editor-entry.test.mjs",
  "test/unit/project/incremental-topology.test.mjs",
  "test/unit/analysis-worker-surfaces.test.mjs",
  "test/module/workspace.test.mjs",
  "test/module/analysis-controller.test.mjs",
  "test/module/publications.test.mjs",
  "test/module/navigation.test.mjs",
  "test/viewmodel/network-viewmodel.test.mjs",
  "test/integration/analysis-ready.test.mjs",
  "test/integration/analysis-worker.test.mjs",
  "test/integration/analysis-recovery.test.mjs",
  "test/integration/navigation-browser.test.mjs",
  "test/integration/network-catalog.test.mjs",
  "test/ui-component/network-widget.test.mjs",
  "test/performance/publication-budget.test.mjs",
  "test/performance/projection-budget.test.mjs",
];

export const EXCLUDED_FROM_CHANGED_IMPACT = new Set([
  "test/integration/runner-cli.test.mjs",
  "test/integration/runner-browser.test.mjs",
  "test/integration/runner-acceptance.test.mjs",
  "test/unit/runner-selection.test.mjs",
]);

/** Независимый эталон путей (не через projectConfigureDependencyMap). */
export const CONFIGURE_PAGE_INDEPENDENT_TEST_PATHS = sortedPosix([
  CONFIGURE_PAGE_PRODUCER,
  ...CONFIGURE_PAGE_CONTRACTS,
  ...CONFIGURE_PAGE_CONSUMERS,
]);

export function projectConfigureDependencyMap() {
  return {
    [CONFIGURE_PAGE_SRC]: {
      producer: CONFIGURE_PAGE_PRODUCER,
      contracts: [...CONFIGURE_PAGE_CONTRACTS],
      consumers: [...CONFIGURE_PAGE_CONSUMERS],
    },
  };
}

export function independentConfigureChangedPaths(registryByPath) {
  const registered = new Set(registryByPath.keys());
  return sortedPosix(
    CONFIGURE_PAGE_INDEPENDENT_TEST_PATHS.filter(
      (filePath) => registered.has(filePath) && !EXCLUDED_FROM_CHANGED_IMPACT.has(filePath),
    ),
  );
}

export function independentFullDeterministicPaths(entries) {
  const deterministic = entries.filter((entry) => entry.executionProfile !== "isolated");
  return sortedPosix(
    deterministic
      .map((entry) => entry.path)
      .filter((filePath) => !filePath.startsWith("test/fixtures/")),
  );
}

export function sortedPosix(paths) {
  return [...paths].sort((a, b) => a.localeCompare(b, "en"));
}

function walkTests(directory, root) {
  const found = [];
  const absolute = path.join(root, directory);
  if (!existsSync(absolute)) return found;
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const relative = path.join(directory, entry.name).split(path.sep).join("/");
    if (entry.isDirectory()) found.push(...walkTests(relative, root));
    else if (entry.name.endsWith(".test.mjs")) found.push(relative);
  }
  return found;
}

const NON_UNIT_BROWSER_DIRS = [
  "test/module",
  "test/viewmodel",
  "test/contract",
  "test/ui-component",
  "test/integration",
  "test/e2e",
  "test/performance",
];

/** Независимый обход: пути из каталогов вне unit/browser без служебных исключений discovery. */
export function independentNonUnitBrowserPaths(root) {
  const paths = [];
  for (const dir of NON_UNIT_BROWSER_DIRS) {
    for (const relative of walkTests(dir, root)) {
      const posix = relative.split(path.sep).join("/");
      if (posix.startsWith("test/fixtures/")) continue;
      if (posix.startsWith("test/browser/performance/editor-timing/")) continue;
      paths.push(posix);
    }
  }
  return sortedPosix(paths);
}

export function independentNonUnitBrowserTestCount(root) {
  return independentNonUnitBrowserPaths(root).length;
}