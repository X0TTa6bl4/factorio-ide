/**
 * Пробы I-REEXPORT: namespace-реэкспорт в политике импортов V2.
 * Запуск только внутри Docker: node этот файл.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeImportGraph } from "../../../../../../../dev/architecture-import-boundaries.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../../../../");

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

function summarize(report) {
  return {
    status: report.status,
    ok: report.ok,
    reason: report.reason ?? null,
    files: report.files ?? [],
    violations: report.violations ?? [],
    cycles: report.cycles ?? [],
  };
}

function edgeHit(report, from, to) {
  return (report.violations ?? []).some((item) => item.edge?.from === from && item.edge?.to === to);
}

function closedCycle(report) {
  const route = report.cycles?.[0];
  return Boolean(route?.length && route[0] === route[route.length - 1]);
}

const root = mkdtempSync(path.join(tmpdir(), "f-logic-i-reexport-"));
try {
  writeTwinModuleSandbox(root);

  const probes = [];

  const cross = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/catalog/local.js": 'export * as engine from "../engine/index.js";\n',
    },
  });
  probes.push({
    id: "I-REEXPORT-1",
    title: 'overlay src/catalog/local.js = export * as engine from "../engine/index.js"',
    expect: "FAIL с ребром src/catalog/local.js → src/engine/index.js",
    pass:
      cross.ok === false &&
      cross.status === "FAIL" &&
      edgeHit(cross, "src/catalog/local.js", "src/engine/index.js"),
    report: summarize(cross),
  });

  const missing = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/catalog/local.js": 'export * as missing from "./missing-module.js";\n',
    },
  });
  probes.push({
    id: "I-REEXPORT-2",
    title: 'overlay export * as missing from "./missing-module.js"',
    expect: "FAIL с ребром src/catalog/local.js → src/catalog/missing-module.js",
    pass:
      missing.ok === false &&
      missing.status === "FAIL" &&
      edgeHit(missing, "src/catalog/local.js", "src/catalog/missing-module.js"),
    report: summarize(missing),
  });

  writeFileSync(
    path.join(root, "src/catalog/index.js"),
    'export * as local from "./local.js";\n',
  );
  writeFileSync(
    path.join(root, "src/catalog/local.js"),
    'export * as index from "./index.js";\n',
  );
  const cycle = analyzeImportGraph({ root });
  probes.push({
    id: "I-REEXPORT-3",
    title: "взаимный export * as между src/catalog/index.js и src/catalog/local.js",
    expect: "FAIL с замкнутым циклом в cycles",
    pass: cycle.ok === false && cycle.status === "FAIL" && closedCycle(cycle),
    report: summarize(cycle),
  });

  writeTwinModuleSandbox(root);

  const controls = [];

  const starFrom = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/catalog/local.js": 'export * from "../engine/index.js";\n',
    },
  });
  controls.push({
    id: "control-export-star-from",
    pass:
      starFrom.ok === false &&
      edgeHit(starFrom, "src/catalog/local.js", "src/engine/index.js"),
    report: summarize(starFrom),
  });

  const namedFrom = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/catalog/local.js": 'export { ok } from "../engine/index.js";\n',
    },
  });
  controls.push({
    id: "control-export-named-from",
    pass:
      namedFrom.ok === false &&
      (namedFrom.violations ?? []).some(
        (item) => item.edge?.from === "src/catalog/local.js" && item.edge?.to?.includes("engine"),
      ),
    report: summarize(namedFrom),
  });

  const plainImport = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/catalog/local.js": "import '../engine/index.js';\nexport const side = 'catalog';\n",
    },
  });
  controls.push({
    id: "control-import",
    pass:
      plainImport.ok === false &&
      edgeHit(plainImport, "src/catalog/local.js", "src/engine/index.js"),
    report: summarize(plainImport),
  });

  const dynamicLiteral = analyzeImportGraph({
    root,
    overlayFiles: {
      "src/catalog/local.js": 'export const side = import("../engine/index.js");\n',
    },
  });
  controls.push({
    id: "control-import-literal",
    pass:
      dynamicLiteral.ok === false &&
      edgeHit(dynamicLiteral, "src/catalog/local.js", "src/engine/index.js"),
    report: summarize(dynamicLiteral),
  });

  writeFileSync(path.join(root, "src/catalog/index.js"), 'export * from "./local.js";\n');
  writeFileSync(path.join(root, "src/catalog/local.js"), 'export * from "./index.js";\n');
  const starCycle = analyzeImportGraph({ root });
  controls.push({
    id: "control-export-star-from-cycle",
    pass: starCycle.ok === false && closedCycle(starCycle),
    report: summarize(starCycle),
  });

  writeTwinModuleSandbox(root);
  const clean = analyzeImportGraph({ root });
  controls.push({
    id: "control-clean-sandbox",
    pass: clean.status === "PASS" && clean.ok === true,
    report: summarize(clean),
  });

  const real = analyzeImportGraph({ root: repoRoot });
  controls.push({
    id: "control-real-repo",
    pass:
      real.status === "PASS" &&
      real.ok === true &&
      Array.isArray(real.files) &&
      real.files.includes("src/catalog/profile.js"),
    report: summarize(real),
  });

  const emptyRoot = mkdtempSync(path.join(tmpdir(), "f-logic-i-reexport-empty-"));
  try {
    const empty = analyzeImportGraph({ root: emptyRoot });
    controls.push({
      id: "control-not-applicable",
      pass: empty.status === "NOT_APPLICABLE" && empty.ok === false,
      report: summarize(empty),
    });
  } finally {
    rmSync(emptyRoot, { recursive: true, force: true });
  }

  const pilot = analyzeImportGraph({ root: repoRoot, scope: "pilot" });
  controls.push({
    id: "control-pilot",
    pass: pilot.ok === false && pilot.status === "FAIL" && /pilot/.test(pilot.reason ?? ""),
    report: summarize(pilot),
  });

  const allProbesFailClosed = probes.every((item) => item.pass);
  const allControlsHold = controls.every((item) => item.pass);

  const output = {
    probes,
    controls,
    allProbesFailClosed,
    allControlsHold,
  };
  console.log(JSON.stringify(output, null, 2));
  if (!allProbesFailClosed || !allControlsHold) process.exitCode = 1;
} finally {
  rmSync(root, { recursive: true, force: true });
}
