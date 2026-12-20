/** Бюджет инкрементальной проекции Presentation (VM-04). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { compileProjectSections, createSectionRun } from "../../src/section-compile.js";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import {
  createNetworkPanelProjectionState,
  filterPreparedSnapshotTerms,
  ingestPublicationNetworkDelta,
  PROJECTION_INCREMENTAL_STUB_MARKER,
  readNetworkPanelProjectionMetrics,
  updateNetworkPanelProjection,
} from "../../src/modules/network-presentation/application/index.mjs";
import {
  expectedThousandChannelMetrics,
  fullPresentationSnapshot,
  withPresentationMeta,
} from "../fixtures/projection/incremental-oracle.mjs";
import {
  PROJECTION_BUDGET_TEST_PATH,
  RUNNER_AREA,
  VM04_SESSION,
} from "../fixtures/projection/incremental-expected.mjs";
import {
  vm04StructureAfterNeighbor,
  vm04StructureAfterOwner,
  vm04StructureBaseline,
  vm04ThousandBaseline,
  vm04ThousandChanged,
} from "../fixtures/projection/incremental-scenarios.mjs";
import { networkKeyForName } from "../fixtures/publications/delta-oracle.mjs";
import { launchViewmodelRun, presentationInput } from "../fixtures/viewmodel/harness.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCALE_SEED = 41;

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

async function presentationFromRun(snapshot, version, run, sessionId = VM04_SESSION) {
  const compiled = compileProjectSections(snapshot, { seed: SCALE_SEED });
  assert.equal(compiled.ok, true);
  return presentationInput({
    sessionId,
    snapshot,
    activeSectionId: "s1",
    runState: "current",
    publication: run.publication,
    compiled,
    version,
    tick: run.simulation.tick,
  });
}

test("реестр 0002 — projection-budget.test.mjs зарегистрирован в области network-panel", () => {
  const entry = registryEntry(PROJECTION_BUDGET_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${PROJECTION_BUDGET_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA));
});

test("VM-04.01 — 1000 сетей: одна дельта, метрики и локальный фильтр", { timeout: 240_000 }, async () => {
  const baseline = vm04ThousandBaseline();
  const changed = vm04ThousandChanged();
  const compiled = compileProjectSections(baseline, { seed: SCALE_SEED });
  assert.equal(compiled.ok, true);
  const dirtyKey = networkKeyForName(compiled, "green_1000");
  assert.ok(dirtyKey);

  const run = createSectionRun({ seed: SCALE_SEED });
  await run.launch(baseline);
  await run.step();
  const publicationBefore = run.publication;
  const inputBefore = await presentationFromRun(baseline, 1, run);
  const fullBefore = withPresentationMeta(
    fullPresentationSnapshot(inputBefore),
    VM04_SESSION,
    1,
  );

  const relaunched = await run.launch(changed);
  assert.equal(relaunched.applied, true);
  await run.step();
  const publicationAfter = run.publication;
  const inputAfter = await presentationFromRun(changed, 2, run);

  const state = createNetworkPanelProjectionState(inputBefore);
  state.snapshot = fullBefore;

  const delta = ingestPublicationNetworkDelta(state, {
    launchPath: "section-run",
    run,
    simulation: run.simulation,
    publicationBefore,
    publicationAfter,
    presentationInputAfter: inputAfter,
    dirtyNetworkKey: dirtyKey,
    dirtyNetworkName: "green_1000",
  });
  assert.equal(delta.status, "applied");
  const metrics = readNetworkPanelProjectionMetrics(state);
  assert.deepEqual(metrics, expectedThousandChannelMetrics(1));

  const filtered = filterPreparedSnapshotTerms(state.snapshot ?? fullBefore, "signal");
  assert.equal(filtered.status, "ok");
  const repeat = filterPreparedSnapshotTerms(state.snapshot ?? fullBefore, "signal");
  assert.equal(repeat.status, "ok");
  assert.deepEqual(repeat, filtered);
});

test("VM-04.02 — сосед и смена владельца global: ключи и локальный порядок", async () => {
  const baseline = vm04StructureBaseline();
  const afterNeighbor = vm04StructureAfterNeighbor();
  const afterOwner = vm04StructureAfterOwner();
  const compiledBase = compileProjectSections(baseline, { seed: 11 });
  const compiledNeighbor = compileProjectSections(afterNeighbor, { seed: 11 });
  assert.equal(compiledBase.ok, true);
  assert.equal(compiledNeighbor.ok, true);

  const keysBefore = (compiledBase.editorTopology?.networks ?? []).map((row) => row.id).sort();
  const keysNeighbor = (compiledNeighbor.editorTopology?.networks ?? []).map((row) => row.id).sort();
  assert.deepEqual(keysNeighbor.filter((id) => keysBefore.includes(id)), keysBefore);

  const launchBase = await launchViewmodelRun(baseline);
  const launchNeighbor = await launchViewmodelRun(afterNeighbor);
  const launchOwner = await launchViewmodelRun(afterOwner);
  const inputBaseResolved = await presentationFromRun(baseline, 1, launchBase.run);
  const inputNeighbor = await presentationFromRun(afterNeighbor, 2, launchNeighbor.run);
  const inputOwner = await presentationFromRun(afterOwner, 3, launchOwner.run);

  const state = createNetworkPanelProjectionState(inputBaseResolved);
  const neighbor = updateNetworkPanelProjection(state, inputNeighbor);
  assert.equal(neighbor.status, "applied");
  const owner = updateNetworkPanelProjection(state, inputOwner);
  assert.equal(owner.status, "applied");
  assert.ok(neighbor.patch || owner.patch);
});

test("контроль TESTS — заглушка incremental budget предъявляет маркер RED", () => {
  let message = "";
  try {
    ingestPublicationNetworkDelta(null, {});
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  assert.equal(message, PROJECTION_INCREMENTAL_STUB_MARKER);
});