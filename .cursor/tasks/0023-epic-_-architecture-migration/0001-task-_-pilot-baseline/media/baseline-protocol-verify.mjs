#!/usr/bin/env node
/** Проверка методики BASE-02: RED на устаревшем журнале и GREEN на control-артефакте. */

import { createHash } from "node:crypto";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  validateScaleJournal,
  validatePortJournal,
  validateSpaceJournal,
  validateTenByTenJournal,
  validateInvalidRepeatEntry,
  validateInvalidRepeatObservation,
} from "./baseline-protocol-validation.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

function load(name) {
  const p = path.join(here, name);
  if (!existsSync(p)) return null;
  return JSON.parse(readFileSync(p, "utf8"));
}

function auditLegacyProtocol(payload, label) {
  const issues = [];
  if (!payload) return { label, skipped: true, issues };
  for (const row of payload.visibleChangeJournal ?? []) {
    if (row.tickBefore === "—" || row.tickAfterStep === "—") {
      issues.push(`${label}: tickBefore/tickAfterStep «—» в ${row.label ?? "?"}/${row.width}`);
    }
    if (row.label === "scale-1000-combinators") {
      issues.push(`${label}: устаревшая метка scale-1000-combinators (нужны ключи сетей)`);
    }
    if (row.usedDomFallback === true) {
      issues.push(`${label}: запрещён fallback changedNetworks`);
    }
  }
  const reps = payload.portDebounceByViewport?.[390]?.reps;
  if ((payload.mode ?? "credit-series") !== "control" && typeof reps === "number" && reps < 30) {
    issues.push(`${label}: port debounce reps=${reps} < 30 для зачётной серии`);
  }
  return { label, skipped: false, issues };
}

function auditInvalidRepeats(payload) {
  const failures = [];
  const runs = payload?.invalidRepeatRuns ?? [];
  const required = [
    "missing-port",
    "unchanged-tick",
    "zero-channels-changed",
    "two-channels-changed",
    "publication-timeout",
    "step-click-blocked",
  ];
  for (const name of required) {
    const row = runs.find((r) => r.case === name);
    if (!row) failures.push(`invalidRepeat: нет liveProbe ${name}`);
    else {
      const v = validateInvalidRepeatEntry(row);
      if (!v.ok) failures.push(`invalidRepeat ${name}: ${v.reason}`);
      const obs = validateInvalidRepeatObservation(row);
      if (!obs.ok) failures.push(`invalidRepeat ${name} observation: ${obs.reason}`);
    }
    if (row?.synthetic === true) failures.push(`invalidRepeat ${name}: synthetic`);
    if (row?.valid === true) failures.push(`invalidRepeat ${name}: valid=true`);
  }
  return failures;
}

function auditControl(payload) {
  const failures = [];
  if (!payload) {
    failures.push("нет baseline-performance-protocol-control.json — запустите control-прогон");
    return failures;
  }
  failures.push(...auditInvalidRepeats(payload));

  const tenRows = (payload.visibleChangeJournal ?? []).filter((r) => r.label === "ten-by-ten-one-network" && r.composition);
  if (tenRows.length < 2) failures.push("ten-by-ten: нет образцов на 390 и 1440");
  for (const row of tenRows) {
    const v = validateTenByTenJournal(row);
    if (!v.valid) failures.push(`ten-by-ten @${row.width}: ${v.reasons.join("; ")}`);
  }

  const scaleRows = (payload.visibleChangeJournal ?? []).filter((r) => r.label === "scale-1000-network-keys");
  if (scaleRows.length < 2) failures.push("scale: нет образцов на 390 и 1440");
  for (const scale of scaleRows) {
    const v = validateScaleJournal(scale);
    if (!v.valid) failures.push(`scale @${scale.width}: ${v.reasons.join("; ")}`);
    if (!scale.valuesSnapshotBefore || !scale.valuesSnapshotAfter) {
      failures.push(`scale @${scale.width}: нет valuesSnapshot до/после`);
    }
  }

  for (const width of [390, 1440]) {
    for (const debounceMs of [0, 1000]) {
      const port = (payload.visibleChangeJournal ?? []).find(
        (r) => r.label === "port-change" && r.width === width && r.debounceMs === debounceMs,
      );
      if (!port) failures.push(`port @${width} debounce=${debounceMs}: нет журнала`);
      else {
        const v = validatePortJournal(port);
        if (!v.valid) failures.push(`port @${width} debounce=${debounceMs}: ${v.reasons.join("; ")}`);
      }
      const space = (payload.visibleChangeJournal ?? []).find(
        (r) => r.label === "space-input" && r.width === width && r.debounceMs === debounceMs,
      );
      if (!space) failures.push(`space @${width} debounce=${debounceMs}: нет журнала`);
      else {
        const v = validateSpaceJournal(space);
        if (!v.valid) failures.push(`space @${width} debounce=${debounceMs}: ${v.reasons.join("; ")}`);
        if (space.publicationWaitMs == null) failures.push(`space @${width} debounce=${debounceMs}: нет publicationWaitMs`);
      }
    }
  }

  if ((payload.mode ?? "") !== "control") failures.push("артефакт не в режиме control");
  if (!payload.creditExclusionPolicy) failures.push("нет creditExclusionPolicy в control JSON");
  for (const width of [390, 1440]) {
    const scaleCredit = payload.creditSeriesSampling?.scale?.[width];
    if (!scaleCredit) failures.push(`нет creditSeriesSampling.scale[${width}]`);
    else {
      if (!Array.isArray(scaleCredit.values)) failures.push(`credit scale @${width}: нет values`);
      if (!Array.isArray(scaleCredit.excludedAttempts)) failures.push(`credit scale @${width}: нет excludedAttempts`);
      if (scaleCredit.warmupExcluded !== true) failures.push(`credit scale @${width}: warmup не исключён`);
      if (scaleCredit.spread == null && scaleCredit.n > 1) failures.push(`credit scale @${width}: нет spread`);
    }
    const scaleJournal = (payload.visibleChangeJournal ?? []).find(
      (r) => r.label === "scale-1000-network-keys" && r.width === width,
    );
    if (!scaleJournal) failures.push(`нет журнала scale-1000-network-keys @${width}`);
  }
  if (payload.methodologyAttestation?.protocolScriptSha256 == null) {
    failures.push("нет methodologyAttestation в control JSON");
  }
  if (!payload.workerProduction?.workerCreated) failures.push("Worker: workerCreated не true");
  if (payload.workerProduction?.revisionMatch !== true) failures.push("Worker: revisionMatch не true");
  if (payload.workerProduction?.inspectProjectAvoided === true) failures.push("Worker: inspectProjectAvoided");
  if (payload.workerProduction?.usedCheckSection === true) failures.push("Worker: usedCheckSection");
  if (payload.workerProduction?.documentEdited !== true) failures.push("Worker: rail documentEdited не true");
  if (payload.workerProduction?.usedInspectProject !== true) failures.push("Worker: usedInspectProject не true");
  if (payload.runContext !== "isolated-snapshot/tree") {
    failures.push(`control runContext=${payload.runContext ?? "?"} (нужен isolated-snapshot/tree)`);
  }
  if (protocolScriptSha256 && existsSync(protocolPath)) {
    const src = readFileSync(protocolPath, "utf8");
    if (!src.includes("rep < PORT_WARMUP + PORT_REPS")) {
      failures.push("port loop: нужен PORT_WARMUP + PORT_REPS");
    }
    if (/for \(let rep = 0; rep < PORT_REPS; rep \+= 1\)/.test(src)) {
      failures.push("port loop: устаревший rep < PORT_REPS");
    }
  }
  for (const width of [390, 1440]) {
    for (const [bucket, label] of [
      ["spaceHandlerMs", "space"],
      ["portHandlerMs", "port"],
    ]) {
      for (const deb of ["debounce0", "debounce1000"]) {
        const stats = payload.portDebounceByViewport?.[width]?.[bucket]?.[deb];
        if (!Array.isArray(stats?.values)) failures.push(`port ${label} @${width} ${deb}: нет values[]`);
        if (!Array.isArray(stats?.excludedAttempts)) failures.push(`port ${label} @${width} ${deb}: нет excludedAttempts`);
        if (stats?.warmupExcluded !== true) failures.push(`port ${label} @${width} ${deb}: warmup не исключён`);
      }
    }
  }
  return failures;
}

const protocolPath = path.join(here, "baseline-performance-protocol.mjs");
const protocolScriptSha256 = existsSync(protocolPath)
  ? createHash("sha256").update(readFileSync(protocolPath)).digest("hex")
  : null;

const legacy = auditLegacyProtocol(load("baseline-performance-protocol-isolated.json"), "isolated-legacy");
const hostLegacy = auditLegacyProtocol(load("baseline-performance-protocol.json"), "host-legacy");
const controlPayload = load("baseline-performance-protocol-control.json");
const controlFailures = auditControl(controlPayload);
if (protocolScriptSha256 && controlPayload?.methodologyAttestation?.protocolScriptSha256 !== protocolScriptSha256) {
  controlFailures.push("control JSON не аттестует текущий baseline-performance-protocol.mjs (sha256)");
}

const report = {
  capturedAt: new Date().toISOString(),
  methodologyAttestation: {
    protocolScriptSha256,
    controlProtocolScriptSha256: controlPayload?.methodologyAttestation?.protocolScriptSha256 ?? null,
    sha256Match: protocolScriptSha256 != null
      && controlPayload?.methodologyAttestation?.protocolScriptSha256 === protocolScriptSha256,
  },
  legacyRed: {
    isolated: legacy,
    host: hostLegacy,
    expected: "issues.length>0 подтверждает чувствительность аудита к старой методике",
  },
  controlGreen: {
    failures: controlFailures,
    pass: controlFailures.length === 0,
  },
};

writeFileSync(path.join(here, "baseline-protocol-verify.json"), `${JSON.stringify(report, null, 2)}\n`);

const legacyIssueCount = legacy.issues.length + hostLegacy.issues.length;
let exit = 0;
if (legacyIssueCount === 0 && existsSync(path.join(here, "baseline-performance-protocol-isolated.json"))) {
  console.error("RED-аудит: устаревший isolated-журнал не содержит ожидаемых дефектов");
  exit = 1;
}
if (!report.controlGreen.pass) {
  console.error("GREEN-control:", controlFailures.join("; "));
  exit = 1;
}
console.log(JSON.stringify({ legacyIssues: legacyIssueCount, controlPass: report.controlGreen.pass }));
process.exit(exit);