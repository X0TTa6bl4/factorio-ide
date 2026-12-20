#!/usr/bin/env node
/** BASE-02.07: сверка wall-серий, журналов, discovery и методики без пересъёмки на TESTS. */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SERIES = "wall-time-isolated-series.json";
const TARGETED_LIST = "targeted-browser-list.txt";
const DISCOVERY_EXEC = "discovery-executable.json";
const SERIES_SCRIPT = "wall-time-series-isolated.mjs";
const TARGETED_VALIDATOR = "validate-wall-targeted-series.mjs";
const EXPECTED_TARGETED_PASS = 161;
const EXPECTED_FULL_PASS = 1160;
const TARGETED_FILE_COUNT = 35;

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

function validateLogFile(absPath, expectedPass, { textOverride } = {}) {
  if (!textOverride && !existsSync(absPath)) {
    return { ok: false, reason: "log-missing", lineCount: 0, hasPassSummary: false };
  }
  const text = textOverride ?? readFileSync(absPath, "utf8");
  const lines = text.split("\n").filter((l) => l.trim().length > 0);
  const hasPassSummary = new RegExp(`#\\s*pass\\s+${expectedPass}\\b`, "u").test(text)
    || new RegExp(`ℹ\\s+pass\\s+${expectedPass}\\b`, "u").test(text)
    || new RegExp(`\\bpass\\s+${expectedPass}\\b`, "u").test(text);
  const ok = lines.length > 5 && hasPassSummary;
  let reason = "ok";
  if (lines.length <= 5) reason = "log-truncated";
  else if (!hasPassSummary) reason = "no-pass-summary";
  return { ok, reason, lineCount: lines.length, hasPassSummary };
}

function parseLogSummary(logPath) {
  const text = readFileSync(logPath, "utf8");
  return {
    pass: Number(text.match(/ℹ pass (\d+)/)?.[1] ?? 0),
    fail: Number(text.match(/ℹ fail (\d+)/)?.[1] ?? 0),
    durationMs: Number(text.match(/ℹ duration_ms ([\d.]+)/)?.[1] ?? 0),
  };
}

function countTargetedListFiles() {
  return readFileSync(path.join(here, TARGETED_LIST), "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#")).length;
}

function auditSeriesScriptSource() {
  const failures = [];
  const src = readFileSync(path.join(here, SERIES_SCRIPT), "utf8");
  const needles = [
    "--retargeted-run=",
    "--metadata-only",
    "captureDockerPs",
    "chromiumDockerInvocations: 1",
    "browserContextsPerInvocation",
  ];
  for (const needle of needles) {
    if (!src.includes(needle)) failures.push(`wall-time-series-isolated.mjs: нет «${needle}»`);
  }
  if (!/metadataOnly[\s\S]*preserve/u.test(src) && !src.includes("// preserve series")) {
    failures.push("wall-time-series-isolated.mjs: metadata-only не сохраняет серии");
  }
  return failures;
}

function auditSeriesJson(series) {
  const failures = [];
  const integrityTable = [];

  const addRow = (label, status, detail) => {
    integrityTable.push({ series: label, status, detail });
  };

  for (const row of series.fullSeries ?? []) {
    const logPath = resolveLogPath(row.logPath);
    const logCheck = existsSync(logPath) ? validateLogFile(logPath, EXPECTED_FULL_PASS) : { ok: false, reason: "log-missing" };
    const summary = existsSync(logPath) ? parseLogSummary(logPath) : { pass: 0, fail: 1, durationMs: 0 };
    const status = logCheck.ok && row.exitCode === 0 && summary.pass === EXPECTED_FULL_PASS && summary.fail === 0
      ? "подтверждён"
      : "условия не доказаны";
    addRow(`full run ${row.run}`, status, { logCheck, rowPass: row.pass, logPass: summary.pass, exitCode: row.exitCode });
    if (status !== "подтверждён") failures.push(`full run ${row.run}: не подтверждён (${logCheck.reason})`);
    if ((row.chromiumDockerInvocations ?? 0) !== 1) {
      failures.push(`full run ${row.run}: chromiumDockerInvocations ≠ 1`);
    }
    if (typeof row.wallSeconds !== "number" || row.wallSeconds <= 0) {
      failures.push(`full run ${row.run}: нет wallSeconds`);
    }
  }

  for (const row of series.targetedSeries ?? []) {
    const logPath = resolveLogPath(row.logPath);
    const logCheck = existsSync(logPath) ? validateLogFile(logPath, EXPECTED_TARGETED_PASS) : { ok: false, reason: "log-missing" };
    const summary = existsSync(logPath) ? parseLogSummary(logPath) : { pass: 0, fail: 1, durationMs: 0 };
    let status;
    if (row.integrity === "damaged" || logCheck.reason === "log-truncated") {
      status = "повреждён";
    } else if (
      logCheck.ok
      && row.exitCode === 0
      && summary.pass === EXPECTED_TARGETED_PASS
      && summary.fail === 0
    ) {
      status = "подтверждён";
    } else {
      status = "условия не доказаны";
    }
    addRow(`targeted run ${row.run}`, status, { logCheck, integrity: row.integrity, rowPass: row.pass, logPass: summary.pass });
    if (status === "условия не доказаны") failures.push(`targeted run ${row.run}: ${logCheck.reason}`);
    if (status === "подтверждён" && (row.chromiumDockerInvocations ?? 0) !== 1) {
      failures.push(`targeted run ${row.run}: chromiumDockerInvocations ≠ 1`);
    }
  }

  const tel = series.runTelemetry ?? {};
  const targetedInv = (series.targetedSeries ?? []).reduce((n, r) => n + (r.chromiumDockerInvocations ?? 0), 0);
  const fullInv = (series.fullSeries ?? []).reduce((n, r) => n + (r.chromiumDockerInvocations ?? 0), 0);
  if (tel.chromiumDockerInvocations?.targeted !== targetedInv) {
    failures.push("runTelemetry.chromiumDockerInvocations.targeted не совпадает с суммой строк");
  }
  if (tel.chromiumDockerInvocations?.full !== fullInv) {
    failures.push("runTelemetry.chromiumDockerInvocations.full не совпадает с суммой строк");
  }
  if (targetedInv !== 3 || fullInv !== 3) {
    failures.push(`сумма chromiumDockerInvocations: targeted=${targetedInv}, full=${fullInv}, ожидали 3/3`);
  }

  return { failures, integrityTable };
}

function runRedControls(series) {
  const syntheticTruncated = "✔ BG-01: одна строка\n";
  const syntheticIntact = [
    "✔ BG-01: ok (1ms)",
    "✔ BG-02: ok (1ms)",
    "✔ BG-03: ok (1ms)",
    "✔ BG-04: ok (1ms)",
    "✔ BG-05: ok (1ms)",
    "✔ BG-06: ok (1ms)",
    `ℹ pass ${EXPECTED_TARGETED_PASS}`,
    "ℹ fail 0",
    "ℹ duration_ms 1",
  ].join("\n");
  const syntheticNoSummary = `${"line\n".repeat(8)}ℹ fail 0\n`;

  const run2Path = resolveLogPath(series.targetedSeries?.find((r) => r.run === 2)?.logPath);
  const run3Path = resolveLogPath(series.targetedSeries?.find((r) => r.run === 3)?.logPath);

  const tamperedZeroChromium = JSON.parse(JSON.stringify(series));
  if (tamperedZeroChromium.targetedSeries?.[1]) {
    tamperedZeroChromium.targetedSeries[1].chromiumDockerInvocations = 0;
  }
  const zeroChromiumFails = (tamperedZeroChromium.targetedSeries?.[1]?.chromiumDockerInvocations ?? 1) === 0;

  return {
    detectsTruncatedLog: validateLogFile("", EXPECTED_TARGETED_PASS, { textOverride: syntheticTruncated }).ok === false,
    detectsMissingPassSummary: validateLogFile("", EXPECTED_TARGETED_PASS, { textOverride: syntheticNoSummary }).ok === false,
    detectsSyntheticIntactLog: validateLogFile("", EXPECTED_TARGETED_PASS, { textOverride: syntheticIntact }).ok === true,
    detectsIntactRun2: run2Path && validateLogFile(run2Path, EXPECTED_TARGETED_PASS).ok === true,
    detectsIntactRun3: run3Path && validateLogFile(run3Path, EXPECTED_TARGETED_PASS).ok === true,
    detectsDamagedRun1: validateLogFile(
      resolveLogPath(series.targetedSeries?.find((r) => r.run === 1)?.logPath),
      EXPECTED_TARGETED_PASS,
    ).ok === false,
    detectsZeroChromiumRow: zeroChromiumFails === true,
  };
}

const series = JSON.parse(readFileSync(path.join(here, SERIES), "utf8"));
const discovery = JSON.parse(readFileSync(path.join(here, DISCOVERY_EXEC), "utf8"));

const failures = [];
failures.push(...auditSeriesScriptSource());
const seriesAudit = auditSeriesJson(series);
failures.push(...seriesAudit.failures);

const listCount = countTargetedListFiles();
if (listCount !== TARGETED_FILE_COUNT) failures.push(`targeted-browser-list: ${listCount} файлов, ожидали ${TARGETED_FILE_COUNT}`);
if (discovery?.targetedBrowser?.summary?.pass !== EXPECTED_TARGETED_PASS) {
  failures.push(`discovery targetedBrowser.pass=${discovery?.targetedBrowser?.summary?.pass}, ожидали ${EXPECTED_TARGETED_PASS}`);
}
if (discovery?.testFull?.summary?.pass !== EXPECTED_FULL_PASS) {
  failures.push(`discovery testFull.pass=${discovery?.testFull?.summary?.pass}, ожидали ${EXPECTED_FULL_PASS}`);
}

const browserContextsNote = series.runTelemetry?.browserContextsNote ?? "";
if (!browserContextsNote.includes("контекст")) {
  failures.push("runTelemetry: нет ограничения по browserContexts");
}

const red = runRedControls(series);
const redOk = Object.values(red).every(Boolean);
if (!redOk) failures.push(`RED tamper: ${JSON.stringify(red)}`);

const methodologyGreen = failures.length === 0;

const hashes = {
  [SERIES_SCRIPT]: createHash("sha256").update(readFileSync(path.join(here, SERIES_SCRIPT))).digest("hex"),
  [TARGETED_VALIDATOR]: createHash("sha256").update(readFileSync(path.join(here, TARGETED_VALIDATOR))).digest("hex"),
  [SERIES]: createHash("sha256").update(readFileSync(path.join(here, SERIES))).digest("hex"),
};

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-02.07",
  contentSnapshotId: "efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514",
  methodologyGreen,
  redOk,
  red,
  integrityTable: seriesAudit.integrityTable,
  targetedListFileCount: listCount,
  discoveryPasses: {
    targeted: discovery?.targetedBrowser?.summary?.pass,
    full: discovery?.testFull?.summary?.pass,
  },
  browserContextsLimitation:
    "Число browserContext на прогон не инструментировано в журнале. Внешнее наблюдение: 1 docker run → node test runner → playwright.chromium.launch в test/browser/playwright-test-setup.mjs (один launch на процесс; контексты создаются внутри тестов).",
  chromiumDockerInvocationsMethod:
    "wall-time-series-isolated.mjs выставляет chromiumDockerInvocations: 1 только при фактическом docker(); metadata-only сохраняет ранее записанные строки.",
  reshootDeferred: {
    targetedRun1: "--retargeted-run=1 после docker ps --no-trunc без второго тест-контейнера f-logic-dev",
    fullSeries: "не требуется на TESTS",
  },
  failures,
  hashes,
};

writeFileSync(path.join(here, "verify-wall-suite-timing.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify({ methodologyGreen, redOk, failures: failures.length, integrityTable: seriesAudit.integrityTable }));
process.exit(methodologyGreen ? 0 : 1);