import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { channels } from "../../../src/catalog/channels.js";
import { openProfile } from "../../../src/catalog/profile.js";
import { prepareCircuit } from "../../../src/engine/circuit.js";

function success(result, label) {
  assert.equal(result.ok, true, label);
  assert.ok(result.value != null, label);
  assert.ok(!("error" in result), label);
  return result.value;
}

async function loadFacts(profile) {
  const root = new URL("../../../", import.meta.url);
  const load = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
  const catalog = success(await openProfile(profile, load), profile);
  return success(channels(catalog).getEngineData(), profile);
}

const A = Object.freeze({ type: "virtual", name: "signal-A", quality: "normal" });
const B = Object.freeze({ type: "virtual", name: "signal-B", quality: "normal" });
const C = Object.freeze({ type: "virtual", name: "signal-C", quality: "normal" });

function isolated({ profile, version }) {
  return {
    schemeId: "bb34e36a-19bc-49c9-b57f-22f873fe804c",
    profile, version,
    networks: [{ id: "n1", color: "red" }],
    devices: [{
      id: "src", type: "constant", input: [], output: ["n1"], enabled: true,
      signals: [{ signal: { ...A }, constant: 10 }],
    }],
  };
}

function chain(facts) {
  const definition = isolated(facts);
  definition.networks.push({ id: "n2", color: "green" }, { id: "n3", color: "red" });
  definition.devices.push(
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
  );
  return definition;
}

function pair(facts, first, second, secondId) {
  const definition = isolated(facts);
  const src = definition.devices[0];
  const other = structuredClone(src);
  src.signals[0].constant = first;
  other.id = secondId;
  other.signals[0].constant = second;
  definition.devices.push(other);
  return definition;
}

function assertDevice(state, id, outputs) {
  const device = success(state.getDeviceState(id), id);
  assert.equal(device.deviceId, id);
  assert.equal(device.tick, 0, id);
  assert.ok(Object.hasOwn(device, "fields"), id);
  assert.deepEqual(device.outputs, outputs, id);
}

test("EN-00", async () => {
  const facts = await loadFacts("base");
  const empty = isolated(facts);
  empty.devices[0].signals = [];

  const fullCircuit = success(prepareCircuit(chain(facts), facts), "цепочка");
  const emptyCircuit = success(prepareCircuit(empty, facts), "пустой Constant");

  const source = success(fullCircuit.getCombinator("src"));
  assert.deepEqual(source.input, []);
  assert.deepEqual(source.output, ["n1"]);
  assert.deepEqual(source.signals, [{ signal: A, constant: 10 }]);
  assert.deepEqual(success(fullCircuit.getConnections("n1")), [
    { networkId: "n1", deviceId: "src", directions: ["out"] },
    { networkId: "n1", deviceId: "mul", directions: ["in"] },
  ]);
  const blank = success(emptyCircuit.getCombinator("src"));
  assert.deepEqual(blank.input, []);
  assert.deepEqual(blank.output, ["n1"]);
  assert.deepEqual(blank.signals, []);
  assert.deepEqual(success(emptyCircuit.getConnections("n1")), [
    { networkId: "n1", deviceId: "src", directions: ["out"] },
  ]);
});

test("EN-01", async () => {
  const { initialize } = await import("../../../src/engine/networks.js");
  const facts = await loadFacts("base");
  const circuit = success(prepareCircuit(chain(facts), facts));

  const state = success(initialize(circuit));

  assert.equal(success(state.read("n1", A)), 10);
  assert.equal(success(state.read("n2", B)), 0);
  assert.equal(success(state.read("n3", C)), 0);
  assert.deepEqual(success(state.getSignals("n1")), [{ signal: A, constant: 10 }]);
  assert.deepEqual(success(state.getSignals("n2")), []);
  assert.deepEqual(success(state.getSignals("n3")), []);
  assertDevice(state, "src", [{ signal: A, constant: 10 }]);
  assertDevice(state, "mul", []);
  assertDevice(state, "add", []);
});

test("EN-02", async () => {
  const { initialize } = await import("../../../src/engine/networks.js");
  const facts = await loadFacts("base");
  for (const [label, change] of [
    ["enabled=false", (src) => { src.enabled = false; }],
    ["signals=[]", (src) => { src.signals = []; }],
  ]) {
    const definition = isolated(facts);
    change(definition.devices[0]);
    const circuit = success(prepareCircuit(definition, facts), label);

    const state = success(initialize(circuit), label);

    assert.deepEqual(success(circuit.getConnections("n1"), label), [
      { networkId: "n1", deviceId: "src", directions: ["out"] },
    ], label);
    assert.equal(success(state.read("n1", A), label), 0, label);
    assert.deepEqual(success(state.getSignals("n1"), label), [], label);
    assert.deepEqual(success(state.getContributions("n1", A), label), [], label);
    assertDevice(state, "src", []);
  }
});

test("EN-03", async () => {
  const { initialize } = await import("../../../src/engine/networks.js");
  const facts = await loadFacts("base");
  const definition = pair(facts, 10, 3, "v");
  definition.networks.push({ id: "n2", color: "green" });
  definition.devices[0].output.push("n2");
  const circuit = success(prepareCircuit(definition, facts));

  const state = success(initialize(circuit));

  assert.equal(success(state.read("n1", A)), 13);
  assert.equal(success(state.read("n2", A)), 10);
  assert.deepEqual(success(state.getSignals("n1")), [{ signal: A, constant: 13 }]);
  assert.deepEqual(success(state.getSignals("n2")), [{ signal: A, constant: 10 }]);
  assert.deepEqual(success(state.getContributions("n1", A)), [
    { deviceId: "src", value: 10 }, { deviceId: "v", value: 3 },
  ]);
  assert.deepEqual(success(state.getContributions("n2", A)), [{ deviceId: "src", value: 10 }]);
  assertDevice(state, "src", [{ signal: A, constant: 10 }]);
  assertDevice(state, "v", [{ signal: A, constant: 3 }]);
});

test("EN-04", async () => {
  const { initialize } = await import("../../../src/engine/networks.js");
  const facts = await loadFacts("base");
  const definition = pair(facts, 1, -1, "neg");
  const circuit = success(prepareCircuit(definition, facts));

  const state = success(initialize(circuit));

  assert.equal(success(state.read("n1", A)), 0);
  assert.equal(success(state.read("n1", B)), 0);
  assert.deepEqual(success(state.getSignals("n1")), []);
  assert.deepEqual(success(state.getContributions("n1", A)), [
    { deviceId: "src", value: 1 }, { deviceId: "neg", value: -1 },
  ]);
  assert.deepEqual(success(state.getContributions("n1", B)), []);
});

test("EN-05", async () => {
  const { initialize } = await import("../../../src/engine/networks.js");
  const facts = await loadFacts("base");
  for (const [label, first, second, expected] of [
    ["MAX_I32 + 1", 2147483647, 1, -2147483648],
    ["MIN_I32 − 1", -2147483648, -1, 2147483647],
  ]) {
    const definition = pair(facts, first, second, "v");
    const circuit = success(prepareCircuit(definition, facts), label);

    const state = success(initialize(circuit), label);

    assert.equal(success(state.read("n1", A), label), expected, label);
    assert.deepEqual(success(state.getSignals("n1"), label), [{ signal: A, constant: expected }], label);
    assert.deepEqual(success(state.getContributions("n1", A), label), [
      { deviceId: "src", value: first }, { deviceId: "v", value: second },
    ], label);
  }
});

test("EN-06", async () => {
  const { initialize } = await import("../../../src/engine/networks.js");
  const facts = await loadFacts("base");
  const repeated = isolated(facts);
  repeated.devices[0].signals = [{ signal: { ...A }, constant: 4 }, { signal: { ...A }, constant: 6 }];
  const cancelled = isolated(facts);
  cancelled.devices[0].signals = [{ signal: { ...A }, constant: 4 }, { signal: { ...A }, constant: -4 }];
  const zero = isolated(facts);
  zero.devices[0].signals = [{ signal: { ...A }, constant: 0 }, { signal: { ...B }, constant: 3 }];

  const repeatedCircuit = success(prepareCircuit(repeated, facts), "A=4, A=6");
  const added = success(initialize(repeatedCircuit), "A=4, A=6");
  assert.equal(success(added.read("n1", A)), 10);
  assert.deepEqual(success(added.getSignals("n1")), [{ signal: A, constant: 10 }]);
  assert.deepEqual(success(added.getContributions("n1", A)), [{ deviceId: "src", value: 10 }]);
  assertDevice(added, "src", [{ signal: A, constant: 10 }]);

  const cancelledCircuit = success(prepareCircuit(cancelled, facts), "A=4, A=−4");
  const empty = success(initialize(cancelledCircuit), "A=4, A=−4");
  assert.equal(success(empty.read("n1", A)), 0);
  assert.deepEqual(success(empty.getSignals("n1")), []);
  assert.deepEqual(success(empty.getContributions("n1", A)), []);
  assertDevice(empty, "src", []);

  const zeroCircuit = success(prepareCircuit(zero, facts), "A=0, B=3");
  const onlyB = success(initialize(zeroCircuit), "A=0, B=3");
  assert.equal(success(onlyB.read("n1", A)), 0);
  assert.equal(success(onlyB.read("n1", B)), 3);
  assert.deepEqual(success(onlyB.getSignals("n1")), [{ signal: B, constant: 3 }]);
  assert.deepEqual(success(onlyB.getContributions("n1", A)), []);
  assert.deepEqual(success(onlyB.getContributions("n1", B)), [{ deviceId: "src", value: 3 }]);
  assertDevice(onlyB, "src", [{ signal: B, constant: 3 }]);
});

test("EN-07", async () => {
  const { initialize } = await import("../../../src/engine/networks.js");
  const facts = await loadFacts("base");
  const item = Object.freeze({ type: "item", name: "water-barrel", quality: "normal" });
  const recipe = Object.freeze({ type: "recipe", name: "water-barrel", quality: "normal" });
  const definition = isolated(facts);
  definition.devices[0].signals = [{ signal: { ...item }, constant: 2 }, { signal: { ...recipe }, constant: 5 }];
  const circuit = success(prepareCircuit(definition, facts));

  const state = success(initialize(circuit));
  const signals = success(state.getSignals("n1"));

  assert.equal(success(state.read("n1", item)), 2);
  assert.equal(success(state.read("n1", recipe)), 5);
  assert.equal(signals.length, 2);
  assert.deepEqual(signals.find((row) => row.signal.type === "item"), { signal: item, constant: 2 });
  assert.deepEqual(signals.find((row) => row.signal.type === "recipe"), { signal: recipe, constant: 5 });
  assert.deepEqual(success(state.getContributions("n1", item)), [{ deviceId: "src", value: 2 }]);
  assert.deepEqual(success(state.getContributions("n1", recipe)), [{ deviceId: "src", value: 5 }]);
});

test("EN-08", async () => {
  const { initialize } = await import("../../../src/engine/networks.js");
  const facts = await loadFacts("space-age");
  const normal = Object.freeze({ type: "item", name: "iron-plate", quality: "normal" });
  const rare = Object.freeze({ ...normal, quality: "rare" });
  const epic = Object.freeze({ ...normal, quality: "epic" });
  const definition = isolated(facts);
  definition.devices[0].signals = [{ signal: { ...normal }, constant: 3 }, { signal: { ...rare }, constant: 4 }];
  const circuit = success(prepareCircuit(definition, facts));

  const state = success(initialize(circuit));
  const signals = success(state.getSignals("n1"));

  assert.equal(success(state.read("n1", normal)), 3);
  assert.equal(success(state.read("n1", rare)), 4);
  assert.equal(success(state.read("n1", epic)), 0);
  assert.equal(signals.length, 2);
  assert.deepEqual(signals.find((row) => row.signal.quality === "normal"), { signal: normal, constant: 3 });
  assert.deepEqual(signals.find((row) => row.signal.quality === "rare"), { signal: rare, constant: 4 });
  assert.deepEqual(success(state.getContributions("n1", normal)), [{ deviceId: "src", value: 3 }]);
  assert.deepEqual(success(state.getContributions("n1", rare)), [{ deviceId: "src", value: 4 }]);
  assert.deepEqual(success(state.getContributions("n1", epic)), []);
});

function assertUnknown(result, label) {
  assert.equal(result.ok, false, label);
  assert.ok(!("value" in result), label);
  assert.equal(result.error.code, "unknown-id", label);
  assert.equal(result.error.retryable, false, label);
}

test("EN-09", async () => {
  const { initialize } = await import("../../../src/engine/networks.js");
  const facts = await loadFacts("base");
  const circuit = success(prepareCircuit(isolated(facts), facts));
  const first = success(initialize(circuit), "первый экземпляр");
  const second = success(initialize(circuit), "второй экземпляр");
  assert.notEqual(first, second);
  const counts = success(first.getSignals("n1"));
  const parts = success(first.getContributions("n1", A));
  assert.deepEqual(counts, [{ signal: A, constant: 10 }]);
  assert.deepEqual(parts, [{ deviceId: "src", value: 10 }]);

  Reflect.set(counts[0], "constant", -1);
  Reflect.set(counts[0].signal, "name", "signal-B");
  Reflect.set(parts[0], "value", 99);
  Reflect.set(parts[0], "deviceId", "missing");
  Reflect.set(counts, "length", 0);
  Reflect.set(parts, "length", 0);

  for (const [label, state] of [["первый", first], ["второй", second]]) {
    assertUnknown(state.read("missing", A), label + " read");
    assertUnknown(state.getSignals("missing"), label + " getSignals");
    assertUnknown(state.getContributions("missing", A), label + " getContributions");
    assertUnknown(state.getDeviceState("missing"), label + " getDeviceState");
    assertUnknown(state.getSignals("missing"), label + " повторное чтение");
    assert.equal(success(state.read("n1", A), label), 10, label);
    assert.deepEqual(success(state.getSignals("n1"), label), [{ signal: A, constant: 10 }], label);
    assert.deepEqual(success(state.getContributions("n1", A), label), [{ deviceId: "src", value: 10 }], label);
    assertDevice(state, "src", [{ signal: A, constant: 10 }]);
  }
  assert.deepEqual(success(circuit.getNetworks(0, 10)), [{ id: "n1", color: "red" }]);
});
