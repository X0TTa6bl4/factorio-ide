import assert from "node:assert/strict";
import test from "node:test";
import { Circuit, Constant, EventCombinator, Signal } from "../../../src/index.js";
import { compileBoundSources } from "../../../src/event-script.js";
import { formatEventSource, inspectEventSource } from "../../../src/event-editing.js";
import { runPrepare } from "../../../src/scenario.js";
import {
  NESTED_EVENT_BENCH_GROUPS,
  eventNestedBenchSource,
} from "../../browser/performance/editor-timing/nested-event-source.mjs";

const A = Signal.Signals.signal_A;

function count(signal, constant) {
  return { signal, constant };
}

function assertFormatPair(raw, neat, selection = { start: 0, end: 0 }) {
  const formatted = formatEventSource(raw, selection);
  assert.equal(formatted.text, neat, "первый проход");
  assert.deepEqual(inspectEventSource(formatted.text), inspectEventSource(raw), "диагностика");
  assert.deepEqual(formatEventSource(formatted.text, formatted), formatted, "идемпотентность");
}

function reviewClassMain(inner, indent = "\t") {
  const body = inner.split("\n").map((line) => {
    if (!line) return "";
    const extra = (line.match(/^\t*/u) ?? [""])[0];
    const stripped = line.slice(extra.length);
    return indent.repeat(2 + extra.length) + stripped;
  }).join("\n");
  return [
    "export class Review extends EventCombinator {",
    `${indent}main() {`,
    body,
    `${indent}}`,
    "}",
  ].join("\n");
}

function reviewWholeDocumentSpaced(source, indent) {
  return source.replace(/\t/gu, indent);
}

function wrapCase(entry) {
  if (entry.whole) return entry.input;
  return reviewClassMain(entry.input);
}

function wrapExpected(entry) {
  if (entry.whole) return entry.expected;
  return reviewClassMain(entry.expected);
}

/** @type {Array<{ id: string, whole?: boolean, input: string, expected: string, outcome?: object }>} */
const FORMAT_OK = [
  { id: "F01", input: "if (this.nextTick === 1) {\n\tNetwork.red_1.set(Signal.Signals.signal_A, 1); } else {\n\tNetwork.red_1.set(Signal.Signals.signal_A, 0);\n}", expected: "if (this.nextTick === 1) {\n\tNetwork.red_1.set(Signal.Signals.signal_A, 1);\n} else {\n\tNetwork.red_1.set(Signal.Signals.signal_A, 0);\n}", outcome: { signal: 1 } },
  { id: "F02", input: "if (this.nextTick === 1)\n{\n\tNetwork.red_1.set(Signal.Signals.signal_A, 1);\n}\nelse\n{\n\tNetwork.red_1.set(Signal.Signals.signal_A, 0);\n}", expected: "if (this.nextTick === 1) {\n\tNetwork.red_1.set(Signal.Signals.signal_A, 1);\n} else {\n\tNetwork.red_1.set(Signal.Signals.signal_A, 0);\n}", outcome: { signal: 1 } },
  { id: "F03", input: "if (this.nextTick === 1) {\n\tthis.state.total = 1;\n} \n  \nelse {\n\tthis.state.total = 0;\n}", expected: "if (this.nextTick === 1) {\n\tthis.state.total = 1;\n} else {\n\tthis.state.total = 0;\n}", outcome: { state: { total: 1 } } },
  { id: "F04", input: "if (this.nextTick > 0) {\n\tif (this.nextTick === 0) {\n\t\tthis.state.total = 0; }else if (this.nextTick === 1) {\n\t\tthis.state.total = 1;\n\t} else {\n\t\tthis.state.total = 2;\n\t}\n}", expected: "if (this.nextTick > 0) {\n\tif (this.nextTick === 0) {\n\t\tthis.state.total = 0;\n\t} else if (this.nextTick === 1) {\n\t\tthis.state.total = 1;\n\t} else {\n\t\tthis.state.total = 2;\n\t}\n}", outcome: { state: { total: 1 } } },
  { id: "F05", input: "let n = 0;\nfor (let i = 0; i < 3; i++)\n{\n\tn += i; }\nthis.state.total = n;", expected: "let n = 0;\nfor (let i = 0; i < 3; i++) {\n\tn += i;\n}\nthis.state.total = n;", outcome: { state: { total: 3 } } },
  { id: "F06", input: "let n = 0;\nfor (const value of [1, 2]) { n += value;\n}\nthis.state.total = n;", expected: "let n = 0;\nfor (const value of [1, 2]) {\n\tn += value;\n}\nthis.state.total = n;", outcome: { state: { total: 3 } } },
  { id: "F07", input: "const values = { a: 1, b: 2 };\nlet n = 0;\nfor (const key in values)\n{\n\tn += values[key]; }\nthis.state.total = n;", expected: "const values = { a: 1, b: 2 };\nlet n = 0;\nfor (const key in values) {\n\tn += values[key];\n}\nthis.state.total = n;", outcome: { state: { total: 3 } } },
  { id: "F08", input: "let n = 0;\nwhile (n < 2)\n{\n\tn++;\n}\n{\n\tn += 1;\n}\nthis.state.total = n;", expected: "let n = 0;\nwhile (n < 2) {\n\tn++;\n}\n{\n\tn += 1;\n}\nthis.state.total = n;", outcome: { state: { total: 3 } } },
  { id: "F09", input: "let n = 0;\ndo {\n\tn++;\n}\nwhile (n < 2);\nwhile (n < 3) {\n\tn++;\n}\nthis.state.total = n;", expected: "let n = 0;\ndo {\n\tn++;\n} while (n < 2);\nwhile (n < 3) {\n\tn++;\n}\nthis.state.total = n;", outcome: { state: { total: 3 } } },
  { id: "F10", input: "switch (this.nextTick)\n{\n\tcase 1:\n\t\tthis.state.total = 1;\n\t\tbreak;\n\tdefault:\n\t\tthis.state.total = 0; }\n", expected: "switch (this.nextTick) {\n\tcase 1:\n\t\tthis.state.total = 1;\n\t\tbreak;\n\tdefault:\n\t\tthis.state.total = 0;\n}\n", outcome: { state: { total: 1 } } },
  { id: "F11", input: "let n = 0;\ntry\n{\n\tthrow new Error(\"local\"); }\ncatch\n{\n\tn = 2; }\nfinally\n{\n\tn++; }\nthis.state.total = n;", expected: "let n = 0;\ntry {\n\tthrow new Error(\"local\");\n} catch {\n\tn = 2;\n} finally {\n\tn++;\n}\nthis.state.total = n;", outcome: { state: { total: 3 } } },
  { id: "F12", input: "try {\n\tthrow new Error(\"local\"); }\ncatch (error)\n{\n\tthis.state.total = error.message === \"local\" ? 1 : 0; }", expected: "try {\n\tthrow new Error(\"local\");\n} catch (error) {\n\tthis.state.total = error.message === \"local\" ? 1 : 0;\n}", outcome: { state: { total: 1 } } },
  { id: "F13", input: "function count(value)\n{\n\treturn value + 1; }\nthis.state.total = count(2);", expected: "function count(value) {\n\treturn value + 1;\n}\nthis.state.total = count(2);", outcome: { state: { total: 3 } } },
  { id: "F14", input: "let n = 0;\n[1, 2].forEach(value => { n += value;\n});\nthis.state.total = n;", expected: "let n = 0;\n[1, 2].forEach(value => {\n\tn += value;\n});\nthis.state.total = n;", outcome: { state: { total: 3 } } },
  { id: "F15", whole: true, input: "export class Review extends EventCombinator\n{\n\tmain()\n\t{\n\t\tthis.state.total = 1; }\n}", expected: "export class Review extends EventCombinator {\n\tmain() {\n\t\tthis.state.total = 1;\n\t}\n}", outcome: { state: { total: 1 } } },
  { id: "F16", whole: true, input: "Review\n{\n\ttotal = 0;\n\tmain()\n\t{\n\t\tthis.total += 1; }\n}", expected: "Review {\n\ttotal = 0;\n\tmain() {\n\t\tthis.total += 1;\n\t}\n}", outcome: { state: { total: 1 } } },
  { id: "S01", input: "let n = 0;\nif (this.nextTick === 1) { n = 1; }\nif (n === 2) {}\nthis.state.total = n;", expected: "let n = 0;\nif (this.nextTick === 1) { n = 1; }\nif (n === 2) {}\nthis.state.total = n;", outcome: { state: { total: 1 } } },
  { id: "S02", input: "if (this.nextTick === 1) this.state.total = 1;", expected: "if (this.nextTick === 1) this.state.total = 1;", outcome: { state: { total: 1 } } },
  { id: "S03", input: "let n\n{\n\tn = 2;\n}\nthis.state.total = n;", expected: "let n\n{\n\tn = 2;\n}\nthis.state.total = n;", outcome: { state: { total: 2 } } },
  { id: "S04", input: "let n = 0;\nfunction count() { n++; }\ncount()\n{\n\tn += 2;\n}\nthis.state.total = n;", expected: "let n = 0;\nfunction count() { n++; }\ncount()\n{\n\tn += 2;\n}\nthis.state.total = n;", outcome: { state: { total: 3 } } },
  { id: "S05", input: "const phases = { do: 2 };\nlet n = phases.do\n{\n\tn++;\n}\nthis.state.total = n;", expected: "const phases = { do: 2 };\nlet n = phases.do\n{\n\tn++;\n}\nthis.state.total = n;", outcome: { state: { total: 3 } } },
  { id: "S06", input: "function value() {\n\treturn\n\t{ value: 1 }\n}\nthis.state.total = value() === undefined ? 1 : 0;", expected: "function value() {\n\treturn\n\t{ value: 1 }\n}\nthis.state.total = value() === undefined ? 1 : 0;", outcome: { state: { total: 1 } } },
  { id: "S07", input: "function value() {\n\treturn { value: 1 };\n}\nthis.state.total = value().value;", expected: "function value() {\n\treturn { value: 1 };\n}\nthis.state.total = value().value;", outcome: { state: { total: 1 } } },
  { id: "S08", input: "const pair = () => ({ a: 2, b: 1 });\nconst { a, b } = pair();\nthis.state.total = a + b;", expected: "const pair = () => ({ a: 2, b: 1 });\nconst { a, b } = pair();\nthis.state.total = a + b;", outcome: { state: { total: 3 } } },
  { id: "S09", input: "function sum(items) { return items[0] + items[1]; }\nthis.state.total = sum(\n\t[\n\t\t1,\n\t\t2\n\t]\n);", expected: "function sum(items) { return items[0] + items[1]; }\nthis.state.total = sum(\n\t[\n\t\t1,\n\t\t2\n\t]\n);", outcome: { state: { total: 3 } } },
  { id: "S10", input: "const s = \"} else {\";\nconst label = `row ${this.nextTick}\\n{tail}`;\nconst matched = /a{2}/.test(\"aa\");\nthis.state.total = s.length + (label.includes(\"{tail}\") && matched ? 1 : 0);", expected: "const s = \"} else {\";\nconst label = `row ${this.nextTick}\\n{tail}`;\nconst matched = /a{2}/.test(\"aa\");\nthis.state.total = s.length + (label.includes(\"{tail}\") && matched ? 1 : 0);", outcome: { state: { total: 9 } } },
  { id: "S11", whole: true, input: "export class Review extends EventCombinator {\n\tmain() {\n\t\tif (this.nextTick === 1) { this.state.label = `one\ntwo`; }\n\t}\n}", expected: "export class Review extends EventCombinator {\n\tmain() {\n\t\tif (this.nextTick === 1) { this.state.label = `one\ntwo`; }\n\t}\n}", outcome: { state: { label: "one\ntwo" } } },
  { id: "S12", input: "if (this.nextTick === 1) // условие\n{\n\tthis.state.total = 1;\n}", expected: "if (this.nextTick === 1) // условие\n{\n\tthis.state.total = 1;\n}", outcome: { state: { total: 1 } } },
  { id: "S13", input: "if (this.nextTick === 1) {\n\tthis.state.total = 1;\n}\n/* fallback */\nelse {\n\tthis.state.total = 0;\n}", expected: "if (this.nextTick === 1) {\n\tthis.state.total = 1;\n}\n/* fallback */\nelse {\n\tthis.state.total = 0;\n}", outcome: { state: { total: 1 } } },
  { id: "S14", input: "const a = 1;\n\nthis.state.total = a;", expected: "const a = 1;\n\nthis.state.total = a;", outcome: { state: { total: 1 } } },
  { id: "S15", input: "this.state.total = 1; Network.red_1.set(Signal.Signals.signal_A, 2);", expected: "this.state.total = 1; Network.red_1.set(Signal.Signals.signal_A, 2);", outcome: { state: { total: 1 }, signal: 2 } },
];

/** @type {Array<{ id: string, input: string, code: string }>} */
const FORMAT_GUARD = [
  { id: "E01", input: "export class Review extends EventCombinator {\n\tmain() {\n\t\tNetwork.red_1.set(Signal.Signals.signal_A, 1) Network.red_1.set(Signal.Signals.signal_A, 2)\n\t}\n}", code: "invalid-script" },
  { id: "E02", input: "export class Review extends EventCombinator {\n\tmain() {\n\t\tif (this.nextTick === 1) {", code: "invalid-script" },
  { id: "E03", input: "export class Review extends EventCombinator {\n\tmain() {\n\t\tNetwork.red_1.set(Signal.Signals.signal_A,", code: "invalid-script" },
  { id: "E04", input: "export class Review extends EventCombinator {\n\tmain() {\n\t\t/* } else {", code: "invalid-script" },
  { id: "E05", input: "import thing from '/thing.js';\nexport class Review extends EventCombinator {\n\tmain() {}\n}", code: "invalid-script" },
  { id: "E06", input: "Review {\n\ttotal = 0;\n\tmain() {\n\t\tthis.total += 1;", code: "unclosed-block" },
];

test("матрица 0005: текст форматирования и идемпотентность", () => {
  for (const entry of FORMAT_OK) {
    assertFormatPair(wrapCase(entry), wrapExpected(entry));
  }
});

test("матрица 0005: защитная диагностика", () => {
  for (const entry of FORMAT_GUARD) {
    const before = inspectEventSource(entry.input);
    assert.ok(before.some((issue) => issue.code === entry.code), entry.id);
    const formatted = formatEventSource(entry.input, { start: 0, end: 0 });
    const after = inspectEventSource(formatted.text);
    assert.ok(after.some((issue) => issue.code === entry.code), `${entry.id} после форматирования`);
  }
});

function scriptExecutor(classes) {
  const shadows = classes.map((Class) => new Class({}));
  return {
    replayInit: true,
    prepare(request) {
      const events = request.devices.filter((view) => view.event === true);
      const byId = new Map();
      events.forEach((view, index) => byId.set(view.id, shadows[index]));
      return runPrepare({ ...request, profile: "base" }, byId);
    },
  };
}

async function runClassScenario(source) {
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  circuit.add(new Constant({ enabled: true, red_output: red, signals: [count(A, 0)] }));
  const event = circuit.add(new EventCombinator({}));
  circuit.setEventNetworks(event, [{ name: "red_1", network: red }]);
  const engineHref = new URL("../../../src/index.js", import.meta.url).href;
  const compiled = compileBoundSources([{ id: circuit.deviceId(event), source }], engineHref);
  assert.equal(compiled.ok, true, compiled.message);
  const loaded = await import(`data:text/javascript,${encodeURIComponent(compiled.moduleSource)}`);
  const simulation = await circuit.createSimulation({ executor: scriptExecutor(loaded.devices) });
  await simulation.step();
  return {
    state: simulation.device(event).state,
    signal: simulation.read(red, A),
  };
}

test("матрица 0005: семантика класса Review", async () => {
  for (const entry of FORMAT_OK.filter((item) => !item.whole)) {
    const raw = wrapCase(entry);
    const neat = wrapExpected(entry);
    const fromRaw = await runClassScenario(raw);
    const fromNeat = await runClassScenario(neat);
    const formatted = formatEventSource(raw, { start: 0, end: 0 });
    const fromFormatted = await runClassScenario(formatted.text);
    const pick = (view) => {
      const out = {};
      if (Object.hasOwn(entry.outcome, "state")) out.state = view.state;
      if (Object.hasOwn(entry.outcome, "signal")) out.signal = view.signal;
      return out;
    };
    assert.deepEqual(pick(fromRaw), entry.outcome, `${entry.id} исходник`);
    assert.deepEqual(pick(fromNeat), entry.outcome, `${entry.id} ожидание`);
    assert.deepEqual(pick(fromFormatted), entry.outcome, `${entry.id} после форматирования`);
  }
});

test("матрица 0006: S04 и склейка заголовков при пробельных отступах", async () => {
  const s04 = FORMAT_OK.find((item) => item.id === "S04");
  assert.ok(s04);
  const neat = reviewClassMain(s04.expected);
  for (const indent of ["  ", "    ", "\t"]) {
    const raw = reviewClassMain(s04.input, indent);
    assertFormatPair(raw, neat);
    assert.ok(!/\ncount\(\) \{/u.test(formatEventSource(raw, { start: 0, end: 0 }).text));
    const view = await runClassScenario(formatEventSource(raw, { start: 0, end: 0 }).text);
    assert.deepEqual({ state: view.state }, s04.outcome);
  }
  for (const id of ["F15", "F16"]) {
    const entry = FORMAT_OK.find((item) => item.id === id);
    assert.ok(entry?.whole);
    assertFormatPair(reviewWholeDocumentSpaced(entry.input, "    "), entry.expected);
  }
});

test("стенд P03: вложенный сценарий форматируется идемпотентно", () => {
  const source = eventNestedBenchSource(NESTED_EVENT_BENCH_GROUPS.medium);
  const caret = { start: source.length >> 1, end: source.length >> 1 };
  const once = formatEventSource(source, caret);
  const twice = formatEventSource(once.text, { start: once.start, end: once.end });
  assert.notEqual(once.text, source);
  assert.equal(twice.text, once.text);
  assert.equal(inspectEventSource(once.text).diagnostics?.length ?? 0, 0);
});

test("матрица 0005: семантика целых документов F15 и S11", async () => {
  for (const id of ["F15", "S11"]) {
    const entry = FORMAT_OK.find((item) => item.id === id);
    assert.ok(entry?.whole);
    const formatted = formatEventSource(entry.input, { start: 0, end: 0 });
    assert.equal(formatted.text, entry.expected);
    const view = await runClassScenario(formatted.text);
    const pick = { state: view.state };
    if (entry.outcome?.signal != null) pick.signal = view.signal;
    assert.deepEqual(pick, entry.outcome, id);
  }
});