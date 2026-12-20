/** Подключения и подписи редактора до прогона: сети, адреса блоков и группы портов. */

import { indexCombinators } from "./combinator-index.js";
import { compareText } from "./compare.js";

function copyRange(range) {
  if (!range || !Number.isInteger(range.start)) return null;
  return { start: range.start, end: Number.isInteger(range.end) ? range.end : range.start };
}

function indexEntries(indexes) {
  const map = new Map();
  for (const entry of indexes?.entries ?? []) {
    if (entry?.deviceId) map.set(entry.deviceId, entry);
  }
  return map;
}

function resolvedWire(wires, sectionId, color, name) {
  return (wires ?? []).find((wire) => (
    wire.color === color
    && wire.name === name
    && (wire.scope === "global" || wire.sectionId === sectionId)
  )) ?? null;
}

function fieldRange(statement, field) {
  const found = statement?.object?.fields?.find((item) => item.name === field);
  if (found?.range) return copyRange(found.range);
  if (statement?.range) return copyRange(statement.range);
  return null;
}

function statementOf(checked, name) {
  return (checked?.statements ?? []).find((item) => item.type === "device" && item.name === name) ?? null;
}

function statementFor(checked, item, seen) {
  const statements = Array.isArray(checked?.statements) ? checked.statements : [];
  if (item.name) {
    return statements.find((statement) => statement.type === "device" && statement.name === item.name) ?? null;
  }
  const index = seen.get(item.kind) ?? 0;
  seen.set(item.kind, index + 1);
  const matches = statements.filter((statement) => (
    statement.type === "device" && statement.kind === item.kind && !statement.name
  ));
  return matches[index] ?? null;
}

const PORT_FACE = {
  red_input: { direction: "in", port: "Вход", color: "red" },
  green_input: { direction: "in", port: "Вход", color: "green" },
  red_output: { direction: "out", port: "Выход", color: "red" },
  green_output: { direction: "out", port: "Выход", color: "green" },
};

function topologyPortLinks(bundles, wires) {
  const links = [];
  for (const bundle of bundles ?? []) {
    if (!bundle.valid || !Array.isArray(bundle.assigned)) continue;
    const seen = new Map();
    (bundle.devices ?? []).forEach((item, position) => {
      const assigned = bundle.assigned[position];
      if (!assigned || item.kind === "event") return;
      const statement = statementFor(bundle.checked, item, seen);
      for (const [field, face] of Object.entries(PORT_FACE)) {
        const value = item.config?.[field];
        if (!value || value.__mark !== "network" || typeof value.name !== "string") continue;
        const wire = resolvedWire(wires, bundle.section.id, face.color, value.name);
        if (!wire) continue;
        links.push({
          deviceId: assigned.id,
          sectionId: bundle.section.id,
          path: bundle.path,
          name: item.name ?? null,
          kind: item.kind,
          direction: face.direction,
          port: face.port,
          networkId: wire.id,
          color: face.color,
          view: "code",
          range: fieldRange(statement, field),
          blockRange: statement?.range ? copyRange(statement.range) : null,
        });
      }
    });
    for (const script of bundle.scripts ?? []) {
      const assigned = bundle.assigned.find((record) => record.kind === "event" && record.name === script.name);
      if (!assigned) continue;
      const statement = statementOf(bundle.checked, script.name);
      for (const binding of script.bindings ?? []) {
        if (typeof binding.network !== "string" || binding.network === "") continue;
        const wire = resolvedWire(wires, bundle.section.id, binding.color, binding.network);
        if (!wire) continue;
        links.push({
          deviceId: assigned.id,
          sectionId: bundle.section.id,
          path: bundle.path,
          name: script.name ?? null,
          kind: "event",
          direction: binding.direction === "in" ? "in" : "out",
          port: binding.direction === "in" ? "Вход" : "Выход",
          networkId: wire.id,
          color: binding.color,
          view: "events",
          range: script.range ? copyRange(script.range) : null,
          blockRange: statement?.range ? copyRange(statement.range) : copyRange(script.range),
        });
      }
    }
  }
  return links;
}

function directionCaption(directions) {
  const parts = [];
  if (directions.includes("in")) parts.push("Вход");
  if (directions.includes("out")) parts.push("Выход");
  return parts.join(" · ");
}

function blockCaption(entry, sectionName, link) {
  if (entry?.label) return entry.label;
  if (typeof link.name === "string" && link.name !== "") return link.name;
  return link.kind ?? "";
}

function groupTopologyConnections(links, indexes, sectionNames) {
  const lookup = indexEntries(indexes);
  const groups = new Map();
  for (const link of links ?? []) {
    if (!link?.networkId || !link.deviceId) continue;
    const key = `${link.networkId}\u0000${link.deviceId}\u0000${link.view}`;
    let row = groups.get(key);
    if (!row) {
      const entry = lookup.get(link.deviceId);
      const sectionName = sectionNames.get(link.sectionId) ?? entry?.sectionName ?? "";
      const blockLabel = blockCaption(entry, sectionName, link);
      row = {
        networkId: link.networkId,
        deviceId: link.deviceId,
        sectionId: link.sectionId,
        sectionName,
        path: link.path ?? "",
        kind: entry?.kind ?? link.kind ?? "",
        view: link.view ?? "code",
        blockLabel,
        address: sectionName && blockLabel ? { sectionName, blockName: blockLabel } : null,
        directions: [],
        range: link.blockRange ?? link.range ?? null,
      };
      groups.set(key, row);
    }
    if (!row.directions.includes(link.direction)) row.directions.push(link.direction);
    if (!row.range && link.blockRange) row.range = copyRange(link.blockRange);
  }
  const rows = [...groups.values()];
  for (const row of rows) {
    row.directions.sort((left, right) => compareText(left === "in" ? "0" : "1", right === "in" ? "0" : "1"));
    row.directionLabel = directionCaption(row.directions);
  }
  rows.sort((left, right) => (
    compareText(left.networkId, right.networkId)
    || compareText(left.path, right.path)
    || compareText(left.blockLabel, right.blockLabel)
    || compareText(left.view, right.view)
  ));
  return rows;
}

function sectionNameMap(tree, listSections) {
  const names = new Map();
  for (const section of listSections(tree) ?? []) {
    if (typeof section.id === "string") names.set(section.id, section.name ?? section.id);
  }
  return names;
}

function publicNetworks(plan) {
  return (plan?.wires ?? []).map((wire) => ({
    id: wire.id,
    name: wire.name,
    color: wire.color,
    scope: wire.scope,
    sectionId: wire.sectionId,
    engineName: wire.engineName,
    ownerSectionId: wire.ownerSectionId ?? null,
    declared: wire.declared !== false,
    sections: Array.isArray(wire.sections) ? wire.sections.slice() : [],
  }));
}

function indexSections(bundles) {
  const sections = [];
  for (const bundle of bundles ?? []) {
    if (!bundle?.valid || !bundle.section) continue;
    const assigned = bundle.assigned ?? [];
    sections.push({
      id: bundle.section.id,
      name: typeof bundle.section.name === "string" ? bundle.section.name : "",
      text: typeof bundle.section.scheme === "string" ? bundle.section.scheme : "",
      statements: bundle.checked?.statements ?? [],
      devices: (bundle.devices ?? []).map((item, index) => ({
        id: assigned[index]?.id ?? "",
        kind: item.kind,
        name: item.name ?? null,
      })),
    });
  }
  return sections;
}

/**
 * Проекция валидного снимка: сети, владение, подписи и сгруппированные подключения.
 * Не использует Worker, DOM и состояние тика.
 */
export function buildEditorTopology(inspected, helpers) {
  const listSections = helpers?.listSections ?? (() => []);
  const sectionPath = helpers?.sectionPath ?? (() => "");
  const tree = inspected.tree ?? [];
  const combinatorIndex = indexCombinators(indexSections(inspected.bundles), inspected.revision);
  const names = sectionNameMap(tree, listSections);
  const links = topologyPortLinks(inspected.bundles, inspected.plan?.wires ?? []);
  return {
    revision: inspected.revision ?? null,
    diagnostics: (inspected.diagnostics ?? []).map((item) => ({ ...item })),
    sections: listSections(tree).map((section) => ({
      id: section.id,
      name: section.name ?? "",
      type: section.type ?? "section",
      path: sectionPath(tree, section.id),
    })),
    networks: publicNetworks(inspected.plan),
    combinatorIndex,
    connections: groupTopologyConnections(links, combinatorIndex, names),
    ports: links.map((link) => ({ ...link, range: copyRange(link.range) })),
  };
}

/** Снимок топологии действителен только для своей ревизии исходника. */
export function editorTopologyForRevision(topology, revision) {
  if (!topology || topology.revision !== revision) return null;
  return topology;
}

function assignedFromIndex(bundle, combinatorIndex) {
  const entries = (combinatorIndex?.entries ?? []).filter((entry) => entry.sectionId === bundle.section.id);
  return (bundle.devices ?? []).map((item, position) => {
    const entry = entries[position];
    return {
      id: entry?.deviceId ?? "",
      sectionId: bundle.section.id,
      name: item.name ?? null,
      kind: item.kind,
    };
  });
}

/** Обновляет подписи и диапазоны переходов без пересборки плана проводов. */
export function refreshEditorTopologyPresentation(topology, probed, helpers = {}) {
  if (!topology) return null;
  const listSections = helpers.listSections ?? (() => []);
  const revision = helpers.revision ?? topology.revision ?? null;
  const invalidSectionIds = new Set(
    (probed.bundles ?? []).filter((bundle) => !bundle?.valid).map((bundle) => bundle.section.id),
  );
  const bundles = (probed.bundles ?? []).map((bundle) => ({ ...bundle }));
  const validBundles = bundles.filter((bundle) => bundle.valid);
  for (const bundle of validBundles) {
    bundle.assigned = assignedFromIndex(bundle, topology.combinatorIndex);
  }
  const tree = probed.tree ?? [];
  const names = sectionNameMap(tree, listSections);
  const wires = topology.networks ?? [];
  const freshLinks = topologyPortLinks(validBundles, wires);
  const stalePorts = (topology.ports ?? []).filter((port) => invalidSectionIds.has(port.sectionId));
  const links = [...freshLinks, ...stalePorts];
  const freshIndex = indexCombinators(indexSections(validBundles), revision);
  const staleEntries = (topology.combinatorIndex?.entries ?? []).filter((entry) => invalidSectionIds.has(entry.sectionId));
  const combinatorIndex = {
    revision,
    entries: [...staleEntries, ...freshIndex.entries],
  };
  const freshConnections = groupTopologyConnections(freshLinks, combinatorIndex, names);
  const staleConnections = (topology.connections ?? []).filter((row) => invalidSectionIds.has(row.sectionId));
  const connectionKey = (row) => `${row.networkId}\u0000${row.deviceId}\u0000${row.view}`;
  const connectionsByKey = new Map(staleConnections.map((row) => [connectionKey(row), row]));
  for (const row of freshConnections) connectionsByKey.set(connectionKey(row), row);
  const connections = [...connectionsByKey.values()].sort((left, right) => (
    compareText(left.networkId, right.networkId)
    || compareText(left.path, right.path)
    || compareText(left.blockLabel, right.blockLabel)
    || compareText(left.view, right.view)
  ));
  return {
    ...topology,
    revision,
    combinatorIndex,
    connections,
    ports: links.map((link) => ({ ...link, range: copyRange(link.range) })),
  };
}