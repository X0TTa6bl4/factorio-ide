import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  analyzeImportGraph,
  loadPilotImportPolicy,
  verifyIsolatedPublicEntries,
} from "../../dev/architecture-import-boundaries.mjs";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import {
  ALLOWED_DYNAMIC,
  ARCHITECTURE_TEST_PATH,
  COMPUTED_DYNAMIC_IMPORT_BOUNDARY,
  EDITOR_ENTRY_TEST_PATH,
  ISOLATED_PUBLIC_ENTRIES,
  PILOT_LEGACY_EXCEPTION,
  PILOT_LEGACY_NEIGHBOR_VIOLATION,
  PILOT_PUBLIC_ENTRIES,
  RUNNER_AREA,
  SAMPLE_ROOT,
  VIOLATION_CYCLE,
  VIOLATION_FORBIDDEN_DYNAMIC,
  VIOLATION_TRANSITIVE_REEXPORT,
  VIOLATION_WIDGET_WORKSPACE,
} from "../fixtures/architecture/expected.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function registryEntry(pathValue) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === pathValue);
}

function assertViolation(report, expected) {
  const match = report.violations.find(
    (item) => item.rule === expected.rule && pathsEqual(item.edge?.from, expected.edge?.from),
  );
  assert.ok(match, `ожидалось нарушение ${expected.rule} от ${expected.edge?.from}`);
  if (expected.edge?.to) {
    assert.equal(match.edge.to, path.normalize(expected.edge.to));
  }
  if (expected.chain) {
    assert.deepEqual(
      match.chain.map((segment) => path.normalize(segment)),
      expected.chain.map((segment) => path.normalize(segment)),
    );
  }
  if (expected.specifier) {
    assert.equal(match.specifier, expected.specifier);
  }
}

function pathsEqual(left, right) {
  if (!left || !right) return false;
  return path.normalize(left) === path.normalize(right);
}

test("реестр 0002 — architecture и editor-entry зарегистрированы в области network-panel", () => {
  for (const testPath of [ARCHITECTURE_TEST_PATH, EDITOR_ENTRY_TEST_PATH]) {
    const entry = registryEntry(testPath);
    assert.ok(entry, `нет записи реестра для ${testPath}`);
    assert.ok(
      entry.areas.includes(RUNNER_AREA),
      `${testPath} должен иметь область ${RUNNER_AREA}, получено ${entry.areas.join(",") || "(пусто)"}`,
    );
  }
});

test("ARC-01.01 — разрешённый граф пилота, публичные входы и точное legacy-ребро", () => {
  const policy = loadPilotImportPolicy();
  assert.deepEqual([...policy.publicEntries].sort(), [...PILOT_PUBLIC_ENTRIES].sort());

  const legacy = policy.legacyExceptions.find(
    (item) => item.from === PILOT_LEGACY_EXCEPTION.from && item.to === PILOT_LEGACY_EXCEPTION.to,
  );
  assert.ok(legacy, "нет ожидаемого legacy-исключения docs → settings-screen");
  assert.equal(legacy.owner, PILOT_LEGACY_EXCEPTION.owner);
  assert.equal(legacy.removal, PILOT_LEGACY_EXCEPTION.removal);

  const pilot = analyzeImportGraph({ root: repoRoot, scope: "pilot" });
  assert.equal(pilot.ok, true, pilot.violations?.map((v) => v.rule).join("; "));
  assert.ok(
    pilot.legacyApplied?.some(
      (item) => item.from === PILOT_LEGACY_EXCEPTION.from && item.to === PILOT_LEGACY_EXCEPTION.to,
    ),
    "legacy-ребро должно быть явно отмечено в отчёте",
  );

  const neighbor = analyzeImportGraph({
    root: repoRoot,
    scope: "pilot",
    overlayFiles: {
      "ui/scripts/docs.js": [
        'import "../../pages/configure/page.js";',
        'export { parseSettingsHash } from "../../pages/settings-screen.js";',
        "",
      ].join("\n"),
    },
  });
  assert.equal(neighbor.ok, false);
  assertViolation(neighbor, {
    rule: PILOT_LEGACY_NEIGHBOR_VIOLATION.rule,
    edge: {
      from: PILOT_LEGACY_NEIGHBOR_VIOLATION.from,
      to: PILOT_LEGACY_NEIGHBOR_VIOLATION.to,
    },
    chain: [PILOT_LEGACY_NEIGHBOR_VIOLATION.from, PILOT_LEGACY_NEIGHBOR_VIOLATION.to],
  });
});

test("ARC-01.02 — Widget→Workspace, транзитивный реэкспорт, запрещённый и разрешённый import()", () => {
  const direct = analyzeImportGraph({
    root: repoRoot,
    sample: path.join(SAMPLE_ROOT, VIOLATION_WIDGET_WORKSPACE.sample),
  });
  assert.equal(direct.ok, false);
  assertViolation(direct, VIOLATION_WIDGET_WORKSPACE);

  const transitive = analyzeImportGraph({
    root: repoRoot,
    sample: path.join(SAMPLE_ROOT, VIOLATION_TRANSITIVE_REEXPORT.sample),
  });
  assert.equal(transitive.ok, false);
  assertViolation(transitive, VIOLATION_TRANSITIVE_REEXPORT);

  const forbiddenDynamic = analyzeImportGraph({
    root: repoRoot,
    sample: path.join(SAMPLE_ROOT, VIOLATION_FORBIDDEN_DYNAMIC.sample),
  });
  assert.equal(forbiddenDynamic.ok, false);
  assertViolation(forbiddenDynamic, VIOLATION_FORBIDDEN_DYNAMIC);

  const allowedDynamic = analyzeImportGraph({
    root: repoRoot,
    sample: path.join(SAMPLE_ROOT, ALLOWED_DYNAMIC.sample),
  });
  assert.equal(allowedDynamic.ok, true, allowedDynamic.violations?.map((v) => v.rule).join("; "));
});

test("ARC-01.03 — цикл импортов и чистые публичные входы без DOM", async () => {
  const cyclic = analyzeImportGraph({
    root: repoRoot,
    sample: path.join(SAMPLE_ROOT, VIOLATION_CYCLE.sample),
  });
  assert.equal(cyclic.ok, false);
  assert.ok(cyclic.cycles?.length, "ожидался путь цикла");
  const normalizedCycle = cyclic.cycles[0].map((segment) => path.normalize(segment));
  assert.deepEqual(
    normalizedCycle,
    VIOLATION_CYCLE.cycle.map((segment) => path.normalize(segment)),
  );

  const policy = loadPilotImportPolicy();
  const boundary = policy.computedDynamicImports?.find(
    (item) => item.file === COMPUTED_DYNAMIC_IMPORT_BOUNDARY.file,
  );
  assert.ok(boundary, "граница вычисляемого динамического импорта должна быть в политике");
  assert.equal(boundary.note, COMPUTED_DYNAMIC_IMPORT_BOUNDARY.note);

  const isolated = await verifyIsolatedPublicEntries({
    root: repoRoot,
    entries: ISOLATED_PUBLIC_ENTRIES,
  });
  assert.equal(isolated.ok, true, isolated.errors?.join("; "));
  assert.deepEqual([...isolated.loaded].sort(), [...ISOLATED_PUBLIC_ENTRIES].sort());
});