import assert from "node:assert/strict";
import test from "node:test";
import {
  createRunnerRegistry,
  selectRunnerTests,
  validateRunnerRegistry,
} from "../../dev/runner-selection.mjs";
import {
  ABSENT_CHANGED,
  C,
  CONSUMER_A,
  CONSUMER_B,
  M,
  P,
  PRODUCER,
  PRODUCER_CONTRACT,
  PRODUCER_SRC,
  S,
  SHARED_DEP,
  STRANGER,
  U,
  UNREGISTERED_TEST,
  changedDependencyMap,
  changedRegistryEntries,
  registryFiveEntries,
  registryWithSecondArea,
  sortedPaths,
} from "../fixtures/runner-selection/registry-fixtures.mjs";

function registryFrom(entries) {
  const { registry, errors } = createRunnerRegistry(entries);
  assert.equal(errors.length, 0, errors.map((e) => `${e.path}: ${e.message}`).join("; "));
  return registry;
}

test("RUN-01.01 — Unit U, Module M, контракт C, smoke S и профиль P; уровни Unit, затем Unit+Module", () => {
  const registry = registryFrom(registryFiveEntries());

  const unitOnly = selectRunnerTests(registry, { levels: ["unit"] });
  assert.deepEqual(sortedPaths(unitOnly.files), sortedPaths([U]));

  const unitModule = selectRunnerTests(registry, { levels: ["unit", "module"] });
  assert.deepEqual(sortedPaths(unitModule.files), sortedPaths([U, M]));

  const fast = selectRunnerTests(registry, { suite: "fast" });
  assert.deepEqual(sortedPaths(fast.files), sortedPaths([U, M]));
  assert.ok(!fast.files.includes(C), "браузерный контракт не входит в быстрый набор");
});

test("RUN-01.02 — вторая область, пересечение уровня и области, --file без дублей, --list без запуска", () => {
  const registry = registryFrom(registryWithSecondArea());
  const betaPath = "test/fixtures/runner-selection/area-beta.test.mjs";

  const intersect = selectRunnerTests(registry, {
    levels: ["module"],
    areas: ["runner-beta"],
  });
  assert.deepEqual(sortedPaths(intersect.files), sortedPaths([betaPath]));

  const merged = selectRunnerTests(registry, {
    files: [U, U],
    list: true,
  });
  assert.deepEqual(sortedPaths(merged.files), sortedPaths([U]));
  assert.equal(merged.listOnly, true);
  assert.equal(merged.ranTests, false);
  assert.equal(merged.launchedBrowser, false);
  assert.equal(merged.wroteReports, false);
});

test("RUN-01.03 — полный набор пяти записей; дубликат регистрации и незарегистрированный тест", () => {
  const registry = registryFrom(registryFiveEntries());

  const full = selectRunnerTests(registry, { suite: "full" });
  assert.deepEqual(sortedPaths(full.files), sortedPaths([U, M, C, S]));
  assert.ok(!full.files.includes(P), "отдельный профиль P только при явном выборе");

  const explicitP = selectRunnerTests(registry, { files: [P] });
  assert.deepEqual(sortedPaths(explicitP.files), sortedPaths([P]));

  const dup = createRunnerRegistry([...registryFiveEntries(), { ...registryFiveEntries()[0] }]);
  assert.ok(dup.errors.length >= 1);
  assert.match(dup.errors[0].message, /дубл/i);
  assert.equal(dup.errors[0].path, U);

  const { errors: orphanErrors } = validateRunnerRegistry(registry, {
    pathsOnDisk: [UNREGISTERED_TEST],
  });
  assert.ok(orphanErrors.length >= 1);
  assert.equal(orphanErrors[0].path, UNREGISTERED_TEST);
});

test("RUN-02.01 — --changed производителя и пересекающейся зависимости", () => {
  const registry = registryFrom(changedRegistryEntries());
  const map = changedDependencyMap();
  const expected = sortedPaths([PRODUCER, PRODUCER_CONTRACT, CONSUMER_A, CONSUMER_B]);

  for (const changed of [PRODUCER_SRC, SHARED_DEP]) {
    const fromProducer = selectRunnerTests(registry, { changed: [changed] }, map);
    assert.deepEqual(sortedPaths(fromProducer.files), expected);
    assert.equal(fromProducer.files.length, expected.length);
    assert.ok(!fromProducer.files.includes(STRANGER));
  }
});

test("RUN-02.02 — --changed absent.js --list: причина полного выбора без запуска", () => {
  const registry = registryFrom(changedRegistryEntries());
  const map = changedDependencyMap();
  const fullDeterministic = selectRunnerTests(registry, { suite: "full" });

  const unknown = selectRunnerTests(
    registry,
    { changed: [ABSENT_CHANGED], list: true },
    map,
  );

  assert.equal(unknown.listOnly, true);
  assert.equal(unknown.ranTests, false);
  assert.ok(typeof unknown.reason === "string" && unknown.reason.length > 0, "ожидается объяснение");
  assert.match(unknown.reason, /неизвестн|полн/i);
  assert.deepEqual(sortedPaths(unknown.files), sortedPaths(fullDeterministic.files));
});