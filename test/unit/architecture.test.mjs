import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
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

test("TC-07 — продуктовый граф без политики V2 даёт FAIL", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-arch-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "src"), { recursive: true });
  writeFileSync(path.join(root, "src/index.js"), "export const ready = true;\n");
  const report = analyzeImportGraph({ root });
  assert.equal(report.status, "FAIL");
  assert.equal(report.ok, false);
  assert.match(report.reason, /политика V2/);
});

test("TC-08 — снятый режим pilot даёт отказ без чтения удалённых страниц", () => {
  const report = analyzeImportGraph({ root: repoRoot, scope: "pilot" });
  assert.equal(report.ok, false);
  assert.equal(report.status, "FAIL");
  assert.match(report.reason, /pilot/);
  assert.doesNotMatch(JSON.stringify(report), /ENOENT|pages\/configure/);
});

test("TC-09 — overlayFiles обнаруживает запрещённую зависимость в корректном образце", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-overlay-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "sample/widget"), { recursive: true });
  mkdirSync(path.join(root, "sample/workspace"), { recursive: true });
  writeFileSync(path.join(root, "sample/widget/public.mjs"), "export const ready = true;\n");
  writeFileSync(path.join(root, "sample/workspace/app.mjs"), "export const value = 1;\n");
  const clean = analyzeImportGraph({ root, sample: path.join(root, "sample") });
  assert.equal(clean.ok, true, clean.violations?.map((item) => item.rule).join("; "));
  const report = analyzeImportGraph({
    root,
    sample: path.join(root, "sample"),
    overlayFiles: {
      "sample/widget/public.mjs": 'export { value } from "../workspace/app.mjs";\n',
    },
  });
  assert.equal(report.ok, false);
  assert.ok(report.violations.some((item) => item.rule === "widget-no-workspace"));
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
