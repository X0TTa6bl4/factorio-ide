import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Catalog } from "../../../src/catalog/index.js";

function success(result, label) {
  assert.equal(result.ok, true, label);
  assert.ok(result.value != null, label);
  assert.ok(!("error" in result), label);
  return result.value;
}

async function loadFacts(profile) {
  const root = new URL("../../../", import.meta.url);
  const load = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
  const catalog = success(await Catalog.open(profile, load), profile);
  return success(catalog.getEngineData(), profile);
}

const schemeId = "bb34e36a-19bc-49c9-b57f-22f873fe804c";

function virtual(letter) {
  return { type: "virtual", name: `signal-${letter}`, quality: "normal" };
}

const networks = [
  { id: "n1", color: "red" },
  { id: "n2", color: "green" },
  { id: "n3", color: "red" },
];
const devices = [
  {
    id: "src", type: "constant", input: [], output: ["n1"], enabled: true,
    signals: [{ signal: virtual("A"), constant: 10 }],
  },
  {
    id: "mul", type: "arithmetic", input: ["n1"], output: ["n2"],
    leftOperand: { signal: virtual("A"), source: ["red"] },
    rightOperand: { constant: 2 }, operation: "MUL", outputSignal: virtual("B"),
  },
  {
    id: "add", type: "arithmetic", input: ["n2"], output: ["n3"],
    leftOperand: { signal: virtual("B"), source: ["green"] },
    rightOperand: { constant: 5 }, operation: "SUM", outputSignal: virtual("C"),
  },
];
const n2Connections = [
  { networkId: "n2", deviceId: "mul", directions: ["out"] },
  { networkId: "n2", deviceId: "add", directions: ["in"] },
];

function chain({ profile, version }) {
  return { schemeId, profile, version, networks: structuredClone(networks), devices: structuredClone(devices) };
}

function assertOriginal(circuit, label) {
  assert.deepEqual(success(circuit.getNetworks(0, 10), label), networks, label);
  assert.deepEqual(success(circuit.getCombinators(0, 10), label), devices, label);
  assert.deepEqual(success(circuit.getConnections("n1"), label), [
    { networkId: "n1", deviceId: "src", directions: ["out"] },
    { networkId: "n1", deviceId: "mul", directions: ["in"] },
  ], label);
  assert.deepEqual(success(circuit.getConnections("n2"), label), n2Connections, label);
  assert.deepEqual(success(circuit.getConnections("n3"), label), [
    { networkId: "n3", deviceId: "add", directions: ["out"] },
  ], label);
}

async function reference() {
  const { prepareCircuit } = await import("../../../src/engine/circuit.js");
  const facts = await loadFacts("base");
  const saved = success(prepareCircuit(chain(facts), facts), "исходная схема");
  assertOriginal(saved, "до изменения");
  return { prepareCircuit, facts, saved };
}

function assertRejected(result, saved, code, label, path) {
  assert.equal(result.ok, false, label);
  assert.ok(!("value" in result), label);
  assert.equal(result.error.code, code, label);
  assert.equal(result.error.retryable, false, label);
  if (path !== undefined) assert.equal(result.error.path, path, label);
  assertOriginal(saved, label);
}

test("EC-00", async () => {
  for (const profile of ["base", "space-age"]) {
    const facts = await loadFacts(profile);

    assert.equal(facts.profile, profile);
    assert.equal(facts.version, "2.1.24", profile);
    for (const name of ["signal-A", "signal-B", "signal-C"]) {
      assert.ok(facts.signals.some((s) => s.type === "virtual" && s.name === name), `${profile} ${name}`);
    }
    assert.ok(facts.signals.some((s) => s.type === "item" && s.name === "iron-plate"), profile);
    assert.ok(!facts.signals.some((s) => s.type === "recipe" && s.name === "iron-plate"), profile);
    const barrels = facts.signals.filter((s) => s.name === "water-barrel");
    assert.equal(barrels.length, 2, profile);
    assert.ok(barrels.some((s) => s.type === "item"), profile);
    assert.ok(barrels.some((s) => s.type === "recipe"), profile);
  }
});

test("EC-01", async () => {
  const { prepareCircuit } = await import("../../../src/engine/circuit.js");
  for (const profile of ["base", "space-age"]) {
    const facts = await loadFacts(profile);
    const definition = chain(facts);

    const circuit = success(prepareCircuit(definition, facts), profile);

    assert.deepEqual(success(circuit.getNetwork("n1"), profile), networks[0], profile);
    assert.deepEqual(success(circuit.getCombinator("mul"), profile), devices[1], profile);
  }
});

test("EC-02", async () => {
  const { prepareCircuit, facts, saved } = await reference();
  const otherVersion = chain(facts);
  otherVersion.version = "other";
  const otherProfile = chain(facts);
  otherProfile.profile = "space-age";
  const otherFacts = structuredClone(facts);
  otherFacts.version = "other";

  assertRejected(prepareCircuit(otherVersion, facts), saved, "unsupported-version", "Definition.version");
  assertRejected(prepareCircuit(otherProfile, facts), saved, "invalid-input", "Definition.profile");
  assertRejected(prepareCircuit(chain(facts), otherFacts), saved, "unsupported-version", "Facts.version");

  const rebuilt = success(prepareCircuit(chain(facts), facts), "исходная пара");
  assertOriginal(rebuilt, "повторная сборка");
});

test("EC-03", async () => {
  const { prepareCircuit, facts, saved } = await reference();
  for (const [label, change, code] of [
    ["повтор n1", (d) => d.networks.push({ ...d.networks[0] }), "duplicate-id"],
    ["повтор src", (d) => { d.devices[1].id = "src"; }, "duplicate-id"],
    ["числовой ID", (d) => { d.devices[1].id = 7; }, "invalid-input"],
    ["пустой ID", (d) => { d.devices[1].id = ""; }, "invalid-input"],
    ["нет schemeId", (d) => { delete d.schemeId; }, "invalid-input"],
    ["не UUID", (d) => { d.schemeId = "not-a-uuid"; }, "invalid-input"],
  ]) {
    const definition = chain(facts);
    change(definition);
    const result = prepareCircuit(definition, facts);
    assertRejected(result, saved, code, label);
  }

  const shared = chain(facts);
  shared.devices[0].id = "n1";
  const circuit = success(prepareCircuit(shared, facts), "одинаковый ID сети и устройства");
  assert.deepEqual(success(circuit.getNetwork("n1")), networks[0]);
  assert.deepEqual(success(circuit.getCombinator("n1")), { ...devices[0], id: "n1" });
  assert.deepEqual(success(circuit.getConnections("n1")), [
    { networkId: "n1", deviceId: "n1", directions: ["out"] },
    { networkId: "n1", deviceId: "mul", directions: ["in"] },
  ]);
});

test("EC-04", async () => {
  const { prepareCircuit, facts, saved } = await reference();
  const item = chain(facts);
  item.devices[0].signals[0].signal = { type: "item", name: "iron-plate", quality: "normal" };
  const recipe = structuredClone(item);
  recipe.devices[0].signals[0].signal.type = "recipe";

  const circuit = success(prepareCircuit(item, facts), "item/iron-plate");
  assert.deepEqual(success(circuit.getCombinator("src")).signals, [
    { signal: { type: "item", name: "iron-plate", quality: "normal" }, constant: 10 },
  ]);
  assertRejected(prepareCircuit(recipe, facts), saved, "unknown-id", "recipe/iron-plate");

  for (const [label, change, code] of [
    ["повтор пары", (signals, plate) => signals.push({ ...plate }), "duplicate-id"],
    ["weight=0", (_, plate) => { plate.weight = 0; }, "invalid-input"],
    ["stackSize=0", (_, plate) => { plate.stackSize = 0; }, "invalid-input"],
  ]) {
    const copy = structuredClone(facts);
    const plate = copy.signals.find((s) => s.type === "item" && s.name === "iron-plate");
    assert.ok(plate, label);
    change(copy.signals, plate);
    const result = prepareCircuit(chain(facts), copy);
    assertRejected(result, saved, code, label);
  }
});

test("EC-05", async () => {
  const { prepareCircuit, facts, saved } = await reference();
  const missing = chain(facts);
  missing.devices[0].output[0] = "missing";
  const unknown = prepareCircuit(missing, facts);
  assertRejected(unknown, saved, "unknown-id", "нет сети missing", "/devices/0/output/0");

  const guarded = chain(facts);
  guarded.devices.push({
    id: "guard", type: "constant", input: [], output: ["n3"], enabled: true, signals: [],
  });
  const noOutput = structuredClone(guarded);
  delete noOutput.devices[2].output;
  const before = success(prepareCircuit(guarded, facts), "схема с guard");
  const connections = [
    { networkId: "n3", deviceId: "add", directions: ["out"] },
    { networkId: "n3", deviceId: "guard", directions: ["out"] },
  ];
  assert.deepEqual(success(before.getConnections("n3")), connections);

  const incomplete = prepareCircuit(noOutput, facts);

  assertRejected(incomplete, saved, "invalid-input", "нет add.output", "/devices/2/output");
  assert.deepEqual(success(before.getCombinator("add")), devices[2]);
  assert.deepEqual(success(before.getConnections("n3")), connections);
});

test("EC-06", async () => {
  const { prepareCircuit, facts, saved } = await reference();
  const both = chain(facts);
  both.devices[0].output.push("n2");
  const circuit = success(prepareCircuit(both, facts), "выходы двух цветов");
  assert.deepEqual(success(circuit.getCombinator("src")).output, ["n1", "n2"]);
  assert.deepEqual(success(circuit.getConnections("n2")), [
    { networkId: "n2", deviceId: "src", directions: ["out"] }, ...n2Connections,
  ]);

  for (const [label, change] of [
    ["повтор сети", (d) => d.devices[0].output.push("n1")],
    ["два красных выхода", (d) => d.devices[0].output.push("n3")],
    ["вход Constant", (d) => d.devices[0].input.push("n2")],
    ["неизвестный цвет", (d) => { d.networks[0].color = "blue"; }],
    ["сеть без портов", (d) => d.networks.push({ id: "unused", color: "green" })],
  ]) {
    const definition = chain(facts);
    change(definition);
    const result = prepareCircuit(definition, facts);
    assertRejected(result, saved, "invalid-input", label);
  }

  const inputOnly = chain(facts);
  inputOnly.networks.push({ id: "reader", color: "green" });
  inputOnly.devices[1].input.push("reader");
  const registered = success(prepareCircuit(inputOnly, facts), "регистрация только через вход");
  assert.deepEqual(success(registered.getConnections("reader")), [
    { networkId: "reader", deviceId: "mul", directions: ["in"] },
  ]);
});

test("EC-07", async () => {
  const { prepareCircuit, facts, saved } = await reference();
  for (const constant of [-2147483648, 2147483647]) {
    const definition = chain(facts);
    definition.devices[0].signals[0].constant = constant;
    const circuit = success(prepareCircuit(definition, facts), String(constant));
    assert.equal(success(circuit.getCombinator("src")).signals[0].constant, constant);
  }
  for (const constant of [-2147483649, 2147483648, 0.5, "10", NaN, Infinity]) {
    const definition = chain(facts);
    definition.devices[0].signals[0].constant = constant;
    const result = prepareCircuit(definition, facts);
    assertRejected(result, saved, "invalid-input", `${typeof constant} ${constant}`);
  }
});

test("EC-08", async () => {
  const { prepareCircuit, facts, saved } = await reference();
  for (const [label, change] of [
    ["ADD", (mul) => { mul.operation = "ADD"; }],
    ["повтор red", (mul) => mul.leftOperand.source.push("red")],
    ["цвет blue", (mul) => { mul.leftOperand.source = ["blue"]; }],
    ["source у числа", (mul) => { mul.rightOperand.source = ["red"]; }],
    ["нет quality", (mul) => { delete mul.leftOperand.signal.quality; }],
    ["лишнее поле mul", (mul) => { mul.extra = true; }],
    ["sections вместе с signals", (_, src) => { src.sections = []; }],
    ["нет enabled", (_, src) => { delete src.enabled; }],
    ["each в Count", (_, src) => { src.signals[0].signal = "each"; }],
  ]) {
    const definition = chain(facts);
    change(definition.devices[1], definition.devices[0]);
    const result = prepareCircuit(definition, facts);
    assertRejected(result, saved, "invalid-input", label);
  }

  const empty = chain(facts);
  empty.devices[1].leftOperand.source = [];
  const circuit = success(prepareCircuit(empty, facts), "пустая маска");
  assert.deepEqual(success(circuit.getCombinator("mul")).leftOperand.source, []);

  const sub = chain(facts);
  sub.devices[1].operation = "SUB";
  const result = prepareCircuit(sub, facts);
  const accepted = success(result, `SUB — ${result.error?.code} ${result.error?.path}`);
  assert.equal(success(accepted.getCombinator("mul")).operation, "SUB");
});

test("EC-09", async () => {
  const { prepareCircuit, facts, saved } = await reference();
  const base = chain(facts);
  base.devices[0].signals[0].signal.quality = "rare";
  assertRejected(prepareCircuit(base, facts), saved, "unsupported-quality", "rare в base");

  const spaceFacts = await loadFacts("space-age");
  const space = chain(spaceFacts);
  space.devices[0].signals[0].signal.quality = "rare";
  const circuit = success(prepareCircuit(space, spaceFacts), "rare в space-age");
  assert.deepEqual(success(circuit.getCombinator("src")).signals[0].signal, {
    type: "virtual", name: "signal-A", quality: "rare",
  });

  const lamp = chain(facts);
  lamp.devices[0].type = "lamp";
  assertRejected(prepareCircuit(lamp, facts), saved, "invalid-input", "lamp");
});

test("EC-10", async () => {
  const { prepareCircuit, facts, saved } = await reference();
  const loop = {
    schemeId, profile: facts.profile, version: facts.version,
    networks: [{ id: "R", color: "red" }, { id: "G", color: "green" }, { id: "H", color: "green" }],
    devices: [
      {
        id: "X", type: "arithmetic", input: ["R"], output: ["R"],
        leftOperand: { signal: virtual("X"), source: ["red"] },
        rightOperand: { constant: 1 }, operation: "SUM", outputSignal: virtual("X"),
      },
      {
        id: "P", type: "arithmetic", input: ["R"], output: ["G"],
        leftOperand: { signal: virtual("X"), source: ["red"] },
        rightOperand: { constant: 1 }, operation: "MUL", outputSignal: virtual("Z"),
      },
      {
        id: "N", type: "arithmetic", input: ["R"], output: ["G"],
        leftOperand: { signal: virtual("X"), source: ["red"] },
        rightOperand: { constant: -1 }, operation: "MUL", outputSignal: virtual("Z"),
      },
      {
        id: "Y", type: "arithmetic", input: ["R"], output: ["H"],
        leftOperand: { signal: virtual("X"), source: ["red"] },
        rightOperand: { constant: -1 }, operation: "SUM", outputSignal: virtual("Y"),
      },
    ],
  };

  const circuit = success(prepareCircuit(loop, facts), "петля");
  const chainRows = success(saved.getConnections("n2"));
  const loopRows = success(circuit.getConnections("R"));

  assert.deepEqual(chainRows, n2Connections);
  assert.deepEqual(loopRows, [
    { networkId: "R", deviceId: "X", directions: ["in", "out"] },
    { networkId: "R", deviceId: "P", directions: ["in"] },
    { networkId: "R", deviceId: "N", directions: ["in"] },
    { networkId: "R", deviceId: "Y", directions: ["in"] },
  ]);
});

test("EC-11", async () => {
  const { saved } = await reference();
  for (const [offset, limit, nets, units] of [
    [0, 1, [networks[0]], [devices[0]]],
    [1, 2, [networks[1], networks[2]], [devices[1], devices[2]]],
    [3, 1, [], []],
  ]) {
    const label = `offset=${offset}, limit=${limit}`;
    const page = success(saved.getNetworks(offset, limit), label);
    const combinators = success(saved.getCombinators(offset, limit), label);
    assert.deepEqual(page, nets, label);
    assert.deepEqual(combinators, units, label);
  }

  for (const method of ["getNetwork", "getCombinator", "getConnections"]) {
    const result = saved[method]("missing");
    assertRejected(result, saved, "unknown-id", method);
  }
  for (const method of ["getNetworks", "getCombinators"]) {
    assertRejected(saved[method](-1, 1), saved, "invalid-input", `${method} offset=-1`);
    assertRejected(saved[method](0, 0), saved, "invalid-input", `${method} limit=0`);
  }
});

test("EC-12", async () => {
  const { prepareCircuit } = await import("../../../src/engine/circuit.js");
  const facts = structuredClone(await loadFacts("base"));
  const definition = chain(facts);
  const circuit = success(prepareCircuit(definition, facts), "изменяемые входы");
  const rows = success(circuit.getConnections("n2"));
  const page = success(circuit.getNetworks(0, 3));
  assert.deepEqual(rows, n2Connections);
  assert.deepEqual(page, networks);

  Reflect.set(definition.devices[0].output, 0, "n3");
  Reflect.set(definition.devices[0].signals[0].signal, "name", "signal-Z");
  Reflect.set(facts.signals, "length", 0);
  Reflect.set(facts.qualities, "length", 0);
  assertOriginal(circuit, "изменение входов");

  Reflect.set(rows[0].directions, 0, "in");
  Reflect.set(page[0], "color", "green");
  Reflect.set(page, "length", 0);
  assertOriginal(circuit, "изменение результатов");
  assert.deepEqual(success(circuit.getNetworks(0, 3)), networks);
  assert.deepEqual(success(circuit.getNetwork("n1")), networks[0]);
  assert.deepEqual(success(circuit.getCombinator("src")), devices[0]);
});
