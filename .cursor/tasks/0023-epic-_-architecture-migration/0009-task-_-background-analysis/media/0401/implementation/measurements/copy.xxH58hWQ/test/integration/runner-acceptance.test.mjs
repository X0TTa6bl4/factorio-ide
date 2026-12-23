import assert from "node:assert/strict";
import { existsSync } from "node:fs";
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