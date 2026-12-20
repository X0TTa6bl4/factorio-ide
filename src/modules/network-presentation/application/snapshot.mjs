/**
 * Сборка снимка панели «Сети» из топологии и публикации прогона.
 */

import { annotateChannels } from "../../../channel-view.js";
import { networkKeyId } from "../../publications/application/identity.mjs";

function canonicalNetworkKeyA1(wire) {
  const scope = wire.scope;
  return {
    scope,
    sectionId: scope === "global" ? null : (wire.sectionId ?? null),
    color: wire.color,
    name: wire.name,
  };
}

function contributionSigned(value) {
  if (!Number.isInteger(value)) return String(value);
  if (value > 0) return `+${value}`;
  if (value < 0) return `\u2212${Math.abs(value)}`;
  return "0";
}

function partitionNetworks(topologyNetworks, activeSectionId) {
  const globalList = [];
  const localList = [];
  for (const network of topologyNetworks ?? []) {
    if (network.scope === "global") {
      globalList.push(network);
      continue;
    }
    if (network.scope !== "local" || network.sectionId === activeSectionId) {
      localList.push(network);
    }
  }
  return { globalList, localList };
}

function bundleNetwork(bundle, network) {
  const list = bundle?.networks ?? [];
  const sameWire = (item) => item.name === network.name && (item.color || "") === (network.color || "");
  if (network.id) {
    const byId = list.find((item) => item.id === network.id);
    if (byId && sameWire(byId)) return byId;
  }
  const matches = list.filter(sameWire);
  if (matches.length === 1) return matches[0];
  if (network.sectionId) {
    const scoped = matches.find((item) => item.sectionId === network.sectionId);
    if (scoped) return scoped;
  }
  if (network.id) return list.find((item) => item.id === network.id);
  return matches[0];
}

function signalKeyForRow(network, signal) {
  const id = typeof network?.id === "string" ? network.id : "";
  if (id) {
    return JSON.stringify([
      id,
      signal.type || "",
      signal.name || "",
      signal.quality || "normal",
    ]);
  }
  return JSON.stringify([
    network.name || "",
    network.color || "",
    network.scope || "",
    network.sectionId || "",
    signal.type || "",
    signal.name || "",
    signal.quality || "normal",
  ]);
}

function prepareSignals(network, bundle, runState) {
  if (!bundle || runState !== "current") return [];
  const live = bundleNetwork(bundle, network);
  const raw = live?.signals ?? [];
  const flat = raw.map((signal) => ({
    ...signal,
    sources: Array.isArray(signal.sources) ? signal.sources : [],
  }));
  const annotated = annotateChannels(flat.map((signal) => ({
    type: signal.type,
    name: signal.name,
    quality: signal.quality,
    constant: signal.constant,
  })));
  return flat.map((signal, index) => {
    const view = annotated[index];
    return {
      ...signal,
      label: view.label,
      sources: signal.sources,
    };
  });
}

function networkKeyForTopology(network) {
  return networkKeyId(canonicalNetworkKeyA1({
    scope: network.scope,
    sectionId: network.sectionId,
    color: network.color,
    name: network.name,
  }));
}

function connectionDirections(connection) {
  const label = connection.directionLabel || "";
  return {
    in: label.includes("Вход") || (connection.directions ?? []).includes("in"),
    out: label.includes("Выход") || (connection.directions ?? []).includes("out"),
  };
}

function filterTermsForSignal(signal) {
  const quality = signal.quality ?? "normal";
  return {
    name: String(signal.name ?? "").toLowerCase(),
    type: String(signal.type ?? "").toLowerCase(),
    quality: String(quality).toLowerCase(),
    label: String(signal.label ?? "").toLowerCase(),
  };
}

function signalsForNetwork(network, bundle, runState) {
  const prepared = prepareSignals(network, bundle, runState);
  return prepared.map((signal) => {
    const value = runState === "current"
      ? (Number.isInteger(signal.constant) ? signal.constant : null)
      : null;
    const contributions = runState === "current" && signal.sources?.length
      ? signal.sources.map((source) => ({
        label: source.label ?? "",
        signed: contributionSigned(source.value),
        value: source.value,
      }))
      : [];
    return {
      signalKey: signalKeyForRow(network, signal),
      type: signal.type,
      name: signal.name,
      quality: signal.quality ?? "normal",
      label: signal.label,
      value,
      filterTerms: filterTermsForSignal(signal),
      contributions,
    };
  });
}

function connectionsForNetwork(network, connections) {
  const rows = (connections ?? []).filter((row) => row.networkId === network.id);
  return rows.map((row) => {
    const dirs = connectionDirections(row);
    const directions = [];
    if (dirs.in) directions.push("in");
    if (dirs.out) directions.push("out");
    return {
      blockLabel: row.blockLabel ?? "",
      directionLabel: row.directionLabel ?? "",
      directions: directions.sort(),
    };
  });
}

function buildNetworkRow(network, connections, bundle, runState) {
  return {
    networkKey: networkKeyForTopology(network),
    wireId: network.id ?? "",
    label: network.name,
    color: network.color ?? "green",
    sectionId: network.sectionId ?? null,
    connections: connectionsForNetwork(network, connections),
    signals: signalsForNetwork(network, bundle, runState),
  };
}

function buildGroup(scope, networks, connections, bundle, runState) {
  return {
    key: scope,
    networks: networks.map((network) => buildNetworkRow(network, connections, bundle, runState)),
  };
}

/**
 * Одна строка сети панели по canonical networkKey (инкрементальная проекция).
 * @param {object} input тот же вход, что у projectNetworkPanelSnapshot
 * @param {string} networkKey
 */
export function projectNetworkRowFromInput(input, networkKey) {
  const {
    activeSectionId,
    runState,
    topology,
    publication,
  } = input;
  const networks = topology?.networks ?? [];
  const network = networks.find((row) => networkKeyForTopology(row) === networkKey);
  if (!network) return null;
  const bundle = runState === "current" ? publication : null;
  const connections = topology?.connections ?? [];
  const { globalList, localList } = partitionNetworks(networks, activeSectionId);
  const inLocal = localList.some((row) => networkKeyForTopology(row) === networkKey);
  const inGlobal = globalList.some((row) => networkKeyForTopology(row) === networkKey);
  if (!inLocal && !inGlobal) return null;
  return buildNetworkRow(network, connections, bundle, runState);
}

/**
 * @param {{
 *   sessionId: string,
 *   version?: number,
 *   activeSectionId: string,
 *   runState: "none"|"current"|"stale",
 *   tick?: number|null,
 *   topology: { networks?: object[], connections?: object[] }|null,
 *   publication?: object|null,
 * }} input
 */
export function projectNetworkPanelSnapshot(input) {
  const {
    sessionId,
    version = 1,
    activeSectionId,
    runState,
    tick = null,
    topology,
    publication,
  } = input;
  const bundle = runState === "current" ? publication : null;
  const effectiveTick = runState === "current" ? (tick ?? publication?.tick ?? null) : null;
  const networks = topology?.networks ?? [];
  const { globalList, localList } = partitionNetworks(networks, activeSectionId);
  const connections = topology?.connections ?? [];
  const groups = [];
  if (localList.length > 0 || runState !== "current" || networks.some((n) => n.scope === "local")) {
    groups.push(buildGroup("local", localList, connections, bundle, runState));
  }
  if (globalList.length > 0 || networks.some((n) => n.scope === "global")) {
    groups.push(buildGroup("global", globalList, connections, bundle, runState));
  }
  return {
    sessionId,
    version,
    runState,
    tick: effectiveTick,
    groups,
  };
}