/** Миниатюра отчётов c8 / UI / media для RUN-05.02. */
export const GOOD_GUARD_INPUT = {
  coverageArtifact: {
    lcovPresent: true,
    htmlPresent: true,
    unexecutedAllZero: true,
    executedMarked: true,
    smokeAppMarked: true,
  },
  uiStructureCheck: {
    pass: true,
    duplicates: [],
    brokenReferences: [],
  },
  writePathSnapshot: {
    hostHistoricalMedia: [
      {
        path: "test/fixtures/runner-acceptance/baseline/discovery-executable.json",
        sha256: "frozen-snapshot-sha",
        mtimeMs: 1_000_000,
      },
    ],
    hostHistoricalMediaLive: [
      {
        path: "test/fixtures/runner-acceptance/baseline/discovery-executable.json",
        sha256: "frozen-snapshot-sha",
        mtimeMs: 1_000_000,
      },
    ],
    copyCoverageWritten: true,
    hostCoverageUnchanged: true,
  },
  checkScripts: {
    coverage: "dev/check-coverage.mjs",
    ui: "ui/tests/check.mjs",
  },
  nestedFullSuiteInvoked: false,
};