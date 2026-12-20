/** Регрессии 0007: один индекс документа, комментарий парсера, общий разбор ревизии. */

import assert from "node:assert/strict";
import test from "node:test";
import { analyzeBlocks } from "../../../src/config-blocks.js";
import { checkConfiguration, documentIndexCount } from "../../../src/config-check.js";
import { formatConfiguration } from "../../../src/config-format.js";
import { parseConfiguration, tokenize } from "../../../src/config-grammar.js";
import { createConfigurationEditor } from "../../../src/index.js";

test("parseConfiguration(\"/*\") сообщает незакрытый комментарий", () => {
  const parsed = parseConfiguration("/*");
  assert.equal(parsed.statements.length, 0);
  assert.equal(parsed.diagnostics.length, 1);
  assert.equal(parsed.diagnostics[0].code, "syntax");
  assert.equal(parsed.diagnostics[0].message, "Комментарий не закрыт");
  assert.equal(parsed.diagnostics[0].range.start, 0);
  assert.equal(parsed.diagnostics[0].range.end, 2);
  const checked = checkConfiguration("/*");
  assert.equal(checked.diagnostics[0].code, "syntax");
  assert.match(checked.diagnostics[0].message, /Комментарий не закрыт/);
});

test("общий индекс блоков строится один раз на проверку нескольких устройств", () => {
  const text = [0, 1, 2].map((index) => `Constant({ enabled: true, red_output: red_${index}, signals: [] })`).join("\n\n");
  const before = documentIndexCount();
  const checked = checkConfiguration(text);
  assert.equal(checked.diagnostics.length, 0);
  assert.equal(checked.statements.filter((item) => item.type === "device").length, 3);
  assert.equal(documentIndexCount() - before, 1);
});

test("формат по токенам и структуре ревизии сохраняет комментарий, каретку и повтор", () => {
  const source = `Constant({
  enabled: true, // оставить
  red_output: red_1,
  signals: []
})
`;
  const caret = { start: 12, end: 18 };
  const tokens = tokenize(source);
  const structure = analyzeBlocks(source, { tokens });
  const plain = formatConfiguration(source, caret);
  const shared = formatConfiguration(source, caret, { tokens, structure });
  assert.equal(shared.text, plain.text);
  assert.deepEqual(shared.caret, plain.caret);
  assert.match(shared.text, /\/\/ оставить/);
  const again = formatConfiguration(shared.text, shared.caret);
  assert.equal(again.changed, false);
  assert.equal(again.text, shared.text);
});

test("подсказки и диагностика читают текущую ревизию", () => {
  const editor = createConfigurationEditor({
    text: "Constant({ enabled: true, red_output: red_1, signals: [] })",
  });
  const reading = editor.reading();
  assert.equal(reading.text, editor.text);
  assert.equal(reading.revision, editor.revision);
  assert.ok(reading.tokens.length > 0);
  const listed = editor.suggestions({ offset: 9, selectionEnd: 9, revision: editor.revision });
  assert.equal(listed.applied, true);
  assert.equal(listed.revision, editor.revision);
  const previous = listed.revision;
  editor.replace("/*");
  assert.equal(editor.suggestions({ offset: 1, revision: previous }).applied, false);
  const fresh = editor.suggestions({ offset: 1, selectionEnd: 1, revision: editor.revision });
  assert.equal(fresh.applied, true);
  assert.equal(fresh.revision, editor.revision);
  assert.equal(editor.diagnostics[0].code, "syntax");
  assert.match(editor.diagnostics[0].message, /Комментарий не закрыт/);
  const next = editor.reading();
  assert.equal(next.revision, editor.revision);
  assert.notEqual(next.tokens, reading.tokens);
  assert.equal(next.text, "/*");
});
