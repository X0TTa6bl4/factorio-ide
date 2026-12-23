/**
 * Контракт снимка, patch и целей навигации Presentation (0006/0200).
 */

import { validateNavigationCommand } from "../../navigation/application/index.mjs";

export const PROJECTION_SCHEMA_STUB_MARKER =
  "projection schema не реализован (этап IMPLEMENTATION 0006/0200)";

const RUN_STATES = new Set(["none", "current", "stale"]);
const GROUP_KEYS = new Set(["local", "global"]);
const DIRECTIONS = new Set(["in", "out"]);
const ABSOLUTE_RANGE_KEYS = ["range", "absoluteRange", "selectionStart", "selectionEnd", "line", "column"];
const BINDING_ID_PATTERN = /^b_[a-z0-9_]+$/;

function fail(status, field, code = status) {
  return { ok: false, status, field, code };
}

function ok() {
  return { ok: true };
}

function isInteger(value) {
  return Number.isInteger(value);
}

function commandHasNoAbsoluteRange(command) {
  for (const key of ABSOLUTE_RANGE_KEYS) {
    if (Object.hasOwn(command, key)) return false;
  }
  if (command.port && typeof command.port === "object") {
    for (const key of ABSOLUTE_RANGE_KEYS) {
      if (Object.hasOwn(command.port, key)) return false;
    }
  }
  return true;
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

function validateSnapshotBody(snapshot) {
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
 * @param {object} snapshot
 * @returns {{ ok: true } | { ok: false, status: string, field?: string, code?: string }}
 */
export function validatePresentationSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object" || Object.keys(snapshot).length === 0) {
    throw new Error(PROJECTION_SCHEMA_STUB_MARKER);
  }
  return validateSnapshotBody(snapshot);
}

/**
 * @param {object} patch
 * @param {{ sessionId?: string, currentVersion?: number, groupCount?: number }} context
 */
export function validatePresentationPatch(patch, context = {}) {
  if (!patch || typeof patch !== "object" || Object.keys(patch).length === 0) {
    throw new Error(PROJECTION_SCHEMA_STUB_MARKER);
  }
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
 * @param {object} target цель навигации из Presentation (поле `kind` на объекте)
 */
export function validatePresentationNavigationTarget(target) {
  if (!target || typeof target !== "object" || Object.keys(target).length === 0) {
    throw new Error(PROJECTION_SCHEMA_STUB_MARKER);
  }
  const sessionId = typeof target.sessionId === "string" && target.sessionId !== ""
    ? target.sessionId
    : "fixture-session";
  const kind = target.kind ?? "connection";
  const shape = validateNavigationTargetShape(target, "target");
  if (!shape.ok) return shape;

  if (kind === "connection" && target.port !== null && target.port !== undefined) {
    return fail("invalid", "target.port");
  }
  if (kind === "binding") {
    if (!target.bindingId) {
      return fail("invalid", "target.bindingId");
    }
    if (!BINDING_ID_PATTERN.test(target.bindingId)) {
      return fail("invalid", "target.bindingId");
    }
    if (Array.isArray(target.validBindingIds)
      && !target.validBindingIds.includes(target.bindingId)) {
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
  if (!commandHasNoAbsoluteRange(command)) {
    return fail("invalid", "target", "absolute-range");
  }
  const validated = validateNavigationCommand(command);
  if (!validated.ok) {
    return fail("invalid", "target", validated.code);
  }
  return ok();
}