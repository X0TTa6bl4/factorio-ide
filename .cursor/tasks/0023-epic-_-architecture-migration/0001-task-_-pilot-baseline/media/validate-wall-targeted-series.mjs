#!/usr/bin/env node
/** BASE-02.07: минимальная валидация wall-серий без пересъёмки full/targeted на TESTS. */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const seriesPath = path.join(here, "wall-time-isolated-series.json");
const series = JSON.parse(readFileSync(seriesPath, "utf8"));

/** Пути в JSON часто с хоста; в Docker используем копию под media/. */
function resolveLogPath(logPath) {
  if (!logPath) return "";
  if (existsSync(logPath)) return logPath;
  const marker = "isolated-snapshot/tree/";
  const idx = logPath.indexOf(marker);
  if (idx >= 0) {
    const rel = logPath.slice(idx);
    const candidate = path.join(here, ...rel.split("/"));
    if (existsSync(candidate)) return candidate;
  }
  return logPath;
}

const run1 = series.targetedSeries?.find((r) => r.run === 1);
const defaultRun1 = path.join(
  here,
  "isolated-snapshot/tree/dev/artifacts/pilot-baseline-0023-runs/targeted-run1.log",
);
const log1Path = resolveLogPath(run1?.logPath ?? defaultRun1);

function validateLogFile(absPath, expectedPass) {
  if (!existsSync(absPath)) return { ok: false, reason: "log-missing", lineCount: 0, hasPassSummary: false };
  const text = readFileSync(absPath, "utf8");
  const lines = text.split("\n").filter((l) => l.trim().length > 0);
  const hasPassSummary = new RegExp(`#\\s*pass\\s+${expectedPass}\\b`, "u").test(text)
    || new RegExp(`ℹ\\s+pass\\s+${expectedPass}\\b`, "u").test(text)
    || new RegExp(`\\bpass\\s+${expectedPass}\\b`, "u").test(text);
  return { ok: lines.length > 5 && hasPassSummary, reason: lines.length <= 5 ? "log-truncated" : (hasPassSummary ? "ok" : "no-pass-summary"), lineCount: lines.length, hasPassSummary };
}

const run2Path = resolveLogPath(series.targetedSeries?.[1]?.logPath ?? "");
const run3Path = resolveLogPath(series.targetedSeries?.[2]?.logPath ?? "");
const run1Check = validateLogFile(log1Path, 161);
const run2Check = run2Path && existsSync(run2Path) ? validateLogFile(run2Path, 161) : { ok: false, reason: "log-missing" };
const run3Check = run3Path && existsSync(run3Path) ? validateLogFile(run3Path, 161) : { ok: false, reason: "log-missing" };

const fullChecks = (series.fullSeries ?? []).map((row) => {
  const logPath = resolveLogPath(row.logPath);
  const check = logPath && existsSync(logPath) ? validateLogFile(logPath, 1160) : { ok: false, reason: "log-missing" };
  return { run: row.run, ...check };
});
const fullSeriesLogsOk = fullChecks.length === 3 && fullChecks.every((c) => c.ok === true);

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-02.07",
  targetedRun1: {
    integrityMarkedDamaged: run1?.integrity === "damaged",
    logValidation: run1Check,
    reshootDeferredTo: "IMPLEMENTATION",
    note: "TESTS не переснимают full 3×; targeted run 1 подтверждён как повреждённый логом.",
  },
  targetedRun2: run2Check,
  targetedRun3: run3Check,
  fullSeriesLogValidation: fullChecks,
  fullSeriesUnchanged: (series.fullSeries ?? []).length === 3,
  fullSeriesLogsOk,
};

const run1Ok = run1Check.ok === true;
const run1DamagedLegacy = run1?.integrity === "damaged" && run1Check.ok === false;
const pass = fullSeriesLogsOk
  && run2Check.ok === true
  && run3Check.ok === true
  && (run1Ok || run1DamagedLegacy);

writeFileSync(path.join(here, "validate-wall-targeted-series.json"), `${JSON.stringify({ ...out, pass, run1Ok }, null, 2)}\n`);
console.log(JSON.stringify({ ...out, pass, run1Ok }));
process.exit(pass ? 0 : 1);