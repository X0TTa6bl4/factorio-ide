/**
 * Подтверждённые срезы графа публикации (шаг 0004/0300).
 */

import { indexCombinators } from "../../../combinator-index.js";
import { sectionWireGraphSlice, wireGraphKey } from "../../../incremental-topology.js";
import {
  compileProjectSections,
  inspectSections,
  previewSectionWires,
  probeSectionBundles,
} from "../../../section-compile.js";
import { applyTargetCorrespondence, buildSourceTargetIndex } from "./identity.mjs";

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

function probedSnapshot(snapshot) {
  return probeSectionBundles(snapshot, {});
}

function fullGraphKey(snapshot) {
  const probed = probedSnapshot(snapshot);
  return wireGraphKey(snapshot, probed.bundles, probed.tree, probed.sections);
}

function fullGraphSlices(snapshot) {
  const probed = probedSnapshot(snapshot);
  const byId = new Map((probed.sections ?? []).map((section) => [section.id, section]));
  const rows = [];
  for (const bundle of probed.bundles ?? []) {
    const section = byId.get(bundle.section.id) ?? bundle.section;
    rows.push(sectionWireGraphSlice(bundle, section));
  }
  return rows.sort((left, right) => String(left.id).localeCompare(String(right.id)));
}

function normalizeSliceRows(rows) {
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

function slicesMatch(left, right) {
  return JSON.stringify(normalizeSliceRows(left)) === JSON.stringify(normalizeSliceRows(right));
}

function globalOwnerFromPreview(snapshot, networkName = "green_1", color = "green") {
  const preview = previewSectionWires(snapshot);
  const wire = (preview.plan?.wires ?? []).find((item) => (
    item.scope === "global" && item.name === networkName && item.color === color
  ));
  return wire?.ownerSectionId ?? null;
}

function combinatorIndexFor(snapshot) {
  const probed = probedSnapshot(snapshot);
  const revision = inspectSections(snapshot, {}).revision ?? "";
  return indexCombinators(sectionsForIndex(probed.bundles, revision), revision);
}

function structuralResolveDelta(snapshot, planner) {
  const probed = probedSnapshot(snapshot);
  const liveKey = wireGraphKey(snapshot, probed.bundles, probed.tree, probed.sections);
  const publishedKey = planner?.current?.graphKey ?? "";
  return liveKey === publishedKey ? 0 : 1;
}

function assertOrThrow(condition, message) {
  if (!condition) throw new Error(message);
}

/**
 * @param {{ snapshot: object, planner: object, structuralResolveCount?: number, expectConfirmedKey?: string }} context
 */
export function publicationGraphRefresh(context) {
  const { snapshot, planner, structuralResolveCount, expectConfirmedKey } = context ?? {};
  assertOrThrow(snapshot && planner, "publicationGraphRefresh: нужны snapshot и planner");
  const graphKey = planner.current?.graphKey ?? null;
  if (typeof expectConfirmedKey === "string") {
    assertOrThrow(
      graphKey === expectConfirmedKey,
      `ключ графа публикации ${graphKey ?? "null"} ≠ подтверждённый ${expectConfirmedKey}`,
    );
  }
  if (structuralResolveCount !== undefined) {
    const delta = structuralResolveDelta(snapshot, planner);
    assertOrThrow(
      delta === structuralResolveCount,
      `структурных разрешений ${delta}, ожидалось ${structuralResolveCount}`,
    );
  }
  const index = combinatorIndexFor(snapshot);
  return { graphKey, recalcCount: planner.recalcCount, indexEntries: index.entries?.length ?? 0 };
}

/**
 * @param {{ snapshot: object, published: { slices: object[], graphKey: string } }} context
 */
export function publicationWireSliceMatchesFull(context) {
  const { snapshot, published } = context ?? {};
  assertOrThrow(snapshot && published, "publicationWireSliceMatchesFull: нужны snapshot и published");
  const fullSlices = fullGraphSlices(snapshot);
  const fullKey = fullGraphKey(snapshot);
  assertOrThrow(
    slicesMatch(published.slices, fullSlices),
    "срез публикации не совпадает с полным расчётом inspectSections",
  );
  assertOrThrow(
    published.graphKey === fullKey,
    `ключ публикации ${published.graphKey ?? "null"} ≠ полный ${fullKey}`,
  );
  return { ok: true, sliceCount: fullSlices.length };
}

/**
 * @param {{ snapshot: object, expectedOwner?: string|null }} context
 */
export function publicationGlobalOwnerMatchesFull(context) {
  const { snapshot, expectedOwner } = context ?? {};
  assertOrThrow(snapshot, "publicationGlobalOwnerMatchesFull: нужен snapshot");
  const owner = globalOwnerFromPreview(snapshot);
  const expected = expectedOwner !== undefined ? expectedOwner : owner;
  assertOrThrow(
    owner === expected,
    `владелец global в публикации ${owner ?? "null"} ≠ эталон ${expected ?? "null"}`,
  );
  return { owner };
}

/**
 * @param {{ sessionId: string, beforeSnapshot: object, afterSnapshot: object, planner: object, rename: { fromName: string, toName: string } }} context
 */
export function publicationRenamePreservesGraph(context) {
  const {
    sessionId,
    beforeSnapshot,
    afterSnapshot,
    planner,
    rename,
  } = context ?? {};
  assertOrThrow(beforeSnapshot && afterSnapshot && planner && rename?.toName, "publicationRenamePreservesGraph: неполный контекст");
  const keyBefore = fullGraphKey(beforeSnapshot);
  const keyAfter = fullGraphKey(afterSnapshot);
  assertOrThrow(keyBefore === keyAfter, "rename не должен менять ключ графа проводов");
  assertOrThrow(
    planner.current?.graphKey === keyAfter,
    "планировщик публикации расходится с полным ключом графа",
  );
  const compiledBefore = compileProjectSections(beforeSnapshot, { seed: 21 });
  const compiledAfter = compileProjectSections(afterSnapshot, { seed: 21 });
  assertOrThrow(compiledBefore.ok && compiledAfter.ok, "compile для rename не прошёл");
  const indexBefore = buildSourceTargetIndex(compiledBefore, { sessionId });
  const renameAck = applyTargetCorrespondence(
    { sessionId },
    { kind: "rename", fromName: rename.fromName, toName: rename.toName },
  );
  assertOrThrow(renameAck.ok, "rename не подтверждён в сессии публикации");
  const indexAfter = buildSourceTargetIndex(compiledAfter, { sessionId });
  const beforeRow = indexBefore.entries.find((row) => (
    row.name === rename.fromName || row.label === rename.fromName
  ));
  const afterRow = indexAfter.entries.find((row) => (
    row.name === rename.toName || row.label === rename.toName
  ));
  assertOrThrow(beforeRow?.targetKey && afterRow?.targetKey, "rename: нет строк индекса до/после");
  assertOrThrow(
    beforeRow.targetKey === afterRow.targetKey,
    "rename должен сохранять targetKey",
  );
  const connection = (planner.current?.connections ?? []).find((row) => (
    row.blockLabel === rename.toName || row.name === rename.toName
  ));
  assertOrThrow(connection, `в топологии нет подписи ${rename.toName}`);
  assertOrThrow(
    slicesMatch(fullGraphSlices(beforeSnapshot), fullGraphSlices(afterSnapshot)),
    "срезы графа до и после rename различаются",
  );
  return { targetKey: afterRow.targetKey, graphKey: keyAfter };
}