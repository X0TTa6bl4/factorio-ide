/** Подсказка локального провода учитывает свой раздел и глобальные сети. */

import assert from "node:assert/strict";
import test from "node:test";

import { createConfigurationEditor } from "../../../src/config-editor.js";
import { Signal } from "../../../src/index.js";
import { normalizeDraftSnapshot } from "../../../src/project-sections.js";
import { projectWireScope, suggestLocalWireName } from "../../../src/wire-scope.js";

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
    type: spec.type,
    name: spec.name,
    scheme: spec.scheme,
    scenario: scenario(),
  };
}

test("green_3 предлагается при глобальной green_1 и своей green_2, чужая green_3 свободна", () => {
  const north = constant("north", "green_2", 2);
  const tree = [
    section({ id: "s4", type: "global-section", name: "Dispatch", scheme: constant("hub", "green_1", 7) }),
    section({ id: "s2", type: "section", name: "North", scheme: north }),
    section({ id: "s3", type: "section", name: "South", scheme: constant("south", "green_3", 3) }),
  ];
  const snapshot = normalizeDraftSnapshot({ scheme: north, scenario: scenario(), active: "s2", tree });
  const scope = projectWireScope(snapshot, "s2");
  assert.deepEqual(scope.shared.map((item) => item.name), ["green_1"]);
  assert.equal(scope.local.some((item) => item.name === "green_2"), true);
  assert.equal(scope.reserved.includes("green_3"), false);
  assert.equal(suggestLocalWireName("green", scope.reserved), "green_3");
  assert.equal(suggestLocalWireName("red", scope.reserved), "red_1");

  const editor = createConfigurationEditor({ text: north });
  editor.setWireScope(() => scope);
  const device = editor.index().devices[0];
  const port = editor.locate(device.id, ["green_output"]);
  const listed = editor.suggestions({ kind: "network", color: "green", query: "g" });
  const names = listed.items.map((item) => item.name);
  assert.equal(names.includes("green_1"), true);
  assert.equal(names.includes("green_2"), true);
  assert.equal(names.includes("green_3"), false);
  assert.equal(names.includes("green_new"), true);
  assert.equal(listed.items.find((item) => item.name === "green_1").label, "Глобальная сеть");
  assert.equal(listed.items.find((item) => item.name === "green_1").scope, "global");
  assert.equal(listed.items.find((item) => item.name === "green_new").display, "Новый провод green_3");
  const created = editor.applySuggestion({
    kind: "network",
    choice: "new",
    color: "green",
    range: port.range,
  });
  assert.equal(created.text, "green_3");
  assert.match(editor.text, /green_output: green_3/);
  assert.equal(editor.undo().applied, true);
  assert.match(editor.text, /green_output: green_2/);
  const selected = editor.applySuggestion({
    kind: "network",
    choice: "network",
    color: "green",
    name: "green_1",
    range: port.range,
  });
  assert.equal(selected.text, "green_1");
  assert.match(editor.text, /green_output: green_1/);
  assert.equal(editor.text.includes("green_2"), false);
});

test("явный ввод green_1 подключает общий провод и не переименовывает его", () => {
  const editor = createConfigurationEditor({
    text: `constant local = new Constant({
  enabled: true,
  green_output: g,
  signals: [{ signal: ${signal}, constant: 1 }]
})`,
  });
  editor.setWireScope(() => ({
    reserved: ["green_1", "green_2"],
    shared: [{ name: "green_1", color: "green", id: "n1" }],
  }));
  const at = editor.text.indexOf("green_output: g") + "green_output: ".length;
  const finished = editor.finishNetwork({
    color: "green",
    name: "green_1",
    range: { start: at, end: at + 1 },
    selectionStart: at + 1,
    selectionEnd: at + 1,
  });
  assert.equal(finished.applied, true);
  assert.equal(finished.text, "green_1");
  assert.match(editor.text, /green_output: green_1/);
  assert.equal(editor.index().networks.some((item) => item.name === "green_1"), true);
  assert.equal(editor.text.includes("green_3"), false);
});

test("projectWireScope использует переданный plan без previewSectionWires", () => {
  const north = constant("north", "green_2", 2);
  const snapshot = normalizeDraftSnapshot({
    scheme: north,
    scenario: scenario(),
    active: "s2",
    tree: [section({ id: "s2", type: "section", name: "North", scheme: north })],
  });
  const plan = {
    wires: [{
      scope: "global",
      name: "green_1",
      color: "green",
      id: "wire-g1",
      sectionId: null,
    }, {
      scope: "local",
      name: "green_2",
      color: "green",
      id: "wire-l2",
      sectionId: "s2",
    }],
  };
  const scope = projectWireScope(snapshot, "s2", { plan });
  assert.equal(scope.shared[0]?.id, "wire-g1");
  assert.equal(scope.local[0]?.id, "wire-l2");
  assert.deepEqual(scope.reserved.sort(), ["green_1", "green_2"]);
});

test("владелец глобальной сети один, подсказки не меняют номер чужой локальной", () => {
  const dispatch = constant("hub", "green_1", 1);
  const reserve = constant("hold", "green_1", 2);
  const tree = [
    { id: "s1", type: "global-section", name: "Dispatch", scheme: dispatch, scenario: scenario() },
    { id: "s3", type: "global-section", name: "Reserve", scheme: reserve, scenario: scenario() },
    { id: "s2", type: "section", name: "Depot", scheme: constant("depot", "green_2", 2), scenario: scenario() },
  ];
  const snapshot = normalizeDraftSnapshot({ scheme: constant("depot", "green_2", 2), scenario: scenario(), active: "s2", tree });
  const scope = projectWireScope(snapshot, "s2");
  assert.equal(scope.shared.length, 1);
  assert.equal(scope.shared[0].name, "green_1");
  assert.equal(suggestLocalWireName("green", scope.reserved), "green_3");
});
