import assert from "node:assert/strict";
import test from "node:test";

import { Arithmetic, Circuit, Constant, EventCombinator, Network, Quality, createConfigurationEditor, diagnoseOperand, Signal } from "../../../src/index.js";
import { configurationCheckCount } from "../../../src/config-check.js";
import { formatConfiguration } from "../../../src/config-format.js";
import { publishCount } from "../../../src/channel-view.js";
import { INT32_MAX, INT32_MIN } from "../../../src/int32.js";
import { attachSectionScenario } from "../../../src/section-compile.js";

const chest = "Signal.Logistic.wooden_chest";

function arithmetic(body) {
  return `arithmetic adder = new Arithmetic({
    ${body}
  })`;
}

const validMask = arithmetic(`
  left_operand: { red: false, green: false, signal: ${chest} },
  right_operand: { constant: 1 },
  operation: Arithmetic.Operation.SUM,
  return: ${chest}
`);

test("01 допустимые сигнал, операция и сеть своего цвета проходят проверку", async () => {
  const editor = createConfigurationEditor({ text: "" });
  assert.equal(editor.diagnostics.length === 0 || editor.text === "", true);
  const sample = createConfigurationEditor();
  assert.equal(sample.diagnostics.map((item) => item.message).join("\n"), "");
  const signals = sample.suggestions({
    kind: "signal",
    role: "arithmetic-operand",
    query: "Signal.Logistic.wooden",
  });
  assert.equal(signals.items.some((item) => item.name === chest), true);
  assert.equal(signals.items.some((item) => item.kind === "new"), false);
  const operations = sample.suggestions({
    kind: "operation",
    owner: "Arithmetic",
    group: "Operation",
    query: "Arithmetic.Operation.SU",
  });
  assert.deepEqual([...operations.items.map((item) => item.name)].sort(), ["Arithmetic.Operation.SUB", "Arithmetic.Operation.SUM"]);
  const launched = await sample.launch();
  assert.equal(launched.applied, true);
  const stepped = await sample.step();
  assert.equal(stepped.applied, true);
  const red = sample.publication().networks.find((network) => network.name === "red_1");
  assert.equal(red.signals.find((signal) => signal.name === "signal-clock").constant, 2);
});

test("стартовый таймер на red_1 проходит 60, затем 61 и возвращается к 1", async () => {
  const editor = createConfigurationEditor();
  assert.match(editor.text, /Signal\.Signals\.signal_clock/);
  assert.equal(formatConfiguration(editor.text).text, editor.text);
  assert.equal(editor.diagnostics.length, 0);
  await editor.launch();
  const read = () => {
    const network = editor.publication().networks.find((item) => item.name === "red_1");
    return network.signals.find((signal) => signal.name === "signal-clock").constant;
  };
  const seen = new Map();
  for (let guard = 0; guard < 70; guard += 1) {
    seen.set(editor.publication().tick, read());
    if (seen.get(59) === 60 && seen.get(60) === 61 && seen.get(61) === 1) break;
    await editor.step();
  }
  assert.equal(seen.get(59), 60);
  assert.equal(seen.get(60), 61);
  assert.equal(seen.get(61), 1);
  assert.equal(editor.publication().networks.some((network) => network.name === "green_1"), false);
});

test("02 пустая маска допустима, null операнда не становится нулём", () => {
  const editor = createConfigurationEditor({ text: validMask });
  assert.equal(editor.diagnostics.length, 0);
  const device = editor.model().devices.find((item) => item.name === "adder");
  assert.deepEqual(device.config.left_operand, {
    red: false,
    green: false,
    signal: chest,
  });
  const unset = createConfigurationEditor({
    text: arithmetic(`
      left_operand: { red: true, green: false, signal: Signal.Intermediate.iron_plate },
      right_operand: null,
      operation: Arithmetic.Operation.SUM,
      return: Signal.Intermediate.iron_plate
    `),
  });
  assert.equal(unset.diagnostics.length, 0);
  assert.equal(unset.model().devices[0].config.right_operand, null);
  assert.notEqual(unset.model().devices[0].config.right_operand, 0);
});

test("03 смешанный операнд, пропущенный green и нецелые константы не преобразуются", () => {
  const mixed = createConfigurationEditor({
    text: arithmetic(`
      left_operand: { constant: 5, signal: ${chest} },
      right_operand: { constant: 1 },
      operation: Arithmetic.Operation.SUM,
      return: ${chest}
    `),
  });
  const mixedError = mixed.diagnostics.find((item) => item.code === "mixed-operand");
  assert.equal(mixedError.field, "adder.left_operand");
  assert.equal(mixedError.expected, "Operand | OperandConst");

  const missing = createConfigurationEditor({
    text: arithmetic(`
      left_operand: { red: true, signal: ${chest} },
      right_operand: { constant: 1 },
      operation: Arithmetic.Operation.SUM,
      return: ${chest}
    `),
  });
  const missingError = missing.diagnostics.find((item) => item.field === "adder.left_operand.green");
  assert.equal(missingError.expected, "boolean");

  const text = createConfigurationEditor({
    text: arithmetic(`
      left_operand: { red: true, green: false, signal: ${chest} },
      right_operand: { constant: "5" },
      operation: Arithmetic.Operation.SUM,
      return: ${chest}
    `),
  });
  const stringError = text.diagnostics.find((item) => item.field === "adder.right_operand.constant");
  assert.equal(stringError.code, "invalid-constant");
  assert.equal(stringError.expected, "int32");
  assert.equal(stringError.received, "string");

  const fraction = createConfigurationEditor({
    text: arithmetic(`
      left_operand: { red: true, green: false, signal: ${chest} },
      right_operand: { constant: 1.5 },
      operation: Arithmetic.Operation.SUM,
      return: ${chest}
    `),
  });
  assert.equal(fraction.diagnostics.find((item) => item.field === "adder.right_operand.constant").received, "дробное число");

  const overflow = createConfigurationEditor({
    text: arithmetic(`
      left_operand: { red: true, green: false, signal: ${chest} },
      right_operand: { constant: 2147483648 },
      operation: Arithmetic.Operation.SUM,
      return: ${chest}
    `),
  });
  assert.equal(overflow.diagnostics.find((item) => item.field === "adder.right_operand.constant").received, "вне int32");
});

test("04 Each в обоих операндах и несовместимый выход сравнивающего блокируют запуск", async () => {
  const both = createConfigurationEditor({
    text: arithmetic(`
      left_operand: { red: true, green: false, signal: Signal.Meta.signal_each },
      right_operand: { red: true, green: false, signal: Signal.Meta.signal_each },
      operation: Arithmetic.Operation.SUM,
      return: ${chest}
    `),
  });
  const each = both.diagnostics.find((item) => item.code === "invalid-each");
  assert.ok(each.related.includes("adder.left_operand.signal"));
  assert.ok(each.related.includes("adder.right_operand.signal"));
  assert.equal((await both.launch()).applied, false);

  const decider = createConfigurationEditor({
    text: `decider gate = new Decider({
      conditions: [{
        left_operand: { red: true, green: false, signal: Signal.Intermediate.iron_plate },
        right_operand: { constant: 1 },
        operation: Decider.Operation.GT
      }],
      when_true: [{ signal: Signal.Meta.signal_each, constant: 1 }]
    })`,
  });
  const output = decider.diagnostics.find((item) => item.code === "invalid-each");
  assert.ok(output.related.includes("gate.conditions"));
  assert.ok(output.related.includes("gate.when_true"));
  assert.equal((await decider.launch()).applied, false);
});

test("запись вида без new указывает на эту форму, вызов остаётся допустимым", () => {
  const legacy = createConfigurationEditor({
    text: "arithmetic adder = Arithmetic({ operation: Arithmetic.Operation.SUM })",
  });
  const message = legacy.diagnostics.find((item) => item.code === "forbidden-effect");
  assert.match(message.message, /вид имя =/);
  assert.equal(message.message.includes("только формой"), false);
  const call = createConfigurationEditor({ text: userArithmetic });
  assert.equal(call.diagnostics.some((item) => item.message.includes("new Класс")), false);
});

test("05 произвольный вызов и присваивание отклоняются, new Arithmetic остаётся декларацией", () => {
  const forbidden = createConfigurationEditor({
    text: `foo()\ncount = 1\nred_1.signal = 4\n`,
  });
  assert.equal(forbidden.diagnostics.some((item) => item.code === "forbidden-effect"), true);
  assert.equal(globalThis.polluted, undefined);
  const allowed = createConfigurationEditor({ text: validMask });
  assert.equal(allowed.diagnostics.some((item) => item.code === "forbidden-effect"), false);
  assert.equal(allowed.model().devices[0].kind, "arithmetic");
});

test("06 недоступные сигнал и качество не предлагаются и диагностируются", () => {
  const editor = createConfigurationEditor();
  const signals = editor.suggestions({ kind: "signal", role: "channel", query: "Signal.Production.biolab" });
  assert.equal(signals.items.length, 0);
  const qualities = editor.suggestions({ kind: "quality", query: "Quality.R" });
  assert.equal(qualities.items.some((item) => item.name === "Quality.RARE"), false);
  assert.equal(qualities.items.some((item) => item.kind === "new"), false);
  const inserted = createConfigurationEditor({
    text: arithmetic(`
      left_operand: { red: true, green: false, signal: Signal.Production.biolab },
      right_operand: { constant: 1 },
      operation: Arithmetic.Operation.SUM,
      return: ${chest}
    `),
  });
  assert.equal(inserted.diagnostics.some((item) => item.code === "unavailable-signal"), true);
  const quality = createConfigurationEditor({
    text: arithmetic(`
      left_operand: { red: true, green: false, signal: ${chest}.withQuality(Quality.RARE) },
      right_operand: { constant: 1 },
      operation: Arithmetic.Operation.SUM,
      return: ${chest}
    `),
  });
  assert.equal(quality.diagnostics.some((item) => item.code === "unavailable-quality"), true);
});

test("07 виджет, подсказки и запуск одинаково принимают и отклоняют операнд", async () => {
  const value = { red: false, green: false, signal: Signal.Logistic.wooden_chest };
  assert.equal(diagnoseOperand(value, { field: "adder.left_operand", device: "arithmetic", side: "left" }).length, 0);
  const editor = createConfigurationEditor({ text: validMask });
  assert.equal(editor.diagnostics.length, 0);
  assert.equal(editor.suggestions({
    kind: "signal",
    role: "arithmetic-operand",
    query: chest,
  }).items.some((item) => item.name === chest), true);
  assert.equal((await editor.launch()).applied, true);

  const bad = { constant: 5, signal: Signal.Logistic.wooden_chest, red: false, green: false };
  assert.equal(diagnoseOperand(bad, { field: "adder.left_operand" }).some((item) => item.code === "mixed-operand"), true);
  const rejected = createConfigurationEditor({
    text: arithmetic(`
      left_operand: { constant: 5, signal: ${chest} },
      right_operand: { constant: 1 },
      operation: Arithmetic.Operation.SUM,
      return: ${chest}
    `),
  });
  assert.equal(rejected.diagnostics.some((item) => item.code === "mixed-operand"), true);
  assert.equal((await rejected.launch()).applied, false);
});

test("ED-A1 префикс заменяет свой диапазон для сигнала, операции и сценария", () => {
  const text = `event clock = new EventCombinator({ state: {} })
event other = new EventCombinator({ state: {} })
peers clock { receiver: o }
arithmetic adder = new Arithmetic({
  left_operand: { red: true, green: false, signal: Signal.Log },
  right_operand: { constant: 1 },
  operation: Arithmetic.Op,
  return: ${chest}
})`;
  const editor = createConfigurationEditor({ text });
  const signal = editor.locate("adder", ["left_operand", "signal"]);
  const suggested = editor.suggestions({ kind: "signal", role: "arithmetic-operand", query: signal.text });
  assert.equal(suggested.items.some((item) => item.value === "Signal.Logistic" && item.caption === "Logistic"), true);
  assert.equal(suggested.items.some((item) => item.name === chest), false);
  assert.equal(suggested.items.some((item) => item.name.includes("biolab")), false);
  const applied = editor.applySuggestion({
    kind: "signal",
    choice: "item",
    name: chest,
    range: signal.range,
    use: `signal:${chest}`,
  });
  assert.equal(applied.applied, true);
  assert.match(editor.text, /signal: Signal\.Logistic\.wooden_chest/);
  assert.equal(editor.text.includes("Signal.Logistic.wooden_chestistic"), false);

  const operation = editor.locate("adder", ["operation"]);
  const operations = editor.suggestions({
    kind: "operation",
    owner: "Arithmetic",
    group: "Operation",
    query: operation.text,
  });
  assert.equal(operations.items.some((item) => item.value === "Arithmetic.Operation" && item.caption === "Operation" && item.label === ""), true);
  assert.equal(operations.items.some((item) => item.name.includes("SUM")), false);
  editor.applySuggestion({
    kind: "operation",
    choice: "item",
    name: "Arithmetic.Operation.SUM",
    range: operation.range,
  });
  const peer = editor.locate("clock", ["receiver"]);
  const peers = editor.suggestions({ kind: "peer", query: peer.text });
  assert.deepEqual(peers.items.map((item) => item.name), ["other"]);
  editor.applySuggestion({ kind: "peer", choice: "item", name: "other", range: peer.range });
  assert.match(editor.text, /receiver: other/);
});

test("ED-A2 каталоговый сигнал не удаляется и не получает _new", () => {
  const before = Signal.Logistic.wooden_chest;
  const editor = createConfigurationEditor({ text: "Constant({ enabled: true })\n" });
  assert.equal(Signal.Logistic.wooden_chest, before);
  const items = editor.suggestions({ kind: "signal", role: "channel", query: chest });
  assert.equal(items.items.some((item) => item.kind === "new" || item.kind === "create"), false);
  assert.equal(items.items[0].name, chest);
  const rejected = editor.applySuggestion({
    kind: "signal",
    choice: "new",
    name: "Signal.Logistic._new",
    range: { start: 0, end: 0 },
  });
  assert.equal(rejected.applied, false);
  assert.equal(Signal.Logistic.wooden_chest, before);
});

test("ED-A3 устаревшая revision не меняет документ, актуальная вставка проходит общий валидатор", async () => {
  const editor = createConfigurationEditor({ text: validMask });
  const stale = editor.revision;
  editor.replace(`${validMask}\n`);
  assert.equal(editor.suggestions({
    revision: stale,
    kind: "signal",
    role: "arithmetic-operand",
    query: "Signal",
  }).applied, false);
  assert.equal(editor.applySuggestion({
    revision: stale,
    kind: "signal",
    choice: "item",
    name: chest,
    range: { start: 0, end: 0 },
  }).applied, false);
  assert.equal(editor.completeParse(stale, { ok: true }).applied, false);
  const current = editor.locate("adder", ["return"]);
  editor.applySuggestion({
    kind: "signal",
    choice: "item",
    name: chest,
    range: current.range,
    use: `signal:${chest}`,
  });
  editor.completeParse(editor.revision, { ok: true, color: "green" });
  const launched = await editor.launch();
  assert.equal(launched.applied, true);
  assert.equal(editor.diagnostics.length, 0);
});

test("кеш подсказок не подтверждает неверный цвет перед запуском", async () => {
  const editor = createConfigurationEditor({
    text: `arithmetic adder = new Arithmetic({
  green_input: red_1,
  left_operand: null,
  right_operand: null,
  operation: Arithmetic.Operation.SUM
})`,
  });
  assert.equal(editor.completeParse(editor.revision, { ok: true }).applied, true);
  const launched = await editor.launch();
  assert.equal(launched.applied, false);
  assert.equal(editor.diagnostics.some((item) => item.code === "wrong-color"), true);
});

test("группа Constant.Group подставляется в секцию без eval", () => {
  const editor = createConfigurationEditor({
    text: `group plates = new Constant.Group({
      name: "plates",
      filters: [{ signal: Signal.Intermediate.iron_plate, min: 2, max: null }]
    })
constant source = new Constant({
      enabled: true,
      sections: [{ active: true, multiplier: 1, group: plates }]
    })`,
  });
  assert.equal(editor.diagnostics.map((item) => `${item.field}: ${item.message}`).join("\n"), "");
  assert.equal(editor.model().devices[0].kind, "constant");
});

test("green_new вставляет свободное имя одной отменой", () => {
  const editor = createConfigurationEditor({
    text: `Arithmetic({
  red_input: red_1,
  green_output: green_1,
  left_operand: { red: true, green: true, signal: ${chest} },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.SUM,
  return: ${chest}
})`,
  });
  const before = editor.text;
  const kept = editor.index().networks.find((item) => item.name === "green_1").id;
  const adder = editor.index().devices.find((item) => item.kind === "arithmetic");
  const port = editor.locate(adder.id, ["green_output"]);
  const listed = editor.suggestions({ kind: "network", color: "green", query: "g" });
  const fresh = listed.items.find((item) => item.name === "green_new");
  assert.equal(fresh.kind, "new");
  assert.equal(listed.items.findIndex((item) => item.name === "green_1") < listed.items.indexOf(fresh), true);
  assert.equal(listed.items.some((item) => item.kind === "create"), false);
  const applied = editor.applySuggestion({
    kind: "network",
    choice: "new",
    color: "green",
    range: port.range,
  });
  assert.equal(applied.text, "green_2");
  assert.match(editor.text, /green_output: green_2/);
  assert.equal(editor.text.includes("green_new"), false);
  assert.equal(editor.undo().applied, true);
  assert.equal(editor.text, before);
  assert.equal(editor.index().networks.find((item) => item.name === "green_1").id, kept);
  assert.equal(editor.index().networks.some((item) => item.name === "green_2"), false);
  assert.equal(editor.redo().applied, true);
  assert.match(editor.text, /green_output: green_2/);
});

test("неиспользуемая сеть исчезает только из корректного документа", () => {
  const editor = createConfigurationEditor({
    text: `arithmetic adder = new Arithmetic({
  red_input: red_1,
  green_output: green_9,
  left_operand: null,
  right_operand: null,
  operation: Arithmetic.Operation.SUM
})`,
  });
  assert.equal(editor.index().networks.some((item) => item.name === "green_9"), true);
  editor.replace(editor.text.replace("green_output: green_9", "green_output: null"));
  assert.equal(editor.text.includes("green_9"), false);
  assert.equal(editor.index().networks.some((item) => item.name === "green_9"), false);
  const kept = createConfigurationEditor({
    text: `arithmetic adder = new Arithmetic({
  red_input: red_1,
  green_output: green_9,
  left_operand: null,
  right_operand: null,
  operation: Arithmetic.Operation.SUM
})`,
  });
  const green = kept.index().networks.find((item) => item.name === "green_9").id;
  kept.replace(`arithmetic adder = new Arithmetic({
  green_output: green_9
`);
  assert.equal(kept.diagnostics.length > 0, true);
  assert.equal(kept.text.includes("green_9"), true);
  assert.equal(kept.index().networks.find((item) => item.name === "green_9").id, green);
});

const userArithmetic = `Arithmetic({
  red_input: red_1,
  green_output: green_1,
  left_operand: { red: true, green: true, signal: ${chest} },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.SUM,
  return: ${chest}
})`;

test("простой вызов принимает пример, цвет и повтор имени сети", async () => {
  const editor = createConfigurationEditor({
    text: `Constant({
      enabled: true,
      red_output: red_1,
      signals: [{ signal: ${chest}, constant: 3 }]
    })
    ${userArithmetic}`,
  });
  assert.equal(editor.diagnostics.map((item) => item.message).join("\n"), "");
  assert.equal(editor.text.includes("wire "), false);
  const red = editor.index().networks.find((item) => item.name === "red_1");
  const green = editor.index().networks.find((item) => item.name === "green_1");
  assert.equal(red.color, "red");
  assert.equal(green.color, "green");
  assert.equal(editor.index().networks.filter((item) => item.name === "red_1").length, 1);
  assert.equal(editor.text.includes(red.id), false);
  const launched = await editor.launch();
  assert.equal(launched.applied, true);
  await editor.step();
  const published = editor.publication().networks.find((item) => item.name === "green_1");
  assert.equal(published.signals.some((signal) => signal.constant === 5), true);
});

test("прежняя запись с wire не исполняется, схема без неё публикует ту же сумму", async () => {
  const legacy = `wire red_1 {}
wire green_1 {}
constant source = new Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: ${chest}, constant: 3 }]
})
arithmetic adder = new Arithmetic({
  red_input: red_1,
  green_output: green_1,
  left_operand: { red: true, green: true, signal: ${chest} },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.SUM,
  return: ${chest}
})`;
  const previous = createConfigurationEditor({ text: legacy });
  assert.equal(previous.text, legacy);
  assert.equal(previous.diagnostics.some((item) => item.code === "removed-wire"), true);
  assert.equal(previous.model(), null);
  assert.equal((await previous.launch()).applied, false);
  assert.equal(previous.publication(), null);
  const current = createConfigurationEditor({ text: `Constant({
    enabled: true,
    red_output: red_1,
    signals: [{ signal: ${chest}, constant: 3 }]
  })
  ${userArithmetic}` });
  await current.launch();
  await current.step();
  const published = current.publication().networks.find((item) => item.name === "green_1");
  assert.equal(published.signals.some((signal) => signal.constant === 5), true);
  const named = createConfigurationEditor({ text: legacy.replace(/wire red_1 \{\}\nwire green_1 \{\}\n/, "") });
  await named.launch();
  await named.step();
  assert.deepEqual(named.publication().networks.map((item) => ({
    name: item.name,
    signals: item.signals.map(({ type, name, quality, constant }) => ({ type, name, quality, constant })),
  })), current.publication().networks.map((item) => ({
    name: item.name,
    signals: item.signals.map(({ type, name, quality, constant }) => ({ type, name, quality, constant })),
  })));
  assert.match(named.text, /new Arithmetic/);
  assert.equal(named.index().devices.find((item) => item.kind === "arithmetic").name, "adder");
});

test("неверное значение и произвольная функция отклоняются с диапазоном", () => {
  const editor = createConfigurationEditor({
    text: `${userArithmetic.replace("constant: 2", "constant: 1.5")}\nfoo()\n`,
  });
  const fraction = editor.diagnostics.find((item) => item.received === "дробное число");
  const call = editor.diagnostics.find((item) => item.code === "forbidden-effect");
  assert.equal(fraction.field, "arithmetic#1.right_operand.constant");
  assert.ok(fraction.range.end > fraction.range.start);
  assert.ok(call.range.end > call.range.start);
  const reserved = createConfigurationEditor({
    text: "Arithmetic({ red_input: red_new })",
  });
  assert.equal(reserved.diagnostics.some((item) => item.code === "invalid-name"), true);
  assert.equal(reserved.index().networks.length, 0);
  const outside = createConfigurationEditor({
    text: `Arithmetic({
      left_operand: mystery,
      right_operand: { constant: 1 },
      operation: Arithmetic.Operation.SUM,
      return: ${chest}
    })`,
  });
  assert.equal(outside.index().networks.length, 0);
  assert.equal(outside.diagnostics.some((item) => item.code === "invalid-operand"), true);
});

test("правка поля и вставка соседнего вызова сохраняют ID и ссылку сети", () => {
  const editor = createConfigurationEditor({ text: userArithmetic });
  const arithmetic = editor.index().devices.find((item) => item.kind === "arithmetic");
  const network = editor.index().networks.find((item) => item.name === "red_1");
  editor.replace(editor.text.replace("constant: 2", "constant: 4"));
  const edited = editor.index().devices.find((item) => item.kind === "arithmetic");
  assert.equal(edited.id, arithmetic.id);
  assert.equal(editor.index().networks.find((item) => item.name === "red_1").id, network.id);
  assert.equal(editor.text.includes(arithmetic.id), false);
  editor.replace(`Constant({ enabled: true, signals: [] })\n${editor.text}`);
  assert.equal(editor.index().devices.find((item) => item.kind === "arithmetic").id, arithmetic.id);
  assert.notEqual(editor.index().devices.find((item) => item.kind === "constant").id, arithmetic.id);
  assert.equal(editor.index().networks.find((item) => item.name === "red_1").id, network.id);
});

test("два цвета, обратная связь и null создают сети только по портам", async () => {
  const text = `Constant({
  enabled: true,
  red_output: red_main,
  green_output: null,
  signals: [{ signal: ${chest}, constant: 2 }]
})
Constant({
  enabled: true,
  green_output: green_side,
  signals: [{ signal: ${chest}, constant: 5 }]
})
Arithmetic({
  red_input: red_main,
  green_input: green_side,
  green_output: green_side,
  left_operand: { red: true, green: true, signal: ${chest} },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.SUM,
  return: ${chest}
})`;
  const editor = createConfigurationEditor({ text });
  assert.equal(editor.diagnostics.map((item) => item.message).join("\n"), "");
  assert.equal(editor.text.includes("wire "), false);
  const names = editor.index().networks.map((item) => item.name).sort();
  assert.deepEqual(names, ["green_side", "red_main"]);
  assert.equal(editor.index().networks.find((item) => item.name === "red_main").color, "red");
  assert.equal(editor.index().networks.find((item) => item.name === "green_side").color, "green");
  assert.equal(editor.index().networks.filter((item) => item.name === "green_side").length, 1);
  const greenId = editor.index().networks.find((item) => item.name === "green_side").id;
  editor.replace(text.replace("constant: 2", "constant: 4"));
  assert.equal(editor.index().networks.find((item) => item.name === "green_side").id, greenId);
  const listed = editor.suggestions({ offset: 0 });
  assert.equal(listed.items.some((item) => item.name === "wire" || item.insert === "wire"), false);
  const probe = createConfigurationEditor({ text: "wire red_1 { }" });
  const fields = probe.suggestions({ offset: probe.text.indexOf("}") });
  assert.equal(fields.items.some((item) => item.name === "label"), false);
  assert.equal(probe.text, "wire red_1 { }");
  assert.equal(probe.model(), null);
  await editor.launch();
  await editor.step();
  const red = editor.publication().networks.find((item) => item.name === "red_main");
  assert.equal(red.signals.some((signal) => signal.constant === 4), true);
  assert.equal(editor.publication().networks.some((item) => item.name === "green_side"), true);
  assert.equal(editor.publication().networks.some((item) => item.name == null), false);
});

test("именованный вызов и прежние группы с peers открываются, wire не переписывается и не исполняется", () => {
  const wire = `wire red_1 { label: "сундуки" }\n`;
  const body = `group plates = new Constant.Group({
  name: "plates",
  filters: [{ signal: ${chest}, min: 1, max: null }]
})
Arithmetic source({
  red_input: red_1,
  left_operand: { red: true, green: false, signal: ${chest} },
  right_operand: { constant: 1 },
  operation: Arithmetic.Operation.SUM,
  return: ${chest}
})
event clock = new EventCombinator({ state: {} })
event other = new EventCombinator({ state: {} })
peers clock { receiver: other }`;
  const text = wire + body;
  const editor = createConfigurationEditor({ text });
  assert.equal(editor.text, text);
  assert.equal(editor.diagnostics.some((item) => item.code === "removed-wire"), true);
  assert.equal(editor.model(), null);
  assert.equal((editor.format()).applied, false);
  assert.equal(editor.text, text);
  editor.replace(body);
  assert.equal(editor.diagnostics.map((item) => item.message).join("\n"), "");
  assert.equal(editor.index().devices.find((item) => item.name === "source").kind, "arithmetic");
  assert.deepEqual(editor.model().peers, [{ source: "clock", receiver: "other" }]);
  const deviceId = editor.index().devices.find((item) => item.name === "source").id;
  const networkId = editor.index().networks.find((item) => item.name === "red_1").id;
  editor.replace(body.replace("constant: 1", "constant: 2"));
  assert.equal(editor.index().devices.find((item) => item.name === "source").id, deviceId);
  assert.equal(editor.index().networks.find((item) => item.name === "red_1").id, networkId);
  assert.equal(editor.text.includes("wire "), false);
  assert.match(editor.text, /new EventCombinator/);
});

test("подсказка сети не создаёт её до подтверждения, отмена убирает создание", () => {
  const editor = createConfigurationEditor({
    text: `Arithmetic({
      red_input: null,
      left_operand: null,
      right_operand: null,
      operation: Arithmetic.Operation.SUM
    })`,
  });
  const device = editor.index().devices[0];
  const port = editor.locate(device.id, ["red_input"]);
  const listed = editor.suggestions({ kind: "network", color: "red", query: "r" });
  assert.equal(listed.items[0].name, "red_new");
  assert.equal(editor.index().networks.length, 0);
  const applied = editor.applySuggestion({
    kind: "network",
    choice: "new",
    color: "red",
    range: port.range,
  });
  assert.equal(applied.text, "red_1");
  assert.equal(editor.text.includes("wire "), false);
  assert.equal(editor.index().networks.some((item) => item.name === "red_1"), true);
  assert.equal(editor.undo().applied, true);
  assert.equal(editor.index().networks.length, 0);
});

test("ошибочный текст не продолжает сохранённый прогон", async () => {
  const editor = createConfigurationEditor();
  await editor.launch();
  await editor.step();
  const tick = editor.publication().tick;
  editor.replace(editor.text.replace("constant: 60", "constant: 1.5"));
  assert.equal(editor.publication(), null);
  assert.equal(editor.view().current, false);
  assert.equal(editor.view().staleRun.tick, tick);
  const refused = await editor.step();
  assert.equal(refused.applied, false);
  assert.equal(editor.publication(), null);
  assert.equal(editor.view().staleRun.tick, tick);
});

test("сброс возвращает границу 0, шаг назад не меняет текст", async () => {
  const editor = createConfigurationEditor();
  await editor.launch();
  assert.equal(editor.publication().tick, 0);
  assert.equal(editor.publication().networks.some((network) => network.color === "red"), true);
  await editor.step();
  await editor.step();
  assert.equal(editor.publication().tick, 2);
  const text = editor.text;
  const back = await editor.back();
  assert.equal(back.applied, true);
  assert.equal(editor.publication().tick, 1);
  assert.equal(editor.text, text);
  assert.equal(editor.undo().applied, false);
  assert.equal(editor.publication().tick, 1);
  const reset = await editor.reset();
  assert.equal(reset.applied, true);
  assert.equal(editor.publication().tick, 0);
  const exhausted = await editor.back();
  assert.equal(exhausted.applied, false);
  assert.equal(exhausted.code, "history-exhausted");
  assert.equal(editor.publication().tick, 0);
});

test("один сигнал в двух сетях различим, пустая сеть остаётся в снимке", async () => {
  const editor = createConfigurationEditor({
    text: `Constant({
      enabled: true,
      red_output: red_a,
      signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
    })
    Constant({
      enabled: true,
      green_output: green_b,
      signals: [{ signal: Signal.Signals.signal_A, constant: 4 }]
    })
    Arithmetic({
      red_input: red_a,
      green_input: green_empty,
      left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
      right_operand: { constant: 0 },
      operation: Arithmetic.Operation.SUM,
      return: Signal.Signals.signal_A
    })`,
  });
  assert.equal(editor.diagnostics.map((item) => item.message).join("\n"), "");
  await editor.launch();
  const networks = editor.publication().networks;
  const red = networks.find((network) => network.name === "red_a");
  const green = networks.find((network) => network.name === "green_b");
  const empty = networks.find((network) => network.name === "green_empty");
  assert.equal(red.color, "red");
  assert.equal(green.color, "green");
  assert.equal(red.signals.find((signal) => signal.name === "signal-A").constant, 1);
  assert.equal(green.signals.find((signal) => signal.name === "signal-A").constant, 4);
  assert.deepEqual(empty.signals, []);
  assert.notEqual(red.id, green.id);
});

test("завершение токена создаёт введённое имя одной отменой и не трогает чужое", () => {
  const editor = createConfigurationEditor({
    text: `Arithmetic({
      red_input: red_limit,
      left_operand: null,
      right_operand: null,
      operation: Arithmetic.Operation.SUM
    })`,
  });
  const limitId = editor.index().networks.find((item) => item.name === "red_limit").id;
  editor.replace("Arithmetic({ red_input: red_limit, red_output: red_limi");
  assert.equal(editor.index().networks.some((item) => item.name === "red_limi"), false);
  const token = "red_output: red_limi";
  const offset = editor.text.indexOf(token) + token.length;
  const found = editor.suggestions({ offset, revision: editor.revision });
  assert.equal(found.context.kind, "network");
  assert.equal(found.context.slice, "red_limi");
  assert.equal(found.items.some((item) => item.kind === "create" || item.name === "red_new"), false);
  assert.equal(found.items.some((item) => item.name === "red_limit"), true);
  assert.equal(found.items.some((item) => item.name === "red_limi"), false);
  const finished = editor.finishNetwork({
    revision: found.revision,
    color: found.context.color,
    name: found.context.slice,
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: offset,
    selectionEnd: offset,
  });
  assert.equal(finished.applied, true);
  assert.equal(finished.text, "red_limi");
  const ordered = editor.suggestions({ kind: "network", color: "red", query: "red_limi" }).items.map((item) => item.name);
  assert.equal(ordered[0], "red_limi");
  assert.equal(ordered.includes("red_limit"), true);
  assert.equal(ordered.includes("red_new"), false);
  const created = editor.index().networks.find((item) => item.name === "red_limi");
  assert.equal(created.color, "red");
  assert.equal(editor.index().networks.find((item) => item.name === "red_limit").id, limitId);
  const revision = editor.revision;
  const again = editor.finishNetwork({
    revision,
    color: "red",
    name: "red_limi",
    range: found.context.range,
    anchor: editor.suggestions({ offset, revision }).anchor,
    selectionStart: offset,
    selectionEnd: offset,
  });
  assert.equal(again.reason, "repeat");
  assert.equal(editor.revision, revision);
  assert.equal(editor.index().networks.filter((item) => item.name === "red_limi").length, 1);
  assert.equal(editor.undo().applied, true);
  assert.equal(editor.index().networks.some((item) => item.name === "red_limi"), false);
  assert.equal(editor.index().networks.find((item) => item.name === "red_limit").id, limitId);
  assert.equal(editor.redo().applied, true);
  assert.equal(editor.index().networks.find((item) => item.name === "red_limi").id, created.id);

  editor.replace(editor.text.replace("red_input:", "red_input: "));
  const stale = editor.finishNetwork({
    revision: editor.revision,
    color: "red",
    name: "red_other",
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: offset,
    selectionEnd: offset,
  });
  assert.equal(stale.applied, false);
  assert.equal(stale.reason, "stale");
  assert.equal(editor.index().networks.some((item) => item.name === "red_other"), false);
  assert.equal(editor.text.includes("red_other"), false);
  assert.equal(editor.index().networks.find((item) => item.name === "red_limit").id, limitId);
});

test("Tab, служебное имя и невалидный ввод не создают лишнюю сеть", () => {
  const text = "Arithmetic({ red_input: red_limi";
  const editor = createConfigurationEditor({ text });
  const offset = text.indexOf("red_limi") + "red_limi".length;
  const found = editor.suggestions({ offset });
  const tabbed = editor.finishNetwork({
    revision: found.revision,
    color: "red",
    name: "red_limi",
    range: found.context.range,
    anchor: found.anchor,
    selectionStart: offset,
    selectionEnd: offset,
    tab: true,
  });
  assert.equal(tabbed.text, "red_limi\t");
  assert.match(editor.text, /red_limi\t/);
  const id = editor.index().networks.find((item) => item.name === "red_limi").id;
  assert.equal(editor.undo().applied, true);
  assert.equal(editor.text, text);
  assert.equal(editor.index().networks.some((item) => item.name === "red_limi"), false);
  assert.equal(editor.redo().applied, true);
  assert.equal(editor.index().networks.find((item) => item.name === "red_limi").id, id);

  const service = createConfigurationEditor({ text: "Arithmetic({ green_input: green_new" });
  const serviceAt = service.text.indexOf("green_new") + "green_new".length;
  const serviceFound = service.suggestions({ offset: serviceAt });
  const named = service.finishNetwork({
    revision: serviceFound.revision,
    color: "green",
    name: serviceFound.context.slice,
    range: serviceFound.context.range,
    anchor: serviceFound.anchor,
    selectionStart: serviceAt,
    selectionEnd: serviceAt,
  });
  assert.match(named.text, /^green_\d+$/);
  assert.equal(service.text.includes("green_new"), false);
  assert.equal(service.index().networks.some((item) => item.name === "green_new"), false);
  assert.equal(service.index().networks.some((item) => item.name === named.text), true);

  const ignored = createConfigurationEditor({ text: "Arithmetic({ red_input: red_1" });
  const kept = ignored.index().networks.map((item) => item.name);
  const at = ignored.text.indexOf("red_1") + "red_1".length;
  const open = ignored.suggestions({ offset: at });
  for (const name of ["", "red_", "null", "green_1", "foo"]) {
    const outcome = ignored.finishNetwork({
      revision: ignored.revision,
      color: "red",
      name,
      range: open.context.range,
      anchor: open.anchor,
      selectionStart: at,
      selectionEnd: at,
    });
    assert.equal(outcome.applied, false, name);
  }
  assert.deepEqual(ignored.index().networks.map((item) => item.name), kept);
  assert.equal(ignored.text, "Arithmetic({ red_input: red_1");
});

test("пустая история не меняет документ, новая правка очищает повтор", () => {
  const editor = createConfigurationEditor({ text: "Constant({ enabled: true })" });
  const text = editor.text;
  const revision = editor.revision;
  assert.equal(editor.canUndo, false);
  assert.equal(editor.canRedo, false);
  assert.equal(editor.undo().applied, false);
  assert.equal(editor.redo().applied, false);
  assert.equal(editor.text, text);
  assert.equal(editor.revision, revision);

  const next = `${text}\n`;
  editor.replace(next, {
    before: { start: text.length, end: text.length },
    after: { start: next.length, end: next.length },
  });
  assert.equal(editor.canUndo, true);
  assert.equal(editor.canRedo, false);
  const undone = editor.undo();
  assert.equal(undone.applied, true);
  assert.equal(editor.text, text);
  assert.deepEqual(undone.cursor, { start: text.length, end: text.length });
  assert.equal(editor.canUndo, false);
  assert.equal(editor.canRedo, true);
  const redone = editor.redo();
  assert.equal(redone.applied, true);
  assert.equal(editor.text, next);
  assert.deepEqual(redone.cursor, { start: next.length, end: next.length });

  editor.replace("Arithmetic({})");
  assert.equal(editor.canRedo, false);
  assert.equal(editor.redo().applied, false);
  assert.equal(editor.text, "Arithmetic({})");
});

test("блокирующие ошибки несут диапазон токена, пути, значения или конца текста", () => {
  const signal = createConfigurationEditor({
    text: `Decider({
      red_input: red_1,
      conditions: [{
        left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
        right_operand: { constant: 1 },
        operation: Decider.Operation.GT
      }],
      when_true: [{ signal: SSignal.Signals.signal_A, constant: 1 }]
    })`,
  });
  const path = signal.diagnostics.find((item) => item.code === "unknown-path");
  assert.equal(signal.text.slice(path.range.start, path.range.end), "SSignal.Signals.signal_A");
  assert.match(path.message, /SSignal\.Signals\.signal_A/);
  assert.equal(signal.canLaunch, false);

  const fixed = createConfigurationEditor({ text: signal.text.replace("SSignal", "Signal") });
  assert.equal(fixed.diagnostics.some((item) => item.code === "unknown-path"), false);

  const value = createConfigurationEditor({
    text: arithmetic(`
      left_operand: { red: true, green: false, signal: ${chest} },
      right_operand: { constant: "5" },
      operation: Arithmetic.Operation.SUM,
      return: ${chest}
    `),
  });
  const quoted = value.diagnostics.find((item) => item.field === "adder.right_operand.constant");
  assert.equal(value.text.slice(quoted.range.start, quoted.range.end), "\"5\"");

  const missing = createConfigurationEditor({
    text: arithmetic(`
      left_operand: { red: true, signal: ${chest} },
      right_operand: { constant: 1 },
      operation: Arithmetic.Operation.SUM,
      return: ${chest}
    `),
  });
  const green = missing.diagnostics.find((item) => item.field === "adder.left_operand.green");
  assert.equal(green.binding, "insert");
  assert.equal(green.range.start, green.range.end);
  assert.ok(green.range.start > 0);
  assert.equal(green.precise, true);

  const network = createConfigurationEditor({
    text: "Arithmetic({ red_input: blue_1 })",
  });
  const name = network.diagnostics.find((item) => item.code === "invalid-name");
  assert.equal(network.text.slice(name.range.start, name.range.end), "blue_1");

  const eof = createConfigurationEditor({ text: "Arithmetic({ red_input:" });
  const syntax = eof.diagnostics.find((item) => item.code === "syntax");
  assert.equal(syntax.range.start, eof.text.length);
  assert.equal(syntax.range.end, eof.text.length);
  assert.ok(eof.diagnostics.every((item) => item.range.start !== 0 || item.range.end !== 0));

  const several = createConfigurationEditor({
    text: `Arithmetic({
      red_input: blue_1,
      right_operand: { constant: 1.5 },
      return: SSignal.Signals.signal_A
    })`,
  });
  const slices = several.diagnostics.map((item) => several.text.slice(item.range.start, item.range.end));
  assert.ok(slices.includes("blue_1"));
  assert.ok(slices.includes("1.5"));
  assert.ok(slices.includes("SSignal.Signals.signal_A"));
  assert.equal(several.canLaunch, false);

  const clean = createConfigurationEditor();
  assert.equal(clean.diagnostics.length, 0);
  assert.equal(clean.canLaunch, true);
  const broken = clean.text.replaceAll("Signal.Signals.signal_clock", "SSignal.Signals.signal_clock");
  clean.replace(broken);
  assert.ok(clean.diagnostics.some((item) => clean.text.slice(item.range.start, item.range.end).startsWith("SSignal")));
  assert.equal(clean.canLaunch, false);
  clean.undo();
  assert.equal(clean.diagnostics.length, 0);
  assert.equal(clean.canLaunch, true);
  assert.equal(clean.text.includes("SSignal"), false);
});

test("правка снимает прежний диапазон неполного Arithmetic", () => {
  const editor = createConfigurationEditor({
    text: "Arithmetic({ left_operand: { constant: 20 } })",
  });
  const missing = editor.diagnostics.find((item) => item.field?.endsWith("right_operand"));
  assert.equal(missing?.code, "missing-field");
  const stale = { ...missing };
  editor.replace("Arithmetic({ left_operand: { constant: 20 }, right_operand: { constant: 1 }, operation: Arithmetic.Operation.SUM })");
  assert.equal(editor.diagnostics.some((item) => item.code === "missing-field"), false);
  assert.equal(editor.diagnostics.some((item) => item.revision === stale.revision && item.field === stale.field), false);
});

test("два crude-oil и два качества остаются разными каналами в публикации, шаге назад и старом прогоне", async () => {
  const text = `Constant({
    enabled: true,
    red_output: red_1,
    signals: [
      { signal: Signal.Environment.crude_oil, constant: 2 },
      { signal: Signal.Fluids.crude_oil, constant: 7 },
      { signal: Signal.Intermediate.iron_plate, constant: 4 },
      { signal: Signal.Intermediate.iron_plate.withQuality(Quality.RARE), constant: 9 }
    ]
  })
  Arithmetic({
    red_input: red_1,
    red_output: red_1,
    left_operand: { red: true, green: false, signal: Signal.Fluids.crude_oil },
    right_operand: { constant: -1 },
    operation: Arithmetic.Operation.MUL,
    return: Signal.Fluids.crude_oil
  })`;
  const editor = createConfigurationEditor({ profile: "space-age", text });
  assert.equal(editor.diagnostics.map((item) => `${item.code}:${item.message}`).join("\n"), "");
  await editor.launch();
  const read = () => editor.publication().networks.find((item) => item.name === "red_1").signals;
  const find = (signals, type, name, quality) => signals.find((item) => item.type === type && item.name === name && item.quality === quality);
  let signals = read();
  assert.equal(find(signals, "entity", "crude-oil", "normal").constant, 2);
  assert.equal(find(signals, "fluid", "crude-oil", "normal").constant, 7);
  assert.equal(find(signals, "item", "iron-plate", "normal").constant, 4);
  assert.equal(find(signals, "item", "iron-plate", "rare").constant, 9);
  await editor.step();
  signals = read();
  const cancelled = find(signals, "fluid", "crude-oil", "normal");
  assert.equal(cancelled.constant, 0);
  assert.deepEqual(cancelled.sources.map((item) => item.value).sort((left, right) => left - right), [-7, 7]);
  const entity = find(signals, "entity", "crude-oil", "normal");
  assert.equal(entity.constant, 2);
  assert.equal(entity.sources.length, 1);
  assert.equal(entity.name, cancelled.name);
  assert.notEqual(entity.type, cancelled.type);
  const plainPlate = find(signals, "item", "iron-plate", "normal");
  const rarePlate = find(signals, "item", "iron-plate", "rare");
  assert.equal(plainPlate.constant, 4);
  assert.equal(rarePlate.constant, 9);
  assert.equal(plainPlate.sources[0].deviceId, rarePlate.sources[0].deviceId);
  assert.notEqual(plainPlate.quality, rarePlate.quality);
  const back = await editor.back();
  assert.equal(back.applied, true);
  assert.equal(editor.publication().tick, 0);
  signals = read();
  const restored = find(signals, "fluid", "crude-oil", "normal");
  assert.equal(restored.constant, 7);
  assert.deepEqual(restored.sources.map((item) => item.value), [7]);
  assert.equal(find(signals, "entity", "crude-oil", "normal").constant, 2);
  editor.replace(`${text}\n`);
  assert.equal(editor.publication(), null);
  const stale = editor.view().staleRun.networks.find((item) => item.name === "red_1").signals;
  assert.equal(find(stale, "entity", "crude-oil", "normal").constant, 2);
  assert.equal(find(stale, "fluid", "crude-oil", "normal").constant, 7);
  assert.equal(find(stale, "item", "iron-plate", "rare").constant, 9);
});

function constantSource(constant) {
  return `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: ${constant} }]
})`;
}

function signalConstant(editor, networkName = "red_1", signalName = "signal-A") {
  const network = editor.publication().networks.find((item) => item.name === networkName);
  return network.signals.find((signal) => signal.name === signalName).constant;
}

function channelOrder(left, right) {
  return `${left.type}/${left.name}/${left.quality}`.localeCompare(`${right.type}/${right.name}/${right.quality}`);
}

function boundary(simulation, networks) {
  return {
    tick: simulation.tick,
    history: simulation.historyTicks().length,
    networks: [...networks].map((network) => ({
      name: network.name,
      color: network.color,
      signals: simulation.present(network).map(publishCount).sort(channelOrder),
    })).sort((left, right) => (left.name < right.name ? -1 : 1)),
  };
}

function editorBoundary(editor) {
  const publication = editor.publication();
  return {
    tick: publication.tick,
    history: publication.history,
    networks: publication.networks.map((network) => ({
      name: network.name,
      color: network.color,
      signals: network.signals
        .filter((signal) => signal.constant !== 0)
        .map((signal) => ({
          type: signal.type,
          name: signal.name,
          quality: signal.quality,
          constant: signal.constant,
        }))
        .sort(channelOrder),
    })).sort((left, right) => (left.name < right.name ? -1 : 1)),
  };
}

test("повторные шаги и запуск одной ревизии не проверяют текст заново", async () => {
  const editor = createConfigurationEditor({ text: constantSource(4) });
  const ready = configurationCheckCount();
  const stepped = await editor.step();
  assert.equal(stepped.applied, true);
  assert.equal(stepped.tick, 1);
  assert.equal(stepped.revision, editor.revision);
  await editor.launch();
  await editor.step();
  await editor.step();
  const back = await editor.back();
  const reset = await editor.reset();
  assert.equal(back.applied, true);
  assert.equal(reset.applied, true);
  assert.equal(reset.tick, 0);
  assert.equal(configurationCheckCount(), ready);
  assert.equal(signalConstant(editor), 4);
});

test("правка, отмена, повтор, вставка, формат и импорт сверяют новую ревизию", async () => {
  const editor = createConfigurationEditor({ text: constantSource(4) });
  const edited = configurationCheckCount();
  editor.replace(constantSource(8));
  assert.equal(configurationCheckCount() - edited, 1);
  assert.equal(editor.canLaunch, true);
  const undone = configurationCheckCount();
  assert.equal(editor.undo().applied, true);
  assert.equal(configurationCheckCount() - undone, 1);
  let at = configurationCheckCount();
  assert.equal((await editor.launch()).applied, true);
  assert.equal(configurationCheckCount(), at);
  assert.equal(signalConstant(editor), 4);

  const redone = configurationCheckCount();
  assert.equal(editor.redo().applied, true);
  assert.equal(configurationCheckCount() - redone, 1);
  at = configurationCheckCount();
  assert.equal((await editor.launch()).revision, editor.revision);
  assert.equal(configurationCheckCount(), at);
  assert.equal(signalConstant(editor), 8);

  const imported = `Constant({
  enabled: true,
  red_output: red_2,
  signals: [{ signal: Signal.Signals.signal_B, constant: 6 }]
})`;
  const importing = configurationCheckCount();
  editor.replace(imported);
  assert.equal(configurationCheckCount() - importing, 1);
  at = configurationCheckCount();
  assert.equal((await editor.launch()).applied, true);
  assert.equal(configurationCheckCount(), at);
  assert.equal(signalConstant(editor, "red_2", "signal-B"), 6);
  assert.equal(editor.publication().networks.some((network) => network.name === "red_1"), false);

  const compact = createConfigurationEditor({
    text: "Constant({enabled:true,red_output:red_1,signals:[{signal:Signal.Signals.signal_A,constant:4}]})",
  });
  const formatting = configurationCheckCount();
  const formatted = compact.format({ start: 0, end: 0 });
  assert.equal(formatted.applied, true);
  assert.equal(configurationCheckCount() - formatting, 1);
  assert.match(compact.text, /enabled: true/);
  at = configurationCheckCount();
  assert.equal((await compact.launch()).applied, true);
  assert.equal(configurationCheckCount(), at);
  assert.equal(signalConstant(compact), 4);

  const spliced = createConfigurationEditor({ text: constantSource(4) });
  const offset = spliced.text.indexOf("constant: 4");
  const splicing = configurationCheckCount();
  assert.equal(spliced.splice({ start: offset, end: offset + "constant: 4".length }, "constant: 7").applied, true);
  assert.equal(configurationCheckCount() - splicing, 1);
  at = configurationCheckCount();
  assert.equal((await spliced.launch()).applied, true);
  await spliced.step();
  assert.equal(configurationCheckCount(), at);
  assert.equal(signalConstant(spliced), 7);
});

test("неверный текст не запускается и не проверяется повторно", async () => {
  const editor = createConfigurationEditor({ text: constantSource(4) });
  await editor.launch();
  await editor.step();
  const tick = editor.publication().tick;
  editor.replace(constantSource("1.5"));
  assert.equal(editor.canLaunch, false);
  const diagnostic = editor.diagnostics[0];
  assert.equal(diagnostic.code, "invalid-constant");
  assert.equal(diagnostic.revision, editor.revision);
  assert.equal(typeof diagnostic.range.start, "number");
  const at = configurationCheckCount();
  const launched = await editor.launch();
  const stepped = await editor.step();
  assert.equal(configurationCheckCount(), at);
  assert.equal(launched.applied, false);
  assert.equal(stepped.applied, false);
  assert.equal(editor.publication(), null);
  assert.equal(editor.view().staleRun.tick, tick);
  assert.equal(editor.diagnostics[0].revision, editor.revision);
  assert.equal(editor.diagnostics[0].message, diagnostic.message);
});

test("параллельный запуск и поздняя ошибка не меняют новую ревизию", async () => {
  const editor = createConfigurationEditor({ text: constantSource(4) });
  const first = editor.launch();
  const second = editor.launch();
  const [older, newer] = await Promise.all([first, second]);
  assert.equal(older.stale, true);
  assert.equal(newer.applied, true);
  assert.equal(newer.revision, editor.revision);
  assert.equal(editor.publication().tick, 0);
  assert.equal((await editor.step()).tick, 1);

  const occupied = `station stop = new Station({
  depart: Signal.Signals.signal_D
})
train a = new Train({
  route: [stop],
  transit: 1,
  at: 0
})
train b = new Train({
  route: [stop],
  transit: 1,
  at: 0
})`;
  const failing = createConfigurationEditor({ text: occupied });
  assert.equal(failing.canLaunch, true);
  const pending = failing.launch();
  failing.replace(constantSource(5));
  const fresh = failing.launch();
  const late = await pending;
  const current = await fresh;
  assert.equal(late.stale, true);
  assert.equal(current.applied, true);
  assert.equal(current.revision, failing.revision);
  assert.equal(failing.diagnostics.length, 0);
  assert.equal(failing.publication().tick, 0);
  assert.equal(signalConstant(failing), 5);
  assert.equal(failing.publication().networks.some((network) => network.name === "red_1"), true);
});

test("границы редактора совпадают с прямым runtime", async () => {
  const text = `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 3 }]
})
Arithmetic({
  red_input: red_1,
  green_output: green_1,
  left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`;
  const editor = createConfigurationEditor({ text });
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const green = circuit.network("green_1");
  const signal = Signal.Signals.signal_A;
  circuit.add(new Constant({
    enabled: true,
    red_output: red,
    signals: [{ signal, constant: 3 }],
  }));
  circuit.add(new Arithmetic({
    red_input: red,
    green_output: green,
    left_operand: { red: true, green: false, signal },
    right_operand: { constant: 2 },
    operation: Arithmetic.Operation.SUM,
    return: signal,
  }));
  const simulation = await circuit.createSimulation();
  assert.equal((await editor.launch()).applied, true);
  assert.deepEqual(editorBoundary(editor), boundary(simulation, circuit.networks));
  for (let index = 0; index < 3; index += 1) {
    await editor.step();
    await simulation.step();
    assert.deepEqual(editorBoundary(editor), boundary(simulation, circuit.networks));
  }
  await editor.back();
  await simulation.back();
  assert.deepEqual(editorBoundary(editor), boundary(simulation, circuit.networks));
  await editor.reset();
  await simulation.reset();
  assert.deepEqual(editorBoundary(editor), boundary(simulation, circuit.networks));
  assert.equal(editor.publication().tick, 0);
});

test("исполнитель схемы открывается только явным запуском и старый ответ останавливается", async () => {
  const editor = createConfigurationEditor({ text: constantSource(4) });
  let opens = 0;
  editor.setEventRuntime(() => ({
    ok: true,
    mode: "worker",
    blocks: [{ id: "d1", className: "Relay", startLine: 3, userLines: 4 }],
    async open(circuit) {
      opens += 1;
      const simulation = await circuit.createSimulation();
      return { simulation, stop() {} };
    },
  }));
  editor.view();
  assert.equal(opens, 0);
  assert.equal(editor.scriptBlocks(), null);
  assert.equal((await editor.launch()).applied, true);
  assert.equal(opens, 1);
  assert.equal(editor.scriptBlocks()[0].className, "Relay");
  assert.equal(editor.retireRun().retired, true);
  assert.equal(editor.publication(), null);
  assert.equal(opens, 1);
  const refused = createConfigurationEditor({ text: constantSource(4) });
  refused.setEventRuntime(() => ({
    ok: false,
    diagnostics: [{ code: "invalid-script", message: "Сценарий пуст", block: "d9" }],
  }));
  const blocked = await refused.launch();
  assert.equal(blocked.applied, false);
  assert.equal(blocked.deviceId, "d9");
  assert.equal(refused.canLaunch, true);
  assert.equal(refused.publication(), null);

  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const racing = createConfigurationEditor({ text: constantSource(4) });
  const stops = [];
  let generation = 0;
  racing.setEventRuntime(() => {
    const id = ++generation;
    return {
      ok: true,
      mode: "worker",
      blocks: [],
      async open(circuit) {
        if (id === 1) await gate;
        const simulation = await circuit.createSimulation();
        return {
          simulation,
          stop() {
            stops.push(id);
          },
        };
      },
    };
  });
  const first = racing.launch();
  const second = racing.launch();
  release();
  const [older, newer] = await Promise.all([first, second]);
  assert.equal(older.stale, true);
  assert.equal(newer.applied, true);
  assert.deepEqual(stops, [1]);
  assert.equal(racing.publication().tick, 0);
});

function sourceFacts(signal) {
  return signal.sources.map((item) => ({
    label: item.label,
    value: item.value,
    deviceId: item.deviceId,
    port: item.port,
  }));
}

test("односекционный таймер раскрывает вклады C1 и D2 на одной границе", async () => {
  const editor = createConfigurationEditor();
  editor.setSectionContext(() => ({ id: "main", name: "Main" }));
  assert.equal((await editor.launch()).applied, true);
  const read = () => editor.publication().networks.find((item) => item.name === "red_1").signals
    .find((item) => item.name === "signal-clock");
  let clock = read();
  assert.equal(editor.publication().tick, 0);
  assert.equal(clock.constant, 1);
  assert.equal(clock.type, "virtual");
  assert.equal(clock.quality, "normal");
  assert.deepEqual(sourceFacts(clock), [{
    label: "Main.C1",
    value: 1,
    deviceId: clock.sources[0].deviceId,
    port: "red_output",
  }]);
  const constantId = clock.sources[0].deviceId;
  const constantRange = clock.sources[0].range;
  assert.match(editor.text.slice(constantRange.start, constantRange.end), /red_output/);

  assert.equal((await editor.step()).tick, 1);
  clock = read();
  assert.equal(clock.constant, 2);
  assert.deepEqual(clock.sources.map((item) => item.label), ["Main.C1", "Main.D2"]);
  assert.deepEqual(clock.sources.map((item) => item.value), [1, 1]);
  assert.equal(clock.sources[0].deviceId, constantId);
  assert.notEqual(clock.sources[0].deviceId, clock.sources[1].deviceId);
  assert.match(editor.text.slice(clock.sources[1].range.start, clock.sources[1].range.end), /red_output/);
  const badges = editor.combinatorIndex().entries.map((item) => `${item.sectionName}.${item.label}`);
  assert.deepEqual(badges, ["Main.C1", "Main.D2"]);

  assert.equal((await editor.back()).applied, true);
  clock = read();
  assert.equal(editor.publication().tick, 0);
  assert.equal(clock.constant, 1);
  assert.deepEqual(clock.sources.map((item) => ({ label: item.label, value: item.value, deviceId: item.deviceId })), [{
    label: "Main.C1",
    value: 1,
    deviceId: constantId,
  }]);
});

test("взаимно погашенные вклады оставляют нулевой итог", async () => {
  const editor = createConfigurationEditor({
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})
Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: -1 }]
})`,
  });
  editor.setSectionContext(() => ({ id: "main", name: "Main" }));
  assert.equal((await editor.launch()).applied, true);
  const signal = editor.publication().networks.find((item) => item.name === "red_1").signals
    .find((item) => item.name === "signal-A");
  assert.equal(signal.constant, 0);
  assert.deepEqual(signal.sources.map((item) => item.value), [1, -1]);
  assert.deepEqual(signal.sources.map((item) => item.label), ["Main.C1", "Main.C2"]);
});

test("вклад Network не дублирует порт и исчезает на следующей границе", async () => {
  const editor = createConfigurationEditor({
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})`,
  });
  editor.setSectionContext(() => ({ id: "main", name: "Main" }));
  editor.setEventRuntime(() => ({
    ok: true,
    mode: "worker",
    blocks: [],
    async open(circuit) {
      const attached = attachSectionScenario(circuit, {
        source: "export class Feed extends EventCombinator {\n  main() {}\n}\n",
        stateText: "{}",
      }, ["red_1"]);
      if (!attached.attached) throw new Error("сценарий раздела не подключился");
      const simulation = await circuit.createSimulation({
        executor: {
          prepare(request) {
            const device = request.devices.find((item) => item.id === attached.id);
            const wire = device?.networks?.find((item) => item.name === "red_1");
            const constant = request.phase === "init" ? 4 : 0;
            return {
              runId: request.runId,
              revision: request.revision,
              stepId: request.stepId,
              phase: request.phase,
              tick: request.tick,
              devices: wire ? [{
                id: attached.id,
                state: {},
                held: {
                  wires: [{
                    id: wire.id,
                    signals: constant === 0 ? [] : [{ signal: Signal.Signals.signal_B, constant }],
                  }],
                },
              }] : [],
            };
          },
        },
      });
      return { simulation, stop() {} };
    },
  }));
  assert.equal((await editor.launch()).applied, true);
  const network = () => editor.publication().networks.find((item) => item.name === "red_1");
  const channel = (name) => network().signals.find((item) => item.name === name);
  assert.equal(channel("signal-A").constant, 1);
  assert.equal(channel("signal-A").sources.length, 1);
  assert.equal(channel("signal-A").sources[0].label, "Main.C1");
  assert.equal(channel("signal-B").constant, 4);
  assert.equal(channel("signal-B").sources.length, 1);
  assert.equal(channel("signal-B").sources[0].value, 4);
  assert.equal(channel("signal-B").sources[0].kind, "event");
  const eventId = channel("signal-B").sources[0].deviceId;
  assert.notEqual(eventId, channel("signal-A").sources[0].deviceId);

  assert.equal((await editor.step()).tick, 1);
  assert.equal(channel("signal-A").constant, 1);
  assert.equal(channel("signal-A").sources.length, 1);
  assert.equal(channel("signal-B"), undefined);

  assert.equal((await editor.back()).applied, true);
  assert.equal(editor.publication().tick, 0);
  assert.equal(channel("signal-B").constant, 4);
  assert.equal(channel("signal-B").sources[0].deviceId, eventId);
  assert.equal(channel("signal-B").sources[0].value, 4);
});

test("сумма вкладов одного канала остаётся в int32", async () => {
  const editor = createConfigurationEditor({
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: ${INT32_MAX} }]
})
Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})`,
  });
  editor.setSectionContext(() => ({ id: "main", name: "Main" }));
  assert.equal((await editor.launch()).applied, true);
  const signal = editor.publication().networks.find((item) => item.name === "red_1").signals
    .find((item) => item.name === "signal-A");
  assert.equal(signal.constant, INT32_MIN);
  assert.deepEqual(signal.sources.map((item) => item.value), [INT32_MAX, 1]);
  assert.deepEqual(signal.sources.map((item) => item.label), ["Main.C1", "Main.C2"]);
});

test("очистка прогона повторяется, сохраняет правки и гасит поздний ответ", async () => {
  const editor = createConfigurationEditor({ text: constantSource(4) });
  editor.setSectionContext(() => ({ id: "main", name: "Main" }));
  editor.replace(constantSource(5));
  const edited = editor.text;
  assert.equal(editor.canUndo, true);
  assert.equal((await editor.launch()).applied, true);
  assert.equal(editor.publication().tick, 0);
  assert.ok(editor.combinatorIndex());
  const pending = editor.step();
  const cleared = editor.abandonRun();
  const repeated = editor.abandonRun();
  const outcome = await pending;
  assert.equal(cleared.publication, null);
  assert.equal(repeated.publication, null);
  assert.equal(outcome.stale, true);
  assert.equal(editor.publication(), null);
  assert.equal(editor.view().staleRun, null);
  assert.equal(editor.view().canStepBack, false);
  assert.equal(editor.text, edited);
  assert.equal(editor.revision, cleared.revision);
  assert.equal(editor.canUndo, true);
  assert.equal(editor.combinatorIndex(), null);
  const undone = editor.undo();
  assert.equal(undone.applied, true);
  assert.equal(editor.text, constantSource(4));
  assert.equal(editor.publication(), null);
  assert.equal(editor.view().staleRun, null);
  assert.equal(editor.canRedo, true);

  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const stops = [];
  const racing = createConfigurationEditor({ text: constantSource(4) });
  racing.setEventRuntime(() => ({
    ok: true,
    mode: "worker",
    blocks: [],
    async open(circuit) {
      await gate;
      const simulation = await circuit.createSimulation();
      return {
        simulation,
        stop() {
          stops.push("stop");
        },
      };
    },
  }));
  const launch = racing.launch();
  racing.abandonRun();
  release();
  const late = await launch;
  assert.equal(late.stale, true);
  assert.equal(racing.publication(), null);
  assert.equal(racing.view().staleRun, null);
  assert.deepEqual(stops, ["stop"]);
  const restarted = await racing.launch();
  assert.equal(restarted.applied, true);
  assert.equal(racing.publication().tick, 0);
  assert.equal((await racing.step()).tick, 1);
});

test("запуск односекционного редактора кладёт провода схемы в каталог Network", async () => {
  const editor = createConfigurationEditor({
    text: `Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})
event dispatcher = new EventCombinator({
  state: {}
})`,
  });
  editor.setEventBindingSource(() => ({
    ok: true,
    byId: new Map([["d2", [{
      id: "b1",
      direction: "in",
      port: "green_1",
      networkId: "n1",
      network: "green_1",
      color: "green",
    }]]]),
  }));
  editor.setEventRuntime(() => ({
    ok: true,
    mode: "worker",
    blocks: [],
    async open(circuit) {
      const shell = circuit.devices.find((device) => device instanceof EventCombinator);
      class Writer extends EventCombinator {
        main() {
          this.state.seen = Network.green_1.get(Signal.Signals.signal_A);
          Network.green_1.set(Signal.Signals.signal_B, 4);
        }
      }
      const writer = new Writer({ state: {} });
      circuit.replaceDevice(shell, writer);
      const simulation = await circuit.createSimulation();
      return { simulation, stop() {} };
    },
  }));
  assert.equal((await editor.launch()).applied, true);
  assert.equal((await editor.step()).tick, 1);
  const green = editor.publication().networks.find((network) => network.name === "green_1");
  const signalB = green.signals.find((item) => item.name === "signal-B");
  assert.equal(signalB.constant, 4);
});

test("const: сигнал объявляется один раз и подставляется в несколько полей", async () => {
  const plate = "Signal.Intermediate.iron_plate";
  const text = `const IronPlate = ${plate}
Constant(
  enabled: true,
  signals: [
    { signal: IronPlate, constant: 2 },
    { signal: IronPlate, constant: 5 },
  ],
  red_output: red_1
)`;
  const editor = createConfigurationEditor({ text });
  assert.equal(editor.diagnostics.length, 0, editor.diagnostics.map((item) => item.message).join("\n"));
  await editor.launch();
  await editor.step();
  const iron = editor.publication().networks.find((item) => item.name === "red_1")
    ?.signals.find((item) => item.name === "iron-plate");
  assert.equal(iron?.constant, 7);
  editor.replace(text.replace(plate, "Signal.Intermediate.copper_plate"));
  assert.equal(editor.diagnostics.length, 0);
  await editor.launch();
  await editor.step();
  const copper = editor.publication().networks.find((item) => item.name === "red_1")
    ?.signals.find((item) => item.name === "copper-plate");
  assert.equal(copper?.constant, 7);
});

test("const: опечатка, повтор, цикл и несовместимый тип дают диагностику", () => {
  const plate = "Signal.Intermediate.iron_plate";
  const brokenTypo = `const IronPlate = ${plate}
Constant(enabled: true, signals: [{ signal: IronPlat, constant: 1 }], red_output: red_1)`;
  const editorTypo = createConfigurationEditor({ text: brokenTypo });
  assert.ok(editorTypo.diagnostics.some((item) => item.code === "unknown-configuration-value"));

  const brokenDup = `const IronPlate = ${plate}
const IronPlate = ${plate}
Constant(enabled: true, signals: [{ signal: IronPlate, constant: 1 }], red_output: red_1)`;
  assert.ok(createConfigurationEditor({ text: brokenDup }).diagnostics.some((item) => item.code === "duplicate-configuration-value"));

  const brokenCycle = `const A = B
const B = A
Constant(enabled: true, signals: [{ signal: A, constant: 1 }], red_output: red_1)`;
  assert.ok(createConfigurationEditor({ text: brokenCycle }).diagnostics.some((item) => item.code === "configuration-value-cycle"));

  const brokenType = `const Count = 3
Constant(enabled: true, signals: [{ signal: Count, constant: 1 }], red_output: red_1)`;
  assert.ok(createConfigurationEditor({ text: brokenType }).diagnostics.some((item) => item.code === "invalid-signal"));
});

test("const: одинаковое имя допустимо в разных текстах разделов", () => {
  const plate = "Signal.Intermediate.iron_plate";
  const ore = "Signal.Intermediate.iron_ore";
  const left = createConfigurationEditor({
    text: `const IronOre = ${ore}
Constant(enabled: true, signals: [{ signal: IronOre, constant: 1 }], red_output: red_1)`,
  });
  const right = createConfigurationEditor({
    text: `const IronOre = ${plate}
Constant(enabled: true, signals: [{ signal: IronOre, constant: 1 }], red_output: red_1)`,
  });
  assert.equal(left.diagnostics.length, 0);
  assert.equal(right.diagnostics.length, 0);
});
