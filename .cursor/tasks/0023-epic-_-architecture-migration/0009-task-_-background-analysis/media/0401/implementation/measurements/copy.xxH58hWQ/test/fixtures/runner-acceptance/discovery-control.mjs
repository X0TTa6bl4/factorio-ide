import {
  assignExecutablePasses,
  detectsDuplicateTitleGap,
  executablePassTitles,
  multisetAlignsForNonTemplates,
  registryCaseTitles,
  unexplainedExecutableGaps,
} from "../../../.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/discovery-alignment.mjs";
import { GOOD_DISCOVERY_INPUT } from "./discovery-input.mjs";

function listDuplicates(paths) {
  const seen = new Set();
  const duplicates = [];
  for (const path of paths) {
    if (seen.has(path)) duplicates.push(path);
    seen.add(path);
  }
  return duplicates;
}

export function evaluateDiscoveryFixture(input) {
  const { baselineRegistry, runnerLists, executable, newRunnerFiles, reportCopy, runtimeOnlyTitles } =
    input;
  const registryTitles = registryCaseTitles(baselineRegistry);
  const passRows = executable.testFull?.rows?.filter((row) => row.status === "pass") ?? [];
  const passTitles = executablePassTitles(executable);
  const assignment = assignExecutablePasses(baselineRegistry, passRows);
  const gaps = unexplainedExecutableGaps(passTitles, registryTitles, runtimeOnlyTitles ?? []);
  const multisetGaps = multisetAlignsForNonTemplates(baselineRegistry, assignment.assignments);

  const fastDupes = listDuplicates(runnerLists.fast ?? []);
  const fullDupes = listDuplicates(runnerLists.full ?? []);
  const targetedDupes = listDuplicates(runnerLists.targeted ?? []);

  const legacyFiles = (baselineRegistry.files ?? []).map((row) => row.file);
  const fullSet = new Set(runnerLists.full ?? []);
  const legacyOnceInFull =
    legacyFiles.every((file) => fullSet.has(file)) &&
    legacyFiles.length === new Set(legacyFiles).size &&
    legacyFiles.filter((file) => fullSet.has(file)).length === legacyFiles.length;

  const reportRows = reportCopy?.rows ?? [];
  const reportSkip = reportRows.some((row) => row.skipped === true);
  const reportTitleCounts = new Map();
  for (const row of reportRows) {
    const key = `${row.file}\0${row.title}`;
    reportTitleCounts.set(key, (reportTitleCounts.get(key) ?? 0) + 1);
  }
  const reportDuplicate = [...reportTitleCounts.values()].some((count) => count > 1);

  const newSection = reportCopy?.newRunnerSection ?? [];
  const newListedSeparately =
    newRunnerFiles.every((path) => newSection.some((row) => row.path === path)) &&
    newSection.every((row) => newRunnerFiles.includes(row.path));

  const profilesExplicit = reportRows.every(
    (row) => typeof row.executionProfile === "string" && row.executionProfile.length > 0,
  );

  const pass =
    gaps.length === 0 &&
    multisetGaps.length === 0 &&
    assignment.mismatch === null &&
    fastDupes.length === 0 &&
    fullDupes.length === 0 &&
    targetedDupes.length === 0 &&
    legacyOnceInFull &&
    !reportSkip &&
    !reportDuplicate &&
    newListedSeparately &&
    profilesExplicit;

  return {
    pass,
    alignmentGaps: gaps,
    multisetGaps,
    assignmentMismatch: assignment.mismatch,
    listDuplicates: { fast: fastDupes, full: fullDupes, targeted: targetedDupes },
    legacyFilesOnce: legacyOnceInFull,
    newRunnerFilesListedSeparately: newListedSeparately,
    reportCopy: { hasSkip: reportSkip, hasDuplicate: reportDuplicate },
    profilesExplicit,
    assignmentComplete: assignment.mismatch === null,
  };
}

export function detectsOmittedExecutableCase() {
  const tampered = structuredClone(GOOD_DISCOVERY_INPUT);
  tampered.executable.testFull.rows.pop();
  const baseline = evaluateDiscoveryFixture(GOOD_DISCOVERY_INPUT);
  const bad = evaluateDiscoveryFixture(tampered);
  return (
    baseline.pass &&
    !bad.pass &&
    (bad.multisetGaps.length > 0 || bad.assignmentMismatch !== null)
  );
}

export function detectsDuplicateRunnerList() {
  const tampered = structuredClone(GOOD_DISCOVERY_INPUT);
  tampered.runnerLists.full.push(tampered.runnerLists.full[0]);
  const good = evaluateDiscoveryFixture(GOOD_DISCOVERY_INPUT);
  const bad = evaluateDiscoveryFixture(tampered);
  return good.pass && !bad.pass && bad.listDuplicates.full.length > 0;
}

export function detectsSkipInReportCopy() {
  const tampered = structuredClone(GOOD_DISCOVERY_INPUT);
  tampered.reportCopy.rows[0].skipped = true;
  const good = evaluateDiscoveryFixture(GOOD_DISCOVERY_INPUT);
  const bad = evaluateDiscoveryFixture(tampered);
  return good.pass && !bad.pass && bad.reportCopy.hasSkip;
}

export function detectsDuplicateInReportCopy() {
  const tampered = structuredClone(GOOD_DISCOVERY_INPUT);
  tampered.reportCopy.rows.push({ ...tampered.reportCopy.rows[0] });
  const good = evaluateDiscoveryFixture(GOOD_DISCOVERY_INPUT);
  const bad = evaluateDiscoveryFixture(tampered);
  return good.pass && !bad.pass && bad.reportCopy.hasDuplicate;
}

export function detectsDuplicateTitleGapControl() {
  const input = structuredClone(GOOD_DISCOVERY_INPUT);
  input.baselineRegistry.files.push({
    file: "test/browser/legacy-gamma.test.mjs",
    cases: [
      { title: "shared title", line: 1 },
      { title: "shared title", line: 9 },
    ],
  });
  input.executable.testFull.rows.push(
    { status: "pass", title: "shared title", file: "test/browser/legacy-gamma.test.mjs" },
    { status: "pass", title: "shared title", file: "test/browser/legacy-gamma.test.mjs" },
  );
  const assignment = assignExecutablePasses(input.baselineRegistry, input.executable.testFull.rows);
  return detectsDuplicateTitleGap(assignment.assignments, "shared title");
}