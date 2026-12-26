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
import { fileURLToPath } from "node:url";
import { analyzeImportGraph, verifyIsolatedPublicEntries } from "../../dev/architecture-import-boundaries.mjs";
import {
  ALLOWED_DYNAMIC,
  SAMPLE_ROOT,
  VIOLATION_CYCLE,
  VIOLATION_FORBIDDEN_DYNAMIC,
  VIOLATION_TRANSITIVE_REEXPORT,
  VIOLATION_WIDGET_WORKSPACE,
} from "../fixtures/architecture/expected.mjs";
import {
  UI_GRAPH_PROBES,
  UI_LIB_CATALOG,
  UI_PUBLIC_INDEX,
  UI_SHELL_IMPL,
} from "../fixtures/architecture/ui-boundaries.mjs";
import { exerciseHandlerRoutingControl } from "../fixtures/ui/handler-routing.mjs";
import { exerciseHandlerIsolationWithMount } from "../fixtures/ui/handler-isolation-browser.mjs";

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

function analyzerSupportsUiPolicy(report) {
  const reason = report.reason ?? "";
  return !(reason.includes("политика V2 не определена") && reason.includes("src/ui"));
}

function assertUiProbeViolation(report, probe) {
  assert.equal(report.ok, false, probe.name);
  if (probe.expectCycle) {
    assert.ok(
      (report.cycles?.length ?? 0) > 0 ||
        report.violations.some((v) => v.rule === "no-import-cycle"),
      `${probe.name}: ожидался цикл (${JSON.stringify(report.cycles)})`,
    );
    return;
  }
  const wantFrom = path.normalize(probe.from);
  const wantToTail = path.normalize(probe.to).replace(/^(\.\.\/)+/, "");
  const hit = report.violations.some((v) => {
    const from = path.normalize(v.edge?.from ?? "");
    const to = path.normalize(v.edge?.to ?? "");
    return from === wantFrom && (to.endsWith(wantToTail) || to.includes(path.basename(probe.to)));
  });
  assert.ok(hit, `${probe.name}: ожидалось ребро к ${probe.to} (${JSON.stringify(report.violations)})`);
}

test("UG-01", async (t) => {
  exerciseHandlerRoutingControl(t);

  function writeUiGraphCleanSandbox(root) {
    writeTwinModuleSandbox(root);
    mkdirSync(path.join(root, "src/ui/lib"), { recursive: true });
    mkdirSync(path.join(root, "src/ui"), { recursive: true });
    writeFileSync(
      path.join(root, UI_SHELL_IMPL),
      "export function createShell() { return { mount() {}, update() {}, dispose() {} }; }\n",
    );
    writeFileSync(
      path.join(root, UI_PUBLIC_INDEX),
      'export { createShell } from "./shell.js";\n',
    );
    writeFileSync(
      path.join(root, UI_LIB_CATALOG),
      'import "../shell.js";\nexport const catalog = {};\n',
    );
  }

  const root = mkdtempSync(path.join(tmpdir(), "f-logic-ui-graph-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeUiGraphCleanSandbox(root);

  const baseline = analyzeImportGraph({ root });
  if (!analyzerSupportsUiPolicy(baseline)) {
    assert.fail(
      `UG-01: анализатор не подключил политику src/ui (0200); пробы реальных рёбер недоступны: ${baseline.reason ?? ""}`,
    );
  }
  assert.equal(baseline.ok, true, baseline.reason ?? baseline.violations?.map((v) => v.rule).join("; "));

  for (const probe of UI_GRAPH_PROBES) {
    const original = readFileSync(path.join(root, probe.from), "utf8");
    const report = analyzeImportGraph({
      root,
      overlayFiles: {
        ...(probe.overlayFiles ?? {}),
        [probe.from]: original + probe.append,
      },
    });
    assertUiProbeViolation(report, probe);
  }

  const productUiEntry = path.join(repoRoot, UI_PUBLIC_INDEX);
  assert.ok(
    existsSync(productUiEntry),
    "UG-01: отсутствует src/ui/index.js — обход реальных модулей и проверка обработчиков невозможны",
  );

  await exerciseHandlerIsolationWithMount(t);

  const exportsReport = await verifyIsolatedPublicEntries({
    root: repoRoot,
    entries: [UI_PUBLIC_INDEX],
  });
  assert.equal(exportsReport.ok, true, exportsReport.errors.join("; "));
  const live = analyzeImportGraph({ root: repoRoot });
  assert.ok(live.files.includes(UI_PUBLIC_INDEX), "публичный вход в фактическом графе");
});