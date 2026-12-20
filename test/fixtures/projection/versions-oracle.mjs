/**
 * Эталон потребителя версий Presentation — не импортирует applyPresentationDelivery.
 */

import {
  validatePresentationPatch,
  validatePresentationSnapshot,
} from "../../../src/modules/network-presentation/application/schema.mjs";

function cloneState(consumer) {
  return {
    ready: consumer.ready,
    sessionId: consumer.sessionId,
    version: consumer.version,
    tick: consumer.tick,
    runState: consumer.runState,
    snapshot: consumer.snapshot ? structuredClone(consumer.snapshot) : null,
    journal: [...consumer.journal],
  };
}

export function createOraclePresentationConsumer() {
  return {
    ready: false,
    sessionId: null,
    version: -1,
    tick: null,
    runState: "none",
    snapshot: null,
    journal: [],
  };
}

function validateEnvelope(delivery) {
  if (!delivery || typeof delivery !== "object") {
    return { ok: false, status: "invalid", field: "delivery" };
  }
  if (delivery.type !== "snapshot" && delivery.type !== "patch") {
    return { ok: false, status: "invalid", field: "type" };
  }
  if (delivery.type === "snapshot") {
    if (!delivery.snapshot || typeof delivery.snapshot !== "object") {
      return { ok: false, status: "invalid", field: "snapshot" };
    }
  }
  if (delivery.type === "patch") {
    if (!delivery.patch || typeof delivery.patch !== "object") {
      return { ok: false, status: "invalid", field: "patch" };
    }
  }
  return { ok: true };
}

function networkList(snapshot, groupIndex) {
  return snapshot.groups[groupIndex]?.networks ?? null;
}

function findNetworkIndex(networks, networkKey) {
  return networks.findIndex((row) => row.networkKey === networkKey);
}

function patchOpTargetKey(op) {
  const path = op.path ?? [];
  if (path[0] === "groups" && path[2] === "networks" && path.length >= 4) {
    return path[3];
  }
  return null;
}

function patchTouchesNetwork(op, networkKey) {
  const path = op.path ?? [];
  if (path[0] !== "groups" || path[2] !== "networks") return false;
  return path[3] === networkKey;
}

function validatePatchConflicts(snapshot, patch) {
  const hasNetworkRemove = patch.operations.some(
    (row) => row.op === "remove" && row.path?.length === 4,
  );
  const hasUpsert = patch.operations.some((row) => row.op === "upsert");
  if (hasNetworkRemove && hasUpsert) {
    return { ok: false, status: "invalid", field: "operations" };
  }
  const removeNetKeys = patch.operations
    .filter((row) => row.op === "remove" && row.path?.length === 4)
    .map((row) => row.path[3]);
  const upsertNetKeys = patch.operations
    .filter((row) => row.op === "upsert" && row.path?.length === 4)
    .map((row) => row.path[3]);
  for (const key of removeNetKeys) {
    if (upsertNetKeys.includes(key)) {
      return { ok: false, status: "invalid", field: "operations" };
    }
  }
  const removedParents = new Set(removeNetKeys);
  const upsertKeys = new Set();
  for (let index = 0; index < patch.operations.length; index += 1) {
    const op = patch.operations[index];
    const prefix = `operations[${index}]`;
    if (op.op === "reorder") {
      const order = op.order;
      if (!Array.isArray(order)) {
        return { ok: false, status: "invalid", field: `${prefix}.order` };
      }
      const known = new Set((snapshot.groups[op.path[1]]?.networks ?? []).map((n) => n.networkKey));
      const seen = new Set();
      for (const key of order) {
        if (!known.has(key) || seen.has(key)) {
          return { ok: false, status: "invalid", field: `${prefix}.order` };
        }
        seen.add(key);
      }
      continue;
    }
    const path = op.path ?? [];
    if (path[0] === "groups" && Number.isInteger(path[1])) {
      if (!snapshot.groups[path[1]]) {
        return { ok: false, status: "invalid", field: `${prefix}.path` };
      }
    }
    const networkKey = patchOpTargetKey(op);
    if (networkKey) {
      const opKey = `${op.op}|${networkKey}|${path.slice(4).join(".")}`;
      if (upsertKeys.has(opKey)) {
        return { ok: false, status: "invalid", field: `${prefix}.path` };
      }
      upsertKeys.add(opKey);
    }
    if (removedParents.size > 0 && path.length > 4) {
      const parentKey = path[3];
      if (removedParents.has(parentKey)) {
        return { ok: false, status: "invalid", field: `${prefix}.path` };
      }
    }
    if (op.op === "upsert" && path.length >= 6) {
      const value = op.value;
      if (path[5] === 0 && value && typeof value.value !== "undefined") {
        if (value.value !== null && !Number.isInteger(value.value) && typeof value === "object") {
          if (typeof value.value === "string") {
            return { ok: false, status: "invalid", field: `${prefix}.value` };
          }
        }
      }
      if (typeof value === "string") {
        return { ok: false, status: "invalid", field: `${prefix}.value` };
      }
    }
  }
  return { ok: true };
}

function applyPatchOperations(snapshot, patch) {
  const next = structuredClone(snapshot);
  for (const op of patch.operations) {
    if (op.op === "reorder") {
      const groupIndex = op.path[1];
      const networks = networkList(next, groupIndex);
      const order = op.order;
      next.groups[groupIndex].networks = order.map((key) => (
        networks.find((row) => row.networkKey === key)
      ));
      continue;
    }
    const groupIndex = op.path[1];
    const networks = networkList(next, groupIndex);
    const networkKey = op.path[3];
    const netIndex = findNetworkIndex(networks, networkKey);
    if (op.op === "remove" && op.path.length === 4) {
      if (netIndex >= 0) networks.splice(netIndex, 1);
      continue;
    }
    if (op.op === "upsert" && op.path.length === 4) {
      if (netIndex >= 0) networks[netIndex] = op.value;
      else networks.push(op.value);
      continue;
    }
    if (op.op === "upsert" && op.path.length === 6 && op.path[4] === "signals") {
      const signalIndex = op.path[5];
      const net = networks[netIndex];
      if (!net) continue;
      if (typeof op.value === "object" && op.value.signalKey) {
        net.signals[signalIndex] = op.value;
      } else if (net.signals[signalIndex]) {
        Object.assign(net.signals[signalIndex], op.value);
      }
    }
  }
  next.version = patch.version;
  if (patch.runState) next.runState = patch.runState;
  if (patch.tick !== undefined) next.tick = patch.tick;
  return next;
}

function commitSnapshot(consumer, snapshot, journalNote) {
  consumer.ready = true;
  consumer.sessionId = snapshot.sessionId;
  consumer.version = snapshot.version;
  consumer.tick = snapshot.tick ?? null;
  consumer.runState = snapshot.runState ?? "none";
  consumer.snapshot = structuredClone(snapshot);
  consumer.journal.push(journalNote ?? `snapshot@${snapshot.version}`);
}

/**
 * @param {object} consumer
 * @param {object} delivery
 */
export function oracleApplyPresentationDelivery(consumer, delivery) {
  const envelope = validateEnvelope(delivery);
  if (!envelope.ok) {
    return { status: envelope.status, field: envelope.field, consumer: cloneState(consumer) };
  }

  if (delivery.type === "snapshot") {
    const snap = delivery.snapshot;
    const schema = validatePresentationSnapshot(snap);
    if (!schema.ok) {
      return { status: "invalid", field: schema.field, consumer: cloneState(consumer) };
    }
    const confirmed = delivery.meta?.confirmedSession === true;
    if (consumer.ready && snap.sessionId !== consumer.sessionId) {
      if (!confirmed) {
        return { status: "ignored", consumer: cloneState(consumer) };
      }
      commitSnapshot(consumer, snap, `session@${snap.sessionId}`);
      return { status: "applied", consumer: cloneState(consumer) };
    }
    if (consumer.ready && snap.sessionId === consumer.sessionId && snap.version <= consumer.version) {
      return { status: "ignored", consumer: cloneState(consumer) };
    }
    if (!consumer.ready || snap.sessionId === consumer.sessionId) {
      commitSnapshot(consumer, snap, `snapshot@${snap.version}`);
      return { status: "applied", consumer: cloneState(consumer) };
    }
    return { status: "ignored", consumer: cloneState(consumer) };
  }

  const patch = delivery.patch;
  if (!consumer.ready) {
    return { status: "needs-snapshot", consumer: cloneState(consumer) };
  }
  if (patch.sessionId !== consumer.sessionId) {
    return { status: "needs-snapshot", consumer: cloneState(consumer) };
  }
  if (patch.version <= patch.baseVersion) {
    const earlySchema = validatePresentationPatch(patch, {
      sessionId: consumer.sessionId,
      currentVersion: consumer.version,
      groupCount: consumer.snapshot?.groups?.length ?? 0,
    });
    if (!earlySchema.ok) {
      return {
        status: earlySchema.status ?? "invalid",
        field: earlySchema.field,
        consumer: cloneState(consumer),
      };
    }
  }
  if (patch.version <= consumer.version) {
    return { status: "ignored", consumer: cloneState(consumer) };
  }
  if (patch.baseVersion !== consumer.version) {
    return { status: "needs-snapshot", consumer: cloneState(consumer) };
  }

  const patchSchema = validatePresentationPatch(patch, {
    sessionId: consumer.sessionId,
    currentVersion: consumer.version,
    groupCount: consumer.snapshot?.groups?.length ?? 0,
  });
  if (!patchSchema.ok) {
    const status = patchSchema.status ?? "invalid";
    return {
      status,
      field: patchSchema.field,
      consumer: cloneState(consumer),
    };
  }

  const bodySchema = validatePresentationSnapshot({
    ...consumer.snapshot,
    version: patch.version,
    tick: patch.tick ?? consumer.snapshot.tick,
    runState: patch.runState ?? consumer.snapshot.runState,
  });
  if (!bodySchema.ok && patch.operations.length === 0) {
    return { status: "invalid", field: bodySchema.field, consumer: cloneState(consumer) };
  }

  const conflicts = validatePatchConflicts(consumer.snapshot, patch);
  if (!conflicts.ok) {
    return { status: conflicts.status, field: conflicts.field, consumer: cloneState(consumer) };
  }

  const staged = applyPatchOperations(consumer.snapshot, patch);
  const resultSchema = validatePresentationSnapshot(staged);
  if (!resultSchema.ok) {
    return { status: "invalid", field: resultSchema.field, consumer: cloneState(consumer) };
  }

  consumer.snapshot = staged;
  consumer.version = patch.version;
  consumer.tick = patch.tick ?? consumer.tick;
  consumer.runState = patch.runState ?? consumer.runState;
  consumer.journal.push(`patch@${patch.baseVersion}->${patch.version}`);
  return { status: "applied", consumer: cloneState(consumer) };
}

export function oracleFilterPresentationSupplierDelivery(activeSessionId, delivery) {
  const envelope = validateEnvelope(delivery);
  if (!envelope.ok) {
    return { deliver: false, reason: envelope.field };
  }
  if (delivery.type === "snapshot" && delivery.snapshot?.sessionId !== activeSessionId) {
    return { deliver: false, reason: "stale-session" };
  }
  if (delivery.type === "patch" && delivery.patch?.sessionId !== activeSessionId) {
    return { deliver: false, reason: "stale-session" };
  }
  return { deliver: true };
}

export function restoreConsumer(consumer, view) {
  consumer.ready = view.ready;
  consumer.sessionId = view.sessionId;
  consumer.version = view.version;
  consumer.tick = view.tick;
  consumer.runState = view.runState;
  consumer.snapshot = view.snapshot ? structuredClone(view.snapshot) : null;
  consumer.journal = [...view.journal];
}

export function applyOracleSequence(consumer, deliveries) {
  let last = null;
  for (const delivery of deliveries) {
    const result = oracleApplyPresentationDelivery(consumer, delivery);
    restoreConsumer(consumer, result.consumer);
    last = result;
  }
  return last;
}