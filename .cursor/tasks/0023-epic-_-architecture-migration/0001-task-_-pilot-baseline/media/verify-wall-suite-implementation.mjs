#!/usr/bin/env node
/** BASE-02.07 IMPLEMENTATION: после --retargeted-run=1, без изменения TESTS verify/validator. */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../../..");
const MANIFEST = "0600-tests-manifest.json";
const SERIES = "wall-time-isolated-series.json";
const TARGETED_VALIDATOR = "validate-wall-targeted-series.mjs";

function fileHash(absPath) {
  return createHash("sha256").update(readFileSync(absPath)).digest("hex");
}

function resolveLogPath(logPath) {
  if (!logPath) return "";
  if (existsSync(logPath)) return logPath;
  const marker = "isolated-snapshot/tree/";
  const idx = logPath.indexOf(marker);
  if (idx >= 0) {
    const candidate = path.join(here, ...logPath.slice(idx).split("/"));
    if (existsSync(candidate)) return candidate;
  }
  return logPath;
}

const failures = [];
const manifest = JSON.parse(readFileSync(path.join(here, MANIFEST), "utf8"));
const series = JSON.parse(readFileSync(path.join(here, SERIES), "utf8"));

const validator = spawnSync("node", [path.join(here, TARGETED_VALIDATOR)], { encoding: "utf8" });
let validatorJson = null;
try {
  validatorJson = JSON.parse(validator.stdout.trim().split("\n").pop());
} catch {
  failures.push("validate-wall-targeted-series: не распознан JSON");
}
if ((validator.status ?? 1) !== 0) failures.push("validate-wall-targeted-series: exit ≠ 0");
if (!validatorJson?.pass) failures.push("validate-wall-targeted-series: pass !== true");
if (!validatorJson?.run1Ok) failures.push("validate-wall-targeted-series: run1Ok !== true");
if (!validatorJson?.fullSeriesLogsOk) failures.push("validate-wall-targeted-series: fullSeriesLogsOk !== true");

const preservedFromTests = [
  "…/targeted-run2.log",
  "…/targeted-run3.log",
  "…/test-full-run1.log",
  "…/test-full-run2.log",
  "…/test-full-run3.log",
].map((suffix) => Object.keys(manifest.files).find((k) => k.endsWith(suffix.replace("…/", "")))).filter(Boolean);

const preservedHashes = {};
for (const key of preservedFromTests) {
  const abs = path.join(repoRoot, key);
  if (!existsSync(abs)) {
    failures.push(`сохранённый лог отсутствует: ${key}`);
    continue;
  }
  const h = fileHash(abs);
  preservedHashes[key] = h;
  if (manifest.files[key] !== h) {
    failures.push(`лог изменён без пересъёмки: ${key}`);
  }
}

const run1Key = Object.keys(manifest.files).find((k) => k.endsWith("targeted-run1.log"));
const run1Abs = run1Key ? path.join(repoRoot, run1Key) : "";
const run1HashBefore = run1Key ? manifest.files[run1Key] : null;
const run1HashAfter = run1Abs && existsSync(run1Abs) ? fileHash(run1Abs) : null;
if (!run1HashAfter) failures.push("targeted-run1.log отсутствует");
else if (run1HashAfter === run1HashBefore) failures.push("targeted-run1.log не обновился после retarget");

const run1Row = series.targetedSeries?.find((r) => r.run === 1);
if (run1Row?.integrity !== "ok") failures.push(`targeted run 1 integrity: ${run1Row?.integrity}`);
if (run1Row?.source !== "isolated-copy-retarget") failures.push(`targeted run 1 source: ${run1Row?.source}`);
if (series.runTelemetry?.retargetedRun !== 1) failures.push("runTelemetry.retargetedRun !== 1");
if (!run1Row?.intervalStartedAt || !run1Row?.intervalEndedAt) {
  failures.push("targeted run 1: нет intervalStartedAt/intervalEndedAt");
}

for (const row of [...(series.fullSeries ?? []), ...(series.targetedSeries ?? [])]) {
  if (row.exitCode !== 0) failures.push(`run ${row.run}: exitCode ${row.exitCode}`);
  if ((row.chromiumDockerInvocations ?? 0) !== 1) {
    failures.push(`run ${row.run}: chromiumDockerInvocations ≠ 1`);
  }
}

const red = {
  detectsIntactRun1: validatorJson?.run1Ok === true,
  detectsPreservedRun2Hash: preservedFromTests[0] && preservedHashes[preservedFromTests[0]] === manifest.files[preservedFromTests[0]],
  detectsRun1HashRotated: run1HashAfter !== run1HashBefore,
  detectsRetargetTelemetry: series.runTelemetry?.retargetedRun === 1,
};
const redOk = Object.values(red).every(Boolean);
if (!redOk) failures.push(`RED implementation: ${JSON.stringify(red)}`);

const implementationGreen = failures.length === 0;

writeFileSync(
  path.join(here, "verify-wall-suite-implementation.json"),
  `${JSON.stringify({
    capturedAt: new Date().toISOString(),
    criterion: "BASE-02.07",
    implementationGreen,
    redOk,
    red,
    validator: validatorJson,
    preservedLogHashes: preservedHashes,
    targetedRun1: { hashBefore: run1HashBefore, hashAfter: run1HashAfter },
    testsManifestSha256: "09b025c7f8e4e420664cfa7ca1eb308460c734d318f03ec5174d2f9289cd0246",
    note: "verify-wall-suite-timing.mjs на IMPLEMENTATION намеренно не GREEN (RED detectsDamagedRun1); этот скрипт — зачёт IMPLEMENTATION.",
    failures,
  }, null, 2)}\n`,
);

console.log(JSON.stringify({ implementationGreen, redOk, failures: failures.length }));
process.exit(implementationGreen ? 0 : 1);