#!/usr/bin/env node
/** BASE-03.01 контроль: полнота строк карты inventory ↔ static ↔ executable. */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const REQUIRED = ["inventoryCase", "file", "owner", "fate", "level", "mode", "property", "pilotScope"];

function auditRows(rows) {
  const incomplete = rows.filter((r) => REQUIRED.some((k) => r[k] == null || r[k] === ""));
  const assigned = rows.filter((r) => r.pilotScope === "assigned");
  const outside = rows.filter((r) => r.pilotScope === "outside");
  const consumer = rows.filter((r) => r.pilotScope === "consumer");
  const assignedNotInFull = assigned.filter((r) => !r.inTestFullPass);
  return {
    incomplete,
    assignedCount: assigned.length,
    outsideCount: outside.length,
    consumerCount: consumer.length,
    assignedNotInFull,
  };
}

function rowComplete(rows) {
  const audit = auditRows(rows);
  return (
    rows.length === 239
    && audit.assignedCount === 151
    && audit.outsideCount === 86
    && audit.consumerCount === 2
    && audit.incomplete.length === 0
    && audit.assignedNotInFull.length === 0
  );
}

const crosswalk = JSON.parse(readFileSync(path.join(here, "contract-crosswalk-inventory.json"), "utf8"));
const rows = crosswalk.rows ?? [];
const baseline = auditRows(rows);
const fullComplete = rowComplete(rows);

const removed = rows.find((r) => r.pilotScope === "assigned" && r.inTestFullPass);
const pruned = rows.filter((r) => r !== removed);
const detectsPrunedRow = fullComplete && pruned.length === rows.length - 1 && !rowComplete(pruned);

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-03.01",
  rowCount: rows.length,
  assignedCount: baseline.assignedCount,
  outsidePilotCount: baseline.outsideCount,
  consumerCount: baseline.consumerCount,
  incompleteRowCount: baseline.incomplete.length,
  assignedNotInTestFullCount: baseline.assignedNotInFull.length,
  fullComplete,
  removedInventoryCase: removed?.inventoryCase ?? null,
  prunedRowCount: pruned.length,
  detectsPrunedRow,
};
writeFileSync(path.join(here, "verify-inventory-crosswalk-control.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify(out));

const pass = fullComplete && detectsPrunedRow;
process.exit(pass ? 0 : 1);