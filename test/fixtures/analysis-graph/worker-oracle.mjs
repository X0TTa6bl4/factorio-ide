/** Ответ Worker для контракта BG-GRAPH (эталон вне порта — только «транспорт»). */

import { previewSectionWires } from "../../../src/section-compile.js";
import {
  eventBindingSignature,
  fullWireGraphKey,
  fullWireGraphSlices,
  globalOwnerOracle,
  portAttachmentSignature,
} from "../publications/graph-slices-oracle.mjs";

export function revisionEnvelope(snapshot, overrides = {}) {
  const graphKey = fullWireGraphKey(snapshot);
  return {
    sessionId: overrides.sessionId ?? "session-graph",
    requestId: overrides.requestId ?? "req-1",
    generation: overrides.generation ?? 1,
    scope: "project",
    sourceRevision: overrides.sourceRevision ?? graphKey,
    treeRevision: overrides.treeRevision ?? graphKey,
    dependencyRevision: overrides.dependencyRevision ?? graphKey,
    graphKey,
    sectionId: overrides.sectionId ?? snapshot.active ?? null,
    ...overrides,
  };
}

function connectionSignatures(snapshot) {
  const preview = previewSectionWires(snapshot);
  return (preview.editorTopology?.connections ?? [])
    .map((row) => `${row.blockLabel ?? row.name ?? ""}:${row.network ?? ""}:${row.direction ?? ""}`)
    .sort();
}

export function buildWorkerPublication(snapshot, envelope) {
  const graphKey = fullWireGraphKey(snapshot);
  return {
    ok: true,
    requestId: envelope.requestId,
    revision: {
      ...envelope,
      graphKey,
    },
    publication: {
      graphKey,
      slices: fullWireGraphSlices(snapshot),
      portAttachments: portAttachmentSignature(snapshot),
      eventBindings: eventBindingSignature(snapshot),
      globalOwnerSectionId: globalOwnerOracle(snapshot),
      connections: connectionSignatures(snapshot),
    },
  };
}