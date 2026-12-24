import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { analyzeImportGraph } from "../../dev/architecture-import-boundaries.mjs";
import {
  ALLOWED_DYNAMIC,
  SAMPLE_ROOT,
  VIOLATION_CYCLE,
  VIOLATION_FORBIDDEN_DYNAMIC,
  VIOLATION_TRANSITIVE_REEXPORT,
  VIOLATION_WIDGET_WORKSPACE,
} from "../fixtures/architecture/expected.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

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

test("продуктовый архитектурный граф отсутствует — NOT_APPLICABLE", () => {
  const report = analyzeImportGraph({ root: repoRoot });
  assert.equal(report.status, "NOT_APPLICABLE");
  assert.equal(report.ok, false, "отсутствие графа не должно давать ложный GREEN");
  assert.match(report.reason, /отсутствует/);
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

test("ARC-01.03 — цикл импортов на изолированном образце", () => {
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
});
