import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Catalog } from "../../../src/catalog/index.js";
import { Engine } from "../../../src/engine/index.js";
import { expectedConnections, stationScenario } from "../../fixtures/engine-events/station.mjs";

function virtual(letter) {
  return Object.freeze({ type: "virtual", name: `signal-${letter}`, quality: "normal" });
}

const A = virtual("A");
const B = virtual("B");
const C = virtual("C");
const comparisons = ["GT", "LT", "EQ", "GTE", "LTE", "NEQ"];
const arithmetic = ["SUM", "SUB", "MUL", "DIV", "MOD", "POW", "SHL", "SHR", "AND", "OR", "XOR"];

function success(result, label) {
  assert.equal(result.ok, true, `${label} — ${result.error?.code} ${result.error?.path}`);
  assert.ok(!("error" in result), label);
  assert.ok(result.value != null, label);
  return result.value;
}

function rejected(result, path, label, code = "invalid-input") {
  assert.equal(result.ok, false, label);
  assert.ok(!("value" in result), label);
  assert.equal(result.error.code, code, label);
  assert.equal(result.error.path, path, label);
  assert.equal(result.error.retryable, false, label);
}

async function loadFacts() {
  const root = new URL("../../../", import.meta.url);
  const load = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
  const catalog = success(await Catalog.open("base", load), "Catalog.open");
  const facts = success(catalog.getEngineData(), "getEngineData");
  assert.equal(facts.profile, "base");
  return facts;
}

function definition({ profile, version }, red, target, green) {
  const networks = [{ id: "R", color: "red" }, { id: "O", color: "red" }];
  const devices = [
    { id: "red", type: "constant", input: [], output: ["R"], enabled: true, signals: red },
  ];
  if (green) {
    networks.push({ id: "G", color: "green" });
    devices.push({ id: "green", type: "constant", input: [], output: ["G"], enabled: true, signals: green });
  }
  devices.push({ id: "target", input: green ? ["R", "G"] : ["R"], output: ["O"], ...target });
  return { schemeId: "bb34e36a-19bc-49c9-b57f-22f873fe804c", profile, version, networks, devices };
}

function condition(signal, operation, rightOperand, logic) {
  const row = { leftOperand: { signal, source: ["red"] }, operation, rightOperand };
  if (logic !== undefined) row.logic = logic;
  return row;
}

function decider(fields = {}) {
  return {
    type: "decider", conditions: [condition(A, "GT", { constant: 2 })],
    whenTrue: [{ signal: C, constant: 7 }], whenFalse: [{ signal: C, constant: -1 }],
    ...fields,
  };
}

function assertRows(actual, expected, label) {
  assert.ok(Array.isArray(actual), label);
  assert.equal(actual.length, expected.length, label);
  for (const row of expected) {
    const found = actual.find((item) => item.signal.name === row.signal.name);
    assert.deepEqual(found, row, label);
  }
}

function assertBoundary(sim, input, tick, expected, label) {
  for (const device of input.devices) {
    const [network] = device.output;
    const rows = device.id === "target" ? expected : device.signals;
    const state = success(sim.getDeviceState(device.id), label);
    assert.equal(state.deviceId, device.id, label);
    assert.equal(state.tick, tick, label);
    assertRows(state.outputs, rows, label);
    assertRows(success(sim.getSignals(network), label), rows, label);
    for (const signal of [A, B, C]) {
      const value = rows.find((row) => row.signal === signal)?.constant ?? 0;
      assert.equal(success(sim.read(network, signal), label), value, label);
      const parts = success(sim.getContributions(network, signal), label);
      assert.deepEqual(parts, value === 0 ? [] : [{ deviceId: device.id, value }], label);
    }
  }
}

async function start(input, facts, label) {
  const circuit = success(Engine.createCircuit(structuredClone(input), facts), label);
  const sim = success(await circuit.createSimulation(), label);
  assertBoundary(sim, input, 0, [], label);
  return sim;
}

function done(result, label) {
  const reply = success(result, label);
  assert.equal(reply.stop, "done", label);
  assert.equal(reply.completed, 1, label);
  assert.equal(reply.tick, 1, label);
}

function assertMembers(actual, expected, label) {
  assert.ok(Array.isArray(actual), label);
  assert.equal(actual.length, expected.length, label);
  for (const name of expected) assert.ok(actual.includes(name), `${label} / ${name}`);
}

test("DC-00", async () => {
  const facts = await loadFacts();
  const input = definition(facts, [], {
    type: "arithmetic", operation: "SUM", outputSignal: A,
    leftOperand: { signal: A, source: ["red"] }, rightOperand: { constant: 1 },
  });
  const sim = await start(input, facts, "SUM");

  const result = await sim.step();

  done(result, "SUM");
  assertBoundary(sim, input, 1, [{ signal: A, constant: 1 }], "SUM");
  const operations = success(Engine.getOperations("arithmetic"), "getOperations");
  assert.ok(Array.isArray(operations));
  assert.ok(operations.includes("SUB"));
});

test("DC-01", async () => {
  const facts = await loadFacts();
  for (const [operation, expected] of [
    ["GT", [-1, -1, 7]], ["LT", [7, -1, -1]], ["EQ", [-1, 7, -1]],
    ["GTE", [-1, 7, 7]], ["LTE", [7, 7, -1]], ["NEQ", [7, -1, 7]],
  ]) {
    for (const value of [1, 2, 3]) {
      const label = `${value} ${operation} 2`;
      const device = decider({ conditions: [condition(A, operation, { constant: 2 })] });
      const input = definition(facts, [{ signal: A, constant: value }], device);
      const sim = await start(input, facts, label);

      const result = await sim.step();

      done(result, label);
      assertBoundary(sim, input, 1, [{ signal: C, constant: expected[value - 1] }], label);
    }
  }
  assertMembers(success(Engine.getOperations("decider"), "getOperations"), comparisons, "decider");
});

test("DC-02", async () => {
  const facts = await loadFacts();
  for (const [label, first, whenFalse, expected] of [
    ["GT OR GT AND EQ", "GT", [{ signal: C, constant: -1 }], [{ signal: C, constant: 7 }]],
    ["LT OR GT AND EQ", "LT", [{ signal: C, constant: -1 }], [{ signal: C, constant: -1 }]],
    ["пустая ложная ветвь", "LT", [], []],
  ]) {
    const device = decider({
      conditions: [
        condition(A, first, { constant: 2 }),
        condition(B, "GT", { constant: 2 }, "OR"),
        condition(B, "EQ", { constant: 2 }, "AND"),
      ],
      whenFalse,
    });
    const input = definition(facts, [{ signal: A, constant: 3 }, { signal: B, constant: 1 }], device);
    const sim = await start(input, facts, label);

    const result = await sim.step();

    done(result, label);
    assertBoundary(sim, input, 1, expected, label);
  }
});

test("DC-03", async () => {
  const facts = await loadFacts();
  for (const [label, fields, expected] of [
    ["копировать B из green", { whenTrue: [{ signal: B, source: ["green"] }] }, [{ signal: B, constant: 9 }]],
    ["копировать B из red", { whenTrue: [{ signal: B, source: ["red"] }] }, []],
    ["A EQ B из green", {
      conditions: [condition(A, "EQ", { signal: B, source: ["green"] })],
    }, [{ signal: C, constant: -1 }]],
  ]) {
    const input = definition(facts, [{ signal: A, constant: 3 }], decider(fields), [{ signal: B, constant: 9 }]);
    const sim = await start(input, facts, label);

    const result = await sim.step();

    done(result, label);
    assertBoundary(sim, input, 1, expected, label);
  }
});

test("DC-04", async () => {
  const facts = await loadFacts();
  const red = [{ signal: A, constant: 3 }, { signal: B, constant: -1 }];
  const b = { signal: B, source: ["red"] };
  for (const [label, signals, check, fields, expected] of [
    ["пустая R, everything", [], condition("everything", "GT", { constant: 0 }), {}, [{ signal: C, constant: 7 }]],
    ["пустая R, anything", [], condition("anything", "GT", { constant: 0 }), {}, [{ signal: C, constant: -1 }]],
    ["пустая R, A EQ 0", [], condition(A, "EQ", { constant: 0 }), {}, [{ signal: C, constant: 7 }]],
    ["everything GT 0", red, condition("everything", "GT", { constant: 0 }), {}, [{ signal: C, constant: -1 }]],
    ["anything GT 0", red, condition("anything", "GT", { constant: 0 }), {}, [{ signal: C, constant: 7 }]],
    ["everything GT B", red, condition("everything", "GT", b), {}, [{ signal: C, constant: 7 }]],
    ["anything EQ B", red, condition("anything", "EQ", b), {}, [{ signal: C, constant: -1 }]],
    ["each EQ B", red, condition("each", "EQ", b), {
      whenTrue: [{ signal: "each", source: ["red"] }], whenFalse: [],
    }, [{ signal: B, constant: -1 }]],
  ]) {
    const input = definition(facts, signals, decider({ conditions: [check], ...fields }));
    const sim = await start(input, facts, label);

    const result = await sim.step();

    done(result, label);
    assertBoundary(sim, input, 1, expected, label);
  }
});

test("DC-05", async () => {
  const facts = await loadFacts();
  const each = condition("each", "GT", { constant: 0 });
  const copy = { signal: "each", source: ["red"] };
  const five = { signal: "each", constant: 5 };
  for (const [label, fields, expected] of [
    ["копирование", {
      conditions: [each], whenTrue: [copy], whenFalse: [],
    }, [{ signal: A, constant: 3 }]],
    ["фиксированное количество", {
      conditions: [each], whenTrue: [five], whenFalse: [],
    }, [{ signal: A, constant: 5 }]],
    ["обе ветви", {
      conditions: [each], whenTrue: [five], whenFalse: [copy],
    }, [{ signal: A, constant: 5 }, { signal: B, constant: -1 }]],
    ["копировать everything", {
      whenTrue: [{ signal: "everything", source: ["red"] }],
    }, [{ signal: A, constant: 3 }, { signal: B, constant: -1 }]],
  ]) {
    const input = definition(facts, [{ signal: A, constant: 3 }, { signal: B, constant: -1 }], decider(fields));
    const sim = await start(input, facts, label);

    const result = await sim.step();

    done(result, label);
    assertBoundary(sim, input, 1, expected, label);
  }
});

test("DC-06", async () => {
  const facts = await loadFacts();
  const red = [{ signal: A, constant: 3 }];
  const original = definition(facts, red, decider());
  const saved = success(Engine.createCircuit(structuredClone(original), facts), "исходный Circuit");
  const sim = success(await saved.createSimulation(), "исходный прогон");
  assertBoundary(sim, original, 0, [], "до проверки");
  done(await sim.step(), "исходный шаг");
  assertBoundary(sim, original, 1, [{ signal: C, constant: 7 }], "исходный выход");

  for (const [label, change, path] of [
    ["нет условий", (d) => { d.conditions = []; }, "conditions"],
    ["logic у первого", (d) => { d.conditions[0].logic = "AND"; }, "conditions/0/logic"],
    ["logic нет у второго", (d) => {
      d.conditions.push(condition(B, "EQ", { constant: 0 }));
    }, "conditions/1/logic"],
    ["each с OR", (d) => {
      d.conditions.push(condition("each", "GT", { constant: 0 }, "OR"));
    }, "conditions/1/logic"],
    ["constant и source", (d) => { d.whenTrue[0].source = ["red"]; }, "whenTrue/0/source"],
    ["метасигнал справа", (d) => {
      d.conditions[0].rightOperand = { signal: "anything", source: ["red"] };
    }, "conditions/0/rightOperand/signal"],
    ["число слева", (d) => { d.conditions[0].leftOperand = { constant: 3 }; }, "conditions/0/leftOperand"],
    ["each без each", (d) => { d.whenTrue[0].signal = "each"; }, "whenTrue/0/signal"],
    ["everything при each", (d) => {
      d.conditions[0].leftOperand.signal = "each";
      d.whenTrue[0] = { signal: "everything", source: ["red"] };
    }, "whenTrue/0/signal"],
  ]) {
    const device = decider();
    change(device);
    const input = definition(facts, red, device);

    const result = Engine.createCircuit(input, facts);

    rejected(result, `/devices/1/${path}`, label);
    assert.deepEqual(success(saved.getCombinator("target"), label), original.devices[1], label);
    assertBoundary(sim, original, 1, [{ signal: C, constant: 7 }], label);
  }
});

test("DC-07", async () => {
  const facts = await loadFacts();
  const red = [{ signal: A, constant: 3 }];
  const full = definition(facts, red, decider({ whenTrue: [{ signal: "anything", source: ["red"] }] }));
  const sim = await start(full, facts, "непустой anything");

  const stopped = success(await sim.step(), "непустой anything");

  assert.equal(stopped.stop, "error");
  assert.equal(stopped.completed, 0);
  assert.equal(stopped.tick, 0);
  assert.equal(stopped.fault.code, "unsupported-case");
  assert.equal(stopped.fault.tick, 1);
  assertBoundary(sim, full, 0, [], "после отказа");

  const empty = definition(facts, [], decider({
    conditions: [condition(A, "EQ", { constant: 0 })],
    whenTrue: [{ signal: "anything", source: ["red"] }],
  }));
  const other = await start(empty, facts, "пустой anything");

  const result = await other.step();

  done(result, "пустой anything");
  assertBoundary(other, empty, 1, [], "пустой anything");

  const each = condition("each", "GT", { constant: 0 });
  for (const [label, fields, green, path] of [
    ["each и anything", {
      conditions: [each, condition("anything", "GT", { constant: 0 }, "AND")],
    }, undefined, "/devices/1/conditions/1/leftOperand/signal"],
    ["два C", {
      whenTrue: [{ signal: C, constant: 7 }, { signal: C, constant: 1 }],
    }, undefined, "/devices/1/whenTrue/1/signal"],
    ["разные маски", {
      conditions: [each], whenTrue: [{ signal: "each", source: ["green"] }],
    }, [{ signal: B, constant: 9 }], "/devices/2/whenTrue/0/source"],
    ["обычный выход при each", {
      conditions: [each], whenTrue: [{ signal: A, source: ["red"] }],
    }, undefined, "/devices/1/whenTrue/0/signal"],
  ]) {
    const input = definition(facts, red, decider(fields), green);

    const built = Engine.createCircuit(input, facts);

    rejected(built, path, label, "unsupported-case");
  }
});

function variants(type, operations, count) {
  const schema = success(Engine.getSchema(type), type);
  assert.equal(schema.type, type);
  assert.ok(!("operation" in schema), type);
  assert.ok(Array.isArray(schema.variants), type);
  assert.equal(schema.variants.length, count, type);
  assertMembers(success(Engine.getOperations(type), type), operations, type);
  return schema.variants;
}

function assertFields(variant, expected, label) {
  assert.ok(variant, label);
  assert.ok(Array.isArray(variant.fields), label);
  const fields = [["id", "id"], ["input", "id[]"], ["output", "id[]"], ...expected];
  assert.equal(variant.fields.length, fields.length, label);
  for (const [name, kind] of fields) {
    const actual = variant.fields.find((field) => field.name === name);
    assert.deepEqual(actual, { name, kind, required: true }, `${label} / ${name}`);
  }
}

function assertBuild(facts, device, required, label) {
  const input = definition(facts, [{ signal: A, constant: 3 }], device);
  const missing = structuredClone(input);
  delete missing.devices[1][required];

  const accepted = Engine.createCircuit(structuredClone(input), facts);
  const invalid = Engine.createCircuit(missing, facts);

  const circuit = success(accepted, label);
  assert.deepEqual(success(circuit.getCombinator("target"), label), input.devices[1], label);
  rejected(invalid, `/devices/1/${required}`, label);
}

function assertEventSchemaFields(variant, label) {
  assert.ok(variant, label);
  for (const [name, kind] of [
    ["id", "id"], ["input", "id[]"], ["output", "id[]"], ["entry", "id"],
  ]) {
    const actual = variant.fields.find((field) => field.name === name);
    assert.deepEqual(actual, { name, kind, required: true }, `${label} / ${name}`);
  }
  assert.ok(!variant.fields.some((field) => field.name === "everyTick"), label);
  assert.ok(!variant.fields.some((field) => field.name === "operation"), label);
}

test("DC-08", async () => {
  const facts = await loadFacts();
  const types = success(Engine.getCombinatorTypes(), "getCombinatorTypes");
  assertMembers(types, ["constant", "arithmetic", "decider", "selector", "event"], "типы");

  const constants = variants("constant", [], 2);
  for (const [name, kind] of [["signals", "Count[]"], ["sections", "Bank[]"]]) {
    const variant = constants.find((item) => item.fields.some((field) => field.name === name));
    assertFields(variant, [["enabled", "bool"], [name, kind]], name);
    assert.ok(!("operation" in variant), name);
    assertBuild(facts, { type: "constant", input: [], enabled: true, [name]: [] }, "enabled", name);
  }

  const calculations = variants("arithmetic", arithmetic, 11);
  for (const operation of arithmetic) {
    const variant = calculations.find((item) => item.operation === operation);
    assertFields(variant, [
      ["leftOperand", "Operand"], ["rightOperand", "Operand"], ["outputSignal", "Channel|each"],
    ], operation);
    assertBuild(facts, {
      type: "arithmetic", operation, leftOperand: { signal: A, source: ["red"] },
      rightOperand: { constant: 2 }, outputSignal: B,
    }, "rightOperand", operation);
  }

  const [form] = variants("decider", comparisons, 1);
  assertFields(form, [
    ["conditions", "Condition+"], ["whenTrue", "Output[]"], ["whenFalse", "Output[]"],
  ], "decider");
  assert.ok(!("operation" in form));
  assertBuild(facts, decider(), "whenFalse", "decider");

  const eventOps = success(Engine.getOperations("event"), "event operations");
  assert.deepEqual(eventOps, []);
  const [eventForm] = variants("event", [], 1);
  assertEventSchemaFields(eventForm, "event");

  const stationInput = stationScenario(facts);
  const stationCircuit = success(Engine.createCircuit(structuredClone(stationInput), facts), "станция с program");
  assert.deepEqual(success(stationCircuit.getCombinator("sender")), stationInput.devices[3]);
  assert.deepEqual(success(stationCircuit.getCombinator("receiver")), stationInput.devices[4]);
  assert.deepEqual(success(stationCircuit.getConnections("O")), expectedConnections.O);

  rejected(Engine.createCircuit((() => {
    const copy = stationScenario(facts);
    delete copy.program;
    return copy;
  })(), facts), "/program", "нет program", "invalid-input");

  rejected(Engine.createCircuit((() => {
    const copy = stationScenario(facts);
    delete copy.devices[3].entry;
    return copy;
  })(), facts), "/devices/3/entry", "нет entry");

  const launch = await stationCircuit.createSimulation();
  assert.equal(launch.ok, false, "запуск без executor");
  assert.ok(!("value" in launch), "нет Simulation");
  assert.equal(launch.error.code, "not-ready", "not-ready");
  assert.equal(launch.error.retryable, false);
});