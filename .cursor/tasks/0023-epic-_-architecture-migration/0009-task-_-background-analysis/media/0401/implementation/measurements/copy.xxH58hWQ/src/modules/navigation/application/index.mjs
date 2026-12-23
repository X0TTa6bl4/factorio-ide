/**
 * Разрешение намерения навигации и план открытия (0005/0100, 0200).
 */

import { resolvePublicationTarget } from "../../publications/application/identity.mjs";

export const NAVIGATION_STUB_MARKER =
  "navigation resolve-target не реализован (этап IMPLEMENTATION 0005/0100)";

export const NAVIGATION_TARGETS_STUB_MARKER =
  "navigation event-targets не реализован (этап IMPLEMENTATION 0005/0200)";

const ABSOLUTE_RANGE_KEYS = ["range", "absoluteRange", "selectionStart", "selectionEnd", "line", "column"];

function indexEntry(sourceIndex, targetKey) {
  return (sourceIndex?.entries ?? []).find((entry) => entry.targetKey === targetKey) ?? null;
}

function deviceIdForTargetKey(sourceIndex, targetKey) {
  return indexEntry(sourceIndex, targetKey)?.deviceId ?? null;
}

function portsForDevice(compiled, deviceId) {
  return (compiled?.editorTopology?.ports ?? []).filter((port) => port.deviceId === deviceId);
}

function outputsForDevice(compiled, deviceId) {
  return (compiled?.plan?.outputs ?? []).filter((row) => row.deviceId === deviceId);
}

function resolveEventOpenPlan(compiled, sourceIndex, { targetKey, bindingId, port, view }) {
  const entry = indexEntry(sourceIndex, targetKey);
  if (!entry || entry.kind !== "event") return null;

  const outputs = outputsForDevice(compiled, entry.deviceId);
  if (bindingId) {
    const link = outputs.find((row) => row.bindingId === bindingId);
    if (!link?.range) return null;
    if (port && port.color !== link.color) return null;
    return {
      sectionId: link.sectionId ?? entry.sectionId,
      view: view ?? "events",
      range: link.range,
      bindingId,
      port: port ?? { direction: "out", color: link.color },
    };
  }

  const declaration = outputs
    .filter((row) => row.kind === "event" && row.name === entry.name)
    .sort((left, right) => left.range.start - right.range.start)[0];
  if (!declaration?.range) return null;
  return {
    sectionId: entry.sectionId,
    view: view ?? "events",
    range: declaration.range,
    bindingId: null,
    port: null,
  };
}

function resolveCodeOpenPlan(compiled, sourceIndex, { targetKey, port, view }) {
  const deviceId = deviceIdForTargetKey(sourceIndex, targetKey);
  if (!deviceId) return null;
  const indexRow = (compiled?.combinatorIndex?.entries ?? []).find((row) => row.deviceId === deviceId);
  if (!indexRow?.range) return null;

  const sectionId = indexRow.sectionId;
  const planView = view ?? "code";

  if (!port) {
    return {
      sectionId,
      view: planView,
      range: indexRow.range,
      bindingId: null,
      port: null,
    };
  }

  const match = portsForDevice(compiled, deviceId).find(
    (link) => link.color === port.color && link.direction === port.direction,
  );
  if (!match?.range) return null;
  return {
    sectionId,
    view: planView,
    range: match.range,
    bindingId: null,
    port: { direction: port.direction, color: port.color },
  };
}

function resolveOpenPlan(compiled, sourceIndex, intent) {
  const entry = indexEntry(sourceIndex, intent.targetKey);
  if (entry?.kind === "event") {
    return resolveEventOpenPlan(compiled, sourceIndex, intent);
  }
  return resolveCodeOpenPlan(compiled, sourceIndex, intent);
}

/**
 * @param {object} context сессия, compiled, sourceIndex, ревизии
 * @param {object} intent targetKey, sectionId, view, port, bindingId, acceptedIndexRevision, documentRevision
 * @param {{ openPort: (plan: object) => void, touchDocumentState?: () => void }} ports
 * @returns {{ ok: true, plan: object } | { ok: false, code: string }}
 */
export function runNavigationIntent(context, intent, ports) {
  if (
    intent?.sessionId
    && context?.sessionId
    && intent.sessionId !== context.sessionId
  ) {
    return { ok: false, code: "stale-session" };
  }

  const acceptedRevision = intent.acceptedIndexRevision ?? context.indexRevision ?? null;
  const documentRevision = intent.documentRevision ?? context.documentRevision ?? null;
  if (
    acceptedRevision !== null
    && documentRevision !== null
    && documentRevision !== acceptedRevision
  ) {
    return { ok: false, code: "pending-index" };
  }

  const sessionId = context?.sessionId ?? intent?.sessionId ?? null;
  const targetResolution = resolvePublicationTarget(
    { sessionId },
    intent?.targetKey,
  );
  if (!targetResolution?.available) {
    if (targetResolution?.reason === "ambiguous") {
      return { ok: false, code: "ambiguous-target" };
    }
    return { ok: false, code: "missing-target" };
  }

  const plan = resolveOpenPlan(context?.compiled, context?.sourceIndex, {
    targetKey: intent.targetKey,
    port: intent.port ?? null,
    bindingId: intent.bindingId ?? null,
    view: intent.view,
  });
  if (!plan?.range) {
    return { ok: false, code: "missing-target" };
  }

  ports?.openPort?.({
    sectionId: plan.sectionId,
    view: plan.view,
    range: plan.range,
    port: plan.port ?? null,
    bindingId: plan.bindingId ?? null,
  });

  return { ok: true, plan };
}

/**
 * Валидатор команды навигации без абсолютного диапазона (NAV-05, CT-02).
 * @param {object} command
 * @returns {{ ok: true, command: object } | { ok: false, code: string }}
 */
export function validateNavigationCommand(command) {
  if (!command || typeof command !== "object") {
    return { ok: false, code: "invalid" };
  }
  for (const key of ABSOLUTE_RANGE_KEYS) {
    if (Object.hasOwn(command, key)) {
      return { ok: false, code: "absolute-range" };
    }
  }
  if (command.port && typeof command.port === "object") {
    for (const key of ABSOLUTE_RANGE_KEYS) {
      if (Object.hasOwn(command.port, key)) {
        return { ok: false, code: "absolute-range" };
      }
    }
  }
  if (typeof command.targetKey !== "string" || command.targetKey === "") {
    return { ok: false, code: "incomplete" };
  }
  if (typeof command.sectionId !== "string" || command.sectionId === "") {
    return { ok: false, code: "incomplete" };
  }
  return { ok: true, command };
}