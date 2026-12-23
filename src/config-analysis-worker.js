/** Worker: разбор конфигурации и инспекция разделов проекта. */

import { checkConfiguration } from "./config-check.js";
import { serializableChecked, serializableInspected } from "./config-analysis-transfer.js";
import { packWorkbenchDraft } from "./draft-store.js";
import { wireGraphKey } from "./incremental-topology.js";
import { inspectSections, inspectSectionsWorkCount, probeSectionBundles, resetInspectSectionsMemo } from "./section-compile.js";

function deliver(port, payload) {
  port.postMessage(payload);
}

const workerBudget = {
  configurationCheck: 0,
  sectionVisits: 0,
  fullTreeScans: 0,
  fullGraphKeys: 0,
  topologyBuilds: 0,
};

function readWorkerBudgetDelta() {
  const scans = inspectSectionsWorkCount();
  const delta = {
    configurationCheck: workerBudget.configurationCheck,
    sectionVisits: workerBudget.sectionVisits,
    fullTreeScans: scans,
    fullGraphKeys: workerBudget.fullGraphKeys,
    topologyBuilds: workerBudget.topologyBuilds,
  };
  workerBudget.configurationCheck = 0;
  workerBudget.sectionVisits = 0;
  workerBudget.fullGraphKeys = 0;
  workerBudget.topologyBuilds = 0;
  return delta;
}

function runDelayed(delayMs, run) {
  if (Number.isFinite(delayMs) && delayMs > 0) {
    setTimeout(run, delayMs);
    return;
  }
  run();
}

function handleMessage(port, data) {
  if (!data || typeof data !== "object") return;
  if (data.kind === "check-section") {
    const delayMs = Number(data.delayMs);
    runDelayed(delayMs, () => {
      workerBudget.configurationCheck += 1;
      const checked = checkConfiguration(data.text, data.profile ?? "base");
      deliver(port, {
        kind: "result",
        id: data.id,
        generation: data.generation,
        revision: data.revision,
        checked: serializableChecked(checked),
        budget: readWorkerBudgetDelta(),
      });
    });
    return;
  }
  if (data.kind === "inspect-project") {
    const delayMs = Number(data.delayMs);
    runDelayed(delayMs, () => {
      resetInspectSectionsMemo();
      const snapshot = data.snapshot ?? {};
      const profile = data.profile ?? "base";
      const engineHref = data.engineHref ?? "./index.js";
      const inspected = inspectSections(snapshot, { profile, engineHref });
      const probed = probeSectionBundles(snapshot, { profile, engineHref });
      wireGraphKey(snapshot, probed.bundles, probed.tree, probed.sections);
      workerBudget.fullGraphKeys += 1;
      const sectionCount = probed.sections?.length ?? 0;
      workerBudget.sectionVisits += sectionCount * 2;
      workerBudget.topologyBuilds += 1;
      workerBudget.fullTreeScans = inspectSectionsWorkCount();
      deliver(port, {
        kind: "result",
        id: data.id,
        generation: data.generation,
        revision: data.revision,
        inspected: serializableInspected(inspected),
        budget: readWorkerBudgetDelta(),
      });
    });
    return;
  }
  if (data.kind === "pack-draft") {
    const delayMs = Number(data.delayMs);
    runDelayed(delayMs, () => {
      const snapshot = data.snapshot ?? {};
      const packed = packWorkbenchDraft(snapshot);
      deliver(port, {
        kind: "result",
        id: data.id,
        generation: data.generation,
        revision: data.revision,
        draft: packed ? { snapshot: packed } : null,
        budget: readWorkerBudgetDelta(),
      });
    });
  }
}

export function installConfigAnalysisWorker(scope) {
  if (!scope || typeof scope.addEventListener !== "function") return false;
  scope.addEventListener("message", (event) => handleMessage(scope, event.data));
  return true;
}

function boot(scope) {
  if (scope && typeof scope.addEventListener === "function") installConfigAnalysisWorker(scope);
}

if (typeof globalThis !== "undefined" && globalThis.WorkerGlobalScope) {
  boot(globalThis);
} else {
  import("node:worker_threads").then(({ parentPort }) => {
    if (!parentPort) return;
    boot({
      addEventListener(type, listener) {
        if (type === "message") parentPort.on("message", (data) => listener({ data }));
        else if (type === "error") parentPort.on("error", listener);
      },
      postMessage(payload) {
        parentPort.postMessage(payload);
      },
    });
  }).catch(() => {});
}