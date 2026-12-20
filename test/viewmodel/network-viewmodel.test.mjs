/** ViewModel: снимок панели «Сети» (VM-01, VM-02). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import {
  buildNetworkPanelSnapshot,
  createNetworkPanelProjectionState,
  NETWORK_PRESENTATION_STUB_MARKER,
  PROJECTION_INCREMENTAL_STUB_MARKER,
  updateNetworkPanelProjection,
} from "../../src/modules/network-presentation/application/index.mjs";
import {
  applyPatchToConsumer,
  bootstrapConsumerWithSnapshot,
  consumerMatchesFullSnapshot,
  fullPresentationSnapshot,
  presentationPatchOracle,
  withPresentationMeta,
} from "../fixtures/projection/incremental-oracle.mjs";
import { VM03_SESSION } from "../fixtures/projection/incremental-expected.mjs";
import {
  vm03TwoNetworkSnapshot,
  vm03WithExtraNetworkSnapshot,
} from "../fixtures/projection/incremental-scenarios.mjs";
import {
  launchViewmodelRun,
  presentationInput,
} from "../fixtures/viewmodel/harness.mjs";
import {
  RUNNER_AREA,
  VM_SESSION,
  VIEWMODEL_TEST_PATH,
} from "../fixtures/viewmodel/expected.mjs";
import {
  networkPanelSnapshotOracle,
  snapshotSummary,
} from "../fixtures/viewmodel/snapshot-oracle.mjs";
import {
  pub02EmptyNetworkBaseline,
  pub02ZeroSumBaseline,
  vm01CrudeOilSnapshot,
  vm01DualDirectionRenamedSnapshot,
  vm01FlatActiveBSnapshot,
  vm01FlatActiveCSnapshot,
  vm02NoneBeforeStepSnapshot,
} from "../fixtures/viewmodel/scenarios.mjs";
import { networkKeyId, canonicalNetworkKeyA1 } from "../fixtures/publications/a1-oracle.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

function assertSnapshotMatchesOracle(input) {
  const expected = networkPanelSnapshotOracle(input);
  let built;
  try {
    built = buildNetworkPanelSnapshot(input);
  } catch (error) {
    assert.fail(
      `buildNetworkPanelSnapshot: ${error instanceof Error ? error.message : error}`,
    );
  }
  assert.deepEqual(snapshotSummary(built), snapshotSummary(expected));
  return { built, expected };
}

function localGreenKey(summary, sectionId) {
  const local = summary.groups.find((group) => group.key === "local");
  const match = local?.networks?.find((row) => (
    row.label === "green_1" && row.networkKey.includes(sectionId)
  ));
  return match?.networkKey ?? null;
}

function globalRedKey(summary) {
  const global = summary.groups.find((group) => group.key === "global");
  const match = global?.networks?.find((row) => row.label === "red_1");
  return match?.networkKey ?? null;
}

test("реестр 0002 — network-viewmodel.test.mjs зарегистрирован в области network-panel", () => {
  const entry = registryEntry(VIEWMODEL_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${VIEWMODEL_TEST_PATH}`);
  assert.ok(
    entry.areas.includes(RUNNER_AREA),
    `${VIEWMODEL_TEST_PATH} должен иметь область ${RUNNER_AREA}`,
  );
});

test("VM-01.01 — плоский проект: активный B, затем C, green_1 и red_1 без смешения ключей", async () => {
  const snapB = vm01FlatActiveBSnapshot();
  const { compiled, publication } = await launchViewmodelRun(snapB);
  const inputB = presentationInput({
    sessionId: VM_SESSION,
    snapshot: snapB,
    activeSectionId: "s2",
    runState: "current",
    publication,
    compiled,
  });
  const summaryB = snapshotSummary(assertSnapshotMatchesOracle(inputB).expected);

  const snapC = vm01FlatActiveCSnapshot();
  const runC = await launchViewmodelRun(snapC);
  const inputC = presentationInput({
    sessionId: VM_SESSION,
    snapshot: snapC,
    activeSectionId: "s3",
    runState: "current",
    publication: runC.publication,
    compiled: runC.compiled,
  });
  const summaryC = snapshotSummary(assertSnapshotMatchesOracle(inputC).expected);

  const bravoLocal = localGreenKey(summaryB, "s2");
  const charlieLocal = localGreenKey(summaryC, "s3");
  assert.ok(bravoLocal, "локальный green_1 Bravo");
  assert.ok(charlieLocal, "локальный green_1 Charlie");
  assert.notEqual(bravoLocal, charlieLocal);

  assert.equal(globalRedKey(summaryB), globalRedKey(summaryC));
  const globalGreenB = summaryB.groups
    .find((group) => group.key === "global")
    ?.networkKeys
    ?.filter((key) => key.endsWith("\0green\0green_1"));
  assert.equal(globalGreenB?.length ?? 0, 0, "дубли global green_1 в B");

  assert.deepEqual(
    summaryB.groups.find((group) => group.key === "local")?.networkKeys,
    snapshotSummary(networkPanelSnapshotOracle(inputB)).groups
      .find((group) => group.key === "local")?.networkKeys,
  );
});

test("VM-01.02 — crude-oil по типу/качеству; обе иконки; смена подписи двунаправленного подключения", async () => {
  const crudeSnap = vm01CrudeOilSnapshot();
  const crudeRun = await launchViewmodelRun(crudeSnap);
  const crudeInput = presentationInput({
    sessionId: VM_SESSION,
    snapshot: crudeSnap,
    activeSectionId: "s1",
    runState: "current",
    publication: crudeRun.publication,
    compiled: crudeRun.compiled,
  });
  const crudeSummary = snapshotSummary(
    assertSnapshotMatchesOracle(crudeInput).expected,
  );
  const local = crudeSummary.groups.find((group) => group.key === "local");
  const network = local?.networks?.find((row) => row.label === "green_1");
  assert.ok(network, "сеть green_1");
  const crudeRows = network.signals.filter((row) => row.filterTerms?.name === "crude-oil");
  assert.equal(crudeRows.length, 2);
  const keys = new Set(crudeRows.map((row) => row.signalKey));
  assert.equal(keys.size, 2);
  assert.equal(crudeRows.some((row) => row.filterTerms?.type === "entity"), true);
  assert.equal(crudeRows.some((row) => row.filterTerms?.type === "fluid"), true);
  for (const row of crudeRows) {
    assert.equal(row.filterTerms.name, "crude-oil");
    assert.match(row.filterTerms.label, /crude-oil/);
    assert.equal(row.signalKey.includes(row.label), false);
  }

  const baseSnap = vm01FlatActiveBSnapshot();
  const baseRun = await launchViewmodelRun(baseSnap);
  const baseInput = presentationInput({
    sessionId: VM_SESSION,
    snapshot: baseSnap,
    activeSectionId: "s2",
    runState: "current",
    publication: baseRun.publication,
    compiled: baseRun.compiled,
  });
  const renamedSnap = vm01DualDirectionRenamedSnapshot();
  const renamedRun = await launchViewmodelRun(renamedSnap);
  const renamedInput = presentationInput({
    sessionId: VM_SESSION,
    snapshot: renamedSnap,
    activeSectionId: "s2",
    runState: "current",
    publication: renamedRun.publication,
    compiled: renamedRun.compiled,
  });
  const baseSummary = snapshotSummary(networkPanelSnapshotOracle(baseInput));
  const renamedSummary = snapshotSummary(networkPanelSnapshotOracle(renamedInput));
  assertSnapshotMatchesOracle(baseInput);
  assertSnapshotMatchesOracle(renamedInput);

  const greenConnections = (summary) => summary.groups
    .find((group) => group.key === "local")
    ?.networks?.find((row) => row.label === "green_1")
    ?.connections ?? [];
  const redConnections = (summary) => summary.groups
    .find((group) => group.key === "global")
    ?.networks?.find((row) => row.label === "red_1")
    ?.connections ?? [];
  const muxOut = greenConnections(baseSummary).find((row) => /mux/.test(row.blockLabel));
  const muxIn = redConnections(baseSummary).find((row) => /mux/.test(row.blockLabel));
  const mixerOut = greenConnections(renamedSummary).find((row) => /mixer/.test(row.blockLabel));
  const mixerIn = redConnections(renamedSummary).find((row) => /mixer/.test(row.blockLabel));
  assert.ok(muxOut, "выход mux на green_1");
  assert.ok(muxIn, "вход mux на red_1");
  assert.ok(mixerOut, "выход mixer на green_1");
  assert.ok(mixerIn, "вход mixer на red_1");
  assert.deepEqual(muxOut.directions, ["out"]);
  assert.deepEqual(muxIn.directions, ["in"]);
  assert.deepEqual(mixerOut.directions, ["out"]);
  assert.deepEqual(mixerIn.directions, ["in"]);
  assert.equal(
    baseSummary.groups.find((group) => group.key === "local")?.networks?.[0]?.networkKey,
    renamedSummary.groups.find((group) => group.key === "local")?.networks?.[0]?.networkKey,
  );
});

test("VM-02.01 — zero-total, пустая сеть и канал без показания не смешиваются с нулём", async () => {
  const zeroSnap = pub02ZeroSumBaseline();
  const zeroRun = await launchViewmodelRun(zeroSnap);
  const zeroInput = presentationInput({
    sessionId: VM_SESSION,
    snapshot: zeroSnap,
    activeSectionId: "s1",
    runState: "current",
    publication: zeroRun.publication,
    compiled: zeroRun.compiled,
  });
  assertSnapshotMatchesOracle(zeroInput);
  const zeroNetwork = snapshotSummary(networkPanelSnapshotOracle(zeroInput))
    .groups
    .flatMap((group) => group.networks)
    .find((row) => row.label === "green_1");
  assert.ok(zeroNetwork);
  const zeroSignal = zeroNetwork.signals.find((row) => row.filterTerms?.name === "signal-a");
  assert.ok(zeroSignal);
  assert.equal(zeroSignal.value, 0);
  assert.equal(zeroSignal.contributions.length, 2);
  assert.deepEqual(
    zeroSignal.contributions.map((row) => row.signed).sort(),
    ["+1", "\u22121"],
  );

  const emptySnap = pub02EmptyNetworkBaseline();
  const emptyRun = await launchViewmodelRun(emptySnap);
  const emptyInput = presentationInput({
    sessionId: VM_SESSION,
    snapshot: emptySnap,
    activeSectionId: "s1",
    runState: "current",
    publication: emptyRun.publication,
    compiled: emptyRun.compiled,
  });
  assertSnapshotMatchesOracle(emptyInput);
  const emptyNetwork = snapshotSummary(networkPanelSnapshotOracle(emptyInput))
    .groups
    .flatMap((group) => group.networks)
    .find((row) => row.label === "green_1");
  assert.ok(emptyNetwork);
  assert.equal(emptyNetwork.signals.length, 0);

  const noneSnap = vm02NoneBeforeStepSnapshot();
  const noneLaunched = await launchViewmodelRun(noneSnap, { step: false });
  const noneInput = presentationInput({
    sessionId: VM_SESSION,
    snapshot: noneSnap,
    activeSectionId: "s1",
    runState: "none",
    publication: null,
    compiled: noneLaunched.compiled,
    tick: null,
  });
  assertSnapshotMatchesOracle(noneInput);
  const noneFlat = snapshotSummary(networkPanelSnapshotOracle(noneInput))
    .groups
    .flatMap((group) => group.networks);
  assert.ok(noneFlat.length > 0, "топология при none");
  for (const network of noneFlat) {
    assert.equal(network.signals.length, 0);
    for (const signal of network.signals) {
      assert.notEqual(signal.value, 0);
    }
  }

  const wire = noneLaunched.compiled.plan?.wires?.find((row) => row.name === "green_1");
  assert.ok(wire, "green_1 в плане");
  const plannedKey = networkKeyId(canonicalNetworkKeyA1(wire));
  assert.ok(noneFlat.some((row) => row.networkKey === plannedKey));
});

test("VM-02.02 — current→stale и none: tick null, сети сохранены, каналов и вкладов нет", async () => {
  const snap = pub02ZeroSumBaseline();
  const { run, compiled, publication } = await launchViewmodelRun(snap);
  const currentInput = presentationInput({
    sessionId: VM_SESSION,
    snapshot: snap,
    activeSectionId: "s1",
    runState: "current",
    publication,
    compiled,
  });
  const currentSummary = snapshotSummary(
    assertSnapshotMatchesOracle(currentInput).expected,
  );
  assert.ok(
    currentSummary.groups
      .flatMap((group) => group.networks)
      .some((row) => row.signals.length > 0),
  );

  const retired = run.retire();
  assert.ok(retired.staleRun);
  const staleInput = presentationInput({
    sessionId: VM_SESSION,
    snapshot: snap,
    activeSectionId: "s1",
    runState: "stale",
    publication: null,
    compiled,
    tick: null,
  });
  const staleSummary = snapshotSummary(
    assertSnapshotMatchesOracle(staleInput).expected,
  );
  assert.equal(staleSummary.tick, null);
  assert.equal(staleSummary.runState, "stale");
  const staleNetworks = staleSummary.groups.flatMap((group) => group.networks);
  assert.ok(staleNetworks.length > 0);
  for (const network of staleNetworks) {
    assert.equal(network.signals.length, 0);
  }

  const noneInput = presentationInput({
    sessionId: VM_SESSION,
    snapshot: snap,
    activeSectionId: "s1",
    runState: "none",
    publication: null,
    compiled,
    tick: null,
  });
  const noneSummary = snapshotSummary(
    assertSnapshotMatchesOracle(noneInput).expected,
  );
  assert.equal(noneSummary.tick, null);
  assert.equal(noneSummary.runState, "none");
  assert.deepEqual(
    noneSummary.groups.map((group) => group.networkKeys).flat().sort(),
    staleSummary.groups.map((group) => group.networkKeys).flat().sort(),
  );
});

async function presentationFor(snapshot, version, sessionId = VM03_SESSION) {
  const { compiled, publication } = await launchViewmodelRun(snapshot);
  return presentationInput({
    sessionId,
    snapshot,
    activeSectionId: "s1",
    runState: "current",
    publication,
    compiled,
    version,
  });
}

test("VM-03.01 — v1→v2: дельта только затронутый ключ и повтор без версии", async () => {
  const v1Snap = vm03TwoNetworkSnapshot(1, 2);
  const v2Snap = vm03TwoNetworkSnapshot(7, 2);
  const v1Input = await presentationFor(v1Snap, 1);
  const v2Input = await presentationFor(v2Snap, 2);
  const fullV1 = withPresentationMeta(fullPresentationSnapshot(v1Input), VM03_SESSION, 1);
  const fullV2 = withPresentationMeta(fullPresentationSnapshot(v2Input), VM03_SESSION, 2);
  const oraclePatch = presentationPatchOracle(fullV1, fullV2, {
    sessionId: VM03_SESSION,
    baseVersion: 1,
  });
  const touchedPaths = oraclePatch.operations.map((op) => op.path.join("."));
  assert.equal(touchedPaths.length, 1, `ожидали одну операцию, получили: ${touchedPaths.join(", ")}`);
  assert.ok(touchedPaths[0].endsWith(".signals.0"), touchedPaths[0]);

  const state = createNetworkPanelProjectionState(v1Input);
  const updated = updateNetworkPanelProjection(state, v2Input);
  assert.equal(updated.status, "applied", "incremental update");
  assert.ok(updated.patch);

  const consumer = bootstrapConsumerWithSnapshot(fullV1);
  const applied = applyPatchToConsumer(consumer, oraclePatch);
  assert.equal(applied.status, "applied");
  consumerMatchesFullSnapshot(applied.consumer, fullV2);

  const repeat = updateNetworkPanelProjection(state, v2Input);
  assert.equal(repeat.status, "unchanged");
});

test("VM-03.02 — добавить и удалить строку: сосед без изменений", async () => {
  const baseSnap = vm03TwoNetworkSnapshot(1, 2);
  const withExtra = vm03WithExtraNetworkSnapshot();
  const baseInput = await presentationFor(baseSnap, 1);
  const midInput = await presentationFor(withExtra, 2);
  const backInput = await presentationFor(baseSnap, 3);
  const fullBase = withPresentationMeta(fullPresentationSnapshot(baseInput), VM03_SESSION, 1);
  const fullMid = withPresentationMeta(fullPresentationSnapshot(midInput), VM03_SESSION, 2);
  const fullBack = withPresentationMeta(fullPresentationSnapshot(backInput), VM03_SESSION, 3);

  const addPatch = presentationPatchOracle(fullBase, fullMid, {
    sessionId: VM03_SESSION,
    baseVersion: 1,
  });
  const removePatch = presentationPatchOracle(fullMid, fullBack, {
    sessionId: VM03_SESSION,
    baseVersion: 2,
  });

  const consumer = bootstrapConsumerWithSnapshot(fullBase);
  const neighborKey = fullBase.groups[0].networks.find((n) => n.label === "green_2")?.networkKey;
  assert.ok(neighborKey);

  let result = applyPatchToConsumer(consumer, addPatch);
  assert.equal(result.status, "applied");
  const midNeighbor = result.consumer.snapshot.groups[0].networks
    .find((n) => n.networkKey === neighborKey);
  const baseNeighbor = fullBase.groups[0].networks.find((n) => n.networkKey === neighborKey);
  assert.deepEqual(midNeighbor?.signals, baseNeighbor?.signals);

  result = applyPatchToConsumer(consumer, removePatch);
  assert.equal(result.status, "applied");
  consumerMatchesFullSnapshot(result.consumer, fullBack);

  const state = createNetworkPanelProjectionState(baseInput);
  assert.equal(updateNetworkPanelProjection(state, midInput).status, "applied");
  assert.equal(updateNetworkPanelProjection(state, backInput).status, "applied");
});

test("контроль TESTS — заглушка incremental предъявляет маркер RED", () => {
  let message = "";
  try {
    updateNetworkPanelProjection(null, {});
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  assert.equal(message, PROJECTION_INCREMENTAL_STUB_MARKER);
});

test("контроль TESTS — заглушка buildNetworkPanelSnapshot предъявляет маркер RED", () => {
  let message = "";
  try {
    buildNetworkPanelSnapshot({});
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  assert.equal(message, NETWORK_PRESENTATION_STUB_MARKER);
});