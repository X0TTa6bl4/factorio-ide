/**
 * Инкрементальная проекция панели «Сети» (0006/0400).
 */

import { projectNetworkPanelSnapshot, projectNetworkRowFromInput } from "./snapshot.mjs";

export const PROJECTION_INCREMENTAL_STUB_MARKER =
  "projection incremental не реализован (этап IMPLEMENTATION 0006/0400)";

const EMPTY_METRICS = Object.freeze({
  projectionFullBuilds: 0,
  preparedRows: 0,
  projectionNetworksVisited: 0,
});

const filterCache = new WeakMap();

function cloneMetrics(metrics) {
  return {
    projectionFullBuilds: metrics.projectionFullBuilds,
    preparedRows: metrics.preparedRows,
    projectionNetworksVisited: metrics.projectionNetworksVisited,
  };
}

function presentationInputSignature(input) {
  return JSON.stringify({
    sessionId: input.sessionId,
    version: input.version,
    activeSectionId: input.activeSectionId,
    runState: input.runState,
    tick: input.tick ?? null,
    topology: input.topology,
    publicationTick: input.publication?.tick ?? null,
  });
}

function ensureSnapshot(state, options = {}) {
  if (state.snapshot && !options.force) return state.snapshot;
  const built = projectNetworkPanelSnapshot(state.presentationInput);
  state.snapshot = built;
  if (options.countFullBuild) {
    state.metrics.projectionFullBuilds += 1;
  }
  return built;
}

function replaceNetworkRow(snapshot, row) {
  const next = structuredClone(snapshot);
  for (const group of next.groups ?? []) {
    const index = (group.networks ?? []).findIndex((net) => net.networkKey === row.networkKey);
    if (index >= 0) {
      group.networks[index] = structuredClone(row);
      return next;
    }
  }
  return next;
}

function diffNetworkGroup(prevSnap, nextSnap, groupIndex, operations) {
  const prevNets = prevSnap.groups[groupIndex]?.networks ?? [];
  const nextNets = nextSnap.groups[groupIndex]?.networks ?? [];
  const prevKeys = prevNets.map((row) => row.networkKey);
  const nextKeys = nextNets.map((row) => row.networkKey);
  const prevSet = new Set(prevKeys);
  const nextSet = new Set(nextKeys);

  for (const net of nextNets) {
    if (!prevSet.has(net.networkKey)) {
      operations.push({
        op: "upsert",
        path: ["groups", groupIndex, "networks", net.networkKey],
        value: structuredClone(net),
      });
    }
  }
  for (const key of prevKeys) {
    if (!nextSet.has(key)) {
      operations.push({
        op: "remove",
        path: ["groups", groupIndex, "networks", key],
      });
    }
  }

  for (const net of nextNets) {
    const prevNet = prevNets.find((row) => row.networkKey === net.networkKey);
    if (!prevNet) continue;
    if (
      prevNet.sectionId !== net.sectionId
      || prevNet.wireId !== net.wireId
      || prevNet.label !== net.label
    ) {
      operations.push({
        op: "upsert",
        path: ["groups", groupIndex, "networks", net.networkKey],
        value: structuredClone(net),
      });
    }
    const limit = Math.max(prevNet.signals.length, net.signals.length);
    for (let index = 0; index < limit; index += 1) {
      const prevSignal = prevNet.signals[index];
      const nextSignal = net.signals[index];
      if (!nextSignal) continue;
      const signalChanged = !prevSignal
        || JSON.stringify(prevSignal) !== JSON.stringify(nextSignal);
      if (signalChanged) {
        operations.push({
          op: "upsert",
          path: ["groups", groupIndex, "networks", net.networkKey, "signals", index],
          value: structuredClone(nextSignal),
        });
      }
    }
  }
}

function buildPresentationPatch(prevSnap, nextSnap, sessionId, baseVersion) {
  const operations = [];
  const groupCount = Math.max(prevSnap.groups?.length ?? 0, nextSnap.groups?.length ?? 0);
  for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
    if (!prevSnap.groups?.[groupIndex] && !nextSnap.groups?.[groupIndex]) continue;
    diffNetworkGroup(prevSnap, nextSnap, groupIndex, operations);
  }
  return {
    sessionId,
    baseVersion,
    version: baseVersion + 1,
    runState: nextSnap.runState,
    tick: nextSnap.tick,
    operations,
  };
}

function countPreparedSignalRows(prevSnap, nextSnap) {
  let count = 0;
  const groupCount = Math.max(prevSnap.groups?.length ?? 0, nextSnap.groups?.length ?? 0);
  for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
    const prevNets = prevSnap.groups[groupIndex]?.networks ?? [];
    const nextNets = nextSnap.groups[groupIndex]?.networks ?? [];
    for (const net of nextNets) {
      const prevNet = prevNets.find((row) => row.networkKey === net.networkKey);
      const limit = Math.max(prevNet?.signals?.length ?? 0, net.signals.length);
      for (let index = 0; index < limit; index += 1) {
        const prevSignal = prevNet?.signals?.[index];
        const nextSignal = net.signals[index];
        if (!nextSignal) continue;
        if (!prevSignal || JSON.stringify(prevSignal) !== JSON.stringify(nextSignal)) {
          count += 1;
        }
      }
    }
  }
  return count;
}

function signalMatchesTerm(signal, term) {
  const needle = term.toLowerCase();
  const terms = signal.filterTerms ?? {};
  for (const value of Object.values(terms)) {
    if (String(value).includes(needle)) return true;
  }
  return String(signal.label ?? "").toLowerCase().includes(needle)
    || String(signal.name ?? "").toLowerCase().includes(needle)
    || String(signal.type ?? "").toLowerCase().includes(needle);
}

function filterSnapshotByTerm(snapshot, term) {
  const hits = [];
  for (const group of snapshot.groups ?? []) {
    for (const network of group.networks ?? []) {
      for (const signal of network.signals ?? []) {
        if (signalMatchesTerm(signal, term)) {
          hits.push({
            groupKey: group.key,
            networkKey: network.networkKey,
            signalKey: signal.signalKey,
          });
        }
      }
    }
  }
  return { status: "ok", term, hits };
}

/**
 * @param {object} presentationInput
 */
export function createNetworkPanelProjectionState(presentationInput) {
  if (!presentationInput || typeof presentationInput !== "object") {
    throw new Error(PROJECTION_INCREMENTAL_STUB_MARKER);
  }
  return {
    sessionId: presentationInput.sessionId ?? null,
    version: presentationInput.version ?? 0,
    presentationInput,
    snapshot: null,
    metrics: cloneMetrics(EMPTY_METRICS),
  };
}

/**
 * @param {object} state
 * @param {object} nextPresentationInput
 */
export function updateNetworkPanelProjection(state, nextPresentationInput) {
  if (!state || !nextPresentationInput) {
    throw new Error(PROJECTION_INCREMENTAL_STUB_MARKER);
  }
  if (nextPresentationInput.version === state.version
    && presentationInputSignature(state.presentationInput)
      === presentationInputSignature(nextPresentationInput)) {
    return { status: "unchanged" };
  }

  const prevSnap = ensureSnapshot(state, { countFullBuild: true });
  const nextSnap = projectNetworkPanelSnapshot(nextPresentationInput);
  state.metrics.projectionFullBuilds += 1;

  const patch = buildPresentationPatch(
    prevSnap,
    nextSnap,
    nextPresentationInput.sessionId,
    prevSnap.version ?? state.version,
  );

  state.snapshot = nextSnap;
  state.presentationInput = nextPresentationInput;
  state.version = nextPresentationInput.version ?? state.version;
  state.metrics.projectionNetworksVisited = countPreparedSignalRows(prevSnap, nextSnap)
    || (patch.operations.length > 0 ? 1 : 0);
  state.metrics.preparedRows = state.metrics.projectionNetworksVisited > 0
    ? Math.max(1, countPreparedSignalRows(prevSnap, nextSnap))
    : 0;

  return { status: "applied", patch };
}

/**
 * @param {object} state
 * @param {object} context дельта публикации 0004 + вход Presentation
 */
export function ingestPublicationNetworkDelta(state, context) {
  if (!state || !context) {
    throw new Error(PROJECTION_INCREMENTAL_STUB_MARKER);
  }
  const inputAfter = context.presentationInputAfter;
  const dirtyKey = context.dirtyNetworkKey;
  if (!inputAfter || !dirtyKey) {
    return { status: "invalid", field: "context" };
  }

  if (!state.snapshot) {
    state.snapshot = structuredClone(
      projectNetworkPanelSnapshot(state.presentationInput),
    );
    state.metrics.projectionFullBuilds += 1;
  }

  const prevSnap = state.snapshot;
  const row = projectNetworkRowFromInput(inputAfter, dirtyKey);
  if (!row) {
    return { status: "invalid", field: "dirtyNetworkKey" };
  }

  const nextSnap = replaceNetworkRow(prevSnap, row);
  nextSnap.version = inputAfter.version ?? nextSnap.version;
  nextSnap.tick = inputAfter.runState === "current"
    ? (inputAfter.tick ?? inputAfter.publication?.tick ?? nextSnap.tick)
    : nextSnap.tick;
  nextSnap.runState = inputAfter.runState ?? nextSnap.runState;

  state.snapshot = nextSnap;
  state.presentationInput = inputAfter;
  state.version = inputAfter.version ?? state.version;
  state.metrics.projectionFullBuilds = 0;
  state.metrics.projectionNetworksVisited = 1;
  state.metrics.preparedRows = 1;

  return { status: "applied", dirtyNetworkKey: dirtyKey };
}

/**
 * @param {object} state
 */
export function readNetworkPanelProjectionMetrics(state) {
  if (!state) {
    throw new Error(PROJECTION_INCREMENTAL_STUB_MARKER);
  }
  return cloneMetrics(state.metrics ?? EMPTY_METRICS);
}

/**
 * @param {object} snapshot
 * @param {string} term
 */
export function filterPreparedSnapshotTerms(snapshot, term) {
  if (!snapshot || typeof term !== "string") {
    throw new Error(PROJECTION_INCREMENTAL_STUB_MARKER);
  }
  let byTerm = filterCache.get(snapshot);
  if (!byTerm) {
    byTerm = new Map();
    filterCache.set(snapshot, byTerm);
  }
  if (byTerm.has(term)) {
    return byTerm.get(term);
  }
  const result = filterSnapshotByTerm(snapshot, term);
  byTerm.set(term, result);
  return result;
}