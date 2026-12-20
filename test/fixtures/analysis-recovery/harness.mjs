import { createAnalysisRecoveryHost } from "../../../src/modules/analysis-recovery/application/index.mjs";
import { SESSION_A } from "./expected.mjs";
import { createControllableWorker } from "./worker-mock.mjs";
import { baseEnvelope } from "./envelope.mjs";

export function projectSnapshotMinimal() {
  return {
    active: "s1",
    scheme: "Constant({ enabled: true, red_output: red_1 })",
    scenario: { source: "Block { main() {} }" },
    tree: [{ id: "s1", type: "section", name: "Hub", scheme: "Constant({})", children: [] }],
  };
}

export function createRecoveryHarness(options = {}) {
  // Явный `worker: null` (CUT-03.02) — не подменять на mock (`??` в rev.1 ломал no-worker).
  const worker = options.worker === undefined ? createControllableWorker() : options.worker;
  const snapshot = options.snapshot ?? projectSnapshotMinimal();
  const host = createAnalysisRecoveryHost({
    workerFactory: () => worker,
    snapshotProvider: () => structuredClone(snapshot),
    sessionId: options.sessionId ?? SESSION_A,
    productionMode: options.productionMode ?? true,
    allowSyncOnMain: options.allowSyncOnMain ?? false,
  });
  return { host, worker, snapshot };
}

export function defaultInspectEnvelope(overrides = {}) {
  return baseEnvelope({
    revision: "r1",
    snapshot: projectSnapshotMinimal(),
    ...overrides,
  });
}