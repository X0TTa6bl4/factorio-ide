/**
 * Независимое планирование составов test / test:full (RUN-F4).
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FAST_LEVELS = new Set(["unit", "module", "viewmodel", "contract"]);
const PROFILE_BROWSER = "browser";
const PROFILE_SMOKE = "performance-smoke";
const PROFILE_ISOLATED = "isolated";

const FIXTURE_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(FIXTURE_DIR, "../../..");
const COMMANDS_MJS = path.join(REPO_ROOT, "dev/commands.mjs");

export const DISCOVERY_EXCLUDED_PREFIXES = ["test/fixtures/"];

const DISCOVERY_EXCLUDED_BASENAMES = new Set(["fail.test.mjs"]);

/** Отдельные измерительные серии вне детерминированного test:full (RUN-04 / editor-timing). */
export const EDITOR_TIMING_SERIES_GLOB = "test/browser/performance/editor-timing/";

export function isDiscoveryExcluded(relativePosix) {
  if (DISCOVERY_EXCLUDED_PREFIXES.some((prefix) => relativePosix.startsWith(prefix))) return true;
  const base = relativePosix.split("/").pop();
  if (DISCOVERY_EXCLUDED_BASENAMES.has(base)) return true;
  if (relativePosix.startsWith(EDITOR_TIMING_SERIES_GLOB)) {
    return true;
  }
  return false;
}

function walkDiscoveredTests(root, directory) {
  const found = [];
  const absolute = path.join(root, directory);
  if (!existsSync(absolute)) return found;
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const relative = path.join(directory, entry.name).split(path.sep).join("/");
    if (entry.isDirectory()) found.push(...walkDiscoveredTests(root, relative));
    else if (entry.name.endsWith(".test.mjs")) {
      if (!isDiscoveryExcluded(relative)) found.push(relative);
    }
  }
  return found;
}

export function independentDiscoveredPaths(root = REPO_ROOT) {
  return walkDiscoveredTests(root, "test").sort((a, b) => a.localeCompare(b, "en"));
}

export function isFastEntry(entry) {
  if (entry.executionProfile === PROFILE_BROWSER) return false;
  if (entry.executionProfile === PROFILE_SMOKE) return false;
  if (entry.executionProfile === PROFILE_ISOLATED) return false;
  return FAST_LEVELS.has(entry.level);
}

function isFullDeterministicEntry(entry) {
  return entry.executionProfile !== PROFILE_ISOLATED;
}

export function independentFastFromRegistry(entries) {
  return entries
    .filter(isFastEntry)
    .map((entry) => entry.path)
    .sort((a, b) => a.localeCompare(b, "en"));
}

export function independentFullFromRegistry(entries) {
  return entries
    .filter(isFullDeterministicEntry)
    .map((entry) => entry.path)
    .sort((a, b) => a.localeCompare(b, "en"));
}

function commandsTreeWalk(functionSource, treeRoot) {
  const pattern = new RegExp(
    `testFiles\\("${treeRoot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\)`,
    "g",
  );
  return pattern.test(functionSource);
}

export function extractTestCommandBlock(source) {
  return source.match(/command === "test"[\s\S]*?(?=\nif \(command ===|$)/)?.[0] ?? "";
}

function parseRunTestsDirectories(testBlock) {
  return [...testBlock.matchAll(/runTests\(\s*["']([^"']+)["']/g)].map((match) => match[1]);
}

function parseExplicitLevels(testBlock) {
  const match = testBlock.match(/levels:\s*\[([^\]]+)\]/);
  if (!match) return null;
  return [...match[1].matchAll(/["'](\w+)["']/g)].map((part) => part[1]);
}

function selectRunnerFastInvocation(testBlock) {
  return /selectRunnerTests\([^)]*suite:\s*["']fast["']/.test(testBlock);
}

function fastExecutedPathsFromTestBlock(testBlock, root, registryEntries, suiteEntries) {
  if (selectRunnerFastInvocation(testBlock)) {
    const paths = independentFastFromRegistry(registryEntries);
    return { beforeDedup: [...paths], paths };
  }

  const explicitLevels = parseExplicitLevels(testBlock);
  if (explicitLevels?.length) {
    const levelSet = new Set(explicitLevels);
    const paths = suiteEntries
      .filter((entry) => isFastEntry(entry) && levelSet.has(entry.level))
      .map((entry) => entry.path)
      .sort((a, b) => a.localeCompare(b, "en"));
    return { beforeDedup: [...paths], paths };
  }

  const directories = parseRunTestsDirectories(testBlock);
  const beforeDedup = [];
  for (const directory of directories) {
    beforeDedup.push(...walkDiscoveredTests(root, directory));
  }
  const paths = [...new Set(beforeDedup)].sort((a, b) => a.localeCompare(b, "en"));
  return { beforeDedup, paths };
}

function hasDuplicate(paths) {
  const seen = new Set();
  for (const filePath of paths) {
    if (seen.has(filePath)) return true;
    seen.add(filePath);
  }
  return false;
}

/** Фактическое планирование из текста commands.mjs (RUN-F4). */
export function readCommandsPlanningFromSource(source, root = REPO_ROOT, registryEntries = []) {
  const suiteEntries = registryEntriesForSuites(registryEntries);
  const registryFull = independentFullFromRegistry(suiteEntries);

  const testBlock = extractTestCommandBlock(source);
  const { beforeDedup: fastBeforeDedup, paths: commandsActualFast } = fastExecutedPathsFromTestBlock(
    testBlock,
    root,
    registryEntries,
    suiteEntries,
  );

  const fullBlock = source.match(/command === "test:full"[\s\S]*?process\.exit\(0\)/);
  const fullUsesUnit = fullBlock ? /takeLevel\("test\/unit"|testFiles\("test\/unit"\)/.test(fullBlock[0]) : false;
  const fullUsesBrowser = fullBlock ? /takeLevel\("test\/browser"|testFiles\("test\/browser"\)/.test(fullBlock[0]) : false;
  const fullUsesC8 = /c8/.test(fullBlock?.[0] ?? "");
  const fullUsesOtherLevels = fullBlock
    ? /takeLevel\("test\/module"|testFiles\("test\/module"\)/.test(fullBlock[0])
    : false;

  let commandsActualFull = [];
  if (fullUsesUnit) commandsActualFull.push(...walkDiscoveredTests(root, "test/unit"));
  if (fullUsesBrowser) commandsActualFull.push(...walkDiscoveredTests(root, "test/browser"));
  if (fullUsesOtherLevels) {
    for (const dir of [
      "test/module",
      "test/viewmodel",
      "test/contract",
      "test/ui-component",
      "test/integration",
      "test/e2e",
      "test/performance",
    ]) {
      commandsActualFull.push(...walkDiscoveredTests(root, dir));
    }
  }
  const fullPlannedBeforeDedup = [...commandsActualFull];
  commandsActualFull = [...new Set(commandsActualFull)].sort((a, b) => a.localeCompare(b, "en"));

  return {
    fastPlanned: [...commandsActualFast],
    fastPlannedBeforeDedup: fastBeforeDedup,
    commandsActualFast,
    fullPlanned: registryFull,
    commandsActualFull,
    fullPlannedBeforeDedup,
    fullUsesC8,
    structuralChecks: {
      coverage: existsSync(path.join(root, "dev/check-coverage.mjs")),
      ui: existsSync(path.join(root, "ui/tests/check.mjs")),
    },
  };
}

/** Фактическое и целевое планирование из dev/commands.mjs (RUN-F4). */
export function readCommandsMjsPlanning(root = REPO_ROOT, registryEntries = []) {
  const source = readFileSync(COMMANDS_MJS, "utf8");
  return readCommandsPlanningFromSource(source, root, registryEntries);
}

export function registryEntriesForSuites(entries) {
  return entries.filter((entry) => !isDiscoveryExcluded(entry.path));
}

export function fastPlanningMatchesIndependent({ commandsSource, registryEntries, root = REPO_ROOT }) {
  const suiteEntries = registryEntriesForSuites(registryEntries);
  const independentFast = independentFastFromRegistry(suiteEntries);
  const commands = readCommandsPlanningFromSource(commandsSource, root, registryEntries);
  return (
    !hasDuplicate(commands.fastPlannedBeforeDedup) &&
    commands.commandsActualFast.length === independentFast.length &&
    commands.commandsActualFast.every((filePath, index) => filePath === independentFast[index])
  );
}

export function compareSuitePlanning({
  registryEntries,
  root = REPO_ROOT,
  commandsSource = null,
}) {
  const suiteEntries = registryEntriesForSuites(registryEntries);
  const independentFast = independentFastFromRegistry(suiteEntries);
  const independentFull = independentFullFromRegistry(suiteEntries);
  const discovered = new Set(independentDiscoveredPaths(root));
  const registryPaths = new Set(suiteEntries.map((entry) => entry.path));

  const missingFromRegistry = [...discovered].filter((filePath) => !registryPaths.has(filePath));
  const extraInRegistry = [...registryPaths].filter((filePath) => !discovered.has(filePath));

  const commands = commandsSource
    ? readCommandsPlanningFromSource(commandsSource, root, registryEntries)
    : readCommandsMjsPlanning(root, registryEntries);
  const nonUnitBrowserCount = suiteEntries.filter((entry) => {
    const parts = entry.path.split("/");
    return parts[0] === "test" && parts[1] !== "unit" && parts[1] !== "browser";
  }).length;

  const fastDuplicate = hasDuplicate(commands.fastPlannedBeforeDedup);
  const fullDuplicateBeforeDedup = hasDuplicate(commands.fullPlannedBeforeDedup);

  const fastMatchesCommands =
    !fastDuplicate &&
    commands.commandsActualFast.length === independentFast.length &&
    commands.commandsActualFast.every((filePath, index) => filePath === independentFast[index]);

  const fullMatchesIndependent =
    !fullDuplicateBeforeDedup &&
    commands.commandsActualFull.length === independentFull.length &&
    commands.commandsActualFull.every((filePath, index) => filePath === independentFull[index]);

  return {
    pass:
      missingFromRegistry.length === 0 &&
      extraInRegistry.length === 0 &&
      fastMatchesCommands &&
      fullMatchesIndependent &&
      commands.fullUsesC8 &&
      commands.structuralChecks.coverage &&
      commands.structuralChecks.ui,
    independentFast,
    independentFull,
    commands,
    missingFromRegistry,
    extraInRegistry,
    nonUnitBrowserCount,
    fastMatchesCommands,
    fullMatchesIndependent,
    fastDuplicate,
    fullDuplicateBeforeDedup,
  };
}