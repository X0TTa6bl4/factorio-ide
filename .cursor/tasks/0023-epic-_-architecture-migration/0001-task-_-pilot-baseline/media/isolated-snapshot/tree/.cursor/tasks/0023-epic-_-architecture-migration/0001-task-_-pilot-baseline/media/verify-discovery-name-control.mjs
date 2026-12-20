#!/usr/bin/env node
/** BASE-01.02 контроль: полная сверка registry↔executable + детектор пропуска одного имени. */

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  executablePassTitles,
  loadDiscoveryAlignmentInputs,
  registryCaseTitles,
  unexplainedExecutableGaps,
} from "./discovery-alignment.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const { runtimeOnlyTitles, registry, executable, repro } = loadDiscoveryAlignmentInputs(here);

const passes = executablePassTitles(executable);
const registryTitles = registryCaseTitles(registry);
if (passes.length < 2 || registryTitles.length < 2) {
  console.error("Недостаточно строк для контроля");
  process.exit(2);
}

const baselineGaps = unexplainedExecutableGaps(passes, registryTitles, runtimeOnlyTitles);
const fullAligned = baselineGaps.length === 0 && repro.reproMatch === true;

const omittedRegistryTitle = registryTitles.find((t) => passes.includes(t)) ?? registryTitles[0];
const registryPruned = registryTitles.filter((t) => t !== omittedRegistryTitle);
const gapsAfterRegistryOmit = unexplainedExecutableGaps(passes, registryPruned, runtimeOnlyTitles);
const detectsOmitted = gapsAfterRegistryOmit.length > baselineGaps.length;

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-01.02",
  passCount: passes.length,
  registryTitleCount: registryTitles.length,
  runtimeOnlyExplainedCount: runtimeOnlyTitles.length,
  fullAligned,
  baselineGapCount: baselineGaps.length,
  baselineGapSample: baselineGaps.slice(0, 3),
  omittedRegistryTitle,
  gapsAfterRegistryOmitCount: gapsAfterRegistryOmit.length,
  detectsOmitted,
  reproMatch: repro.reproMatch,
};
const reportPath = path.join(here, "verify-discovery-name-control.json");
writeFileSync(reportPath, `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify(out));

const pass = fullAligned && detectsOmitted;
process.exit(pass ? 0 : 1);