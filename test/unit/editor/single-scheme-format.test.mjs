import assert from "node:assert/strict";
import test from "node:test";
import { createConfigurationEditor } from "../../../src/config-editor.js";

const chest = "Signal.Logistic.wooden_chest";

test("format: preview и apply переиспользуют один расчёт", () => {
  const source = `Arithmetic({ return: ${chest}, red_input: red_1, left_operand: { red: true, green: true, signal: ${chest} }, right_operand: { constant: 2 }, operation: Arithmetic.Operation.SUM })`;
  const editor = createConfigurationEditor({ text: source });
  const caret = { start: source.indexOf("return"), end: source.indexOf("return") + "return".length };
  const preview = editor.format(caret, { previewOnly: true });
  assert.equal(preview.changed, true);
  const revision = editor.revision;
  const outcome = editor.format(caret, {
    computed: preview.computed,
    boundText: preview.boundText,
    boundRevision: preview.boundRevision,
    boundFormats: preview.boundFormats,
    boundSelection: preview.boundSelection,
  });
  assert.equal(outcome.applied, true);
  assert.equal(outcome.changed, true);
  assert.equal(editor.revision, revision + 1);
  const direct = createConfigurationEditor({ text: source });
  const once = direct.format(caret);
  assert.equal(editor.text, direct.text);
  assert.deepEqual(once.cursor, outcome.cursor);
});

test("format: смена профиля между preview и apply пересчитывает раскладку", () => {
  const signal = "Signal.Signals.signal_A";
  const source = `Arithmetic({left_operand:{constant:2},right_operand:{constant:1},operation:Arithmetic.Operation.SUM,return:${signal}})`;
  const editor = createConfigurationEditor({ text: source });
  const caret = { start: 0, end: 0 };
  const preview = editor.format(caret, { previewOnly: true });
  assert.equal(preview.changed, true);
  editor.setFormatting({ OperandConst: { mode: "fields" } });
  const outcome = editor.format(caret, {
    computed: preview.computed,
    boundText: preview.boundText,
    boundRevision: preview.boundRevision,
    boundFormats: preview.boundFormats,
    boundSelection: preview.boundSelection,
  });
  assert.equal(outcome.applied, true);
  const direct = createConfigurationEditor({
    text: source,
    formats: { OperandConst: { mode: "fields" } },
  });
  const once = direct.format(caret);
  assert.equal(editor.text, direct.text);
  assert.deepEqual(outcome.cursor, once.cursor);
});

test("format: смена выделения между preview и apply пересчитывает каретку", () => {
  const source = `Constant({enabled:true,signals:[],red_output:red_1})`;
  const caretBefore = { start: 5, end: 5 };
  const caretAfter = { start: source.length - 3, end: source.length - 3 };
  const editor = createConfigurationEditor({ text: source });
  const preview = editor.format(caretBefore, { previewOnly: true });
  assert.equal(preview.changed, true);
  const outcome = editor.format(caretAfter, {
    computed: preview.computed,
    boundText: preview.boundText,
    boundRevision: preview.boundRevision,
    boundFormats: preview.boundFormats,
    boundSelection: preview.boundSelection,
  });
  assert.equal(outcome.applied, true);
  const direct = createConfigurationEditor({ text: source });
  const once = direct.format(caretAfter);
  assert.equal(editor.text, direct.text);
  assert.deepEqual(outcome.cursor, once.cursor);
});

test("format: устаревшая привязка пересчитывается", () => {
  const source = `Constant({ enabled: true, signals: [{ signal: ${chest}, constant: 1 }], red_output: red_1 })`;
  const editor = createConfigurationEditor({ text: source });
  const caret = { start: 0, end: 0 };
  const preview = editor.format(caret, { previewOnly: true });
  assert.equal(preview.changed, true);
  editor.replace(`${source}\n// note`);
  const outcome = editor.format(caret, {
    computed: preview.computed,
    boundText: preview.boundText,
    boundRevision: preview.boundRevision,
    boundFormats: preview.boundFormats,
    boundSelection: preview.boundSelection,
  });
  assert.equal(outcome.applied, true);
  assert.match(editor.text, /\/\/ note/);
  const fresh = createConfigurationEditor({ text: `${source}\n// note` });
  fresh.format(caret);
  assert.equal(editor.text, fresh.text);
});

test("format: no-op preview не создаёт ревизию", () => {
  const messy = `Constant({enabled:true,signals:[],red_output:red_1})`;
  const editor = createConfigurationEditor({ text: messy });
  editor.format({ start: 0, end: 0 });
  assert.equal(editor.format({ start: 0, end: 0 }).applied, false);
  const revision = editor.revision;
  const preview = editor.format({ start: 0, end: 0 }, { previewOnly: true });
  assert.equal(preview.changed, false);
  const outcome = editor.format({ start: 0, end: 0 }, {
    computed: preview.computed,
    boundText: preview.boundText,
    boundRevision: preview.boundRevision,
    boundFormats: preview.boundFormats,
    boundSelection: preview.boundSelection,
  });
  assert.equal(outcome.applied, false);
  assert.equal(editor.revision, revision);
});