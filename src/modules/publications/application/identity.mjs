/**
 * Канонические ключи сетей (A1) и стабильные цели источников (A2) для публикаций.
 */

/** @type {Map<string, SessionState>} */
const sessions = new Map();

/**
 * @typedef SessionState
 * @property {number} nextKey
 * @property {Map<string, string>} deviceIdToTargetKey
 * @property {Map<string, { deviceId: string, sectionId: string, name: string, kind: string }>} bindingMeta
 * @property {Set<string>} retiredKeys
 * @property {Map<string, string>} renameToFrom
 * @property {Map<string, string>} nameToTargetKey
 * @property {boolean} navigationAmbiguous
 */

function sessionState(sessionId) {
  const id = typeof sessionId === "string" && sessionId !== "" ? sessionId : "default";
  let state = sessions.get(id);
  if (!state) {
    state = {
      nextKey: 1,
      deviceIdToTargetKey: new Map(),
      bindingMeta: new Map(),
      retiredKeys: new Set(),
      renameToFrom: new Map(),
      nameToTargetKey: new Map(),
      navigationAmbiguous: false,
    };
    sessions.set(id, state);
  }
  return state;
}

function allocateTargetKey(state) {
  const key = `tk:${state.nextKey}`;
  state.nextKey += 1;
  return key;
}

function canonicalNetworkKeyA1(wire) {
  const scope = wire.scope;
  return {
    scope,
    sectionId: scope === "global" ? null : (wire.sectionId ?? null),
    color: wire.color,
    name: wire.name,
  };
}

export function networkKeyId(key) {
  return `${key.scope}\0${key.sectionId ?? ""}\0${key.color}\0${key.name}`;
}

function wireNetworkKey(wire) {
  return networkKeyId(canonicalNetworkKeyA1(wire));
}

function parseRevisionSections(revision) {
  if (typeof revision !== "string" || revision === "") return [];
  try {
    const parsed = JSON.parse(revision);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function deviceSourceFingerprint(compiled, device, combinatorIndex) {
  const row = combinatorIndex?.entries?.find((entry) => entry.deviceId === device.id);
  if (!row?.range) return null;
  const section = parseRevisionSections(compiled?.revision).find((item) => item.id === device.sectionId);
  const text = section?.scheme ?? "";
  const { start, end } = row.range;
  if (!Number.isInteger(start) || !Number.isInteger(end) || end > text.length) return null;
  return text.slice(start, end);
}

function bindingMatchesDevice(meta, device) {
  return meta.sectionId === (device.sectionId ?? "")
    && meta.name === (device.name ?? "")
    && meta.kind === (device.kind ?? "constant");
}

function clearNameMappings(state, targetKey, keys) {
  for (const key of keys) {
    if (state.nameToTargetKey.get(key) === targetKey) state.nameToTargetKey.delete(key);
  }
}

function retireTargetKey(state, targetKey, nameKeys = []) {
  if (!targetKey) return;
  state.retiredKeys.add(targetKey);
  clearNameMappings(state, targetKey, nameKeys);
  state.bindingMeta.delete(targetKey);
  for (const [deviceId, bound] of [...state.deviceIdToTargetKey.entries()]) {
    if (bound === targetKey) state.deviceIdToTargetKey.delete(deviceId);
  }
}

function resolveRenamedFrom(state, name) {
  const visited = new Set();
  let current = name;
  while (state.renameToFrom.has(current) && !visited.has(current)) {
    visited.add(current);
    current = state.renameToFrom.get(current);
  }
  return current;
}

/**
 * @param {{ publicPlan: object, publicNetworks: object[], outputLinks: object[], launchPath?: string }} bundle
 */
export function normalizePublicationIdentity(bundle) {
  const plan = bundle.publicPlan ?? { wires: [] };
  const wires = plan.wires ?? [];
  const wireById = new Map(wires.map((wire) => [wire.id, wire]));

  const planWires = wires.map((wire) => ({
    ...wire,
    networkKey: wireNetworkKey(wire),
    ownerSectionId: wire.ownerSectionId ?? null,
  }));

  const topologyNetworks = (bundle.publicNetworks ?? []).map((wire) => ({
    internalId: wire.id,
    networkKey: wireNetworkKey(wire),
    ownerSectionId: wire.ownerSectionId ?? null,
  }));

  const outputLinks = (bundle.outputLinks ?? []).map((link) => {
    const wire = wireById.get(link.networkId);
    return {
      ...link,
      networkKey: wire ? wireNetworkKey(wire) : null,
    };
  });

  return { planWires, topologyNetworks, outputLinks };
}

/**
 * @param {object} compiled
 * @param {{ sessionId?: string }} [options]
 */
export function buildSourceTargetIndex(compiled, options = {}) {
  const state = sessionState(options.sessionId);
  const plan = compiled?.plan ?? {};
  const devices = plan.devices ?? [];
  const events = plan.events ?? [];
  const combinatorIndex = compiled?.combinatorIndex ?? compiled?.indexes ?? null;
  const currentDeviceIds = new Set(devices.map((device) => device.id));

  for (const [deviceId, targetKey] of [...state.deviceIdToTargetKey.entries()]) {
    if (currentDeviceIds.has(deviceId)) continue;
    const meta = state.bindingMeta.get(targetKey);
    state.deviceIdToTargetKey.delete(deviceId);
    if (!meta) continue;
    const canonicalName = resolveRenamedFrom(state, meta.name);
    const nameKey = `${meta.sectionId}\0${canonicalName}`;
    const renamedTo = [...state.renameToFrom.entries()].find(([, from]) => from === canonicalName);
    if (renamedTo) continue;
    state.retiredKeys.add(targetKey);
    const mapped = state.nameToTargetKey.get(nameKey);
    if (mapped === targetKey) state.nameToTargetKey.delete(nameKey);
    state.bindingMeta.delete(targetKey);
  }

  const entries = [];

  for (const device of devices) {
    let targetKey = state.deviceIdToTargetKey.get(device.id);
    const metaForDevice = targetKey ? state.bindingMeta.get(targetKey) : null;
    if (targetKey && (!metaForDevice || !bindingMatchesDevice(metaForDevice, device))) {
      state.deviceIdToTargetKey.delete(device.id);
      targetKey = undefined;
    }

    const fingerprint = deviceSourceFingerprint(compiled, device, combinatorIndex);
    if (
      targetKey
      && metaForDevice
      && fingerprint
      && metaForDevice.sourceFingerprint
      && metaForDevice.sourceFingerprint !== fingerprint
      && !state.renameToFrom.get(device.name ?? "")
    ) {
      const canonicalName = resolveRenamedFrom(state, metaForDevice.name);
      retireTargetKey(state, targetKey, [
        `${metaForDevice.sectionId}\0${canonicalName}`,
        `${metaForDevice.sectionId}\0${metaForDevice.name}`,
      ]);
      state.deviceIdToTargetKey.delete(device.id);
      targetKey = undefined;
    }

    if (!targetKey) {
      const canonicalName = resolveRenamedFrom(state, device.name ?? "");
      const renameFrom = state.renameToFrom.get(device.name ?? "");
      if (renameFrom) {
        const fromKey = state.nameToTargetKey.get(`${device.sectionId ?? ""}\0${renameFrom}`);
        if (fromKey && !state.retiredKeys.has(fromKey)) {
          targetKey = fromKey;
          state.retiredKeys.delete(fromKey);
        }
      }
      if (!targetKey) {
        const nameKey = `${device.sectionId ?? ""}\0${canonicalName}`;
        let reused = state.nameToTargetKey.get(nameKey);
        if (reused && !state.retiredKeys.has(reused)) {
          const oldMeta = state.bindingMeta.get(reused);
          if (
            fingerprint
            && oldMeta?.sourceFingerprint
            && oldMeta.sourceFingerprint !== fingerprint
            && !renameFrom
          ) {
            retireTargetKey(state, reused, [
              nameKey,
              `${device.sectionId ?? ""}\0${device.name ?? ""}`,
            ]);
            reused = undefined;
          }
        }
        if (reused && !state.retiredKeys.has(reused)) {
          targetKey = reused;
        } else {
          targetKey = allocateTargetKey(state);
        }
      }
      state.deviceIdToTargetKey.set(device.id, targetKey);
      const nameKey = `${device.sectionId ?? ""}\0${device.name ?? ""}`;
      state.nameToTargetKey.set(nameKey, targetKey);
    }

    if (targetKey) {
      state.bindingMeta.set(targetKey, {
        deviceId: device.id,
        sectionId: device.sectionId ?? "",
        name: device.name ?? "",
        kind: device.kind ?? "constant",
        sourceFingerprint: fingerprint ?? state.bindingMeta.get(targetKey)?.sourceFingerprint ?? null,
      });
    }

    const indexEntry = combinatorIndex?.entries?.find((row) => row.deviceId === device.id);
    entries.push({
      kind: "device",
      targetKey,
      deviceId: device.id,
      sectionId: device.sectionId ?? "",
      name: device.name ?? null,
      label: indexEntry?.label ?? device.name ?? null,
      indexLabel: indexEntry?.indexLabel ?? null,
    });
  }

  for (const event of events) {
    const identity = `event\0${event.sectionId ?? ""}\0${event.name ?? ""}`;
    let targetKey = state.nameToTargetKey.get(identity);
    if (!targetKey || state.retiredKeys.has(targetKey)) {
      targetKey = allocateTargetKey(state);
      state.nameToTargetKey.set(identity, targetKey);
      state.bindingMeta.set(targetKey, {
        deviceId: event.id,
        sectionId: event.sectionId ?? "",
        name: event.name ?? "",
        kind: "event",
      });
    }
    entries.push({
      kind: "event",
      targetKey,
      deviceId: event.id,
      sectionId: event.sectionId ?? "",
      name: event.name ?? null,
      label: event.name ?? null,
    });
  }

  return {
    entries,
    revision: compiled?.revision ?? combinatorIndex?.revision ?? null,
  };
}

/**
 * @param {object|null} publication
 * @param {{ entries: object[] }} sourceIndex
 */
export function publicationStableTargets(publication, sourceIndex) {
  void publication;
  const devices = [];
  const events = [];
  for (const entry of sourceIndex?.entries ?? []) {
    if (entry.kind === "event") {
      events.push({
        targetKey: entry.targetKey,
        deviceId: entry.deviceId,
        sectionId: entry.sectionId,
        name: entry.name,
        label: entry.label,
      });
    } else {
      devices.push({
        targetKey: entry.targetKey,
        deviceId: entry.deviceId,
        sectionId: entry.sectionId,
        name: entry.name,
        label: entry.label,
      });
    }
  }
  return { devices, events };
}

/**
 * @param {{ sessionId?: string }} session
 * @param {object} mapping
 */
export function applyTargetCorrespondence(session, mapping) {
  const state = sessionState(session?.sessionId);

  if (mapping?.kind === "rename" && typeof mapping.fromName === "string" && typeof mapping.toName === "string") {
    state.renameToFrom.set(mapping.toName, mapping.fromName);
    return { ok: true };
  }

  if (mapping?.kind === "device-rebind" && Array.isArray(mapping.candidates) && mapping.candidates.length > 1) {
    state.navigationAmbiguous = true;
    return { ok: false, reason: "ambiguous" };
  }

  return { ok: false, reason: "unsupported" };
}

/**
 * @param {{ sessionId?: string }} session
 * @param {string} targetKey
 */
export function resolvePublicationTarget(session, targetKey) {
  const state = sessionState(session?.sessionId);
  if (!targetKey) {
    return { available: false, targetKey: null, reason: "missing" };
  }
  if (state.retiredKeys.has(targetKey)) {
    if (state.navigationAmbiguous) {
      return { available: false, targetKey: null, reason: "ambiguous" };
    }
    return { available: false, targetKey: null, reason: "retired" };
  }
  const active = [...state.deviceIdToTargetKey.values()].includes(targetKey)
    || [...state.nameToTargetKey.values()].includes(targetKey);
  if (!active) {
    return { available: false, targetKey: null, reason: "missing" };
  }
  return { available: true, targetKey };
}