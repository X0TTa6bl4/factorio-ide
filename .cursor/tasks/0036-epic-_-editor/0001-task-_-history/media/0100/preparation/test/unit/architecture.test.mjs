import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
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

function walkProductSources(root) {
  const found = [];
  const start = path.join(root, "src");
  if (!existsSync(start)) return found;
  const stack = [start];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(absolute);
      else if (/\.(mjs|js)$/.test(entry.name)) {
        found.push(path.relative(root, absolute).split(path.sep).join("/"));
      }
    }
  }
  return [...new Set(found)].sort((a, b) => a.localeCompare(b, "en"));
}

function writeTwinModuleSandbox(root) {
  const catalogDir = path.join(root, "src/catalog");
  const engineDir = path.join(root, "src/engine");
  mkdirSync(catalogDir, { recursive: true });
  mkdirSync(engineDir, { recursive: true });
  writeFileSync(path.join(catalogDir, "local.js"), "export const side = 'catalog';\n");
  writeFileSync(path.join(catalogDir, "index.js"), "import './local.js';\nexport const ok = true;\n");
  writeFileSync(path.join(engineDir, "local.js"), "export const side = 'engine';\n");
  writeFileSync(path.join(engineDir, "index.js"), "import './local.js';\nexport const ok = true;\n");
}

test("продуктовый архитектурный граф отсутствует — NOT_APPLICABLE", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-no-product-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const report = analyzeImportGraph({ root });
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

test("CA-01", () => {
  const report = analyzeImportGraph({ root: repoRoot });
  assert.equal(report.status, "PASS");
  assert.equal(report.ok, true, report.reason ?? JSON.stringify(report.violations));
  const expected = walkProductSources(repoRoot);
  assert.ok(expected.length > 0, "ожидался непустой состав исходников V2");
  assert.deepEqual(report.files, expected);
  assert.ok(report.files.includes("src/catalog/profile.js"));
});

test("CA-02", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-ca02-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeTwinModuleSandbox(root);
  const clean = analyzeImportGraph({ root });
  assert.equal(clean.status, "PASS");
  assert.equal(clean.ok, true, clean.reason ?? JSON.stringify(clean.violations));

  const engineCross = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/engine/local.js": "import '../catalog/index.js';\nexport const side = 'engine';\n",
    },
  });
  assert.equal(engineCross.ok, false);
  const engineHit = engineCross.violations.find(
    (item) => item.edge?.from === "src/engine/local.js" && item.edge?.to === "src/catalog/index.js",
  );
  assert.ok(engineHit, JSON.stringify(engineCross.violations));

  const catalogCross = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/catalog/local.js": "import '../engine/index.js';\nexport const side = 'catalog';\n",
    },
  });
  assert.equal(catalogCross.ok, false);
  const catalogHit = catalogCross.violations.find(
    (item) => item.edge?.from === "src/catalog/local.js" && item.edge?.to === "src/engine/index.js",
  );
  assert.ok(catalogHit, JSON.stringify(catalogCross.violations));

  const profileOverlay = existsSync(path.join(repoRoot, "src/catalog/profile.js"))
    ? `${readFileSync(path.join(repoRoot, "src/catalog/profile.js"), "utf8")}\nimport "node:fs";\n`
    : 'export async function openProfile() {}\nimport "node:fs";\n';
  const withFs = analyzeImportGraph({
    root: repoRoot,
    overlayFiles: {
      "src/catalog/profile.js": profileOverlay,
    },
  });
  assert.equal(withFs.ok, false);
  const fsHit = withFs.violations.find(
    (item) => item.edge?.from === "src/catalog/profile.js" && item.edge?.to === "node:fs",
  );
  assert.ok(
    fsHit,
    `node:fs: ожидалось ребро from/to, не только reason: ${withFs.reason ?? ""} ${JSON.stringify(withFs.violations)}`,
  );
  assert.ok(fsHit.rule, "node:fs: ожидалась конкретная причина (rule)");
});

test("CA-03", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-ca03-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeTwinModuleSandbox(root);

  const reexport = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/catalog/local.js": 'export { ok } from "../engine/index.js";\n',
    },
  });
  assert.equal(reexport.ok, false);
  assert.ok(
    reexport.violations.some(
      (item) => item.edge?.from === "src/catalog/local.js" && item.edge?.to?.includes("engine"),
    ),
  );

  const dynamic = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/catalog/local.js": 'export const side = import("../engine/index.js");\n',
    },
  });
  assert.equal(dynamic.ok, false);
  assert.ok(
    dynamic.violations.some(
      (item) =>
        item.edge?.from === "src/catalog/local.js" && item.edge?.to === "src/engine/index.js",
    ),
    JSON.stringify(dynamic.violations),
  );

  const cycle = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/catalog/local.js": 'import "./index.js";\nexport const side = "cycle";\n',
    },
  });
  assert.equal(cycle.ok, false);
  const route = cycle.cycles?.[0];
  assert.ok(route?.length, "ожидался замкнутый маршрут цикла");
  assert.equal(route[0], route[route.length - 1]);

  const missing = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/catalog/local.js": 'import "./missing-module.js";\nexport const side = "missing";\n',
    },
  });
  assert.equal(missing.ok, false);
  assert.ok(
    missing.violations.some(
      (item) =>
        item.edge?.from === "src/catalog/local.js" &&
        item.edge?.to === "src/catalog/missing-module.js",
    ),
    JSON.stringify(missing.violations),
  );

  const fixed = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/catalog/local.js": "export const side = 'catalog';\n",
    },
  });
  assert.equal(fixed.status, "PASS");
  assert.equal(fixed.ok, true, fixed.reason ?? JSON.stringify(fixed.violations));
});

test("CA-04", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-ca04-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "src/catalog"), { recursive: true });
  writeFileSync(path.join(root, "src/catalog/local.js"), "export const side = 'catalog';\n");
  writeFileSync(path.join(root, "src/catalog/index.js"), "import './local.js';\nexport const ok = true;\n");

  const probes = [
    {
      name: "node:fs",
      body: 'import "node:fs";\nexport const ok = true;\n',
      rule: "catalog-forbidden-node",
      to: "node:fs",
    },
    {
      name: "https",
      body: 'import "https://example.com/pkg.mjs";\nexport const ok = true;\n',
      rule: "catalog-forbidden-url",
      to: "https://example.com/pkg.mjs",
    },
    {
      name: "absolute",
      body: 'import "/etc/passwd";\nexport const ok = true;\n',
      rule: "catalog-forbidden-absolute",
      to: "/etc/passwd",
    },
    {
      name: "outside-root",
      body: 'import "../../../outside.js";\nexport const ok = true;\n',
      rule: "catalog-forbidden-outside-root",
      to: "../../../outside.js",
    },
    {
      name: "dynamic-variable",
      body: 'const name = "./index.js";\nexport const load = () => import(name);\n',
      rule: "catalog-forbidden-dynamic-computed",
      to: "import(name)",
    },
    {
      name: "unknown-root",
      body: 'import "../other/secret.js";\nexport const ok = true;\n',
      rule: "catalog-forbidden-unknown-root",
      to: "src/other/secret.js",
    },
  ];

  for (const probe of probes) {
    const report = analyzeImportGraph({
      root,
      overlayFiles: { "src/catalog/local.js": probe.body },
    });
    assert.equal(report.ok, false, probe.name);
    assert.ok(
      report.violations.length > 0,
      `${probe.name}: ожидалось конкретное нарушение, не заглушка reason (${report.reason ?? "нет"})`,
    );
    const hit = report.violations.find(
      (item) =>
        item.rule === probe.rule &&
        item.edge?.from === "src/catalog/local.js" &&
        item.edge?.to === probe.to,
    );
    assert.ok(hit, `${probe.name}: ${JSON.stringify(report.violations)}`);
  }
});

function writeEditorPolicySandbox(root) {
  writeTwinModuleSandbox(root);
  const domUi = "ui/scripts/editor-line-viewport.js";
  const layouts = [
    ["src/project/index.js", "export const ok = true;\n"],
    ["src/workers/index.js", "export const ok = true;\n"],
    ["src/analyzer/index.js", "export const ok = true;\n"],
    ["src/editor/internal.js", "export const ok = true;\n"],
    [
      "src/editor/core.js",
      'import "./internal.js";\nexport function createEditor() {}\n',
    ],
    [
      "src/editor/index.js",
      'import "./core.js";\nexport { createEditor } from "./core.js";\n',
    ],
    [domUi, "export const EDITOR_LINE_BUFFER = 8;\n"],
  ];
  for (const [rel, body] of layouts) {
    const absolute = path.join(root, rel);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, body);
  }
}

function assertEditorSandboxPass(root) {
  const report = analyzeImportGraph({ root });
  assert.equal(report.status, "PASS", report.reason ?? JSON.stringify(report.violations));
  assert.equal(report.ok, true, JSON.stringify(report.violations));
  assert.deepEqual(report.files, walkProductSources(root));
  assert.ok(report.files.includes("src/editor/index.js"));
  assert.ok(report.files.includes("src/editor/core.js"));
}

function assertForbiddenProbe(report, from, to) {
  assert.equal(report.ok, false);
  assert.ok(report.violations.length > 0, JSON.stringify(report));
  assert.ok(
    report.violations.some((item) => item.edge?.from === from && item.edge?.to === to),
    `${from} → ${to}: ${JSON.stringify(report.violations)}`,
  );
}

test("EG-01", async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-editor-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeEditorPolicySandbox(root);
  const index = "src/editor/index.js";
  const core = "src/editor/core.js";
  const domUi = "ui/scripts/editor-line-viewport.js";

  assertEditorSandboxPass(root);

  const domImport = 'import "../../ui/scripts/editor-line-viewport.js";\n';
  const probes = [
    [core, 'import "../project/index.js";\n', "src/project/index.js"],
    [core, 'import "../workers/index.js";\n', "src/workers/index.js"],
    [core, 'import "../engine/index.js";\n', "src/engine/index.js"],
    [core, 'import "../analyzer/index.js";\n', "src/analyzer/index.js"],
    [core, domImport, domUi],
    [core, 'import "../other/secret.js";\n', "src/other/secret.js"],
    ["src/catalog/local.js", 'import "../editor/index.js";\n', index],
    [index, 'export { ok } from "../engine/index.js";\n', "src/engine/index.js"],
    [core, 'export const load = () => import("../workers/index.js");\n', "src/workers/index.js"],
    ["src/editor/internal.js", domImport, domUi],
  ];

  for (const [from, source, to] of probes) {
    const original = readFileSync(path.join(root, from), "utf8");
    const report = analyzeImportGraph({ root, overlayFiles: { [from]: original + source } });
    assertForbiddenProbe(report, from, to);
    assert.deepEqual(report.files, walkProductSources(root));
    assertEditorSandboxPass(root);
    t.diagnostic(`${from} → ${to} — отказ и восстановление подтверждены`);
  }

  const productEntry = path.join(repoRoot, "src/editor/index.js");
  if (existsSync(productEntry)) {
    const marker = path.join(tmpdir(), `eg01-import-${Date.now()}`);
    writeFileSync(marker, "probe");
    await import(pathToFileURL(productEntry).href);
    assert.ok(existsSync(marker), "импорт Editor не должен удалять посторонние файлы");
    rmSync(marker, { force: true });
  } else {
    t.diagnostic("продуктовый src/editor/index.js отсутствует до 0200 — проверка побочных эффектов импорта не выполняется");
  }

  const product = analyzeImportGraph({ root: repoRoot });
  assert.equal(product.status, "PASS");
  assert.equal(product.ok, true, product.reason ?? JSON.stringify(product.violations));
});
