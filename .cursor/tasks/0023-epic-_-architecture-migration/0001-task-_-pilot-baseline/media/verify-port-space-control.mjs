#!/usr/bin/env node
/** BASE-02.04: контроль journal port/space из baseline-performance-protocol-control.json. */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { validatePortJournal, validateSpaceJournal } from "./baseline-protocol-validation.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const CONTROL = "baseline-performance-protocol-control.json";

function collectRows(payload) {
  const journal = payload?.visibleChangeJournal ?? [];
  const rows = [];
  for (const width of [390, 1440]) {
    for (const debounceMs of [0, 1000]) {
      const port = journal.find((r) => r.label === "port-change" && r.width === width && r.debounceMs === debounceMs);
      const space = journal.find((r) => r.label === "space-input" && r.width === width && r.debounceMs === debounceMs);
      rows.push({ kind: "port", width, debounceMs, row: port });
      rows.push({ kind: "space", width, debounceMs, row: space });
    }
  }
  return rows;
}

function auditMergedIntervals(row) {
  const issues = [];
  if (row?.debounceWaitMs == null || row?.publicationWaitMs == null) {
    issues.push("нет раздельных debounceWaitMs/publicationWaitMs");
  }
  if (row?.handlerMs != null && row?.inputMs != null && row?.debounceWaitMs != null && row?.publicationWaitMs != null) {
    const sum = row.inputMs + row.debounceWaitMs + row.publicationWaitMs;
    if (Math.abs(sum - row.handlerMs) > 5) issues.push("handlerMs не равен сумме фаз");
  }
  return issues;
}

function audit(payload) {
  const failures = [];
  for (const { kind, width, debounceMs, row } of collectRows(payload)) {
    if (!row) {
      failures.push(`${kind} @${width} debounce=${debounceMs}: нет журнала`);
      continue;
    }
    failures.push(...auditMergedIntervals(row).map((x) => `${kind} @${width} debounce=${debounceMs}: ${x}`));
    const v = kind === "port" ? validatePortJournal(row) : validateSpaceJournal(row);
    if (!v.valid) failures.push(`${kind} @${width} debounce=${debounceMs}: ${v.reasons.join("; ")}`);
  }
  if (payload.runContext !== "isolated-snapshot/tree") {
    failures.push(`runContext=${payload.runContext ?? "?"}, нужен isolated-snapshot/tree`);
  }
  return failures;
}

const payload = JSON.parse(readFileSync(path.join(here, CONTROL), "utf8"));
const failures = audit(payload);
const eightCasesGreen = failures.length === 0;

const tampered = JSON.parse(JSON.stringify(payload));
const badPort = tampered.visibleChangeJournal.find((r) => r.label === "port-change" && r.width === 390 && r.debounceMs === 1000);
if (badPort) {
  badPort.beforePort = badPort.afterEditPort;
  badPort.debounceWaitMs = 10;
}
const tamperFailures = audit(tampered);
const detectsUnchangedPort = eightCasesGreen && tamperFailures.some((f) => f.includes("red_1") || f.includes("не изменился") || f.includes("debounce 1000"));

const merged = JSON.parse(JSON.stringify(payload));
const mergedPort = merged.visibleChangeJournal.find((r) => r.label === "port-change" && r.width === 390 && r.debounceMs === 1000);
if (mergedPort) delete mergedPort.debounceWaitMs;
const detectsMergedIntervals = eightCasesGreen && audit(merged).some((f) => f.includes("раздельных"));

const collapsed = JSON.parse(JSON.stringify(payload));
const collapsedPort = collapsed.visibleChangeJournal.find((r) => r.label === "port-change" && r.width === 390 && r.debounceMs === 1000);
if (collapsedPort) {
  collapsedPort.publicationWaitMs = 0;
  collapsedPort.inspectDurationMs = collapsedPort.inspectDurationMs ?? 8;
}
const detectsCollapsedPublication = eightCasesGreen && audit(collapsed).some((f) => f.includes("publicationWaitMs"));

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-02.04",
  controlCapturedAt: payload.capturedAt ?? null,
  runContext: payload.runContext ?? null,
  caseCount: 8,
  eightCasesGreen,
  failures,
  detectsUnchangedPort,
  detectsMergedIntervals,
  detectsCollapsedPublication,
};
writeFileSync(path.join(here, "verify-port-space-control.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify({ eightCasesGreen, detectsUnchangedPort, detectsMergedIntervals, detectsCollapsedPublication }));

process.exit(eightCasesGreen && detectsUnchangedPort && detectsMergedIntervals && detectsCollapsedPublication ? 0 : 1);