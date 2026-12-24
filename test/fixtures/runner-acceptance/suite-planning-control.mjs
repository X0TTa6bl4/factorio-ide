import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  compareSuitePlanning,
  independentFastFromRegistry,
  registryEntriesForSuites,
} from "./suite-planning.mjs";
import {
  INJECTED_FAST_FIXTURE_ENTRY,
  SNIPPET_FAST_ALL_NODE_ROOTS,
  SNIPPET_FAST_DUPLICATE_UNIT_ROOT,
  SNIPPET_SELECT_RUNNER_FAST,
} from "./suite-planning-plan-fixtures.mjs";

const FIXTURE_DIR = path.dirname(fileURLToPath(import.meta.url));
export const PLANNING_TREE_ROOT = path.join(FIXTURE_DIR, "planning-tree");

export const PLANNING_TREE_ENTRIES = [
  { path: "test/unit/planning-unit.test.mjs", level: "unit", executionProfile: "default", areas: [] },
  { path: "test/module/planning-module.test.mjs", level: "module", executionProfile: "default", areas: [] },
  { path: "test/viewmodel/planning-viewmodel.test.mjs", level: "viewmodel", executionProfile: "default", areas: [] },
  { path: "test/contract/planning-contract.test.mjs", level: "contract", executionProfile: "default", areas: [] },
];

function cloneEntry(entry) {
  return { ...entry, areas: [...entry.areas] };
}

export function isolatedPlanningEntries() {
  return PLANNING_TREE_ENTRIES.map(cloneEntry);
}

export function breaksSuiteOnTamperedPlanning(cloneEntries, root, tamper, options = {}) {
  const entries = cloneEntries().map(cloneEntry);
  const baseline = compareSuitePlanning({
    registryEntries: entries,
    root,
    commandsSource: options.commandsSource ?? null,
  });
  const tampered = tamper(entries.map(cloneEntry)).map(cloneEntry);
  const bad = compareSuitePlanning({
    registryEntries: tampered,
    root,
    commandsSource: options.tamperedCommandsSource ?? options.commandsSource ?? null,
  });
  return baseline.fastMatchesCommands && !bad.fastMatchesCommands;
}

export function detectsOmittedFastLevel(cloneEntries = isolatedPlanningEntries, root = PLANNING_TREE_ROOT) {
  return breaksSuiteOnTamperedPlanning(
    cloneEntries,
    root,
    (entries) => entries.filter((entry) => entry.level !== "module"),
    { commandsSource: SNIPPET_FAST_ALL_NODE_ROOTS },
  );
}

export function detectsWrongProfileInFast(cloneEntries = isolatedPlanningEntries, root = PLANNING_TREE_ROOT) {
  return breaksSuiteOnTamperedPlanning(
    cloneEntries,
    root,
    (entries) =>
      entries.map((entry) =>
        entry.path === "test/module/planning-module.test.mjs"
          ? { ...entry, executionProfile: "browser" }
          : entry,
      ),
    { commandsSource: SNIPPET_FAST_ALL_NODE_ROOTS },
  );
}

export function detectsFixtureInFastSuite(cloneEntries = isolatedPlanningEntries, root = PLANNING_TREE_ROOT) {
  return breaksSuiteOnTamperedPlanning(
    cloneEntries,
    root,
    (entries) => [...entries, cloneEntry(INJECTED_FAST_FIXTURE_ENTRY)],
    { commandsSource: SNIPPET_SELECT_RUNNER_FAST },
  );
}

export function detectsDuplicateInFastPlanning(cloneEntries = isolatedPlanningEntries, root = PLANNING_TREE_ROOT) {
  return breaksSuiteOnTamperedPlanning(cloneEntries, root, (entries) => entries, {
    commandsSource: SNIPPET_FAST_ALL_NODE_ROOTS,
    tamperedCommandsSource: SNIPPET_FAST_DUPLICATE_UNIT_ROOT,
  });
}

export function fastSuiteRejectsFixturePath(fastPaths) {
  return !fastPaths.some((filePath) => filePath.startsWith("test/fixtures/"));
}

export function detectsMissingFromDiscovery(cloneEntries = isolatedPlanningEntries, root = PLANNING_TREE_ROOT) {
  const entries = cloneEntries();
  const baseline = compareSuitePlanning({ registryEntries: entries, root, commandsSource: SNIPPET_FAST_ALL_NODE_ROOTS });
  const omitted = entries.slice(0, -1);
  const bad = compareSuitePlanning({
    registryEntries: omitted,
    root,
    commandsSource: SNIPPET_FAST_ALL_NODE_ROOTS,
  });
  return (
    baseline.missingFromRegistry.length === 0 &&
    bad.missingFromRegistry.length > 0 &&
    !bad.pass
  );
}

export function detectsDuplicateInPlannedList(planned) {
  const seen = new Set();
  for (const filePath of planned) {
    if (seen.has(filePath)) return true;
    seen.add(filePath);
  }
  return false;
}

export function rejectsFixturePathInFast(entries) {
  const fastPaths = independentFastFromRegistry(registryEntriesForSuites(entries));
  return !fastPaths.some((filePath) => filePath.startsWith("test/fixtures/"));
}

export function fastRegistryIncludesCoreLevels(independentFast) {
  return (
    independentFast.some((filePath) => filePath.startsWith("test/module/")) &&
    independentFast.some((filePath) => filePath.startsWith("test/viewmodel/")) &&
    independentFast.some((filePath) => filePath.startsWith("test/contract/"))
  );
}

export function fastRegistryIncludesUnit(independentFast) {
  return independentFast.some((filePath) => filePath.startsWith("test/unit/"));
}

export function fullRegistryAlignsWithWalk(independentFull, walkedPaths) {
  const walked = new Set(walkedPaths);
  return (
    independentFull.length === walkedPaths.length &&
    independentFull.every((filePath) => walked.has(filePath))
  );
}
