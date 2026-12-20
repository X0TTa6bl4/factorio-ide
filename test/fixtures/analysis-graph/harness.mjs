import { createAnalysisGraphPort } from "../../../src/modules/analysis-graph/application/index.mjs";
import { createControllerHarness } from "../analysis-controller/harness.mjs";
import { HEAVY_DEBOUNCE_MS, SESSION_GRAPH } from "./expected.mjs";
import { createGraphApplyMetrics } from "./metrics.mjs";
import { buildWorkerPublication, revisionEnvelope } from "./worker-oracle.mjs";
import { fullWireGraphKey } from "../publications/graph-slices-oracle.mjs";

export function createAnalysisGraphHarness(options = {}) {
  const base = createControllerHarness({
    sessionId: options.sessionId ?? SESSION_GRAPH,
    heavyDebounceMs: options.heavyDebounceMs ?? HEAVY_DEBOUNCE_MS,
  });
  const metrics = options.metrics ?? createGraphApplyMetrics();
  const graphPort = createAnalysisGraphPort({
    controller: base.controller,
    metrics,
  });
  let snapshot = options.snapshot ?? null;
  return {
    ...base,
    metrics,
    graphPort,
    setSnapshot(next) {
      snapshot = structuredClone(next);
    },
    getSnapshot() {
      return snapshot ? structuredClone(snapshot) : null;
    },
    buildEnvelope(overrides = {}) {
      if (!snapshot) throw new Error("snapshot не задан");
      return revisionEnvelope(snapshot, overrides);
    },
    buildWorkerOutcome(overrides = {}) {
      const envelope = this.buildEnvelope(overrides);
      return buildWorkerPublication(snapshot, envelope);
    },
    async applyRevisionViaPort(label, overrides = {}) {
      if (!snapshot) throw new Error("snapshot не задан");
      const graphKey = fullWireGraphKey(snapshot);
      const envelope = revisionEnvelope(snapshot, {
        requestId: overrides.requestId ?? `req-${label}`,
        ...overrides,
      });
      base.controller.notifyInput({
        at: overrides.at ?? 0,
        label,
        sectionId: snapshot.active ?? "s1",
        graphChanged: overrides.graphChanged !== false,
        text: `// ${label}`,
        revision: envelope,
        sourceRevision: envelope.sourceRevision,
        graphKey,
      });
      await base.controller.flushDueTimers({ at: (overrides.at ?? 0) + HEAVY_DEBOUNCE_MS });
      const heavy = base.transport.lastHeavyPayload();
      const outcome = buildWorkerPublication(snapshot, heavy?.revision ?? envelope);
      const applied = graphPort.acceptWorkerPublication({
        snapshot,
        outcome,
        envelope: outcome.revision,
      });
      return { outcome, applied, envelope: outcome.revision };
    },
  };
}