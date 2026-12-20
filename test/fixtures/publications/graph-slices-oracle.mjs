/** Независимый эталон срезов графа — не вызывать алгоритм публикации graph-slices. */

import { indexCombinators } from "../../../src/combinator-index.js";
import { sectionWireGraphSlice, wireGraphKey } from "../../../src/incremental-topology.js";
import {
  inspectSections,
  previewSectionWires,
  probeSectionBundles,
  sectionPath,
} from "../../../src/section-compile.js";

function listSections(tree) {
  const rows = [];
  const walk = (nodes) => {
    for (const node of nodes ?? []) {
      if (node.type === "section" || node.type === "global-section") rows.push(node);
      if (Array.isArray(node.children)) walk(node.children);
    }
  };
  walk(tree);
  return rows.sort((left, right) => String(left.id).localeCompare(String(right.id)));
}

function sectionsForIndex(bundles, revision) {
  return (bundles ?? []).filter((b) => b?.valid && b.section).map((bundle) => ({
    id: bundle.section.id,
    name: bundle.section.name ?? "",
    text: bundle.section.scheme ?? "",
    statements: bundle.checked?.statements ?? [],
    devices: (bundle.devices ?? []).map((item, index) => ({
      id: bundle.assigned?.[index]?.id ?? "",
      kind: item.kind,
      name: item.name ?? null,
    })),
  }));
}

export function fullWireGraphKey(snapshot) {
  const probed = probeSectionBundles(snapshot, {});
  return wireGraphKey(snapshot, probed.bundles, probed.tree, probed.sections);
}

export function fullWireGraphSlices(snapshot) {
  const probed = probeSectionBundles(snapshot, {});
  const byId = new Map((probed.sections ?? []).map((section) => [section.id, section]));
  const rows = [];
  for (const bundle of probed.bundles ?? []) {
    const section = byId.get(bundle.section.id) ?? bundle.section;
    rows.push(sectionWireGraphSlice(bundle, section));
  }
  return rows.sort((left, right) => String(left.id).localeCompare(String(right.id)));
}

export function fullWirePlan(snapshot) {
  const preview = previewSectionWires(snapshot);
  return preview.plan;
}

export function globalOwnerOracle(snapshot, networkName = "green_1", color = "green") {
  const plan = fullWirePlan(snapshot);
  const wire = (plan?.wires ?? []).find((item) => (
    item.scope === "global" && item.name === networkName && item.color === color
  ));
  return wire?.ownerSectionId ?? null;
}

export function portAttachmentSignature(snapshot) {
  const plan = fullWirePlan(snapshot);
  const signatures = [];
  for (const device of plan?.devices ?? []) {
    for (const output of plan?.outputs ?? []) {
      if (output.deviceId !== device.id) continue;
      const wire = (plan.wires ?? []).find((w) => w.id === output.networkId);
      if (!wire) continue;
      signatures.push(`${device.sectionId}\0${device.name ?? ""}\0${wire.color}:${wire.name}\0${output.port}`);
    }
  }
  return signatures.sort();
}

export function eventBindingSignature(snapshot) {
  const slices = fullWireGraphSlices(snapshot);
  return slices
    .flatMap((row) => (row.bindings ?? []).map((binding) => `${row.id}:${binding}`))
    .sort();
}

export function combinatorIndexOracle(snapshot) {
  const probed = probeSectionBundles(snapshot, {});
  const revision = inspectSections(snapshot, {}).revision ?? "";
  return indexCombinators(sectionsForIndex(probed.bundles, revision), revision);
}

export function normalizeSliceRows(rows) {
  return (rows ?? []).map((row) => ({
    id: row.id,
    uses: [...(row.uses ?? [])].sort(),
    bindings: [...(row.bindings ?? [])].sort(),
    networks: (row.networks ?? []).map((item) => ({
      name: item.name,
      color: item.color,
      ...(Object.hasOwn(item, "ownerSectionId") ? { ownerSectionId: item.ownerSectionId } : {}),
    })).sort((a, b) => `${a.color}:${a.name}`.localeCompare(`${b.color}:${b.name}`)),
  }));
}

export function sliceEqualsFull(publishedSlices, snapshot) {
  const oracle = normalizeSliceRows(fullWireGraphSlices(snapshot));
  const published = normalizeSliceRows(publishedSlices);
  return JSON.stringify(published) === JSON.stringify(oracle);
}

export function sectionPaths(snapshot) {
  const tree = snapshot.tree ?? [];
  return listSections(tree).map((section) => ({
    id: section.id,
    path: sectionPath(tree, section.id),
    name: section.name ?? "",
  }));
}