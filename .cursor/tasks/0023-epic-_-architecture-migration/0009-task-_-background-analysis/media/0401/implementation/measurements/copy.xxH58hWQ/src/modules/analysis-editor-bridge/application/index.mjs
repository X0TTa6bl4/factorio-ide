/** Связка страницы configure с контроллером анализа (0009 CUT-02 / BG-READY). */

import { createAnalysisController } from "../../analysis-controller/application/index.mjs";
import { createAnalysisGraphPort } from "../../analysis-graph/application/index.mjs";
import { previewSectionWires } from "../../../section-compile.js";

export const ANALYSIS_EDITOR_BRIDGE_STUB_MARKER =
  "analysis-editor-bridge не реализован (этап IMPLEMENTATION 0009/0400)";

export function createBrowserClock() {
  return {
    now: () => Date.now(),
    set: () => {},
    setTimeout(handler, ms) {
      return globalThis.setTimeout(handler, ms);
    },
    clearTimeout(id) {
      globalThis.clearTimeout(id);
    },
  };
}

function connectionSignatures(snapshot) {
  const preview = previewSectionWires(snapshot);
  return (preview.editorTopology?.connections ?? [])
    .map((row) => `${row.blockLabel ?? row.name ?? ""}:${row.network ?? ""}:${row.direction ?? ""}`)
    .sort();
}

function buildWorkerOutcome(snapshot, envelope, inspected) {
  const graphKey = envelope.graphKey ?? "";
  return {
    ok: true,
    requestId: envelope.requestId,
    revision: { ...envelope, graphKey },
    publication: {
      graphKey,
      slices: inspected?.slices ?? [],
      portAttachments: inspected?.portAttachments ?? [],
      eventBindings: inspected?.eventBindings ?? [],
      globalOwnerSectionId: inspected?.globalOwnerSectionId ?? null,
      connections: connectionSignatures(snapshot),
    },
    inspected,
  };
}

/**
 * @param {{
 *   host: object,
 *   graphPort?: object,
 *   graphMetrics?: object,
 *   heavyDebounceMs?: number,
 *   sessionId?: string | (() => string),
 *   hooks: {
 *     readSnapshot: () => object,
 *     readSectionSourceKey: (snap: object) => string,
 *     readEditorProjectToken: () => string,
 *     readDependencyRevision?: () => string,
 *     readTreeRevision: (snap: object) => string,
 *     syncTopology: (snap: object, options: object) => object,
 *     applyHeavyResult: (args: { snapshot: object, inspected: object, sync: object, revisionEnvelope: object }) => void,
 *     isTextSynced: () => boolean,
 *     isEditorDocumentChecked?: () => boolean,
 *     awaitEditorAnalysisSettled?: () => Promise<void>,
 *     shouldPublishHeavy?: () => boolean,
 *     onHeavyConsumersMarked?: () => void,
 *   },
 * }} deps
 */
export function createAnalysisEditorBridge(deps) {
  if (!deps?.host || !deps?.hooks?.readSnapshot) {
    throw new Error(ANALYSIS_EDITOR_BRIDGE_STUB_MARKER);
  }

  const host = deps.host;
  const hooks = deps.hooks;
  const heavyDebounceMs = deps.heavyDebounceMs ?? 1000;
  const readSessionId = typeof deps.sessionId === "function"
    ? deps.sessionId
    : () => deps.sessionId ?? "session-default";

  let acceptedRevision = null;
  let consumerRevision = null;
  let diagnosticsRevision = null;
  let panelRevision = null;
  let indexRevision = null;
  let pendingEnvelope = null;
  let latestHeavyRequestId = null;
  let graphSettled = false;
  let heavyInFlight = false;
  let heavyPromise = null;
  let requestCounter = 0;
  let ready = false;

  const journal = {
    mode: heavyDebounceMs > 0 ? "debounced" : "immediate",
    debounceMs: heavyDebounceMs,
    requests: [],
  };

  function revisionToken(envelope) {
    if (!envelope) return null;
    return `${envelope.graphKey ?? ""}\u0000${envelope.sourceRevision ?? ""}`;
  }

  function buildEnvelope(snapshot, sync, overrides = {}) {
    return {
      sessionId: readSessionId(),
      requestId: overrides.requestId ?? `req-${++requestCounter}`,
      generation: overrides.generation ?? 1,
      scope: "project",
      sectionId: snapshot?.active ?? null,
      sourceRevision: sync?.sourceRevision ?? "",
      treeRevision: hooks.readTreeRevision(snapshot) ?? sync?.sourceRevision ?? "",
      dependencyRevision: hooks.readDependencyRevision?.() ?? hooks.readEditorProjectToken() ?? "",
      graphKey: sync?.graphKey ?? "",
      ...overrides,
    };
  }

  function syncEnvelopePair(overrides = {}) {
    const snapshot = hooks.readSnapshot();
    const heavySync = hooks.syncTopology(snapshot, {
      sourceRevision: hooks.readSectionSourceKey(snapshot),
      pendingRevision: hooks.readEditorProjectToken(),
      refreshPresentation: "light",
    });
    const lightSync = hooks.syncTopology(snapshot, {
      sourceRevision: hooks.readEditorProjectToken(),
      pendingRevision: hooks.readEditorProjectToken(),
      refreshPresentation: "light",
    });
    return {
      heavy: buildEnvelope(snapshot, heavySync, overrides),
      light: buildEnvelope(snapshot, lightSync, overrides),
    };
  }

  function acceptedMatchesCurrent() {
    if (!acceptedRevision) return false;
    const pair = syncEnvelopePair();
    return revisionToken(pair.heavy) === acceptedRevision
      || revisionToken(pair.light) === acceptedRevision;
  }

  function envelopeCorrelates(envelope, { requestId = null } = {}) {
    if (!envelope) return false;
    if (envelope.sessionId !== readSessionId()) return false;
    const snapshot = hooks.readSnapshot();
    const dependencyRevision = hooks.readDependencyRevision?.() ?? hooks.readEditorProjectToken() ?? "";
    const treeRevision = hooks.readTreeRevision(snapshot) ?? "";
    if (envelope.dependencyRevision !== dependencyRevision) return false;
    if (envelope.treeRevision !== treeRevision) return false;
    if (!hooks.isTextSynced()) return false;
    const pair = syncEnvelopePair();
    const incoming = revisionToken(envelope);
    if (incoming !== revisionToken(pair.heavy) && incoming !== revisionToken(pair.light)) {
      return false;
    }
    if (requestId != null && latestHeavyRequestId != null && requestId !== latestHeavyRequestId) {
      return false;
    }
    if (pendingEnvelope && pendingEnvelope.requestId !== envelope.requestId) return false;
    return true;
  }

  function markConsumers(envelope) {
    const token = revisionToken(envelope);
    acceptedRevision = token;
    consumerRevision = token;
    const hasSurfaceHooks = typeof hooks.readDiagnosticsRevision === "function"
      || typeof hooks.readPanelRevision === "function"
      || typeof hooks.readIndexRevision === "function";
    if (!hasSurfaceHooks) {
      diagnosticsRevision = token;
      panelRevision = token;
      indexRevision = token;
    }
    ready = true;
    graphSettled = true;
    pendingEnvelope = null;
    heavyInFlight = false;
    latestHeavyRequestId = envelope.requestId ?? latestHeavyRequestId;
  }

  function recordHeavyJournal(envelope) {
    journal.requests.push({
      requestId: envelope.requestId,
      graphKey: envelope.graphKey,
      acceptedAt: Date.now(),
    });
  }

  function recordSurfaceRevisions(overrides = {}) {
    if (typeof overrides.diagnostics === "string") diagnosticsRevision = overrides.diagnostics;
    if (typeof overrides.panel === "string") panelRevision = overrides.panel;
    if (typeof overrides.index === "string") indexRevision = overrides.index;
  }

  function markPending(envelope) {
    pendingEnvelope = envelope;
    ready = false;
    graphSettled = false;
  }

  async function executeHeavy(envelope, requestId) {
    heavyInFlight = true;
    markPending(envelope);
    latestHeavyRequestId = requestId ?? envelope?.requestId ?? latestHeavyRequestId;
    const run = async () => {
      const snapshot = hooks.readSnapshot();
      if (!hooks.isTextSynced()) {
        heavyInFlight = false;
        pendingEnvelope = null;
        return { ok: false, reason: "text-diverged" };
      }
      try {
        const publishDeadline = Date.now() + 8000;
        while (Date.now() < publishDeadline) {
          if (typeof hooks.awaitEditorAnalysisSettled === "function") {
            await hooks.awaitEditorAnalysisSettled();
          }
          if (hooks.shouldPublishHeavy?.() !== false) break;
          await new Promise((resolve) => {
            globalThis.setTimeout(resolve, 40);
          });
        }
        if (hooks.shouldPublishHeavy?.() === false) {
          heavyInFlight = false;
          pendingEnvelope = null;
          graphSettled = graphSettled && acceptedMatchesCurrent();
          return { ok: false, reason: "withheld-editor" };
        }
        if (!envelopeCorrelates(envelope, { requestId })) {
          heavyInFlight = false;
          pendingEnvelope = null;
          graphSettled = graphSettled && acceptedMatchesCurrent();
          return { ok: false, reason: "stale-before-inspect" };
        }
        const inspectedOutcome = await host.inspectProject({
          revision: envelope.sourceRevision,
          snapshot,
        });
        if (!hooks.isTextSynced()) {
          heavyInFlight = false;
          pendingEnvelope = null;
          return { ok: false, reason: "stale-after-inspect" };
        }
        if (!envelopeCorrelates(envelope, { requestId })) {
          heavyInFlight = false;
          pendingEnvelope = null;
          graphSettled = graphSettled && acceptedMatchesCurrent();
          return { ok: false, reason: "stale-after-inspect" };
        }
        const sync = hooks.syncTopology(snapshot, {
          sourceRevision: envelope.sourceRevision,
          pendingRevision: hooks.readEditorProjectToken(),
          refreshPresentation: true,
        });
        const inspected = inspectedOutcome.inspected;
        const workerOutcome = buildWorkerOutcome(snapshot, { ...envelope, requestId }, inspected);
        if (!envelopeCorrelates(envelope, { requestId })) {
          heavyInFlight = false;
          pendingEnvelope = null;
          graphSettled = graphSettled && acceptedMatchesCurrent();
          return { ok: false, reason: "stale-before-apply" };
        }
        hooks.applyHeavyResult({
          snapshot,
          inspected,
          sync,
          revisionEnvelope: envelope,
        });
        if (!envelopeCorrelates(envelope, { requestId })) {
          heavyInFlight = false;
          pendingEnvelope = null;
          graphSettled = graphSettled && acceptedMatchesCurrent();
          return { ok: false, reason: "stale-after-apply" };
        }
        const allowPublication = envelopeCorrelates(envelope, { requestId });
        const acceptResult = graphPort.acceptWorkerPublication({
          snapshot,
          outcome: workerOutcome,
          allowPublication,
        });
        if (!acceptResult?.accepted) {
          heavyInFlight = false;
          pendingEnvelope = null;
          return { ok: false, reason: acceptResult?.reason ?? "publication-rejected" };
        }
        recordHeavyJournal(envelope);
        markConsumers(envelope);
        hooks.onHeavyConsumersMarked?.();
        return { ok: true, revision: envelope, requestId };
      } catch (error) {
        heavyInFlight = false;
        pendingEnvelope = null;
        return { ok: false, reason: error?.message ?? "inspect-failed" };
      }
    };
    heavyPromise = run();
    return heavyPromise;
  }

  async function waitHeavyPipeline(timeoutMs = 30_000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (heavyPromise) {
        try {
          await heavyPromise;
        } catch {
          /* тяжёлый запрос завершился с ошибкой */
        }
        heavyPromise = null;
        return;
      }
      const telemetry = controller.readTelemetry();
      if (!heavyInFlight && !pendingEnvelope && telemetry.heavyDueAt == null) return;
      await new Promise((resolve) => {
        globalThis.setTimeout(resolve, 40);
      });
    }
  }

  const transport = {
    async checkSection() {
      return { ok: true };
    },
    inspectProject(payload) {
      const envelope = payload?.revision;
      const requestId = payload?.requestId;
      return executeHeavy(envelope, requestId);
    },
  };

  const controller = createAnalysisController({
    clock: createBrowserClock(),
    transport,
    heavyDebounceMs,
    sessionId: readSessionId(),
  });

  const graphPort = deps.graphPort ?? createAnalysisGraphPort({
    controller,
    metrics: deps.graphMetrics ?? {
      fullGraphKeys: 0,
      probeSectionBundles: 0,
      inspectSectionsOnMain: 0,
      acceptedRequestIds: [],
    },
  });

  let topologySyncChain = Promise.resolve();
  let topologySyncEpoch = 0;

  async function awaitScheduledHeavy() {
    if (heavyDebounceMs === 0) {
      await controller.runExplicitInspect({ at: Date.now() });
      await waitHeavyPipeline();
      return;
    }
    await new Promise((resolve) => {
      globalThis.setTimeout(resolve, heavyDebounceMs + 100);
    });
    await controller.flushDueTimers({ at: Date.now() });
    if (!heavyInFlight && !heavyPromise) {
      await controller.runExplicitInspect({ at: Date.now() });
    }
    await waitHeavyPipeline(45_000);
  }

  const api = {
    controller,
    graphPort,

    notifyTopologySync(sync, { immediate = false, whenSettled = null } = {}) {
      const epoch = ++topologySyncEpoch;
      topologySyncChain = topologySyncChain.then(async () => {
        try {
          if (!sync || epoch !== topologySyncEpoch) return;
          ready = false;
          graphSettled = false;
          const snapshot = hooks.readSnapshot();
          const envelope = buildEnvelope(snapshot, sync);
          const graphChanged = sync.needsHeavy === true;
          if (graphChanged) {
            await controller.notifyInput({
              at: Date.now(),
              label: "topology-sync",
              sectionId: snapshot?.active ?? null,
              sourceRevision: sync.sourceRevision,
              graphKey: sync.graphKey,
              graphChanged: true,
              text: "",
              revision: envelope,
            });
            if (immediate || heavyDebounceMs === 0) {
              await controller.runExplicitInspect({ at: Date.now() });
              await waitHeavyPipeline();
            } else {
              await awaitScheduledHeavy();
            }
            if (epoch !== topologySyncEpoch) return;
          } else if (epoch === topologySyncEpoch) {
            markConsumers(envelope);
            hooks.onHeavyConsumersMarked?.();
          }
        } finally {
          if (typeof whenSettled === "function") whenSettled();
        }
      }).catch(() => {
        if (typeof whenSettled === "function") whenSettled();
      });
      return topologySyncChain;
    },

    noteLightPublication(sync) {
      if (!sync) return;
      const snapshot = hooks.readSnapshot();
      const envelope = buildEnvelope(snapshot, sync, { requestId: `light-${++requestCounter}` });
      markConsumers(envelope);
    },

    async ensureInitialGraph(sync) {
      if (!sync) return;
      const snapshot = hooks.readSnapshot();
      const envelope = buildEnvelope(snapshot, sync, { requestId: "confirm-initial" });
      await controller.confirmGraph({ at: Date.now(), revision: envelope, label: "initial" });
      if (sync.needsHeavy) {
        await api.notifyTopologySync(sync, { immediate: true });
      } else {
        markConsumers(envelope);
      }
    },

    readAcceptedRevision() {
      return acceptedRevision;
    },

    readConsumerRevision() {
      return consumerRevision;
    },

    readDiagnosticsRevision() {
      if (typeof hooks.readDiagnosticsRevision === "function") {
        return hooks.readDiagnosticsRevision();
      }
      return diagnosticsRevision ?? consumerRevision;
    },

    readPanelRevision() {
      if (typeof hooks.readPanelRevision === "function") {
        return hooks.readPanelRevision();
      }
      return panelRevision ?? consumerRevision;
    },

    readIndexRevision() {
      if (typeof hooks.readIndexRevision === "function") {
        return hooks.readIndexRevision();
      }
      return indexRevision ?? consumerRevision;
    },

    markSurfaceRevisions(overrides) {
      recordSurfaceRevisions(overrides ?? {});
    },

    isTopologyPublicationReady() {
      return ready && graphSettled && acceptedMatchesCurrent();
    },

    isGraphSettled() {
      if (!api.isTopologyPublicationReady()) return false;
      if (typeof hooks.isEditorDocumentChecked === "function" && !hooks.isEditorDocumentChecked()) {
        return false;
      }
      return true;
    },

    isReady() {
      if (heavyInFlight) return false;
      if (pendingEnvelope) return false;
      const telemetry = controller.readTelemetry();
      if (telemetry.heavyDueAt != null && telemetry.heavyDueAt > Date.now()) return false;
      if (!ready) return false;
      return acceptedMatchesCurrent();
    },

    readJournal() {
      return { ...journal, requests: [...journal.requests] };
    },

    awaitSyncSettled() {
      return topologySyncChain;
    },

    deliverStaleForTest(staleRevision) {
      const beforeAccepted = acceptedRevision;
      const beforeReady = ready;
      const beforeSettled = graphSettled;
      const envelope = {
        sessionId: readSessionId(),
        requestId: staleRevision?.requestId ?? "stale-test",
        graphKey: staleRevision?.graphKey ?? "stale-graph",
        sourceRevision: "stale-src",
        treeRevision: "stale-tree",
        dependencyRevision: "stale-dep",
        sectionId: null,
      };
      const outcome = {
        ok: true,
        requestId: envelope.requestId,
        revision: envelope,
        publication: { graphKey: envelope.graphKey, slices: [], connections: [] },
      };
      const allowPublication = envelopeCorrelates(envelope);
      const acceptResult = graphPort.acceptWorkerPublication({
        snapshot: hooks.readSnapshot(),
        outcome,
        allowPublication,
      });
      const accepted = Boolean(acceptResult?.accepted);
      acceptedRevision = beforeAccepted;
      consumerRevision = beforeAccepted;
      ready = beforeReady;
      graphSettled = beforeSettled;
      return { delivered: true, accepted };
    },

    async bootstrapFromPage() {
      const snapshot = hooks.readSnapshot();
      const sync = hooks.syncTopology(snapshot, {
        sourceRevision: hooks.readSectionSourceKey(snapshot),
        pendingRevision: hooks.readEditorProjectToken(),
        refreshPresentation: true,
      });
      await api.ensureInitialGraph(sync);
    },

    readPendingTopology() {
      return heavyInFlight || Boolean(pendingEnvelope);
    },

    reset() {
      controller.dispose();
      acceptedRevision = null;
      consumerRevision = null;
      pendingEnvelope = null;
      graphSettled = false;
      heavyInFlight = false;
      ready = false;
    },
  };

  return api;
}