import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Catalog } from "../../../src/catalog/index.js";
import { Engine } from "../../../src/engine/index.js";

const A = Object.freeze({ type: "virtual", name: "signal-A", quality: "normal" });
const B = Object.freeze({ type: "virtual", name: "signal-B", quality: "normal" });
const MIN_I32 = -2147483648;
const MAX_I32 = 2147483647;

function success(result, label) {
  assert.equal(result.ok, true, `${label} — ${result.error?.code} ${result.error?.path}`);
  assert.ok(!("error" in result), label);
  assert.ok(result.value != null, label);
  return result.value;
}

function invalid(result, path, label) {
  assert.equal(result.ok, false, label);
  assert.ok(!("value" in result), label);
  assert.equal(result.error.code, "invalid-input", label);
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

function bank() {
  return { active: true, multiplier: 1, filters: [{ signal: { ...A }, min: 10, max: null }] };
}

function definition({ profile, version }, fields) {
  return {
    schemeId: "bb34e36a-19bc-49c9-b57f-22f873fe804c",
    profile, version,
    networks: [{ id: "R", color: "red" }],
    devices: [{ id: "src", type: "constant", input: [], output: ["R"], enabled: true, ...fields }],
  };
}

function assertSource(sim, tick, expected, label) {
  const state = success(sim.getDeviceState("src"), label);
  assert.equal(state.deviceId, "src", label);
  assert.equal(state.tick, tick, label);
  assert.equal(success(sim.read("R", A), label), expected, label);
  const signals = success(sim.getSignals("R"), label);
  const parts = success(sim.getContributions("R", A), label);
  if (expected === 0) {
    assert.deepEqual(state.outputs, [], label);
    assert.deepEqual(signals, [], label);
    assert.deepEqual(parts, [], label);
  } else {
    assert.deepEqual(state.outputs, [{ signal: A, constant: expected }], label);
    assert.deepEqual(signals, [{ signal: A, constant: expected }], label);
    assert.deepEqual(parts, [{ deviceId: "src", value: expected }], label);
  }
}

function assertStep(result, count, label) {
  const reply = success(result, label);
  assert.equal(reply.stop, "done", label);
  assert.equal(reply.completed, count, label);
  assert.equal(reply.tick, count, label);
}

test("KC-00", async () => {
  const facts = await loadFacts();
  const input = definition(facts, { signals: [{ signal: { ...A }, constant: 10 }] });
  const circuit = success(Engine.createCircuit(input, facts), "signals");
  const sim = success(await circuit.createSimulation(), "signals");

  assertSource(sim, 0, 10, "signals на t0");
  const step = await sim.step();

  assertStep(step, 1, "первый шаг");
  assertSource(sim, 1, 10, "signals на t1");
});

test("KC-01", async () => {
  const facts = await loadFacts();
  for (const max of [null, 100]) {
    const label = `max=${max}`;
    const section = bank();
    section.filters[0].max = max;
    const input = definition(facts, { sections: [section] });

    const circuit = success(Engine.createCircuit(input, facts), label);
    const sim = success(await circuit.createSimulation(), label);

    assertSource(sim, 0, 10, label);
  }
});

test("KC-02", async () => {
  const facts = await loadFacts();
  for (const [multiplier, expected] of [[0.5, 5], [0, 0], [-1, -10]]) {
    const label = `multiplier=${multiplier}`;
    const input = definition(facts, { sections: [{ ...bank(), multiplier }] });

    const circuit = success(Engine.createCircuit(input, facts), label);
    const sim = success(await circuit.createSimulation(), label);

    assertSource(sim, 0, expected, label);
  }
});

test("KC-03", async () => {
  const facts = await loadFacts();
  for (const [min, max] of [
    [MIN_I32, null], [MAX_I32, null], [MIN_I32, MIN_I32], [MIN_I32, MAX_I32],
  ]) {
    const label = `min=${min}, max=${max}`;
    const section = bank();
    section.filters[0] = { signal: { ...A }, min, max };
    const input = definition(facts, { sections: [section] });

    const circuit = success(Engine.createCircuit(input, facts), label);
    const stored = success(circuit.getCombinator("src"), label);

    assert.deepEqual(stored.sections[0].filters, [{ signal: A, min, max }], label);
    const sim = success(await circuit.createSimulation(), label);
    assertSource(sim, 0, min, label);
  }

  for (const [field, value] of [
    ["min", 2147483648], ["min", -2147483649], ["min", 1.5],
    ["max", 2147483648], ["max", -2147483649], ["max", 1.5], ["max", "10"],
  ]) {
    const section = bank();
    if (field === "max") section.filters[0].min = MIN_I32;
    section.filters[0][field] = value;
    const input = definition(facts, { sections: [section] });

    const result = Engine.createCircuit(input, facts);
    invalid(result, `/devices/0/sections/0/filters/0/${field}`, `${field}=${JSON.stringify(value)}`);
  }

  const missing = bank();
  missing.filters[0].min = MIN_I32;
  delete missing.filters[0].max;
  const result = Engine.createCircuit(definition(facts, { sections: [missing] }), facts);
  invalid(result, "/devices/0/sections/0/filters/0/max", "нет max");
});

test("KC-04", async () => {
  const facts = await loadFacts();
  for (const [label, enabled, active, empty, expected] of [
    ["обе секции", true, true, false, 6],
    ["вторая выключена", true, false, false, 10],
    ["источник выключен", false, true, false, 0],
    ["нет секций", true, true, true, 0],
  ]) {
    const second = bank();
    second.filters[0].min = -4;
    second.active = active;
    const input = definition(facts, { enabled, sections: empty ? [] : [bank(), second] });
    const circuit = success(Engine.createCircuit(input, facts), label);
    const sim = success(await circuit.createSimulation(), label);
    const rows = [{ networkId: "R", deviceId: "src", directions: ["out"] }];

    assert.deepEqual(success(circuit.getConnections("R"), label), rows, label);
    assertSource(sim, 0, expected, label);
    const step = await sim.step(100);

    assertStep(step, 100, label);
    assertSource(sim, 100, expected, label);
    assert.deepEqual(success(circuit.getConnections("R"), label), rows, label);
  }
});

function grouped(facts) {
  const input = definition(facts, { sections: [{ ...bank(), group: "g" }] });
  const reordered = { max: null, min: 10, signal: { quality: "normal", name: "signal-A", type: "virtual" } };
  input.devices.push({
    id: "other", type: "constant", input: [], output: ["R"], enabled: true,
    sections: [{ group: "g", filters: [reordered], multiplier: 0.5, active: true }],
  });
  return input;
}

test("KC-05", async () => {
  const facts = await loadFacts();
  const circuit = success(Engine.createCircuit(grouped(facts), facts), "group=g");
  const sim = success(await circuit.createSimulation(), "group=g");

  assert.equal(success(sim.read("R", A), "R/A"), 15);
  assert.deepEqual(success(sim.getSignals("R"), "R"), [{ signal: A, constant: 15 }]);
  assert.deepEqual(success(sim.getContributions("R", A), "R/A"), [
    { deviceId: "src", value: 10 }, { deviceId: "other", value: 5 },
  ]);
  for (const [id, value] of [["src", 10], ["other", 5]]) {
    const state = success(sim.getDeviceState(id), id);
    assert.equal(state.deviceId, id);
    assert.equal(state.tick, 0);
    assert.deepEqual(state.outputs, [{ signal: A, constant: value }]);
  }

  const different = grouped(facts);
  different.devices[1].sections[0].filters[0].min = 12;
  const swapped = grouped(facts);
  swapped.devices[0].sections[0].filters.push({ signal: { ...B }, min: 2, max: null });
  swapped.devices[1].sections[0].filters.unshift({ signal: { ...B }, min: 2, max: null });
  const duplicate = grouped(facts);
  duplicate.devices[1].sections[0].filters.push({ signal: { ...A }, min: 10, max: null });

  for (const [label, input] of [["min=12", different], ["[B,A]", swapped], ["повтор A", duplicate]]) {
    const result = Engine.createCircuit(input, facts);
    invalid(result, "/devices/1/sections/0/filters", label);
  }
});

function assertConstantSchema(schema) {
  assert.equal(schema.type, "constant");
  assert.ok(Array.isArray(schema.variants));
  assert.equal(schema.variants.length, 2);
  const ports = [
    { name: "id", kind: "id", required: true },
    { name: "input", kind: "id[]", required: true },
    { name: "output", kind: "id[]", required: true },
    { name: "enabled", kind: "bool", required: true },
  ];
  for (const field of [
    { name: "signals", kind: "Count[]", required: true },
    { name: "sections", kind: "Bank[]", required: true },
  ]) {
    const form = schema.variants.find((v) => v.fields.some((item) => item.name === field.name));
    assert.ok(form, field.name);
    assert.ok(!("operation" in form), field.name);
    assert.ok(Array.isArray(form.fields), field.name);
    assert.equal(form.fields.length, 5, field.name);
    for (const expected of [...ports, field]) {
      const actual = form.fields.find((item) => item.name === expected.name);
      assert.deepEqual(actual, expected, `${field.name} / ${expected.name}`);
    }
  }
}

test("KC-06", async () => {
  const facts = await loadFacts();
  const schema = success(Engine.getSchema("constant"), "getSchema");
  assertConstantSchema(schema);
  assert.deepEqual(success(Engine.getOperations("constant"), "getOperations"), []);

  const signals = definition(facts, { signals: [{ signal: { ...A }, constant: 10 }] });
  const sections = definition(facts, { sections: [bank()] });
  for (const [label, input] of [["signals", signals], ["sections", sections]]) {
    const circuit = success(Engine.createCircuit(input, facts), label);
    const sim = success(await circuit.createSimulation(), label);
    assertSource(sim, 0, 10, label);
  }

  const both = definition(facts, { signals: [{ signal: { ...A }, constant: 10 }], sections: [bank()] });
  invalid(Engine.createCircuit(both, facts), "/devices/0/sections", "обе формы");
  const neither = definition(facts, {});
  invalid(Engine.createCircuit(neither, facts), "/devices/0", "нет обеих форм");

  Reflect.set(schema.variants[0].fields[0], "required", false);
  Reflect.set(schema.variants[1].fields, "length", 0);
  Reflect.set(schema.variants, "length", 0);
  assertConstantSchema(success(Engine.getSchema("constant"), "повторное чтение"));
});

test("KC-07", async () => {
  const facts = await loadFacts();
  const original = definition(facts, { sections: [bank()] });
  const circuit = success(Engine.createCircuit(original, facts), "исходная схема");
  const sim = success(await circuit.createSimulation(), "исходный прогон");
  assertSource(sim, 0, 10, "до отказов");

  for (const [label, change, field] of [
    ["Infinity", (s) => { s.multiplier = Infinity; }, "multiplier"],
    ["NaN", (s) => { s.multiplier = NaN; }, "multiplier"],
    ["строка 1", (s) => { s.multiplier = "1"; }, "multiplier"],
    ["пустой group", (s) => { s.group = ""; }, "group"],
    ["each", (s) => { s.filters[0].signal = "each"; }, "filters/0/signal"],
  ]) {
    const section = bank();
    change(section);
    const input = definition(facts, { sections: [section] });

    const result = Engine.createCircuit(input, facts);

    invalid(result, `/devices/0/sections/0/${field}`, label);
    assertSource(sim, 0, 10, label);
  }
});

test("KC-08", async () => {
  const facts = await loadFacts();
  const exact = definition(facts, { sections: [{ ...bank(), multiplier: 0.5 }] });
  const circuit = success(Engine.createCircuit(exact, facts), "10 × 0.5");
  const sim = success(await circuit.createSimulation(), "10 × 0.5");
  assertSource(sim, 0, 5, "10 × 0.5");

  for (const [label, min, multiplier] of [["3 × 0.5", 3, 0.5], ["MAX_I32 × 2", MAX_I32, 2]]) {
    const section = bank();
    section.filters[0].min = min;
    section.multiplier = multiplier;
    const input = definition(facts, { sections: [section] });
    const prepared = success(Engine.createCircuit(input, facts), label);

    const result = await prepared.createSimulation();

    assert.equal(result.ok, false, label);
    assert.ok(!("value" in result), label);
    assert.equal(result.error.code, "unsupported-case", label);
    assert.equal(result.error.retryable, false, label);
    assertSource(sim, 0, 5, label);
  }
});
