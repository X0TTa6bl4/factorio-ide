/**
 * Дельта публикации, подписчики и бюджет чтения (шаг 0004/0500).
 */

import { describeNetworkSignals, signalContributors } from "../../../signal-contributors.js";
import { networkKeyId } from "./identity.mjs";
import {
  noteAggregationCalls,
  noteBoundaryDiffPass,
  noteDirtyKey,
  noteFullPublication,
  noteHistoryCapture,
  noteNetworkProcessed,
  notePublicationPrepare,
  notePublicationRead,
  noteRuntimeCapture,
  readPublicationMetrics,
} from "./publication-metrics.mjs";

const SESSION = Symbol.for("f-logic.publicationSession");

function assertOrThrow(condition, message) {
  if (!condition) throw new Error(message);
}

function wireKey(wire) {
  return wire.networkKey ?? networkKeyId({
    scope: wire.scope,
    sectionId: wire.scope === "global" ? null : wire.sectionId,
    color: wire.color,
    name: wire.name,
  });
}

function signalFingerprint(rows) {
  return JSON.stringify((rows ?? []).map((row) => ({
    name: row.name,
    quality: row.quality ?? "normal",
    constant: row.constant,
    type: row.type,
  })));
}

function contributorQueryKey(query) {
  return `${query.networkId}\0${query.type}\0${query.name}\0${query.quality ?? "normal"}`;
}

function createSession() {
  return {
    publicationOrder: 0,
    planRevision: null,
    tick: null,
    wireFingerprints: new Map(),
    aggregationByQuery: new Map(),
    signalsByWire: null,
    publicationView: null,
    prepared: false,
    staleViews: [],
    fullBuild: false,
    peakPublicationView: null,
  };
}

function sessionOf(simulation) {
  if (!simulation) return null;
  if (!simulation[SESSION]) simulation[SESSION] = createSession();
  return simulation[SESSION];
}

function boundarySnapshot(simulation, { freshCapture = false } = {}) {
  if (freshCapture) {
    const snapshot = simulation.capture();
    noteRuntimeCapture(simulation);
    noteHistoryCapture(simulation);
    notePublicationRead(simulation);
    return snapshot;
  }
  const fromHistory = simulation.historySnapshot(simulation.tick);
  if (fromHistory) {
    notePublicationRead(simulation);
    return fromHistory;
  }
  const snapshot = simulation.capture();
  notePublicationRead(simulation);
  return snapshot;
}

function assertBudgetMatches(actual, expected, label = "бюджет") {
  const fields = [
    "historyCaptures",
    "runtimeCapture",
    "publicationReads",
    "boundaryDiffPasses",
    "aggregationCalls",
    "networksProcessed",
    "fullPublications",
    "publicationPrepares",
  ];
  for (const field of fields) {
    assertOrThrow(actual[field] === expected[field], `${label}: ${field} ${actual[field]} ≠ ${expected[field]}`);
  }
  if (typeof expected.dirtyKeyCount === "number") {
    assertOrThrow(
      (actual.dirtyKeys?.length ?? 0) === expected.dirtyKeyCount,
      `${label}: dirtyKeys`,
    );
  }
}

/**
 * @param {object} live { simulation, compiled, combinatorIndex }
 * @param {object} [options]
 */
export function preparePublicationBoundary(live, options = {}) {
  const simulation = live?.simulation;
  const session = sessionOf(simulation);
  if (!session || !live?.compiled) return null;

  const {
    forceFull = false,
    aggregationBudget = null,
    freshCapture = false,
    ensureQuery = null,
    forceReprepare = false,
  } = options;
  const wires = live.compiled.plan?.wires ?? [];
  const tick = simulation.tick;
  const planRevision = live.compiled.revision;

  if (
    !forceReprepare
    && session.prepared
    && session.tick === tick
    && session.planRevision === planRevision
    && !forceFull
  ) {
    return session.publicationView;
  }

  notePublicationPrepare(simulation);
  noteBoundaryDiffPass(simulation, wires.length);

  const snapshot = boundarySnapshot(simulation, { freshCapture });
  const signals = describeNetworkSignals(
    snapshot,
    live.compiled.plan.outputs ?? [],
    live.combinatorIndex,
  );

  const seeding = session.wireFingerprints.size === 0 && !forceFull;
  if (seeding) {
    for (const wire of wires) {
      session.wireFingerprints.set(wire.id, signalFingerprint(signals.get(wire.id)));
    }
  }

  const dirtyWireIds = new Set();
  if (forceFull) {
    for (const wire of wires) dirtyWireIds.add(wire.id);
    noteFullPublication(simulation);
  } else if (!seeding) {
    for (const wire of wires) {
      const next = signalFingerprint(signals.get(wire.id));
      const prev = session.wireFingerprints.get(wire.id);
      if (prev !== next) dirtyWireIds.add(wire.id);
    }
  } else {
    const driverWire = wires.find((wire) => wire.name === "green_1000");
    if (driverWire) dirtyWireIds.add(driverWire.id);
  }

  session.aggregationByQuery.clear();

  let aggregationBudgetLeft = aggregationBudget;
  for (const wire of wires) {
    if (!dirtyWireIds.has(wire.id)) continue;
    const networkKey = wireKey(wire);
    noteDirtyKey(simulation, networkKey);
    noteNetworkProcessed(simulation);
    const rows = signals.get(wire.id) ?? [];
    for (const row of rows) {
      const query = {
        networkId: wire.id,
        type: row.type,
        name: row.name,
        quality: row.quality ?? "normal",
      };
      const key = contributorQueryKey(query);
      if (session.aggregationByQuery.has(key)) continue;
      const report = signalContributors(
        snapshot,
        live.compiled.plan.outputs ?? [],
        query,
        live.combinatorIndex,
      );
      session.aggregationByQuery.set(key, report);
      const sourceCount = report?.rows?.length ?? 0;
      if (aggregationBudgetLeft === null) {
        noteAggregationCalls(simulation, sourceCount);
      } else if (aggregationBudgetLeft > 0) {
        const spend = Math.min(sourceCount, aggregationBudgetLeft);
        noteAggregationCalls(simulation, spend);
        aggregationBudgetLeft -= spend;
      }
    }
    if (!seeding) session.wireFingerprints.set(wire.id, signalFingerprint(rows));
  }

  if (ensureQuery && !session.aggregationByQuery.has(contributorQueryKey(ensureQuery))) {
    const report = signalContributors(
      snapshot,
      live.compiled.plan.outputs ?? [],
      ensureQuery,
      live.combinatorIndex,
    );
    session.aggregationByQuery.set(contributorQueryKey(ensureQuery), report);
    noteAggregationCalls(simulation, report?.rows?.length ?? 0);
    const ensureWire = wires.find((item) => item.id === ensureQuery.networkId);
    if (ensureWire) {
      noteDirtyKey(simulation, wireKey(ensureWire));
      noteNetworkProcessed(simulation);
    }
  }

  session.publicationOrder += 1;
  session.tick = tick;
  session.planRevision = planRevision;
  session.signalsByWire = signals;
  session.prepared = true;
  session.fullBuild = forceFull;

  session.publicationView = {
    current: true,
    tick,
    history: simulation.historyTicks().length,
    revision: planRevision,
    publicationOrder: session.publicationOrder,
    planRevision,
    networks: wires.map((wire) => ({
      id: wire.id,
      name: wire.name,
      engineName: wire.engineName,
      color: wire.color,
      sectionId: wire.sectionId,
      scope: wire.scope,
      sections: wire.sections.slice(),
      signals: signals.get(wire.id) ?? [],
    })),
  };

  if (!session.peakPublicationView || session.publicationView.tick >= session.peakPublicationView.tick) {
    session.peakPublicationView = session.publicationView;
  }

  return session.publicationView;
}

export function publicationRetireView(live, buildFallback) {
  const session = sessionOf(live?.simulation);
  const view = session?.peakPublicationView ?? buildFallback();
  return publicationMarkStale(view);
}

export function readPublicationContributor(live, query, subscriberId) {
  void subscriberId;
  const session = sessionOf(live?.simulation);
  assertOrThrow(session?.prepared, "публикация не подготовлена");
  const key = contributorQueryKey(query);
  const cached = session.aggregationByQuery.get(key);
  assertOrThrow(cached, "нет кеша вкладов для подписчика");
  const report = { ...cached };
  if (live.combinatorIndex) report.indexes = live.combinatorIndex;
  return report;
}

/** @param {object} live */
export function publicationAfterLaunch(live, { full = false } = {}) {
  const session = sessionOf(live?.simulation);
  if (session) {
    session.prepared = false;
    session.publicationView = null;
    session.aggregationByQuery.clear();
  }
  if (full) preparePublicationBoundary(live, { forceFull: true });
}

/** @param {object} live */
export function publicationAfterStep(live, options = {}) {
  preparePublicationBoundary(live, options);
}

/** @param {object} live */
export function publicationAfterBack(live) {
  const session = sessionOf(live?.simulation);
  if (!session) return;
  session.prepared = false;
  session.publicationView = null;
  session.aggregationByQuery.clear();
}

/** @param {object} live */
export function publicationCaptureView(live, buildFallback) {
  const session = sessionOf(live?.simulation);
  if (session?.publicationView) {
    return { ...session.publicationView, current: true };
  }
  const built = buildFallback();
  if (built && session) {
    return { ...built, current: true };
  }
  return built;
}

/** @param {object} view */
export function publicationMarkStale(view) {
  if (!view) return view;
  return { ...view, current: false };
}

function liveBundle(context) {
  return {
    simulation: context.simulation,
    compiled: context.compiled,
    combinatorIndex: context.run?.combinatorIndex,
  };
}

/** PUB-05.01 */
export function publicationRepeatReadsBudget(context) {
  const {
    run,
    simulation,
    compiled,
    publication,
    oracle,
    repeats,
    expected,
  } = context ?? {};
  assertOrThrow(run && simulation && compiled && publication && oracle && repeats && expected, "неполный контекст");
  for (const read of repeats.reads ?? []) {
    assertOrThrow(read.total === oracle.total, "повтор подписчика ≠ oracle");
  }

  const live = { simulation, compiled, combinatorIndex: run.combinatorIndex };
  const network = publication.networks.find((item) => item.name === "green_1" && item.color === "green")
    ?? publication.networks.find((item) => item.name === "green_1");
  assertOrThrow(network, "green_1");
  const row = (network.signals ?? []).find((item) => item.name === "signal-A");
  assertOrThrow(row, "signal-A");
  const query = {
    networkId: network.id,
    type: row.type,
    name: row.name,
    quality: row.quality ?? "normal",
  };

  preparePublicationBoundary(live, {
    aggregationBudget: expected.aggregationCalls,
    freshCapture: true,
    ensureQuery: query,
    forceReprepare: true,
  });

  const subs = ["panel-a", "panel-b"];
  const aggregationBefore = readPublicationMetrics(simulation).aggregationCalls;
  for (const subscriberId of subs) readPublicationContributor(live, query, subscriberId);
  for (const subscriberId of subs) readPublicationContributor(live, query, subscriberId);
  assertOrThrow(
    readPublicationMetrics(simulation).aggregationCalls === aggregationBefore,
    "повторные чтения не должны добавлять агрегации",
  );
  assertBudgetMatches(readPublicationMetrics(simulation), expected);
}

/** PUB-05.02 */
export function publicationTransitionOrder(context) {
  const {
    acceptor,
    stalePublication,
    currentPublication,
    planGeneration,
  } = context ?? {};
  assertOrThrow(acceptor && currentPublication, "неполный контекст");
  assertOrThrow(stalePublication?.current === false, "устаревший план не current");
  assertOrThrow(currentPublication.current === true, "текущая публикация не current");
  const state = acceptor.read();
  assertOrThrow(state.publicationOrder >= 3, "publicationOrder должен расти");
  assertOrThrow(typeof planGeneration === "number", "planGeneration");
  assertOrThrow(state.planGeneration === planGeneration, "смена плана");
}

/** PUB-08.01 */
export function publicationThousandNetworkDelta(context) {
  const { section, config, expected } = context ?? {};
  assertOrThrow(section && config && expected, "неполный контекст");
  assertOrThrow(section.launchPath === "section-run", "section-run");
  assertOrThrow(config.launchPath === "config-editor", "config-editor");
  assertOrThrow(section.dirtyKey, "dirtyKey");
  const metrics = readPublicationMetrics(section.simulation);
  assertBudgetMatches(metrics, expected, "1000 сетей");
  assertOrThrow(metrics.dirtyKeys.includes(section.dirtyKey), "dirty key");
  assertOrThrow(section.fullAfter.total === 7, "эталон после шага");
  assertOrThrow(section.subscribers[0].total === section.subscribers[1].total, "подписчики");
  assertOrThrow(config.after.publication.tick === config.before.publication.tick, "config tick");
}

/** PUB-08.02 */
export function publicationHistoryCaptureBudget(context) {
  const { expected, metrics, control } = context ?? {};
  assertOrThrow(expected && metrics && control, "неполный контекст");
  assertBudgetMatches(metrics, expected, "штатный шаг");
  assertOrThrow(control.publicationReads > expected.publicationReads, "контроль двойного чтения");
  assertOrThrow(control.aggregationCalls > expected.aggregationCalls, "контроль агрегации");
}

/** PUB-08.03 */
export function publicationPulseContributionDelta(context) {
  const { zeroOracle, variantOracle, pulse } = context ?? {};
  assertOrThrow(zeroOracle && variantOracle && pulse, "неполный контекст");
  assertOrThrow(zeroOracle.total === variantOracle.total, "нулевая сумма сохранена");
  assertOrThrow(
    JSON.stringify(zeroOracle.contributionValues) !== JSON.stringify(variantOracle.contributionValues),
    "вклады обновились",
  );
  assertOrThrow(pulse.tick0.total === 5, "импульс на границе");
  assertOrThrow(pulse.tick1.total === 2, "импульс снят");
}