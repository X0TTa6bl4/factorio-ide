import assert from "node:assert/strict";
import test from "node:test";
import { eventLineBreak, formatEventSource, inspectEventSource } from "../../../src/event-editing.js";

test("границы многострочного блока форматируются за один проход", () => {
  const minimal = "if (ready) {\n\twork() }\n";
  const minimalNeat = "if (ready) {\n\twork()\n}\n";
  const first = formatEventSource(minimal, { start: 0, end: 0 });
  assert.equal(first.text, minimalNeat);
  assert.deepEqual(formatEventSource(first.text, first), first);

  for (const spaced of ["if (ready) {\n\twork()  }\n", "if (ready) {\n\twork()\t }\n", "if (ready) {\n\twork() \t }\n"]) {
    const neat = formatEventSource(spaced, { start: 0, end: 0 });
    assert.equal(neat.text, minimalNeat);
    assert.deepEqual(formatEventSource(neat.text, neat), neat);
  }

  const elseBranch = "if (ready) {\n\twork() } else {\n\trecover()\n}";
  const elseNeat = "if (ready) {\n\twork()\n} else {\n\trecover()\n}";
  const elseFormatted = formatEventSource(elseBranch, { start: 0, end: 0 });
  assert.equal(elseFormatted.text, elseNeat);
  assert.deepEqual(formatEventSource(elseFormatted.text, elseFormatted), elseFormatted);

  const nested = "if (outer) { if (inner) {\n\t\twork() }}";
  const nestedNeat = "if (outer) {\n\tif (inner) {\n\t\twork()\n\t}\n}";
  const nestedFormatted = formatEventSource(nested, { start: 0, end: 0 });
  assert.equal(nestedFormatted.text, nestedNeat);
  assert.deepEqual(formatEventSource(nestedFormatted.text, nestedFormatted), nestedFormatted);

  const workToken = "work";
  const braceRaw = "if (ready) {\n\twork() }\n";
  const workStart = braceRaw.indexOf(workToken);
  const workEnd = workStart + workToken.length;
  const workSelected = formatEventSource(braceRaw, { start: workStart, end: workEnd });
  assert.equal(workSelected.text, minimalNeat);
  assert.equal(workSelected.text.slice(workSelected.start, workSelected.end), workToken);
  assert.deepEqual(formatEventSource(workSelected.text, workSelected), workSelected);

  const afterWork = braceRaw.lastIndexOf(")") + 1;
  const caretAfterWork = formatEventSource(braceRaw, { start: afterWork, end: afterWork });
  assert.equal(caretAfterWork.text, minimalNeat);
  assert.equal(caretAfterWork.text.slice(0, caretAfterWork.start), "if (ready) {\n\twork()");
  assert.deepEqual(formatEventSource(caretAfterWork.text, caretAfterWork), caretAfterWork);

  const braceAt = braceRaw.lastIndexOf("}");
  const caretAfterBrace = formatEventSource(braceRaw, { start: braceAt, end: braceAt });
  assert.equal(caretAfterBrace.text, minimalNeat);
  const neatBraceAt = minimalNeat.indexOf("}");
  assert.equal(caretAfterBrace.start, neatBraceAt);
  assert.equal(caretAfterBrace.end, neatBraceAt);
  assert.deepEqual(formatEventSource(caretAfterBrace.text, caretAfterBrace), caretAfterBrace);

  const already = formatEventSource(minimalNeat, { start: 0, end: 0 });
  assert.deepEqual(already, { text: minimalNeat, start: 0, end: 0 });
});

test("многострочные блоки переносят закрывающую скобку и цепочки else", () => {
  const raw = [
    "if (resourceOpen && trainOpen) {",
    "\tNetwork.green_loading_stop_commands.set(L, 1)} else {",
    "\tNetwork.green_loading_stop_commands.set(L, 0)",
    "}",
  ].join("\n");
  const neat = [
    "if (resourceOpen && trainOpen) {",
    "\tNetwork.green_loading_stop_commands.set(L, 1)",
    "} else {",
    "\tNetwork.green_loading_stop_commands.set(L, 0)",
    "}",
  ].join("\n");
  const formatted = formatEventSource(raw, { start: 0, end: 0 });
  assert.equal(formatted.text, neat);
  assert.deepEqual(formatEventSource(formatted.text, formatted), formatted);

  const nested = [
    "Block {",
    "\tbefore() {",
    "\t\tif (this.tick === 2) { Network.green_1.set(Signal.Signals.signal_A, 1)",
    "\t\t}",
    "\t}",
    "}",
  ].join("\n");
  const nestedNeat = [
    "Block {",
    "\tbefore() {",
    "\t\tif (this.tick === 2) {",
    "\t\t\tNetwork.green_1.set(Signal.Signals.signal_A, 1)",
    "\t\t}",
    "\t}",
    "}",
  ].join("\n");
  assert.equal(formatEventSource(nested, { start: 0, end: 0 }).text, nestedNeat);

  const inline = "if (true) { return 1; }";
  assert.equal(formatEventSource(inline, { start: 0, end: 0 }).text, "if (true) { return 1; }");

  const literal = [
    "Block {",
    "\tbefore() {",
    "\t\tconst row = { a: 1, b: `{${1}}` };",
    "\t}",
    "}",
  ].join("\n");
  assert.equal(formatEventSource(literal, { start: 0, end: 0 }).text, literal);

  const destruct = [
    "Block {",
    "\tbefore() {",
    "\t\tconst { signal_A } = rows[0];",
    "\t\tconst ratio = { a: 1 }.a / 2;",
    "\t}",
    "}",
  ].join("\n");
  assert.equal(formatEventSource(destruct, { start: 0, end: 0 }).text, destruct);

  const trailing = [
    "Block {",
    "\tbefore() {",
    "\t\ttry {",
    "\t\t\trun();",
    "\t\t} catch (error) {",
    "\t\t\tfail(error);",
    "\t\t}",
    "\t}",
    "}",
  ].join("\n");
  const messyTry = [
    "Block {",
    "\tbefore() {",
    "\t\ttry {",
    "\t\t\trun();} catch (error) {",
    "\t\t\tfail(error);",
    "\t\t}",
    "\t}",
    "}",
  ].join("\n");
  assert.equal(formatEventSource(messyTry, { start: 0, end: 0 }).text, trailing);

  const empty = "Block {\n\tbefore() {}\n}";
  assert.equal(formatEventSource(empty, { start: 0, end: 0 }).text, empty);

  const partial = "Block {\n\tbefore() {\n\t\tif (ready) {";
  const opened = formatEventSource(partial, { start: partial.length, end: partial.length });
  assert.equal(opened.text, "Block {\n\tbefore() {\n\t\tif (ready) {");
  assert.equal(opened.start, opened.text.length);
});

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

function assertFormatCase(raw, neat, selection = { start: 0, end: 0 }) {
  const formatted = formatEventSource(raw, selection);
  assert.equal(formatted.text, neat);
  assert.deepEqual(formatEventSource(formatted.text, formatted), formatted);
}

test("многострочные блоки выравнивают заголовки, продолжения и стрелки", () => {
  assertFormatCase(
    "if (ready)\n{\n\twork()\n}\nelse {\n\trecover()\n}",
    "if (ready) {\n\twork()\n} else {\n\trecover()\n}",
  );
  assertFormatCase(
    "if (ready)  \n{\n\twork()\n}\nelse {\n\trecover()\n}",
    "if (ready) {\n\twork()\n} else {\n\trecover()\n}",
  );
  assertFormatCase(
    "if (ready) {\n\n\twork()\n}\nelse {\n\trecover()\n}",
    "if (ready) {\n\n\twork()\n} else {\n\trecover()\n}",
  );
  assertFormatCase(
    "if (a) {\n\ta()\n}\nelse if (retry)\n{\n\tb()\n}",
    "if (a) {\n\ta()\n} else if (retry) {\n\tb()\n}",
  );
  assertFormatCase(
    "if (ready) {\n\twork()}else{\n\trecover()\n}",
    "if (ready) {\n\twork()\n} else {\n\trecover()\n}",
  );
  assertFormatCase(
    "items.forEach(() => { work()\n})",
    "items.forEach(() => {\n\twork()\n})",
  );
  assertFormatCase(
    "items.forEach(x => {\n\tx()\n})",
    "items.forEach(x => {\n\tx()\n})",
  );
  assertFormatCase(
    "items.forEach(() => ({ value: 1 }))",
    "items.forEach(() => ({ value: 1 }))",
  );
  assertFormatCase(
    [
      "Block {",
      "\tmain() {",
      "\t\titems.forEach(() => { inner.forEach(() => { x()\n}) })",
      "\t}",
      "}",
    ].join("\n"),
    [
      "Block {",
      "\tmain() {",
      "\t\titems.forEach(() => {",
      "\t\t\tinner.forEach(() => {",
      "\t\t\t\tx()",
      "\t\t\t})",
      "\t\t})",
      "\t}",
      "}",
    ].join("\n"),
  );
  assertFormatCase(
    "try\n{\n\twork()}\ncatch\n{\n\trecover()}\nfinally\n{\n\tcleanup()}",
    "try {\n\twork()\n} catch {\n\trecover()\n} finally {\n\tcleanup()\n}",
  );
  assertFormatCase(
    "try {\n\trun();} catch (error) {\n\tfail(error);\n}",
    "try {\n\trun();\n} catch (error) {\n\tfail(error);\n}",
  );
  assertFormatCase(
    "while (ready)\n{\n\twork()\n}",
    "while (ready) {\n\twork()\n}",
  );
  assertFormatCase(
    "for (;;)\n{\n\twork()\n}",
    "for (;;) {\n\twork()\n}",
  );
  assertFormatCase(
    "do {\n\twork()\n}\nwhile (ready)",
    "do {\n\twork()\n} while (ready)",
  );
  assertFormatCase(
    "switch (mode)\n{\n\tcase 1:\n\t\twork();\n}",
    "switch (mode) {\n\tcase 1:\n\t\twork();\n}",
  );
  assertFormatCase(
    "if (`line\nbreak`) { work(); }",
    "if (`line\nbreak`) { work(); }",
  );
  assertFormatCase(
    "if (ready) // note\n{\n\twork()\n}",
    "if (ready) // note\n{\n\twork()\n}",
  );
  assertFormatCase(
    "if (ready) { // note\n\twork()\n}",
    "if (ready) { // note\n\twork()\n}",
  );
  assertFormatCase(
    "if (a) {\n\ta()\n} // between\nelse {\n\tb()\n}",
    "if (a) {\n\ta()\n} // between\nelse {\n\tb()\n}",
  );

  const asiRaw = "function probe() {\nreturn\n{ value: 1 }\n}";
  const runProbe = (source) => Function(`"use strict";\n${source}\nreturn probe();`)();
  const before = runProbe(asiRaw);
  const asiFormatted = formatEventSource(asiRaw, { start: 0, end: 0 });
  assert.equal(before, undefined);
  assert.equal(runProbe(asiFormatted.text), undefined);
  assert.doesNotMatch(asiFormatted.text, /return \{/u);
  assertFormatCase(asiRaw, asiFormatted.text);

  const objectBlock = [
    "Block {",
    "\tbefore() {",
    "\t\tconst row = { a: 1, b: `{text}` };",
    "\t\tconst { a } = row;",
    "\t\tconst sample = \"} else {\";",
    "\t\tconst matched = /[{}]/.test(sample);",
    "\t}",
    "}",
  ].join("\n");
  assertFormatCase( objectBlock, objectBlock);

  const partialIf = "if (x) {";
  const partialArrow = "() => {";
  assert.equal(formatEventSource(partialIf, { start: partialIf.length, end: partialIf.length }).text, partialIf);
  assert.equal(formatEventSource(partialArrow, { start: partialArrow.length, end: partialArrow.length }).text, partialArrow);

  const workToken = "work";
  const braceRaw = "if (ready)\n{\n\twork()\n}";
  const workStart = braceRaw.indexOf(workToken);
  const workEnd = workStart + workToken.length;
  const workSelected = formatEventSource(braceRaw, { start: workStart, end: workEnd });
  assert.equal(workSelected.text, "if (ready) {\n\twork()\n}");
  assert.equal(workSelected.text.slice(workSelected.start, workSelected.end), workToken);
});

function scenarioMethodBody(source, neatBody) {
  return {
    raw: [
      "Block {",
      "\tbefore() {",
      `\t\t${source.replace(/\n/g, "\n\t\t")}`,
      "\t}",
      "}",
    ].join("\n"),
    neat: [
      "Block {",
      "\tbefore() {",
      `\t\t${neatBody.replace(/\n/g, "\n\t\t")}`,
      "\t}",
      "}",
    ].join("\n"),
  };
}

function assertValidScenario(innerRaw, innerNeat) {
  const { raw, neat } = scenarioMethodBody(innerRaw, innerNeat);
  assertFormatCase(raw, neat);
  assert.deepEqual(inspectEventSource(raw), []);
  assert.deepEqual(inspectEventSource(neat), []);
}

test("склейка вложенных блоков и отступы аргументов за один проход", () => {
  const nestedIf = scenarioMethodBody(
    "if (ready)\n{\n\twork()\n}",
    "if (ready) {\n\twork()\n}",
  );
  assertFormatCase(nestedIf.raw, nestedIf.neat);

  const nestedElseChain = scenarioMethodBody(
    [
      "if (a) {",
      "\ta()",
      "}",
      " else {",
      "\tb()",
      "}",
    ].join("\n"),
    [
      "if (a) {",
      "\ta()",
      "} else {",
      "\tb()",
      "}",
    ].join("\n"),
  );
  assertFormatCase(nestedElseChain.raw, nestedElseChain.neat);

  assertFormatCase(
    scenarioMethodBody(
      "try\n{\n\twork()\n}\ncatch\n{\n\trecover()\n}\nfinally\n{\n\tcleanup()\n}",
      "try {\n\twork()\n} catch {\n\trecover()\n} finally {\n\tcleanup()\n}",
    ).raw,
    scenarioMethodBody(
      "try\n{\n\twork()\n}\ncatch\n{\n\trecover()\n}\nfinally\n{\n\tcleanup()\n}",
      "try {\n\twork()\n} catch {\n\trecover()\n} finally {\n\tcleanup()\n}",
    ).neat,
  );

  const callNeat = scenarioMethodBody(
    "work(\n\ta,\n\tb\n)",
    "work(\n\ta,\n\tb\n)",
  );
  assertFormatCase(callNeat.raw, callNeat.neat);

  assertFormatCase(
    scenarioMethodBody("work(\na,\nb\n)", "work(\n\ta,\n\tb\n)").raw,
    callNeat.neat,
  );

  const dataCall = scenarioMethodBody(
    "send(target, {\n\ttype: \"a\",\n\tdata: {\n\t\tn: 1,\n\t\tm: 2,\n\t},\n})",
    "send(target, {\n\ttype: \"a\",\n\tdata: {\n\t\tn: 1,\n\t\tm: 2,\n\t},\n})",
  );
  assertFormatCase(dataCall.raw, dataCall.neat);

  const messyBlock = scenarioMethodBody(
    [
      "if (ready) {",
      "\twork(\n\ta,\n\tb\n)",
      "}",
    ].join("\n"),
    [
      "if (ready) {",
      "\twork(\n\t\ta,\n\t\tb\n\t)",
      "}",
    ].join("\n"),
  );
  assertFormatCase(messyBlock.raw, messyBlock.neat);

  const foreachNested = scenarioMethodBody(
    "items.forEach(() => { work()\n})",
    "items.forEach(() => {\n\twork()\n})",
  );
  assertFormatCase(foreachNested.raw, foreachNested.neat);

  const workToken = "else";
  const elseRaw = nestedElseChain.raw;
  const elseStart = elseRaw.indexOf(workToken);
  const elseEnd = elseStart + workToken.length;
  const elseSelected = formatEventSource(elseRaw, { start: elseStart, end: elseEnd });
  assert.equal(elseSelected.text, nestedElseChain.neat);
  assert.equal(elseSelected.text.slice(elseSelected.start, elseSelected.end), workToken);
  assert.deepEqual(formatEventSource(elseSelected.text, elseSelected), elseSelected);

  const braceAt = nestedIf.raw.indexOf("\n\t\t{") + 3;
  const caretOnBrace = formatEventSource(nestedIf.raw, { start: braceAt, end: braceAt });
  assert.equal(caretOnBrace.text, nestedIf.neat);
  assert.deepEqual(formatEventSource(caretOnBrace.text, caretOnBrace), caretOnBrace);
});

test("самостоятельный блок не склеивается с предыдущей инструкцией", () => {
  assertValidScenario(
    "let pending\n{\n\tpending = 1\n}",
    "let pending\n{\n\tpending = 1\n}",
  );
  assertValidScenario(
    "this.state.ready\n{\n\tthis.state.ready = true\n}",
    "this.state.ready\n{\n\tthis.state.ready = true\n}",
  );
  assertValidScenario(
    "work()\n{\n\twork()\n}",
    "work()\n{\n\twork()\n}",
  );

  const runMethodProbe = (body) => Function(
    `"use strict";\nclass Block {\n\tbefore() {\n\t\t${body}\n\t}\n}\nreturn new Block().before();`,
  )();
  const asiInline = "return { value: 1 }";
  const asiBroken = "return\n{ value: 1 }";
  assert.equal(runMethodProbe(asiBroken), undefined);
  const { raw: asiRaw, neat: asiNeat } = scenarioMethodBody(asiBroken, asiBroken);
  const asiFormatted = formatEventSource(asiRaw, { start: 0, end: 0 });
  assert.equal(asiFormatted.text, asiNeat);
  assert.equal(runMethodProbe(asiBroken), undefined);
  assert.doesNotMatch(asiFormatted.text, /return \{/u);
  const { raw: inlineRaw, neat: inlineNeat } = scenarioMethodBody(asiInline, asiInline);
  assertFormatCase(inlineRaw, inlineNeat);
  assert.deepEqual(runMethodProbe(asiInline), { value: 1 });

  assertFormatCase(
    "if (ready)\n{\n\twork()\n}",
    "if (ready) {\n\twork()\n}",
  );
  assertFormatCase(
    "function work()\n{\n\treturn 1\n}",
    "function work() {\n\treturn 1\n}",
  );
  assertFormatCase(
    "if (ready) // why\n{\n\twork()\n}",
    "if (ready) // why\n{\n\twork()\n}",
  );
});

test("пропуск обязательного аргумента известного вызова виден до запуска", () => {
  const source = [
    "Clock {",
    "\tmain() {",
    "\t\tif (this.tick === 99) {",
    "\t\t\tNetwork.red_1.get();",
    "\t\t\tNetwork.red_1.pulse(signal);",
    "\t\t\tNetwork.red_1.set(signal);",
    "\t\t\tNetwork.red_1.clear();",
    "\t\t\tNetwork.red_1.pulse(signal, 10);",
    "\t\t\tNetwork.red_1.read();",
    "\t\t\tNetwork.red_1.set(signal,);",
    "\t\t\tNetwork.red_1.get(signal,);",
    "\t\t\tNetwork.red_1.pulse(signal,);",
    "\t\t\tNetwork.red_1.get(\"a, b\");",
    "\t\t\tNetwork.red_1.get(/* a, b */);",
    "\t\t\tNetwork.red_1.set(`a, ${b}, c`);",
    "\t\t\tNetwork.red_1.set(foo(1, 2, 3));",
    "\t\t\tNetwork.red_1.set(Network.red_1.get(), 1);",
    "\t\t\tNetwork.red_1.pulse(signal, ...rest);",
    "\t\t\tNetwork.red_1.get(...signals);",
    "\t\t\tNetwork.red_1.get(...[]);",
    "\t\t\tNetwork.red_1.set(...[signal]);",
    "\t\t\tNetwork.red_1.pulse(...[signal]);",
    "\t\t\tNetwork.red_1.pulse(...[signal, 10]);",
    "\t\t\tthis.helper();",
    "\t\t\tthis.send();",
    "\t\t\tthis.send(target);",
    "\t\t\tthis.send(target, { type: \"a\", data: { n: 1, m: 2 } });",
    "\t\t\tthis.messages.getNew();",
    "\t\t\tthis.messages.getAll();",
    "\t\t\tconst text = \"Network.red_1.get()\";",
    "\t\t\t// Network.red_1.get()",
    "\t\t\tconst nested = `${Network.red_1.pulse()}`;",
    "\t\t\trows[0].Network.red_1.get();",
    "\t\t\tNetwork.red_1?.get();",
    "\t\t}",
    "\t}",
    "\thelper() {}",
    "}",
  ].join("\n");
  const issues = inspectEventSource(source);
  assert.deepEqual(issues.map((issue) => issue.message), [
    "У get не хватает аргумента signal.",
    "У pulse не хватает аргумента value.",
    "У pulse не хватает аргумента value.",
    "У get не хватает аргумента signal.",
    "У get не хватает аргумента signal.",
    "У get не хватает аргумента signal.",
    "У pulse не хватает аргумента value.",
    "У send не хватает аргументов target и message.",
    "У send не хватает аргумента message.",
    "У pulse не хватает аргументов signal и value.",
    "У get не хватает аргумента signal.",
  ]);
  assert.ok(issues.every((issue) => issue.code === "missing-argument" && issue.block === "Clock"));
  assert.equal(source.slice(issues[0].range.start, issues[0].range.end), "Network.red_1.get()");
  assert.equal(source.slice(issues[3].range.start, issues[3].range.end), "Network.red_1.get(/* a, b */)");
  assert.equal(source.slice(issues[4].range.start, issues[4].range.end), "Network.red_1.get()");
  assert.equal(source.slice(issues[9].range.start, issues[9].range.end), "Network.red_1.pulse()");
  assert.equal(source.slice(issues[10].range.start, issues[10].range.end), "Network.red_1?.get()");
  assert.deepEqual(inspectEventSource("Block { main() { this.helper(1, 2); Network.red_1.set(Signal.Signals.signal_A); } }"), []);
  const syntax = inspectEventSource("Block { main() { Network.red_1.get( } }");
  assert.equal(syntax.some((issue) => issue.code === "missing-argument"), false);
  assert.equal(syntax[0].code, "invalid-script");
});
