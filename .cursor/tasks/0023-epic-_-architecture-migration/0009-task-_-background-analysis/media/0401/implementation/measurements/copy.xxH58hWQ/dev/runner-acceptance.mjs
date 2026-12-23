/**
 * Аудит discovery и охранных проверок раннера (0023/0002/0400).
 */

import { evaluateDiscoveryFixture } from "../test/fixtures/runner-acceptance/discovery-control.mjs";
import { evaluateGuardFixture } from "../test/fixtures/runner-acceptance/guard-control.mjs";

/**
 * @param {object} options
 * @returns {Promise<object>}
 */
export async function auditRunnerDiscovery(options) {
  const {
    baselineRegistry,
    runnerLists,
    executable,
    newRunnerFiles,
    reportCopy,
    runtimeOnlyTitles = [],
    fileProfiles = {},
  } = options;

  const evaluated = evaluateDiscoveryFixture({
    baselineRegistry,
    runnerLists,
    executable,
    newRunnerFiles,
    reportCopy,
    runtimeOnlyTitles,
  });

  const newRunnerSection = reportCopy?.newRunnerSection ?? [];
  const newRunnerFilesOut = newRunnerFiles.map((path) => {
    const fromSection = newRunnerSection.find((row) => row.path === path);
    return {
      path,
      executionProfile: fromSection?.executionProfile ?? fileProfiles[path] ?? "default",
    };
  });

  return {
    pass: evaluated.pass,
    legacyFilesOnce: evaluated.legacyFilesOnce,
    listDuplicates: evaluated.listDuplicates,
    newRunnerFilesListedSeparately: evaluated.newRunnerFilesListedSeparately,
    profilesExplicit: evaluated.profilesExplicit,
    reportCopy: evaluated.reportCopy,
    alignmentGaps: evaluated.alignmentGaps,
    assignmentComplete: evaluated.assignmentComplete,
    newRunnerFiles: newRunnerFilesOut,
  };
}

/**
 * @param {object} options
 * @returns {Promise<object>}
 */
export async function auditRunnerGuards(options) {
  return evaluateGuardFixture(options);
}