import assert from "node:assert/strict";
import test from "node:test";
import { createConfigurationEditor } from "../../../src/config-editor.js";
import { completionContext, structuralInsertion } from "../../../src/config-completion.js";
import { formatConfiguration } from "../../../src/config-format.js";
import { editSite, planStructuralInput } from "../../../src/config-structure.js";

function place(source) {
  const offset = source.indexOf("|");
  assert.notEqual(offset, -1);
  return { text: source.replace("|", ""), offset };
}

function show(text, caret) {
  return text.slice(0, caret) + "|" + text.slice(caret);
}

function type(source, data, pairs = [], inputType = "insertText") {
  const { text, offset } = place(source);
  return planStructuralInput(text, {
    inputType,
    data,
    start: offset,
    end: offset,
  }, pairs);
}

function typed(source, data, pairs, inputType) {
  const plan = type(source, data, pairs, inputType);
  assert.ok(plan, data);
  return { shown: show(plan.text, plan.caret), plan };
}

test("скобки ставятся парой, уже стоящая закрывающая не дублируется", () => {
  assert.equal(typed("Arithmetic(|", "{").shown, "Arithmetic({|}");
  assert.equal(typed("call|", "(").shown, "call(|)");
  assert.equal(typed("signals: |", "[").shown, "signals: [|]");
  assert.equal(type("Arithmetic(|)", "("), null);
  assert.equal(type("label: \"|\"", "{"), null);
  assert.equal(type("// {|", "{"), null);
  assert.equal(type("left|", "{", [], "insertFromPaste"), null);
  assert.equal(type("left|", "[{"), null);
  assert.equal(planStructuralInput("left", {
    inputType: "insertText",
    data: "{",
    start: 4,
    end: 4,
    composing: true,
  }), null);
});

test("закрывающая автоскобка пропускается, пустая пара удаляется Backspace", () => {
  const opened = type("left|", "{");
  assert.equal(show(opened.text, opened.caret), "left{|}");
  const skipped = planStructuralInput(opened.text, {
    inputType: "insertText",
    data: "}",
    start: opened.caret,
    end: opened.caret,
  }, opened.pairs);
  assert.equal(skipped.text, opened.text);
  assert.equal(skipped.caret, opened.caret + 1);
  assert.equal(skipped.pairs.length, 0);

  const filled = "left{a|}";
  const pairs = [{ open: filled.indexOf("{"), close: filled.indexOf("}") }];
  assert.equal(planStructuralInput(filled, {
    inputType: "deleteContentBackward",
    start: filled.indexOf("}"),
    end: filled.indexOf("}"),
  }, pairs), null);

  const empty = "left{|}".replace("|", "");
  const emptyPairs = [{ open: empty.indexOf("{"), close: empty.indexOf("}") }];
  const removed = planStructuralInput(empty, {
    inputType: "deleteContentBackward",
    start: empty.indexOf("}"),
    end: empty.indexOf("}"),
  }, emptyPairs);
  assert.equal(removed.text, "left");
  assert.equal(removed.caret, 4);
});

test("двоеточие и подсказка ставят заготовку объекта, массива и массива объектов", () => {
  assert.equal(
    typed("Arithmetic({\n\tleft_operand|\n})", ":").shown,
    "Arithmetic({\n\tleft_operand: {|},\n})",
  );
  assert.equal(type("Arithmetic({\n\tleft_operand: {|}\n})", ":"), null);
  assert.equal(type("Arithmetic({\n\tred_input|\n})", ":"), null);

  const marked = (source, choice) => {
    const { text, offset } = place(source);
    const context = completionContext(text, offset);
    const edit = structuralInsertion(text, context, choice);
    assert.ok(edit);
    const next = text.slice(0, edit.range.start) + edit.text + text.slice(edit.range.end);
    return { shown: show(next, edit.caret), edit, text: next };
  };
  const operand = marked("Arithmetic({\n\tleft_op|\n})", { kind: "key", name: "left_operand" });
  assert.equal(operand.shown, "Arithmetic({\n\tleft_operand: {|},\n})");
  assert.equal(operand.edit.pairs.length, 1);

  const signals = marked("Constant({\n\tsignals|\n})", { kind: "key", name: "signals" });
  assert.equal(signals.shown, "Constant({\n\tsignals: [{|}],\n})");
  assert.equal(signals.edit.pairs.length, 2);

  const plain = marked("new Storage({\n\tcontents|\n})", { kind: "key", name: "contents" });
  assert.equal(plain.shown, "new Storage({\n\tcontents: [{|}],\n})");

  const scalar = marked("Arithmetic({\n\tred_in|\n})", { kind: "key", name: "red_input" });
  assert.equal(scalar.shown, "Arithmetic({\n\tred_input: |,\n})");
  assert.deepEqual(scalar.edit.pairs, []);
});

test("однострочный объект не раскрывается, исчерпанный набор полей закрывается", () => {
  const { text, offset } = place("Arithmetic({\n\tleft_operand: { red: tru| }\n})");
  const context = completionContext(text, offset);
  const edit = structuralInsertion(text, context, { kind: "boolean", name: "true" });
  const next = text.slice(0, edit.range.start) + edit.text + text.slice(edit.range.end);
  assert.equal(show(next, edit.caret), "Arithmetic({\n\tleft_operand: { red: true, |}\n})");
  assert.equal(edit.reopen, true);

  const done = place("Arithmetic({\n\tleft_operand: {\n\t\tred: true,\n\t\tgreen: false,\n\t\tsignal: Signal.Signals.signal_| \n\t}\n})");
  const doneContext = completionContext(done.text, done.offset);
  const closed = structuralInsertion(done.text, doneContext, {
    kind: "signal",
    name: "Signal.Signals.signal_A",
    leaf: true,
  });
  const closedText = done.text.slice(0, closed.range.start) + closed.text + done.text.slice(closed.range.end);
  assert.equal(closed.reopen, false);
  assert.equal(closedText[closed.caret - 1], "}");
  assert.equal(closedText.slice(closed.range.start, closed.caret).includes(",\n"), false);

  const stayed = place(`Arithmetic({
	left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
	right_operand: { constant: 1 },
	operation: Arithmetic.Operation.SU|
})`);
  const stayContext = completionContext(stayed.text, stayed.offset);
  const kept = structuralInsertion(stayed.text, stayContext, {
    kind: "operation",
    name: "Arithmetic.Operation.SUM",
    leaf: true,
  });
  const keptText = stayed.text.slice(0, kept.range.start) + kept.text + stayed.text.slice(kept.range.end);
  assert.equal(kept.reopen, false);
  assert.equal(keptText.includes("SUM,\n"), false);
  assert.equal(show(keptText, kept.caret).includes("SUM|"), true);
});

test("Enter ставит запятую и отступ и не трогает строку, комментарий и незавершённое значение", () => {
  assert.equal(
    typed("Arithmetic({\n\tred_input: null|\n})", null, [], "insertLineBreak").shown,
    "Arithmetic({\n\tred_input: null,\n\t|\n})",
  );
  assert.equal(
    typed("Arithmetic({\n\tred_input: null,|\n})", null, [], "insertLineBreak").shown,
    "Arithmetic({\n\tred_input: null,\n\t|\n})",
  );
  assert.equal(typed("{ red: true| }", null, [], "insertLineBreak").shown, "{ red: true,\n\t|\n}");
  assert.equal(type("label: \"ab|c\"", null, [], "insertLineBreak"), null);
  assert.equal(type("// note|", null, [], "insertLineBreak"), null);
  assert.equal(type("Arithmetic({\n\tred_input: nu|ll\n})", null, [], "insertLineBreak"), null);
  assert.equal(type("Arithmetic({\n\tred_input: |\n})", null, [], "insertLineBreak"), null);
  assert.equal(type("Arithmetic({\n\treturn: Signal.|\n})", null, [], "insertLineBreak"), null);
  assert.equal(typed("Arithmetic({\n\t|", null, [], "insertLineBreak").shown, "Arithmetic({\n\t\n\t|");
});

test("Enter внутри объекта массива правит объект, после элемента создаёт следующий", () => {
  const inside = typed("Decider({\n\twhen_true: [{ signal: Signal.Signals.signal_A, constant: 1| }]\n})", null, [], "insertLineBreak");
  assert.equal(inside.shown.includes("constant: 1,\n"), true);
  assert.equal(inside.shown.includes("[{"), true);
  assert.equal((inside.shown.match(/\{/g) ?? []).length, 2);

  const next = typed(
    "Decider({\n\twhen_true: [{ signal: Signal.Signals.signal_A, constant: 1 }|]\n})",
    null,
    [],
    "insertLineBreak",
  );
  assert.match(next.shown, /when_true: \[\n\t\t\{ signal: Signal\.Signals\.signal_A, constant: 1 \},\n\t\t\{\|\}\n\t\]/);
  assert.equal(next.plan.pairs.length, 1);

  const numbers = typed("Train({\n\troute: [1|]\n})", null, [], "insertLineBreak");
  assert.equal(numbers.shown.includes("{}"), false);
  assert.equal(numbers.shown.includes(",\n"), true);
});

test("Enter и пара скобок — одна отмена и один повтор с кареткой", () => {
  const original = "Arithmetic({\n\tred_input: null\n})";
  const editor = createConfigurationEditor({ text: original });
  const caret = original.indexOf("null") + "null".length;
  const plan = planStructuralInput(original, {
    inputType: "insertLineBreak",
    start: caret,
    end: caret,
  });
  editor.replace(plan.text, {
    before: { start: caret, end: caret },
    after: { start: plan.caret, end: plan.caret },
  });
  const undone = editor.undo();
  assert.equal(editor.text, original);
  assert.deepEqual(undone.cursor, { start: caret, end: caret });
  const redone = editor.redo();
  assert.equal(editor.text, plan.text);
  assert.equal(redone.cursor.start, plan.caret);

  const paired = createConfigurationEditor({ text: "Arithmetic({\n\t\n})" });
  const at = "Arithmetic({\n\t".length;
  const braces = planStructuralInput(paired.text, { inputType: "insertText", data: "{", start: at, end: at });
  paired.replace(braces.text, { before: { start: at, end: at }, after: { start: braces.caret, end: braces.caret }, pairs: braces.pairs });
  assert.equal(paired.text, "Arithmetic({\n\t{}\n})");
  paired.undo();
  assert.equal(paired.text, "Arithmetic({\n\t\n})");
  const again = paired.redo();
  assert.equal(again.cursor.start, braces.caret);
  assert.equal(again.pairs.length, 1);
  const cleared = planStructuralInput(paired.text, {
    inputType: "deleteContentBackward",
    start: again.cursor.start,
    end: again.cursor.start,
  }, again.pairs);
  assert.equal(cleared.text, "Arithmetic({\n\t\n})");
});

test("временная запятая Enter снимается форматированием", () => {
  const { text, offset } = place("Arithmetic({\n\tred_input: null|\n})");
  const plan = planStructuralInput(text, { inputType: "insertLineBreak", start: offset, end: offset });
  const formatted = formatConfiguration(plan.text, { start: plan.caret, end: plan.caret });
  assert.equal(formatted.text.includes("null,\n"), false);
  assert.match(formatted.text, /red_input: null\n/);
});

test("Enter после операнда продолжает внешний объект одной строкой", () => {
  const source = `Arithmetic({
  red_input: red_1,
  red_output: red_1,
  left_operand: { constant: 20 }|
})`;
  const { shown } = typed(source, null, [], "insertLineBreak");
  assert.equal(shown, `Arithmetic({
  red_input: red_1,
  red_output: red_1,
  left_operand: { constant: 20 },
  |
})`);
  assert.equal(shown.includes("\n\n"), false);
  const { text, offset } = place(shown);
  const context = completionContext(text, offset);
  assert.equal(context.suggest, true);
  assert.equal(context.kind, "key");
  assert.equal(context.owner, "Arithmetic");
  assert.equal(context.keys.includes("right_operand"), true);
  assert.equal(context.keys.includes("constant"), false);
});

test("Enter после запятой остаётся в том же элементе массива", () => {
  const { shown } = typed(
    "Constant({ enabled: false, signals: [{signal: Signal.Logistic.wooden_chest,|}] })",
    null,
    [],
    "insertLineBreak",
  );
  assert.match(shown, /wooden_chest,\n\t\|/);
  assert.equal((shown.match(/\{/g) ?? []).length, 2);
  const { text, offset } = place(shown);
  const context = completionContext(text, offset);
  assert.deepEqual(context.keys, ["constant"]);
  assert.equal(context.suggest, true);
});

test("повторная запятая не дублирует разделитель", () => {
  const source = "Constant({ enabled: false, signals: [{signal: Signal.Logistic.wooden_chest,|}] })";
  const { text, offset } = place(source);
  const again = planStructuralInput(text, { inputType: "insertText", data: ",", start: offset, end: offset });
  assert.equal(again.text, text);
  assert.equal(again.caret, offset);
  const before = text.indexOf(",");
  const held = planStructuralInput(text, { inputType: "insertText", data: ",", start: before, end: before });
  assert.equal(held.text, text);
});

test("структурный ввод Selector читает operation своего поля", () => {
  function remainder(source) {
    const { text, offset } = place(source);
    const site = editSite(text, offset);
    assert.equal(site.owner, "Selector");
    return site;
  }
  const count = remainder("Selector({\n\t/* Selector.Operation.SELECT */\n\toperation: Selector.Operation.COUNT,\n\t|})");
  const plain = remainder("Selector({\n\toperation: Selector.Operation.COUNT,\n\t|})");
  assert.deepEqual(count.remaining, plain.remaining);
  assert.equal(count.remaining.includes("signal"), true);
  assert.equal(count.remaining.includes("sort"), false);
  assert.deepEqual(count.required, ["signal"]);

  const select = remainder("Selector({\n\toperation: Selector.Operation.SELECT,\n\t|})");
  assert.deepEqual(select.required, ["sort", "index", "compare"]);
  assert.equal(select.remaining.includes("signal"), false);

  const time = remainder("Selector({\n\toperation: Selector.Operation.TIME,\n\t|})");
  assert.deepEqual(time.anyOf, ["game_tick", "day_tick", "day_length"]);
  assert.deepEqual(time.required, []);
  assert.equal(time.continuation, "continue");

  const open = remainder("Selector({\n\toperation: Selector.Operation,\n\t|})");
  assert.equal(open.remaining.includes("sort"), true);
  assert.equal(open.remaining.includes("signal"), true);
  assert.equal(open.remaining.includes("game_tick"), true);
  assert.equal(open.continuation, "stay");
});
