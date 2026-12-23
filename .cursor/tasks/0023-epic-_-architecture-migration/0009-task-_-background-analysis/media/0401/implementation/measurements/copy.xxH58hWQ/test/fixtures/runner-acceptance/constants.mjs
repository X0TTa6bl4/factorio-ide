import path from "node:path";
import { fileURLToPath } from "node:url";

const fixtureDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(fixtureDir, "../../..");

export const BASELINE_REGISTRY_SNAPSHOT = path.join(
  repoRoot,
  ".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/discovery-registry-isolated-snapshot.json",
);

export const BASELINE_EXECUTABLE = path.join(
  repoRoot,
  ".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/discovery-executable.json",
);

export const DISCOVERY_ALIGNMENT_MODULE = path.join(
  repoRoot,
  ".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/discovery-alignment.mjs",
);

export const CHECK_COVERAGE_SCRIPT = path.join(repoRoot, "dev/check-coverage.mjs");
export const UI_CHECK_SCRIPT = path.join(repoRoot, "ui/tests/check.mjs");

/** Файлы раннера 0002, которые должны быть перечислены отдельно от legacy reестра 0001. */
export const NEW_RUNNER_TEST_FILES = [
  "test/unit/runner-selection.test.mjs",
  "test/integration/runner-cli.test.mjs",
  "test/integration/runner-browser.test.mjs",
  "test/integration/runner-acceptance.test.mjs",
];

/** Целевой набор шага 0400 (обязательные проверки). */
export const TARGETED_ACCEPTANCE_FILES = [
  "test/unit/runner-selection.test.mjs",
  "test/integration/runner-cli.test.mjs",
  "test/integration/runner-browser.test.mjs",
  "test/integration/runner-acceptance.test.mjs",
];