#!/usr/bin/env node
/** BASE-02.06 IMPLEMENTATION: зачётная credit-series (baseline-performance-protocol-credit-01.json). */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { median, p95 } from "../../../../../test/browser/performance/editor-timing/stats.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const CREDIT = process.env.BASELINE_CREDIT_JSON ?? "baseline-performance-protocol-credit-01.json";
const PROTOCOL = "baseline-performance-protocol.mjs";
const APPROVED_PROTOCOL_SHA256 = "351568ef92b787c92a60a083950dab4097b6931dfe14be6d6ef5f74ef7c222ef";
const MIN_CREDIT_REPS = Number(process.env.BASELINE_MIN_CREDIT_REPS ?? 30);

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

function auditCreditSeriesPayload(payload) {
  const failures = [];
  if (!payload) return ["нет credit-series JSON"];
  if ((payload.mode ?? "") !== "credit-series") failures.push(`mode=${payload.mode ?? "?"} (нужен credit-series)`);
  if (payload.runContext !== "isolated-snapshot/tree") {
    failures.push(`credit runContext=${payload.runContext ?? "?"} (нужен isolated-snapshot/tree)`);
  }
  if (payload.alignment0012?.warmup !== 3 || payload.alignment0012?.reps !== 30) {
    failures.push("alignment0012: warmup/reps не 3/30");
  }
  const sampling = payload.creditSeriesSampling ?? {};
  const summary = {};
  for (const width of [390, 1440]) {
    const ten = sampling.tenByTen?.[width];
    failures.push(...auditCreditStatsBlock(ten, `credit tenByTen @${width}`));
    if (ten?.uiWarmup !== 3) failures.push(`credit tenByTen @${width}: uiWarmup=${ten?.uiWarmup}`);
    if ((ten?.n ?? 0) < MIN_CREDIT_REPS) failures.push(`credit tenByTen @${width}: n=${ten?.n} < ${MIN_CREDIT_REPS}`);
    summary[`tenByTen${width}`] = { n: ten?.n ?? null, median: ten?.median ?? null, p95: ten?.p95 ?? null };
    const scale = sampling.scale?.[width];
    failures.push(...auditCreditStatsBlock(scale, `credit scale @${width}`));
    if (scale?.uiWarmup !== 3) failures.push(`credit scale @${width}: uiWarmup=${scale?.uiWarmup}`);
    if ((scale?.n ?? 0) < MIN_CREDIT_REPS) failures.push(`credit scale @${width}: n=${scale?.n} < ${MIN_CREDIT_REPS}`);
    summary[`scale${width}`] = { n: scale?.n ?? null, median: scale?.median ?? null, p95: scale?.p95 ?? null };
    const scaleJournal = (payload.visibleChangeJournal ?? []).find(
      (r) => r.label === "scale-1000-network-keys" && r.width === width && r.creditSeriesFirstObservation === true,
    );
    if (!scaleJournal) failures.push(`credit scale journal @${width}: нет первого зачётного наблюдения`);
  }
  for (const width of [390, 1440]) {
    const block = payload.portDebounceByViewport?.[width];
    if (!block) {
      failures.push(`credit portDebounce @${width}: нет блока`);
      continue;
    }
    if (block.portWarmup !== 3) failures.push(`credit port @${width}: portWarmup=${block.portWarmup}`);
    if (block.portTotalIterations !== 33) {
      failures.push(`credit port @${width}: portTotalIterations=${block.portTotalIterations}`);
    }
    for (const key of ["spaceHandlerMs.debounce0", "spaceHandlerMs.debounce1000", "portHandlerMs.debounce0", "portHandlerMs.debounce1000"]) {
      const [a, b] = key.split(".");
      const stats = block[a]?.[b];
      failures.push(...auditCreditStatsBlock(stats, `credit portDebounce @${width} ${key}`));
      if ((stats?.n ?? 0) < MIN_CREDIT_REPS) {
        failures.push(`credit portDebounce @${width} ${key}: n=${stats?.n} < ${MIN_CREDIT_REPS}`);
      }
    }
    for (const debounceMs of [0, 1000]) {
      for (const label of ["port-change", "space-input"]) {
        const row = (payload.visibleChangeJournal ?? []).find(
          (r) => r.label === label && r.width === width && r.debounceMs === debounceMs && r.creditSeriesFirstObservation === true,
        );
        if (!row) failures.push(`credit journal ${label} @${width} debounce=${debounceMs}: нет первого наблюдения`);
      }
    }
  }
  if (!payload.stageCountersLimitation?.includes("недоступны")) {
    failures.push("нет stageCountersLimitation");
  }
  return { failures, summary };
}

const protocolSha256 = existsSync(path.join(here, PROTOCOL))
  ? createHash("sha256").update(readFileSync(path.join(here, PROTOCOL))).digest("hex")
  : null;

const creditPayload = existsSync(path.join(here, CREDIT))
  ? JSON.parse(readFileSync(path.join(here, CREDIT), "utf8"))
  : null;

const audit = auditCreditSeriesPayload(creditPayload);
const failures = [...audit.failures];
if (protocolSha256 !== APPROVED_PROTOCOL_SHA256) {
  failures.push(`protocol sha256 ${protocolSha256} ≠ утверждённый TESTS PASS`);
}
if (creditPayload?.methodologyAttestation?.protocolScriptSha256 !== APPROVED_PROTOCOL_SHA256) {
  failures.push("credit JSON не аттестует утверждённый драйвер TESTS PASS");
}

const creditImplementationGreen = failures.length === 0;

const tampered = creditPayload ? JSON.parse(JSON.stringify(creditPayload)) : null;
if (tampered?.creditSeriesSampling?.tenByTen?.[390]?.values?.length) {
  tampered.creditSeriesSampling.tenByTen[390].values.pop();
}
const detectsUnderfilledCreditSeries = creditImplementationGreen
  && auditCreditStatsBlock(
    tampered?.creditSeriesSampling?.tenByTen?.[390],
    "tamper tenByTen @390",
  ).length > 0;

const redOk = detectsUnderfilledCreditSeries;

const out = {
  capturedAt: new Date().toISOString(),
  criteria: ["BASE-02.06"],
  creditArtifact: CREDIT,
  creditCapturedAt: creditPayload?.capturedAt ?? null,
  protocolScriptSha256: protocolSha256,
  approvedProtocolScriptSha256: APPROVED_PROTOCOL_SHA256,
  creditProtocolScriptSha256: creditPayload?.methodologyAttestation?.protocolScriptSha256 ?? null,
  sha256Match: protocolSha256 === APPROVED_PROTOCOL_SHA256
    && creditPayload?.methodologyAttestation?.protocolScriptSha256 === APPROVED_PROTOCOL_SHA256,
  creditImplementationGreen,
  failures,
  tamperCases: { detectsUnderfilledCreditSeries },
  combinationSummary: audit.summary,
};

writeFileSync(path.join(here, "verify-ui-credit-implementation.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify({ creditImplementationGreen, redOk, sha256Match: out.sha256Match, detectsUnderfilledCreditSeries }));

process.exit(creditImplementationGreen && redOk ? 0 : 1);