#!/usr/bin/env node
/** BASE-03.02 контроль: удаление строки потребителя performanceStand из crosswalk обнаруживается. */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const inventoryPath = path.resolve(here, "../../pilot-test-inventory.md");

function findCrosswalkRowForConsumer(rows, consumerFile) {
  return rows.find(
    (r) => r.file === consumerFile
      || r.consumerFile === consumerFile
      || (r.inventoryCase && r.inventoryCase.includes("topology-debounce-timing")),
  );
}

function detectConsumerGap({ inventoryText, crosswalkRows, consumerFile, consumerCase }) {
  const inventoryMentions = inventoryText.includes(consumerFile) || inventoryText.includes(consumerCase.slice(0, 40));
  const crosswalkHas = crosswalkRows.some(
    (r) => r.file === consumerFile || r.inventoryCase?.includes("topology-debounce"),
  );
  return inventoryMentions && !crosswalkHas;
}

const crosswalk = JSON.parse(readFileSync(path.join(here, "contract-crosswalk-inventory.json"), "utf8"));
const registry = JSON.parse(readFileSync(path.join(here, "discovery-registry.json"), "utf8"));
const rows = crosswalk.rows ?? [];
const inventoryText = readFileSync(inventoryPath, "utf8");

const consumer = registry.performanceStands?.find((s) => s.file.includes("topology-debounce-timing.mjs"));
if (!consumer) {
  console.error("Нет performanceStand topology-debounce-timing в registry");
  process.exit(2);
}

const targetRow = findCrosswalkRowForConsumer(rows, consumer.file);
if (!targetRow) {
  console.error("В полном crosswalk нет строки для topology-debounce-timing — сначала generate-inventory-crosswalk");
  process.exit(2);
}

const pruned = rows.filter((r) => r !== targetRow);
const detectsGap = detectConsumerGap({
  inventoryText,
  crosswalkRows: pruned,
  consumerFile: consumer.file,
  consumerCase: "topology-debounce-timing",
});

const fullHasConsumer = !detectConsumerGap({
  inventoryText,
  crosswalkRows: rows,
  consumerFile: consumer.file,
  consumerCase: "topology-debounce-timing",
});

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-03.02",
  consumerFile: consumer.file,
  removedInventoryCase: targetRow.inventoryCase,
  rowCount: rows.length,
  detectsGap,
  fullHasConsumer,
};
writeFileSync(path.join(here, "verify-crosswalk-gap-control.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify(out));

const pass = detectsGap && fullHasConsumer;
process.exit(pass ? 0 : 1);