/**
 * Эталон потребителя схемы Presentation — не импортирует validatePresentation*.
 */

import { validateNavigationCommand } from "../../../src/modules/navigation/application/index.mjs";
import { assertCommandHasNoAbsoluteRange } from "../navigation/commands-oracle.mjs";

const RUN_STATES = new Set(["none", "current", "stale"]);
const GROUP_KEYS = new Set(["local", "global"]);
const DIRECTIONS = new Set(["in", "out"]);

function fail(status, field, code = status) {
  return { ok: false, status, field, code };
}

function ok() {
  return { ok: true };
}

function isInteger(value) {
  return Number.isInteger(value);
}

function validateNavigationTargetShape(target, fieldPrefix) {
  if (target === null || target === undefined) return ok();
  if (typeof target !== "object") {
    return fail("invalid", fieldPrefix);
  }
  if (typeof target.targetKey !== "string" || target.targetKey === "") {
    return fail("invalid", `${fieldPrefix}.targetKey`);
  }
  if (typeof target.sectionId !== "string" || target.sectionId === "") {
    return fail("invalid", `${fieldPrefix}.sectionId`);
  }
  if (target.view !== "code" && target.view !== "events") {
    return fail("invalid", `${fieldPrefix}.view`);
  }
  if (target.port !== null && target.port !== undefined) {
    if (typeof target.port !== "object") {
      return fail("invalid", `${fieldPrefix}.port`);
    }
    if (target.port.direction !== "in" && target.port.direction !== "out") {
      return fail("invalid", `${fieldPrefix}.port.direction`);
    }
    if (target.port.color !== "red" && target.port.color !== "green") {
      return fail("invalid", `${fieldPrefix}.port.color`);
    }
  }
  if (target.bindingId !== null && target.bindingId !== undefined) {
    if (typeof target.bindingId !== "string" || target.bindingId === "") {
      return fail("invalid", `${fieldPrefix}.bindingId`);
    }
  }
  return ok();
}

function validateConnection(row, fieldPrefix) {
  if (typeof row.blockLabel !== "string") {
    return fail("invalid", `${fieldPrefix}.blockLabel`);
  }
  if (typeof row.directionLabel !== "string") {
    return fail("invalid", `${fieldPrefix}.directionLabel`);
  }
  if (!Array.isArray(row.directions) || row.directions.length === 0) {
    return fail("invalid", `${fieldPrefix}.directions`);
  }
  for (let index = 0; index < row.directions.length; index += 1) {
    if (!DIRECTIONS.has(row.directions[index])) {
      return fail("invalid", `${fieldPrefix}.directions[${index}]`);
    }
  }
  const nav = validateNavigationTargetShape(row.navigationTarget ?? null, `${fieldPrefix}.navigationTarget`);
  if (!nav.ok) return nav;
  return ok();
}

function validateSignal(row, fieldPrefix) {
  if (typeof row.signalKey !== "string" || row.signalKey === "") {
    return fail("invalid", `${fieldPrefix}.signalKey`);
  }
  if (row.value !== null && !isInteger(row.value)) {
    return fail("invalid", `${fieldPrefix}.value`);
  }
  if (!row.filterTerms || typeof row.filterTerms !== "object") {
    return fail("invalid", `${fieldPrefix}.filterTerms`);
  }
  if (!Array.isArray(row.contributions)) {
    return fail("invalid", `${fieldPrefix}.contributions`);
  }
  for (let index = 0; index < row.contributions.length; index += 1) {
    const contrib = row.contributions[index];
    const prefix = `${fieldPrefix}.contributions[${index}]`;
    if (!isInteger(contrib.value)) {
      return fail("invalid", `${prefix}.value`);
    }
    const cnav = validateNavigationTargetShape(contrib.navigationTarget ?? null, `${prefix}.navigationTarget`);
    if (!cnav.ok) return cnav;
  }
  return ok();
}

function validateNetwork(net, fieldPrefix) {
  if (typeof net.networkKey !== "string" || net.networkKey === "") {
    return fail("invalid", `${fieldPrefix}.networkKey`);
  }
  if (!Array.isArray(net.connections)) {
    return fail("invalid", `${fieldPrefix}.connections`);
  }
  for (let index = 0; index < net.connections.length; index += 1) {
    const result = validateConnection(net.connections[index], `${fieldPrefix}.connections[${index}]`);
    if (!result.ok) return result;
  }
  if (!Array.isArray(net.signals)) {
    return fail("invalid", `${fieldPrefix}.signals`);
  }
  const signalKeys = new Set();
  for (let index = 0; index < net.signals.length; index += 1) {
    const prefix = `${fieldPrefix}.signals[${index}]`;
    const result = validateSignal(net.signals[index], prefix);
    if (result && result.ok === false) return result;
    const key = net.signals[index].signalKey;
    if (signalKeys.has(key)) {
      return fail("invalid", `${prefix}.signalKey`);
    }
    signalKeys.add(key);
  }
  return { ok: true, networkKey: net.networkKey };
}

/**
 * @param {object} snapshot
 */
export function oracleValidatePresentationSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") {
    return fail("invalid", "snapshot");
  }
  if (typeof snapshot.sessionId !== "string" || snapshot.sessionId === "") {
    return fail("invalid", "sessionId");
  }
  if (!isInteger(snapshot.version) || snapshot.version < 0) {
    return fail("invalid", "version");
  }
  if (!RUN_STATES.has(snapshot.runState)) {
    return fail("invalid", "runState");
  }
  if (snapshot.runState === "current") {
    if (snapshot.tick !== null && !isInteger(snapshot.tick)) {
      return fail("invalid", "tick");
    }
  } else if (snapshot.tick !== null) {
    return fail("invalid", "tick");
  }
  if (!Array.isArray(snapshot.groups)) {
    return fail("invalid", "groups");
  }
  for (let g = 0; g < snapshot.groups.length; g += 1) {
    const group = snapshot.groups[g];
    const groupPrefix = `groups[${g}]`;
    if (!GROUP_KEYS.has(group.key)) {
      return fail("invalid", `${groupPrefix}.key`);
    }
    if (!Array.isArray(group.networks)) {
      return fail("invalid", `${groupPrefix}.networks`);
    }
    const networkKeys = new Set();
    for (let n = 0; n < group.networks.length; n += 1) {
      const netResult = validateNetwork(group.networks[n], `${groupPrefix}.networks[${n}]`);
      if (!netResult.ok) return netResult;
      if (networkKeys.has(netResult.networkKey)) {
        return fail("invalid", `${groupPrefix}.networks[${n}].networkKey`);
      }
      networkKeys.add(netResult.networkKey);
    }
  }
  return ok();
}

/**
 * @param {object} patch
 * @param {{ sessionId?: string, currentVersion?: number }} context
 */
export function oracleValidatePresentationPatch(patch, context = {}) {
  if (!patch || typeof patch !== "object") {
    return fail("invalid", "patch");
  }
  if (typeof patch.sessionId !== "string" || patch.sessionId === "") {
    return fail("invalid", "sessionId");
  }
  if (context.sessionId && patch.sessionId !== context.sessionId) {
    return fail("invalid", "sessionId");
  }
  if (!isInteger(patch.baseVersion) || !isInteger(patch.version)) {
    return fail("invalid", "version");
  }
  if (patch.version <= patch.baseVersion) {
    return fail("invalid", "version");
  }
  const current = context.currentVersion;
  if (isInteger(current) && patch.baseVersion !== current) {
    return {
      ok: false,
      status: "needs-snapshot",
      field: "baseVersion",
      code: "base-gap",
    };
  }
  if (!Array.isArray(patch.operations)) {
    return fail("invalid", "operations");
  }
  const groupCount = context.groupCount;
  const upsertKeys = new Set();
  for (let index = 0; index < patch.operations.length; index += 1) {
    const op = patch.operations[index];
    const prefix = `operations[${index}]`;
    if (!op || typeof op !== "object") {
      return fail("invalid", prefix);
    }
    if (op.op !== "upsert" && op.op !== "remove") {
      return fail("invalid", `${prefix}.op`);
    }
    if (!Array.isArray(op.path) || op.path.length === 0) {
      return fail("invalid", `${prefix}.path`);
    }
    if (op.path[0] === "groups" && isInteger(op.path[1]) && isInteger(groupCount)) {
      if (op.path[1] >= groupCount) {
        return fail("invalid", `${prefix}.path`);
      }
    }
    if (
      op.path[0] === "groups"
      && op.path[2] === "networks"
      && op.path.length === 4
    ) {
      const opKey = `groups[${op.path[1]}].networks|${op.path[3]}`;
      if (upsertKeys.has(opKey)) {
        return fail("invalid", `${prefix}.path`);
      }
      upsertKeys.add(opKey);
    }
  }
  return ok();
}

function navigationCommandFromPresentationTarget(target, sessionId) {
  return {
    sessionId,
    sectionId: target.sectionId,
    view: target.view ?? "code",
    targetKey: target.targetKey,
    port: target.port ?? null,
    bindingId: target.bindingId ?? null,
  };
}

/**
 * @param {object} target
 * @param {{ sessionId: string, kind?: string }} context
 */
export function oracleValidatePresentationNavigationTarget(target, context) {
  const sessionId = context?.sessionId ?? "fixture-session";
  const kind = context?.kind ?? target?.kind ?? "connection";
  const shape = validateNavigationTargetShape(target, "target");
  if (!shape.ok) return shape;

  if (kind === "connection" && target.port !== null && target.port !== undefined) {
    return fail("invalid", "target.port");
  }
  if (kind === "binding") {
    if (!target.bindingId) {
      return fail("invalid", "target.bindingId");
    }
    if (Array.isArray(context?.validBindingIds)
      && !context.validBindingIds.includes(target.bindingId)) {
      return fail("invalid", "target.bindingId");
    }
  } else if (target.bindingId) {
    return fail("invalid", "target.bindingId");
  }
  if (kind === "output" || kind === "binding") {
    if (!target.port || !target.port.color) {
      return fail("invalid", "target.port.color");
    }
  }

  const command = navigationCommandFromPresentationTarget(target, sessionId);
  try {
    assertCommandHasNoAbsoluteRange(command);
  } catch (error) {
    return fail("invalid", "target", "absolute-range");
  }
  const validated = validateNavigationCommand(command);
  if (!validated.ok) {
    return fail("invalid", "target", validated.code);
  }
  return ok();
}

export function corruptSnapshotField(snapshot, mutation) {
  const copy = structuredClone(snapshot);
  mutation(copy);
  return copy;
}