import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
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

function writeTripleModuleSandbox(root) {
  writeTwinModuleSandbox(root);
  const projectDir = path.join(root, "src/project");
  mkdirSync(projectDir, { recursive: true });
  writeFileSync(path.join(projectDir, "document.js"), "export const documentModule = true;\n");
  writeFileSync(
    path.join(projectDir, "index.js"),
    "import './document.js';\nexport function createProject() {}\n",
  );
}

function assertProjectSandboxPass(root) {
  const report = analyzeImportGraph({ root });
  assert.equal(report.status, "PASS", report.reason ?? JSON.stringify(report.violations));
  assert.equal(report.ok, true, report.reason ?? JSON.stringify(report.violations));
  assert.deepEqual(report.files, walkProductSources(root));
  assert.ok(report.files.includes("src/project/index.js"));
  assert.ok(report.files.includes("src/project/document.js"));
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

test("PA-01", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-project-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeTripleModuleSandbox(root);
  const index = "src/project/index.js";
  const document = "src/project/document.js";

  assertProjectSandboxPass(root);

  const probes = [
    [document, 'import "../catalog/index.js";\n', "src/catalog/index.js", "project-forbidden-cross-catalog"],
    [document, 'import "../../catalog/index.js";\n', "catalog/index.js", "project-forbidden-unknown-root"],
    ["src/catalog/local.js", 'import "../project/index.js";\n', index, "catalog-forbidden-cross-project"],
    [index, 'export { ok } from "../engine/index.js";\n', "src/engine/index.js", "project-forbidden-cross-engine"],
    ["src/engine/local.js", 'export const load = () => import("../project/index.js");\n', index, "engine-forbidden-cross-project"],
    [document, 'const name = "./index.js";\nexport const load = () => import(name);\n', "import(name)", "project-forbidden-dynamic-computed"],
    [document, 'import "node:fs";\n', "node:fs", "project-forbidden-node"],
    [document, 'import "https://example.com/pkg.mjs";\n', "https://example.com/pkg.mjs", "project-forbidden-url"],
    [document, 'import "./missing.js";\n', "src/project/missing.js", "project-forbidden-missing-module"],
    [document, 'import "./index.js";\n', index, null],
  ];

  for (const [from, source, to, rule] of probes) {
    const original = readFileSync(path.join(root, from), "utf8");
    const report = analyzeImportGraph({ root, overlayFiles: { [from]: original + source } });
    assert.equal(report.ok, false, `${from} ${source}`);
    assert.deepEqual(report.files, walkProductSources(root));
    if (rule === null) {
      const route = report.cycles?.[0];
      assert.ok(route?.length, "ожидался замкнутый маршрут цикла");
      assert.equal(route[0], route[route.length - 1]);
      assert.ok(route.includes(index) && route.includes(from), JSON.stringify(report.cycles));
    } else {
      const hit = report.violations.find((item) =>
        item.rule === rule && item.edge?.from === from && item.edge?.to === to);
      assert.ok(hit, `${from}: ${JSON.stringify(report.violations)}`);
    }
    assertProjectSandboxPass(root);
    t.diagnostic(`${from} — отказ и восстановление PASS подтверждены`);
  }

  const product = analyzeImportGraph({ root: repoRoot });
  assert.equal(product.status, "PASS");
  assert.equal(product.ok, true, product.reason ?? JSON.stringify(product.violations));
  assert.deepEqual(product.files, walkProductSources(repoRoot));
});

const PROJECT_WORKER_ENTRY = "src/application/project-worker.js";
const PROJECT_WORKER_ALLOWED = [
  'import "../project/index.js";',
  'import "../workers/index.js";',
  'import "../catalog/index.js";',
].join("\n");

function writeProjectWorkerSandbox(root) {
  writeTripleModuleSandbox(root);
  mkdirSync(path.join(root, "src/workers"), { recursive: true });
  writeFileSync(path.join(root, "src/workers/index.js"), 'import "./protocol.js";\nexport const bindWorker = () => {};\n');
  writeFileSync(path.join(root, "src/workers/protocol.js"), "export const version = 1;\n");
  mkdirSync(path.join(root, "src/application"), { recursive: true });
  writeFileSync(path.join(root, PROJECT_WORKER_ENTRY), PROJECT_WORKER_ALLOWED + "\n");
}

function projectWorkerPolicyActive() {
  const probeRoot = mkdtempSync(path.join(tmpdir(), "f-logic-pw-policy-probe-"));
  try {
    writeProjectWorkerSandbox(probeRoot);
    return analyzeImportGraph({ root: probeRoot }).ok === true;
  } finally {
    rmSync(probeRoot, { recursive: true, force: true });
  }
}

function writeCrossProbeSandbox(root) {
  writeTripleModuleSandbox(root);
  mkdirSync(path.join(root, "src/workers"), { recursive: true });
  writeFileSync(path.join(root, "src/workers/index.js"), 'import "./local.js";\nexport const bindWorker = () => {};\n');
  writeFileSync(path.join(root, "src/workers/local.js"), 'export const side = "workers";\n');
  mkdirSync(path.join(root, "src/application"), { recursive: true });
  writeFileSync(
    path.join(root, "src/application/simulation-worker.js"),
    'import "../workers/index.js";\nimport "../catalog/index.js";\nimport "../engine/index.js";\n',
  );
}

function assertPolicyMissingForProjectWorker(report, label) {
  assert.equal(report.ok, false, label);
  assert.equal(report.status, "FAIL", label);
  assert.match(
    report.reason ?? "",
    /политика V2 не определена.*project-worker\.js/,
    label + ": " + (report.reason ?? JSON.stringify(report.violations)),
  );
}

test("PA-02", (t) => {
  const policyActive = projectWorkerPolicyActive();

  const product = analyzeImportGraph({ root: repoRoot });
  assert.equal(product.status, "PASS");
  assert.equal(product.ok, true, product.reason ?? JSON.stringify(product.violations));
  assert.deepEqual(product.files, walkProductSources(repoRoot));
  const projectWorkerInRepo = product.files.includes(PROJECT_WORKER_ENTRY);
  if (!policyActive && projectWorkerInRepo) {
    assert.fail("project-worker.js в src без допуска applicationEntries");
  }
  if (policyActive) {
    assert.ok(projectWorkerInRepo, "с допуском project-worker.js входит в продуктовый граф");
  }

  const isolated = mkdtempSync(path.join(tmpdir(), "f-logic-project-worker-"));
  t.after(() => rmSync(isolated, { recursive: true, force: true }));
  writeProjectWorkerSandbox(isolated);

  const crossRoot = mkdtempSync(path.join(tmpdir(), "f-logic-project-worker-cross-"));
  t.after(() => rmSync(crossRoot, { recursive: true, force: true }));
  writeCrossProbeSandbox(crossRoot);

  function forbidden(root, from, source, to, rule) {
    const report = analyzeImportGraph({ root, overlayFiles: { [from]: source } });
    assert.equal(report.ok, false);
    assert.equal(report.status, "FAIL");
    const hit = report.violations.find((item) =>
      item.edge?.from === from && item.edge?.to === to && rule.test(item.rule));
    assert.ok(hit, from + " → " + to + " " + JSON.stringify(report.violations));
  }

  assert.equal(analyzeImportGraph({ root: crossRoot }).ok, true);
  forbidden(crossRoot, "src/workers/local.js", 'import "../project/index.js";',
    "src/project/index.js", /^workers-forbidden-cross-project$/);
  forbidden(crossRoot, "src/project/document.js", 'import "../workers/index.js";',
    "src/workers/index.js", /^project-forbidden-cross-workers$/);
  forbidden(crossRoot, "src/workers/local.js", 'import "../application/project-worker.js";',
    PROJECT_WORKER_ENTRY, /^workers-forbidden-unknown-root$/);

  const entryProbes = [
    ['import "../project/document.js";\n', "src/project/document.js"],
    ['import "../workers/protocol.js";\n', "src/workers/protocol.js"],
    ['import "../catalog/local.js";\n', "src/catalog/local.js"],
    ['import "../engine/index.js";\n', "src/engine/index.js"],
    ['export { documentModule } from "../project/document.js";\n', "src/project/document.js"],
    ['import("../project/document.js");\n', "src/project/document.js"],
    ['import "../application/project-worker.js";\n', PROJECT_WORKER_ENTRY],
  ];

  if (!policyActive) {
    const missing = analyzeImportGraph({ root: isolated });
    assertPolicyMissingForProjectWorker(missing, "изолированное допустимое дерево");

    const entryBody = readFileSync(path.join(isolated, PROJECT_WORKER_ENTRY), "utf8");
    for (const [extra, to] of entryProbes) {
      const report = analyzeImportGraph({
        root: isolated,
        overlayFiles: { [PROJECT_WORKER_ENTRY]: entryBody + extra },
      });
      assertPolicyMissingForProjectWorker(report, "проба entry → " + to);
    }

    const foreign = "src/application/other-application.js";
    writeFileSync(path.join(isolated, foreign), PROJECT_WORKER_ALLOWED + "\n");
    const other = analyzeImportGraph({ root: isolated });
    assert.equal(other.ok, false);
    assert.match(other.reason ?? "", /политика V2 не определена.*other-application\.js/);
    rmSync(path.join(isolated, foreign));
    return;
  }

  const allowed = analyzeImportGraph({ root: isolated });
  assert.equal(allowed.ok, true, allowed.reason ?? JSON.stringify(allowed.violations));
  assert.equal(allowed.status, "PASS");

  const entryBody = readFileSync(path.join(isolated, PROJECT_WORKER_ENTRY), "utf8");
  for (const [extra, to] of entryProbes) {
    forbidden(isolated, PROJECT_WORKER_ENTRY, entryBody + extra, to,
      /^project(?:-worker)?-forbidden-import$/);
  }

  writeFileSync(path.join(isolated, "src/application/other-application.js"), PROJECT_WORKER_ALLOWED + "\n");
  const otherApp = analyzeImportGraph({ root: isolated });
  assert.equal(otherApp.ok, false);
  assert.match(
    otherApp.reason ?? "",
    /политика V2 не определена.*other-application\.js/,
    "чужая точка входа не наследует допуск project-worker",
  );
});

test("WA-01", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-workers-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeTwinModuleSandbox(root);
  const index = "src/workers/index.js";
  const protocol = "src/workers/protocol.js";
  mkdirSync(path.join(root, "src/workers"));
  writeFileSync(path.join(root, index), 'import "./protocol.js";\n');
  writeFileSync(path.join(root, protocol), "export const version = 1;\n");

  function clean(directory) {
    const report = analyzeImportGraph({ root: directory });
    assert.equal(report.status, "PASS", report.reason);
    assert.equal(report.ok, true, JSON.stringify(report.violations));
    assert.deepEqual(report.files, walkProductSources(directory));
    assert.ok(report.files.includes(index));
    assert.ok(report.files.includes(protocol));
  }

  clean(root);
  for (const [from, source, to] of [
    [protocol, 'import "../engine/index.js";', "src/engine/index.js"],
    ["src/catalog/local.js", 'import "../workers/index.js";', index],
    ["src/engine/local.js", 'import "../workers/index.js";', index],
    [protocol, 'export { ok } from "../catalog/index.js";', "src/catalog/index.js"],
    [protocol, 'import("../engine/local.js");', "src/engine/local.js"],
    [protocol, 'import "./index.js";', index],
  ]) {
    const original = readFileSync(path.join(root, from), "utf8");
    const report = analyzeImportGraph({ root, overlayFiles: { [from]: original + source } });
    assert.equal(report.status, "FAIL", source);
    assert.equal(report.ok, false, source);
    assert.deepEqual(report.files, walkProductSources(root));
    if (from === protocol && to === index) {
      assert.ok(report.cycles.some((route) => route.length === 3 && route[0] === route[2] &&
        route.includes(index) && route.includes(protocol)), JSON.stringify(report.cycles));
    } else {
      assert.ok(report.violations.some(({ edge }) => edge?.from === from && edge.to === to),
        JSON.stringify(report.violations));
    }
    clean(root);
    t.diagnostic(`${from} — ${source} — отказ и восстановление подтверждены`);
  }
  clean(repoRoot);
});

test("WA-02", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-simulation-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeTwinModuleSandbox(root);
  mkdirSync(path.join(root, "src/workers"));
  writeFileSync(path.join(root, "src/workers/index.js"), 'import "./local.js";\n');
  writeFileSync(path.join(root, "src/workers/local.js"), 'export const side = "workers";\n');
  mkdirSync(path.join(root, "src/application"));
  const entry = "src/application/simulation-worker.js";
  const libraries = ["workers", "catalog", "engine"];
  const allowed = libraries.map((name) => 'import "../' + name + '/index.js";\n').join("");
  writeFileSync(path.join(root, entry), allowed);

  function clean(directory) {
    const report = analyzeImportGraph({ root: directory });
    assert.deepEqual(report.files, walkProductSources(directory));
    assert.ok(report.files.includes(entry), "нет SimulationWorker в графе");
    assert.equal(report.status, "PASS", report.reason);
    assert.equal(report.ok, true, JSON.stringify(report.violations));
    for (const name of libraries) assert.ok(report.files.includes("src/" + name + "/index.js"));
  }

  clean(root);
  for (const name of libraries) {
    const local = "src/" + name + "/local.js";
    const hidden = "../" + name + "/local.js";
    for (const [from, source, to] of [
      [entry, allowed.replace(name + "/index.js", name + "/local.js"), local],
      [local, 'import "../application/simulation-worker.js";', entry],
      [entry, allowed + 'export { side } from "' + hidden + '";', local],
      [entry, allowed + 'import("' + hidden + '");', local],
    ]) {
      const report = analyzeImportGraph({ root, overlayFiles: { [from]: source } });
      assert.equal(report.status, "FAIL", source);
      assert.equal(report.ok, false);
      assert.deepEqual(report.files, walkProductSources(root));
      const problem = report.violations.find(({ rule, edge }) =>
        rule && rule !== "no-import-cycle" && edge?.from === from && edge?.to === to);
      assert.ok(problem, JSON.stringify(report));
      clean(root);
      t.diagnostic([problem.rule, from, to, source.trim().split("\n").at(-1)].join(" "));
    }
  }
  const other = "src/application/other.js";
  writeFileSync(path.join(root, other), allowed);
  const report = analyzeImportGraph({ root });
  assert.equal(report.status, "FAIL");
  assert.equal(report.ok, false);
  assert.deepEqual(report.files, walkProductSources(root));
  assert.ok(report.reason?.includes(other) || report.violations.some(({ edge }) => edge?.from === other));
  rmSync(path.join(root, other));
  clean(root);
  clean(repoRoot);
});

test("WA-03", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-event-port-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeTwinModuleSandbox(root);
  mkdirSync(path.join(root, "src/workers"));
  writeFileSync(path.join(root, "src/workers/index.js"), 'import "./local.js";\nimport "./protocol.js";\n');
  writeFileSync(path.join(root, "src/workers/local.js"), 'export const side = "workers";\n');
  writeFileSync(path.join(root, "src/workers/protocol.js"), "export const version = 1;\n");
  mkdirSync(path.join(root, "src/application"));
  const entry = "src/application/event-port.js";
  const allowed = 'import "../workers/index.js";\n';
  writeFileSync(path.join(root, entry), allowed);

  function cleanSandbox(directory) {
    const report = analyzeImportGraph({ root: directory });
    assert.deepEqual(report.files, walkProductSources(directory));
    assert.ok(report.files.includes(entry), "нет event-port в графе");
    assert.equal(report.status, "PASS", report.reason);
    assert.equal(report.ok, true, JSON.stringify(report.violations));
    assert.ok(report.files.includes("src/workers/index.js"));
  }

  cleanSandbox(root);
  for (const [from, source, to] of [
    [entry, allowed.replace("index.js", "protocol.js"), "src/workers/protocol.js"],
    [entry, allowed + 'import "../engine/index.js";\n', "src/engine/index.js"],
    ["src/workers/local.js", 'import "../application/event-port.js";\nexport const side = "workers";\n', entry],
    ["src/workers/protocol.js", 'import "./index.js";\nexport const version = 1;\n', "src/workers/index.js"],
  ]) {
    const report = analyzeImportGraph({ root, overlayFiles: { [from]: source } });
    assert.equal(report.status, "FAIL", source);
    assert.equal(report.ok, false);
    assert.deepEqual(report.files, walkProductSources(root));
    const problem = from === "src/workers/protocol.js"
      ? report.violations.find(({ rule, chain }) => rule === "no-import-cycle" &&
        chain.length === 3 && chain[0] === chain[2] && chain.includes(from) && chain.includes(to))
      : report.violations.find(({ rule, edge }) =>
        rule && rule !== "no-import-cycle" && edge?.from === from && edge?.to === to);
    assert.ok(problem, JSON.stringify(report));
    t.diagnostic([problem.rule, from, to].join(" "));
    cleanSandbox(root);
  }

  const other = "src/application/other.js";
  writeFileSync(path.join(root, other), allowed);
  const foreign = analyzeImportGraph({ root });
  assert.equal(foreign.status, "FAIL");
  assert.equal(foreign.ok, false);
  assert.deepEqual(foreign.files, walkProductSources(root));
  assert.ok(foreign.reason?.includes(other) ||
    foreign.violations.some(({ edge }) => edge?.from === other));
  rmSync(path.join(root, other));

  cleanSandbox(root);
  cleanSandbox(repoRoot);
});
test("AA-01", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-analyzer-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeTripleModuleSandbox(root);
  const analyzer = "src/analyzer/index.js";
  const parser = "src/analyzer/configuration.js";
  const workers = "src/workers/index.js";
  const allowed = 'import "./configuration.js";\nimport "../engine/index.js";\nimport "../catalog/index.js";\n';
  mkdirSync(path.join(root, "src/analyzer"));
  mkdirSync(path.join(root, "src/workers"));
  writeFileSync(path.join(root, analyzer), allowed);
  writeFileSync(path.join(root, parser), "export const parser = true;\n");
  writeFileSync(path.join(root, workers), "export const worker = true;\n");

  function clean(directory) {
    const report = analyzeImportGraph({ root: directory });
    assert.deepEqual(report.files, walkProductSources(directory));
    assert.ok(report.files.includes(analyzer));
    assert.equal(report.status, "PASS", report.reason ?? JSON.stringify(report.violations));
    assert.equal(report.ok, true);
  }

  const probes = [
    [parser, 'import "../engine/local.js";', "src/engine/local.js"],
    [parser, 'import "../catalog/local.js";', "src/catalog/local.js"],
    [parser, 'export { createProject } from "../project/index.js";', "src/project/index.js"],
    [parser, 'export const load = () => import("../workers/index.js");', workers],
    ["src/engine/local.js", 'import "../analyzer/index.js";', analyzer],
    ["src/catalog/local.js", 'import "../analyzer/index.js";', analyzer],
    [parser, 'import "./index.js";', analyzer],
  ];
  // Отдельно доказываем чувствительность оракула до появления разрешающей политики.
  function defect(report, from, to) {
    assert.equal(report.status, "FAIL");
    assert.equal(report.ok, false);
    if (from === parser && to === analyzer) {
      assert.ok(report.cycles.some((cycle) => cycle.length === 3 && cycle[0] === cycle[2] &&
        cycle.includes(parser) && cycle.includes(analyzer)), JSON.stringify(report.cycles));
    } else {
      assert.ok(report.violations.some(({ rule, edge }) => rule !== "no-import-cycle" &&
        edge?.from === from && edge?.to === to), JSON.stringify(report.violations));
    }
  }

  for (const [from, , to] of probes) {
    const correct = { status: "FAIL", ok: false, violations: [{ rule: "forbidden", edge: { from, to } }],
      cycles: [[analyzer, parser, analyzer]] };
    defect(correct, from, to);
    const wrong = { ...correct, violations: [{ rule: "forbidden", edge: { from, to: workers + ".missing" } }],
      cycles: [[analyzer, parser, workers]] };
    assert.throws(() => defect(wrong, from, to), { code: "ERR_ASSERTION" });
  }

  clean(root);
  for (const [from, source, to] of probes) {
    const original = readFileSync(path.join(root, from), "utf8");
    const report = analyzeImportGraph({ root, overlayFiles: { [from]: original + source } });
    assert.deepEqual(report.files, walkProductSources(root));
    defect(report, from, to);
    clean(root);
    t.diagnostic(from + " → " + to + " — отказ и восстановление");
  }
  clean(repoRoot);
});

test("EA-01", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-event-worker-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeTwinModuleSandbox(root);
  mkdirSync(path.join(root, "src/workers"));
  writeFileSync(path.join(root, "src/workers/index.js"), 'import "./local.js";\n');
  writeFileSync(path.join(root, "src/workers/local.js"), 'export const side = "workers";\n');
  mkdirSync(path.join(root, "src/application"));
  const entry = "src/application/event-worker.js";
  const allowed = 'import "../engine/index.js";\nimport "../workers/index.js";\n';
  const loader = [
    "async function loadGuest(bytes) {",
    '  const blob = new Blob([bytes], { type: "text/javascript" });',
    "  const url = URL.createObjectURL(blob);",
    "  try {",
    "    return await import(url);",
    "  } finally {",
    "    URL.revokeObjectURL(url);",
    "  }",
    "}",
    "",
  ].join("\n");
  const valid = allowed + loader;
  const write = (source) => writeFileSync(path.join(root, entry), source);

  function accept(directory) {
    const report = analyzeImportGraph({ root: directory });
    assert.deepEqual(report.files, walkProductSources(directory));
    for (const file of [entry, "src/engine/index.js", "src/workers/index.js"]) {
      assert.ok(report.files.includes(file), file);
    }
    assert.equal(report.status, "PASS", "Разрешённые публичные импорты EventWorker — " +
      (report.reason ?? JSON.stringify(report.violations)));
    assert.equal(report.ok, true);
    assert.deepEqual(report.violations, []);
  }

  // До появления политики требуется RED уже здесь, на статических разрешённых связях.
  write(allowed);
  accept(root);
  write(valid);
  accept(root);
  function reject(from, source, to, rule, baseline = valid) {
    write(baseline);
    accept(root);
    const report = analyzeImportGraph({ root, overlayFiles: { [from]: source } });
    assert.equal(report.status, "FAIL", source);
    assert.equal(report.ok, false);
    assert.deepEqual(report.files, walkProductSources(root));
    assert.ok(report.violations.some((item) =>
      item.rule === rule && item.edge?.from === from && item.edge?.to === to),
    JSON.stringify({ from, to, rule, report }));
    t.diagnostic([rule, from, to].join(" "));
    accept(root);
  }

  for (const [source, to] of [
    ['import "../engine/local.js";', "src/engine/local.js"],
    ['import "../workers/local.js";', "src/workers/local.js"],
    ['import "../catalog/index.js";', "src/catalog/index.js"],
    ['export * from "../catalog/index.js";', "src/catalog/index.js"],
    ['import("../../test/fixtures/engine-events/station.mjs");', "test/fixtures/engine-events/station.mjs"],
  ]) reject(entry, valid + source, to, "event-worker-forbidden-import");
  reject("src/engine/local.js", 'import "../application/event-worker.js";', entry,
    "engine-forbidden-unknown-root");

  const dynamicRule = "event-worker-forbidden-dynamic-computed";
  for (const argument of ["request.url", "foreignUrl", "choose(bytes)"]) {
    const expression = "import(" + argument + ")";
    const declarations = 'const foreignUrl = "https://foreign.invalid/worker.js";\n';
    reject(entry, declarations + valid.replace("import(url)", expression), expression, dynamicRule,
      declarations + valid);
  }
  reject(entry, valid.replace("return await import(url);", "await import(url);\n    return await import(url);"),
    "import(url)", dynamicRule);
  // Workers нормализует любое вычисляемое ребро в import(name).
  reject("src/workers/local.js", loader, "import(name)", "workers-forbidden-dynamic-computed", allowed);
  write(valid);
  const other = "src/application/other.js";
  writeFileSync(path.join(root, other), allowed);
  const foreign = analyzeImportGraph({ root });
  assert.equal(foreign.status, "FAIL");
  assert.equal(foreign.ok, false);
  assert.deepEqual(foreign.files, walkProductSources(root));
  assert.ok(foreign.reason?.includes("политика V2 не определена для модулей " + other) ||
    foreign.violations.some(({ rule, edge }) => rule && edge?.from === other &&
      edge.to === "src/engine/index.js"), JSON.stringify(foreign));
  rmSync(path.join(root, other));
  accept(root);
  accept(repoRoot);
});

test("EA-02", async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-simulation-event-port-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeTwinModuleSandbox(root);
  mkdirSync(path.join(root, "src/workers"));
  writeFileSync(path.join(root, "src/workers/index.js"), 'export const side = "workers";\n');
  mkdirSync(path.join(root, "src/application"));

  const simulation = "src/application/simulation-worker.js";
  const eventPort = "src/application/event-port.js";
  const eventWorker = "src/application/event-worker.js";
  const normalModule = "src/catalog/local.js";
  const allowedSimulation = [
    'import "../workers/index.js";',
    'import "../catalog/index.js";',
    'import "../engine/index.js";',
    'import "./event-port.js";',
  ].join("\n");
  const portSource = 'import "../workers/index.js";\n';
  writeFileSync(path.join(root, simulation), allowedSimulation);
  writeFileSync(path.join(root, eventPort), portSource);
  writeFileSync(path.join(root, eventWorker), 'import "../engine/index.js";\n');

  function analyze(overlayFiles = {}) {
    const report = analyzeImportGraph({ root, overlayFiles });
    assert.deepEqual(report.files, walkProductSources(root));
    return report;
  }

  function assertActualEdge(directory, overlayFiles = {}) {
    const source = overlayFiles[simulation] ?? readFileSync(path.join(directory, simulation), "utf8");
    const parsed = spawnSync(process.execPath, [
      "--experimental-vm-modules", "--input-type=module", "-e",
      `import { readFileSync } from "node:fs";
       import { SourceTextModule } from "node:vm";
       const module = new SourceTextModule(readFileSync(0, "utf8"));
       const specifiers = module.moduleRequests?.map(({ specifier }) => specifier) ?? module.dependencySpecifiers;
       process.stdout.write(JSON.stringify(specifiers));`,
    ], { input: source, encoding: "utf8" });
    assert.equal(parsed.status, 0, parsed.error?.message ?? parsed.stderr);
    const targets = JSON.parse(parsed.stdout).filter((specifier) => /^\.\.?\//.test(specifier))
      .map((specifier) => path.resolve(directory, path.dirname(simulation), specifier));
    assert.ok(targets.includes(path.join(directory, eventPort)), "нет статического импорта SimulationWorker → EventPort");

    const report = analyzeImportGraph({ root: directory, overlayFiles: {
      ...overlayFiles,
      [eventPort]: 'import "./simulation-worker.js";\n',
    } });
    assertViolation(report, {
      rule: "no-import-cycle",
      edge: { from: eventPort, to: simulation },
      chain: [eventPort, simulation, eventPort],
    });
  }

  await t.test("граф различает импорт, комментарии, строку и отсутствие импорта", () => {
    assertActualEdge(root);
    for (const replacement of [
      "", '// import "./event-port.js";', '/* import "./event-port.js"; */',
      "const text = 'import \"./event-port.js\";';",
      'const template = `import "./event-port.js";`;',
    ]) {
      const source = allowedSimulation.replace('import "./event-port.js";', replacement);
      assert.throws(() => assertActualEdge(root, { [simulation]: source }),
        { code: "ERR_ASSERTION", message: /нет статического импорта SimulationWorker/ });
    }
  });

  await t.test("запрещён обратный цикл", () => {
    const report = analyze({ [eventPort]: portSource + 'import "./simulation-worker.js";\n' });
    assert.equal(report.status, "FAIL");
    assertViolation(report, {
      rule: "no-import-cycle",
      edge: { from: eventPort, to: simulation },
      chain: [eventPort, simulation, eventPort],
    });
  });

  await t.test("запрещён прямой импорт EventWorker", () => {
    const report = analyze({
      [simulation]: allowedSimulation.replace("./event-port.js", "./event-worker.js"),
    });
    assert.equal(report.status, "FAIL");
    assertViolation(report, {
      rule: "simulation-forbidden-import", edge: { from: simulation, to: eventWorker },
    });
  });

  await t.test("обычный модуль и страница не получают EventPort", () => {
    const report = analyze({ [normalModule]: 'import "../application/event-port.js";\n' });
    assert.equal(report.status, "FAIL");
    assertViolation(report, {
      rule: "catalog-forbidden-unknown-root", edge: { from: normalModule, to: eventPort },
    });
    const page = "pages/ea02/entry.js";
    mkdirSync(path.join(root, "pages/ea02"), { recursive: true });
    writeFileSync(path.join(root, page), 'import "../../src/application/event-port.js";\n');
    try {
      const pageReport = analyzeImportGraph({ root });
      assert.ok(pageReport.files.includes(page));
      // Реальный анализатор отклоняет модули страниц ещё до разбора их импортов.
      assert.equal(pageReport.status, "FAIL");
      assert.equal(pageReport.reason, "продуктовый граф: политика V2 не определена для модулей " + page);
    } finally {
      rmSync(path.join(root, page));
    }
  });

  await t.test("разрешено ребро SimulationWorker → EventPort", () => {
    const report = analyze();
    assert.equal(report.status, "PASS", JSON.stringify(report.violations));
    assert.ok(report.files.includes(simulation) && report.files.includes(eventPort));
  });

  await t.test("штатный граф содержит разрешённое ребро", () => {
    const report = analyzeImportGraph({ root: repoRoot });
    assert.deepEqual(report.files, walkProductSources(repoRoot));
    assert.equal(report.status, "PASS", report.reason);
    assertActualEdge(repoRoot);
  });
});
