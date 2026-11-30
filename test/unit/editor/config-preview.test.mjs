import assert from "node:assert/strict";
import test from "node:test";
import { previewAround, previewConfiguration } from "../../../src/config-preview.js";
import { formatConfiguration } from "../../../src/config-format.js";

const chest = "Signal.Logistic.wooden_chest";

function structural(text) {
  return text
    .replace(/"(?:\\.|[^"\\])*"/gu, "\"\"")
    .replace(/\/\*[\s\S]*?\*\//gu, "")
    .replace(/\/\/.*$/gm, "");
}

test("Arithmetic показывает операнды и маски без фигурных скобок", () => {
  const source = `Arithmetic({
  red_input: red_1,
  green_output: green_1,
  left_operand: { red: true, green: true, signal: ${chest} },
  right_operand: { red: false, green: true, signal: ${chest} },
  operation: Arithmetic.Operation.SUM,
  return: ${chest}
})`;
  const display = previewConfiguration(source);
  assert.equal(structural(display).includes("{"), false);
  assert.equal(structural(display).includes("}"), false);
  assert.match(display, /red_input: red_1/);
  assert.match(display, /green_output: green_1/);
  const left = display.indexOf("left_operand:");
  const right = display.indexOf("right_operand:");
  assert.ok(left >= 0 && left < right);
  assert.ok(display.indexOf("red: true", left) > left && display.indexOf("red: true", left) < right);
  assert.ok(display.indexOf("green: true", left) < right);
  assert.ok(display.indexOf(`signal: ${chest}`, left) < right);
  assert.ok(display.indexOf("red: false", right) > right);
  assert.ok(display.indexOf("green: true", right) > right);
  assert.match(display, /operation: Arithmetic\.Operation\.SUM/);
  assert.equal(display.includes(chest), true);
  assert.equal(formatConfiguration(source).text.includes("{"), true);
});

test("массив и более глубокая вложенность сохраняют порядок и значения", () => {
  const source = `Decider({
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }, {
    logic: Decider.Logic.AND,
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_B },
    right_operand: { constant: 1 },
    operation: Decider.Operation.LT
  }],
  when_true: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})
Constant({
  sections: [{
    active: true,
    filters: [{ signal: Signal.Signals.signal_A, min: 1, max: 5 }],
    group: plates
  }]
})`;
  const display = previewConfiguration(source);
  assert.equal(structural(display).includes("{"), false);
  assert.equal(structural(display).includes("}"), false);
  const first = display.indexOf("signal: Signal.Signals.signal_A");
  const second = display.indexOf("signal: Signal.Signals.signal_B");
  assert.ok(first >= 0 && first < second);
  assert.ok(display.slice(first, second).includes("left_operand:"));
  assert.match(display, /when_true: \[\n {4}signal: Signal\.Signals\.signal_A,\n {4}constant: 1\n {2}\]/);
  const filters = display.indexOf("filters:");
  assert.ok(filters >= 0);
  assert.ok(display.indexOf("min: 1", filters) > filters);
  assert.ok(display.indexOf("max: 5", filters) > display.indexOf("min: 1", filters));
  assert.ok(display.indexOf("active: true") < filters);
  assert.ok(filters < display.indexOf("group: plates"));
  const between = display.slice(display.indexOf("Decider.Operation.GT"), display.indexOf("logic:"));
  assert.match(between, /\n\n/);
});

test("строка, комментарий и пустой объект не теряют свой текст", () => {
  const source = `Constant({
  // {заметка}
  label: "{скобки}",
  state: {},
  signals: []
})`;
  const display = previewConfiguration(source);
  assert.match(display, /\/\/ \{заметка\}/);
  assert.match(display, /label: "\{скобки\}"/);
  assert.match(display, /state:/);
  assert.match(display, /signals: \[\]/);
  assert.equal(structural(display).includes("{"), false);
});

test("превью вокруг каретки берёт вызов, а не соседнюю декларацию", () => {
  const source = `Constant({ signals: [{ signal: Signal.Signals.signal_A, constant: 3 }] })\n\nArithmetic({ left_operand: { red: true, green: false, signal: Signal.Signals.signal_A }, right_operand: { constant: 2 } })`;
  const at = source.indexOf("right_operand");
  const display = previewAround(source, at);
  assert.match(display, /^Arithmetic\(/);
  assert.equal(display.includes("signals:"), false);
  assert.match(display, /left_operand:\n {4}red: true/);
  assert.match(display, /right_operand:\n {4}constant: 2/);
  assert.equal(previewAround("wire red_1 {}", 4), "");
});
