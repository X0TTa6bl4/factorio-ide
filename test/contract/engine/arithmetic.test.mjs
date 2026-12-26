import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Catalog } from "../../../src/catalog/index.js";
import { Engine } from "../../../src/engine/index.js";

function virtual(letter) {
  return Object.freeze({ type: "virtual", name: `signal-${letter}`, quality: "normal" });
}

const A = virtual("A");
const B = virtual("B");
const C = virtual("C");
const D = virtual("D");
const MIN_I32 = -2147483648;
const MAX_I32 = 2147483647;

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

function source(id, network, signals) {
  return { id, type: "constant", input: [], output: [network], enabled: true, signals };
}

function definition({ profile, version }, operation, {
  red, green, leftOperand = { signal: A, source: ["red"] }, rightOperand, outputSignal = B,
}) {
  const networks = [{ id: "R", color: "red" }, { id: "G", color: "green" }];
  const devices = [source("red", "R", red)];
  if (green) {
    networks.push({ id: "O", color: "red" });
    devices.push(source("green", "G", green));
  }
  devices.push({
    id: "calc", type: "arithmetic", input: green ? ["R", "G"] : ["R"], output: green ? ["O"] : ["G"],
    operation, leftOperand, rightOperand, outputSignal,
  });
  return { schemeId: "bb34e36a-19bc-49c9-b57f-22f873fe804c", profile, version, networks, devices };
}

function vector(facts, operation, x, y) {
  return definition(facts, operation, {
    red: [{ signal: A, constant: x }], rightOperand: { constant: y },
  });
}

function addNeighbor(input, leftOperand, constant) {
  input.devices.splice(1, 0, {
    id: "neighbor", type: "arithmetic", input: [], output: ["G"],
    leftOperand, rightOperand: { constant }, operation: "SUM", outputSignal: C,
  });
}

function assertRows(actual, expected, label) {
  assert.ok(Array.isArray(actual), label);
  assert.equal(actual.length, expected.length, label);
  for (const row of expected) {
    const found = actual.find((item) => item.signal.name === row.signal.name);
    assert.deepEqual(found, row, label);
  }
}

function assertDevice(sim, id, tick, rows, label) {
  const state = success(sim.getDeviceState(id), label);
  assert.equal(state.deviceId, id, label);
  assert.equal(state.tick, tick, label);
  assertRows(state.outputs, rows, label);
}

function assertChannel(sim, network, signal, value, deviceId, label) {
  assert.equal(success(sim.read(network, signal), label), value, label);
  const parts = success(sim.getContributions(network, signal), label);
  assert.deepEqual(parts, value === 0 ? [] : [{ deviceId, value }], label);
}

function assertBoundary(sim, input, tick, expected, label, neighbor = []) {
  for (const device of input.devices) {
    if (device.type === "constant") {
      const [network] = device.output;
      assertDevice(sim, device.id, tick, device.signals, label);
      assertRows(success(sim.getSignals(network), label), device.signals, label);
      for (const { signal, constant } of device.signals) {
        assertChannel(sim, network, signal, constant, device.id, label);
      }
    }
    if (device.id === "neighbor") assertDevice(sim, device.id, tick, neighbor, label);
  }

  const [network] = input.devices.at(-1).output;
  assertDevice(sim, "calc", tick, expected, label);
  assertRows(success(sim.getSignals(network), label), [...expected, ...neighbor], label);
  for (const signal of [A, B, C, D]) {
    const other = neighbor.find((row) => row.signal === signal);
    const row = other ?? expected.find((item) => item.signal === signal);
    assertChannel(sim, network, signal, row?.constant ?? 0, other ? "neighbor" : "calc", label);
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

test("KA-00", async () => {
  const facts = await loadFacts();
  const input = vector(facts, "MUL", 10, 2);
  const sim = await start(input, facts, "MUL");

  const result = await sim.step();

  done(result, "MUL");
  assertBoundary(sim, input, 1, [{ signal: B, constant: 20 }], "MUL");
  const add = Engine.createCircuit(vector(facts, "ADD", 10, 2), facts);
  rejected(add, "/devices/1/operation", "ADD");
});

test("KA-01", async () => {
  const facts = await loadFacts();
  const input = vector(facts, "SUB", 10, 2);
  const sim = await start(input, facts, "SUB");

  const result = await sim.step();

  done(result, "SUB");
  assertBoundary(sim, input, 1, [{ signal: B, constant: 8 }], "SUB");
  const add = Engine.createCircuit(vector(facts, "ADD", 10, 2), facts);
  rejected(add, "/devices/1/operation", "ADD");

  const operations = success(Engine.getOperations("arithmetic"), "getOperations");
  assert.ok(Array.isArray(operations));
  assert.equal(operations.length, 11);
  for (const name of ["SUM", "SUB", "MUL", "DIV", "MOD", "POW", "SHL", "SHR", "AND", "OR", "XOR"]) {
    assert.ok(operations.includes(name), name);
  }
});

test("KA-02", async () => {
  const facts = await loadFacts();
  for (const [operation, expected] of [
    ["SUM", 10], ["SUB", 4], ["MUL", 21], ["DIV", 2], ["MOD", 1], ["POW", 343],
    ["SHL", 56], ["SHR", 0], ["AND", 3], ["OR", 7], ["XOR", 4],
  ]) {
    const input = vector(facts, operation, 7, 3);
    const sim = await start(input, facts, operation);

    const result = await sim.step();

    done(result, operation);
    assertBoundary(sim, input, 1, expected === 0 ? [] : [{ signal: B, constant: expected }], operation);
  }
});

test("KA-03", async () => {
  const facts = await loadFacts();
  for (const [operation, x, y, expected] of [
    ["DIV", -21, 10, -2], ["MOD", -13, 3, -1], ["SHR", -8, 2, -2],
    ["SUM", MAX_I32, 1, MIN_I32], ["SUB", MIN_I32, 1, MAX_I32],
    ["SHL", 1, 31, MIN_I32], ["SHR", MIN_I32, 31, -1],
  ]) {
    const label = `${operation}(${x},${y})`;
    const input = vector(facts, operation, x, y);
    const sim = await start(input, facts, label);

    const result = await sim.step();

    done(result, label);
    assertBoundary(sim, input, 1, [{ signal: B, constant: expected }], label);
  }
});

test("KA-04", async () => {
  const facts = await loadFacts();
  for (const [label, operation, leftOperand, rightOperand, expected] of [
    ["оба цвета", "MUL", { signal: A, source: ["red", "green"] }, { signal: C, source: ["green"] }, 14],
    ["число слева", "SUB", { constant: 10 }, { signal: A, source: ["red"] }, 6],
    ["пустая маска", "MUL", { signal: A, source: [] }, { signal: C, source: ["green"] }, 0],
  ]) {
    const input = definition(facts, operation, {
      red: [{ signal: A, constant: 4 }],
      green: [{ signal: A, constant: 3 }, { signal: C, constant: 2 }],
      leftOperand, rightOperand,
    });
    const sim = await start(input, facts, label);

    const result = await sim.step();

    done(result, label);
    assertBoundary(sim, input, 1, expected === 0 ? [] : [{ signal: B, constant: expected }], label);
  }
});

test("KA-05", async () => {
  const facts = await loadFacts();
  const red = [{ signal: A, constant: 4 }, { signal: C, constant: -2 }];
  const each = { signal: "each", source: ["red"] };
  for (const [label, operation, fields, expected] of [
    ["each → each", "MUL", {
      red, leftOperand: each, rightOperand: { constant: 3 }, outputSignal: "each",
    }, [{ signal: A, constant: 12 }, { signal: C, constant: -6 }]],
    ["each → B", "MUL", {
      red, leftOperand: each, rightOperand: { constant: 3 }, outputSignal: B,
    }, [{ signal: B, constant: 6 }]],
    ["each справа", "SUB", {
      red, leftOperand: { constant: 3 }, rightOperand: each, outputSignal: "each",
    }, [{ signal: A, constant: -1 }, { signal: C, constant: 5 }]],
    ["два цвета", "MUL", {
      red, green: [{ signal: A, constant: 3 }, { signal: D, constant: 1 }],
      leftOperand: { signal: "each", source: ["red", "green"] },
      rightOperand: { constant: 2 }, outputSignal: "each",
    }, [{ signal: A, constant: 14 }, { signal: C, constant: -4 }, { signal: D, constant: 2 }]],
    ["пустая R", "SUB", {
      red: [], leftOperand: { constant: 3 }, rightOperand: each, outputSignal: "each",
    }, []],
  ]) {
    const input = definition(facts, operation, fields);
    const sim = await start(input, facts, label);

    const result = await sim.step();

    done(result, label);
    assertBoundary(sim, input, 1, expected, label);
  }
});

test("KA-06", async () => {
  const facts = await loadFacts();
  const each = { signal: "each", source: ["red"] };
  for (const [label, fields, path] of [
    ["два each", { leftOperand: each, rightOperand: each }, "rightOperand/signal"],
    ["each без each", { outputSignal: "each" }, "outputSignal"],
    ["anything слева", { leftOperand: { signal: "anything", source: ["red"] } }, "leftOperand/signal"],
    ["everything справа", { rightOperand: { signal: "everything", source: ["red"] } }, "rightOperand/signal"],
    ["source у числа", { rightOperand: { constant: 2, source: ["red"] } }, "rightOperand/source"],
  ]) {
    const input = definition(facts, "SUM", {
      red: [{ signal: A, constant: 4 }], rightOperand: { constant: 2 }, ...fields,
    });

    const result = Engine.createCircuit(input, facts);

    rejected(result, `/devices/1/${path}`, label);
  }

  const mixed = definition(facts, "SUM", {
    red: [{ signal: A, constant: 4 }], green: [{ signal: C, constant: 2 }],
    leftOperand: each, rightOperand: { signal: C, source: ["green"] },
  });
  const result = Engine.createCircuit(mixed, facts);
  rejected(result, "/devices/2/rightOperand/source", "разные маски", "unsupported-case");
});

test("KA-07", async () => {
  const facts = await loadFacts();
  for (const [x, y] of [[65537, 65537], [MAX_I32, MAX_I32], [MIN_I32, -1], [MIN_I32, 2], [MIN_I32, 1]]) {
    const label = `MUL(${x},${y})`;
    const input = vector(facts, "MUL", x, y);
    addNeighbor(input, { signal: D, source: [] }, 3);
    const sim = await start(input, facts, label);

    const result = await sim.step();

    if (y === 1) {
      done(result, label);
      assertBoundary(sim, input, 1, [{ signal: B, constant: MIN_I32 }], label, [{ signal: C, constant: 3 }]);
    } else {
      stepError(result, sim, input, [
        label, `step ${JSON.stringify(result)}`,
        `calc ${JSON.stringify(sim.getDeviceState("calc"))}`,
        `neighbor ${JSON.stringify(sim.getDeviceState("neighbor"))}`,
        `G ${JSON.stringify(sim.getSignals("G"))}`,
        `G/B ${JSON.stringify(sim.read("G", B))} ${JSON.stringify(sim.getContributions("G", B))}`,
        `G/C ${JSON.stringify(sim.read("G", C))} ${JSON.stringify(sim.getContributions("G", C))}`,
      ].join("\n"));
    }
  }

  for (const operation of ["DIV", "MOD"]) {
    for (const [x, y] of [[7, 0], [MIN_I32, -1]]) {
      const label = `${operation}(${x},${y})`;
      const input = vector(facts, operation, x, y);
      const sim = await start(input, facts, label);

      const result = await sim.step();

      stepError(result, sim, input, label);
    }
  }

  for (const [operation, shift, expected] of [
    ["SHL", -1, "error"], ["SHL", 0, 1], ["SHL", 31, MIN_I32], ["SHL", 32, "error"],
    ["SHR", -1, "error"], ["SHR", 0, 1], ["SHR", 31, 0], ["SHR", 32, "error"],
  ]) {
    const label = `${operation}(1,${shift})`;
    const input = vector(facts, operation, 1, shift);
    const sim = await start(input, facts, label);

    const result = await sim.step();

    if (expected === "error") {
      stepError(result, sim, input, label);
    } else {
      done(result, label);
      assertBoundary(sim, input, 1, expected === 0 ? [] : [{ signal: B, constant: expected }], label);
    }
  }
});

test("KA-08", async () => {
  const facts = await loadFacts();
  for (const [x, y] of [[2, -1], [2, 0], [2, 31], [3, 20], [2, 30]]) {
    const label = `POW(${x},${y})`;
    const input = vector(facts, "POW", x, y);
    addNeighbor(input, { constant: 1 }, 2);
    const sim = await start(input, facts, label);

    const result = await sim.step();

    if (y === 30) {
      done(result, label);
      assertBoundary(sim, input, 1, [{ signal: B, constant: 1073741824 }], label, [{ signal: C, constant: 3 }]);
    } else {
      stepError(result, sim, input, label);
    }
  }
});

test("KA-09", async () => {
  const facts = await loadFacts();
  for (const signal of [A, "each"]) {
    const label = signal === A ? "A SUM 2" : "each SUM 2";
    const input = definition(facts, "SUM", {
      red: [{ signal: A, constant: 4 }], green: [{ signal: A, constant: -4 }],
      leftOperand: { signal, source: ["red", "green"] }, rightOperand: { constant: 2 },
    });
    const sim = await start(input, facts, label);

    const result = await sim.step();

    if (signal === A) {
      done(result, label);
      assertBoundary(sim, input, 1, [{ signal: B, constant: 2 }], label);
    } else {
      stepError(result, sim, input, label);
    }
  }
});
