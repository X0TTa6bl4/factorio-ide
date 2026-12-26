import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Catalog } from "../../../src/catalog/index.js";
import { prepareCircuit } from "../../../src/engine/circuit.js";
import { initialize } from "../../../src/engine/networks.js";

const schemeId = "bb34e36a-19bc-49c9-b57f-22f873fe804c";

function virtual(letter) {
  return Object.freeze({ type: "virtual", name: `signal-${letter}`, quality: "normal" });
}

const A = virtual("A");
const B = virtual("B");
const C = virtual("C");
const X = virtual("X");
const Y = virtual("Y");
const Z = virtual("Z");

function chain({ profile, version }) {
  return {
    schemeId, profile, version,
    networks: [{ id: "n1", color: "red" }, { id: "n2", color: "green" }, { id: "n3", color: "red" }],
    devices: [
      {
        id: "src", type: "constant", input: [], output: ["n1"], enabled: true,
        signals: [{ signal: { ...A }, constant: 10 }],
      },
      {
        id: "mul", type: "arithmetic", input: ["n1"], output: ["n2"],
        leftOperand: { signal: { ...A }, source: ["red"] },
        rightOperand: { constant: 2 }, operation: "MUL", outputSignal: { ...B },
      },
      {
        id: "add", type: "arithmetic", input: ["n2"], output: ["n3"],
        leftOperand: { signal: { ...B }, source: ["green"] },
        rightOperand: { constant: 5 }, operation: "SUM", outputSignal: { ...C },
      },
    ],
  };
}

function loop({ profile, version }) {
  return {
    schemeId, profile, version,
    networks: [{ id: "R", color: "red" }, { id: "G", color: "green" }, { id: "H", color: "green" }],
    devices: [
      {
        id: "X", type: "arithmetic", input: ["R"], output: ["R"],
        leftOperand: { signal: { ...X }, source: ["red"] },
        rightOperand: { constant: 1 }, operation: "SUM", outputSignal: { ...X },
      },
      {
        id: "P", type: "arithmetic", input: ["R"], output: ["G"],
        leftOperand: { signal: { ...X }, source: ["red"] },
        rightOperand: { constant: 1 }, operation: "MUL", outputSignal: { ...Z },
      },
      {
        id: "N", type: "arithmetic", input: ["R"], output: ["G"],
        leftOperand: { signal: { ...X }, source: ["red"] },
        rightOperand: { constant: -1 }, operation: "MUL", outputSignal: { ...Z },
      },
      {
        id: "Y", type: "arithmetic", input: ["R"], output: ["H"],
        leftOperand: { signal: { ...X }, source: ["red"] },
        rightOperand: { constant: -1 }, operation: "SUM", outputSignal: { ...Y },
      },
    ],
  };
}

function success(result, label) {
  assert.equal(result.ok, true, label);
  assert.ok(result.value != null, label);
  assert.ok(!("error" in result), label);
  return result.value;
}

function failure(result, code, label) {
  assert.equal(result.ok, false, label);
  assert.ok(!("value" in result), label);
  assert.equal(result.error.code, code, label);
  assert.equal(typeof result.error.retryable, "boolean", label);
}

async function loadFacts(profile) {
  const root = new URL("../../../", import.meta.url);
  const load = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
  const catalog = success(await Catalog.open(profile, load), profile);
  const facts = success(catalog.getEngineData(), profile);
  assert.equal(facts.profile, profile);
  return facts;
}

async function setup(profile = "base") {
  const { Engine } = await import("../../../src/engine/index.js");
  const facts = await loadFacts(profile);
  return { Engine, facts };
}

async function start(circuit) {
  const pending = circuit.createSimulation();
  assert.ok(pending instanceof Promise);
  return success(await pending);
}

function done(result, completed, tick, previous) {
  const reply = success(result);
  assert.equal(reply.stop, "done");
  assert.equal(reply.completed, completed);
  assert.equal(reply.tick, tick);
  assert.match(reply.runId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  assert.ok(Number.isSafeInteger(reply.version) && reply.version >= 0);
  if (previous) {
    assert.equal(reply.runId, previous.runId);
    assert.ok(reply.version > previous.version);
  }
  // Не теряем исходную версию, если следующий вызов изменит объект ответа.
  return structuredClone(reply);
}

function assertChannel(sim, networkId, signal, total, parts) {
  assert.equal(success(sim.read(networkId, signal)), total, networkId);
  assert.deepEqual(success(sim.getContributions(networkId, signal)), parts, networkId);
}

function assertDevice(sim, deviceId, tick, outputs) {
  const state = success(sim.getDeviceState(deviceId), deviceId);
  assert.equal(state.deviceId, deviceId);
  assert.equal(state.tick, tick, deviceId);
  assert.deepEqual(state.outputs, outputs, deviceId);
}

const initial = { b: 0, c: 0, mul: [], add: [] };
const afterOne = { b: 20, c: 5, mul: [{ deviceId: "mul", value: 20 }], add: [{ deviceId: "add", value: 5 }] };
const steady = { b: 20, c: 25, mul: [{ deviceId: "mul", value: 20 }], add: [{ deviceId: "add", value: 25 }] };

function assertChain(sim, tick, expected) {
  assertChannel(sim, "n1", A, 10, [{ deviceId: "src", value: 10 }]);
  assertChannel(sim, "n2", B, expected.b, expected.mul);
  assertChannel(sim, "n3", C, expected.c, expected.add);
  assertDevice(sim, "src", tick, [{ signal: A, constant: 10 }]);
  for (const id of ["mul", "add"]) assert.equal(success(sim.getDeviceState(id)).tick, tick, id);
}

function assertChanges(sim, base, current, rows) {
  const delta = success(sim.getChanges(base));
  assert.equal(delta.runId, current.runId);
  assert.equal(delta.base, base);
  assert.equal(delta.version, current.version);
  assert.equal(delta.tick, current.tick);
  assert.ok(Array.isArray(delta.channels));
  assert.equal(delta.channels.length, rows.length);
  for (const row of rows) {
    const actual = delta.channels.find((entry) => entry.networkId === row.networkId);
    assert.deepEqual(actual, row, row.networkId);
  }
}

test("ET-00", async () => {
  const facts = await loadFacts("base");
  const circuit = success(prepareCircuit(chain(facts), facts));
  const feedback = success(prepareCircuit(loop(facts), facts));

  const state = success(initialize(circuit));

  assert.deepEqual(success(circuit.getConnections("n1")), [
    { networkId: "n1", deviceId: "src", directions: ["out"] },
    { networkId: "n1", deviceId: "mul", directions: ["in"] },
  ]);
  assert.deepEqual(success(circuit.getConnections("n2")), [
    { networkId: "n2", deviceId: "mul", directions: ["out"] },
    { networkId: "n2", deviceId: "add", directions: ["in"] },
  ]);
  assert.deepEqual(success(circuit.getConnections("n3")), [
    { networkId: "n3", deviceId: "add", directions: ["out"] },
  ]);
  assertChain(state, 0, initial);
  assert.deepEqual(success(feedback.getConnections("R")), [
    { networkId: "R", deviceId: "X", directions: ["in", "out"] },
    { networkId: "R", deviceId: "P", directions: ["in"] },
    { networkId: "R", deviceId: "N", directions: ["in"] },
    { networkId: "R", deviceId: "Y", directions: ["in"] },
  ]);
});

test("ET-01", async () => {
  for (const profile of ["base", "space-age"]) {
    const { Engine, facts } = await setup(profile);
    const circuit = success(Engine.createCircuit(chain(facts), facts), profile);
    const sim = await start(circuit);
    assertChain(sim, 0, initial);

    const first = done(await sim.step(), 1, 1);
    assertChain(sim, 1, afterOne);

    done(await sim.step(), 1, 2, first);
    assertChain(sim, 2, steady);
  }
});

test("ET-02", async () => {
  const { Engine, facts } = await setup();
  const definition = chain(facts);
  definition.devices.reverse();
  const circuit = success(Engine.createCircuit(definition, facts));
  const batch = await start(circuit);
  const single = await start(circuit);

  const pair = done(await batch.step(2), 2, 2);
  assertChain(batch, 2, steady);
  assertChain(single, 0, initial);

  const first = done(await single.step(), 1, 1);
  assertChain(single, 1, afterOne);
  const second = done(await single.step(), 1, 2, first);
  assertChain(single, 2, steady);
  assertChain(batch, 2, steady);
  assert.notEqual(pair.runId, second.runId);
});

test("ET-03", async () => {
  const { Engine, facts } = await setup();
  for (const [source, expected, parts] of [
    [["red"], 20, [{ deviceId: "mul", value: 20 }]],
    [["green"], 6, [{ deviceId: "mul", value: 6 }]],
    [["red", "green"], 26, [{ deviceId: "mul", value: 26 }]],
    [[], 0, []],
  ]) {
    const definition = chain(facts);
    definition.networks.push({ id: "g", color: "green" });
    definition.devices.push({
      id: "extra", type: "constant", input: [], output: ["g"], enabled: true,
      signals: [{ signal: { ...A }, constant: 3 }],
    });
    definition.devices[1].input.push("g");
    definition.devices[1].leftOperand.source = source;
    const circuit = success(Engine.createCircuit(definition, facts), JSON.stringify(source));
    const sim = await start(circuit);

    done(await sim.step(), 1, 1);

    assertChannel(sim, "n1", A, 10, [{ deviceId: "src", value: 10 }]);
    assertChannel(sim, "g", A, 3, [{ deviceId: "extra", value: 3 }]);
    assertChannel(sim, "n2", B, expected, parts);
    assertChannel(sim, "n3", C, 5, [{ deviceId: "add", value: 5 }]);
    assert.equal(success(sim.getDeviceState("mul")).tick, 1);
  }
});

test("ET-04", async () => {
  const { Engine, facts } = await setup();
  const circuit = success(Engine.createCircuit(loop(facts), facts));
  const sim = await start(circuit);
  assertChannel(sim, "R", X, 0, []);
  assertDevice(sim, "X", 0, []);

  const first = done(await sim.step(), 1, 1);
  assertChannel(sim, "R", X, 1, [{ deviceId: "X", value: 1 }]);
  assertDevice(sim, "X", 1, [{ signal: X, constant: 1 }]);

  const second = done(await sim.step(), 1, 2, first);
  assertChannel(sim, "R", X, 2, [{ deviceId: "X", value: 2 }]);
  assertDevice(sim, "X", 2, [{ signal: X, constant: 2 }]);

  done(await sim.step(), 1, 3, second);
  assertChannel(sim, "R", X, 3, [{ deviceId: "X", value: 3 }]);
  assertDevice(sim, "X", 3, [{ signal: X, constant: 3 }]);
});

test("ET-05", async () => {
  const { Engine, facts } = await setup();
  const circuit = success(Engine.createCircuit(chain(facts), facts));
  const u = await start(circuit);
  const v = await start(circuit);

  const long = done(await u.step(100), 100, 100);
  assertChain(u, 100, steady);
  assertChain(v, 0, initial);

  const short = done(await v.step(), 1, 1);
  assert.notEqual(long.runId, short.runId);
  assertChain(v, 1, afterOne);
  assertChain(u, 100, steady);
  assertChanges(u, long.version, long, []);
});

test("ET-06", async () => {
  const { Engine, facts } = await setup();
  for (const count of [0, -1, 1.5, "1", Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    const circuit = success(Engine.createCircuit(chain(facts), facts));
    const sim = await start(circuit);
    const first = done(await sim.step(), 1, 1);
    assertChain(sim, 1, afterOne);

    const pending = sim.step(count);
    assert.ok(pending instanceof Promise);
    const refused = await pending;

    failure(refused, "invalid-input", `${typeof count} ${count}`);
    assertChain(sim, 1, afterOne);
    assertChanges(sim, first.version, first, []);
    done(await sim.step(), 1, 2, first);
    assertChain(sim, 2, steady);
  }
});

test("ET-07", async () => {
  const { Engine, facts } = await setup();
  const circuit = success(Engine.createCircuit(chain(facts), facts));
  const sim = await start(circuit);

  const pending = sim.step(2);
  const concurrent = sim.step();
  assert.ok(pending instanceof Promise);
  assert.ok(concurrent instanceof Promise);
  const [accepted, rejected] = await Promise.all([pending, concurrent]);

  failure(rejected, "busy");
  const batch = done(accepted, 2, 2);
  assertChain(sim, 2, steady);
  assertChanges(sim, batch.version, batch, []);

  const next = done(await sim.step(), 1, 3, batch);
  assertChain(sim, 3, steady);
  assertChanges(sim, batch.version, next, []);
});

test("ET-08", async () => {
  const { Engine, facts } = await setup();
  const definition = chain(facts);
  definition.devices.push({
    id: "guard", type: "constant", input: [], output: ["n3"], enabled: true, signals: [],
  });
  const circuit = success(Engine.createCircuit(definition, facts));
  const sim = await start(circuit);
  const first = done(await sim.step(), 1, 1);
  assertChain(sim, 1, afterOne);

  const broken = structuredClone(definition);
  delete broken.devices[2].output;
  const refused = Engine.createCircuit(broken, facts);

  failure(refused, "invalid-input");
  assert.equal(refused.error.path, "/devices/2/output");
  assert.deepEqual(success(circuit.getConnections("n3")), [
    { networkId: "n3", deviceId: "add", directions: ["out"] },
    { networkId: "n3", deviceId: "guard", directions: ["out"] },
  ]);
  assertChain(sim, 1, afterOne);
  assertChanges(sim, first.version, first, []);

  done(await sim.step(), 1, 2, first);
  assertChain(sim, 2, steady);
  assertDevice(sim, "guard", 2, []);
});

const loopOne = [
  { networkId: "R", signal: X, total: 1, parts: [{ deviceId: "X", value: 1 }] },
  { networkId: "G", signal: Z, total: 0, parts: [] },
  { networkId: "H", signal: Y, total: -1, parts: [{ deviceId: "Y", value: -1 }] },
];
const loopTwo = [
  { networkId: "R", signal: X, total: 2, parts: [{ deviceId: "X", value: 2 }] },
  { networkId: "G", signal: Z, total: 0, parts: [{ deviceId: "P", value: 1 }, { deviceId: "N", value: -1 }] },
  { networkId: "H", signal: Y, total: 0, parts: [] },
];
const loopThree = [
  { networkId: "R", signal: X, total: 3, parts: [{ deviceId: "X", value: 3 }] },
  { networkId: "G", signal: Z, total: 0, parts: [{ deviceId: "P", value: 2 }, { deviceId: "N", value: -2 }] },
  { networkId: "H", signal: Y, total: 1, parts: [{ deviceId: "Y", value: 1 }] },
];

function assertLoop(sim, tick, rows) {
  for (const row of rows) assertChannel(sim, row.networkId, row.signal, row.total, row.parts);
  assert.deepEqual(success(sim.getSignals("G")), []);
  for (const id of ["X", "P", "N", "Y"]) assert.equal(success(sim.getDeviceState(id)).tick, tick, id);
}

test("ET-09", async () => {
  const { Engine, facts } = await setup();
  const circuit = success(Engine.createCircuit(loop(facts), facts));
  const sim = await start(circuit);
  const first = done(await sim.step(), 1, 1);
  assertLoop(sim, 1, loopOne);
  const second = done(await sim.step(), 1, 2, first);
  assertLoop(sim, 2, loopTwo);

  const third = done(await sim.step(), 1, 3, second);

  assertLoop(sim, 3, loopThree);
  assertChanges(sim, second.version, third, loopThree);
});

test("ET-10", async () => {
  const { Engine, facts } = await setup();
  const circuit = success(Engine.createCircuit(loop(facts), facts));
  const sim = await start(circuit);
  const first = done(await sim.step(), 1, 1);
  assertLoop(sim, 1, loopOne);
  assert.deepEqual(success(sim.getSignals("H")), [{ signal: Y, constant: -1 }]);

  const second = done(await sim.step(), 1, 2, first);
  assertLoop(sim, 2, loopTwo);
  assert.deepEqual(success(sim.getSignals("H")), []);
  assertChanges(sim, first.version, second, loopTwo);

  const third = done(await sim.step(), 1, 3, second);
  assertLoop(sim, 3, loopThree);
  assert.deepEqual(success(sim.getSignals("H")), [{ signal: Y, constant: 1 }]);
  assertChanges(sim, second.version, third, loopThree);
});

test("ET-11", async () => {
  const { Engine, facts } = await setup();
  const circuit = success(Engine.createCircuit(chain(facts), facts));
  const sim = await start(circuit);
  const first = done(await sim.step(), 1, 1);
  assertChain(sim, 1, afterOne);
  const second = done(await sim.step(), 1, 2, first);
  assertChain(sim, 2, steady);

  assertChanges(sim, second.version, second, []);
  const future = sim.getChanges(second.version + 1);

  failure(future, "gap");
  assertChain(sim, 2, steady);
  assertChanges(sim, second.version, second, []);
  const third = done(await sim.step(), 1, 3, second);
  assertChain(sim, 3, steady);
  assertChanges(sim, second.version, third, []);
});

test("ET-12", async () => {
  const { Engine, facts } = await setup();
  const circuit = success(Engine.createCircuit(chain(facts), facts));
  const sim = await start(circuit);
  const first = done(await sim.step(), 1, 1);
  assertChain(sim, 1, afterOne);

  const second = done(await sim.step(), 1, 2, first);
  const changed = [{ networkId: "n3", signal: C, total: 25, parts: [{ deviceId: "add", value: 25 }] }];

  assertChanges(sim, first.version, second, changed);
  assertChain(sim, 2, steady);
  assertChanges(sim, first.version, second, changed);
});
