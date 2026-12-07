import assert from "node:assert/strict";
import test from "node:test";
import { completionContext, structuralInsertion } from "../../../src/config-completion.js";
import { createConfigurationEditor } from "../../../src/config-editor.js";
import { eventCompletion } from "../../../src/event-complete.js";

const chest = "Signal.Logistic.wooden_chest";

function at(text, marker = "|") {
  const offset = text.indexOf(marker);
  assert.notEqual(offset, -1);
  return { text: text.replace(marker, ""), offset };
}

function listed(text, marker = "|") {
  const place = at(text, marker);
  const editor = createConfigurationEditor({ text: place.text });
  const before = editor.index().networks.map((item) => item.id);
  const result = editor.suggestions({ offset: place.offset, revision: editor.revision });
  assert.equal(result.applied, true);
  assert.deepEqual(editor.index().networks.map((item) => item.id), before);
  return { editor, ...place, ...result };
}

test("незаконченный набор открывает тип, сеть, сигнал и операцию", () => {
  const types = listed("Arith|");
  assert.equal(types.context.kind, "type");
  assert.equal(types.items.some((item) => item.name === "Arithmetic"), true);
  assert.equal(types.items.some((item) => item.name === "Decider"), false);

  const network = listed("Arithmetic({\n  red_input: red_|\n");
  assert.equal(network.context.kind, "network");
  assert.equal(network.context.color, "red");
  assert.equal(network.items[0].name, "red_new");
  assert.equal(network.items.some((item) => item.kind === "create"), false);
  assert.equal(network.items.some((item) => item.name.startsWith("green_")), false);

  const loose = listed("red_input: red_|");
  assert.equal(loose.context.color, "red");
  assert.equal(loose.items.some((item) => item.name.startsWith("green_")), false);

  const signal = listed("Arithmetic({\n  left_operand: { signal: Signal.Logistic.wood|\n");
  assert.equal(signal.context.kind, "signal");
  assert.equal(signal.items.some((item) => item.name === chest), true);
  assert.equal(signal.items.some((item) => item.name.includes("signal_everything")), false);

  const operation = listed("Arithmetic({\n  operation: Arithmetic.Operation.|\n");
  assert.equal(operation.context.kind, "operation");
  assert.equal(operation.items.length > 0, true);
  assert.equal(operation.items.every((item) => item.name.startsWith("Arithmetic.Operation.")), true);
  assert.equal(operation.items.some((item) => item.name.startsWith("Decider.")), false);
});

test("ключи, вложенный операнд и чужая операция зависят от места", () => {
  const keys = listed("Arithmetic({\n  lef|\n})");
  assert.equal(keys.context.kind, "key");
  assert.deepEqual(keys.items.map((item) => item.name), ["left_operand"]);

  const operand = listed("Arithmetic({\n  left_operand: { si|\n})");
  assert.equal(operand.items.some((item) => item.name === "signal"), true);
  assert.equal(operand.items.some((item) => item.name === "when_true"), false);

  const constant = listed("Arithmetic({\n  left_operand: { constant: 1, si|\n})");
  assert.equal(constant.items.some((item) => item.name === "signal"), false);

  const foreign = listed("Arithmetic({\n  operation: Decider.Operation.|\n})");
  assert.equal(foreign.items.length, 0);

  const meta = listed("Decider({\n  conditions: [{ right_operand: { signal: Signal.Meta.|\n}]})");
  assert.equal(meta.items.some((item) => item.kind === "signal" && item.name.includes("signal_")), false);

  const each = listed("Arithmetic({\n  left_operand: { signal: Signal.Meta.|\n})");
  assert.deepEqual(each.items.map((item) => item.name), ["Signal.Meta.signal_each"]);
});

test("диапазон не захватывает середину строки, выделение, комментарий и длинную строку", () => {
  const line = "Arithmetic({ red_input: red_Z, green_output: green_1 })";
  const offset = line.indexOf("red_Z") + "red_Z".length;
  const editor = createConfigurationEditor({ text: line });
  const found = editor.suggestions({ offset });
  assert.equal(found.context.range.start, line.indexOf("red_Z"));
  assert.equal(found.context.range.end, line.indexOf("red_Z") + "red_Z".length);
  const applied = editor.applySuggestion({
    revision: found.revision,
    kind: "network",
    choice: "new",
    color: "red",
    name: "red_new",
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: offset,
    selectionEnd: offset,
  });
  assert.equal(applied.applied, true);
  assert.match(editor.text, /red_input: red_\d+/);
  assert.match(editor.text, /green_output: green_1/);
  assert.equal(editor.text.split("green_output").length, 2);
  assert.equal(editor.text.includes("red_new"), false);
  assert.equal(editor.undo().applied, true);
  assert.equal(editor.text, line);
  assert.equal(editor.index().networks.some((item) => item.name === applied.text), false);

  const selected = editor.suggestions({
    offset: line.indexOf("red_Z"),
    selectionEnd: line.indexOf("red_Z") + "red_Z".length,
  });
  assert.equal(selected.context.slice, "red_Z");
  assert.equal(line.slice(0, selected.context.range.start).endsWith("red_input: "), true);

  const comment = completionContext("// Arith", "// Arith".length);
  assert.equal(comment.kind, "none");
  const block = completionContext("/* Signal.Logistic.wood */", 8);
  assert.equal(block.kind, "none");

  const long = `${" ".repeat(400)}Signal.Logistic.wood`;
  const tail = completionContext(long, long.length);
  assert.equal(tail.kind, "signal");
  assert.equal(tail.query, "Signal.Logistic.wood");
  assert.equal(long.slice(0, tail.range.start), " ".repeat(400));
});

test("MRU меняется после подтверждения, просмотр меню порядок не двигает", () => {
  const editor = createConfigurationEditor({ text: "Arithmetic({ return: Signal.Logistic.w })" });
  const offset = editor.text.indexOf("Signal.Logistic.w") + "Signal.Logistic.w".length;
  const first = editor.suggestions({ offset });
  const again = editor.suggestions({ offset });
  assert.deepEqual(again.items.map((item) => item.name), first.items.map((item) => item.name));
  const choice = first.items.find((item) => item.name === chest);
  assert.ok(choice);
  const applied = editor.applySuggestion({
    kind: "signal",
    choice: "item",
    name: chest,
    range: first.context.range,
    anchor: first.anchor,
    selectionStart: offset,
    selectionEnd: offset,
    revision: first.revision,
    use: `signal:${chest}`,
  });
  assert.equal(applied.applied, true);
  const ordered = editor.suggestions({ kind: "signal", role: "channel", query: "Signal.Logistic." });
  assert.equal(ordered.items[0].name, chest);
});

test("устаревшие revision, диапазон и курсор не создают сеть", () => {
  const text = "Arithmetic({\n  red_input: red_\n})";
  const editor = createConfigurationEditor({ text });
  const offset = text.indexOf("red_") + "red_".length;
  const found = editor.suggestions({ offset });
  const names = () => editor.index().networks.map((item) => item.name);
  const before = names();
  editor.replace(`${text}\n`);
  assert.equal(editor.suggestions({ offset, revision: found.revision }).applied, false);
  assert.equal(editor.applySuggestion({
    revision: found.revision,
    kind: "network",
    choice: "new",
    color: "red",
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: offset,
    selectionEnd: offset,
  }).applied, false);
  assert.deepEqual(names(), before);

  const fresh = createConfigurationEditor({ text });
  const open = fresh.suggestions({ offset });
  const moved = fresh.applySuggestion({
    revision: open.revision,
    kind: "network",
    choice: "new",
    color: "red",
    range: open.context.range,
    anchor: open.anchor,
    selectionStart: 0,
    selectionEnd: 0,
  });
  assert.equal(moved.applied, false);
  assert.equal(moved.reason, "stale");
  assert.deepEqual(namesOf(fresh), before);

  const rejected = fresh.applySuggestion({
    kind: "signal",
    choice: "new",
    name: "Signal.Meta._new",
    range: { start: 0, end: 0 },
  });
  assert.equal(rejected.applied, false);
  assert.equal(rejected.reason, "catalog");
});

test("сценарий подсказывает API и не переносит грамматику конфигурации", () => {
  const call = eventCompletion("this.sen", "this.sen".length);
  assert.equal(call.items.some((item) => item.name === "this.send"), true);
  assert.equal(call.items.some((item) => item.name === "this.pulse"), false);
  assert.equal(call.items.some((item) => item.name === "Arithmetic"), false);
  const dot = eventCompletion("this.", "this.".length);
  assert.equal(dot.items.some((item) => item.name === "this.send"), true);
  assert.equal(dot.items.some((item) => item.name === "this.setOutput"), false);
  assert.equal(dot.items.some((item) => item.name.includes("red_input")), false);
  const comment = eventCompletion("// this.set", "// this.set".length);
  assert.equal(comment.context.kind, "none");
  assert.equal(comment.items.length, 0);
  const word = eventCompletion("  sen", "  sen".length);
  assert.equal(word.context.slice, "sen");
  assert.equal(word.items.some((item) => item.name === "this.send"), true);
  assert.equal(word.items.some((item) => item.name === "this.setOutput"), false);
});

test("после точки подпись — следующий сегмент, вставка достраивает путь", () => {
  const text = "return: Signal.";
  const editor = createConfigurationEditor({ text });
  const found = editor.suggestions({ offset: text.length });
  assert.equal(found.context.kind, "signal");
  assert.equal(found.context.pathPrefix, "Signal.");
  assert.equal(found.context.pathSegment, "");
  const group = found.items.find((item) => item.caption === "Logistic");
  assert.equal(group.value, "Signal.Logistic");
  assert.equal(group.name, "Signal.Logistic");
  assert.equal(found.items.every((item) => item.caption && !item.caption.includes(".")), true);
  assert.equal(found.items.some((item) => item.name === chest), false);
  const applied = editor.applySuggestion({
    revision: found.revision,
    kind: "signal",
    choice: "item",
    name: group.value,
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: text.length,
    selectionEnd: text.length,
  });
  assert.equal(applied.applied, true);
  assert.equal(editor.text, "return: Signal.Logistic.");

  const leafText = "return: Signal.Logistic.wood";
  const leaves = createConfigurationEditor({ text: leafText });
  const atLeaf = leaves.suggestions({ offset: leafText.length });
  assert.equal(atLeaf.context.pathPrefix, "Signal.Logistic.");
  assert.equal(atLeaf.context.pathSegment, "wood");
  const leaf = atLeaf.items.find((item) => item.value === chest);
  assert.equal(leaf.caption, "wooden_chest");
  const inserted = leaves.applySuggestion({
    revision: atLeaf.revision,
    kind: "signal",
    choice: "item",
    name: leaf.value,
    range: atLeaf.context.range,
    anchor: atLeaf.anchor,
    selectionStart: leafText.length,
    selectionEnd: leafText.length,
  });
  assert.equal(inserted.applied, true);
  assert.equal(leaves.text, `return: ${chest}`);
});

test("знаки операций заменяют Operation, режим Selector остаётся без знака", () => {
  const editor = createConfigurationEditor({ text: "" });
  const signs = (owner, group) => Object.fromEntries(
    editor.suggestions({ kind: "operation", owner, group, query: `${owner}.${group}.` }).items
      .map((item) => [item.caption, item.label]),
  );
  assert.deepEqual(signs("Arithmetic", "Operation"), {
    AND: "AND",
    DIV: "/",
    MOD: "%",
    MUL: "*",
    OR: "OR",
    POW: "^",
    SHL: "<<",
    SHR: ">>",
    SUB: "-",
    SUM: "+",
    XOR: "XOR",
  });
  assert.deepEqual(signs("Decider", "Operation"), {
    EQ: "=",
    GT: ">",
    GTE: ">=",
    LT: "<",
    LTE: "<=",
    NEQ: "!=",
  });
  assert.deepEqual(signs("Decider", "Logic"), { AND: "AND", OR: "OR" });
  assert.deepEqual(signs("Lamp", "Operation"), signs("Decider", "Operation"));
  assert.deepEqual(signs("Selector", "Compare"), signs("Decider", "Operation"));
  const modes = editor.suggestions({
    kind: "operation",
    owner: "Selector",
    group: "Operation",
    query: "Selector.Operation.",
  }).items;
  assert.equal(modes.length > 0, true);
  assert.equal(modes.every((item) => item.label === "" && item.value === `Selector.Operation.${item.caption}`), true);
  assert.equal(modes.some((item) => item.caption === "SELECT"), true);
  const sort = editor.suggestions({
    kind: "operation",
    owner: "Selector",
    group: "Sort",
    query: "Selector.Sort.",
  }).items;
  assert.deepEqual(sort.map((item) => [item.caption, item.label]), [["ASC", ""], ["DESC", ""]]);

  const loose = "Arithmetic({ operation: ";
  const opened = createConfigurationEditor({ text: loose }).suggestions({ offset: loose.length });
  assert.equal(opened.context.kind, "operation");
  assert.equal(opened.context.query, "");
  const sum = opened.items.find((item) => item.value === "Arithmetic.Operation.SUM");
  assert.equal(sum.caption, "SUM");
  assert.equal(sum.label, "+");
  assert.equal(opened.items.every((item) => item.label !== "Operation"), true);
});

test("строка и комментарий не получают путь, устаревший выбор не вставляет сигнал", () => {
  const quoted = completionContext("\"Signal.Logistic.\"", "\"Signal.Logistic.\"".length - 1);
  assert.equal(quoted.kind, "none");
  assert.equal(quoted.pathPrefix, "");
  const line = completionContext("// Signal.", "// Signal.".length);
  assert.equal(line.kind, "none");

  const text = "return: Signal.";
  const editor = createConfigurationEditor({ text });
  const found = editor.suggestions({ offset: text.length });
  editor.replace(`${text}\n`);
  const stale = editor.applySuggestion({
    revision: found.revision,
    kind: "signal",
    choice: "item",
    name: "Signal.Logistic",
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: text.length,
    selectionEnd: text.length,
  });
  assert.equal(stale.applied, false);
  assert.equal(editor.text, `${text}\n`);
});

test("класс, поле и законченное значение вставляются структурно", () => {
  const classes = [
    ["Arithmetic", "red_input"],
    ["Constant", "enabled"],
    ["Decider", "red_input"],
    ["Selector", "red_input"],
  ];
  for (const [name, field] of classes) {
    const prefix = name.slice(0, 4);
    const editor = createConfigurationEditor({ text: prefix });
    const applied = acceptAt(editor, prefix.length, { kind: "type", name });
    const scaffold = `${name}({\n\t\n})`;
    assert.equal(editor.text, scaffold);
    assert.equal(applied.cursor, `${name}({\n\t`.length);
    const fields = editor.suggestions({ offset: applied.cursor });
    assert.equal(fields.context.kind, "key");
    assert.equal(fields.context.query, "");
    assert.equal(fields.items.some((item) => item.name === field), true);
    if (name === "Arithmetic") {
      assert.deepEqual(fields.items.map((item) => item.name), [
        "red_input", "green_input", "red_output", "green_output",
        "left_operand", "right_operand", "operation", "return",
      ]);
    }
  }

  const legacy = createConfigurationEditor({ text: "new Event" });
  acceptAt(legacy, "new Event".length, { kind: "type", name: "EventCombinator" });
  assert.equal(legacy.text, "new EventCombinator({\n\t\n})");
  const group = createConfigurationEditor({ text: "new Constant" });
  acceptAt(group, "new Constant".length, { kind: "type", name: "Constant.Group" });
  assert.equal(group.text, "new Constant.Group({\n\t\n})");
});

test("поле, путь и вложенное значение не теряют пунктуацию", () => {
  const marked = (source, choice) => {
    const place = at(source);
    const context = completionContext(place.text, place.offset);
    const edit = structuralInsertion(place.text, context, choice);
    assert.ok(edit);
    const text = place.text.slice(0, edit.range.start) + edit.text + place.text.slice(edit.range.end);
    return text.slice(0, edit.caret) + "|" + text.slice(edit.caret);
  };
  assert.equal(
    marked("Arithmetic({\n\tred_in|\n})", { kind: "key", name: "red_input" }),
    "Arithmetic({\n\tred_input: |,\n})",
  );
  assert.equal(
    marked("Arithmetic({\n\tred_in|:\n})", { kind: "key", name: "red_input" }),
    "Arithmetic({\n\tred_input: |,\n})",
  );
  assert.equal(
    marked("Arithmetic({\n\tred_in|: ,\n})", { kind: "key", name: "red_input" }),
    "Arithmetic({\n\tred_input: |,\n})",
  );
  assert.equal(
    marked("Arithmetic({\n\tred_in|,\n})", { kind: "key", name: "red_input" }),
    "Arithmetic({\n\tred_input: |,\n})",
  );
  assert.equal(
    marked("Arithmetic({\n\tred_in|: red_1,\n})", { kind: "key", name: "red_input" }),
    "Arithmetic({\n\tred_input|: red_1,\n})",
  );
  assert.equal((marked("Arithmetic({\n\tred_in|: ,\n})", { kind: "key", name: "red_input" }).match(/:/g) ?? []).length, 1);
  assert.equal((marked("Arithmetic({\n\tred_in|: ,\n})", { kind: "key", name: "red_input" }).match(/,/g) ?? []).length, 1);

  const editor = createConfigurationEditor({ text: "Arithmetic({\n\treturn: Signal.\n})" });
  const midway = acceptAt(editor, editor.text.indexOf("Signal.") + "Signal.".length, {
    kind: "signal",
    name: "Signal.Logistic",
    leaf: false,
  });
  assert.equal(editor.text, "Arithmetic({\n\treturn: Signal.Logistic.\n})");
  assert.equal(editor.text[midway.cursor], "\n");
  const continued = editor.suggestions({ offset: midway.cursor });
  assert.equal(continued.context.kind, "signal");
  assert.equal(continued.items.some((item) => item.name === chest), true);
  assert.equal(continued.context.kind === "key", false);

  const leaf = acceptAt(editor, midway.cursor, { kind: "signal", name: chest, leaf: true });
  assert.equal(editor.text, "Arithmetic({\n\treturn: Signal.Logistic.wooden_chest,\n\t\n})");
  assert.equal(leaf.cursor, "Arithmetic({\n\treturn: Signal.Logistic.wooden_chest,\n\t".length);
  const rest = editor.suggestions({ offset: leaf.cursor });
  assert.equal(rest.context.kind, "key");
  assert.equal(rest.items.some((item) => item.name === "return"), false);
  assert.equal(rest.items.some((item) => item.name === "red_input"), true);

  const nested = createConfigurationEditor({ text: "Arithmetic({\n\tleft_operand: {\n\t\tred\n\t},\n})" });
  const key = acceptAt(nested, nested.text.indexOf("red") + "red".length, { kind: "key", name: "red" });
  assert.equal(nested.text, "Arithmetic({\n\tleft_operand: {\n\t\tred: ,\n\t},\n})");
  assert.equal(nested.text[key.cursor], ",");
  acceptAt(nested, key.cursor, { kind: "boolean", name: "true" });
  assert.equal(nested.text, "Arithmetic({\n\tleft_operand: {\n\t\tred: true,\n\t\t\n\t},\n})");
  const inside = nested.suggestions({ offset: nested.text.indexOf("true,\n") + "true,\n".length + 2 });
  assert.equal(inside.context.kind, "key");
  assert.equal(inside.items.some((item) => item.name === "green"), true);
  assert.equal(inside.items.some((item) => item.name === "signal"), true);
  assert.equal(inside.items.some((item) => item.name === "red"), false);
  assert.equal(inside.items.some((item) => item.name === "red_input"), false);
});

test("структурная вставка отменяется целиком и не применяет устаревший диапазон", () => {
  const editor = createConfigurationEditor({ text: "Arith" });
  const applied = acceptAt(editor, 5, { kind: "type", name: "Arithmetic" });
  const undone = editor.undo();
  assert.equal(undone.applied, true);
  assert.equal(editor.text, "Arith");
  assert.deepEqual(undone.cursor, { start: 5, end: 5 });
  const redone = editor.redo();
  assert.equal(editor.text, "Arithmetic({\n\t\n})");
  assert.deepEqual(redone.cursor, { start: applied.cursor, end: applied.cursor });

  const port = acceptAt(editor, applied.cursor, { kind: "key", name: "red_input" });
  assert.equal(editor.text, "Arithmetic({\n\tred_input: ,\n})");
  assert.equal(editor.text[port.cursor], ",");
  const networks = editor.suggestions({ offset: port.cursor });
  assert.equal(networks.context.kind, "network");
  assert.equal(networks.context.color, "red");
  const created = editor.applySuggestion({
    revision: networks.revision,
    kind: "network",
    choice: "new",
    color: "red",
    name: "red_new",
    range: networks.context.range,
    anchor: networks.anchor,
    selectionStart: port.cursor,
    selectionEnd: port.cursor,
  });
  assert.equal(created.applied, true);
  assert.match(created.text, /^red_\d+$/);
  assert.match(editor.text, /red_input: red_\d+,\n\t\n\}/);
  assert.equal(editor.text.includes("red_new"), false);
  const removed = editor.undo();
  assert.equal(editor.text, "Arithmetic({\n\tred_input: ,\n})");
  assert.deepEqual(removed.cursor, { start: port.cursor, end: port.cursor });
  assert.equal(editor.index().networks.some((item) => item.name === created.text), false);
  const restored = editor.redo();
  assert.match(editor.text, /red_input: red_\d+,\n\t\n\}/);
  assert.equal(restored.cursor.start, created.cursor);

  editor.replace("Arith");
  const found = editor.suggestions({ offset: 5 });
  editor.replace("Deci");
  const stale = editor.applySuggestion({
    revision: found.revision,
    kind: "type",
    choice: "item",
    name: "Arithmetic",
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: 5,
    selectionEnd: 5,
  });
  assert.equal(stale.applied, false);
  assert.equal(editor.text, "Deci");
});

function acceptAt(editor, offset, choice) {
  const found = editor.suggestions({ offset, selectionEnd: offset });
  const applied = editor.applySuggestion({
    revision: found.revision,
    kind: choice.kind,
    choice: "item",
    name: choice.name,
    leaf: choice.leaf,
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: offset,
    selectionEnd: offset,
  });
  assert.equal(applied.applied, true, choice.name);
  return { ...found, ...applied };
}

function namesOf(editor) {
  return editor.index().networks.map((item) => item.name);
}

test("префикс типа, сигнала и события не зависит от регистра", () => {
  for (const prefix of ["Ari", "ari", "ARI", "aRi", "aRiTh"]) {
    const editor = createConfigurationEditor({ text: prefix });
    const found = editor.suggestions({ offset: prefix.length });
    assert.equal(found.applied, true);
    assert.equal(found.context.kind, "type");
    assert.equal(editor.text, prefix);
    assert.equal(editor.index().devices.length, 0);
    const choice = found.items.find((item) => item.name === "Arithmetic");
    assert.equal(choice.insert, "Arithmetic");
    assert.equal(choice.display, "Arithmetic");
    const applied = editor.applySuggestion({
      revision: found.revision,
      kind: "type",
      choice: "item",
      name: choice.insert,
      range: found.context.range,
      anchor: found.anchor,
      selectionStart: prefix.length,
      selectionEnd: prefix.length,
    });
    assert.equal(applied.applied, true);
    assert.equal(editor.text, "Arithmetic({\n\t\n})");
    assert.equal(editor.text.indexOf("Arithmetic"), editor.text.lastIndexOf("Arithmetic"));
    assert.equal(editor.undo().applied, true);
    assert.equal(editor.text, prefix);
  }

  const beside = "ari({ green_output: green_1 })";
  const neighbor = createConfigurationEditor({ text: beside });
  const atType = neighbor.suggestions({ offset: "ari".length });
  neighbor.applySuggestion({
    revision: atType.revision,
    kind: "type",
    choice: "item",
    name: "Arithmetic",
    range: atType.context.range,
    anchor: atType.anchor,
    selectionStart: "ari".length,
    selectionEnd: "ari".length,
  });
  assert.equal(neighbor.text, "Arithmetic({ green_output: green_1 })");
  assert.equal((neighbor.text.match(/green_output/g) ?? []).length, 1);
  assert.equal(neighbor.undo().applied, true);
  assert.equal(neighbor.text, beside);

  const canonical = listed("Arithmetic({\n  left_operand: { signal: Signal.Logistic.wood|\n");
  const folded = listed("Arithmetic({\n  left_operand: { signal: signal.logistic.wood|\n");
  assert.equal(folded.context.kind, "signal");
  assert.deepEqual(folded.items.map((item) => item.insert), canonical.items.map((item) => item.insert));
  const chestItem = folded.items.find((item) => item.insert === chest);
  assert.equal(chestItem.display, "wooden_chest");
  assert.equal(folded.editor.text.includes("signal.logistic.wood"), true);

  const typed = "Arithmetic({ return: signal.logistic.wood, green_output: green_1 })";
  const signal = createConfigurationEditor({ text: typed });
  const offset = typed.indexOf("wood") + "wood".length;
  const open = signal.suggestions({ offset });
  assert.equal(signal.text, typed);
  assert.equal(open.items.some((item) => item.insert === chest), true);
  const inserted = signal.applySuggestion({
    revision: open.revision,
    kind: "signal",
    choice: "item",
    name: chest,
    leaf: true,
    range: open.context.range,
    anchor: open.anchor,
    selectionStart: offset,
    selectionEnd: offset,
  });
  assert.equal(inserted.applied, true);
  assert.equal(signal.text.includes(chest), true);
  assert.equal(signal.text.includes("signal.logistic"), false);
  assert.equal((signal.text.match(/green_output/g) ?? []).length, 1);
  assert.equal(signal.undo().applied, true);
  assert.equal(signal.text, typed);

  const each = listed("Arithmetic({\n  left_operand: { signal: signal.meta.|\n})");
  assert.deepEqual(each.items.map((item) => item.name), ["Signal.Meta.signal_each"]);
  const blocked = listed("Decider({\n  conditions: [{ right_operand: { signal: SIGNAL.META.|\n}]})");
  assert.equal(blocked.items.some((item) => item.name.includes("signal_")), false);

  const keys = listed("Arithmetic({\n  LEF|\n})");
  assert.deepEqual(keys.items.map((item) => item.name), ["left_operand"]);
  const flag = listed("Constant({\n  enabled: TRU|\n})");
  assert.deepEqual(flag.items.map((item) => item.name), ["true"]);
  const sum = listed("Arithmetic({\n  operation: arithmetic.operation.su|\n");
  assert.equal(sum.context.kind, "operation");
  assert.equal(sum.items.some((item) => item.insert === "Arithmetic.Operation.SUM"), true);
  assert.equal(sum.items.every((item) => item.insert.startsWith("Arithmetic.Operation.")), true);
  const foreign = listed("Arithmetic({\n  operation: decider.operation.|\n})");
  assert.equal(foreign.items.length, 0);

  const ports = createConfigurationEditor({ text: "" });
  const red = ports.suggestions({ kind: "network", color: "red", query: "RED_" }).items;
  assert.equal(red.some((item) => item.name === "red_new"), true);
  assert.equal(red.some((item) => item.name.startsWith("green_")), false);
  const absent = ports.suggestions({ kind: "network", color: "red", query: "NU" }).items;
  assert.equal(absent.some((item) => item.name === "null"), true);
  assert.equal(absent.some((item) => item.name === "red_new"), false);

  for (const source of ["this.sen", "THIS.SEN", "this.SEN", "SEN"]) {
    const found = eventCompletion(source, source.length);
    assert.equal(found.items.some((item) => item.name === "this.send"), true);
    assert.equal(found.items.some((item) => item.name === "this.pulse"), false);
    assert.equal(found.context.query, source);
    assert.equal(found.context.slice, source);
  }
  const member = eventCompletion("  SEND", "  SEND".length);
  assert.equal(member.context.slice, "SEND");
  assert.equal(member.items.some((item) => item.name === "this.send"), true);
  assert.equal(member.items.some((item) => item.name === "this.setOutput"), false);
  assert.equal(member.items.some((item) => item.name === "Arithmetic"), false);
});

test("показ вложенной конфигурации отличается от вставляемого текста", () => {
  const found = listed(`Arithmetic({
  left_operand: { red: true, green: false, signal: ${chest} },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.|
})`);
  assert.equal(found.preview.includes("{"), false);
  assert.equal(found.preview.includes("}"), false);
  assert.match(found.preview, /left_operand:\n {4}red: true,\n {4}green: false,\n {4}signal: Signal\.Logistic\.wooden_chest,/);
  assert.match(found.preview, /right_operand:\n {4}constant: 2,/);
  const sum = found.items.find((item) => item.caption === "SUM");
  assert.equal(sum.insert, "Arithmetic.Operation.SUM");
  assert.equal(sum.display, "SUM");
  assert.notEqual(sum.display, sum.insert);
  const before = found.editor.text;
  const applied = found.editor.applySuggestion({
    revision: found.revision,
    kind: "operation",
    name: sum.insert,
    leaf: sum.leaf,
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: found.offset,
    selectionEnd: found.offset,
  });
  assert.equal(applied.applied, true);
  assert.match(found.editor.text, /left_operand: \{ red: true, green: false, signal: Signal\.Logistic\.wooden_chest \}/);
  assert.equal(found.editor.text.includes(found.preview), false);
  assert.notEqual(found.editor.text, before.replace(found.preview, ""));
});

test("слот поля открывается после запятой и пробела и не открывается в строке, комментарии и числе", () => {
  const slot = listed("Constant({ enabled: false, signals: [{ signal: Signal.Logistic.wooden_chest,| }] })");
  assert.equal(slot.context.suggest, true);
  assert.deepEqual(slot.context.keys, ["constant"]);
  const spaced = listed("Constant({ enabled: false, signals: [{ signal: Signal.Logistic.wooden_chest, | }] })");
  assert.equal(spaced.context.suggest, true);
  assert.deepEqual(spaced.context.keys, ["constant"]);
  const comment = listed("Constant({ enabled: false }) // note|");
  assert.equal(comment.context.kind, "none");
  assert.equal(comment.context.suggest, false);
  const text = listed("Constant({ enabled: \"ab|\" })");
  assert.equal(text.context.kind, "none");
  const number = listed("Constant({ enabled: false, signals: [{ signal: Signal.Logistic.wooden_chest, constant: 12| }] })");
  assert.equal(number.context.suggest, false);
  assert.equal(number.context.kind, "none");
});

test("последнее поле SignalCount получает пробел и не ставит завершающую запятую", () => {
  const constant = listed("Constant({ enabled: false, signals: [{ signal: Signal.Logistic.wooden_chest,| }] })");
  const chosen = constant.items.find((item) => item.name === "constant");
  const applied = constant.editor.applySuggestion({
    revision: constant.revision,
    kind: "key",
    name: chosen.name,
    range: constant.context.range,
    anchor: constant.anchor,
    selectionStart: constant.offset,
    selectionEnd: constant.offset,
  });
  assert.equal(applied.applied, true);
  assert.match(constant.editor.text, /wooden_chest, constant: \}/);
  assert.equal(constant.editor.text.includes("constant: ,"), false);
  const after = constant.editor.suggestions({ offset: applied.cursor, revision: applied.revision });
  assert.equal(after.context.kind, "none");
  assert.equal(after.items.some((item) => item.name === "signal" || item.name === "constant"), false);

  const signal = listed("Constant({ enabled: false, signals: [{ constant: 1,| }] })");
  const name = signal.items.find((item) => item.name === "signal");
  const back = signal.editor.applySuggestion({
    revision: signal.revision,
    kind: "key",
    name: name.name,
    range: signal.context.range,
    anchor: signal.anchor,
    selectionStart: signal.offset,
    selectionEnd: signal.offset,
  });
  assert.match(signal.editor.text, /constant: 1, signal: \}/);
  assert.equal(signal.editor.text.includes("signal: ,"), false);
  signal.editor.undo();
  assert.equal(signal.editor.text.includes("signal:"), false);
  const redone = signal.editor.redo();
  assert.equal(redone.cursor.start, back.cursor);
});

test("вставка перед существующим полем сохраняет разделитель и соседа", () => {
  const found = listed("Constant({ enabled: false, signals: [{ |signal: Signal.Logistic.wooden_chest }] })");
  const applied = found.editor.applySuggestion({
    revision: found.revision,
    kind: "key",
    name: "constant",
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: found.offset,
    selectionEnd: found.offset,
  });
  assert.equal(applied.applied, true);
  assert.match(found.editor.text, /\{ constant: , signal: Signal\.Logistic\.wooden_chest \}/);
  assert.equal((found.editor.text.match(/signal:/g) ?? []).length, 1);
});

test("необязательное поле не заставляет продолжать объект", () => {
  const found = listed("Constant({ enabled: false,| })");
  const applied = found.editor.applySuggestion({
    revision: found.revision,
    kind: "key",
    name: "signals",
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: found.offset,
    selectionEnd: found.offset,
  });
  assert.match(found.editor.text, /enabled: false, signals: \[\{\}\]\}/);
  assert.equal(found.editor.text.includes("signals: [{}],"), false);
  assert.equal(applied.reopen, true);
});

test("подсказки Selector следуют полю operation, а не комментарию", () => {
  const names = (source) => listed(source).items.map((item) => item.name);
  const count = names("Selector({\n\t/* Selector.Operation.SELECT */\n\toperation: Selector.Operation.COUNT,\n\t|})");
  const plain = names("Selector({\n\toperation: Selector.Operation.COUNT,\n\t|})");
  assert.deepEqual(count, plain);
  assert.equal(count.includes("signal"), true);
  assert.equal(count.includes("sort"), false);
  assert.equal(count.includes("index"), false);

  const select = names("Selector({\n\toperation: Selector.Operation.SELECT,\n\t|})");
  assert.equal(select.includes("sort"), true);
  assert.equal(select.includes("index"), true);
  assert.equal(select.includes("compare"), true);
  assert.equal(select.includes("signal"), false);

  const time = names("Selector({\n\toperation: Selector.Operation.TIME,\n\t|})");
  assert.equal(time.includes("game_tick"), true);
  assert.equal(time.includes("day_tick"), true);
  assert.equal(time.includes("sort"), false);

  const open = names("Selector({\n\toperation: Selector.Operation,\n\t|})");
  assert.equal(open.includes("sort"), true);
  assert.equal(open.includes("signal"), true);
  assert.equal(open.includes("interval"), true);
  assert.equal(open.includes("game_tick"), true);

  const nested = names(`Selector({
  operation: Selector.Operation.COUNT,
  signal: Signal.Signals.signal_A,
  index: { note: "Selector.Operation.SELECT" },
  |
})`);
  assert.equal(nested.includes("sort"), false);
  assert.equal(nested.includes("compare"), false);
});

test("принятие false сохраняет уже заданный signal и не открывает его подсказку", () => {
  const source = "Decider({ when_true: [{ red: true, green: fal|, signal: Signal.Signals.signal_clock }] })";
  const place = at(source);
  const editor = createConfigurationEditor({ text: place.text });
  const found = editor.suggestions({ offset: place.offset, selectionEnd: place.offset });
  assert.equal(found.context.kind, "boolean");
  assert.equal(found.context.field, "green");
  const applied = editor.applySuggestion({
    revision: found.revision,
    kind: "boolean",
    choice: "item",
    name: "false",
    leaf: true,
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: place.offset,
    selectionEnd: place.offset,
  });
  assert.equal(applied.applied, true);
  assert.equal(applied.reopen, false);
  assert.equal(
    editor.text,
    "Decider({ when_true: [{ red: true, green: false, signal: Signal.Signals.signal_clock }] })",
  );
  assert.equal(editor.text.slice(0, applied.cursor).endsWith("false"), true);
  assert.equal(editor.text.slice(applied.cursor).startsWith(", signal:"), true);
  assert.equal((editor.text.match(/signal:/g) ?? []).length, 1);

  const clock = editor.text.indexOf("signal_clock");
  const edited = editor.suggestions({
    offset: clock + "signal_cl".length,
    selectionEnd: clock + "signal_cl".length,
  });
  assert.equal(edited.context.kind, "signal");
  assert.equal(edited.context.field, "signal");
  assert.equal(edited.items.some((item) => item.name === "Signal.Signals.signal_clock"), true);
});

test("контексты Decider следуют каретке, типу значения и уже заполненным полям", () => {
  const names = (source) => listed(source).items.map((item) => item.name);

  const type = listed("Deci|");
  assert.equal(type.context.kind, "type");
  assert.deepEqual(names("Deci|"), ["Decider"]);

  assert.deepEqual(names("Decider({|})"), [
    "red_input", "green_input", "red_output", "green_output", "conditions", "when_true", "when_false",
  ]);
  const ports = names("Decider({ red_input: red_1, |})");
  assert.equal(ports.includes("red_input"), false);
  assert.equal(ports.includes("conditions"), true);
  assert.equal(ports.includes("left_operand"), false);

  const red = listed("Decider({ green_output: green_1, red_input: |})");
  assert.equal(red.context.kind, "network");
  assert.equal(red.context.color, "red");
  assert.deepEqual(red.items.map((item) => item.name), ["red_new", "null"]);
  const green = listed("Decider({ green_output: gree|})");
  assert.equal(green.context.color, "green");
  assert.equal(green.items.some((item) => item.name.startsWith("red_")), false);
  assert.equal(green.items.some((item) => item.name === "green_new"), true);

  assert.deepEqual(names("Decider({ conditions: [{|}] })"), ["left_operand", "right_operand", "operation", "logic"]);
  assert.deepEqual(names("Decider({ when_true: [{|}] })"), ["red", "green", "signal", "constant"]);
  assert.deepEqual(names("Decider({ conditions: [{ left_operand: { red: true, |} }] })"), ["green", "signal"]);
  assert.deepEqual(names(`Decider({
	conditions: [{
		left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
		|
`), ["right_operand", "operation", "logic"]);

  const leftMeta = listed("Decider({ conditions: [{ left_operand: { signal: Signal.Meta.| }] })");
  assert.equal(leftMeta.context.kind, "signal");
  assert.equal(leftMeta.context.role, "decider-left");
  assert.equal(leftMeta.items.some((item) => item.name === "Signal.Meta.signal_each"), true);
  const rightMeta = listed("Decider({ conditions: [{ right_operand: { signal: Signal.Meta.| }] })");
  assert.equal(rightMeta.context.role, "decider-right");
  assert.equal(rightMeta.items.length, 0);
  const output = listed("Decider({ when_false: [{ signal: Signal.| }] })");
  assert.equal(output.context.role, "decider-output");
  assert.equal(output.items.some((item) => item.name === "Signal.Signals"), true);
  assert.equal(output.items.some((item) => item.name === "Signal.Meta"), true);
  assert.equal(names("Decider({ conditions: [{ left_operand: { signal: Decider.| }] })").length, 0);
  assert.equal(names("Decider({ conditions: [{ operation: Signal.| }] })").length, 0);

  const operation = listed("Decider({ conditions: [{ operation: Decider.| }] })");
  assert.equal(operation.context.kind, "operation");
  assert.equal(operation.context.group, "Operation");
  assert.deepEqual(operation.items.map((item) => item.name), ["Decider.Operation"]);
  const logic = listed("Decider({ conditions: [{ logic: Decider.| }] })");
  assert.equal(logic.context.group, "Logic");
  assert.deepEqual(logic.items.map((item) => item.name), ["Decider.Logic"]);
  assert.equal(names("Decider({ conditions: [{ operation: Decider.Logic.| }] })").length, 0);
  const folded = listed("Decider({ conditions: [{ operation: decider.operation.gt| }] })");
  assert.deepEqual(folded.items.map((item) => item.insert), ["Decider.Operation.GT", "Decider.Operation.GTE"]);
  const partial = listed("Decider({ conditions: [{ operation: Decider.Operation.G|");
  assert.equal(partial.context.kind, "operation");
  assert.deepEqual(partial.items.map((item) => item.insert), ["Decider.Operation.GT", "Decider.Operation.GTE"]);

  const afterOperation = names("Decider({ conditions: [{ operation: Decider.Operation.GT, | }] })");
  assert.equal(afterOperation.includes("operation"), false);
  assert.deepEqual(afterOperation, ["left_operand", "right_operand", "logic"]);
  assert.deepEqual(names("Decider({ when_true: [{ red: true, green: false, |}] })"), ["signal", "constant"]);
  assert.deepEqual(
    names("Decider({ when_false: [{ signal: Signal.Signals.signal_clock, constant: 1, | }] })"),
    ["red", "green"],
  );
  assert.deepEqual(names("Decider({ conditions: [{ right_operand: {|}] })"), ["red", "green", "signal", "constant"]);
  assert.deepEqual(names("Decider({ conditions: [{ right_operand: { red: true, |} }] })"), ["green", "signal"]);
  const constantOnly = listed("Decider({ conditions: [{ right_operand: { constant: 1, |} }] })");
  assert.equal(constantOnly.context.kind, "key");
  assert.deepEqual(constantOnly.items, []);
  assert.equal(constantOnly.context.suggest, false);
  assert.deepEqual(names("Decider({ conditions: [{ left_operand: {|}] })"), ["red", "green", "signal"]);
  assert.deepEqual(names("Decider({ conditions: [{ left_operand: { con| }] })"), []);
});

test("принятие подсказки Decider сохраняет соседний код и каретку", () => {
  const beside = createConfigurationEditor({ text: "Deci Arithmetic({ red_input: red_1 })" });
  const typed = acceptAt(beside, "Deci".length, { kind: "type", name: "Decider" });
  assert.equal(beside.text, "Decider({\n\t\n}) Arithmetic({ red_input: red_1 })");
  assert.equal(typed.cursor, "Decider({\n\t".length);
  assert.equal((beside.text.match(/red_input/g) ?? []).length, 1);

  const condition = "Decider({ conditions: [{ left_op, operation: Decider.Operation.GT }] })";
  const field = createConfigurationEditor({ text: condition });
  const inserted = acceptAt(field, condition.indexOf("left_op") + "left_op".length, { kind: "key", name: "left_operand" });
  assert.equal(field.text, "Decider({ conditions: [{ left_operand: {}, operation: Decider.Operation.GT }] })");
  assert.equal(field.text[inserted.cursor], "}");
  assert.equal((field.text.match(/operation:/g) ?? []).length, 1);

  const compare = "Decider({ conditions: [{ operation: decider.operation.gt, logic: Decider.Logic.AND }] })";
  const sign = createConfigurationEditor({ text: compare });
  const accepted = acceptAt(sign, compare.indexOf("gt") + "gt".length, {
    kind: "operation",
    name: "Decider.Operation.GT",
    leaf: true,
  });
  assert.equal(sign.text, "Decider({ conditions: [{ operation: Decider.Operation.GT, logic: Decider.Logic.AND }] })");
  assert.equal(sign.text.slice(0, accepted.cursor).endsWith("GT"), true);
  assert.equal(sign.text.slice(accepted.cursor).startsWith(", logic:"), true);
  assert.equal(accepted.reopen, false);

  const branch = "Decider({ when_true: [{ signal: Signal.Signals.signal_c, constant: 1 }] })";
  const signal = createConfigurationEditor({ text: branch });
  const clock = acceptAt(signal, branch.indexOf("signal_c") + "signal_c".length, {
    kind: "signal",
    name: "Signal.Signals.signal_clock",
    leaf: true,
  });
  assert.equal(signal.text, "Decider({ when_true: [{ signal: Signal.Signals.signal_clock, constant: 1 }] })");
  assert.equal(signal.text.slice(0, clock.cursor).endsWith("signal_clock"), true);
  assert.equal(signal.text.slice(clock.cursor).startsWith(", constant:"), true);
  assert.equal((signal.text.match(/constant:/g) ?? []).length, 1);

  const wires = listed("Decider({ red_input: red_|, green_output: green_1 })");
  const created = wires.editor.applySuggestion({
    revision: wires.revision,
    kind: "network",
    choice: "new",
    color: "red",
    name: "red_new",
    range: wires.context.range,
    anchor: wires.anchor,
    selectionStart: wires.offset,
    selectionEnd: wires.offset,
  });
  assert.equal(created.applied, true);
  assert.equal(created.reopen, false);
  assert.equal(wires.editor.text, "Decider({ red_input: red_1, green_output: green_1 })");
  assert.equal(wires.editor.text.slice(0, created.cursor).endsWith("red_1"), true);
  assert.equal(wires.editor.text.slice(created.cursor).startsWith(", green_output:"), true);
  assert.equal(wires.editor.text.includes("red_new"), false);

  const open = "Decider({ conditions: [{ operation: Decider.Operation.G";
  const unfinished = createConfigurationEditor({ text: open });
  const continued = acceptAt(unfinished, open.length, {
    kind: "operation",
    name: "Decider.Operation.GT",
    leaf: true,
  });
  assert.equal(unfinished.text, "Decider({ conditions: [{ operation: Decider.Operation.GT,\n");
  assert.equal(continued.cursor, unfinished.text.length);
  assert.equal(continued.reopen, true);
});
