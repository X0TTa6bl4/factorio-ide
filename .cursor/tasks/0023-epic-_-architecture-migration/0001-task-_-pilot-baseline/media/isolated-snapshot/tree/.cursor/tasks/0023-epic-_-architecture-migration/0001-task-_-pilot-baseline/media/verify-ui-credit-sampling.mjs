#!/usr/bin/env node
/** BASE-02.06: credit/warmup/invalid exclusion, aggregates vs raw values, port cycle 30+3. */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { median, p95 } from "../../../../../test/browser/performance/editor-timing/stats.mjs";
import {
  accumulateUiCreditSeries,
  accumulatePortSpaceCreditSeries,
  accumulatePortSpaceCreditSeriesLegacyBug,
  buildShortSequenceMeasurements,
  creditSampleFromMeasurement,
} from "./baseline-protocol-validation.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const CONTROL = "baseline-performance-protocol-control.json";
const PROTOCOL = "baseline-performance-protocol.mjs";
const EXPECTED_SHORT = [42, 84];

function summarizeFromValues(values) {
  if (!values.length) {
    return { n: 0, median: null, p95: null, max: null, min: null, spread: null };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  return {
    n: values.length,
    median: median(values),
    p95: p95(values),
    max,
    min,
    spread: max - min,
  };
}

function auditCreditStatsBlock(block, label) {
  const failures = [];
  if (!block) {
    failures.push(`${label}: нет блока`);
    return failures;
  }
  if (!Array.isArray(block.values)) failures.push(`${label}: нет values[]`);
  if (!Array.isArray(block.excludedAttempts)) failures.push(`${label}: нет excludedAttempts[]`);
  if (typeof block.excludedCount !== "number") failures.push(`${label}: нет excludedCount`);
  if (block.excludedCount !== block.excludedAttempts?.length) {
    failures.push(`${label}: excludedCount ≠ excludedAttempts.length`);
  }
  if (block.warmupExcluded !== true) failures.push(`${label}: warmupExcluded !== true`);
  if (block.values?.length !== block.n) failures.push(`${label}: n=${block.n} ≠ values.length=${block.values?.length}`);
  if (block.values?.length) {
    const expected = summarizeFromValues(block.values);
    if (block.median !== expected.median) failures.push(`${label}: median расходится с values`);
    if (block.p95 !== expected.p95) failures.push(`${label}: p95 расходится с values`);
    if (block.max !== expected.max) failures.push(`${label}: max расходится с values`);
    if (block.spread !== expected.spread && block.n > 1) {
      failures.push(`${label}: spread расходится с values`);
    }
  }
  return failures;
}

function runMethodologyChecks() {
  const failures = [];
  const warmup = 3;
  const reps = 30;
  const shortMeasurements = buildShortSequenceMeasurements({ warmup, creditReps: 3, a: 42, b: 84 });

  const shortByMetric = {
    expand: accumulateUiCreditSeries({ warmup, reps: 3, measurements: shortMeasurements, metric: "expand" }),
    scale: accumulateUiCreditSeries({ warmup, reps: 3, measurements: shortMeasurements, metric: "scale" }),
    space: accumulatePortSpaceCreditSeries({ portWarmup: warmup, portReps: 3, measurements: shortMeasurements }),
    port: accumulatePortSpaceCreditSeries({ portWarmup: warmup, portReps: 3, measurements: shortMeasurements }),
  };

  for (const [name, series] of Object.entries(shortByMetric)) {
    if (JSON.stringify(series.values) !== JSON.stringify(EXPECTED_SHORT)) {
      failures.push(`short ${name}: ожидали ${JSON.stringify(EXPECTED_SHORT)}, получили ${JSON.stringify(series.values)}`);
    }
    const invalid = series.excludedAttempts.find((e) => e.rep === warmup + 1);
    if (!invalid?.reason) failures.push(`short ${name}: нет исключения X на rep ${warmup + 1}`);
  }

  const legacyShort = accumulatePortSpaceCreditSeriesLegacyBug({
    portWarmup: warmup,
    portReps: 30,
    measurements: shortMeasurements,
  });
  if (JSON.stringify(legacyShort.values) !== JSON.stringify(EXPECTED_SHORT)) {
    failures.push(`legacy port short: ожидали ${JSON.stringify(EXPECTED_SHORT)}, получили ${JSON.stringify(legacyShort.values)}`);
  }

  const fullValid = buildShortSequenceMeasurements({ warmup, creditReps: reps, includeInvalidProbe: false });
  const legacyFull = accumulatePortSpaceCreditSeriesLegacyBug({
    portWarmup: warmup,
    portReps: reps,
    measurements: fullValid,
  });
  if (legacyFull.values.length !== reps - warmup) {
    failures.push(`legacy port full: n=${legacyFull.values.length}, ожидали ${reps - warmup}`);
  }

  const portFull = accumulatePortSpaceCreditSeries({ portWarmup: warmup, portReps: reps, measurements: fullValid });
  if (portFull.values.length !== reps) failures.push(`port credit при 3+30: n=${portFull.values.length}`);

  const uiFull = accumulateUiCreditSeries({ warmup, reps, measurements: fullValid, metric: "expand" });
  if (uiFull.values.length !== reps) failures.push(`UI credit при 3+30: n=${uiFull.values.length}`);

  const invalidCredit = creditSampleFromMeasurement(
    { valid: false, creditExcludeReason: "probe" },
    "scale-1000-network-keys",
  );
  if (invalidCredit.included === true) failures.push("creditSampleFromMeasurement принял valid=false");

  const protocolSrc = readFileSync(path.join(here, PROTOCOL), "utf8");
  if (!protocolSrc.includes("widths: [390, 1440]") || !protocolSrc.includes("scale-1000-network-keys")) {
    failures.push("драйвер: scale не на 390 и 1440");
  }
  if (!protocolSrc.includes("rep < PORT_WARMUP + PORT_REPS")) {
    failures.push("драйвер: port loop не использует PORT_WARMUP + PORT_REPS");
  }
  if (!protocolSrc.includes("collectJournal = rep === PORT_WARMUP")) {
    failures.push("драйвер: журнал port/space не на PORT_WARMUP");
  }
  if (!protocolSrc.includes("excludedAttempts")) {
    failures.push("драйвер: нет excludedAttempts в credit");
  }

  return { failures, shortByMetric, legacyShort, legacyFull };
}

function auditControlPayload(payload) {
  const failures = [];
  const methodology = runMethodologyChecks();
  failures.push(...methodology.failures);

  const sampling = payload?.creditSeriesSampling ?? {};
  for (const width of [390, 1440]) {
    failures.push(...auditCreditStatsBlock(sampling.tenByTen?.[width], `tenByTen @${width}`));
    failures.push(...auditCreditStatsBlock(sampling.scale?.[width], `scale @${width}`));
    if (sampling.tenByTen?.[width]?.uiWarmup !== 1 && payload.mode === "control") {
      failures.push(`tenByTen @${width}: control ожидает uiWarmup=1, есть ${sampling.tenByTen?.[width]?.uiWarmup}`);
    }
  }

  for (const width of [390, 1440]) {
    const scaleJournal = (payload.visibleChangeJournal ?? []).find(
      (r) => r.label === "scale-1000-network-keys" && r.width === width,
    );
    if (!scaleJournal) failures.push(`scale journal @${width}: нет первого наблюдения`);
  }

  for (const width of [390, 1440]) {
    const block = payload?.portDebounceByViewport?.[width];
    if (!block) {
      failures.push(`portDebounce @${width}: нет блока`);
      continue;
    }
    for (const key of ["spaceHandlerMs.debounce0", "spaceHandlerMs.debounce1000", "portHandlerMs.debounce0", "portHandlerMs.debounce1000"]) {
      const [a, b] = key.split(".");
      const stats = block[a]?.[b];
      if (!stats) failures.push(`portDebounce @${width} ${key}: нет stats`);
      else failures.push(...auditCreditStatsBlock(stats, `portDebounce @${width} ${key}`));
    }
  }

  if (!payload?.stageCountersLimitation?.includes("недоступны")) {
    failures.push("нет stageCountersLimitation");
  }
  return { failures, methodology };
}

const payload = existsSync(path.join(here, CONTROL))
  ? JSON.parse(readFileSync(path.join(here, CONTROL), "utf8"))
  : null;
const audit = payload ? auditControlPayload(payload) : { failures: ["нет control JSON"], methodology: null };
const failures = audit.failures;
const creditSamplingGreen = failures.length === 0;

const detectsPortWarmupOffByOne = creditSamplingGreen
  && audit.methodology?.legacyFull?.values?.length === 27;

const detectsShortSequenceExpand = creditSamplingGreen
  && JSON.stringify(audit.methodology?.shortByMetric?.expand?.values) === JSON.stringify(EXPECTED_SHORT);

const detectsShortSequenceScale = creditSamplingGreen
  && JSON.stringify(audit.methodology?.shortByMetric?.scale?.values) === JSON.stringify(EXPECTED_SHORT);

const detectsShortSequencePort = creditSamplingGreen
  && JSON.stringify(audit.methodology?.shortByMetric?.port?.values) === JSON.stringify(EXPECTED_SHORT);

const detectsLegacyPortShortComposition = creditSamplingGreen
  && JSON.stringify(audit.methodology?.legacyShort?.values) === JSON.stringify(EXPECTED_SHORT);

const warmupInCredit = payload ? JSON.parse(JSON.stringify(payload)) : null;
if (warmupInCredit?.creditSeriesSampling?.tenByTen?.[390]?.values?.length) {
  warmupInCredit.creditSeriesSampling.tenByTen[390].values.unshift(999);
  warmupInCredit.creditSeriesSampling.tenByTen[390].n += 1;
}
const detectsWarmupLeakInAggregates = creditSamplingGreen
  && warmupInCredit
  && auditCreditStatsBlock(warmupInCredit.creditSeriesSampling.tenByTen[390], "tenByTen @390 tamper").length > 0;

const tamperCases = {
  detectsPortWarmupOffByOne,
  detectsShortSequenceExpand,
  detectsShortSequenceScale,
  detectsShortSequencePort,
  detectsLegacyPortShortComposition,
  detectsWarmupLeakInAggregates,
};

const redOk = Object.values(tamperCases).every(Boolean);

const protocolSha256 = existsSync(path.join(here, PROTOCOL))
  ? createHash("sha256").update(readFileSync(path.join(here, PROTOCOL))).digest("hex")
  : null;

const out = {
  capturedAt: new Date().toISOString(),
  criteria: ["BASE-02.06"],
  controlCapturedAt: payload?.capturedAt ?? null,
  runContext: payload?.runContext ?? null,
  protocolScriptSha256: protocolSha256,
  controlProtocolScriptSha256: payload?.methodologyAttestation?.protocolScriptSha256 ?? null,
  sha256Match: protocolSha256 != null
    && payload?.methodologyAttestation?.protocolScriptSha256 === protocolSha256,
  creditSamplingGreen,
  failures,
  tamperCases,
  methodology: {
    shortSequence: {
      input: "3 warmup + A(42) + invalid X + B(84)",
      expand: audit.methodology?.shortByMetric?.expand?.values ?? null,
      scale: audit.methodology?.shortByMetric?.scale?.values ?? null,
      space: audit.methodology?.shortByMetric?.space?.values ?? null,
      port: audit.methodology?.shortByMetric?.port?.values ?? null,
      legacyPortShort: audit.methodology?.legacyShort?.values ?? null,
      legacyPortFullN: audit.methodology?.legacyFull?.values?.length ?? null,
    },
    portCreditConfigured: "PORT_WARMUP + PORT_REPS iterations → PORT_REPS samples",
    uiCreditConfigured: "WARMUP + REPS iterations → REPS samples (+ journal rep at WARMUP)",
    portJournalRep: "rep === PORT_WARMUP (0 при control PORT_WARMUP=0)",
  },
  creditSeriesSampling: {
    tenByTen390n: payload?.creditSeriesSampling?.tenByTen?.[390]?.n ?? null,
    tenByTen1440n: payload?.creditSeriesSampling?.tenByTen?.[1440]?.n ?? null,
    scale390n: payload?.creditSeriesSampling?.scale?.[390]?.n ?? null,
    scale1440n: payload?.creditSeriesSampling?.scale?.[1440]?.n ?? null,
  },
};

writeFileSync(path.join(here, "verify-ui-credit-sampling.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify({ creditSamplingGreen, redOk, sha256Match: out.sha256Match, ...tamperCases }));

process.exit(creditSamplingGreen && redOk ? 0 : 1);