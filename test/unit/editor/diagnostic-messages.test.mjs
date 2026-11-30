/** Сообщения диагностики: путь, привязка, связанные диапазоны и каскад. */

import assert from "node:assert/strict";
import test from "node:test";
import { checkConfiguration } from "../../../src/config-check.js";
import { paintConfiguration } from "../../../pages/code-paint.js";
import { presentDiagnostic } from "../../../pages/editor-status.js";

const chest = "Signal.Logistic.wooden_chest";

function arithmetic(body) {
  return `arithmetic adder = new Arithmetic({
    ${body}
  })`;
}

test("цвет сети объясняет порт и отмечает оба участка", () => {
  const text = `wire green_main {}
${arithmetic(`
  red_input: green_main,
  left_operand: { red: true, green: false, signal: ${chest} },
  right_operand: { constant: 1 },
  operation: Arithmetic.Operation.SUM,
  return: ${chest}
`)}`;
  const item = checkConfiguration(text).diagnostics.find((entry) => entry.code === "wrong-color");
  assert.equal(text.slice(item.range.start, item.range.end), "green_main");
  assert.match(item.message, /Сеть green_main зелёная/);
  assert.match(item.message, /красная сеть или null/);
  assert.equal(item.binding, "conflict");
  assert.equal(text.slice(item.links[0].start, item.links[0].end), "red_input");
  const presented = presentDiagnostic(item, text);
  assert.match(presented.place, /^Код · adder → red_input · строка \d+, столбец \d+$/);
  assert.equal(presented.sentence.includes("Исправьте это значение"), false);
  const painted = paintConfiguration(text, [{ ...item, selected: true }]).map((part) => part.className);
  assert.equal(painted.some((name) => name.includes("err-selected")), true);
  assert.equal(painted.some((name) => name.includes("err-related")), true);
});

test("пропуск поля ставит маркер вставки, повтор и чужое имя отмечаются отдельно", () => {
  const missing = checkConfiguration(arithmetic(`
    left_operand: { red: true, signal: ${chest} },
    right_operand: { constant: 1 },
    operation: Arithmetic.Operation.SUM,
    return: ${chest}
  `)).diagnostics.find((entry) => entry.field === "adder.left_operand.green");
  assert.equal(missing.binding, "insert");
  assert.equal(missing.range.start, missing.range.end);
  assert.match(missing.message, /Поле green отсутствует/);

  const repeated = arithmetic(`
    left_operand: { red: true, green: false, green: true, signal: ${chest} },
    right_operand: { constant: 1 },
    operation: Arithmetic.Operation.SUM,
    return: ${chest}
  `);
  const duplicate = checkConfiguration(repeated).diagnostics.find((entry) => entry.code === "duplicate-field");
  assert.equal(duplicate.binding, "duplicate");
  assert.equal(repeated.slice(duplicate.range.start, duplicate.range.end), "green");
  assert.equal(repeated.slice(duplicate.links[0].start, duplicate.links[0].end), "green");
  assert.ok(duplicate.links[0].start < duplicate.range.start);

  const foreign = arithmetic(`
    left_operand: { red: true, green: false, signal: ${chest}, extra: 1 },
    right_operand: { constant: 1 },
    operation: Arithmetic.Operation.SUM,
    return: ${chest}
  `);
  const name = checkConfiguration(foreign).diagnostics.find((entry) => entry.field === "adder.left_operand.extra");
  assert.equal(name.binding, "name");
  assert.equal(foreign.slice(name.range.start, name.range.end), "extra");
});

test("синтаксис одного блока не скрывает ошибку другого и не рисует начало файла", () => {
  const text = `arithmetic adder = new Arithmetic({ red_input:
decider gate = new Decider({
  conditions: [{
    left_operand: { red: true, green: false, signal: ${chest} },
    right_operand: { constant: "5" },
    operation: Decider.Operation.GT
  }]
})`;
  const checked = checkConfiguration(text);
  assert.equal(checked.diagnostics.some((entry) => entry.code === "syntax"), true);
  assert.equal(checked.diagnostics.some((entry) => entry.field === "adder.red_input" && entry.code !== "syntax"), false);
  const other = checked.diagnostics.find((entry) => entry.field === "decider#1.conditions.0.right_operand.constant");
  assert.equal(other?.code, "invalid-constant");
  assert.equal(text.slice(other.range.start, other.range.end), "\"5\"");
  assert.equal(checked.diagnostics.some((entry) => entry.range && entry.range.start === 0 && entry.range.end === 0), false);
  const loose = presentDiagnostic({
    code: "script-error",
    message: "",
    binding: "document",
    view: "events",
    precise: false,
  }, text);
  assert.equal(loose.range, null);
  assert.match(loose.place, /События · привязка к документу/);
  assert.match(loose.sentence, /не распознана/);
});

test("опечатка пути предлагается только при одном близком имени", () => {
  const hinted = checkConfiguration(arithmetic(`return: SSignal.Logistic.wooden_chest`));
  const path = hinted.diagnostics.find((entry) => entry.code === "unknown-path");
  assert.match(path.message, /Похоже на Signal/);
  assert.match(path.message, /сама не выполняется/);
  const far = checkConfiguration(arithmetic(`return: Zzz.Logistic.wooden_chest`));
  const plain = far.diagnostics.find((entry) => entry.code === "unknown-path");
  assert.equal(plain.message.includes("Похоже на"), false);
});
