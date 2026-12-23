/** Хост анализа конфигурации: очередь правок, отбрасывание устаревших ответов. */

import { analyzeBlocks } from "./config-blocks.js";
import { checkConfiguration } from "./config-check.js";
import { inspectSections, resetInspectSectionsMemo } from "./section-compile.js";

const WORKER_MODULE = new URL("./config-analysis-worker.js", import.meta.url);

function hydrateReferenced(referenced) {
  if (referenced instanceof Set) return referenced;
  if (Array.isArray(referenced)) return new Set(referenced);
  return new Set();
}

function hydrateCheckedFromWorker(checked, text) {
  if (!checked || typeof checked?.structure?.contextAt === "function") return checked;
  const tokens = checked.tokens;
  const referenced = hydrateReferenced(checked.referenced);
  if (!Array.isArray(tokens) || typeof text !== "string") {
    return referenced === checked.referenced ? checked : { ...checked, referenced };
  }
  return { ...checked, referenced, structure: analyzeBlocks(text, { tokens }) };
}

export function createConfigAnalysisHost(options = {}) {
  const profileDefault = options.profile ?? "base";
  const engineHrefDefault = options.engineHref ?? "./index.js";
  const productionMode = options.productionMode ?? false;
  const allowSyncOnMain = options.allowSyncOnMain ?? !productionMode;
  let generation = 0;
  let worker = options.worker === false ? null : options.worker ?? null;
  let ownedWorker = false;
  const pending = new Map();
  let onResult = typeof options.onResult === "function" ? options.onResult : null;

  function attachWorker(instance) {
    const onMessage = (event) => {
      const message = event?.data ?? event;
      if (!message || message.kind !== "result") return;
      noteTestCheckDelivered(message);
      const slot = pending.get(message.id);
      if (!slot) return;
      pending.delete(message.id);
      if (message.generation !== generation) {
        slot.reject(new Error("analysis-stale-generation"));
        return;
      }
      slot.resolve(message);
    };
    const onError = () => {
      for (const [, slot] of pending) slot.reject(new Error("config-analysis-worker-failed"));
      pending.clear();
    };
    if (typeof instance.addEventListener === "function") {
      instance.addEventListener("message", onMessage);
      instance.addEventListener("error", onError);
    } else if (typeof instance.on === "function") {
      instance.on("message", (data) => onMessage({ data }));
      instance.on("error", onError);
    }
  }

  if (!worker && options.worker !== false && typeof Worker !== "undefined") {
    try {
      worker = new Worker(WORKER_MODULE, { type: "module" });
      ownedWorker = true;
      attachWorker(worker);
    } catch {
      worker = null;
    }
  } else if (worker) {
    attachWorker(worker);
  }

  function isAnalysisLifecycleError(error) {
    const message = error?.message ?? "";
    return message === "analysis-reset" || message === "analysis-disposed";
  }

  function analysisUnavailable() {
    return new Error("analysis-unavailable");
  }

  function inspectOnMainThread({ snapshot, profile = profileDefault, engineHref = engineHrefDefault }) {
    resetInspectSectionsMemo();
    return inspectSections(snapshot ?? {}, { profile, engineHref });
  }

  function noteTestCheckSchedule(delayMs, kind) {
    if (typeof globalThis === "undefined" || kind !== "check-section" || !(delayMs > 0)) return;
    globalThis.__configAnalysisTestScheduledCheckDelayMs = delayMs;
    globalThis.__configAnalysisTestCheckScheduledAt = Date.now();
  }

  function noteTestCheckDelivered(message) {
    if (typeof globalThis === "undefined" || !message?.checked) return;
    const at = Date.now();
    const diagnostics = message.checked?.diagnostics?.length ?? 0;
    const entry = {
      at,
      revision: message.revision,
      diagnostics,
    };
    globalThis.__configAnalysisTestLastCheckDeliveredAt = at;
    globalThis.__configAnalysisTestLastCheckRevision = message.revision;
    const log = globalThis.__configAnalysisTestCheckLog;
    if (Array.isArray(log)) log.push(entry);
    else globalThis.__configAnalysisTestCheckLog = [entry];
  }

  function peekTestWorkerDelayMs(kind) {
    if (typeof globalThis === "undefined") return 0;
    const keys = kind === "check-section"
      ? ["__configAnalysisDelayNextCheckMs"]
      : ["__configAnalysisDelayNextInspectMs", "__configAnalysisDelayNextMs"];
    for (const key of keys) {
      const delayMs = Number(globalThis[key]);
      if (Number.isFinite(delayMs) && delayMs > 0) return delayMs;
    }
    return 0;
  }

  function readTestWorkerDelayMs(kind) {
    if (typeof globalThis === "undefined") return 0;
    const keys = kind === "check-section"
      ? ["__configAnalysisDelayNextCheckMs"]
      : ["__configAnalysisDelayNextInspectMs", "__configAnalysisDelayNextMs"];
    for (const key of keys) {
      const delayMs = Number(globalThis[key]);
      if (!Number.isFinite(delayMs) || delayMs <= 0) continue;
      globalThis[key] = 0;
      return delayMs;
    }
    return 0;
  }

  function ensureWorkerForDelayedCheck() {
    if (worker || typeof Worker === "undefined") return;
    try {
      worker = new Worker(WORKER_MODULE, { type: "module" });
      ownedWorker = true;
      attachWorker(worker);
    } catch {
      worker = null;
    }
  }

  function post(kind, payload) {
    if (!worker) return Promise.resolve(null);
    const id = crypto.randomUUID();
    const delayMs = readTestWorkerDelayMs(kind);
    noteTestCheckSchedule(delayMs, kind);
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      try {
        worker.postMessage({
          kind,
          id,
          generation,
          profile: profileDefault,
          delayMs,
          ...payload,
        });
      } catch (error) {
        pending.delete(id);
        reject(error);
      }
    });
  }

  return {
    get active() {
      return worker != null;
    },
    setResultListener(listener) {
      onResult = typeof listener === "function" ? listener : null;
    },
    reset() {
      generation += 1;
      for (const [, slot] of pending) slot.reject(new Error("analysis-reset"));
      pending.clear();
      resetInspectSectionsMemo();
    },
    dispose() {
      generation += 1;
      for (const [, slot] of pending) slot.reject(new Error("analysis-disposed"));
      pending.clear();
      if (ownedWorker && worker) worker.terminate();
      worker = null;
      ownedWorker = false;
    },
    async checkSection({ revision, text, profile = profileDefault }) {
      if (!worker && peekTestWorkerDelayMs("check-section") > 0) {
        ensureWorkerForDelayedCheck();
      }
      if (!worker) {
        if (productionMode && !allowSyncOnMain) {
          throw analysisUnavailable();
        }
        const delayMs = readTestWorkerDelayMs("check-section");
        noteTestCheckSchedule(delayMs, "check-section");
        if (delayMs > 0) {
          await new Promise((resolve) => {
            setTimeout(resolve, delayMs);
          });
        }
        const checked = checkConfiguration(text, profile);
        noteTestCheckDelivered({ revision, checked });
        return { revision, checked };
      }
      const message = await post("check-section", { revision, text, profile });
      return {
        revision: message.revision,
        checked: hydrateCheckedFromWorker(message.checked, text),
      };
    },
    async inspectProject({ revision, snapshot, profile = profileDefault }) {
      if (!worker) {
        if (productionMode) throw analysisUnavailable();
        const inspected = inspectOnMainThread({ snapshot, profile });
        return { revision, inspected };
      }
      try {
        const message = await post("inspect-project", { revision, snapshot, profile, engineHref: engineHrefDefault });
        if (!message?.inspected) {
          if (productionMode) throw analysisUnavailable();
          const inspected = inspectOnMainThread({ snapshot, profile });
          return { revision, inspected };
        }
        return { revision: message.revision ?? revision, inspected: message.inspected };
      } catch (error) {
        if (isAnalysisLifecycleError(error)) throw error;
        if (productionMode) throw analysisUnavailable();
        const inspected = inspectOnMainThread({ snapshot, profile });
        return { revision, inspected };
      }
    },
    scheduleProjectInspect({ revision, snapshot, profile = profileDefault, onReady }) {
      const serial = generation;
      const finish = (outcome) => {
        if (serial !== generation) return;
        if (typeof onReady === "function") onReady(outcome);
        if (onResult) onResult(outcome);
      };
      const run = worker
        ? post("inspect-project", { revision, snapshot, profile, engineHref: engineHrefDefault })
            .then((message) => {
              if (!message?.inspected) {
                if (productionMode) throw analysisUnavailable();
                return { revision, inspected: inspectOnMainThread({ snapshot, profile }) };
              }
              return { revision: message.revision ?? revision, inspected: message.inspected };
            })
        : productionMode
          ? Promise.reject(analysisUnavailable())
          : Promise.resolve({
            revision,
            inspected: inspectOnMainThread({ snapshot, profile }),
          });
      void run.then(finish).catch((error) => {
        if (isAnalysisLifecycleError(error)) return;
        if (productionMode) return;
        finish({ revision, inspected: inspectOnMainThread({ snapshot, profile }) });
      });
      return { serial };
    },
  };
}