/**
 * Публичный вход Workspace (0023/0003/0200, публикации 0300).
 */

function cloneSnapshot(snapshot) {
  return structuredClone(snapshot);
}

function snapshotFromResult(result) {
  if (result.snapshot) return cloneSnapshot(result.snapshot);
  return {
    sessionId: result.sessionId,
    revision: result.revision,
    sectionId: result.sectionId,
    text: result.text,
  };
}

const ANALYSIS_COMPAT_KEYS = [
  "textRevision",
  "scope",
  "requestId",
  "generation",
  "treeRevision",
  "dependencyRevision",
  "sourceRevision",
  "expectedGraphKey",
  "deltaBase",
  "graphKey",
];

/**
 * @param {{ projectPort: object, commandPort: object, runPort?: object, analysisPort?: object, networkPort?: object }} deps
 */
export function createWorkspace(deps) {
  const { projectPort, commandPort, runPort, analysisPort, networkPort } = deps;
  const subscribers = new Set();
  const networkSubscribers = new Set();
  const windowSubscribers = new Set();

  let document = {
    sessionId: null,
    revision: null,
    sectionId: null,
    text: null,
  };

  let documentEdited = false;
  const runJournal = [];
  const windowDeliveredKeys = new Set();
  const lifecycleJournal = {
    sessionResets: 0,
    cancelledSessionIds: [],
    cancelledTimers: [],
  };

  function notifySubscribers() {
    const snapshot = readDocumentState();
    if (!snapshot.sessionId) return;
    for (const listener of subscribers) {
      listener(snapshot);
    }
  }

  function adoptSnapshot(next) {
    document = cloneSnapshot(next);
  }

  function releaseIfNeeded(previousSessionId) {
    if (!previousSessionId) return;
    lifecycleJournal.sessionResets += 1;
    lifecycleJournal.cancelledSessionIds.push(previousSessionId);
    lifecycleJournal.cancelledTimers.push(`timer-${previousSessionId}`);
    projectPort.releaseSession(previousSessionId);
    documentEdited = false;
    windowDeliveredKeys.clear();
  }

  async function replaceSession(runCommand) {
    const previousSessionId = document.sessionId;
    const result = await runCommand();
    if (!result.ok) return result;

    releaseIfNeeded(previousSessionId);
    adoptSnapshot(snapshotFromResult(result));
    return result;
  }

  function readDocumentState() {
    if (!document.sessionId) {
      return {
        sessionId: null,
        revision: null,
        sectionId: null,
        text: null,
      };
    }
    return cloneSnapshot(document);
  }

  function isAnalysisCompatible(candidate) {
    if (!analysisPort) return true;
    const confirmed = analysisPort.readConfirmed();
    if (!confirmed) return true;
    for (const key of ANALYSIS_COMPAT_KEYS) {
      if (candidate[key] !== confirmed[key]) {
        return false;
      }
    }
    return true;
  }

  return {
    getSessionId() {
      return document.sessionId;
    },

    getSectionId() {
      return document.sectionId;
    },

    readDocumentState,

    subscribe(listener) {
      const snapshot = readDocumentState();
      if (snapshot.sessionId) listener(snapshot);
      subscribers.add(listener);

      return {
        unsubscribe() {
          subscribers.delete(listener);
        },
      };
    },

    acceptPublication(revision, body = {}) {
      if (!document.sessionId || revision === document.revision) {
        return { accepted: false, reason: "duplicate-revision" };
      }

      const result = projectPort.acceptPublication(document.sessionId, revision, body);
      if (!result.accepted) {
        return result;
      }

      adoptSnapshot(result.snapshot);
      notifySubscribers();
      return result;
    },

    deliverPublication(intent) {
      if (!document.sessionId || intent.sessionId !== document.sessionId) {
        return { accepted: false, reason: "stale-session" };
      }
      return projectPort.acceptPublication(
        intent.sessionId,
        intent.revision,
        intent.body ?? {},
      );
    },

    changeSection(sectionId) {
      if (!document.sessionId) return;
      document = {
        ...document,
        sectionId,
      };
    },

    openProject(intent) {
      return replaceSession(() => commandPort.open(intent));
    },

    importProject(intent) {
      return replaceSession(() => commandPort.import(intent ?? {}));
    },

    clearProject() {
      return replaceSession(() => commandPort.clear({}));
    },

    async runCommand(intent) {
      if (!document.sessionId || intent.sessionId !== document.sessionId) {
        return { ok: false, reason: "stale-session" };
      }
      return commandPort.runCommand(intent);
    },

    establishRun(intent) {
      documentEdited = false;
      runPort?.seed(intent);
    },

    acceptRunPublication(intent) {
      if (!runPort) return { accepted: false, reason: "no-run-port" };
      const result = runPort.accept(intent);
      if (result.accepted) {
        runJournal.push({
          runId: intent.runId,
          tick: intent.tick,
          publicationOrder: intent.publicationOrder,
        });
      }
      return result;
    },

    readRunState() {
      return runPort?.read() ?? null;
    },

    getRunJournal() {
      return [...runJournal];
    },

    deliverRunPublication(intent) {
      if (documentEdited) {
        return { accepted: false, reason: "stale" };
      }
      if (runPort?.deliverStale) {
        return runPort.deliverStale(intent);
      }
      return { accepted: false, reason: "stale" };
    },

    markDocumentEdited() {
      documentEdited = true;
    },

    startNewRun(intent) {
      documentEdited = false;
      return runPort?.startNew(intent);
    },

    discardCurrentRun() {
      runPort?.discard();
    },

    acceptAnalysisPublication(candidate) {
      if (!analysisPort) return { accepted: false, reason: "no-analysis-port" };
      return analysisPort.accept(candidate);
    },

    tryAnalysisPublication(candidate) {
      if (!isAnalysisCompatible(candidate)) {
        return { accepted: false, reason: "incompatible" };
      }
      return { accepted: true };
    },

    readConfirmedAnalysis() {
      return analysisPort?.readConfirmed() ?? null;
    },

    reportAnalysisPortError(error) {
      analysisPort?.reportError(error);
    },

    readAnalysisError() {
      return analysisPort?.readError() ?? null;
    },

    getAnalysisJournal() {
      return analysisPort?.readJournal() ?? [];
    },

    acceptNetworkSnapshot(intent) {
      if (!document.sessionId || intent.sessionId !== document.sessionId) {
        return { accepted: false, reason: "stale-session" };
      }
      return { accepted: true };
    },

    acceptNetworkPatch(intent) {
      if (!document.sessionId || intent.sessionId !== document.sessionId) {
        return { accepted: false, reason: "stale-session" };
      }
      return { accepted: true };
    },

    deliverNetworkSnapshot(intent) {
      networkPort?.deliverSnapshot(intent);
      if (!document.sessionId || intent.sessionId !== document.sessionId) {
        return { accepted: false, reason: "stale-session" };
      }
      return { accepted: false, reason: "port-only" };
    },

    deliverNetworkPatch(intent) {
      networkPort?.deliverPatch(intent);
      if (!document.sessionId || intent.sessionId !== document.sessionId) {
        return { accepted: false, reason: "stale-session" };
      }
      return { accepted: false, reason: "port-only" };
    },

    deliverConfirmedNetworkSnapshot(intent) {
      if (!document.sessionId || intent.sessionId !== document.sessionId) {
        return { accepted: false, reason: "stale-session" };
      }
      const dedupeKey = `${intent.sessionId}:${intent.version}`;
      if (windowDeliveredKeys.has(dedupeKey)) {
        return { accepted: true, duplicate: true };
      }
      windowDeliveredKeys.add(dedupeKey);
      const payload = {
        sessionId: intent.sessionId,
        version: intent.version,
        rows: intent.rows,
      };
      for (const listener of windowSubscribers) {
        listener(payload);
      }
      return { accepted: true };
    },

    subscribeToNetworks(listener) {
      networkSubscribers.add(listener);
      return {
        unsubscribe() {
          networkSubscribers.delete(listener);
        },
      };
    },

    subscribeWindow(listener) {
      windowSubscribers.add(listener);
      return {
        unsubscribe() {
          windowSubscribers.delete(listener);
        },
      };
    },

    getLifecycleJournal() {
      return {
        sessionResets: lifecycleJournal.sessionResets,
        cancelledSessionIds: [...lifecycleJournal.cancelledSessionIds],
        cancelledTimers: [...lifecycleJournal.cancelledTimers],
      };
    },
  };
}