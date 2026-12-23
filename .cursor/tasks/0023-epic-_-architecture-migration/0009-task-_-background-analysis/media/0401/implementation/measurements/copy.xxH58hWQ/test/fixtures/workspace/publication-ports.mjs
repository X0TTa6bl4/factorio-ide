import { REV_R1 } from "./expected.mjs";
import { RUN_R, RUN_R_NEXT } from "./publication-expected.mjs";

export function attachPublicationPorts(bundle) {
  const runJournal = [];
  const analysisJournal = [];
  const networkJournal = [];
  const lifecycleJournal = {
    sessionResets: 0,
    cancelledSessionIds: [],
    cancelledTimers: [],
  };

  let runState = null;
  let confirmedAnalysis = null;
  let analysisError = null;
  let documentEdited = false;

  const runPort = {
    seed({ runId, tick, publicationOrder }) {
      runState = { runId, tick, publicationOrder, measurements: [], status: "current" };
      return cloneRun();
    },
    accept({ runId, tick, publicationOrder }) {
      if (!runState || runState.runId !== runId) {
        return { accepted: false, reason: "unknown-run" };
      }
      if (runState.tick === tick && runState.publicationOrder === publicationOrder) {
        return { accepted: false, reason: "duplicate" };
      }
      if (publicationOrder < runState.publicationOrder) {
        return { accepted: false, reason: "stale-order" };
      }
      runState = { ...runState, tick, publicationOrder };
      runJournal.push({ runId, tick, publicationOrder });
      return { accepted: true, state: cloneRun() };
    },
    deliverStale({ runId, tick, publicationOrder, measurements }) {
      if (!runState || runState.runId !== runId) {
        return { accepted: false, reason: "unknown-run" };
      }
      if (documentEdited || publicationOrder <= runState.publicationOrder) {
        return { accepted: false, reason: "stale" };
      }
      runState = { ...runState, measurements: [...measurements] };
      return { accepted: false, reason: "stale" };
    },
    startNew({ runId }) {
      runState = { runId, tick: 0, publicationOrder: 0, measurements: [], status: "current" };
      return cloneRun();
    },
    discard() {
      if (!runState) return;
      runState = { ...runState, status: "none", measurements: [] };
    },
    read() {
      return cloneRun();
    },
  };

  const analysisPort = {
    accept(candidate) {
      if (!isCompatible(candidate)) {
        analysisJournal.push({ type: "reject", candidate });
        return { accepted: false, reason: "incompatible" };
      }
      confirmedAnalysis = structuredClone(candidate);
      analysisError = null;
      analysisJournal.push({ type: "accept", candidate: confirmedAnalysis });
      return { accepted: true, snapshot: structuredClone(confirmedAnalysis) };
    },
    readConfirmed() {
      return confirmedAnalysis ? structuredClone(confirmedAnalysis) : null;
    },
    reportError(error) {
      analysisError = { ...error };
      analysisJournal.push({ type: "error", error: analysisError });
    },
    readError() {
      return analysisError ? { ...analysisError } : null;
    },
    readJournal() {
      return [...analysisJournal];
    },
  };

  const networkPort = {
    deliverSnapshot(intent) {
      networkJournal.push({ type: "deliver-snapshot", intent });
      if (intent.sessionId !== bundle.getDocument().sessionId) {
        return { accepted: false, reason: "stale-session" };
      }
      return { accepted: false, reason: "port-only" };
    },
    deliverPatch(intent) {
      networkJournal.push({ type: "deliver-patch", intent });
      if (intent.sessionId !== bundle.getDocument().sessionId) {
        return { accepted: false, reason: "stale-session" };
      }
      return { accepted: false, reason: "port-only" };
    },
    readJournal() {
      return [...networkJournal];
    },
  };

  function isCompatible(candidate) {
    if (!confirmedAnalysis) return true;
    const keys = [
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
    for (const key of keys) {
      if (candidate[key] !== confirmedAnalysis[key]) {
        return false;
      }
    }
    return true;
  }

  function cloneRun() {
    return runState ? structuredClone(runState) : null;
  }

  bundle.runPort = runPort;
  bundle.analysisPort = analysisPort;
  bundle.networkPort = networkPort;
  bundle.publicationJournal = {
    run: runJournal,
    analysis: analysisJournal,
    network: networkJournal,
    lifecycle: lifecycleJournal,
  };
  bundle.markDocumentEdited = () => {
    documentEdited = true;
  };

  const originalRelease = bundle.projectPort.releaseSession.bind(bundle.projectPort);
  bundle.projectPort.releaseSession = (sessionId) => {
    lifecycleJournal.sessionResets += 1;
    lifecycleJournal.cancelledSessionIds.push(sessionId);
    lifecycleJournal.cancelledTimers.push(`timer-${sessionId}`);
    originalRelease(sessionId);
  };

  return bundle;
}

export function seedRunR(runPort) {
  runPort.seed({ runId: RUN_R, tick: 2, publicationOrder: 8 });
}

export function baselineDocument(sessionId) {
  return {
    sessionId,
    revision: REV_R1,
    sectionId: "section-main",
    text: "Constant(enabled: true)",
  };
}