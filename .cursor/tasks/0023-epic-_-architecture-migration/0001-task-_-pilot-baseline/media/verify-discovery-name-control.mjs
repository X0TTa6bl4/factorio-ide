#!/usr/bin/env node
/** BASE-01.02: registry↔executable, static delta, file+title, дубль, пропуск имени. */

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  assignExecutablePasses,
  duplicateTitleCoverage,
  detectsDuplicateTitleGap,
  executablePassTitles,
  hashIsolatedSnapshotRegistry,
  loadDiscoveryAlignmentInputs,
  multisetAlignsForNonTemplates,
  registryCaseTitles,
  unexplainedExecutableGaps,
  unexplainedStaticOnlyTitles,
} from "./discovery-alignment.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const {
  runtimeOnlyTitles,
  registry,
  executable,
  deltaExplain,
  reproIsolated,
} = loadDiscoveryAlignmentInputs(here);

const passes = executablePassTitles(executable);
const registryTitles = registryCaseTitles(registry);
if (passes.length < 2 || registryTitles.length < 2) {
  console.error("Недостаточно строк для контроля");
  process.exit(2);
}

const { assignments, consumedPassCount, totalPassCount } = assignExecutablePasses(registry, executable.testFull.rows);
const assignmentComplete = consumedPassCount === totalPassCount;

const staticGaps = unexplainedStaticOnlyTitles(deltaExplain);
const baselineGaps = unexplainedExecutableGaps(passes, registryTitles, runtimeOnlyTitles);
const multisetGaps = multisetAlignsForNonTemplates(registry, assignments);
const duplicateTitle = duplicateTitleCoverage(assignments);
const detectsDuplicateGap = detectsDuplicateTitleGap(assignments);

const reproMatch = reproIsolated.reproMatch === true;
const isolatedRegistryContentSha256 = hashIsolatedSnapshotRegistry(here);
const reproHashAligned = reproIsolated.discoveryContentSha256 === isolatedRegistryContentSha256;

const fullAligned =
  staticGaps.length === 0
  && baselineGaps.length === 0
  && multisetGaps.length === 0
  && assignmentComplete
  && duplicateTitle.aligned
  && reproMatch
  && reproHashAligned;

const omittedRegistryTitle = registryTitles.find((t) => passes.includes(t)) ?? registryTitles[0];
const registryPruned = registryTitles.filter((t) => t !== omittedRegistryTitle);
const gapsAfterRegistryOmit = unexplainedExecutableGaps(passes, registryPruned, runtimeOnlyTitles);
const detectsOmitted = gapsAfterRegistryOmit.length > baselineGaps.length;

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-01.02",
  passCount: passes.length,
  registryTitleCount: registryTitles.length,
  staticRawCaseCount: deltaExplain.staticRawCaseCount ?? registry.discovery?.rawCaseCountBeforeFilter,
  falsePositiveRegexTestCount: deltaExplain.falsePositiveRegexTestCount ?? registry.discovery?.falsePositiveRegexTestCount,
  balanceFormula: deltaExplain.balanceFormula,
  runtimeOnlyExplainedCount: runtimeOnlyTitles.length,
  unexplainedStaticOnlyCount: staticGaps.length,
  unexplainedStaticOnlySample: staticGaps.slice(0, 5),
  fullAligned,
  baselineGapCount: baselineGaps.length,
  baselineGapSample: baselineGaps.slice(0, 3),
  multisetGapCount: multisetGaps.length,
  multisetGapSample: multisetGaps.slice(0, 3),
  assignmentConsumed: consumedPassCount,
  assignmentTotal: totalPassCount,
  assignmentComplete,
  duplicateTitle,
  detectsDuplicateGap,
  omittedRegistryTitle,
  gapsAfterRegistryOmitCount: gapsAfterRegistryOmit.length,
  detectsOmitted,
  reproMatch,
  reproHashAligned,
  reproSource: "discovery-repro-isolated.json",
  isolatedDiscoveryContentSha256: reproIsolated.discoveryContentSha256,
  isolatedRegistryContentSha256,
};
writeFileSync(path.join(here, "verify-discovery-name-control.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify(out));

const pass = fullAligned && detectsOmitted && detectsDuplicateGap;
process.exit(pass ? 0 : 1);