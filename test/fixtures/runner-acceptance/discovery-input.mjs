import { NEW_RUNNER_TEST_FILES, TARGETED_ACCEPTANCE_FILES } from "./constants.mjs";

/** Миниатюра legacy reестра и журналов для RUN-05.01 (без полного дерева 0001). */
export const GOOD_DISCOVERY_INPUT = {
  baselineRegistry: {
    files: [
      {
        file: "test/unit/legacy-alpha.test.mjs",
        cases: [{ title: "legacy alpha runs", line: 3 }],
      },
      {
        file: "test/browser/legacy-beta.test.mjs",
        cases: [{ title: "legacy beta ui", line: 5 }],
      },
    ],
  },
  runnerLists: {
    fast: ["test/unit/legacy-alpha.test.mjs"],
    full: ["test/unit/legacy-alpha.test.mjs", "test/browser/legacy-beta.test.mjs"],
    targeted: [...TARGETED_ACCEPTANCE_FILES],
  },
  fileProfiles: {
    "test/unit/legacy-alpha.test.mjs": "default",
    "test/browser/legacy-beta.test.mjs": "browser",
    "test/unit/runner-selection.test.mjs": "default",
    "test/integration/runner-cli.test.mjs": "default",
    "test/integration/runner-browser.test.mjs": "default",
    "test/integration/runner-acceptance.test.mjs": "default",
  },
  executable: {
    testFull: {
      rows: [
        {
          status: "pass",
          title: "legacy alpha runs",
          file: "test/unit/legacy-alpha.test.mjs",
        },
        {
          status: "pass",
          title: "legacy beta ui",
          file: "test/browser/legacy-beta.test.mjs",
        },
      ],
    },
  },
  newRunnerFiles: [...NEW_RUNNER_TEST_FILES],
  reportCopy: {
    rows: [
      {
        file: "test/unit/legacy-alpha.test.mjs",
        title: "legacy alpha runs",
        executionProfile: "default",
      },
      {
        file: "test/browser/legacy-beta.test.mjs",
        title: "legacy beta ui",
        executionProfile: "browser",
      },
    ],
    newRunnerSection: NEW_RUNNER_TEST_FILES.map((path) => ({
      path,
      executionProfile: "default",
    })),
  },
  runtimeOnlyTitles: [],
};