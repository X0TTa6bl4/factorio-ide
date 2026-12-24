/**
 * Карта --changed для сохраняемого каталога UI.
 * Независимый эталон путей — отдельно от selectRunnerTests.
 */

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

export const CATALOG_SRC = "ui/scripts/catalog.js";
export const UNKNOWN_CHANGED_SRC = "ui/scripts/absent-entry.js";

export const CATALOG_PRODUCER = "test/browser/smoke.test.mjs";
export const CATALOG_CONTRACTS = [];
export const CATALOG_CONSUMERS = ["test/unit/smoke.test.mjs"];

export const EXCLUDED_FROM_CHANGED_IMPACT = new Set([
  "test/integration/runner-cli.test.mjs",
  "test/integration/runner-browser.test.mjs",
  "test/integration/runner-acceptance.test.mjs",
  "test/unit/runner-selection.test.mjs",
]);

export const CATALOG_INDEPENDENT_TEST_PATHS = sortedPosix([
  CATALOG_PRODUCER,
  ...CATALOG_CONTRACTS,
  ...CATALOG_CONSUMERS,
]);

export function projectCatalogDependencyMap() {
  return {
    [CATALOG_SRC]: {
      producer: CATALOG_PRODUCER,
      contracts: [...CATALOG_CONTRACTS],
      consumers: [...CATALOG_CONSUMERS],
    },
  };
}

export function independentCatalogChangedPaths(registryByPath) {
  const registered = new Set(registryByPath.keys());
  return sortedPosix(
    CATALOG_INDEPENDENT_TEST_PATHS.filter(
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
