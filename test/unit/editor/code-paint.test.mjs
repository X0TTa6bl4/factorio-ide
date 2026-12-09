import assert from "node:assert/strict";
import test from "node:test";

import {
  blockMarkLines,
  changedLineSpan,
  paintConfiguration,
  paintJavaScript,
} from "../../../pages/code-paint.js";

function marked(parts, className) {
  return parts.filter((part) => part.className === className).map((part) => part.text);
}

test("конфигурация отличает слово, тип, поле, путь, число и комментарий", () => {
  const parts = paintConfiguration(`constant source = new Constant({
  red_output: red_1,
  signals: [{ signal: Signal.Logistic.wooden_chest, constant: 3 }]
})
// заметка
`);
  assert.deepEqual(marked(parts, "kw"), ["constant", "new"]);
  assert.ok(marked(parts, "type").includes("Constant"));
  assert.ok(marked(parts, "type").includes("Signal"));
  assert.ok(marked(parts, "prop").includes("red_output"));
  assert.ok(marked(parts, "prop").includes("constant"));
  assert.deepEqual(marked(parts, "path"), ["Logistic", "wooden_chest"]);
  assert.deepEqual(marked(parts, "num"), ["3"]);
  assert.deepEqual(marked(parts, "cmt"), ["// заметка"]);
});

test("вызов комбинатора подсвечивает тип и поле", () => {
  const parts = paintConfiguration("Arithmetic({ red_input: red_1 })");
  assert.ok(marked(parts, "type").includes("Arithmetic"));
  assert.ok(marked(parts, "prop").includes("red_input"));
});

test("диагностика подчёркивает путь, не дублирует символы и отмечает конец текста", () => {
  const text = "Decider({ when_true: [{ signal: SSignal.Signals.signal_A, constant: 1.5 }] })";
  const pathStart = text.indexOf("SSignal.Signals.signal_A");
  const valueStart = text.indexOf("1.5");
  const parts = paintConfiguration(text, [
    { range: { start: pathStart, end: pathStart + "SSignal.Signals.signal_A".length } },
    { range: { start: valueStart, end: valueStart + 3 } },
    { range: { start: valueStart, end: valueStart + 1 } },
  ]);
  assert.equal(parts.map((part) => part.text).join(""), text);
  const path = parts.filter((part) => part.className.includes("err") && part.text !== "1.5" && !part.text.startsWith("1"));
  assert.equal(path.map((part) => part.text).join(""), "SSignal.Signals.signal_A");
  assert.ok(path.some((part) => part.className.includes("type")));
  assert.ok(path.some((part) => part.className.includes("path")));
  assert.equal(parts.filter((part) => part.className.includes("num")).map((part) => part.text).join(""), "1.5");
  assert.ok(parts.some((part) => part.className.includes("num") && part.className.includes("err")));

  const end = paintConfiguration("Arithmetic({", [
    { range: { start: "Arithmetic({".length, end: "Arithmetic({".length } },
  ]);
  assert.equal(end.map((part) => part.text).join(""), "Arithmetic({");
  assert.equal(end.at(-1).className, "err-point");
  assert.equal(end.at(-1).text, "");
  const chosen = paintConfiguration("Arithmetic({", [
    { range: { start: "Arithmetic({".length, end: "Arithmetic({".length }, selected: true },
  ]);
  assert.equal(chosen.at(-1).className, "err-point err-selected");

  const clear = paintConfiguration("Arithmetic({ red_input: red_1 })");
  assert.equal(clear.some((part) => part.className.includes("err")), false);

  const call = "Arithmetic({ left_operand: { constant: 1 } })";
  const paren = call.lastIndexOf(")");
  const shared = paintConfiguration(call, [
    { range: { start: paren, end: paren + 1 }, precise: true },
    { range: { start: paren, end: paren + 1 }, precise: true, selected: true },
  ]);
  assert.equal(shared.map((part) => part.text).join(""), call);
  assert.equal(shared.filter((part) => part.className.split(" ").includes("err")).map((part) => part.text).join(""), ")");
  assert.equal(shared.some((part) => part.className.includes("err-point")), false);
  assert.equal(shared.some((part) => part.text === ")" && part.className.includes("err-selected")), true);
});

test("сценарий отличает ключевые слова JavaScript и строку", () => {
  const parts = paintJavaScript(`export class Arrival extends EventCombinator {
  main() {
    if (this.nextTick === 1) return "a<b";
  }
}
// "не строка"
`);
  assert.ok(marked(parts, "kw").includes("export"));
  assert.ok(marked(parts, "kw").includes("class"));
  assert.ok(marked(parts, "kw").includes("this"));
  assert.deepEqual(marked(parts, "type"), ["Arrival", "EventCombinator"]);
  assert.deepEqual(marked(parts, "num"), ["1"]);
  assert.deepEqual(marked(parts, "cmt"), ["// \"не строка\""]);
  assert.deepEqual(marked(parts, "str"), ["\"a<b\""]);
});

test("методы сценария окрашены отдельно от имён, строки и комментария", () => {
  const text = [
    "Block {",
    "\tbefore() {",
    "\t\tif (this.tick === 2) quiet = 1",
    "\t}",
    "\tafter() {}",
    "\tgate() {",
    "\t\tconst note = \"before()\"",
    "\t\t// after()",
    "\t}",
    "}",
  ].join("\n");
  const parts = paintJavaScript(text);
  assert.equal(parts.map((part) => part.text).join(""), text);
  assert.ok(parts.some((part) => part.className === "method" && part.text === "before"));
  assert.ok(parts.some((part) => part.className === "method" && part.text === "after"));
  assert.ok(parts.some((part) => part.className === "method" && part.text === "gate"));
  assert.equal(parts.some((part) => part.className === "method" && part.text === "quiet"), false);
  assert.equal(parts.some((part) => part.className === "method" && part.text === "note"), false);
  assert.ok(parts.some((part) => part.className === "str" && part.text.includes("before()")));
  assert.ok(parts.some((part) => part.className === "cmt" && part.text.includes("after()")));
  const start = text.indexOf("quiet");
  const marked = paintJavaScript(text, [{ range: { start, end: start + "quiet".length }, precise: true }]);
  assert.equal(marked.map((part) => part.text).join(""), text);
  assert.equal(marked.filter((part) => part.className.split(" ").includes("err")).map((part) => part.text).join(""), "quiet");
});

test("диапазон изменённых физических строк сжимается префиксом и суффиксом", () => {
  assert.equal(changedLineSpan("a\nb\nc", "a\nb\nc"), null);
  assert.deepEqual(changedLineSpan("a\nb\nc", "a\nx\nc"), { from: 1, to: 1, lineDelta: 0 });
  assert.deepEqual(changedLineSpan("a\nb\nc", "a\nb\nx\nc"), { from: 2, to: 2, lineDelta: 1 });
  assert.deepEqual(changedLineSpan("a\nb\nx\nc", "a\nb\nc"), { from: 0, to: -1, lineDelta: -1 });
  assert.deepEqual(changedLineSpan("a", "b"), { from: 0, to: 0, lineDelta: 0 });
  assert.deepEqual(changedLineSpan("", "x"), { from: 0, to: 0, lineDelta: 0 });
  assert.deepEqual(changedLineSpan("a\n🙂\nb", "a\n🙂\nc"), { from: 2, to: 2, lineDelta: 0 });
  assert.deepEqual(changedLineSpan("a\nb\nc", "\na\nb\nc"), { from: 0, to: 0, lineDelta: 1 });
  assert.deepEqual(changedLineSpan("\na\nb\nc", "a\nb\nc"), { from: 0, to: -1, lineDelta: -1 });
});

test("ошибка блока отмечает строку заголовка и не подчёркивает значение", () => {
  const text = "Decider({ conditions: [] })\nConstant({ enabled: true, signals: [] })";
  const header = text.indexOf("Decider");
  const item = {
    binding: "block",
    precise: false,
    range: { start: text.indexOf("{"), end: text.indexOf(")") + 1 },
    links: [{ start: header, end: header + "Decider".length, role: "block" }],
  };
  const parts = paintConfiguration(text, [item]);
  assert.equal(parts.some((part) => part.text === "Decider" && part.className.includes("err-related")), true);
  assert.equal(parts.some((part) => part.className.split(" ").includes("err")), false);
  assert.equal(parts.some((part) => part.text.includes("Constant") && part.className.includes("err")), false);
  assert.deepEqual(blockMarkLines(text, [item]), [1]);
});
