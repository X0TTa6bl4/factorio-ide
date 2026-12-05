import assert from "node:assert/strict";
import test from "node:test";
import { eventLineBreak, formatEventSource, inspectEventSource } from "../../../src/event-editing.js";

test("форматирование правит пробелы вне литералов и сохраняет место каретки", () => {
  const text = "Block { \t\n  before(){  \nif(true) /[{}]/.test(`a\n  b`);\n}\n}  ";
  const start = text.indexOf("before");
  const formatted = formatEventSource(text, { start, end: start + 6 });
  assert.equal(formatted.text, "Block {\n\tbefore() {\n\t\tif (true) /[{}]/.test(`a\n  b`);\n\t}\n}");
  assert.equal(formatted.text.slice(formatted.start, formatted.end), "before");
  assert.deepEqual(formatEventSource(formatted.text, formatted), formatted);
  const ambiguous = "Block {\n before() {\n if (true) {} /a{2}/.test('aa');\n const ratio = { a: 1 }.a / 2;\n }\n}";
  assert.match(formatEventSource(ambiguous, { start: 0, end: 0 }).text, /\/a\{2\}\//u);
});

test("Enter продолжает отступ и разворачивает пару скобок", () => {
  const inline = "\tbefore() {}";
  const start = inline.indexOf("}");
  assert.deepEqual(eventLineBreak(inline, start, start), { value: "\n\t\t\n\t", end: start, cursor: 3 });
  const next = "\tbefore() {\n\t\t";
  assert.equal(eventLineBreak(next, next.length, next.length).value, "\n\t\t");
});

test("проверка сценария отмечает неверный путь и не исполняет код", () => {
  const text = "Block { before() { throw Error('not run'); Network.red_1.set(Signal.Signal.signal_a, 1); } }";
  const [issue] = inspectEventSource(text);
  assert.equal(issue.code, "unknown-signal-path");
  assert.equal(text.slice(issue.range.start, issue.range.end), "Signal");
  assert.match(issue.message, /Signals/);
  assert.deepEqual(inspectEventSource(text.replace("Signal.Signal.signal_a", "Signal.Signals.signal_A")), []);
  assert.deepEqual(inspectEventSource("Block { before() { const text = 'Signal.Signal.signal_a'; } }"), []);
  const syntax = "Block { before() { Network.red_1.set(]; } }";
  const [unbalanced] = inspectEventSource(syntax);
  assert.equal(syntax.slice(unbalanced.range.start, unbalanced.range.end), "]");
});
