import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { auditRunnerDiscovery, auditRunnerGuards } from "../../dev/runner-acceptance.mjs";
import {
  BASELINE_EXECUTABLE,
  BASELINE_REGISTRY_SNAPSHOT,
  CHECK_COVERAGE_SCRIPT,
  NEW_RUNNER_TEST_FILES,
  TARGETED_ACCEPTANCE_FILES,
  UI_CHECK_SCRIPT,
} from "../fixtures/runner-acceptance/constants.mjs";
import {
  detectsDuplicateInReportCopy,
  detectsDuplicateRunnerList,
  detectsDuplicateTitleGapControl,
  detectsOmittedExecutableCase,
  detectsSkipInReportCopy,
  evaluateDiscoveryFixture,
} from "../fixtures/runner-acceptance/discovery-control.mjs";
import { GOOD_DISCOVERY_INPUT } from "../fixtures/runner-acceptance/discovery-input.mjs";
import {
  detectsHostMediaTamper,
  evaluateGuardFixture,
  rejectsNestedFullSuite,
} from "../fixtures/runner-acceptance/guard-control.mjs";
import { GOOD_GUARD_INPUT } from "../fixtures/runner-acceptance/guard-input.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import { independentNonUnitBrowserTestCount } from "../fixtures/runner-selection/project-dependency-fixtures.mjs";
import {
  compareSuitePlanning,
  fastPlanningMatchesIndependent,
  independentDiscoveredPaths,
} from "../fixtures/runner-acceptance/suite-planning.mjs";
import {
  SNIPPET_FAST_ALL_NODE_ROOTS,
  SNIPPET_FAST_TOKEN_COMMENT_UNIT_ONLY,
  SNIPPET_FAST_UNIT_ONLY,
} from "../fixtures/runner-acceptance/suite-planning-plan-fixtures.mjs";
import {
  detectsDuplicateInFastPlanning,
  detectsDuplicateInPlannedList,
  detectsFixtureInFastSuite,
  detectsMissingFromDiscovery,
  detectsOmittedFastLevel,
  detectsWrongProfileInFast,
  fastRegistryIncludesCoreLevels,
  fastRegistryIncludesUnit,
  isolatedPlanningEntries,
  rejectsFixturePathInFast,
} from "../fixtures/runner-acceptance/suite-planning-control.mjs";
import { EXPECTED_CLEANED_SUITE } from "../fixtures/runner-acceptance/expected-cleaned-suite.mjs";
import {
  assessTinySuiteExecution,
  declaredTestNames,
  formatTinySuiteJournal,
} from "../fixtures/runner-acceptance/tiny-suite-journal.mjs";
import {
  RUN_F7_ANCHOR_U,
  RUN_F7_CONTROL_NAME,
  RUN_F8_ANCHOR_E,
  RUN_F8_E2E_FAIL_NAME,
  RUN_F8_E2E_NAME,
  RUN_F8_E2E_PATH,
  RUN_F8_FAIL_MARKER,
  RUN_F8_NESTED_E2E_PATH,
  RUN_F8_SERVICE_NAME,
  RUN_F8_SERVICE_PATH,
  assertExecutedSet,
  childJournal,
  createIsolatedFullSuiteTree,
  expectedAnchorSet,
  extractEnoentE2eEvidence,
  formatExecutedJournal,
  missingAnchorsAgainstSaved,
  enrichEventsWithTree,
  parseChildExecutionEvents,
  removeE2eCaseFromTree,
  spawnCommandsTestFull,
  spawnCommandsTestFullCollectError,
  writeFailingE2eCase,
} from "../fixtures/runner-acceptance/e2e-discovery.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TINY_SUITE_FILES = ["test/unit/smoke.test.mjs", "test/unit/architecture.test.mjs"];

function tinySuiteFiles() {
  return TINY_SUITE_FILES.map((filePath) => ({
    path: filePath,
    names: declaredTestNames(readFileSync(path.join(repoRoot, filePath), "utf8")),
  }));
}

function runTinySuiteCli() {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(
    process.execPath,
    [
      path.join(repoRoot, "dev/commands.mjs"),
      "test:select",
      ...TINY_SUITE_FILES.flatMap((filePath) => ["--file", filePath]),
    ],
    {
      cwd: repoRoot,
      env,
      encoding: "utf8",
      timeout: 120_000,
    },
  );
}

test("RUN-05.01 — сверить реестр 0001 с --list и журналами наборов", async () => {
  assert.ok(existsSync(BASELINE_REGISTRY_SNAPSHOT), "снимок discovery 0001 на месте");
  assert.ok(existsSync(BASELINE_EXECUTABLE), "executable 0001 на месте");

  const fixtureBaseline = evaluateDiscoveryFixture(GOOD_DISCOVERY_INPUT);
  assert.equal(fixtureBaseline.pass, true, "эталон фикстуры согласован");

  assert.equal(detectsOmittedExecutableCase(), true, "отрицательный контроль: пропуск кейса");
  assert.equal(detectsDuplicateRunnerList(), true, "отрицательный контроль: дубль в --list");
  assert.equal(detectsSkipInReportCopy(), true, "отрицательный контроль: skip в копии отчёта");
  assert.equal(detectsDuplicateInReportCopy(), true, "отрицательный контроль: дубль в копии отчёта");
  assert.equal(detectsDuplicateTitleGapControl(), true, "отрицательный контроль: дубль заголовка");

  const report = await auditRunnerDiscovery({
    baselineRegistryPath: BASELINE_REGISTRY_SNAPSHOT,
    baselineRegistry: GOOD_DISCOVERY_INPUT.baselineRegistry,
    runnerLists: GOOD_DISCOVERY_INPUT.runnerLists,
    fileProfiles: GOOD_DISCOVERY_INPUT.fileProfiles,
    executable: GOOD_DISCOVERY_INPUT.executable,
    newRunnerFiles: NEW_RUNNER_TEST_FILES,
    reportCopy: GOOD_DISCOVERY_INPUT.reportCopy,
    runtimeOnlyTitles: GOOD_DISCOVERY_INPUT.runtimeOnlyTitles,
    targetedFiles: TARGETED_ACCEPTANCE_FILES,
  });

  assert.equal(report.pass, true);
  assert.equal(report.legacyFilesOnce, true);
  assert.deepEqual(report.listDuplicates.fast, []);
  assert.deepEqual(report.listDuplicates.full, []);
  assert.deepEqual(report.listDuplicates.targeted, []);
  assert.equal(report.newRunnerFilesListedSeparately, true);
  assert.equal(report.profilesExplicit, true);
  assert.equal(report.reportCopy.hasSkip, false);
  assert.equal(report.reportCopy.hasDuplicate, false);
  assert.equal(report.alignmentGaps.length, 0);
  assert.equal(report.assignmentComplete, true);

  for (const path of NEW_RUNNER_TEST_FILES) {
    assert.ok(
      report.newRunnerFiles.some((row) => row.path === path && row.executionProfile),
      `новый файл ${path} с профилем`,
    );
  }
});

test("RUN-05.02 — c8, структура UI и снимок media без вложенного test:full", async () => {
  assert.ok(existsSync(CHECK_COVERAGE_SCRIPT));
  assert.ok(existsSync(UI_CHECK_SCRIPT));

  const fixtureBaseline = evaluateGuardFixture(GOOD_GUARD_INPUT);
  assert.equal(fixtureBaseline.pass, true);
  assert.equal(detectsHostMediaTamper(), true);
  assert.equal(rejectsNestedFullSuite(), true);

  const report = await auditRunnerGuards({
    coverageArtifact: GOOD_GUARD_INPUT.coverageArtifact,
    uiStructureCheck: GOOD_GUARD_INPUT.uiStructureCheck,
    writePathSnapshot: GOOD_GUARD_INPUT.writePathSnapshot,
    checkScripts: GOOD_GUARD_INPUT.checkScripts,
    nestedFullSuiteInvoked: false,
  });

  assert.equal(report.pass, true);
  assert.equal(report.coverageGuardPass, true);
  assert.equal(report.uiStructurePass, true);
  assert.equal(report.hostHistoricalMediaUntouched, true);
  assert.equal(report.nestedFullSuiteInvoked, false);
});

test("RUN-F4 — полный набор без фикстур", async () => {
  const { entries } = loadProjectTestRegistry(repoRoot);
  const cloneEntries = () => entries.map((entry) => ({ ...entry, areas: [...entry.areas] }));

  const walkedNonUnitBrowser = independentNonUnitBrowserTestCount(repoRoot);
  assert.ok(walkedNonUnitBrowser >= 1, "обход вне unit/browser не пуст");

  const discovered = independentDiscoveredPaths(repoRoot);
  assert.ok(!discovered.some((filePath) => filePath.startsWith("test/fixtures/")));
  assert.ok(
    !discovered.some(
      (filePath) =>
        filePath.startsWith("test/browser/performance/editor-timing/") && filePath.endsWith(".test.mjs"),
    ),
  );
  assert.equal(detectsDuplicateInPlannedList(discovered), false);
  assert.equal(rejectsFixturePathInFast(entries), true);
  assert.equal(detectsOmittedFastLevel(), true);
  assert.equal(detectsWrongProfileInFast(), true);
  assert.equal(detectsFixtureInFastSuite(), true);
  assert.equal(detectsDuplicateInFastPlanning(), true);
  assert.equal(detectsMissingFromDiscovery(), true);
  assert.deepEqual(discovered, EXPECTED_CLEANED_SUITE, "обнаруженный состав совпадает с независимым перечнем");

  assert.equal(
    fastPlanningMatchesIndependent({
      commandsSource: SNIPPET_FAST_ALL_NODE_ROOTS,
      registryEntries: entries,
      root: repoRoot,
    }),
    true,
    "пустые продуктовые уровни не добавляют файлов к быстрому набору",
  );
  assert.equal(
    fastPlanningMatchesIndependent({
      commandsSource: SNIPPET_FAST_UNIT_ONLY,
      registryEntries: isolatedPlanningEntries(),
      root: path.join(repoRoot, "test/fixtures/runner-acceptance/planning-tree"),
    }),
    false,
    "только test/unit расходится с изолированным быстрым реестром",
  );
  assert.equal(
    fastPlanningMatchesIndependent({
      commandsSource: SNIPPET_FAST_TOKEN_COMMENT_UNIT_ONLY,
      registryEntries: isolatedPlanningEntries(),
      root: path.join(repoRoot, "test/fixtures/runner-acceptance/planning-tree"),
    }),
    false,
    "комментарий suite:fast не подменяет фактический runTests unit",
  );

  const planning = compareSuitePlanning({ registryEntries: entries, root: repoRoot });
  assert.equal(planning.nonUnitBrowserCount, walkedNonUnitBrowser, "сверка числа с обходом");
  assert.ok(fastRegistryIncludesUnit(planning.independentFast));
  const isolatedPlanning = compareSuitePlanning({
    registryEntries: isolatedPlanningEntries(),
    root: path.join(repoRoot, "test/fixtures/runner-acceptance/planning-tree"),
    commandsSource: SNIPPET_FAST_ALL_NODE_ROOTS,
  });
  assert.ok(fastRegistryIncludesCoreLevels(isolatedPlanning.independentFast));
  assert.equal(
    detectsDuplicateInPlannedList(planning.commands.fullPlannedBeforeDedup),
    false,
    "дубль в фактическом test:full до Set",
  );
  assert.equal(
    detectsDuplicateInPlannedList([...planning.commands.commandsActualFull, planning.commands.commandsActualFull[0]]),
    true,
    "контроль дубля",
  );

  assert.equal(planning.missingFromRegistry.length, 0, planning.missingFromRegistry.join(", "));
  assert.equal(planning.extraInRegistry.length, 0, planning.extraInRegistry.join(", "));
  assert.ok(planning.commands.fullUsesC8, "test:full обязан планировать c8");
  assert.ok(planning.commands.structuralChecks.coverage);
  assert.ok(planning.commands.structuralChecks.ui);
  assert.equal(planning.fastMatchesCommands, true, "состав ./dev/f-logic test совпадает с быстрым реестром");
  assert.equal(planning.fullMatchesIndependent, true, "состав test:full совпадает с полным реестром");

  const files = tinySuiteFiles();
  const smokePath = "test/unit/smoke.test.mjs";
  const architecturePath = "test/unit/architecture.test.mjs";
  const smokeName = "smoke-модуль возвращает маркер";
  const architectureName = "продуктовый архитектурный граф отсутствует — NOT_APPLICABLE";
  assert.ok(files.find((file) => file.path === smokePath)?.names.includes(smokeName));
  assert.ok(files.find((file) => file.path === architecturePath)?.names.includes(architectureName));
  const anchors = [
    { path: smokePath, names: [smokeName] },
    { path: architecturePath, names: [architectureName] },
  ];
  const accepted = assessTinySuiteExecution(
    [
      `✔ ${smokeName} (1.2ms)`,
      `✔ ${architectureName} (3ms)`,
      "ℹ tests 2",
      "ℹ pass 2",
    ].join("\n"),
    anchors,
  );
  assert.equal(accepted.ok, true, accepted.reasons.join(", "));
  assert.deepEqual(formatTinySuiteJournal(accepted.rows), [
    `${smokePath}\t${smokeName}\tpass`,
    `${architecturePath}\t${architectureName}\tpass`,
  ].join("\n"));

  const recursiveSkip = assessTinySuiteExecution(
    [
      "Warning: run() is being called recursively within a test file. skipping running files.",
      `✔ ${smokeName} (1ms)`,
      `✔ ${architectureName} (1ms)`,
      "ℹ tests 2",
      "ℹ pass 2",
    ].join("\n"),
    anchors,
  );
  assert.equal(recursiveSkip.ok, false);
  assert.ok(recursiveSkip.reasons.includes("recursive-skip"));

  const zeroTests = assessTinySuiteExecution(
    ["ℹ tests 0", "ℹ pass 0", "✔ RUN-F4 — полный набор без фикстур (1ms)"].join("\n"),
    anchors,
  );
  assert.equal(zeroTests.ok, false);
  assert.ok(zeroTests.reasons.includes("tests-0"));
  assert.ok(zeroTests.reasons.includes("pass-0"));
  assert.ok(zeroTests.reasons.includes(`missing-pass:${smokePath}`));
  assert.ok(zeroTests.reasons.includes(`missing-pass:${architecturePath}`));

  const missingArchitecture = assessTinySuiteExecution(
    [`✔ ${smokeName} (1ms)`, "ℹ tests 1", "ℹ pass 1"].join("\n"),
    anchors,
  );
  assert.equal(missingArchitecture.ok, false);
  assert.deepEqual(
    missingArchitecture.reasons,
    [`missing-pass:${architecturePath}`],
  );

  const child = runTinySuiteCli();
  const childJournal = `${child.stdout ?? ""}\n${child.stderr ?? ""}`;
  const execution = assessTinySuiteExecution(childJournal, files);
  const rendered = formatTinySuiteJournal(execution.rows);
  const childSummary = childJournal
    .split("\n")
    .filter((line) => /^\s*ℹ (tests|pass|fail) /.test(line))
    .join("\n");
  console.log(`RUN-F4 child journal\n${rendered}\n${childSummary}`);
  assert.equal(child.status, 0, child.error?.message ?? childJournal);
  assert.deepEqual(execution.reasons, [], childJournal);
  for (const filePath of TINY_SUITE_FILES) {
    assert.match(rendered, new RegExp(`^${filePath.replaceAll(".", "\\.")}\\t.+\\tpass$`, "m"), filePath);
  }
});

function runFullAndParse(root, timeoutMs = 180_000) {
  const run = spawnCommandsTestFull(root, { timeoutMs });
  const events = enrichEventsWithTree(root, parseChildExecutionEvents(run));
  return { run, events, journal: childJournal(run) };
}

test("RUN-F7 — отсутствующий и пустой E2E", () => {
  const expectedU = expectedAnchorSet([RUN_F7_ANCHOR_U]);
  const absent = createIsolatedFullSuiteTree({ e2e: "absent" });
  const empty = createIsolatedFullSuiteTree({ e2e: "empty" });
  let absentOutcome = null;
  let emptyOutcome = null;
  try {
    absentOutcome = runFullAndParse(absent.root);
    const absentEvidence = extractEnoentE2eEvidence(absentOutcome.run);
    console.log(
      `RUN-F7 absent-e2e snapshot evidence ENOENT=${absentEvidence.hasEnoent} mentionsE2e=${absentEvidence.mentionsE2e} status=${absentOutcome.run.status}\n${
        formatExecutedJournal(absentOutcome.events)
      }\n${
        absentEvidence.text.split("\n").filter((line) => /ENOENT|test\/e2e|ℹ|✔|✖/u.test(line)).join("\n")
      }`,
    );

    emptyOutcome = runFullAndParse(empty.root);
    console.log(`RUN-F7 empty-e2e events\n${formatExecutedJournal(emptyOutcome.events)}`);

    assert.equal(absentOutcome.run.status, 0, absentOutcome.run.error?.message ?? absentOutcome.journal);
    const absentSet = assertExecutedSet(absentOutcome.events, expectedU);
    assert.equal(absentSet.ok, true, absentSet.reasons.join("; "));

    assert.equal(emptyOutcome.run.status, 0, emptyOutcome.run.error?.message ?? emptyOutcome.journal);
    const emptySet = assertExecutedSet(emptyOutcome.events, expectedU);
    assert.equal(emptySet.ok, true, emptySet.reasons.join("; "));
    assert.deepEqual(
      absentOutcome.events.filter((row) => row.name === RUN_F7_CONTROL_NAME),
      emptyOutcome.events.filter((row) => row.name === RUN_F7_CONTROL_NAME),
      "отсутствующий и пустой e2e дают один исполненный набор U",
    );
  } finally {
    if (!emptyOutcome) {
      emptyOutcome = runFullAndParse(empty.root);
      console.log(`RUN-F7 empty-e2e executed after absent RED\n${formatExecutedJournal(emptyOutcome.events)}`);
    }
    absent.dispose();
    empty.dispose();
  }
});

test("RUN-F8 — первый E2E попадает в полный запуск", () => {
  const expectedUE = expectedAnchorSet([RUN_F7_ANCHOR_U, RUN_F8_ANCHOR_E]);
  const nestedE = { path: RUN_F8_NESTED_E2E_PATH, name: RUN_F8_E2E_NAME };
  const expectedNested = expectedAnchorSet([RUN_F7_ANCHOR_U, nestedE]);
  const service = { path: RUN_F8_SERVICE_PATH, name: RUN_F8_SERVICE_NAME };
  const withE2e = createIsolatedFullSuiteTree({ e2e: "nested-test", outsideFixture: true });
  const nestedPanel = createIsolatedFullSuiteTree({ e2e: "nested-panel", outsideFixture: true });
  const failTree = createIsolatedFullSuiteTree({ e2e: "empty" });
  try {
    writeFailingE2eCase(failTree.root);
    const failOutcome = runFullAndParse(failTree.root);
    assert.notEqual(failOutcome.run.status, 0, failOutcome.journal);
    const failAnchor = { path: RUN_F8_E2E_PATH, name: RUN_F8_E2E_FAIL_NAME };
    assert.equal(
      assertExecutedSet(failOutcome.events, [{ ...failAnchor, pass: 0, fail: 1 }]).ok,
      true,
      `ожидалось fail-событие E: ${formatExecutedJournal(failOutcome.events)}\n${failOutcome.journal}`,
    );
    assert.match(failOutcome.journal, new RegExp(RUN_F8_FAIL_MARKER, "u"), failOutcome.journal);

    const passOutcome = runFullAndParse(withE2e.root);
    console.log(`RUN-F8 pass events\n${formatExecutedJournal(passOutcome.events)}`);
    assert.equal(passOutcome.run.status, 0, passOutcome.journal);
    const passSet = assertExecutedSet(passOutcome.events, expectedUE);
    assert.equal(passSet.ok, true, passSet.reasons.join("; "));
    const serviceSet = assertExecutedSet(passOutcome.events, [{ ...service, pass: 0, fail: 0 }]);
    assert.equal(serviceSet.ok, true, `служебная фикстура не член набора: ${serviceSet.reasons.join("; ")}`);
    assert.equal(passOutcome.journal.includes("SERVICE_SHOULD_NOT_RUN"), false);

    const nestedOutcome = runFullAndParse(nestedPanel.root);
    console.log(`RUN-F8 nested-panel events\n${formatExecutedJournal(nestedOutcome.events)}`);
    assert.equal(nestedOutcome.run.status, 0, nestedOutcome.journal);
    const nestedSet = assertExecutedSet(nestedOutcome.events, expectedNested);
    assert.equal(nestedSet.ok, true, nestedSet.reasons.join("; "));
    const nestedService = assertExecutedSet(nestedOutcome.events, [{ ...service, pass: 0, fail: 0 }]);
    assert.equal(nestedService.ok, true, nestedService.reasons.join("; "));

    const savedExpected = expectedUE.map((row) => ({ ...row }));
    removeE2eCaseFromTree(withE2e.root, RUN_F8_E2E_PATH);
    const lossOutcome = runFullAndParse(withE2e.root);
    console.log(`RUN-F8 loss events\n${formatExecutedJournal(lossOutcome.events)}`);
    const remaining = expectedAnchorSet([RUN_F7_ANCHOR_U]);
    const remainingSet = assertExecutedSet(lossOutcome.events, remaining);
    assert.equal(remainingSet.ok, true, remainingSet.reasons.join("; "));
    const missing = missingAnchorsAgainstSaved(savedExpected, lossOutcome.events);
    assert.equal(missing.length, 1, JSON.stringify(missing));
    assert.equal(missing[0].name, RUN_F8_E2E_NAME);
    assert.equal(missing[0].path, RUN_F8_E2E_PATH);
  } finally {
    withE2e.dispose();
    nestedPanel.dispose();
    failTree.dispose();
  }
});

test("RUN-F9 — ошибка обхода не скрывается", () => {
  const e2eFile = createIsolatedFullSuiteTree({ e2e: "file" });
  const missingUnit = createIsolatedFullSuiteTree({ e2e: "empty", missingUnit: true });
  const emptyRequired = createIsolatedFullSuiteTree({ e2e: "empty", emptyRequired: true });
  const emptyOptional = createIsolatedFullSuiteTree({ e2e: "empty" });
  try {
    const fileRun = spawnCommandsTestFullCollectError(e2eFile.root, { timeoutMs: 60_000 });
    const fileJournal = childJournal(fileRun);
    assert.notEqual(fileRun.status, 0, fileJournal);
    assert.match(fileJournal, /test\/e2e/u, fileJournal);
    assert.ok(/ENOTDIR|ENOENT|not a directory|EISDIR/i.test(fileJournal), fileJournal);

    const missingUnitRun = spawnCommandsTestFullCollectError(missingUnit.root, { timeoutMs: 60_000 });
    const missingUnitJournal = childJournal(missingUnitRun);
    assert.notEqual(missingUnitRun.status, 0, missingUnitJournal);
    assert.match(missingUnitJournal, /test\/unit/u, missingUnitJournal);

    const emptyOutcome = runFullAndParse(emptyRequired.root);
    const emptyEvents = emptyOutcome.events;
    const control = runFullAndParse(emptyOptional.root);
    console.log(`RUN-F9 empty-required status=${emptyOutcome.run.status}\n${formatExecutedJournal(emptyEvents)}`);
    console.log(`RUN-F9 empty-optional control status=${control.run.status}\n${formatExecutedJournal(control.events)}`);
    assert.notEqual(
      emptyOutcome.run.status,
      0,
      `RUN-F9: пустой обязательный состав должен завершаться с ненулевым кодом: ${emptyOutcome.journal}`,
    );
    const executedU = assertExecutedSet(emptyEvents, [{ ...RUN_F7_ANCHOR_U, pass: 0, fail: 0 }]);
    assert.equal(executedU.ok, true, `пустой состав не должен исполнять U: ${formatExecutedJournal(emptyEvents)}`);

    assert.equal(control.run.status, 0, control.journal);
    const controlSet = assertExecutedSet(control.events, expectedAnchorSet([RUN_F7_ANCHOR_U]));
    assert.equal(controlSet.ok, true, `контроль F7 с пустым необязательным каталогом: ${controlSet.reasons.join("; ")}`);
  } finally {
    e2eFile.dispose();
    missingUnit.dispose();
    emptyRequired.dispose();
    emptyOptional.dispose();
  }
});