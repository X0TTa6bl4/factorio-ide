#!/usr/bin/env node
/** BASE-02.01: контроль worker-mode-probe.json (production Worker + preload legacy). */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

function auditProbe(probe) {
  const prod = probe.profiles?.["production-ui"];
  const pre = probe.profiles?.["test-preload"];
  const failures = [];
  if (!prod) failures.push("нет production-ui");
  else {
    if (prod.workerCreated !== true) failures.push("production: workerCreated не true");
    if (prod.revisionMatch !== true) failures.push("production: inspectProject revisionMatch не true");
    if (prod.effectiveDebounceMs !== 1000) failures.push(`production: debounce=${prod.effectiveDebounceMs}`);
    if (prod.noWorkerFlag === true) failures.push("production: noWorkerFlag");
    if (prod.documentEdited !== true) failures.push("production: документ rail не изменён");
    if (prod.usedInspectProject !== true) failures.push("production: inspectProject не зафиксирован");
    if (prod.usedCheckSection === true) failures.push("production: checkSection не допускается");
    if (prod.effectiveDebounceMs === 1000 && typeof prod.debounceWaitMs === "number" && prod.debounceWaitMs < 500) {
      failures.push(`production: debounceWaitMs=${prod.debounceWaitMs} при effectiveDebounceMs=1000`);
    }
  }
  if (!pre) failures.push("нет test-preload");
  else {
    if (pre.workerCreated !== false) failures.push("preload: workerCreated не false");
    if (pre.noWorkerFlag !== true) failures.push("preload: noWorkerFlag не true");
  }
  return failures;
}

const probe = JSON.parse(readFileSync(path.join(here, "worker-mode-probe.json"), "utf8"));
const failures = auditProbe(probe);
const productionGreen = failures.length === 0;

const tamperedWorker = JSON.parse(JSON.stringify(probe));
tamperedWorker.profiles["production-ui"].workerCreated = false;
const detectsDisabledWorker = productionGreen && auditProbe(tamperedWorker).length > 0;

const tamperedRevision = JSON.parse(JSON.stringify(probe));
tamperedRevision.profiles["production-ui"].revisionMatch = false;
tamperedRevision.profiles["production-ui"].responseRevision = -1;
const detectsBadRevision = productionGreen && auditProbe(tamperedRevision).length > 0;

const tamperedDebounce = JSON.parse(JSON.stringify(probe));
tamperedDebounce.profiles["production-ui"].debounceWaitMs = 79;
const detectsFastDebounce = productionGreen && auditProbe(tamperedDebounce).length > 0;

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-02.01",
  probeCapturedAt: probe.capturedAt ?? null,
  productionGreen,
  failures,
  detectsDisabledWorker,
  detectsBadRevision,
  detectsFastDebounce,
  productionUi: {
    workerCreated: probe.profiles?.["production-ui"]?.workerCreated ?? null,
    documentEdited: probe.profiles?.["production-ui"]?.documentEdited ?? null,
    usedInspectProject: probe.profiles?.["production-ui"]?.usedInspectProject ?? null,
    revisionMatch: probe.profiles?.["production-ui"]?.revisionMatch ?? null,
    requestRevision: probe.profiles?.["production-ui"]?.requestRevision ?? null,
    responseRevision: probe.profiles?.["production-ui"]?.responseRevision ?? null,
    effectiveDebounceMs: probe.profiles?.["production-ui"]?.effectiveDebounceMs ?? null,
    debounceWaitMs: probe.profiles?.["production-ui"]?.debounceWaitMs ?? null,
    publicationWaitMs: probe.profiles?.["production-ui"]?.publicationWaitMs ?? null,
  },
  testPreload: {
    workerCreated: probe.profiles?.["test-preload"]?.workerCreated ?? null,
    noWorkerFlag: probe.profiles?.["test-preload"]?.noWorkerFlag ?? null,
  },
};
writeFileSync(path.join(here, "verify-worker-mode-probe-control.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify({ productionGreen, detectsDisabledWorker, detectsBadRevision, detectsFastDebounce }));

process.exit(productionGreen && detectsDisabledWorker && detectsBadRevision && detectsFastDebounce ? 0 : 1);