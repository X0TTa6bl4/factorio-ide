/** Contract: граф анализа = полный oracle, без лишнего расчёта на main (BG-GRAPH). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createAnalysisGraphPort } from "../../src/modules/analysis-graph/application/index.mjs";
import { applyTargetCorrespondence, buildSourceTargetIndex } from "../../src/modules/publications/application/identity.mjs";
import { compileProjectSections, inspectSectionsWorkCount } from "../../src/section-compile.js";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import {
  ANALYSIS_GRAPH_STUB_MARKER,
  ANALYSIS_GRAPH_TEST_PATH,
  RUNNER_AREA,
  SESSION_GRAPH,
} from "../fixtures/analysis-graph/expected.mjs";
import { createAnalysisGraphHarness } from "../fixtures/analysis-graph/harness.mjs";
import { createGraphApplyMetrics, readGraphApplyMetrics } from "../fixtures/analysis-graph/metrics.mjs";
import {
  eventBindingSignature,
  fullWireGraphKey,
  globalOwnerOracle,
  normalizeSliceRows,
  portAttachmentSignature,
  sliceEqualsFull,
} from "../fixtures/publications/graph-slices-oracle.mjs";
import {
  pub06AfterOwnerShuffle,
  pub07DualBlockBaseline,
  pub07EventsBindingsBaseline,
  pub07MoveExtraOutput,
  pub07OwnerWithSavedRecord,
  pub07OwnerWithoutSavedRecord,
  pub07RenameDepotBlock,
  pub07SwapConstantWires,
  pub07SwapEventBindings,
} from "../fixtures/publications/scenarios.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

function publicationMatchesOracle(view, snapshot) {
  assert.equal(view.graphKey, fullWireGraphKey(snapshot));
  assert.equal(
    sliceEqualsFull(view.slices, snapshot),
    true,
    "срезы графа порта не совпадают с полным oracle",
  );
  assert.deepEqual(view.portAttachments, portAttachmentSignature(snapshot));
  assert.deepEqual(view.eventBindings, eventBindingSignature(snapshot));
  assert.equal(view.globalOwnerSectionId, globalOwnerOracle(snapshot));
}

test("реестр 0002 — analysis-graph.test.mjs в области network-panel", () => {
  const entry = registryEntry(ANALYSIS_GRAPH_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${ANALYSIS_GRAPH_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA));
  assert.equal(entry.level, "contract");
  assert.equal(entry.executionProfile, "default");
});

test("контроль заглушки — createAnalysisGraphPort бросает ANALYSIS_GRAPH_STUB_MARKER", () => {
  assert.throws(
    () => createAnalysisGraphPort({}),
    (error) => error instanceof Error && error.message === ANALYSIS_GRAPH_STUB_MARKER,
  );
  const metrics = createGraphApplyMetrics();
  assert.throws(
    () => createAnalysisGraphPort({ controller: {}, metrics }),
    (error) => error instanceof Error && error.message === ANALYSIS_GRAPH_STUB_MARKER,
  );
});

test("BG-GRAPH.01 — провести через порт Analysis перестановки PUB-07 и перенос выхода с неизменным набором имён", async () => {
  const baseline = pub07DualBlockBaseline();
  const events = pub07EventsBindingsBaseline();
  const steps = [
    ["baseline", baseline],
    ["swap-wires", pub07SwapConstantWires(baseline)],
    ["move-output", pub07MoveExtraOutput(baseline)],
    ["swap-bindings", pub07SwapEventBindings(events)],
  ];
  let requestSeq = 0;
  for (const [label, snapshot] of steps) {
    const inspectBefore = inspectSectionsWorkCount();
    const harness = createAnalysisGraphHarness({ snapshot });
    harness.setSnapshot(snapshot);
    const { outcome, applied } = await harness.applyRevisionViaPort(label, {
      requestId: `bg-graph-01-${++requestSeq}`,
      at: requestSeq * 10,
    });
    assert.equal(applied?.accepted, true, `ревизия ${label} не принята портом`);
    publicationMatchesOracle(applied.publication, snapshot);
    assert.equal(applied.publication.requestId ?? outcome.requestId, outcome.requestId);
    const telemetry = readGraphApplyMetrics(harness.metrics);
    assert.deepEqual(telemetry.acceptedRequestIds, [outcome.requestId]);
    assert.equal(telemetry.fullGraphKeys, 0);
    assert.equal(telemetry.probeSectionBundles, 0);
    assert.equal(telemetry.inspectSectionsOnMain, 0);
    assert.equal(inspectSectionsWorkCount(), inspectBefore, `inspectSections на main при apply ${label}`);
  }
});

test("BG-GRAPH.02 — переставить глобальных кандидатов с владельцем и без него, подтвердить rename блока", async () => {
  const inspectBefore = inspectSectionsWorkCount();
  const withoutSaved = pub07OwnerWithoutSavedRecord();
  const shuffled = pub06AfterOwnerShuffle(withoutSaved);
  const withSaved = pub07OwnerWithSavedRecord(pub07OwnerWithoutSavedRecord());
  const shuffledSaved = pub06AfterOwnerShuffle(withSaved);
  assert.equal(globalOwnerOracle(shuffledSaved), "s1");

  const harness = createAnalysisGraphHarness({ snapshot: shuffledSaved });
  harness.setSnapshot(shuffledSaved);
  const ownerApply = await harness.applyRevisionViaPort("owner-shuffle", { requestId: "bg-graph-02-owner" });
  assert.equal(ownerApply.applied?.accepted, true);
  publicationMatchesOracle(ownerApply.applied.publication, shuffledSaved);
  assert.equal(
    ownerApply.applied.publication.globalOwnerSectionId,
    globalOwnerOracle(shuffledSaved),
  );

  const renamed = pub07RenameDepotBlock(withSaved);
  harness.setSnapshot(renamed);
  const keyBefore = fullWireGraphKey(withSaved);
  const renameApply = await harness.applyRevisionViaPort("rename-depot", {
    requestId: "bg-graph-02-rename",
    graphChanged: false,
    at: 2000,
  });
  assert.equal(renameApply.applied?.accepted, true);
  assert.equal(renameApply.applied.publication.graphKey, keyBefore);
  assert.equal(fullWireGraphKey(renamed), keyBefore);

  const compiled = compileProjectSections(renamed, { seed: 21 });
  assert.equal(compiled.ok, true);
  const index = buildSourceTargetIndex(compiled, { sessionId: SESSION_GRAPH });
  const renameAck = applyTargetCorrespondence(
    { sessionId: SESSION_GRAPH },
    { kind: "rename", fromName: "depot", toName: "yard" },
  );
  assert.equal(renameAck.ok, true);
  const renamedMeta = harness.graphPort.confirmBlockRename({
    snapshot: renamed,
    sessionId: SESSION_GRAPH,
    rename: { fromName: "depot", toName: "yard" },
    index,
  });
  assert.equal(renamedMeta.graphKey, keyBefore);
  assert.ok(renamedMeta.connections?.some((row) => row.includes("yard")));
  assert.notEqual(renamedMeta.labelRange, renamedMeta.labelRangeBefore);

  const telemetry = readGraphApplyMetrics(harness.metrics);
  assert.equal(telemetry.fullGraphKeys, 0);
  assert.equal(telemetry.probeSectionBundles, 0);
  assert.equal(telemetry.inspectSectionsOnMain, 0);
  assert.equal(inspectSectionsWorkCount(), inspectBefore);
  assert.deepEqual(
    normalizeSliceRows(renamedMeta.slices),
    normalizeSliceRows(ownerApply.applied.publication.slices),
  );
});