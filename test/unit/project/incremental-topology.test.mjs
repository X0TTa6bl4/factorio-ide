/** Инкрементальная топология редактора: граф проводов и представление. */

import assert from "node:assert/strict";
import test from "node:test";

import { createEditorTopologyPlanner, sectionWireGraphSlice, wireGraphKey } from "../../../src/incremental-topology.js";
import {
  inspectedForEditorTopology,
  inspectSectionsWorkCount,
  previewEditorTopology,
  probeSectionBundles,
  resetInspectSectionsMemo,
  resetSectionBundleCache,
  sectionPath,
  sectionSourceKey,
} from "../../../src/section-compile.js";
import { buildEditorTopology } from "../../../src/editor-topology.js";
import { findTreeNode, normalizeDraftSnapshot } from "../../../src/project-sections.js";

const signal = "Signal.Signals.signal_A";

function scenario() {
  return { source: "", everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
}

function constant(name, wire, value) {
  const port = wire.startsWith("green") ? "green_output" : "red_output";
  return `constant ${name} = new Constant({
  enabled: true,
  ${port}: ${wire},
  signals: [{ signal: ${signal}, constant: ${value} }]
})`;
}

function section(spec) {
  return {
    id: spec.id,
    type: spec.type ?? "section",
    name: spec.name,
    scheme: spec.scheme,
    scenario: scenario(),
  };
}

function project(tree, active) {
  const current = findTreeNode(tree, active);
  assert.ok(current, "активный раздел не найден");
  const snapshot = {
    scheme: current.scheme,
    scenario: current.scenario ?? scenario(),
    active,
    tree,
  };
  if (current.book) snapshot.book = current.book;
  const normalized = normalizeDraftSnapshot(snapshot);
  assert.ok(normalized, "снимок разделов не собрался");
  return normalized;
}

test("константа и пробелы не меняют граф топологии", () => {
  const scheme = constant("feed", "green_1", 1);
  const snapshot = project([section({ id: "s1", name: "Hub", scheme })], "s1");
  resetSectionBundleCache();
  resetInspectSectionsMemo();
  const planner = createEditorTopologyPlanner();
  planner.applyHeavyLocal(snapshot);
  assert.equal(planner.recalcCount, 1);
  const constantChanged = project([section({
    id: "s1",
    name: "Hub",
    scheme: constant("feed", "green_1", 9),
  })], "s1");
  const sync = planner.sync(constantChanged);
  assert.equal(sync.needsHeavy, false);
  assert.equal(planner.recalcCount, 1);
  assert.equal(sync.topology?.connections?.length, planner.current?.connections?.length);

  const spaced = project([section({
    id: "s1",
    name: "Hub",
    scheme: scheme.replace("enabled: true", "enabled:  true"),
  })], "s1");
  const spacedSync = planner.sync(spaced);
  assert.equal(spacedSync.needsHeavy, false);
  assert.equal(planner.recalcCount, 1);
  const range = spacedSync.topology?.connections?.[0]?.range;
  assert.ok(range);
  assert.equal(spaced.scheme.slice(range.start, range.end).includes("feed"), true);
});

test("смена порта требует тяжёлого пересчёта", () => {
  const snapshot = project([section({
    id: "s1",
    name: "Hub",
    scheme: constant("feed", "green_1", 1),
  })], "s1");
  resetSectionBundleCache();
  resetInspectSectionsMemo();
  const planner = createEditorTopologyPlanner();
  planner.applyHeavyLocal(snapshot);
  const rewired = project([section({
    id: "s1",
    name: "Hub",
    scheme: constant("feed", "red_1", 1),
  })], "s1");
  const sync = planner.sync(rewired);
  assert.equal(sync.needsHeavy, true);
  planner.applyHeavyLocal(rewired);
  assert.equal(planner.recalcCount, 2);
  const red = planner.current?.networks?.find((item) => item.name === "red_1");
  assert.ok(red);
  assert.equal(planner.current?.connections?.some((item) => item.networkId === red.id), true);
});

test("wireGraphKey совпадает у эквивалентных графов и различается при смене порта", () => {
  const scheme = constant("feed", "green_1", 1);
  const snap = project([section({ id: "s1", name: "Hub", scheme })], "s1");
  const edited = project([section({ id: "s1", name: "Hub", scheme: constant("feed", "red_1", 1) })], "s1");
  const first = probeSectionBundles(snap, {});
  const second = probeSectionBundles(edited, {});
  const keyA = wireGraphKey(snap, first.bundles, first.tree, first.sections);
  const constantChanged = project([section({
    id: "s1",
    name: "Hub",
    scheme: scheme.replace("constant: 1", "constant: 2"),
  })], "s1");
  const keyASpace = wireGraphKey(
    constantChanged,
    probeSectionBundles(constantChanged, {}).bundles,
    first.tree,
    first.sections,
  );
  const keyB = wireGraphKey(edited, second.bundles, second.tree, second.sections);
  assert.equal(keyA, keyASpace);
  assert.notEqual(keyA, keyB);
  assert.notEqual(sectionSourceKey(snap), sectionSourceKey(edited));
});

test("переименование блока не меняет wireGraphKey, но обновляет подпись", () => {
  const before = project([section({ id: "s1", name: "Hub", scheme: constant("feed", "green_1", 1) })], "s1");
  const after = project([section({ id: "s1", name: "Hub", scheme: constant("pump", "green_1", 1) })], "s1");
  resetSectionBundleCache();
  const probedBefore = probeSectionBundles(before, {});
  const probedAfter = probeSectionBundles(after, {});
  assert.equal(
    wireGraphKey(before, probedBefore.bundles, probedBefore.tree, probedBefore.sections),
    wireGraphKey(after, probedAfter.bundles, probedAfter.tree, probedAfter.sections),
  );
  const planner = createEditorTopologyPlanner();
  planner.applyHeavyLocal(before);
  const sync = planner.sync(after);
  assert.equal(sync.needsHeavy, false);
  assert.equal(planner.current?.connections?.[0]?.blockLabel, "pump");
});

test("valid bundle игнорирует упоминания порта в комментарии схемы", () => {
  const scheme = `constant feed = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: ${signal}, constant: 1 }]
})
// red_output: red_9`;
  const snapshot = project([section({ id: "s1", name: "Hub", scheme })], "s1");
  const probed = probeSectionBundles(snapshot, {});
  const slice = sectionWireGraphSlice(probed.bundles[0], probed.sections[0]);
  assert.equal(slice.uses.includes("green:green_1"), true);
  assert.equal(slice.uses.includes("red:red_9"), false);
});

test("sync с тем же графом не вызывает inspectSectionsWork", () => {
  const scheme = constant("feed", "green_1", 1);
  const snapshot = project([section({ id: "s1", name: "Hub", scheme })], "s1");
  resetSectionBundleCache();
  resetInspectSectionsMemo();
  const planner = createEditorTopologyPlanner();
  planner.applyHeavyLocal(snapshot);
  resetInspectSectionsMemo();
  const workBefore = inspectSectionsWorkCount();
  const spaced = project([section({
    id: "s1",
    name: "Hub",
    scheme: scheme.replace("enabled: true", "enabled:  true"),
  })], "s1");
  for (let index = 0; index < 22; index += 1) planner.sync(spaced);
  assert.equal(inspectSectionsWorkCount() - workBefore, 0);
});

test("inspectedForEditorTopology совпадает с полным расчётом связей", () => {
  const scheme = constant("feed", "green_1", 1);
  const snapshot = project([section({ id: "s1", name: "Hub", scheme })], "s1");
  resetSectionBundleCache();
  const full = previewEditorTopology(snapshot);
  const probed = probeSectionBundles(snapshot, {});
  const inspected = inspectedForEditorTopology(snapshot, { probed });
  const listSections = (tree) => {
    const rows = [];
    const walk = (nodes) => {
      for (const node of nodes ?? []) {
        if (node.type === "section" || node.type === "global-section") rows.push(node);
        if (Array.isArray(node.children)) walk(node.children);
      }
    };
    walk(tree);
    return rows.sort((left, right) => String(left.id).localeCompare(String(right.id)));
  };
  const light = buildEditorTopology(inspected, { listSections, sectionPath });
  assert.deepEqual(
    light.connections.map((item) => [item.networkId, item.blockLabel, item.directionLabel]),
    full.connections.map((item) => [item.networkId, item.blockLabel, item.directionLabel]),
  );
});