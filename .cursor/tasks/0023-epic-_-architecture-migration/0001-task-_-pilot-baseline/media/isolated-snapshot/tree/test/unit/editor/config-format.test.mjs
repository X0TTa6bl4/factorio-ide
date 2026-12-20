import assert from "node:assert/strict";
import test from "node:test";

import { createConfigurationEditor } from "../../../src/config-editor.js";
import { COMPACT_OBJECT_LIMIT, formatConfiguration, formatTypePreview } from "../../../src/config-format.js";
import { OBJECT_TYPES, formattingTypes } from "../../../src/config-schema.js";

const chest = "Signal.Logistic.wooden_chest";

function shape(editor) {
  const model = editor.model();
  if (!model) return null;
  return {
    devices: model.devices.map((item) => ({ name: item.name, kind: item.kind, config: item.config })),
    wires: model.wires,
    peers: model.peers,
  };
}

test("поля идут в порядке подсказок, модель и комментарии сохраняются", () => {
  const source = `Arithmetic({
  return: ${chest}, // выход
  // вход
  red_input: red_1,
  green_output: green_1,
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.SUM,
  left_operand: { signal: ${chest}, green: true, red: true }
})`;
  const formatted = formatConfiguration(source);
  assert.equal(formatted.changed, true);
  assert.equal(formatted.text, `Arithmetic({
	// вход
	red_input: red_1,
	green_output: green_1,
	left_operand: { red: true, green: true, signal: ${chest} },
	right_operand: { constant: 2 },
	operation: Arithmetic.Operation.SUM,
	return: ${chest} // выход
})
`);
  assert.equal(formatConfiguration(formatted.text).changed, false);
  assert.equal(formatConfiguration(formatted.text).text, formatted.text);
  const before = createConfigurationEditor({ text: source });
  const after = createConfigurationEditor({ text: formatted.text });
  assert.equal(before.diagnostics.length, 0);
  assert.equal(after.diagnostics.length, 0);
  assert.deepEqual(shape(after), shape(before));
});

test("вложенные типы упорядочиваются, state и неизвестные ключи остаются", () => {
  const source = `event clock = new EventCombinator({
  state: { zeta: 1, alpha: 2 }
})
Decider({
  when_true: [{ constant: 1, signal: ${chest} }],
  conditions: [{ logic: Decider.Logic.AND, operation: Decider.Operation.GT, right_operand: { constant: 0 }, left_operand: { signal: ${chest}, green: false, red: true } }],
  red_input: red_1
})
Selector({
  signal: ${chest},
  index: { constant: 0 },
  operation: Selector.Operation.SELECT,
  red_input: red_1,
  compare: Selector.Compare.EQ,
  sort: Selector.Sort.DESC
})
Constant({
  custom: 1,
  enabled: true,
  extra: 2,
  note: "a\\\\nb"
})`;
  const formatted = formatConfiguration(source);
  assert.equal(formatted.text, `event clock = new EventCombinator({
	state: { zeta: 1, alpha: 2 }
})

Decider({
	red_input: red_1,
	conditions: [{
		left_operand: { red: true, green: false, signal: ${chest} },
		right_operand: { constant: 0 },
		operation: Decider.Operation.GT,
		logic: Decider.Logic.AND
	}],
	when_true: [{ signal: ${chest}, constant: 1 }]
})

Selector({
	red_input: red_1,
	operation: Selector.Operation.SELECT,
	sort: Selector.Sort.DESC,
	index: { constant: 0 },
	compare: Selector.Compare.EQ,
	signal: ${chest}
})

Constant({
	enabled: true,
	custom: 1,
	extra: 2,
	note: "a\\\\nb"
})
`);
  assert.equal(formatConfiguration(formatted.text).text, formatted.text);
  const before = createConfigurationEditor({ text: source });
  const after = createConfigurationEditor({ text: formatted.text });
  assert.deepEqual(shape(after), shape(before));
});

test("объявление const сохраняется при форматировании", () => {
  const plate = "Signal.Intermediate.iron_plate";
  const source = `const IronPlate = ${plate}
Constant(enabled: true, signals: [{ signal: IronPlate, constant: 1 }], red_output: red_1)`;
  const formatted = formatConfiguration(source).text;
  assert.match(formatted, /^const IronPlate = /u);
  assert.match(formatted, /signal: IronPlate/u);
  assert.equal(formatConfiguration(formatted).text, formatted);
});

test("поля комбинатора форматируются прямо внутри круглых скобок", () => {
  const source = `Constant(signals: [], enabled: true)
Constant source /* источник */ (enabled: true, red_output: red_1, signals: [])
Constant({ enabled: true, signals: [] })`;
  const formatted = formatConfiguration(source).text;
  assert.match(formatted, /^Constant\(\n\tenabled: true,\n\tsignals: \[\]\n\)/u);
  assert.match(formatted, /Constant source\(\n\t\/\* источник \*\//u);
  assert.match(formatted, /Constant\(\{\n/u);
  assert.equal(formatConfiguration(formatted).text, formatted);
  const before = createConfigurationEditor({ text: source });
  const after = createConfigurationEditor({ text: formatted });
  assert.deepEqual(before.diagnostics, []);
  assert.deepEqual(after.diagnostics, []);
  assert.deepEqual(shape(after), shape(before));
});

test("синтаксическая ошибка и запрещённый эффект не меняют текст", () => {
  globalThis.alert = () => {
    throw new Error("executed");
  };
  const broken = "Constant({ enabled: true";
  const syntax = formatConfiguration(broken, { start: 4, end: 8 });
  assert.equal(syntax.changed, false);
  assert.equal(syntax.reason, "syntax");
  assert.equal(syntax.text, broken);
  assert.deepEqual(syntax.caret, { start: 4, end: 8 });
  const evil = `Constant({ enabled: true })\nalert(1)`;
  const blocked = formatConfiguration(evil);
  assert.equal(blocked.changed, false);
  assert.equal(blocked.reason, "forbidden-effect");
  assert.equal(blocked.text, evil);
  const editor = createConfigurationEditor({ text: broken });
  const revision = editor.revision;
  assert.equal(editor.format({ start: 1, end: 1 }).applied, false);
  assert.equal(editor.revision, revision);
  assert.equal(editor.text, broken);
  assert.equal(editor.undo().applied, false);
});

test("форматирование — одна правка истории, каретка остаётся на токене", () => {
  const source = `Arithmetic({ return: ${chest}, red_input: red_1, green_output: green_1, left_operand: { red: true, green: true, signal: ${chest} }, right_operand: { constant: 2 }, operation: Arithmetic.Operation.SUM })`;
  const editor = createConfigurationEditor({ text: source });
  const before = shape(editor);
  const at = source.indexOf("return");
  const outcome = editor.format({ start: at, end: at + "return".length });
  assert.equal(outcome.applied, true);
  assert.equal(editor.text.slice(outcome.cursor.start, outcome.cursor.end), "return");
  assert.equal(editor.text.indexOf("red_input") < editor.text.indexOf("return"), true);
  assert.deepEqual(shape(editor), before);
  assert.equal(editor.format(outcome.cursor).applied, false);
  assert.equal(editor.revision, outcome.revision);
  const undone = editor.undo();
  assert.equal(undone.applied, true);
  assert.equal(editor.text, source);
  assert.deepEqual(undone.cursor, { start: at, end: at + "return".length });
  const redone = editor.redo();
  assert.equal(redone.applied, true);
  assert.equal(editor.text.slice(redone.cursor.start, redone.cursor.end), "return");
  assert.notEqual(editor.text, source);
});

test("пустой объект не дополняется полями, порядок Selector совпадает с подсказками", () => {
  const bare = formatConfiguration("Constant({enabled:true})");
  assert.equal(bare.text, `Constant({
	enabled: true
})
`);
  assert.equal(bare.text.includes("signals"), false);
  const kept = formatConfiguration("Constant({ signals: [], enabled: true })\nwire red_1 { label: \"a\" }");
  assert.equal(kept.changed, false);
  assert.equal(kept.reason, "removed-wire");
  assert.equal(kept.text, "Constant({ signals: [], enabled: true })\nwire red_1 { label: \"a\" }");
  const empty = formatConfiguration("Constant({ signals: [], enabled: true })");
  assert.equal(empty.text, `Constant({
	enabled: true,
	signals: []
})
`);
  assert.equal(formatConfiguration(empty.text).changed, false);
  const text = "Selector({\n\toperation: Selector.Operation.SELECT,\n\t})";
  const editor = createConfigurationEditor({ text });
  const offset = text.indexOf("\t})");
  const items = editor.suggestions({ offset }).items.map((item) => item.name);
  assert.deepEqual(items, [
    "red_input", "green_input", "red_output", "green_output",
    "sort", "index", "compare",
  ]);
});

const signal = "Signal.Signals.signal_A";
const signalB = "Signal.Signals.signal_B";
const signalC = "Signal.Signals.signal_C";

test("эталон Constant и Decider сжимает плоские объекты и оставляет условие многострочным", () => {
  const source = `Constant({ red_output: red_1, enabled: true, signals: [{ constant: 1, signal: ${signal} }] })
Decider({ when_true: [{ constant: 1, signal: ${signal} }], conditions: [{ operation: Decider.Operation.LTE, right_operand: { constant: 59 }, left_operand: { signal: ${signal}, green: false, red: true } }], red_output: red_1, red_input: red_1 })`;
  const expected = `Constant({
	enabled: true,
	signals: [{ signal: ${signal}, constant: 1 }],
	red_output: red_1
})

Decider({
	red_input: red_1,
	red_output: red_1,
	conditions: [{
		left_operand: { red: true, green: false, signal: ${signal} },
		right_operand: { constant: 59 },
		operation: Decider.Operation.LTE
	}],
	when_true: [{ signal: ${signal}, constant: 1 }]
})
`;
  const formatted = formatConfiguration(source);
  assert.equal(formatted.text, expected);
  assert.equal(formatted.text.includes("conditions: [{\n"), true);
  assert.equal(formatted.text.includes("}]"), true);
  assert.equal(formatConfiguration(formatted.text).changed, false);
  const typo = source.replace("when_true: [{ constant: 1, signal: Signal", "when_true: [{ constant: 1, signal: SSignal");
  const kept = formatConfiguration(typo);
  assert.equal(kept.text.includes("SSignal.Signals.signal_A"), true);
  assert.equal(kept.text.includes("signal: Signal.Signals.signal_A"), true);
  const before = createConfigurationEditor({ text: source });
  const after = createConfigurationEditor({ text: formatted.text });
  assert.equal(before.diagnostics.length, 0);
  assert.equal(after.diagnostics.length, 0);
  assert.deepEqual(shape(after), shape(before));
});

test("массивы из 0, 1, 2 и 3 элементов и вложенные массивы", () => {
  const source = `Constant({ signals: [], enabled: true })
Constant({ signals: [{ constant: 1, signal: ${signal} }], enabled: true })
Constant({ signals: [{ constant: 2, signal: ${signalB} }, { constant: 1, signal: ${signal} }], enabled: true })
Constant({ enabled: true, signals: [{ signal: ${signal}, constant: 1 }, { signal: ${signalB}, constant: 2 }, { signal: ${signalC}, constant: 3 }] })
Constant({
  enabled: true,
  sections: [
    { multiplier: 1, group: null, active: true, filters: [] },
    { filters: [{ max: null, min: 1, signal: ${signal} }], active: false, group: null, multiplier: 1 },
    { active: true, group: null, multiplier: 1, filters: [{ signal: ${signal}, min: 1, max: 2 }, { signal: ${signalB}, min: 3, max: null }] },
    { active: true, group: null, multiplier: 1, filters: [{ signal: ${signalC}, min: 5, max: null }, { signal: ${signal}, min: 1, max: 2 }, { signal: ${signalB}, min: 3, max: 4 }] }
  ]
})`;
  const expected = `Constant({
	enabled: true,
	signals: []
})

Constant({
	enabled: true,
	signals: [{ signal: ${signal}, constant: 1 }]
})

Constant({
	enabled: true,
	signals: [
		{ signal: ${signalB}, constant: 2 },
		{ signal: ${signal}, constant: 1 }
	]
})

Constant({
	enabled: true,
	signals: [
		{ signal: ${signal}, constant: 1 },
		{ signal: ${signalB}, constant: 2 },
		{ signal: ${signalC}, constant: 3 }
	]
})

Constant({
	enabled: true,
	sections: [
		{
			active: true,
			filters: [],
			group: null,
			multiplier: 1
		},
		{
			active: false,
			filters: [{ signal: ${signal}, min: 1, max: null }],
			group: null,
			multiplier: 1
		},
		{
			active: true,
			filters: [
				{ signal: ${signal}, min: 1, max: 2 },
				{ signal: ${signalB}, min: 3, max: null }
			],
			group: null,
			multiplier: 1
		},
		{
			active: true,
			filters: [
				{ signal: ${signalC}, min: 5, max: null },
				{ signal: ${signal}, min: 1, max: 2 },
				{ signal: ${signalB}, min: 3, max: 4 }
			],
			group: null,
			multiplier: 1
		}
	]
})
`;
  const formatted = formatConfiguration(source);
  assert.equal(formatted.text, expected);
  assert.equal(formatConfiguration(formatted.text).text, formatted.text);
  const before = createConfigurationEditor({ text: source });
  const after = createConfigurationEditor({ text: formatted.text });
  assert.equal(before.diagnostics.length, 0);
  assert.equal(after.diagnostics.length, 0);
  assert.deepEqual(shape(after), shape(before));
});

test("комментарий разворачивает свой контейнер и остаётся при поле", () => {
  const source = `Arithmetic({
  left_operand: { signal: ${chest}, // канал
    red: true, green: false },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.SUM,
  return: ${chest}
})
Constant({
  enabled: true,
  signals: [
    // первый
    { constant: 1, signal: ${chest} }
  ],
  note: "a\\\\nb"
})`;
  const expected = `Arithmetic({
	left_operand: {
		red: true,
		green: false,
		signal: ${chest} // канал
	},
	right_operand: { constant: 2 },
	operation: Arithmetic.Operation.SUM,
	return: ${chest}
})

Constant({
	enabled: true,
	signals: [
		// первый
		{ signal: ${chest}, constant: 1 }
	],
	note: "a\\\\nb"
})
`;
  const formatted = formatConfiguration(source);
  assert.equal(formatted.text, expected);
  assert.equal(formatConfiguration(formatted.text).changed, false);
  const before = createConfigurationEditor({ text: source });
  const after = createConfigurationEditor({ text: formatted.text });
  assert.deepEqual(shape(after), shape(before));
});

test("канонический порядок, длина 80, пустые элементы и хвостовая запятая", () => {
  assert.equal(COMPACT_OBJECT_LIMIT, 80);
  const copy = `Decider({
  red_input: red_1,
  when_true: [{}, { signal: ${signal}, green: false, red: true, }, {}, { constant: 1, signal: ${signalB} }],
  when_false: [{}, {}]
})`;
  const copyText = formatConfiguration(copy).text;
  assert.equal(copyText, `Decider({
	red_input: red_1,
	when_true: [
		{ red: true, green: false, signal: ${signal} },
		{ signal: ${signalB}, constant: 1 }
	],
	when_false: []
})
`);
  assert.equal(copyText.includes("{},"), false);
  assert.equal(copyText.includes("conditions:"), false);
  assert.equal(formatConfiguration(copyText).text, copyText);

  const nested = `Constant({
  enabled: true,
  signals: [
    { constant: 1, signal: ${signal}, },
    {},
    { signal: ${signalB}, constant: 2 }
  ],
})`;
  const nestedText = formatConfiguration(nested).text;
  assert.equal(nestedText, `Constant({
	enabled: true,
	signals: [
		{ signal: ${signal}, constant: 1 },
		{ signal: ${signalB}, constant: 2 }
	]
})
`);
  assert.equal(nestedText.trimEnd().endsWith("]"), false);
  assert.equal(nestedText.includes("},\n\t]"), false);
  assert.equal(formatConfiguration(nestedText).changed, false);
  const cleaned = createConfigurationEditor({ text: nestedText });
  const manual = createConfigurationEditor({
    text: `Constant({ enabled: true, signals: [{ signal: ${signal}, constant: 1 }, { signal: ${signalB}, constant: 2 }] })`,
  });
  assert.equal(cleaned.diagnostics.length, 0);
  assert.equal(manual.diagnostics.length, 0);
  assert.deepEqual(shape(cleaned), shape(manual));

  const kept = formatConfiguration(`Constant({
  enabled: true,
  signals: [{ /* держать */ }, {}, { signal: ${signal}, constant: 1 }]
})`);
  assert.match(kept.text, /\/\* держать \*\//);
  assert.equal(kept.text.includes("{},"), false);
  assert.equal(formatConfiguration(kept.text).text, kept.text);
  const moved = formatConfiguration(`Constant({
  enabled: true,
  signals: [
    // пустой
    {},
    { signal: ${signal}, constant: 1 }
  ]
})`);
  assert.match(moved.text, /\/\/ пустой/);
  assert.equal(moved.text.includes("{}"), false);
  assert.equal(formatConfiguration(moved.text).text, moved.text);

  const short = `{ beta: "${"y".repeat(58)}", alpha: 1 }`;
  const long = `{ beta: "${"y".repeat(59)}", alpha: 1 }`;
  assert.equal(short.length, COMPACT_OBJECT_LIMIT);
  assert.equal(long.length, COMPACT_OBJECT_LIMIT + 1);
  const state = formatConfiguration(`event clock = new EventCombinator({
  state: ${long},
  note: ${short}
})`);
  assert.equal(state.text, `event clock = new EventCombinator({
	state: {
		beta: "${"y".repeat(59)}",
		alpha: 1
	},
	note: ${short}
})
`);
  assert.equal(state.text.indexOf("beta") < state.text.indexOf("alpha"), true);
  assert.equal(formatConfiguration(state.text).text, state.text);
  const emptyState = formatConfiguration(`event clock = new EventCombinator({
  state: { items: [{}, { zeta: 1, alpha: 2 }] }
})`);
  assert.match(emptyState.text, /state: \{\n\t\titems: \[\n\t\t\t\{\},\n\t\t\t\{ zeta: 1, alpha: 2 \}\n\t\t\]\n\t\}/);
  const bareState = formatConfiguration("event clock = new EventCombinator({ state: {} })");
  assert.match(bareState.text, /state: \{\}/);
  assert.equal(bareState.text.includes("run:"), false);

  const wide = "Signal.Logistic.wooden_chest.withQuality(Quality.legendary)";
  const operand = formatConfiguration(`Arithmetic({
  left_operand: { signal: ${wide}, green: true, red: true },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.SUM
})`);
  assert.equal(operand.text, `Arithmetic({
	left_operand: {
		red: true,
		green: true,
		signal: ${wide}
	},
	right_operand: { constant: 2 },
	operation: Arithmetic.Operation.SUM
})
`);
  assert.equal(formatConfiguration(operand.text).changed, false);
});

test("незакрытый хвост сохраняется, готовая декларация форматируется одним undo", () => {
  const tail = "Constant({ enabled: true";
  const source = `Constant({ enabled: true, signals: [{ constant: 1, signal: ${signal} },], })\n${tail}`;
  const formatted = formatConfiguration(source, { start: source.length - 4, end: source.length });
  assert.equal(formatted.changed, true);
  assert.equal(formatted.text, `Constant({
	enabled: true,
	signals: [{ signal: ${signal}, constant: 1 }]
})
${tail}`);
  assert.equal(formatted.text.endsWith(tail), true);
  assert.equal(formatConfiguration(formatted.text).changed, false);
  assert.equal(formatConfiguration(formatted.text).text, formatted.text);
  const editor = createConfigurationEditor({ text: source });
  const at = source.lastIndexOf("enabled");
  const outcome = editor.format({ start: at, end: at + "enabled".length });
  assert.equal(outcome.applied, true);
  assert.equal(editor.text.slice(outcome.cursor.start, outcome.cursor.end), "enabled");
  assert.equal(editor.text.endsWith(tail), true);
  assert.equal(editor.undo().applied, true);
  assert.equal(editor.text, source);
  assert.equal(editor.redo().applied, true);
  assert.equal(editor.text.endsWith(tail), true);
  const comment = formatConfiguration(`Arithmetic({
  left_operand: { signal: ${signal},
    /* между */
    green: false,
    red: true },
  right_operand: { constant: 1 },
  operation: Arithmetic.Operation.SUM
})`);
  assert.match(comment.text, /\/\* между \*\//);
  assert.equal(comment.text.indexOf("red:") < comment.text.indexOf("green:"), true);
  assert.equal(comment.text.indexOf("green:") < comment.text.indexOf("signal:"), true);
  assert.equal(formatConfiguration(comment.text).text, comment.text);
});

test("профили типов берутся из каталога и не дублируют устройства", () => {
  const types = formattingTypes();
  const names = types.map((type) => type.name);
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.includes("Operand"));
  assert.ok(names.includes("OperandConst"));
  assert.ok(names.includes("SignalCount"));
  assert.ok(names.includes("Peers"));
  assert.ok(names.includes("ConstantGroup"));
  assert.equal(names.includes("Arithmetic"), false);
  assert.equal(names.includes("EventOutput"), false);
  assert.equal(names.includes("EventMessage"), false);
  for (const type of types) {
    const source = OBJECT_TYPES[type.name];
    const fields = source.order ?? source.fields.map((field) => field.name);
    assert.deepEqual(type.fields, fields);
    assert.notEqual(formatTypePreview(type.name, {}), "");
  }
});

test("три режима, два экземпляра, анонимные и неизвестные объекты", () => {
  const signal = "Signal.Signals.signal_A";
  const other = "Signal.Signals.signal_B";
  const source = `Constant({
  signals: [{ constant: 1, signal: ${signal} }, { signal: ${other}, constant: 2 }],
  enabled: true
})
Arithmetic({
  left_operand: { signal: ${signal}, green: false, red: true },
  right_operand: { constant: 20 },
  operation: Arithmetic.Operation.SUM
})
Decider({
  conditions: [{ left_operand: { green: true, signal: ${signal}, red: false }, right_operand: { constant: 1 }, operation: Decider.Operation.GT }]
})
event clock = new EventCombinator({
  state: { zeta: 1 }
})`;
  const formats = {
    SignalCount: { mode: "fields" },
    Operand: { mode: "line" },
    OperandConst: { mode: "fields" },
  };
  const formatted = formatConfiguration(source, { start: 0, end: 0 }, { formats });
  assert.equal(formatted.changed, true);
  const counts = formatted.text.match(/signal: Signal\.Signals\.signal_[AB],?\n\t+constant: \d/g) ?? [];
  assert.equal(counts.length, 2);
  assert.match(formatted.text, /left_operand: \{ red: (?:true|false), green: (?:true|false), signal: Signal\.Signals\.signal_A \}/);
  assert.match(formatted.text, /right_operand: \{\n\t+constant: 20\n\t\}/);
  assert.match(formatted.text, /conditions: \[\{[\s\S]*left_operand: \{ red: false, green: true, signal: Signal\.Signals\.signal_A \}/);
  assert.match(formatted.text, /state: \{ zeta: 1 \}/);
  assert.equal(formatted.text.includes("every_tick"), false);
  assert.equal(formatConfiguration(formatted.text, { start: 0, end: 0 }, { formats }).text, formatted.text);

  const custom = formatConfiguration(
    `Constant({ signals: [{ constant: 4, signal: ${signal} }] })`,
    { start: 0, end: 0 },
    { formats: { SignalCount: { mode: "custom", breaks: ["constant"] } } },
  );
  assert.match(custom.text, /signals: \[\{ signal: Signal\.Signals\.signal_A,\n\t+constant: 4\n\t\}\]/);
  assert.equal(formatConfiguration(custom.text, { start: 0, end: 0 }, { formats: { SignalCount: { mode: "custom", breaks: ["constant"] } } }).text, custom.text);

  const ambiguous = formatConfiguration(
    `Arithmetic({ left_operand: { constant: 1, red: true } })`,
    { start: 0, end: 0 },
    { formats: { Operand: { mode: "fields" }, OperandConst: { mode: "fields" } } },
  );
  assert.match(ambiguous.text, /left_operand: \{ red: true, constant: 1 \}/);
  assert.doesNotMatch(ambiguous.text, /left_operand: \{\n/);

  const line = formatTypePreview("SignalCount", { SignalCount: { mode: "line" } });
  const fields = formatTypePreview("SignalCount", { SignalCount: { mode: "fields" } });
  const broken = formatTypePreview("SignalCount", { SignalCount: { mode: "custom", breaks: ["constant"] } });
  assert.match(line, /\{ signal: Signal\.Signals\.signal_A, constant: 1 \}/);
  assert.match(fields, /signal: Signal\.Signals\.signal_A,\n\t+constant: 1/);
  assert.match(broken, /signal: Signal\.Signals\.signal_A,\n\t+constant: 1/);
  assert.doesNotMatch(line, /\n\t+constant/);
});

test("одна строка не поглощает комментарий и незакрытый хвост", () => {
  const signal = "Signal.Signals.signal_A";
  const formats = { SignalCount: { mode: "line" }, Operand: { mode: "line" } };
  const source = `Constant({ signals: [{ signal: ${signal}, // канал
constant: 2 }] })
Constant({ enabled: true`;
  const formatted = formatConfiguration(source, { start: 3, end: 3 }, { formats });
  assert.match(formatted.text, /signal: Signal\.Signals\.signal_A, \/\/ канал\n/);
  assert.match(formatted.text, /\n\t+constant: 2/);
  assert.equal(formatted.text.endsWith("Constant({ enabled: true"), true);
  assert.equal(formatted.text.includes("constant: 2, //"), false);
  assert.equal(formatConfiguration(formatted.text, { start: 0, end: 0 }, { formats }).text, formatted.text);
  const commented = formatConfiguration(
    `Arithmetic({ left_operand: { red: true, green: true, signal: ${signal} // вход\n} })`,
    { start: 0, end: 0 },
    { formats },
  );
  assert.match(commented.text, /signal: Signal\.Signals\.signal_A \/\/ вход\n/);
  assert.equal(commented.text.includes("вход }"), false);
  assert.equal(formatConfiguration(commented.text, { start: 0, end: 0 }, { formats }).text, commented.text);
});

test("профиль применяется явным форматированием и не меняет текст сам", () => {
  const signal = "Signal.Signals.signal_A";
  const source = `Constant({ signals: [{ constant: 1, signal: ${signal} }], enabled: true })`;
  const editor = createConfigurationEditor({ text: source, formats: { SignalCount: { mode: "fields" } } });
  const revision = editor.revision;
  assert.equal(editor.setFormatting({ SignalCount: { mode: "line" } }).formats.SignalCount.mode, "line");
  assert.equal(editor.text, source);
  assert.equal(editor.revision, revision);
  const outcome = editor.format({ start: 0, end: 0 });
  assert.equal(outcome.applied, true);
  assert.match(editor.text, /\{ signal: Signal\.Signals\.signal_A, constant: 1 \}/);
  assert.equal(editor.undo().applied, true);
  assert.equal(editor.text, source);
  assert.equal(editor.format(outcome.cursor).applied, true);
  assert.equal(editor.undo().applied, true);
  assert.equal(editor.text, source);
});

test("форматирование Selector сохраняет режим поля operation и комментарий", () => {
  const source = `Selector({
  sort: Selector.Sort.DESC,
  signal: Signal.Signals.signal_A,
  /* Selector.Operation.SELECT */
  operation: Selector.Operation.COUNT
})`;
  const formatted = formatConfiguration(source);
  assert.equal(formatted.text.includes("/* Selector.Operation.SELECT */"), true);
  assert.ok(formatted.text.indexOf("operation:") < formatted.text.indexOf("signal:"));
  assert.ok(formatted.text.indexOf("signal:") < formatted.text.indexOf("sort:"));
  assert.equal(formatConfiguration(formatted.text).text, formatted.text);
  const editor = createConfigurationEditor({ text: source });
  assert.equal(editor.format({ start: 0, end: 0 }).applied, true);
  assert.equal(editor.text, formatted.text);
  assert.equal(editor.undo().applied, true);
  assert.equal(editor.text, source);

  const nested = formatConfiguration(`Selector({
  index: { note: "Selector.Operation.SELECT" },
  signal: Signal.Signals.signal_A,
  operation: Selector.Operation.COUNT
})`);
  assert.ok(nested.text.indexOf("signal:") < nested.text.indexOf("index:"));
  assert.equal(formatConfiguration(nested.text).text, nested.text);

  const quoted = formatConfiguration(`Selector({
  interval: 1,
  signal: Signal.Signals.signal_A,
  sort: Selector.Sort.DESC,
  operation: "Selector.Operation.SELECT"
})`);
  assert.ok(quoted.text.indexOf("sort:") < quoted.text.indexOf("signal:"));
  assert.ok(quoted.text.indexOf("signal:") < quoted.text.indexOf("interval:"));
  assert.equal(formatConfiguration(quoted.text).text, quoted.text);

  const open = `Selector({
	operation: Selector.Operation,
	// keep
	signal: Signal.Signals.signal_A
})`;
  const once = formatConfiguration(open);
  assert.equal(once.text.includes("// keep"), true);
  assert.equal(formatConfiguration(once.text).text, once.text);
});

test("привязка комментариев: та же строка, CRLF, ключ и незакрытый хвост", () => {
  const signal = "Signal.Signals.signal_A";
  const formats = { SignalCount: { mode: "line" }, Operand: { mode: "line" } };

  const crlf = formatConfiguration(
    `Constant({ signals: [{ signal: ${signal}, constant: 1 // хвост\r\n}] })`,
    { start: 0, end: 0 },
    { formats },
  );
  assert.match(crlf.text, /constant: 1 \/\/ хвост\r?\n/);
  assert.equal(crlf.text.includes("\n\t// хвост"), false);

  const leading = formatConfiguration(`Arithmetic({
  left_operand: { constant: 1 },
  // между полями
  right_operand: { constant: 2 }
})`);
  assert.match(leading.text, /\n\t\/\/ между полями\n\t+right_operand:/);
  assert.equal(leading.text.includes("// между полями\n\tleft_operand"), false);

  const keyGap = formatConfiguration(`Selector({
  operation: Selector.Operation.COUNT
  /* подсказка */
  , signal: ${signal}
})`);
  assert.match(keyGap.text, /\/\* подсказка \*\/\n\t+signal:/);

  const eof = formatConfiguration(`Constant({ enabled: true // конец`);
  assert.match(eof.text, /enabled: true \/\/ конец$/);
  assert.equal(formatConfiguration(eof.text).text, eof.text);

  assert.equal(formatConfiguration(crlf.text, { start: 0, end: 0 }, { formats }).text, crlf.text);
  assert.equal(formatConfiguration(leading.text).text, leading.text);
  assert.equal(formatConfiguration(keyGap.text).text, keyGap.text);
});
