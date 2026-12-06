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

  const noted = "\tbefore() { // phase";
  assert.equal(eventLineBreak(noted, noted.length, noted.length).value, "\n\t\t");

  const body = "\tbefore() { return 1}";
  const brace = body.indexOf("}");
  const split = eventLineBreak(body, brace, brace);
  assert.equal(body.slice(0, brace) + split.value + body.slice(split.end), "\tbefore() { return 1\n\t\t\n\t}");
  assert.equal(split.cursor, 3);

  const condition = "\t\tif (this.tick === 2) {}";
  const close = condition.indexOf("}");
  const inside = eventLineBreak(condition, close, close);
  assert.equal(
    condition.slice(0, close) + inside.value + condition.slice(inside.end),
    "\t\tif (this.tick === 2) {\n\t\t\t\n\t\t}",
  );

  const blank = "Block {\n\tbefore() {\n\t\t\n\t}\n}";
  const at = blank.indexOf("\t\t") + 2;
  assert.equal(eventLineBreak(blank, at, at).value, "\n\t\t");

  const spaces = "    \n}";
  assert.equal(eventLineBreak(spaces, 4, 4).value, "\n    ");

  const literal = "\t\tconst label = \"a{b\"";
  const insideLiteral = literal.indexOf("{") + 1;
  assert.equal(eventLineBreak(literal, insideLiteral, insideLiteral).value, "\n\t\t");
});

test("блок событий выравнивается идемпотентно и держит каретку на токене", () => {
  const raw = [
    "Block {",
    "before(){",
    "if(this.tick === 2){",
    "Network.green_1.set(Signal.Signals.signal_A, 1)",
    "}",
    "}",
    "after(){",
    "}",
    "gate(){",
    "const quiet = 1",
    "}",
    "}",
  ].join("\n");
  const neat = [
    "Block {",
    "\tbefore() {",
    "\t\tif (this.tick === 2) {",
    "\t\t\tNetwork.green_1.set(Signal.Signals.signal_A, 1)",
    "\t\t}",
    "\t}",
    "\tafter() {",
    "\t}",
    "\tgate() {",
    "\t\tconst quiet = 1",
    "\t}",
    "}",
  ].join("\n");
  const token = "signal_A";
  const start = raw.indexOf(token);
  const formatted = formatEventSource(raw, { start, end: start + token.length });
  assert.equal(formatted.text, neat);
  assert.equal(formatted.text.slice(formatted.start, formatted.end), token);
  assert.deepEqual(formatEventSource(formatted.text, formatted), formatted);

  const rawClass = [
    "export class Block extends EventCombinator{",
    "before(){",
    "if(this.tick === 2){",
    "Network.green_1.set(Signal.Signals.signal_A, 1)",
    "}",
    "}",
    "after(){",
    "}",
    "}",
  ].join("\n");
  const neatClass = [
    "export class Block extends EventCombinator {",
    "\tbefore() {",
    "\t\tif (this.tick === 2) {",
    "\t\t\tNetwork.green_1.set(Signal.Signals.signal_A, 1)",
    "\t\t}",
    "\t}",
    "\tafter() {",
    "\t}",
    "}",
  ].join("\n");
  assert.equal(formatEventSource(rawClass, { start: 0, end: 0 }).text, neatClass);

  const partial = "Block {\nbefore(){\nif(this.tick === 2){";
  const open = formatEventSource(partial, { start: partial.length, end: partial.length });
  assert.equal(open.text, "Block {\n\tbefore() {\n\t\tif (this.tick === 2) {");
  assert.equal(open.start, open.text.length);
  assert.deepEqual(formatEventSource(open.text, open), open);
});

test("форматирование сохраняет комментарии, литералы, деление и пустую строку", () => {
  const rich = [
    "Block {",
    "\tbefore() {",
    "\t\t// keep {",
    "\t\tconst label = \"before(){\";",
    "\t\tconst tpl = `a",
    "  b`;",
    "\t\tconst matched = /a{2}/.test(\"aa\");",
    "\t\tconst ratio = label.length / 2;",
    "",
    "\t\tif (matched) gate();",
    "\t}",
    "}",
  ].join("\n");
  const formatted = formatEventSource(rich, { start: rich.indexOf("keep"), end: rich.indexOf("keep") + 4 });
  assert.equal(formatted.text, rich);
  assert.equal(formatted.text.slice(formatted.start, formatted.end), "keep");
  assert.ok(formatted.text.indexOf("label") < formatted.text.indexOf("tpl"));
  assert.ok(formatted.text.indexOf("tpl") < formatted.text.indexOf("matched"));
  assert.ok(formatted.text.indexOf("matched") < formatted.text.indexOf("ratio"));
  assert.ok(formatted.text.indexOf("ratio") < formatted.text.indexOf("gate()"));
  assert.match(formatted.text, /\/a\{2\}\//u);
  assert.match(formatted.text, /length \/ 2/u);
  assert.match(formatted.text, /;\n\n\t\tif/u);
  assert.deepEqual(formatEventSource(formatted.text, formatted), formatted);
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
  assert.match(unbalanced.message, /Неожиданный символ/);
  assert.equal(unbalanced.block, "Block");

  const partial = "Block { before() { Network.red_1.set(Signal.Signals.signal_a, 1); } }";
  const [leaf] = inspectEventSource(partial);
  assert.equal(partial.slice(leaf.range.start, leaf.range.end), "signal_a");
  assert.match(leaf.message, /signal_A/);
  assert.deepEqual(inspectEventSource("Block { before() { // Signal.Signal.signal_a\n } }"), []);
  assert.deepEqual(inspectEventSource("Block { before() { if (this.tick === 10) throw new Error('stop'); } }"), []);

  const loose = "North { before() {} }\nSouth { before() { foo foo } }";
  const [unplaced] = inspectEventSource(loose);
  assert.equal(unplaced.code, "invalid-script");
  assert.equal(unplaced.range, null);
  assert.match(unplaced.message, /Неожиданное имя|Синтаксическая ошибка/);
  const located = "North { before() {} }\nSouth { before() { Network.red_1.set(Signal.Signal.signal_a, 1); } }";
  const [south] = inspectEventSource(located);
  assert.equal(south.block, "South");
  assert.equal(located.slice(south.range.start, south.range.end), "Signal");
});
