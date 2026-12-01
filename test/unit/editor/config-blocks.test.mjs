/** Границы блоков: скобки, поля, типы и revision. */

import assert from "node:assert/strict";
import test from "node:test";
import { analyzeBlocks, blockAt, blocksFor, visitBlocks } from "../../../src/config-blocks.js";
import { parseConfiguration } from "../../../src/config-grammar.js";
import { createConfigurationEditor } from "../../../src/config-editor.js";
import { presentDiagnostic } from "../../../pages/editor-status.js";

function blocksOf(text) {
  return analyzeBlocks(text, { revision: 1 });
}

function findBlock(analysis, predicate) {
  let found = null;
  visitBlocks(analysis.blocks, (block) => {
    if (!found && predicate(block)) found = block;
  });
  return found;
}

function fieldNamed(block, name) {
  return block?.fields?.find((field) => field.name === name) ?? null;
}

const nested = `Arithmetic({
  left_operand: { constant: 1 },
  right_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
  conditions: [{ signal: Signal.Signals.signal_A, constant: 2 }]
})`;

test("вложенные объекты, массивы и вызовы держат свои уровни", () => {
  const analysis = blocksOf(nested);
  assert.equal(analysis.reliable, true);
  const call = analysis.blocks.find((block) => block.kind === "paren");
  const device = findBlock(analysis, (block) => block.kind === "object" && block.type === "Arithmetic");
  const operand = findBlock(analysis, (block) => block.type === "OperandConst");
  const array = findBlock(analysis, (block) => block.kind === "array");
  assert.equal(call.boundary, "exact");
  assert.equal(call.close.exact, true);
  assert.equal(device.boundary, "exact");
  assert.equal(operand.fields[0].name, "constant");
  assert.equal(nested.slice(operand.fields[0].nameRange.start, operand.fields[0].nameRange.end), "constant");
  assert.equal(nested.slice(operand.fields[0].valueRange.start, operand.fields[0].valueRange.end), "1");
  assert.ok(array.range.start > device.range.start && array.range.end < device.range.end);
  assert.equal(array.elements.length, 1);
  assert.equal(array.elements[0].status, "complete");
  const parsed = parseConfiguration(nested);
  const grammarField = parsed.statements[0].object.fields.find((item) => item.name === "left_operand");
  assert.equal(operand.range.start, grammarField.value.range.start);
  assert.equal(operand.range.end, grammarField.value.range.end);
});

test("скобки в строке, комментарии и экранирование не режут поле", () => {
  const text = [
    "Arithmetic({",
    "  label: \"} { ) ]\",",
    "  note: \"\\\"\",",
    "  kept: 1 /* } , : */ ,",
    "  tail: 2 // }\n",
    "})",
  ].join("\n");
  const analysis = blocksOf(text);
  const device = findBlock(analysis, (block) => block.type === "Arithmetic");
  assert.equal(device.boundary, "exact");
  assert.equal(device.close.exact, true);
  for (const name of ["label", "note", "kept", "tail"]) {
    const field = fieldNamed(device, name);
    assert.equal(field.status, "complete", name);
    assert.ok(field.valueRange.end <= device.close.start, name);
  }
  assert.equal(text.slice(fieldNamed(device, "kept").valueRange.start, fieldNamed(device, "kept").valueRange.end), "1");
  assert.equal(text.slice(fieldNamed(device, "note").valueRange.start, fieldNamed(device, "note").valueRange.end), "\"\\\"\"");
});

test("запятая и двоеточие внутри значения не делят внешнее поле", () => {
  const text = "Arithmetic({ outer: { inner: 1, also: 2 }, next: [3, 4] })";
  const analysis = blocksOf(text);
  const device = findBlock(analysis, (block) => block.type === "Arithmetic");
  assert.deepEqual(device.fields.map((field) => field.name), ["outer", "next"]);
  const inner = device.fields[0].value;
  assert.deepEqual(inner.fields.map((field) => field.name), ["inner", "also"]);
  assert.equal(text.slice(device.fields[1].nameRange.start, device.fields[1].valueRange.end), "next: [3, 4]");
  assert.equal(findBlock(analysis, (block) => block.kind === "array").elements.length, 2);
});

test("незакрытая скобка и пропущенное значение оставляют соседние поля", () => {
  const text = "Arithmetic({ red_input: red_1, left_operand: { constant: , return: Signal.Signals.signal_A";
  const analysis = blocksOf(text);
  const device = findBlock(analysis, (block) => block.kind === "object" && block.owner === "Arithmetic");
  const inner = findBlock(analysis, (block) => block.owner === "Arithmetic" && block.key === "left_operand");
  assert.equal(device.boundary, "incomplete");
  assert.equal(device.close, null);
  assert.equal(fieldNamed(device, "red_input").status, "complete");
  assert.equal(fieldNamed(inner, "constant").status, "missing-value");
  assert.equal(fieldNamed(inner, "constant").valueRange, null);
  assert.equal(fieldNamed(inner, "return").status, "complete");
  assert.equal(text.slice(fieldNamed(inner, "return").valueRange.start, fieldNamed(inner, "return").valueRange.end), "Signal.Signals.signal_A");
  assert.ok(analysis.issues.filter((item) => item.code === "missing-value").length >= 1);
  assert.ok(analysis.issues.some((item) => item.code === "unclosed"));
});

test("лишняя запятая и неверная пара не стирают соседний элемент", () => {
  const commas = blocksOf("Arithmetic({ red_input: red_1,, return: Signal.Signals.signal_A })");
  const device = findBlock(commas, (block) => block.type === "Arithmetic");
  assert.equal(fieldNamed(device, "red_input").status, "complete");
  assert.equal(fieldNamed(device, "return").status, "complete");
  assert.equal(commas.issues.filter((item) => item.code === "extra-separator").length, 1);

  const text = "Arithmetic({ list: [1, 2}, next: 3 })";
  const broken = blocksOf(text);
  const owner = findBlock(broken, (block) => block.type === "Arithmetic");
  const array = findBlock(broken, (block) => block.kind === "array");
  assert.equal(array.boundary, "ambiguous");
  assert.equal(array.close, null);
  assert.equal(array.elements[0].status, "complete");
  assert.equal(text.slice(array.elements[0].valueRange.start, array.elements[0].valueRange.end), "1");
  assert.equal(fieldNamed(owner, "list").valueRange, null);
  assert.equal(fieldNamed(owner, "next").status, "complete");
  assert.equal(text.slice(fieldNamed(owner, "next").valueRange.start, fieldNamed(owner, "next").valueRange.end), "3");
  assert.equal(broken.issues.filter((item) => item.code === "mismatch").length, 1);
  assert.ok(broken.issues.length < 4);
});

test("тип берётся из контекста и не выдумывается", () => {
  const text = [
    "Arithmetic({ left_operand: { constant: 1 }, right_operand: { } })",
    "Decider({ when_true: [{ signal: Signal.Signals.signal_A, constant: 1 }] })",
    "{ foo: 1 }",
  ].join("\n");
  const analysis = blocksOf(text);
  assert.equal(findBlock(analysis, (block) => block.type === "OperandConst").typeStatus, "exact");
  const empty = findBlock(analysis, (block) => block.key === "right_operand");
  assert.equal(empty.type, null);
  assert.equal(empty.typeStatus, "ambiguous");
  assert.deepEqual(empty.candidates, ["Operand", "OperandConst"]);
  const output = findBlock(analysis, (block) => block.type === "SignalOutput");
  assert.equal(output.typeStatus, "exact");
  assert.equal(findBlock(analysis, (block) => block.kind === "array" && block.elementType === "SignalOutput").elementType, "SignalOutput");
  assert.equal(findBlock(analysis, (block) => block.type === "Wire"), null);
  const retired = blocksOf("wire red_1 { label: \"a\" }");
  assert.equal(findBlock(retired, (block) => block.type === "Wire"), null);
  assert.equal(retired.blocks.some((block) => (block.fields ?? []).some((field) => field.name === "label" && block.type === "Wire")), false);
  const unknown = findBlock(analysis, (block) => block.fields?.some((field) => field.name === "foo"));
  assert.equal(unknown.type, null);
  assert.equal(unknown.typeStatus, "unknown");
});

test("чужая revision не отдаёт диапазоны", () => {
  const analysis = blocksOf("Arithmetic({})");
  assert.equal(blocksFor(analysis, 1), analysis);
  assert.equal(blocksFor(analysis, 2), null);
  const editor = createConfigurationEditor({ text: "Arithmetic({ red_input: blue_1 })" });
  const current = editor.revision;
  assert.ok(editor.blocks(current));
  assert.equal(editor.blocks(current).revision, current);
  assert.equal(editor.diagnostics[0].revision, current);
  editor.replace(`${editor.text}\n`);
  assert.equal(editor.blocks(current), null);
  assert.notEqual(editor.diagnostics[0]?.revision, current);
  const stale = presentDiagnostic({
    code: "invalid-name",
    message: "синяя сеть",
    range: { start: 4, end: 8 },
    revision: current,
  }, editor.text, editor.revision);
  assert.equal(stale.range, null);
  assert.equal(stale.line, null);
});

test("блок у каретки — внутренний объект, а не документ", () => {
  const text = "Arithmetic({ left_operand: { constant: 1 } })";
  const analysis = blocksOf(text);
  const at = text.indexOf("constant");
  const block = blockAt(analysis, at);
  assert.equal(block.type, "OperandConst");
});
