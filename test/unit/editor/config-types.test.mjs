/** Именованные типы: слоты, оставшиеся поля, порядок when_true и якоря руководства. */

import assert from "node:assert/strict";
import test from "node:test";
import { createConfigurationEditor } from "../../../src/config-editor.js";
import { formatConfiguration } from "../../../src/config-format.js";
import { previewConfiguration } from "../../../src/config-preview.js";
import {
  OBJECT_TYPES,
  canonicalOrder,
  fieldSlot,
  remainingFields,
  schemaFor,
  signalOutputIssue,
} from "../../../src/config-schema.js";
import { docArticles } from "../../../pages/docs/content.js";

test("слот называет тип поля и тип элемента массива", () => {
  assert.equal(fieldSlot("Arithmetic", "left_operand").label, "Operand | OperandConst | null");
  assert.equal(fieldSlot("Decider", "left_operand").label, "Operand | null");
  assert.equal(fieldSlot("Decider", "conditions").label, "DeciderCondition[]");
  assert.equal(fieldSlot("Decider", "conditions").elementType, "DeciderCondition");
  assert.equal(fieldSlot("Decider", "when_true").label, "SignalOutput[] | null");
  assert.equal(fieldSlot("Decider", "when_false").elementType, "SignalOutput");
  assert.equal(fieldSlot("Constant", "signals").label, "SignalCount[]");
  assert.equal(fieldSlot("Storage", "contents").elementType, "SignalCount");
  assert.deepEqual(fieldSlot("EventCombinator", "run").omitted, { every_tick: true, input_changed: false });
  assert.equal(fieldSlot("Decider", "when_true").omitted, null);
});

test("похожие поля остаются разными типами", () => {
  const operand = OBJECT_TYPES.Operand.fields.map((field) => field.name);
  const copy = OBJECT_TYPES.SignalOutput.union.find((variant) => variant.id === "copy").fields;
  const count = OBJECT_TYPES.SignalCount.fields.map((field) => field.name);
  const fixed = OBJECT_TYPES.SignalOutput.union.find((variant) => variant.id === "fixed").fields;
  assert.deepEqual(operand, ["red", "green", "signal"]);
  assert.deepEqual(copy, operand);
  assert.deepEqual(count, ["signal", "constant"]);
  assert.deepEqual(fixed, count);
  assert.notEqual(OBJECT_TYPES.Operand.name, OBJECT_TYPES.SignalOutput.name);
  assert.notEqual(OBJECT_TYPES.SignalCount.name, OBJECT_TYPES.SignalOutput.name);
  assert.match(OBJECT_TYPES.SignalOutput.differs, /не строка SignalCount/);
  assert.match(OBJECT_TYPES.Operand.differs, /Копия SignalOutput/);
});

test("пустой элемент when_true предлагает red, green, signal, constant", () => {
  const schema = schemaFor("Decider", "when_true");
  assert.equal(schema.elementType, "SignalOutput");
  assert.deepEqual(remainingFields(schema, new Set()), ["red", "green", "signal", "constant"]);
  assert.deepEqual(
    canonicalOrder(schema, ["signal", "green", "red"]),
    ["red", "green", "signal"],
  );
  assert.deepEqual(canonicalOrder(schema, ["constant", "signal"]), ["signal", "constant"]);
  assert.deepEqual(
    canonicalOrder(schema, ["constant", "signal", "green", "red"]),
    ["red", "green", "signal", "constant"],
  );
  const text = "Decider({\n\twhen_true: [{\n\t\t\n\t}]\n})";
  const editor = createConfigurationEditor({ text });
  const offset = text.indexOf("\t\t\n") + 2;
  assert.deepEqual(
    editor.suggestions({ offset }).items.map((item) => item.name),
    ["red", "green", "signal", "constant"],
  );
});

test("уже выбранный вариант операнда не предлагает чужие поля", () => {
  const schema = schemaFor("Arithmetic", "left_operand");
  assert.deepEqual(remainingFields(schema, new Set(["red"])), ["green", "signal"]);
  assert.deepEqual(remainingFields(schema, new Set(["constant"])), []);
  const left = schemaFor("Decider", "left_operand");
  assert.deepEqual(remainingFields(left, new Set()), ["red", "green", "signal"]);
  assert.deepEqual(remainingFields(left, new Set(["constant"])), []);
});

test("форматирование и превью копирования when_true идут red, green, signal", () => {
  const source = "Decider({ when_true: [{ signal: Signal.Signals.signal_A, green: false, red: true }] })";
  const formatted = formatConfiguration(source);
  assert.match(formatted.text, /when_true: \[{ red: true, green: false, signal: Signal\.Signals\.signal_A }\]/);
  const display = previewConfiguration(formatted.text);
  const red = display.indexOf("red:");
  const green = display.indexOf("green:");
  const signal = display.indexOf("signal:");
  assert.ok(red >= 0 && red < green && green < signal);
  assert.equal(display.includes("{"), false);
});

test("неполная и смешанная настройка выхода сообщает SignalOutput", () => {
  const missing = signalOutputIssue({ signal: "A" }, false);
  assert.equal(missing.code, "invalid-output");
  assert.equal(missing.expected, "SignalOutput");
  const mixed = signalOutputIssue({ signal: "coal", constant: 1, red: true, green: false }, false);
  assert.equal(mixed.code, "mixed-output");
  assert.equal(signalOutputIssue({ signal: "A", constant: 1 }, false), null);
  assert.equal(signalOutputIssue({ red: true, green: false, signal: "A" }, false), null);
});

test("руководство содержит якорь каждого типа и ссылки комбинаторов", () => {
  const articles = docArticles();
  const ids = new Set(articles.flatMap((article) => [article.slug, ...article.sections.map((section) => section.id)]));
  for (const type of Object.values(OBJECT_TYPES)) {
    assert.equal(ids.has(type.anchor), true, type.name);
  }
  const text = JSON.stringify(articles);
  assert.match(text, /SignalOutput\[\] \| null/);
  assert.match(text, /\{ red, green, signal \}/);
  assert.match(text, /types-signal-output/);
  assert.match(text, /types-operand/);
  assert.match(text, /types-signal-count/);
  assert.doesNotMatch(text, /\{ signal, red, green \}/);
});
