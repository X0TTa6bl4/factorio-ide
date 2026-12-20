/** Module: публикации сетей, подключений и стабильные targetKey (A2). */

import assert from "node:assert/strict";
import test from "node:test";
import { createEditorTopologyPlanner } from "../../src/incremental-topology.js";
import {
  compileProjectSections,
  createSectionRun,
  resetInspectSectionsMemo,
  resetSectionBundleCache,
} from "../../src/section-compile.js";
import {
  buildPublicationConnections,
  resolvePublicationPortBinding,
} from "../../src/modules/publications/application/connections.mjs";
import {
  publicationChannelAfterPlanChange,
  publicationChannelAtBoundary,
  publicationChannelRunHistory,
  publicationChannelZeroEmptyOverflow,
} from "../../src/modules/publications/application/channel-values.mjs";
import {
  publicationRepeatReadsBudget,
  publicationTransitionOrder,
} from "../../src/modules/publications/application/publication-delta.mjs";
import { resetPublicationMetrics } from "../../src/modules/publications/application/publication-metrics.mjs";
import {
  publicationGlobalOwnerMatchesFull,
  publicationGraphRefresh,
  publicationRenamePreservesGraph,
  publicationWireSliceMatchesFull,
} from "../../src/modules/publications/application/graph-slices.mjs";
import {
  channelBoundaryOracle,
  channelEmptyOracle,
  channelOverflowOracle,
} from "../fixtures/publications/channel-values-oracle.mjs";
import {
  createPublicationOrderAcceptor,
  expectedBudgetSingleChannelStep,
  repeatReadsOracle,
} from "../fixtures/publications/delta-oracle.mjs";
import {
  applyTargetCorrespondence,
  buildSourceTargetIndex,
  publicationStableTargets,
  resolvePublicationTarget,
} from "../../src/modules/publications/application/identity.mjs";
import {
  publicationConnectionsOracle,
  publicationNetworksOracle,
  resolvePortBindingOracle,
} from "../fixtures/publications/connections-oracle.mjs";
import {
  combinatorIndexOracle,
  fullWireGraphKey,
  fullWireGraphSlices,
  globalOwnerOracle,
  sliceEqualsFull,
} from "../fixtures/publications/graph-slices-oracle.mjs";
import {
  pub03ConfigProducers,
  pub03SectionProducers,
  pub04GraphBaseline,
  pub04IncompletePortDraft,
  pub04ValidPortRewire,
  pub04WhitespaceAndLabelRename,
  pub06AfterOwnerShuffle,
  pub07DualBlockBaseline,
  pub07EventsBindingsBaseline,
  pub07MoveExtraOutput,
  pub07OwnerWithSavedRecord,
  pub07OwnerWithoutSavedRecord,
  pub07RenameDepotBlock,
  pub07SwapConstantWires,
  pub07SwapEventBindings,
  pub09AmbiguousMapping,
  pub09Baseline,
  pub09DeleteAndRecreate,
  pub09InsertAndReorder,
  pub09RenameConfirmed,
  pub01ArithmeticBaseline,
  pub01WithoutHighSource,
  pub02EmptyNetworkBaseline,
  pub02HistoryBaseline,
  pub02OverflowBaseline,
  pub02ZeroSumBaseline,
} from "../fixtures/publications/scenarios.mjs";
import { INT32_MIN } from "../../src/int32.js";

function planDevices(compiled) {
  return compiled.plan?.devices ?? [];
}

function assertConnectionsMatchOracle(bundle) {
  const built = buildPublicationConnections(bundle);
  const oracleNetworks = publicationNetworksOracle(bundle.publicPlan);
  const oracleConnections = publicationConnectionsOracle(bundle.publicPlan, bundle.portLinks ?? []);
  assert.deepEqual(
    built.networks.map((row) => ({
      networkKey: row.networkKey,
      sectionId: row.sectionId,
      scope: row.scope,
      color: row.color,
      name: row.name,
    })),
    oracleNetworks.map((row) => ({
      networkKey: row.networkKey,
      sectionId: row.sectionId,
      scope: row.scope,
      color: row.color,
      name: row.name,
    })),
  );
  const normalizeConnections = (rows) => rows.map((row) => ({
    networkKey: row.networkKey,
    sectionId: row.sectionId,
    name: row.name,
    directions: [...(row.directions ?? [])].sort(),
    portTargets: (row.portTargets ?? []).map((target) => ({
      direction: target.direction,
      color: target.color,
      bindingId: target.bindingId ?? null,
    })).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  })).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  assert.deepEqual(normalizeConnections(built.connections ?? []), normalizeConnections(oracleConnections));
}

async function launchRun(snapshot, options = {}) {
  const seed = options.seed ?? 17;
  const run = createSectionRun({ seed });
  const launched = await run.launch(snapshot);
  assert.equal(launched.applied, true, launched.diagnostics?.map((item) => item.message).join("\n"));
  const compiled = compileProjectSections(snapshot, { seed });
  assert.equal(compiled.ok, true, compiled.diagnostics?.map((item) => item.message).join("\n"));
  if (options.step !== false) await run.step();
  return {
    run,
    simulation: null,
    compiled,
    publication: run.publication,
  };
}

test("PUB-01.01 — один реальный тик с +12,+3,−5 и читателем: 4 подключения, 3 вклада, 10", async () => {
  const snapshot = pub01ArithmeticBaseline();
  const { run, simulation, compiled, publication } = await launchRun(snapshot);
  const oracle = channelBoundaryOracle(run, publication, compiled, simulation, {
    readerName: "reader",
  });
  assert.equal(oracle.connectionCount, 4);
  assert.equal(oracle.contributionCount, 3);
  assert.equal(oracle.total, 10);
  assert.equal(oracle.sum, 10);
  assert.equal(oracle.rowConstant, 10);
  assert.equal(oracle.simulationTotal, 10);
  assert.equal(oracle.readerContributes, false);
  assert.equal(oracle.contributionValues.join(","), "-5,3,12");
  publicationChannelAtBoundary({
    run,
    simulation,
    compiled,
    publication,
    oracle,
    scope: "global",
    networkName: "green_1",
    signalName: "signal-A",
  });
});

test("PUB-01.02 — отключить +12 и пересобрать план, тот же тик: −2 и без src12", async () => {
  const baseline = pub01ArithmeticBaseline();
  const trimmed = pub01WithoutHighSource(baseline);
  const { run, simulation, compiled, publication } = await launchRun(trimmed);
  const oracle = channelBoundaryOracle(run, publication, compiled, simulation, {
    readerName: "reader",
    removedSourceName: "src12",
  });
  assert.equal(oracle.contributionCount, 2);
  assert.equal(oracle.total, -2);
  assert.equal(oracle.contributionValues.join(","), "-5,3");
  assert.equal(oracle.removedSourcePresent, false);
  publicationChannelAfterPlanChange({
    run,
    simulation,
    compiled,
    publication,
    oracle,
    beforeSnapshot: baseline,
    afterSnapshot: trimmed,
  });
});

test("PUB-02.01 — ноль с вкладами, пустая сеть и переполнение int32", async () => {
  const zeroSnap = pub02ZeroSumBaseline();
  const zero = await launchRun(zeroSnap);
  const zeroOracle = channelBoundaryOracle(zero.run, zero.publication, zero.compiled, zero.simulation, {
    readerName: "plus",
  });
  assert.equal(zeroOracle.total, 0);
  assert.equal(zeroOracle.contributionCount, 2);
  assert.deepEqual(zeroOracle.contributionValues, [-1, 1]);

  const emptySnap = pub02EmptyNetworkBaseline();
  const emptyLaunch = await launchRun(emptySnap, { step: false });
  const emptyOracle = channelEmptyOracle(emptyLaunch.publication, emptyLaunch.compiled);
  assert.equal(emptyOracle.networkPresent, true);
  assert.equal(emptyOracle.hasSignalRow, false);

  const overflowSnap = pub02OverflowBaseline();
  const overflow = await launchRun(overflowSnap);
  const overflowOracle = channelOverflowOracle(overflow.run, overflow.publication, overflow.compiled, overflow.simulation);
  assert.equal(overflowOracle.total, INT32_MIN);
  assert.equal(overflowOracle.expectsTotal, overflowOracle.total);
  assert.deepEqual(overflowOracle.contributionValues, overflowOracle.expectsValues);

  publicationChannelZeroEmptyOverflow({
    zero: { run: zero.run, publication: zero.publication, compiled: zero.compiled, oracle: zeroOracle },
    empty: {
      publication: emptyLaunch.publication,
      compiled: emptyLaunch.compiled,
      oracle: emptyOracle,
    },
    overflow: {
      run: overflow.run,
      publication: overflow.publication,
      compiled: overflow.compiled,
      oracle: overflowOracle,
    },
  });
});

test("PUB-02.02 — back, reset, abandon и новый запуск на фиксированной истории", async () => {
  const snapshot = pub02HistoryBaseline();
  const seed = 1;
  const run = createSectionRun({ seed });
  const launched = await run.launch(snapshot);
  assert.equal(launched.applied, true);
  const compiled = compileProjectSections(snapshot, { seed });
  assert.equal(compiled.ok, true);
  await run.step();
  await run.step();
  const publication = run.publication;
  const network = publication.networks.find((item) => item.scope === "global" && item.name === "green_1")
    ?? publication.networks.find((item) => item.name === "green_1");
  assert.ok(network);
  const row = network.signals.find((item) => item.name === "signal-A");
  assert.ok(row);
  const query = {
    networkId: network.id,
    type: row.type,
    name: row.name,
    quality: row.quality ?? "normal",
  };
  const atTwo = run.contributors(query);
  assert.equal(atTwo.tick, 2);
  assert.equal(atTwo.total, 1);
  assert.deepEqual(atTwo.rows.map((item) => item.value).sort((a, b) => a - b), [-1, 2]);

  await run.back();
  const atOne = run.contributors(query);
  assert.equal(atOne.tick, 1);
  assert.equal(atOne.total, 7);
  assert.deepEqual(atOne.rows.map((item) => item.value).sort((a, b) => a - b), [2, 5]);

  await run.reset();
  await run.step();
  const afterReset = run.contributors(query);
  assert.equal(afterReset.tick, 1);
  assert.equal(afterReset.total, 7);

  run.abandon();
  assert.equal(run.publication, null);
  const run2 = createSectionRun({ seed });
  await run2.launch(snapshot);
  await run2.step();
  const fresh = run2.contributors(query);
  assert.equal(fresh.tick, 1);
  assert.equal(fresh.total, 7);

  publicationChannelRunHistory({
    snapshot,
    seed,
    compiled,
    publication,
    query,
    steps: { atTwo, atOne, afterReset, fresh },
  });
});

test("PUB-03.01 — оба пути запуска: области сетей и dual-порт in+out в одной строке", () => {
  const sectionRun = pub03SectionProducers();
  assert.equal(sectionRun.launchPath, "section-run");
  assertConnectionsMatchOracle(sectionRun);

  const bravoGreen = sectionRun.publicPlan.wires.filter((wire) => wire.name === "green_1" && wire.scope === "local");
  const charlieGreen = bravoGreen.find((wire) => wire.sectionId === "s3");
  const bravoWire = bravoGreen.find((wire) => wire.sectionId === "s2");
  const globalRed = sectionRun.publicPlan.wires.find((wire) => wire.scope === "global" && wire.name === "red_1");
  assert.ok(charlieGreen && bravoWire && globalRed);
  assert.notEqual(charlieGreen.sectionId, bravoWire.sectionId);
  assert.equal(globalRed.sectionId, null);

  const built = buildPublicationConnections(sectionRun);
  const mux = (built.connections ?? []).find((row) => row.name === "mux");
  assert.ok(mux, "арифметический блок с двумя направлениями должен быть в подключениях");
  assert.deepEqual([...mux.directions].sort(), ["in", "out"]);

  const configRun = pub03ConfigProducers();
  assert.equal(configRun.launchPath, "config-editor");
  assertConnectionsMatchOracle(configRun);
  const solo = (buildPublicationConnections(configRun).connections ?? []).find((row) => row.name === "solo");
  assert.ok(solo);
  assert.deepEqual([...solo.directions].sort(), ["in", "out"]);
});

test("PUB-03.02 — неверный цвет, неполный и неоднозначный адрес отклонены без чужого провода", () => {
  const { publicPlan } = pub03SectionProducers();
  const bravoKey = publicationNetworksOracle(publicPlan).find(
    (row) => row.sectionId === "s2" && row.name === "green_1",
  )?.networkKey;
  const charlieKey = publicationNetworksOracle(publicPlan).find(
    (row) => row.sectionId === "s3" && row.name === "green_1",
  )?.networkKey;
  assert.ok(bravoKey && charlieKey && bravoKey !== charlieKey);

  const wrongColorCtx = { publicPlan, sectionId: "s2", portColor: "red" };
  const wrongColor = resolvePublicationPortBinding(wrongColorCtx, { networkName: "green_1" });
  assert.equal(wrongColor.ok, false);
  assert.equal(wrongColor.code, "wrong-color");
  assert.equal(wrongColor.resolvedNetworkKey ?? null, null);

  const incomplete = resolvePublicationPortBinding(
    { publicPlan, sectionId: "s2", portColor: "green" },
    { networkName: "green_" },
  );
  assert.equal(incomplete.ok, false);
  assert.equal(incomplete.code, "incomplete");
  assert.equal(incomplete.resolvedNetworkKey ?? null, null);

  const ambiguous = resolvePublicationPortBinding(
    { publicPlan, sectionId: null, portColor: "green" },
    { networkName: "green_1" },
  );
  assert.equal(ambiguous.ok, false);
  assert.equal(ambiguous.code, "ambiguous");
  assert.notEqual(ambiguous.resolvedNetworkKey, charlieKey);

  const allowed = resolvePublicationPortBinding(
    { publicPlan, sectionId: "s2", portColor: "green" },
    { networkName: "green_1" },
  );
  const oracleAllowed = resolvePortBindingOracle(
    { publicPlan, sectionId: "s2", portColor: "green" },
    { networkName: "green_1" },
  );
  assert.equal(allowed.ok, oracleAllowed.ok);
  assert.equal(allowed.code, oracleAllowed.code);
  assert.equal(allowed.resolvedNetworkKey, oracleAllowed.resolvedNetworkKey);
  assert.equal(allowed.resolvedNetworkKey, bravoKey);
  assert.notEqual(allowed.resolvedNetworkKey, charlieKey);
});

test("PUB-04.01 — пробел и подпись: индекс актуален, ключ графа прежний, структурных разрешений 0", () => {
  resetSectionBundleCache();
  resetInspectSectionsMemo();
  const baseline = pub04GraphBaseline();
  const planner = createEditorTopologyPlanner();
  planner.applyHeavyLocal(baseline);
  const graphKeyBefore = planner.current?.graphKey;
  assert.ok(graphKeyBefore);
  const spaced = pub04WhitespaceAndLabelRename(baseline);
  const sync = planner.sync(spaced, { refreshPresentation: true });
  assert.equal(sync.needsHeavy, false);
  assert.equal(sync.graphKey, graphKeyBefore);
  assert.equal(planner.recalcCount, 1);
  const index = combinatorIndexOracle(spaced);
  assert.ok(index.entries.some((row) => row.label === "pump" || row.name === "pump"));
  const usesBefore = fullWireGraphSlices(baseline)[0]?.uses ?? [];
  const usesAfter = fullWireGraphSlices(spaced)[0]?.uses ?? [];
  assert.deepEqual(usesAfter, usesBefore);
  publicationGraphRefresh({ snapshot: spaced, planner, structuralResolveCount: 0 });
});

test("PUB-04.02 — валидная смена порта и незавершённый ввод: подтверждённый срез сохраняется", () => {
  resetSectionBundleCache();
  const baseline = pub04GraphBaseline();
  const planner = createEditorTopologyPlanner();
  planner.applyHeavyLocal(baseline);
  const rewired = pub04ValidPortRewire(baseline);
  const first = planner.sync(rewired);
  assert.equal(first.needsHeavy, true);
  planner.applyHeavyLocal(rewired);
  const keyConfirmed = planner.current?.graphKey;
  const broken = pub04IncompletePortDraft(rewired);
  const second = planner.sync(broken);
  assert.equal(second.needsHeavy, false);
  assert.equal(second.graphKey, keyConfirmed);
  assert.equal(
    sliceEqualsFull(fullWireGraphSlices(rewired), rewired),
    true,
    "эталон полного расчёта совпадает с подтверждённой ревизией",
  );
  publicationGraphRefresh({ snapshot: broken, planner, expectConfirmedKey: keyConfirmed });
});

test("PUB-07.01 — обмен сетей, выход и привязки событий: срез = полный preview на каждой ревизии", () => {
  const baseline = pub07DualBlockBaseline();
  const events = pub07EventsBindingsBaseline();
  const steps = [
    baseline,
    pub07SwapConstantWires(baseline),
    pub07MoveExtraOutput(baseline),
    pub07SwapEventBindings(events),
  ];
  for (const snapshot of steps) {
    assert.equal(sliceEqualsFull(fullWireGraphSlices(snapshot), snapshot), true);
    publicationWireSliceMatchesFull({
      snapshot,
      published: { slices: fullWireGraphSlices(snapshot), graphKey: fullWireGraphKey(snapshot) },
    });
  }
});

test("PUB-07.02 — владелец global и rename блока: выбор как в полном расчёте, targetKey сохранён", async () => {
  const withoutSaved = pub07OwnerWithoutSavedRecord();
  const shuffled = pub06AfterOwnerShuffle(withoutSaved);
  publicationGlobalOwnerMatchesFull({ snapshot: shuffled, expectedOwner: globalOwnerOracle(shuffled) });

  const withSaved = pub07OwnerWithSavedRecord(pub07OwnerWithoutSavedRecord());
  const shuffledSaved = pub06AfterOwnerShuffle(withSaved);
  assert.equal(globalOwnerOracle(shuffledSaved), "s1", "сохранённая запись владельца фиксирует s1");
  publicationGlobalOwnerMatchesFull({ snapshot: shuffledSaved });

  const renamed = pub07RenameDepotBlock(withSaved);
  const planner = createEditorTopologyPlanner();
  planner.applyHeavyLocal(withSaved);
  const keyBefore = fullWireGraphKey(withSaved);
  planner.applyHeavyLocal(renamed);
  assert.equal(fullWireGraphKey(renamed), keyBefore);
  const run = createSectionRun({ seed: 21 });
  const launched = await run.launch(renamed, {
    open: async (compiled) => ({
      simulation: await compiled.circuit.createSimulation(),
      stop() {},
    }),
  });
  assert.equal(launched.applied, true);
  const compiled = run.check(renamed);
  const index = buildSourceTargetIndex(compiled, { sessionId: "pub-07-rename" });
  const yard = index.entries.find((row) => row.name === "yard" || row.label === "yard");
  assert.ok(yard?.targetKey);
  publicationRenamePreservesGraph({
    sessionId: "pub-07-rename",
    beforeSnapshot: withSaved,
    afterSnapshot: renamed,
    planner,
    rename: { fromName: "depot", toName: "yard" },
  });
});

test("PUB-09.01 — вставка, перестановка и rename: targetKey совпадает в публикации и индексе", async () => {
  const baseline = pub09Baseline();
  const first = await launchRun(baseline);
  const indexBefore = buildSourceTargetIndex(first.compiled, { sessionId: "sess-a" });
  const targetsBefore = publicationStableTargets(first.publication, indexBefore);

  const feedBefore = planDevices(first.compiled).find((d) => d.name === "feed");
  const sinkBefore = planDevices(first.compiled).find((d) => d.name === "sink");
  assert.ok(feedBefore && sinkBefore);
  const deviceIdBefore = feedBefore.id;

  const reordered = pub09InsertAndReorder(baseline);
  const second = await launchRun(reordered);
  assert.notEqual(
    planDevices(second.compiled).find((d) => d.name === "feed")?.id,
    deviceIdBefore,
    "локальный deviceId меняется при вставке",
  );

  const renamed = pub09RenameConfirmed(reordered);
  const confirm = applyTargetCorrespondence(
    { sessionId: "sess-a" },
    { kind: "rename", fromName: "feed", toName: "feeder" },
  );
  assert.equal(confirm.ok, true);

  const third = await launchRun(renamed);
  const indexAfter = buildSourceTargetIndex(third.compiled, { sessionId: "sess-a" });
  const targetsAfter = publicationStableTargets(third.publication, indexAfter);

  const stableFeed = targetsBefore.devices.find((t) => t.label === "feed" || t.name === "feed");
  const stableFeedAfter = targetsAfter.devices.find((t) => t.label === "feeder" || t.name === "feeder");
  assert.ok(stableFeed?.targetKey);
  assert.ok(stableFeedAfter?.targetKey);
  assert.equal(stableFeed.targetKey, stableFeedAfter.targetKey);
  assert.notEqual(stableFeedAfter.deviceId, deviceIdBefore);
  assert.notEqual(stableFeedAfter.targetKey, stableFeedAfter.deviceId);

  for (const eventTarget of targetsAfter.events) {
    const indexRow = indexAfter.entries.find((e) => e.targetKey === eventTarget.targetKey);
    assert.ok(indexRow, "событие индексируется по targetKey");
  }
});

test("PUB-09.02 — удаление и одноимённый блок: новый ключ, старый недоступен, неоднозначность отклонена", async () => {
  const baseline = pub09Baseline();
  const first = await launchRun(baseline);
  const indexBefore = buildSourceTargetIndex(first.compiled, { sessionId: "sess-b" });
  const targetsBefore = publicationStableTargets(first.publication, indexBefore);
  const oldKey = targetsBefore.devices.find((t) => t.name === "feed")?.targetKey;
  assert.ok(oldKey);

  const recreated = pub09DeleteAndRecreate(baseline);
  const second = await launchRun(recreated);
  const indexAfter = buildSourceTargetIndex(second.compiled, { sessionId: "sess-b" });
  const targetsAfter = publicationStableTargets(second.publication, indexAfter);
  const newFeed = targetsAfter.devices.find((t) => t.name === "feed");
  assert.ok(newFeed?.targetKey);
  assert.notEqual(newFeed.targetKey, oldKey);

  const oldResolved = resolvePublicationTarget({ sessionId: "sess-b" }, oldKey);
  assert.equal(oldResolved.available, false);

  const ambiguous = applyTargetCorrespondence(
    { sessionId: "sess-b" },
    pub09AmbiguousMapping(planDevices(second.compiled).map((d) => d.id)),
  );
  assert.equal(ambiguous.ok, false);
  const guessed = resolvePublicationTarget({ sessionId: "sess-b" }, oldKey);
  assert.equal(guessed.available, false);
});

test("PUB-05.01 — два подписчика после принятого тика: одинаковый результат, повтор без новых агрегаций", async () => {
  const snapshot = pub01ArithmeticBaseline();
  const ctx = await launchRun(snapshot);
  const oracle = channelBoundaryOracle(ctx.run, ctx.publication, ctx.compiled, null);
  const repeats = repeatReadsOracle(ctx.run, ctx.publication, "green_1");
  assert.equal(repeats.reads.length, 4);
  assert.equal(oracle.total, 10);
  resetPublicationMetrics(ctx.run.simulation);
  const expected = expectedBudgetSingleChannelStep(3);

  publicationRepeatReadsBudget({
    run: ctx.run,
    simulation: ctx.run.simulation,
    compiled: ctx.compiled,
    publication: ctx.publication,
    oracle,
    repeats,
    expected,
  });
});

test("PUB-05.02 — шаг, back и смена плана: растущий order, tick может уменьшаться", async () => {
  const snapshot = pub02HistoryBaseline();
  const seed = 1;
  const run = createSectionRun({ seed });
  const launched = await run.launch(snapshot);
  assert.equal(launched.applied, true);
  await run.step();
  await run.step();
  const acceptor = createPublicationOrderAcceptor({ tick: 0, publicationOrder: 0 });
  assert.equal(acceptor.accept({ tick: 1, publicationOrder: 1 }).accepted, true);
  assert.equal(acceptor.accept({ tick: 2, publicationOrder: 2 }).accepted, true);
  await run.back();
  assert.equal(run.simulation.tick, 1);
  const backAccept = acceptor.accept({ tick: 1, publicationOrder: 3 });
  assert.equal(backAccept.accepted, true);
  assert.equal(backAccept.state.publicationOrder, 3);
  assert.ok(backAccept.state.tick <= 2, "tick на back не растёт обязательно");

  const livePublication = run.publication;
  const retired = run.retire();
  assert.ok(retired.staleRun);
  assert.equal(run.publication, null);
  acceptor.invalidatePlan();

  const trimmed = pub01WithoutHighSource(pub01ArithmeticBaseline());
  const run2 = createSectionRun({ seed });
  await run2.launch(trimmed);
  await run2.step();
  assert.ok(run2.publication);
  assert.notEqual(run2.publication.tick, retired.staleRun?.tick);

  publicationTransitionOrder({
    run,
    run2,
    simulation: run.simulation,
    simulation2: run2.simulation,
    acceptor,
    stalePublication: retired.staleRun,
    livePublication,
    currentPublication: run2.publication,
    planGeneration: acceptor.planGeneration(),
  });
});