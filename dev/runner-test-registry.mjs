import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const DISCOVERY_EXCLUDED_PREFIXES = ["test/fixtures/"];
const DISCOVERY_EXCLUDED_BASENAMES = new Set(["fail.test.mjs"]);
const EDITOR_TIMING_SERIES_GLOB = "test/browser/performance/editor-timing/";

function isDiscoveryExcluded(relativePosix) {
  if (DISCOVERY_EXCLUDED_PREFIXES.some((prefix) => relativePosix.startsWith(prefix))) return true;
  const base = relativePosix.split("/").pop();
  if (DISCOVERY_EXCLUDED_BASENAMES.has(base)) return true;
  if (relativePosix.startsWith(EDITOR_TIMING_SERIES_GLOB)) return true;
  return false;
}

const LEVEL_BY_DIR = {
  unit: "unit",
  module: "module",
  viewmodel: "viewmodel",
  contract: "contract",
  "ui-component": "ui-component",
  integration: "integration",
  e2e: "e2e",
  performance: "performance",
  browser: "contract",
};

function walkTests(directory, root) {
  const found = [];
  const absolute = path.join(root, directory);
  if (!existsSync(absolute)) return found;
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...walkTests(relative, root));
    else if (entry.name.endsWith(".test.mjs")) {
      const posix = relative.split(path.sep).join("/");
      if (!isDiscoveryExcluded(posix)) found.push(relative);
    }
  }
  return found;
}

const BROWSER_PROFILE_TESTS = new Set([
  "test/integration/analysis-draft.test.mjs",
  "test/integration/analysis-ready.test.mjs",
  "test/integration/analysis-worker.test.mjs",
  "test/integration/navigation-browser.test.mjs",
  "test/integration/network-catalog.test.mjs",
  "test/ui-component/network-widget.test.mjs",
]);

function profileFor(relativePath) {
  const posix = relativePath.split(path.sep).join("/");
  if (relativePath.startsWith("test/browser/")) return "browser";
  if (BROWSER_PROFILE_TESTS.has(posix)) return "browser";
  if (relativePath.startsWith("test/performance/")) return "performance-smoke";
  return "default";
}

function levelFor(relativePath) {
  const parts = relativePath.split(path.sep);
  if (parts[0] !== "test" || parts.length < 3) return "integration";
  return LEVEL_BY_DIR[parts[1]] ?? "integration";
}

const NETWORK_PANEL_TESTS = new Set([
  "test/unit/architecture.test.mjs",
  "test/unit/editor/editor-entry.test.mjs",
  "test/module/workspace.test.mjs",
  "test/module/analysis-controller.test.mjs",
  "test/integration/analysis-recovery.test.mjs",
  "test/integration/analysis-ready.test.mjs",
  "test/integration/analysis-worker.test.mjs",
  "test/contract/analysis-graph.test.mjs",
  "test/contract/publication-keys.test.mjs",
  "test/module/publications.test.mjs",
  "test/module/navigation.test.mjs",
  "test/contract/navigation-targets.test.mjs",
  "test/integration/navigation-browser.test.mjs",
  "test/performance/publication-budget.test.mjs",
  "test/performance/projection-budget.test.mjs",
  "test/unit/project/incremental-topology.test.mjs",
  "test/viewmodel/network-viewmodel.test.mjs",
  "test/contract/projection-schema.test.mjs",
  "test/contract/projection-versions.test.mjs",
  "test/ui-component/network-widget.test.mjs",
  "test/integration/network-catalog.test.mjs",
  "test/integration/analysis-draft.test.mjs",
  "test/performance/analysis-budget.test.mjs",
]);

function areasFor(relativePosix) {
  return NETWORK_PANEL_TESTS.has(relativePosix) ? ["network-panel"] : [];
}

const CONFIGURE_PAGE_SRC = "pages/configure/page.js";

const CONFIGURE_PAGE_PRODUCER = "test/browser/configure-page.test.mjs";

const CONFIGURE_PAGE_CONTRACTS = [
  "test/contract/analysis-graph.test.mjs",
  "test/contract/publication-keys.test.mjs",
  "test/contract/projection-schema.test.mjs",
  "test/contract/projection-versions.test.mjs",
  "test/contract/navigation-targets.test.mjs",
];

const CONFIGURE_PAGE_CONSUMERS = [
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

export function projectConfigureDependencyMap() {
  return {
    [CONFIGURE_PAGE_SRC]: {
      producer: CONFIGURE_PAGE_PRODUCER,
      contracts: [...CONFIGURE_PAGE_CONTRACTS],
      consumers: [...CONFIGURE_PAGE_CONSUMERS],
    },
  };
}

/**
 * @param {string} [root=process.cwd()]
 */
export function loadProjectTestRegistry(root = process.cwd()) {
  const entries = [];
  for (const relative of walkTests("test", root)) {
    const posix = relative.split(path.sep).join("/");
    entries.push({
      path: posix,
      level: levelFor(relative),
      areas: areasFor(posix),
      executionProfile: profileFor(relative),
    });
  }
  entries.sort((a, b) => a.path.localeCompare(b.path, "en"));
  return { entries, dependencyMap: projectConfigureDependencyMap() };
}