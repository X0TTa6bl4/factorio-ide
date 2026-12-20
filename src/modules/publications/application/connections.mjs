/**
 * Публичные подключения сетей, привязка портов и цели навигации (шаг 0004/0200).
 */

import { parseNetworkName } from "../../../network-document.js";
import { networkKeyId } from "./identity.mjs";

const PORT_DIRECTION = {
  red_input: "in",
  green_input: "in",
  red_output: "out",
  green_output: "out",
};

function canonicalNetworkKeyA1(wire) {
  const scope = wire.scope;
  return {
    scope,
    sectionId: scope === "global" ? null : (wire.sectionId ?? null),
    color: wire.color,
    name: wire.name,
  };
}

function wireKey(wire) {
  return networkKeyId(canonicalNetworkKeyA1(wire));
}

function wiresInScope(plan, sectionId) {
  return (plan?.wires ?? []).filter((wire) => (
    wire.scope === "global" || wire.sectionId === sectionId
  ));
}

function compareDirection(left, right) {
  if (left === right) return 0;
  if (left === "in") return -1;
  if (right === "in") return 1;
  return String(left).localeCompare(String(right));
}

function compareText(left, right) {
  return String(left).localeCompare(String(right));
}

function groupKey(link) {
  return `${link.deviceId ?? ""}\0${link.sectionId ?? ""}\0${link.view ?? "code"}`;
}

function publicationNetworks(publicPlan) {
  return (publicPlan?.wires ?? []).map((wire) => ({
    networkKey: wireKey(wire),
    scope: wire.scope,
    sectionId: wire.scope === "global" ? null : (wire.sectionId ?? null),
    color: wire.color,
    name: wire.name,
    ownerSectionId: wire.ownerSectionId ?? null,
  }));
}

function publicationConnections(publicPlan, portLinks = []) {
  const wireById = new Map((publicPlan?.wires ?? []).map((wire) => [wire.id, wire]));
  const groups = new Map();
  for (const link of portLinks ?? []) {
    const wire = wireById.get(link.networkId);
    if (!wire) continue;
    const networkKey = wireKey(wire);
    const key = groupKey(link);
    let row = groups.get(key);
    if (!row) {
      row = {
        networkKey,
        deviceId: link.deviceId,
        sectionId: link.sectionId ?? "",
        name: link.name ?? null,
        kind: link.kind ?? null,
        view: link.view ?? "code",
        directions: [],
        portTargets: [],
      };
      groups.set(key, row);
    } else if (compareText(networkKey, row.networkKey) < 0) {
      row.networkKey = networkKey;
    }
    const direction = link.direction ?? PORT_DIRECTION[link.port] ?? null;
    if (direction && !row.directions.includes(direction)) row.directions.push(direction);
    row.portTargets.push({
      direction,
      color: link.color,
      port: link.port ?? null,
      bindingId: link.bindingId ?? null,
      field: typeof link.port === "string" && link.port.includes("_") ? link.port : null,
    });
  }
  for (const row of groups.values()) {
    row.directions.sort((left, right) => compareDirection(left, right));
  }
  return [...groups.values()].sort((left, right) => (
    compareText(left.networkKey, right.networkKey)
    || compareText(left.sectionId, right.sectionId)
    || compareText(left.name ?? "", right.name ?? "")
  ));
}

/**
 * @param {{ launchPath?: string, publicPlan: object, publicNetworks?: object[], outputLinks?: object[], portLinks?: object[], combinatorIndex?: object, editorTopology?: object }} bundle
 */
export function buildPublicationConnections(bundle) {
  const publicPlan = bundle?.publicPlan ?? { wires: [] };
  return {
    networks: publicationNetworks(publicPlan),
    connections: publicationConnections(publicPlan, bundle?.portLinks ?? []),
  };
}

/**
 * @param {{ publicPlan: object, sectionId?: string|null, portColor: string }} context
 * @param {{ networkName: string }} candidate
 */
export function resolvePublicationPortBinding(context, candidate) {
  const name = typeof candidate?.networkName === "string" ? candidate.networkName.trim() : "";
  if (name === "" || name.endsWith("_") || !/^[a-z]+_\d+$/i.test(name)) {
    return { ok: false, code: "incomplete", resolvedNetworkKey: null };
  }
  const parsed = parseNetworkName(name);
  if (!parsed) {
    return { ok: false, code: "incomplete", resolvedNetworkKey: null };
  }
  if (parsed.color !== context.portColor) {
    return { ok: false, code: "wrong-color", resolvedNetworkKey: null };
  }
  const sectionId = context.sectionId ?? null;
  if (sectionId === null || sectionId === "") {
    const matches = (context.publicPlan?.wires ?? []).filter((wire) => (
      wire.color === parsed.color && wire.name === name && wire.scope === "local"
    ));
    if (matches.length > 1) {
      return { ok: false, code: "ambiguous", resolvedNetworkKey: null };
    }
  }
  const scope = wiresInScope(context.publicPlan, sectionId ?? "");
  const wire = scope.find((item) => item.color === parsed.color && item.name === name) ?? null;
  if (!wire) {
    return { ok: false, code: "unknown", resolvedNetworkKey: null };
  }
  return { ok: true, code: "ok", resolvedNetworkKey: wireKey(wire), wireId: wire.id };
}

/**
 * @param {{ launchPath?: string, publicPlan: object, outputLinks?: object[] }} bundle
 * @param {{ entries: object[] }} sourceIndex
 */
export function publicationNavigationTargets(bundle, sourceIndex) {
  const publicPlan = bundle?.publicPlan ?? { wires: [] };
  const outputLinks = bundle?.outputLinks ?? [];
  const wireById = new Map((publicPlan.wires ?? []).map((wire) => [wire.id, wire]));
  const indexByDevice = new Map(
    (sourceIndex?.entries ?? []).map((entry) => [entry.deviceId, entry]),
  );
  const targets = [];
  for (const link of outputLinks) {
    const wire = wireById.get(link.networkId);
    const indexRow = indexByDevice.get(link.deviceId);
    let bindingId = link.bindingId ?? null;
    if (link.kind === "event" && link.view === "events" && bindingId === link.networkId) {
      bindingId = null;
    }
    targets.push({
      targetKey: indexRow?.targetKey ?? null,
      sectionId: link.sectionId ?? "",
      name: link.name ?? null,
      kind: link.kind ?? null,
      color: link.color ?? null,
      networkKey: wire ? wireKey(wire) : null,
      view: link.view ?? null,
      bindingId,
    });
  }
  return targets;
}