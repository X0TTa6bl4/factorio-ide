/** Предпросмотр смены типа и перечень подключений глобального раздела. */

import assert from "node:assert/strict";
import test from "node:test";

import { normalizeDraftSnapshot, retypeDraftSection } from "../../../src/project-sections.js";
import { previewTypeChange, projectWireCatalog } from "../../../src/section-compile.js";

function scenario() {
  return { source: "", everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
}

const signal = "Signal.Signals.signal_A";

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
    type: spec.type,
    name: spec.name,
    scheme: spec.scheme,
    scenario: scenario(),
    ...(spec.book ? { book: spec.book } : {}),
  };
}

function snapshot(tree, active) {
  const current = find(tree, active);
  return normalizeDraftSnapshot({
    scheme: current.scheme,
    scenario: current.scenario,
    active,
    tree,
    ...(current.book ? { book: current.book } : {}),
  });
}

function find(nodes, id) {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const nested = find(node.children, id);
      if (nested) return nested;
    }
  }
  return null;
}

test("обзор показывает сеть один раз и чужие подключения", () => {
  const hub = `${constant("ready", "green_1", 7)}\n${constant("lamp", "red_1", 1)}`;
  const tree = [
    section({ id: "s2", type: "section", name: "Северная", scheme: constant("north", "green_1", 2) }),
    section({ id: "s3", type: "section", name: "Южная", scheme: constant("south", "green_1", 3) }),
    section({ id: "s4", type: "global-section", name: "Диспетчерская", scheme: hub }),
  ];
  const catalog = projectWireCatalog(snapshot(tree, "s4"), "s4");
  assert.equal(catalog.ok, true);
  assert.deepEqual(catalog.wires.map((wire) => wire.name), ["green_1", "red_1"]);
  const green = catalog.wires[0];
  assert.equal(green.scope, "global");
  assert.equal(green.color, "green");
  assert.deepEqual(green.uses.map((use) => use.block).sort(), ["north", "ready", "south"]);
  assert.deepEqual(green.owners.map((owner) => owner.name), ["Диспетчерская"]);
  assert.equal(green.uses.every((use) => use.direction === "out" && use.port === "Выход"), true);
  assert.equal(catalog.wires[1].color, "red");
});

test("пустой раздел меняет тип, отмена не записывает топологию, два глобальных источника сохраняют сеть", () => {
  const empty = snapshot([
    section({ id: "s1", type: "section", name: "Пустой", scheme: "" }),
  ], "s1");
  const clear = previewTypeChange(empty, "s1", "global-section");
  assert.equal(clear.ok, true);
  assert.deepEqual(clear.groups, { becomeGlobal: [], becomeLocal: [], stayGlobal: [] });
  assert.equal(retypeDraftSection(empty, "s1", "section").tree[0].type, "section");

  const tree = [
    section({ id: "s2", type: "global-section", name: "Северная", scheme: constant("north", "green_1", 2) }),
    section({ id: "s4", type: "global-section", name: "Диспетчерская", scheme: `${constant("hub", "green_1", 7)}\n${constant("lamp", "red_1", 1)}` }),
  ];
  const current = snapshot(tree, "s4");
  const local = previewTypeChange(current, "s4", "section");
  assert.equal(local.ok, true);
  assert.equal(local.groups.becomeLocal.some((row) => row.name === "red_1"), true);
  const stayed = local.groups.stayGlobal.find((row) => row.name === "green_1");
  assert.ok(stayed);
  assert.deepEqual(stayed.others, ["Северная"]);
  assert.equal(current.tree.find((node) => node.id === "s4").type, "global-section");

  const broken = snapshot([
    section({ id: "s9", type: "section", name: "Склад", scheme: "???" }),
  ], "s9");
  const failed = previewTypeChange(broken, "s9", "global-section");
  assert.equal(failed.ok, false);
  assert.ok(failed.diagnostics.length > 0);
});
