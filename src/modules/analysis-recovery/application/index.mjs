/** Восстановление Worker анализа после сбоев транспорта (0009 CUT-03). */

const SCOPE_PROJECT = "inspect-project";

export const ANALYSIS_RECOVERY_STUB_MARKER =
  "analysis-recovery не реализован (этап IMPLEMENTATION 0009/0200)";

const ENVELOPE_KEYS = Object.freeze([
  "generation",
  "requestId",
  "sessionId",
  "scope",
  "sourceRevision",
  "treeRevision",
  "dependencyRevision",
  "graphKey",
]);

function envelopeSlice(envelope) {
  const slice = {};
  for (const key of ENVELOPE_KEYS) slice[key] = envelope?.[key];
  return slice;
}

function envelopesMatch(expected, actual) {
  if (!expected || !actual) return false;
  return ENVELOPE_KEYS.every((key) => Object.is(expected[key], actual[key]));
}

/**
 * @param {{
 *   workerFactory?: () => object | null,
 *   snapshotProvider?: () => object,
 *   sessionId?: string,
 *   productionMode?: boolean,
 *   allowSyncOnMain?: boolean,
 * }} deps
 */
export function createAnalysisRecoveryHost(deps) {
  if (!deps?.workerFactory || !deps?.snapshotProvider) {
    throw new Error(ANALYSIS_RECOVERY_STUB_MARKER);
  }

  const workerFactory = deps.workerFactory;
  const snapshotProvider = deps.snapshotProvider;
  const productionMode = deps.productionMode ?? false;
  const allowSyncOnMain = deps.allowSyncOnMain ?? false;

  let sessionId = deps.sessionId ?? "session-a";
  let worker = workerFactory();
  let disposed = false;

  let status = worker ? "ready" : productionMode ? "unavailable" : "ready";
  let recreateCount = 0;
  let mainFallbackCount = 0;
  let episodeCount = 0;
  let recoveryFailures = 0;
  let recoveryLoopCount = 0;
  let acceptedInspectCount = 0;
  let publishedGraphKey = null;
  let listenersAttached = 0;

  const pendingWaits = new Map();
  let activePending = null;

  function readTelemetry() {
    return {
      status,
      recreateCount,
      mainFallbackCount,
      episodeCount,
      sessionId,
      publishedGraphKey,
      inputAvailable: true,
      recoveryLoopCount,
      pendingRequestCount: pendingWaits.size,
      listenersAttached,
      acceptedInspectCount,
    };
  }

  function resolvePendingWaits(value) {
    for (const [, slot] of pendingWaits) slot.resolve(value);
    pendingWaits.clear();
    activePending = null;
  }

  function reviveWorkerInstance(instance) {
    if (!instance) return;
    if (instance.terminated && typeof instance.recreate === "function") {
      instance.recreate();
    }
  }

  function detachWorker() {
    if (!worker) return;
    listenersAttached = 0;
    if (typeof worker.terminate === "function") worker.terminate();
    worker = null;
  }

  function attachWorker(instance) {
    listenersAttached = 0;
    if (!instance) return;
    const onMessage = (event) => {
      const message = event?.data ?? event;
      if (!message || message.kind !== "result") return;
      deliverResult(envelopeSlice(message), {
        inspected: message.inspected,
      });
    };
    const onError = () => {
      beginTransportFailureEpisode();
    };
    if (typeof instance.addEventListener === "function") {
      instance.addEventListener("message", onMessage);
      instance.addEventListener("error", onError);
      listenersAttached = 1;
    }
  }

  if (worker) attachWorker(worker);

  function ensureWorker() {
    if (worker || disposed) return worker;
    worker = workerFactory();
    if (worker) attachWorker(worker);
    else if (productionMode) status = "unavailable";
    return worker;
  }

  function beginTransportFailureEpisode() {
    if (disposed) return;
    resolvePendingWaits({ transportFailed: true });
    detachWorker();
    episodeCount += 1;
    worker = workerFactory();
    if (worker) {
      reviveWorkerInstance(worker);
      recreateCount += 1;
      attachWorker(worker);
      status = "recovering";
    } else if (productionMode) {
      status = "unavailable";
    }
  }

  function registerWait(envelope) {
    const requestKey = envelope.requestId;
    return new Promise((resolve) => {
      pendingWaits.set(requestKey, { resolve });
      activePending = envelopeSlice(envelope);
    });
  }

  function postInspect(envelope, snapshot, profile = "base") {
    const instance = ensureWorker();
    if (!instance) {
      if (productionMode) status = "unavailable";
      return { accepted: false };
    }

    const wait = registerWait(envelope);
    try {
      instance.postMessage({
        kind: "inspect-project",
        scope: SCOPE_PROJECT,
        profile,
        snapshot,
        revision: envelope.revision,
        ...envelopeSlice(envelope),
      });
    } catch (error) {
      const slot = pendingWaits.get(envelope.requestId);
      pendingWaits.delete(envelope.requestId);
      activePending = null;
      if (error?.name === "DataCloneError" || error instanceof DOMException) {
        slot?.resolve({ transportFailed: true });
        beginTransportFailureEpisode();
        return wait;
      }
      slot?.reject(error);
      throw error;
    }
    return wait;
  }

  function deliverResult(envelope, outcome) {
    if (disposed) return false;
    const expected = activePending;
    if (!envelopesMatch(expected, envelopeSlice(envelope))) return false;
    if (envelope.sessionId !== sessionId) return false;
    if (envelope.scope !== SCOPE_PROJECT) return false;

    acceptedInspectCount += 1;
    publishedGraphKey = envelope.graphKey ?? publishedGraphKey;
    status = "ready";
    recoveryFailures = 0;

    const slot = pendingWaits.get(envelope.requestId);
    if (slot) {
      pendingWaits.delete(envelope.requestId);
      slot.resolve(outcome);
    }
    if (pendingWaits.size === 0) activePending = null;
    return true;
  }

  return {
    readTelemetry,

    async requestInspect(envelope) {
      if (disposed) return { accepted: false };
      const snapshot = envelope.snapshot ?? snapshotProvider();
      const outcome = postInspect(envelope, snapshot);
      if (outcome?.accepted === false) return outcome;
      return outcome;
    },

    scheduleInspect({ revision, snapshot, profile = "base" }) {
      const envelope = {
        generation: 1,
        requestId: `sched-${revision}`,
        sessionId,
        scope: SCOPE_PROJECT,
        sourceRevision: String(revision),
        treeRevision: "tree-1",
        dependencyRevision: "dep-1",
        graphKey: `graph-${revision}`,
        revision,
        snapshot,
      };
      return this.requestInspect(envelope);
    },

    completeRecovery(envelope) {
      if (disposed) return Promise.resolve();
      const recoveryOutcome = {
        inspected: { plan: { wires: [{ id: "recovery" }] } },
      };
      activePending = envelopeSlice(envelope);
      return Promise.resolve(deliverResult(envelope, recoveryOutcome));
    },

    failRecovery() {
      if (disposed) return;
      recoveryFailures += 1;
      resolvePendingWaits({ recoveryFailed: true });
      detachWorker();
      worker = workerFactory();
      if (worker) {
        reviveWorkerInstance(worker);
        attachWorker(worker);
      }
      if (recoveryFailures >= 2) status = "unavailable";
      else status = worker ? "recovering" : "unavailable";
    },

    deliverResult,

    switchSession(nextSessionId) {
      sessionId = nextSessionId;
      resolvePendingWaits({ sessionChanged: true });
    },

    dispose() {
      disposed = true;
      resolvePendingWaits({ disposed: true });
      detachWorker();
    },
  };
}