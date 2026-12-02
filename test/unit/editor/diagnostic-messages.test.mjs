/** Сообщения диагностики: путь, привязка, связанные диапазоны и каскад. */

import assert from "node:assert/strict";
import test from "node:test";
import { checkConfiguration } from "../../../src/config-check.js";
import { DEVICE_FIELDS } from "../../../src/config-schema.js";
import { SELECTOR_MODES } from "../../../src/selector-modes.js";
import { paintConfiguration } from "../../../pages/code-paint.js";
import { presentDiagnostic } from "../../../pages/editor-status.js";

const chest = "Signal.Logistic.wooden_chest";

function arithmetic(body) {
  return `arithmetic adder = new Arithmetic({
    ${body}
  })`;
}

test("цвет сети объясняет порт и отмечает оба участка", () => {
  const text = arithmetic(`
  red_input: green_main,
  left_operand: { red: true, green: false, signal: ${chest} },
  right_operand: { constant: 1 },
  operation: Arithmetic.Operation.SUM,
  return: ${chest}
`);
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

test("неполный Arithmetic называет только отсутствующие поля", () => {
  const text = `Arithmetic({
  red_input: red_1,
  red_output: red_1,
  left_operand: { constant: 20 }
})
Constant({ enabled: true, signals: [{ signal: ${chest}, constant: 1 }] })`;
  const checked = checkConfiguration(text);
  const fields = checked.diagnostics.filter((item) => item.code === "missing-field");
  assert.deepEqual(fields.map((item) => item.field).sort(), ["arithmetic#1.operation", "arithmetic#1.right_operand"]);
  assert.equal(fields.every((item) => item.binding === "insert" && item.precise === true), true);
  assert.equal(fields.every((item) => item.message.includes("left_operand")), false);
  assert.equal(fields[0].range.start, fields[1].range.start);
  assert.equal(fields[0].range.end, fields[1].range.end);
  assert.equal(text.slice(fields[0].range.start, fields[0].range.end), ")");
  assert.equal(text.indexOf(")"), fields[0].range.start);
  assert.notEqual(text.lastIndexOf(")"), fields[0].range.start);
  assert.equal(checked.diagnostics.some((item) => item.field?.startsWith("constant#")), false);
  const painted = paintConfiguration(text, fields);
  assert.equal(painted.filter((part) => part.className.split(" ").includes("err")).map((part) => part.text).join(""), ")");
  assert.equal(painted.some((part) => part.className.includes("err-point")), false);
  assert.equal(painted.some((part) => part.className.split(" ").includes("err") && part.text.includes("constant: 20")), false);
});

test("пропуск ведёт к ) своего вызова, а не к последней скобке документа", () => {
  const text = `arithmetic adder = new Arithmetic({ left_operand: { constant: 1 } })
Decider({ conditions: [{ left_operand: { constant: 1 } }] })
Arithmetic({ left_operand: { constant: 1 } }`;
  const checked = checkConfiguration(text);
  const named = checked.diagnostics.filter((item) => item.field?.startsWith("adder."));
  const nested = checked.diagnostics.filter((item) => item.code === "missing-field" && item.field?.includes("conditions"));
  const operand = checked.diagnostics.find((item) => item.field === "decider#1.conditions.0.left_operand");
  assert.ok(named.length >= 2);
  assert.equal(named.every((item) => item.range.start === named[0].range.start && text.slice(item.range.start, item.range.end) === ")"), true);
  assert.equal(text.slice(0, named[0].range.start).includes("Decider"), false);
  assert.ok(nested.length >= 2);
  assert.equal(nested.every((item) => item.range.start === nested[0].range.start && text.slice(item.range.start, item.range.end) === ")"), true);
  assert.ok(nested[0].range.start > named[0].range.start);
  assert.equal(text.slice(operand.range.start, operand.range.end).includes("constant"), true);
  assert.notEqual(operand.range.start, nested[0].range.start);
  assert.equal(checked.diagnostics.some((item) => item.code === "missing-field" && item.field?.startsWith("arithmetic#")), false);
  assert.ok(checked.diagnostics.some((item) => item.code === "unclosed"));
  const value = checkConfiguration("Arithmetic({ left_operand: { constant: 1.5 }, right_operand: { constant: 1 }, operation: Arithmetic.Operation.SUM, return: Signal.Signals.signal_A })");
  const fraction = value.diagnostics.find((item) => item.code === "invalid-constant");
  assert.equal(fraction.precise, true);
  assert.equal("Arithmetic({ left_operand: { constant: 1.5 }, right_operand: { constant: 1 }, operation: Arithmetic.Operation.SUM, return: Signal.Signals.signal_A })".slice(fraction.range.start, fraction.range.end), "1.5");
});

test("пустые комбинаторы отмечают своё поле, общая ошибка блока — заголовок", () => {
  const decider = checkConfiguration("Decider({})").diagnostics.find((item) => item.field === "decider#1.conditions");
  const constant = checkConfiguration("Constant({})").diagnostics.find((item) => item.field === "constant#1.enabled");
  const selector = checkConfiguration("Selector({})").diagnostics.find((item) => item.field === "selector#1.operation");
  assert.match(decider.message, /conditions/);
  assert.match(constant.message, /enabled/);
  assert.match(selector.message, /operation/);
  assert.equal([decider, constant, selector].every((item) => item.binding === "insert" && item.precise === true), true);
  assert.equal(["Decider({})", "Constant({})", "Selector({})"].every((sample, index) => sample.slice([decider, constant, selector][index].range.start, [decider, constant, selector][index].range.end) === ")"), true);
  const shared = checkConfiguration("Selector({ operation: Selector.Operation.SELECT })").diagnostics.filter((item) => item.code === "missing-field");
  assert.ok(shared.length >= 2);
  assert.equal(shared.every((item) => item.range.start === shared[0].range.start && item.range.end === shared[0].range.end), true);
  const select = checkConfiguration("Selector({ operation: Selector.Operation.SELECT })").diagnostics
    .filter((item) => item.code === "missing-field")
    .map((item) => item.field);
  assert.deepEqual(select.sort(), ["selector#1.compare", "selector#1.index", "selector#1.sort"]);
  const stack = checkConfiguration("Selector({ operation: Selector.Operation.STACK_SIZE })");
  assert.equal(stack.diagnostics.some((item) => item.code === "missing-field"), false);

  const text = "Decider({ conditions: [] })";
  const block = checkConfiguration(text).diagnostics.find((item) => item.code === "invalid-conditions");
  assert.equal(block.binding, "block");
  assert.equal(block.precise, false);
  assert.equal(text.slice(block.links[0].start, block.links[0].end), "Decider");
  const presented = presentDiagnostic(block, text);
  assert.equal(presented.jumpLabel, "К блоку");
  assert.equal(presented.range.start, block.range.start);
  const painted = paintConfiguration(text, [block]);
  assert.equal(painted.some((part) => part.text === "Decider" && part.className.includes("err-related")), true);
  assert.equal(painted.some((part) => part.className.split(" ").includes("err")), false);
});

test("прежнее объявление wire остаётся в тексте и не исполняет соседнее устройство", () => {
  const text = `wire red_main { label: "шины" }
Constant({ enabled: true, red_output: red_main, signals: [{ signal: ${chest}, constant: 1 }] })`;
  const checked = checkConfiguration(text);
  const item = checked.diagnostics.find((entry) => entry.code === "removed-wire");
  assert.equal(text.slice(item.range.start, item.range.end).startsWith("wire red_main"), true);
  assert.match(item.message, /Объявление wire удалено/);
  assert.match(item.message, /red_output: red_main/);
  assert.equal(item.message.includes("label"), false);
  assert.equal(checked.model, null);
  assert.equal(checked.prepared.length, 0);
  const presented = presentDiagnostic(item, text);
  assert.match(presented.sentence, /подключением порта/);
  assert.equal(presented.sentence.includes("Объявите сеть"), false);
});

const signal = "Signal.Signals.signal_A";

function selectorText(body) {
  return `Selector({ ${body} })`;
}

function mentions(text, name, profile = "base") {
  return checkConfiguration(text, profile).diagnostics.some((item) => item.field?.endsWith(`.${name}`));
}

test("комментарий, строка и вложенный объект не задают режим Selector", () => {
  const plain = selectorText(`operation: Selector.Operation.COUNT, signal: ${signal}`);
  const positions = [
    selectorText(`/* Selector.Operation.SELECT */ operation: Selector.Operation.COUNT, signal: ${signal}`),
    selectorText(`operation: /* Selector.Operation.SELECT */ Selector.Operation.COUNT, signal: ${signal}`),
    selectorText(`operation: Selector./* Selector.Operation.SELECT */Operation.COUNT, signal: ${signal}`),
    selectorText(`operation: Selector.Operation.COUNT, /* Selector.Operation.SELECT */ signal: ${signal}`),
    selectorText(`operation: Selector.Operation.COUNT, signal: ${signal} /* Selector.Operation.SELECT */`),
    `/* Selector.Operation.SELECT */\n${plain}`,
  ];
  const clean = checkConfiguration(plain);
  assert.equal(clean.diagnostics.length, 0);
  assert.ok(clean.model);
  for (const text of positions) {
    const checked = checkConfiguration(text);
    assert.equal(checked.diagnostics.length, 0, text);
    assert.ok(checked.model);
    assert.equal(checked.prepared.length, 1);
    assert.equal(checked.prepared[0].device.usesRandom(), false);
    assert.equal(checked.prepared[0].device.usesClock(), false);
  }
  assert.equal(mentions(selectorText("/* Selector.Operation.SELECT */ operation: Selector.Operation.COUNT"), "signal"), true);
  assert.equal(mentions(selectorText("/* Selector.Operation.SELECT */ operation: Selector.Operation.COUNT"), "sort"), false);
  assert.equal(mentions(selectorText("operation: Selector./* Selector.Operation.SELECT */Operation.COUNT"), "signal"), true);
  assert.equal(mentions(selectorText("operation: Selector.Operation.SELECT"), "sort"), true);
  assert.equal(mentions(selectorText("operation: Selector.Operation.SELECT"), "signal"), false);

  const quoted = selectorText(`operation: "Selector.Operation.SELECT", signal: ${signal}`);
  assert.equal(checkConfiguration(quoted).diagnostics.some((item) => item.code === "invalid-operation"), true);
  assert.equal(mentions(quoted, "sort"), false);
  assert.equal(mentions(quoted, "index"), false);
  assert.equal(mentions(quoted, "compare"), false);

  const nested = selectorText(`index: { note: "Selector.Operation.SELECT" }, operation: Selector.Operation.COUNT, signal: ${signal}`);
  const nestedCheck = checkConfiguration(nested);
  assert.equal(nestedCheck.diagnostics.some((item) => item.code === "invalid-selector-config"), true);
  assert.equal(mentions(nested, "sort"), false);
  assert.equal(mentions(nested, "compare"), false);

  const inside = selectorText(`index: { /* Selector.Operation.COUNT */ constant: 0 }, operation: Selector.Operation.SELECT, sort: Selector.Sort.DESC, compare: Selector.Compare.EQ`);
  assert.equal(checkConfiguration(inside).diagnostics.length, 0);
});

test("смена operation меняет обязательные поля, TIME требует один выход", () => {
  assert.equal(mentions(selectorText("operation: Selector.Operation.COUNT"), "signal"), true);
  assert.equal(mentions(selectorText("operation: Selector.Operation.COUNT"), "sort"), false);
  assert.equal(mentions(selectorText("operation: Selector.Operation.SELECT"), "sort"), true);
  assert.equal(mentions(selectorText("operation: Selector.Operation.SELECT"), "index"), true);
  assert.equal(mentions(selectorText("operation: Selector.Operation.SELECT"), "compare"), true);
  assert.equal(mentions(selectorText("operation: Selector.Operation.SELECT"), "signal"), false);
  assert.equal(checkConfiguration(selectorText("operation: Selector.Operation.STACK_SIZE")).diagnostics.length, 0);
  const time = checkConfiguration(selectorText("operation: Selector.Operation.TIME"));
  assert.equal(time.diagnostics.some((item) => item.code === "missing-output"), true);
  assert.equal(time.diagnostics.some((item) => item.code === "missing-field"), false);
  const partial = checkConfiguration(selectorText(`operation: Selector.Operation.TIME, game_tick: ${signal}, day_tick: null, day_length: null`));
  assert.equal(partial.diagnostics.length, 0);
  assert.equal(partial.prepared[0].device.usesClock(), true);

  for (const mode of SELECTOR_MODES) {
    for (const name of mode.fields) assert.equal(DEVICE_FIELDS.Selector.includes(name), true, name);
    const profile = mode.name.startsWith("quality") ? "space-age" : "base";
    const body = modeBody(mode);
    const partial = checkConfiguration(selectorText(body.partial), profile);
    if (mode.anyOf) {
      assert.equal(partial.diagnostics.some((item) => item.code === "missing-output"), true, mode.token);
      assert.equal(partial.diagnostics.some((item) => item.code === "missing-field"), false, mode.token);
    } else {
      for (const name of body.missing) {
        assert.equal(partial.diagnostics.some((item) => item.field?.endsWith(`.${name}`)), true, `${mode.token} ${name}`);
      }
      assert.equal(partial.diagnostics.some((item) => item.code === "missing-output"), false, mode.token);
    }
    const ready = checkConfiguration(selectorText(body.ready), profile);
    assert.equal(ready.diagnostics.some((item) => item.code === "missing-field" || item.code === "missing-output"), false, mode.token);
    assert.equal(ready.prepared.length, 1, mode.token);
  }
});

function modeBody(mode) {
  const values = {
    sort: "Selector.Sort.DESC",
    index: "{ constant: 0 }",
    compare: "Selector.Compare.EQ",
    signal,
    interval: "1",
    quality: "Quality.NORMAL",
    source: "Quality.RARE",
    destination: signal,
    highest: "true",
    game_tick: signal,
    day_tick: "null",
    day_length: "null",
  };
  const readyFields = mode.anyOf ? [mode.anyOf[0]] : mode.fields;
  const ready = [`operation: Selector.Operation.${mode.token}`, ...readyFields.map((name) => `${name}: ${values[name]}`)].join(", ");
  return {
    partial: `operation: Selector.Operation.${mode.token}`,
    ready,
    missing: mode.anyOf ? [] : [...mode.required].sort(),
  };
}
