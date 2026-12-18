/** Хост анализа конфигурации: очередь правок, отбрасывание устаревших ответов. */

import { checkConfiguration } from "./config-check.js";
import { inspectSections, resetInspectSectionsMemo } from "./section-compile.js";

const WORKER_MODULE = new URL("./config-analysis-worker.js", import.meta.url);

export function createConfigAnalysisHost(options = {}) {
  const profileDefault = options.profile ?? "base";
  const engineHrefDefault = options.engineHref ?? "./index.js";
  let generation = 0;
  let worker = options.worker ?? null;
  let ownedWorker = false;
  const pending = new Map();
  let onResult = typeof options.onResult === "function" ? options.onResult : null;

  function attachWorker(instance) {
    const onMessage = (event) => {
      const message = event?.data ?? event;
      if (!message || message.kind !== "result") return;
      const slot = pending.get(message.id);
      if (!slot) return;
      pending.delete(message.id);
      if (message.generation !== generation) return;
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

  function inspectOnMainThread({ snapshot, profile = profileDefault, engineHref = engineHrefDefault }) {
    resetInspectSectionsMemo();
    return inspectSections(snapshot ?? {}, { profile, engineHref });
  }

  function post(kind, payload) {
    if (!worker) return Promise.resolve(null);
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      try {
        worker.postMessage({
          kind,
          id,
          generation,
          profile: profileDefault,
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
      if (!worker) {
        return { revision, checked: checkConfiguration(text, profile) };
      }
      const message = await post("check-section", { revision, text, profile });
      const outcome = { revision: message.revision, checked: message.checked };
      if (onResult) onResult(outcome);
      return outcome;
    },
    async inspectProject({ revision, snapshot, profile = profileDefault }) {
      if (!worker) {
        const inspected = inspectOnMainThread({ snapshot, profile });
        return { revision, inspected };
      }
      try {
        const message = await post("inspect-project", { revision, snapshot, profile, engineHref: engineHrefDefault });
        if (!message?.inspected) {
          const inspected = inspectOnMainThread({ snapshot, profile });
          return { revision, inspected };
        }
        return { revision: message.revision ?? revision, inspected: message.inspected };
      } catch (error) {
        if (isAnalysisLifecycleError(error)) throw error;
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
                return { revision, inspected: inspectOnMainThread({ snapshot, profile }) };
              }
              return { revision: message.revision ?? revision, inspected: message.inspected };
            })
        : Promise.resolve({
          revision,
          inspected: inspectOnMainThread({ snapshot, profile }),
        });
      void run.then(finish).catch((error) => {
        if (isAnalysisLifecycleError(error)) return;
        finish({ revision, inspected: inspectOnMainThread({ snapshot, profile }) });
      });
      return { serial };
    },
  };
}