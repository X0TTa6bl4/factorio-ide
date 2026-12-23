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
        path: ".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/discovery-executable.json",
        sha256: "frozen-snapshot-sha",
        mtimeMs: 1_000_000,
      },
    ],
    hostHistoricalMediaLive: [
      {
        path: ".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/discovery-executable.json",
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