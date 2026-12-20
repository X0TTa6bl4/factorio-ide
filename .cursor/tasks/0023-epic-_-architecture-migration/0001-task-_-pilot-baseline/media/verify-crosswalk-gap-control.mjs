#!/usr/bin/env node
/** BASE-03.02: удаление строки реального потребителя из crosswalk обнаруживается. */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const inventoryPath = path.resolve(here, "../../pilot-test-inventory.md");

function findCrosswalkRowForConsumer(rows, consumerFile, inventoryCaseHint) {
  return rows.find(
    (r) => r.file === consumerFile
      || r.consumerFile === consumerFile
      || (inventoryCaseHint && r.inventoryCase?.includes(inventoryCaseHint)),
  );
}

function detectConsumerGap({ inventoryText, crosswalkRows, consumerFile, consumerCase }) {
  const inventoryMentions = inventoryText.includes(consumerFile) || inventoryText.includes(consumerCase.slice(0, 40));
  const crosswalkHas = crosswalkRows.some(
    (r) => r.file === consumerFile || r.inventoryCase?.includes(consumerCase),
  );
  return inventoryMentions && !crosswalkHas;
}

function runGapCheck({ rows, inventoryText, consumerFile, consumerCase, inventoryHint }) {
  const targetRow = findCrosswalkRowForConsumer(rows, consumerFile, inventoryHint);
  if (!targetRow) {
    return { error: `no row for ${consumerCase}`, detectsGap: false, fullHasConsumer: false };
  }
  const pruned = rows.filter((r) => r !== targetRow);
  return {
    consumerFile,
    removedInventoryCase: targetRow.inventoryCase,
    detectsGap: detectConsumerGap({
      inventoryText,
      crosswalkRows: pruned,
      consumerFile,
      consumerCase,
    }),
    fullHasConsumer: !detectConsumerGap({
      inventoryText,
      crosswalkRows: rows,
      consumerFile,
      consumerCase,
    }),
  };
}

const crosswalk = JSON.parse(readFileSync(path.join(here, "contract-crosswalk-inventory.json"), "utf8"));
const registry = JSON.parse(readFileSync(path.join(here, "discovery-registry.json"), "utf8"));
const rows = crosswalk.rows ?? [];
const inventoryText = readFileSync(inventoryPath, "utf8");

const targets = [
  {
    consumerFile: "test/browser/performance/editor-timing/topology-debounce-timing.mjs",
    consumerCase: "topology-debounce-timing",
    inventoryHint: "topology-debounce",
  },
  {
    consumerFile: "test/browser/performance/editor-timing/paired-project-input-timing.mjs",
    consumerCase: "paired-project-input-timing",
    inventoryHint: "paired-project-input",
  },
];

const checks = targets.map((t) => runGapCheck({ rows, inventoryText, ...t }));
if (checks.some((c) => c.error)) {
  console.error(checks.find((c) => c.error).error);
  process.exit(2);
}

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-03.02",
  rowCount: rows.length,
  checks,
  detectsGap: checks.every((c) => c.detectsGap),
  fullHasConsumer: checks.every((c) => c.fullHasConsumer),
};
writeFileSync(path.join(here, "verify-crosswalk-gap-control.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify(out));

const pass = out.detectsGap && out.fullHasConsumer;
process.exit(pass ? 0 : 1);