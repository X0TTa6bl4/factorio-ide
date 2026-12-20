import { SCOPE_PROJECT, SESSION_A, SESSION_B } from "./expected.mjs";

export function baseEnvelope(overrides = {}) {
  return {
    generation: 1,
    requestId: "req-1",
    sessionId: SESSION_A,
    scope: SCOPE_PROJECT,
    sourceRevision: "src-1",
    treeRevision: "tree-1",
    dependencyRevision: "dep-1",
    graphKey: "graph-a",
    revision: "r1",
    ...overrides,
  };
}

export function envelopeForSessionB(overrides = {}) {
  return baseEnvelope({
    sessionId: SESSION_B,
    generation: 2,
    requestId: "req-b-1",
    sourceRevision: "src-b-1",
    graphKey: "graph-b",
    revision: "r-b-1",
    ...overrides,
  });
}

export function corruptEnvelope(envelope, field, value) {
  return { ...envelope, [field]: value };
}