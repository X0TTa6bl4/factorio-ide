import { createAnalysisController } from "../../../src/modules/analysis-controller/application/index.mjs";
import { HEAVY_DEBOUNCE_MS, SESSION_ALPHA } from "./expected.mjs";
import { createFakeClock } from "./clock.mjs";
import { createRecordingTransport } from "./transport.mjs";

export function createControllerHarness(options = {}) {
  const clock = options.clock ?? createFakeClock(0);
  const transport = options.transport ?? createRecordingTransport();
  const controller = createAnalysisController({
    clock,
    transport,
    heavyDebounceMs: options.heavyDebounceMs ?? HEAVY_DEBOUNCE_MS,
    sessionId: options.sessionId ?? SESSION_ALPHA,
  });
  return { controller, clock, transport };
}

export function baseRevisionEnvelope(overrides = {}) {
  return {
    sessionId: SESSION_ALPHA,
    sectionId: overrides.sectionId ?? "section-a",
    sourceRevision: overrides.sourceRevision ?? "src-1",
    treeRevision: overrides.treeRevision ?? "tree-1",
    dependencyRevision: overrides.dependencyRevision ?? "dep-1",
    graphKey: overrides.graphKey ?? "graph-a",
    ...overrides,
  };
}

export async function confirmGraphA(controller, at = 0) {
  return controller.confirmGraph({
    at,
    revision: baseRevisionEnvelope({
      sectionId: "section-a",
      sourceRevision: "src-a",
      graphKey: "graph-a",
    }),
    label: "A",
  });
}

export function graphChangingEdit(controller, { sectionId, label, at, sourceRevision, graphKey }) {
  return controller.notifyInput({
    at,
    label,
    sectionId,
    sourceRevision,
    graphKey,
    graphChanged: true,
    text: `// ${label}`,
    revision: baseRevisionEnvelope({ sectionId, sourceRevision, graphKey }),
  });
}