/** Индексы комбинаторов одного прогона: порядок, ревизия и срок жизни карты. */

import assert from "node:assert/strict";
import test from "node:test";

import { createConfigurationEditor } from "../../../src/config-editor.js";
import { indexCombinators } from "../../../src/combinator-index.js";
import { paintConfiguration } from "../../../pages/code-paint.js";
import {
  compileProjectSections,
  createSectionRun,
  previewEditorTopology,
  sectionSourceKey,
} from "../../../src/section-compile.js";
import { normalizeDraftSnapshot } from "../../../src/project-sections.js";

function scenario(source = "") {
  return {
    source,
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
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
  const current = find(tree, active);
  const normalized = normalizeDraftSnapshot({
    scheme: current.scheme,
    scenario: current.scenario,
    active,
    tree,
  });
  assert.ok(normalized, "снимок разделов не собрался");
  return normalized;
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

const MIXED = `Arithmetic({
  green_output: green_1,
  left_operand: { red: false, green: false, signal: Signal.Signals.signal_A },
  right_operand: { constant: 1 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})
Decider({
  green_input: green_1,
  green_output: green_2,
  conditions: [{
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ red: false, green: true, signal: Signal.Signals.signal_B }]
})
Constant({
  enabled: true,
  green_output: green_2,
  signals: [{ signal: Signal.Signals.signal_C, constant: 3 }]
})`;

const NEXT = `Constant({
  enabled: true,
  green_output: green_3,
  signals: [{ signal: Signal.Signals.signal_A, constant: 4 }]
})`;

function device(kind, id, name = null) {
  return { id, kind, name };
}

function statement(kind, source, label) {
  const start = source.indexOf(label);
  const brace = source.indexOf("{", start);
  return {
    type: "device",
    kind,
    name: null,
    range: { start, end: source.length },
    object: { range: { start: brace, end: brace + 1 } },
  };
}

test("смешанный раздел даёт A1 D2 C3, следующий раздел начинает с 1", async () => {
  const snapshot = project([
    section({ id: "s1", name: "Test1", scheme: MIXED }),
    section({ id: "s2", name: "Test2", scheme: NEXT }),
  ], "s1");
  const before = snapshot.scheme;
  const compiled = compileProjectSections(snapshot, { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => `${item.code}: ${item.message}`).join("\n"));
  assert.equal(snapshot.scheme, before);
  assert.equal(before.includes("A1"), false);
  const labels = compiled.combinatorIndex.entries.map((entry) => ({
    section: entry.sectionName,
    label: entry.label,
    deviceId: entry.deviceId,
    kind: entry.kind,
  }));
  assert.deepEqual(labels, [
    { section: "Test1", label: "A1", deviceId: compiled.devices[0].id, kind: "arithmetic" },
    { section: "Test1", label: "D2", deviceId: compiled.devices[1].id, kind: "decider" },
    { section: "Test1", label: "C3", deviceId: compiled.devices[2].id, kind: "constant" },
    { section: "Test2", label: "C1", deviceId: compiled.devices[3].id, kind: "constant" },
  ]);
  const first = compiled.combinatorIndex.entries[0];
  assert.equal(MIXED[first.anchor - 1], "{");
  assert.equal(first.line, 1);
  assert.equal(compiled.combinatorIndex.revision, sectionSourceKey(snapshot));
  const run = createSectionRun({ seed: 1 });
  const launched = await run.launch(snapshot);
  assert.equal(launched.applied, true, launched.message || "");
  const map = run.combinatorIndex;
  assert.equal(map.revision, compiled.combinatorIndex.revision);
  assert.deepEqual(map.entries.map((entry) => entry.label), ["A1", "D2", "C3", "C1"]);
  await run.step();
  assert.equal(run.combinatorIndex, map);
  await run.back();
  assert.equal(run.combinatorIndex, map);
  await run.reset();
  assert.equal(run.combinatorIndex, map);
  const network = run.publication.networks.find((item) => item.name === "green_2");
  const signal = network.signals.find((item) => item.name === "signal-C");
  const report = run.contributors({
    networkId: network.id,
    type: signal.type,
    name: signal.name,
    quality: signal.quality,
  });
  assert.equal(report.indexes, map);
  const again = await run.launch(snapshot);
  assert.equal(again.applied, true);
  assert.notEqual(run.combinatorIndex, map);
  assert.deepEqual(run.combinatorIndex.entries.map((entry) => entry.label), ["A1", "D2", "C3", "C1"]);
  run.retire();
  assert.equal(run.combinatorIndex, null);
  assert.equal(snapshot.scheme, before);
});

test("лампа, событие и группа не занимают номер, селектор получает S", () => {
  const source = "Arithmetic({\n})\nLamp({\n})\nDecider({\n})\n";
  const indexed = indexCombinators([{
    id: "s9",
    name: "Skip",
    text: source,
    statements: [
      { type: "group", kind: "group", name: "plates" },
      statement("arithmetic", source, "Arithmetic"),
      statement("lamp", source, "Lamp"),
      statement("event", source, "Decider"),
      statement("decider", source, "Decider"),
      statement("selector", source, "Decider"),
    ],
    devices: [
      device("arithmetic", "d1"),
      device("lamp", "d2"),
      device("event", "d3"),
      device("decider", "d4"),
      device("selector", "d5"),
    ],
  }], "rev-1");
  assert.deepEqual(indexed.entries.map((entry) => entry.label), ["A1", "D2", "S3"]);
  assert.deepEqual(indexed.entries.map((entry) => entry.deviceId), ["d1", "d4", "d5"]);
  assert.equal(indexed.entries[0].sectionName, "Skip");
  assert.equal(source[indexed.entries[0].anchor - 1], "{");
});

test("редактор одного раздела хранит карту до конца прогона", async () => {
  const editor = createConfigurationEditor({ text: MIXED });
  editor.setSectionContext(() => ({ id: "s1", name: "Main" }));
  assert.equal(editor.combinatorIndex(), null);
  const launched = await editor.launch();
  assert.equal(launched.applied, true, (launched.diagnostics ?? []).map((item) => item.message).join("\n"));
  const map = editor.combinatorIndex();
  assert.deepEqual(map.entries.map((entry) => `${entry.sectionName}:${entry.label}`), ["Main:A1", "Main:D2", "Main:C3"]);
  assert.equal(map.revision, editor.revision);
  assert.equal(editor.text.includes("A1"), false);
  await editor.step();
  assert.equal(editor.combinatorIndex(), map);
  editor.replace(`${editor.text}\n`);
  assert.equal(editor.combinatorIndex(), null);
});

test("именованный блок на второй позиции показывает имя, следующий Constant — C3", () => {
  const source = `Arithmetic({
  green_output: green_1,
  left_operand: { constant: 1 },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})
decider gate = new Decider({
  green_input: green_1,
  green_output: green_2,
  conditions: [{
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ red: false, green: true, signal: Signal.Signals.signal_B }]
})
Constant({
  enabled: true,
  green_output: green_2,
  signals: [{ signal: Signal.Signals.signal_C, constant: 3 }]
})`;
  const snapshot = project([section({ id: "s1", name: "Main", scheme: source })], "s1");
  const preview = previewEditorTopology(snapshot);
  assert.equal(preview.revision, sectionSourceKey(snapshot));
  assert.deepEqual(
    preview.combinatorIndex.entries.map((entry) => entry.label),
    ["A1", "gate", "C3"],
  );
  assert.equal(preview.combinatorIndex.entries[1].indexLabel, "D2");
  assert.equal(preview.combinatorIndex.entries[2].index, 3);
});

test("метка слоя не входит в текст и не снимает подчёркивание", () => {
  const text = "Arithmetic({\n  enabled: true\n})\n";
  const token = text.indexOf("enabled");
  const parts = paintConfiguration(text, [{
    code: "sample",
    message: "проверка",
    range: { start: token, end: token + "enabled".length },
    binding: "value",
  }], {
    indexes: [{ anchor: text.indexOf("{") + 1, label: "A1" }],
  });
  assert.equal(parts.map((part) => part.text).join(""), text);
  const badge = parts.find((part) => part.className === "fl-index-anchor");
  assert.equal(badge.label, "A1");
  assert.equal(badge.text, "");
  assert.equal(parts.some((part) => String(part.className).includes("err") && part.text === "enabled"), true);
});
