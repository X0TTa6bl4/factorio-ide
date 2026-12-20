#!/usr/bin/env node
/** Синхронизация baseline-special-consumers.json с discovery-registry.json. */

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const registry = JSON.parse(readFileSync(path.join(here, "discovery-registry.json"), "utf8"));
const isoTree = path.join(here, "isolated-snapshot", "tree");

function walkMjs(directory) {
  const result = [];
  for (const entry of readdirSync(path.join(isoTree, directory), { withFileTypes: true })) {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...walkMjs(relative));
    else if (entry.name.endsWith(".mjs")) result.push(relative);
  }
  return result;
}

function scanInspectSectionsConsumers() {
  const needle = "inspectSectionsWorkCount";
  return walkMjs("test").filter((rel) => {
    const text = readFileSync(path.join(isoTree, rel), "utf8");
    return text.includes(needle);
  });
}

const plannerFiles = registry.files
  .filter((f) => f.hooks?.topologyPlanner)
  .map((f) => f.file);
const fastAnalysisFiles = registry.files
  .filter((f) => f.hooks?.fastAnalysisLocal)
  .map((f) => f.file);
const inspectWorkFiles = scanInspectSectionsConsumers();
const standFiles = new Set((registry.performanceStands ?? []).map((s) => s.file));
const timingStandDir = "test/browser/performance/editor-timing/";
const timingStandScripts = inspectWorkFiles.filter(
  (f) => f.startsWith(timingStandDir) && !f.endsWith(".test.mjs"),
);
const testInspectAssertions = inspectWorkFiles.filter((f) => !timingStandScripts.includes(f));
const unlistedInspectWork = timingStandScripts.filter((f) => !standFiles.has(f));

const payload = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-03.02",
  snapshotNote: "Генерация из discovery-registry.json + scan копии",
  performanceStands: registry.performanceStands,
  preloadAndHooks: [
    {
      file: "test/browser/playwright-test-setup.mjs",
      flags: registry.runner?.preloadFlags ?? [],
      owner: "0002",
      retirementRoute: "0002 явная регистрация Worker; 0011 снятие скрытого preload",
    },
    {
      file: "test/browser/fast-analysis-hooks.mjs",
      role: "fastAnalysisInitScript",
      owner: "0002/0009",
      retirementRoute: "0002 hooks; 0011 удаляет вытеснённый пилотный маршрут",
    },
  ],
  targetedRunner: {
    file: "dev/run-targeted-browser.mjs",
    listFile: "media/targeted-browser-list.txt",
    pathCount: 35,
    owner: "0002",
    retirementRoute: "0002 замена CLI; 0011 снимает подтверждённый дубль",
  },
  uiCatalog: {
    file: "ui/tests/check.mjs",
    owner: "0008",
    retirementRoute: "0008 переписывает каталог; 0011 снимает ui/tests/check.mjs",
    cases: registry.legacyOutsidePilot.find((l) => l.file === "ui/tests/check.mjs")?.cases ?? [],
  },
  topologyPlannerConsumers: plannerFiles,
  fastAnalysisLocalFiles: fastAnalysisFiles,
  fastAnalysisLocalCount: fastAnalysisFiles.length,
  selectorMarkerFileCount: registry.files.filter((f) => (f.selectorMarkers?.length ?? 0) > 0).length,
  inspectSectionsWorkConsumers: inspectWorkFiles,
  inspectSectionsWorkTimingStands: timingStandScripts,
  inspectSectionsWorkTestAssertions: testInspectAssertions,
  inspectSectionsWorkUnlisted: unlistedInspectWork,
  legacyOutsidePilot: registry.legacyOutsidePilot,
};

writeFileSync(path.join(here, "baseline-special-consumers.json"), `${JSON.stringify(payload, null, 2)}\n`);
if (unlistedInspectWork.length) {
  console.error("Неучтённые inspectSectionsWorkCount:", unlistedInspectWork);
  process.exit(1);
}
console.log(`special-consumers: stands=${registry.performanceStands.length} legacy=${registry.legacyOutsidePilot.length}`);