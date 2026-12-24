import { existsSync, readdirSync } from "node:fs";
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
  browser: "browser",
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

function profileFor(relativePath) {
  if (relativePath.startsWith("test/browser/")) return "browser";
  if (relativePath.startsWith("test/performance/")) return "performance-smoke";
  return "default";
}

function levelFor(relativePath) {
  const parts = relativePath.split(path.sep);
  if (parts[0] !== "test" || parts.length < 3) return "integration";
  return LEVEL_BY_DIR[parts[1]] ?? "integration";
}

function areasFor() {
  return [];
}

export function projectConfigureDependencyMap() {
  return {
    "ui/scripts/catalog.js": {
      producer: "test/browser/smoke.test.mjs",
      contracts: [],
      consumers: ["test/unit/smoke.test.mjs"],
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
