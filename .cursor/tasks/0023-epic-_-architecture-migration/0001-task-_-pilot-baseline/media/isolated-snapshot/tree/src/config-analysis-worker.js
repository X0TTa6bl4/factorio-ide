/** Worker: разбор конфигурации и инспекция разделов проекта. */

import { checkConfiguration } from "./config-check.js";
import { serializableChecked, serializableInspected } from "./config-analysis-transfer.js";
import { inspectSections, resetInspectSectionsMemo } from "./section-compile.js";

function deliver(port, payload) {
  port.postMessage(payload);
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
      const checked = checkConfiguration(data.text, data.profile ?? "base");
      deliver(port, {
        kind: "result",
        id: data.id,
        generation: data.generation,
        revision: data.revision,
        checked: serializableChecked(checked),
      });
    });
    return;
  }
  if (data.kind === "inspect-project") {
    const delayMs = Number(data.delayMs);
    runDelayed(delayMs, () => {
      resetInspectSectionsMemo();
      const inspected = inspectSections(data.snapshot ?? {}, {
        profile: data.profile ?? "base",
        engineHref: data.engineHref ?? "./index.js",
      });
      deliver(port, {
        kind: "result",
        id: data.id,
        generation: data.generation,
        revision: data.revision,
        inspected: serializableInspected(inspected),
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