import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Catalog } from "../../../src/catalog/index.js";
import { Engine } from "../../../src/engine/index.js";

function channel(type, name, quality = "normal") {
  return Object.freeze({ type, name, quality });
}

const A = channel("virtual", "signal-A", "normal");
const B = channel("virtual", "signal-B", "normal");
const C = channel("virtual", "signal-C", "normal");
const Z = channel("virtual", "signal-Z", "normal");

function count(signal, constant) {
  return { signal, constant };
}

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

async function loadFacts(profile) {
  const root = new URL("../../../", import.meta.url);
  const load = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
  const catalog = success(await Catalog.open(profile, load), "Catalog.open");
  const facts = success(catalog.getEngineData(), "getEngineData");
  assert.equal(facts.profile, profile);
  return facts;
}

function item(facts, name) {
  const row = facts.signals.find((entry) => entry.type === "item" && entry.name === name);
  assert.ok(row, name);
  return row;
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

function selector(operation, fields = {}) {
  return { type: "selector", operation, ...fields };
}

function sameSignal(a, b) {
  return a.type === b.type && a.name === b.name && a.quality === b.quality;
}

function assertRows(actual, expected, label) {
  assert.ok(Array.isArray(actual), label);
  assert.equal(actual.length, expected.length, label);
  for (const row of expected) {
    const found = actual.find((entry) => sameSignal(entry.signal, row.signal));
    assert.deepEqual(found, row, label);
  }
}

function assertBoundary(sim, input, tick, expected, label) {
  const channels = new Set([A, B, C, Z]);
  for (const row of expected) channels.add(row.signal);
  for (const device of input.devices) {
    const [network] = device.output;
    const rows = device.id === "target" ? expected : device.signals;
    for (const row of rows) channels.add(row.signal);
    const state = success(sim.getDeviceState(device.id), label);
    assert.equal(state.deviceId, device.id, label);
    assert.equal(state.tick, tick, label);
    assertRows(state.outputs, rows, label);
    assertRows(success(sim.getSignals(network), label), rows, label);
    for (const signal of channels) {
      const value = rows.find((row) => sameSignal(signal, row.signal))?.constant ?? 0;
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

function stepError(result, sim, input, label) {
  const reply = success(result, label);
  assert.equal(reply.stop, "error", label);
  assert.equal(reply.completed, 0, label);
  assert.equal(reply.tick, 0, label);
  assert.equal(reply.fault.code, "unsupported-case", label);
  assert.equal(reply.fault.tick, 1, label);
  assertBoundary(sim, input, 0, [], label);
}

test("KS-00", async () => {
  const facts = await loadFacts("base");
  const barrel = item(facts, "water-barrel");
  assert.equal(barrel.stackSize, 10);
  assert.equal(barrel.weight, 10000);
  assert.ok(!Object.hasOwn(item(facts, "iron-plate"), "weight"));
  const input = definition(facts, [count(A, 3)], {
    type: "decider",
    conditions: [{
      leftOperand: { signal: A, source: ["red"] }, operation: "GT", rightOperand: { constant: 2 },
    }],
    whenTrue: [count(C, 7)], whenFalse: [],
  });
  const sim = await start(input, facts, "Decider");

  const result = await sim.step();

  done(result, "Decider");
  assertBoundary(sim, input, 1, [count(C, 7)], "Decider");
});

test("KS-01", async () => {
  const facts = await loadFacts("base");
  for (const [compare, expected] of [
    ["EQ", [count(B, 3)]], ["GT", [count(C, -2)]], ["LT", [count(A, 10)]],
    ["GTE", [count(B, 3), count(C, -2)]], ["LTE", [count(A, 10), count(B, 3)]],
    ["NEQ", [count(A, 10), count(C, -2)]],
  ]) {
    const device = selector("SELECT", { sort: "DESC", compare, index: { constant: 1 } });
    const input = definition(facts, [count(A, 10), count(B, 3), count(C, -2)], device);
    const sim = await start(input, facts, compare);

    const result = await sim.step();

    done(result, compare);
    assertBoundary(sim, input, 1, expected, compare);
  }
});

test("KS-02", async () => {
  const facts = await loadFacts("base");
  const rows = [count(A, 10), count(B, 3), count(C, -2)];
  for (const [label, red, sort, index, expected] of [
    ["ASC 0", rows, "ASC", { constant: 0 }, [count(C, -2)]],
    ["ASC 3", rows, "ASC", { constant: 3 }, []],
    ["один канал", [count(A, 10)], "ASC", { constant: 7 }, [count(A, 10)]],
    ["пустая R", [], "ASC", { constant: 0 }, []],
    ["DESC по B", [count(A, 10), count(B, 1), count(C, -2)], "DESC", { signal: B }, [count(B, 1)]],
  ]) {
    const input = definition(facts, red, selector("SELECT", { sort, index, compare: "EQ" }));
    const sim = await start(input, facts, label);

    const result = await sim.step();

    done(result, label);
    assertBoundary(sim, input, 1, expected, label);
  }

  const tied = definition(facts, [count(A, 10), count(B, 10)], selector("SELECT", {
    sort: "DESC", compare: "EQ", index: { constant: 0 },
  }));
  const sim = await start(tied, facts, "равные значения");
  const result = await sim.step();
  stepError(result, sim, tied, "равные значения");
});

test("KS-03", async () => {
  const facts = await loadFacts("base");
  const rows = [count(A, 100), count(B, -2)];
  for (const [label, red, green, expected] of [
    ["пустая R", [], undefined, []],
    ["только R", rows, undefined, [count(Z, 2)]],
    ["погашение A", rows, [count(A, -100)], [count(Z, 1)]],
  ]) {
    const input = definition(facts, red, selector("COUNT", { signal: Z }), green);
    const sim = await start(input, facts, label);

    const result = await sim.step();

    done(result, label);
    assertBoundary(sim, input, 1, expected, label);
  }
});

test("KS-04", async () => {
  for (const [profile, quality] of [["base", "normal"], ["space-age", "rare"]]) {
    const facts = await loadFacts(profile);
    const barrel = channel("item", "water-barrel", quality);
    const water = channel("fluid", "water", quality);
    const a = channel("virtual", "signal-A", quality);
    for (const [operation, expected] of [["STACK_SIZE", 10], ["ROCKET_CAPACITY", 100]]) {
      const label = `${operation} / ${profile} / ${quality}`;
      const input = definition(facts, [count(barrel, 3), count(water, 3), count(a, 3)], selector(operation));
      const sim = await start(input, facts, label);

      const result = await sim.step();

      done(result, label);
      assertBoundary(sim, input, 1, [count(barrel, expected)], label);
    }
  }
});

test("KS-05", async () => {
  const facts = await loadFacts("base");
  assert.ok(!Object.hasOwn(item(facts, "iron-plate"), "weight"));
  const fish = item(facts, "raw-fish");
  assert.ok(Number.isFinite(fish.weight) && !Number.isInteger(fish.weight));
  assert.equal(item(facts, "spidertron").weight, 1000000);
  assert.equal(item(facts, "rocket-silo").weight, 10000000);
  for (const [name, expected] of [
    ["iron-plate", "error"], ["raw-fish", "error"], ["spidertron", 1], ["rocket-silo", 0],
  ]) {
    const signal = channel("item", name);
    const input = definition(facts, [count(signal, 3)], selector("ROCKET_CAPACITY"));
    const sim = await start(input, facts, name);

    const result = await sim.step();

    if (expected === "error") {
      stepError(result, sim, input, name);
    } else {
      done(result, name);
      assertBoundary(sim, input, 1, expected === 0 ? [] : [count(signal, 1)], name);
    }
  }

  const broken = structuredClone(facts);
  delete item(broken, "water-barrel").stackSize;
  const input = definition(facts, [count(channel("item", "water-barrel"), 3)], selector("STACK_SIZE"));
  const sim = await start(input, broken, "нет stackSize");
  const result = await sim.step();
  stepError(result, sim, input, "нет stackSize");
  assert.equal(item(facts, "water-barrel").stackSize, 10);
});

test("KS-06", async () => {
  const facts = await loadFacts("space-age");
  const normal = channel("item", "water-barrel", "normal");
  const rare = channel("item", "water-barrel", "rare");
  const legendary = channel("item", "water-barrel", "legendary");
  for (const [quality, compare, expected] of [
    ["rare", "EQ", [count(rare, 2)]],
    ["rare", "GT", [count(legendary, 4)]],
    ["rare", "LT", [count(normal, 1)]],
    ["rare", "GTE", [count(rare, 2), count(legendary, 4)]],
    ["rare", "LTE", [count(normal, 1), count(rare, 2)]],
    ["rare", "NEQ", [count(normal, 1), count(legendary, 4)]],
    ["any", "EQ", [count(normal, 1), count(rare, 2), count(legendary, 4)]],
  ]) {
    const label = `${compare} ${quality}`;
    const device = selector("QUALITY_FILTER", { quality, compare });
    const input = definition(facts, [count(normal, 1), count(rare, 2), count(legendary, 4)], device);
    const sim = await start(input, facts, label);

    const result = await sim.step();

    done(result, label);
    assertBoundary(sim, input, 1, expected, label);
  }
});

test("KS-07", async () => {
  const facts = await loadFacts("space-age");
  const rareA = channel("virtual", "signal-A", "rare");
  const epicA = channel("virtual", "signal-A", "epic");
  const legendaryA = channel("virtual", "signal-A", "legendary");
  const uncommonB = channel("virtual", "signal-B", "uncommon");
  const legendaryB = channel("virtual", "signal-B", "legendary");
  const a = [count(A, 2), count(rareA, 5)];
  for (const [label, source, red, expected] of [
    ["явное качество", { quality: "epic" }, a, [count(epicA, 7)]],
    ["сигнал B", { signal: B }, [...a, count(legendaryB, 1)], [count(legendaryA, 7)]],
    ["два B", { signal: B }, [...a, count(legendaryB, 1), count(uncommonB, 1)], "error"],
    ["нет B", { signal: B }, a, []],
    ["нет A", { signal: B }, [count(legendaryB, 1)], []],
    ["погашение A", { signal: B }, [count(A, 2), count(rareA, -2), count(legendaryB, 1)], []],
  ]) {
    const input = definition(facts, red, selector("QUALITY_TRANSFER", { source, destination: A }));
    const sim = await start(input, facts, label);

    const result = await sim.step();

    if (expected === "error") {
      stepError(result, sim, input, label);
    } else {
      done(result, label);
      assertBoundary(sim, input, 1, expected, label);
    }
  }
});

test("KS-08", async () => {
  const facts = await loadFacts("space-age");
  for (const [name, level] of [["normal", 0], ["uncommon", 1], ["rare", 2], ["epic", 3], ["legendary", 5]]) {
    assert.equal(facts.qualities.find((grade) => grade.name === name).level, level, name);
  }
  const legendaryA = channel("virtual", "signal-A", "legendary");
  const uncommonB = channel("virtual", "signal-B", "uncommon");
  const epicB = channel("virtual", "signal-B", "epic");
  const red = [count(A, 1), count(legendaryA, 3), count(uncommonB, 4), count(epicB, 2)];
  for (const [highest, expected] of [
    [true, [count(legendaryA, 3), count(epicB, 2)]],
    [false, [count(A, 1), count(uncommonB, 4)]],
  ]) {
    const label = `highest=${highest}`;
    const input = definition(facts, red, selector("QUALITY_SELECT", { highest }));
    const sim = await start(input, facts, label);

    const result = await sim.step();

    done(result, label);
    assertBoundary(sim, input, 1, expected, label);
  }
});

function assertSelectorSchema() {
  const schema = success(Engine.getSchema("selector"), "getSchema");
  assert.equal(schema.type, "selector");
  assert.ok(!("operation" in schema));
  assert.ok(Array.isArray(schema.variants));
  const operations = success(Engine.getOperations("selector"), "getOperations");
  assert.ok(Array.isArray(operations));
  const ports = [["id", "id"], ["input", "id[]"], ["output", "id[]"]];
  for (const [operation, fields] of [
    ["SELECT", [["sort", "ASC|DESC"], ["compare", "Cmp"], ["index", "{constant:i32}|{signal:Channel}"]]],
    ["COUNT", [["signal", "Channel"]]],
    ["STACK_SIZE", []],
    ["ROCKET_CAPACITY", []],
    ["QUALITY_FILTER", [["quality", "Quality|any"], ["compare", "Cmp"]]],
    ["QUALITY_TRANSFER", [["source", "{quality:Quality}|{signal:Channel}"], ["destination", "Channel"]]],
    ["QUALITY_SELECT", [["highest", "bool"]]],
  ]) {
    assert.ok(operations.includes(operation), operation);
    assert.equal(operations.indexOf(operation), operations.lastIndexOf(operation), operation);
    const matching = schema.variants.filter((variant) => variant.operation === operation);
    assert.equal(matching.length, 1, operation);
    const actual = matching[0].fields;
    assert.ok(Array.isArray(actual), operation);
    assert.equal(actual.length, ports.length + fields.length, operation);
    for (const [name, kind] of [...ports, ...fields]) {
      const field = actual.find((entry) => entry.name === name);
      assert.ok(field, `${operation} / ${name}`);
      assert.equal(field.kind, kind, `${operation} / ${name}`);
      assert.equal(field.required, true, `${operation} / ${name}`);
    }
  }
}

test("KS-09", async () => {
  const base = await loadFacts("base");
  for (const device of [
    selector("QUALITY_FILTER", { quality: "normal", compare: "EQ" }),
    selector("QUALITY_TRANSFER", { source: { quality: "normal" }, destination: A }),
    selector("QUALITY_SELECT", { highest: true }),
  ]) {
    const input = definition(base, [count(A, 10)], device);

    const result = Engine.createCircuit(input, base);

    rejected(result, "/devices/1/operation", device.operation, "unsupported-case");
  }

  const space = await loadFacts("space-age");
  for (const [device, field] of [
    [selector("QUALITY_FILTER", { quality: "any", compare: "GT" }), "compare"],
    [selector("QUALITY_SELECT", { highest: 1 }), "highest"],
    [selector("QUALITY_TRANSFER", { source: { quality: "rare", signal: B }, destination: A }), "source/signal"],
    [selector("SELECT", { sort: "DESC", compare: "EQ", index: { constant: 1 }, signal: A }), "signal"],
    [selector("COUNT", { signal: Z, sort: "ASC" }), "sort"],
  ]) {
    const input = definition(space, [count(A, 10), count(B, 3), count(C, -2)], device);

    const result = Engine.createCircuit(input, space);

    rejected(result, `/devices/1/${field}`, device.operation);
  }
  assertSelectorSchema();
});

test("KS-10", async () => {
  const facts = await loadFacts("space-age");
  for (const [device, required, extra, value] of [
    [selector("SELECT", { sort: "DESC", compare: "EQ", index: { constant: 1 } }), "index", "signal", Z],
    [selector("COUNT", { signal: Z }), "signal", "sort", "ASC"],
    [selector("STACK_SIZE"), "input", "highest", true],
    [selector("ROCKET_CAPACITY"), "output", "signal", Z],
    [selector("QUALITY_FILTER", { quality: "rare", compare: "EQ" }), "quality", "highest", false],
    [selector("QUALITY_TRANSFER", { source: { quality: "epic" }, destination: A }), "destination", "compare", "GT"],
    [selector("QUALITY_SELECT", { highest: false }), "highest", "quality", "normal"],
  ]) {
    const label = device.operation;
    const input = definition(facts, [count(A, 10), count(B, 3), count(C, -2)], device);
    const missing = structuredClone(input);
    delete missing.devices[1][required];
    const mixed = structuredClone(input);
    mixed.devices[1][extra] = value;

    const accepted = Engine.createCircuit(structuredClone(input), facts);
    const withoutField = Engine.createCircuit(missing, facts);
    const withExtra = Engine.createCircuit(mixed, facts);

    const circuit = success(accepted, label);
    assert.deepEqual(success(circuit.getCombinator("target"), label), input.devices[1], label);
    rejected(withoutField, `/devices/1/${required}`, `${label} без ${required}`);
    rejected(withExtra, `/devices/1/${extra}`, `${label} с ${extra}`);
  }
  assertSelectorSchema();
});
