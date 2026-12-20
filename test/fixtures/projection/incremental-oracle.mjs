/**
 * Эталон инкрементальной проекции — не импортирует incremental.mjs.
 */

import assert from "node:assert/strict";
import { networkPanelSnapshotOracle } from "../viewmodel/snapshot-oracle.mjs";
import {
  applyPresentationDelivery,
  createPresentationConsumer,
} from "../../../src/modules/network-presentation/application/index.mjs";
import { launchViewmodelRun, presentationInput } from "../viewmodel/harness.mjs";
import { ct06RevisionPlan } from "./incremental-scenarios.mjs";

export function fullPresentationSnapshot(presentationInput) {
  return networkPanelSnapshotOracle(presentationInput);
}

export function withPresentationMeta(snapshot, sessionId, version) {
  return {
    ...structuredClone(snapshot),
    sessionId,
    version,
  };
}

function groupNetworkKeys(snapshot, groupIndex) {
  return (snapshot.groups[groupIndex]?.networks ?? []).map((row) => row.networkKey);
}

function allNetworkKeys(snapshot) {
  const keys = new Set();
  for (const group of snapshot.groups ?? []) {
    for (const row of group.networks ?? []) keys.add(row.networkKey);
  }
  return keys;
}

export function networkKeyOrderSignature(snapshot) {
  return (snapshot.groups ?? [])
    .map((group) => (group.networks ?? []).map((row) => row.networkKey).join(","))
  .join("|");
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
      if (!nextSignal && prevSignal) continue;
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

/**
 * @param {object} prevSnap
 * @param {object} nextSnap
 * @param {{ sessionId: string, baseVersion: number }} meta
 */
export function presentationPatchOracle(prevSnap, nextSnap, meta) {
  const { sessionId, baseVersion } = meta;
  const version = baseVersion + 1;
  const operations = [];
  const groupCount = Math.max(prevSnap.groups?.length ?? 0, nextSnap.groups?.length ?? 0);
  for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
    if (!prevSnap.groups?.[groupIndex] && !nextSnap.groups?.[groupIndex]) continue;
    diffNetworkGroup(prevSnap, nextSnap, groupIndex, operations);
  }

  return {
    sessionId,
    baseVersion,
    version,
    runState: nextSnap.runState,
    tick: nextSnap.tick,
    operations,
  };
}

export function revisionNeedsFullSnapshot(prevSnap, nextSnap) {
  if (prevSnap.runState !== nextSnap.runState) return true;
  const prevKeys = allNetworkKeys(prevSnap);
  const nextKeys = allNetworkKeys(nextSnap);
  if (prevKeys.size !== nextKeys.size) return false;
  if (networkKeyOrderSignature(prevSnap) !== networkKeyOrderSignature(nextSnap)) {
    return [...prevKeys].every((key) => nextKeys.has(key));
  }
  return false;
}

export function incrementalDeliveryForRevision(prevSnap, nextSnap, meta) {
  if (revisionNeedsFullSnapshot(prevSnap, nextSnap)) {
    return { type: "snapshot", snapshot: nextSnap };
  }
  const patch = presentationPatchOracle(prevSnap, nextSnap, meta);
  const hasNetworkRemove = patch.operations.some(
    (op) => op.op === "remove" && op.path?.length === 4,
  );
  const hasSignalUpsert = patch.operations.some(
    (op) => op.op === "upsert" && (op.path?.length ?? 0) >= 6,
  );
  if (hasNetworkRemove && (hasSignalUpsert || patch.operations.length > 1)) {
    return { type: "snapshot", snapshot: nextSnap };
  }
  return { type: "patch", patch };
}

export function expectedThousandChannelMetrics(sourceCount = 1) {
  return {
    projectionFullBuilds: 0,
    preparedRows: sourceCount,
    projectionNetworksVisited: 1,
  };
}

export function assertPatchTouchesOnlyPaths(patch, allowedPaths) {
  const paths = patch.operations.map((op) => {
    if (op.op === "reorder") return "reorder:networks";
    return op.path.join(".");
  });
  for (const path of paths) {
    const ok = allowedPaths.some((allowed) => path === allowed || path.startsWith(`${allowed}.`));
    assert.ok(ok, `неожиданный путь patch: ${path}`);
  }
}

export function applySnapshotToConsumer(consumer, snapshot, options = {}) {
  const delivery = {
    type: "snapshot",
    snapshot,
    meta: options.confirmedSession ? { confirmedSession: true } : {},
  };
  const result = applyPresentationDelivery(consumer, delivery);
  return result;
}

export function applyPatchToConsumer(consumer, patch) {
  return applyPresentationDelivery(consumer, { type: "patch", patch });
}

export function bootstrapConsumerWithSnapshot(snapshot, options = {}) {
  const consumer = createPresentationConsumer();
  const applied = applySnapshotToConsumer(consumer, snapshot, options);
  assert.equal(applied.status, "applied");
  return consumer;
}

export function consumerMatchesFullSnapshot(consumer, fullSnapshot) {
  assert.deepEqual(consumer.snapshot, fullSnapshot);
  assert.equal(consumer.version, fullSnapshot.version);
  assert.equal(consumer.sessionId, fullSnapshot.sessionId);
}

export function assertConsumerMatchesFullRevision(consumer, fullSnapshot) {
  consumerMatchesFullSnapshot(consumer, fullSnapshot);
  assert.equal(consumer.runState, fullSnapshot.runState);
  assert.equal(consumer.tick, fullSnapshot.tick);
}

/**
 * @param {string} sessionId
 * @param {{ version: number, projectSnapshot: () => object, runState?: string, back?: boolean }} step
 */
export async function buildCt06Revision(sessionId, step) {
  const projectSnapshot = step.projectSnapshot();
  const { run, compiled, publication } = await launchViewmodelRun(projectSnapshot);
  let runState = step.runState ?? "current";
  let publicationForInput = runState === "current" ? publication : null;
  let tick = runState === "current" ? run.simulation.tick : null;
  if (step.back) {
    await run.step();
    await run.back();
    runState = "current";
    publicationForInput = run.publication;
    tick = run.simulation.tick;
  }
  const input = presentationInput({
    sessionId,
    snapshot: projectSnapshot,
    activeSectionId: "s1",
    runState,
    publication: publicationForInput,
    compiled,
    version: step.version,
    tick,
  });
  const full = withPresentationMeta(fullPresentationSnapshot(input), sessionId, step.version);
  full.runState = runState;
  full.tick = tick;
  return { input, full };
}

export async function buildCt06RevisionChain(sessionId) {
  const revisions = [];
  for (const step of ct06RevisionPlan()) {
    revisions.push(await buildCt06Revision(sessionId, step));
  }
  return revisions;
}

export function patchWithCorruptSignalValue(patch, wrongValue) {
  const copy = structuredClone(patch);
  const op = copy.operations.find(
    (row) => row.op === "upsert" && row.path?.includes("signals"),
  );
  assert.ok(op, "ожидали upsert сигнала для искажения");
  op.value = { ...structuredClone(op.value), value: wrongValue };
  return copy;
}

/** Невалидное по форме значение сигнала (строка вместо int). */
export function patchWithCorruptSignalString(patch) {
  const copy = structuredClone(patch);
  const op = copy.operations.find(
    (row) => row.op === "upsert" && row.path?.includes("signals"),
  );
  assert.ok(op, "ожидали upsert сигнала для искажения");
  op.value = "not-a-signal-row";
  return copy;
}