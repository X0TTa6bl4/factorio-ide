import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Catalog } from "../../../src/catalog/index.js";
import {
  assertNoCompilation,
  calibrateCompileObserver,
  watchCompilation,
} from "../../fixtures/engine-events/compile-observer.mjs";
import {
  EVENTS_DOCUMENT_LENGTH,
  ORIGINAL_SOURCE,
  SIGNAL_A,
  SIGNAL_C,
  STATION_SCHEME_ID,
  expectedConnections,
  expectedDeviceIds,
  expectedNetworkIds,
  moduleCode,
  moduleCodeLength,
  programCompileProbe,
  stationScenario,
} from "../../fixtures/engine-events/station.mjs";

const E02_SCHEME_ID = STATION_SCHEME_ID;

function virtual(letter) {
  return Object.freeze({ type: "virtual", name: `signal-${letter}`, quality: "normal" });
}

const A = virtual("A");
const B = virtual("B");
const C = virtual("C");

function success(result, label) {
  assert.equal(result.ok, true, `${label}${result.error ? ` — ${result.error.code} ${result.error.path}` : ""}`);
  assert.ok(result.value != null, label);
  assert.ok(!("error" in result), label);
  return result.value;
}

function rejected(result, code, label, path) {
  assert.equal(result.ok, false, label);
  assert.ok(!("value" in result), label);
  assert.equal(result.error.code, code, label);
  assert.equal(result.error.retryable, false, label);
  if (path !== undefined) assert.equal(result.error.path, path, label);
}

async function loadFacts(profile) {
  const root = new URL("../../../", import.meta.url);
  const load = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
  const catalog = success(await Catalog.open(profile, load), profile);
  return success(catalog.getEngineData(), profile);
}

async function setup(profile = "base") {
  const { Engine } = await import("../../../src/engine/index.js");
  const facts = await loadFacts(profile);
  return { Engine, facts };
}

function e02Chain({ profile, version }) {
  return {
    schemeId: E02_SCHEME_ID,
    profile,
    version,
    networks: [
      { id: "n1", color: "red" },
      { id: "n2", color: "green" },
      { id: "n3", color: "red" },
    ],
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

async function startE02(Engine, facts) {
  const circuit = success(Engine.createCircuit(e02Chain(facts), facts), "E02");
  const pending = circuit.createSimulation();
  assert.ok(pending instanceof Promise);
  const sim = success(await pending, "createSimulation E02");
  return sim;
}

function assertMembers(actual, expected, label) {
  assert.ok(Array.isArray(actual), label);
  assert.equal(actual.length, expected.length, label);
  for (const name of expected) assert.ok(actual.includes(name), `${label} / ${name}`);
}

function assertStationPorts(definition, label) {
  assert.equal(definition.schemeId, STATION_SCHEME_ID, label);
  assert.deepEqual(definition.networks.map((n) => n.id), [...expectedNetworkIds], label);
  assert.deepEqual(definition.devices.map((d) => d.id), [...expectedDeviceIds], label);
  const sender = definition.devices.find((d) => d.id === "sender");
  const receiver = definition.devices.find((d) => d.id === "receiver");
  assert.deepEqual(sender, {
    id: "sender", type: "event", entry: "Sender", input: ["R", "O", "G"], output: ["O"],
  }, `${label} sender`);
  assert.deepEqual(receiver, {
    id: "receiver", type: "event", entry: "Receiver", input: ["O"], output: [],
  }, `${label} receiver`);
  const program = definition.program;
  assert.equal(program.version, 1, label);
  assert.equal(program.entries.length, 2, label);
  assert.equal(program.entries[0].entry, "Sender", label);
  assert.equal(program.entries[1].entry, "Receiver", label);
  const [row] = program.modules[0].map;
  assert.ok(row.generated && row.original, `${label} map row`);
  assert.equal(row.generated.from, 0);
  assert.equal(row.generated.to, moduleCodeLength());
  assert.deepEqual(row.original, { ...ORIGINAL_SOURCE });
  assert.ok(ORIGINAL_SOURCE.to <= EVENTS_DOCUMENT_LENGTH, label);
  assert.ok(ORIGINAL_SOURCE.from <= ORIGINAL_SOURCE.to, label);
}

async function reference() {
  const { Engine, facts } = await setup();
  const definition = stationScenario(facts);
  const saved = success(Engine.createCircuit(structuredClone(definition), facts), "положительная станция");
  assertStationTopology(saved, definition, "эталон");
  return { Engine, facts, saved, definition };
}

function assertStationTopology(circuit, definition, label) {
  assert.deepEqual(success(circuit.getConnections("R"), label), expectedConnections.R, label);
  assert.deepEqual(success(circuit.getConnections("O"), label), expectedConnections.O, label);
  assert.deepEqual(success(circuit.getConnections("G"), label), expectedConnections.G, label);
  for (const device of definition.devices) {
    assert.deepEqual(success(circuit.getCombinator(device.id), label), device, `${label} / ${device.id}`);
  }
}

function assertOriginalO(saved, label) {
  assert.deepEqual(success(saved.getConnections("O"), label), expectedConnections.O, label);
}

function assertRejectedBuild(Engine, facts, saved, mutation, code, label, path) {
  const definition = stationScenario(facts);
  mutation(definition);
  const result = Engine.createCircuit(definition, facts);
  rejected(result, code, label, path);
  assertOriginalO(saved, `${label} — топология сохранена`);
}

function variants(type, Engine, operations, count) {
  const schema = success(Engine.getSchema(type), type);
  assert.equal(schema.type, type);
  assert.ok(!("operation" in schema), type);
  assert.ok(Array.isArray(schema.variants), type);
  assert.equal(schema.variants.length, count, type);
  assertMembers(success(Engine.getOperations(type), type), operations, type);
  return schema.variants;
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

test("EP-00", async () => {
  assert.ok(
    await calibrateCompileObserver(),
    "наблюдатель компиляции: пустой интервал, compileFunction parsed и scriptFailedToParse",
  );

  const { Engine } = await setup();
  for (const profile of ["base", "space-age"]) {
    const facts = await loadFacts(profile);
    assert.equal(facts.profile, profile);
    assert.equal(facts.version, "2.1.24", profile);
    for (const name of ["signal-A", "signal-C"]) {
      assert.ok(
        facts.signals.some((s) => s.type === "virtual" && s.name === name),
        `${profile} ${name}`,
      );
    }

    const sim = await startE02(Engine, facts);
    const step = success(await sim.step(), profile);
    assert.equal(step.tick, 1, profile);
    assert.equal(success(sim.read("n1", A), profile), 10, profile);
    assert.equal(success(sim.read("n2", B), profile), 20, profile);
    assert.equal(success(sim.read("n3", C), profile), 5, profile);

    const station = stationScenario(facts);
    assertStationPorts(station, profile);
    assert.equal(station.program.modules[0].code, moduleCode(), profile);
    assert.equal(SIGNAL_A.name, "signal-A");
    assert.equal(SIGNAL_C.name, "signal-C");
  }
});

test("EP-01", async () => {
  for (const profile of ["base", "space-age"]) {
    const { Engine, facts } = await setup(profile);
    const types = success(Engine.getCombinatorTypes(), profile);
    assertMembers(types, ["constant", "arithmetic", "decider", "selector", "event"], profile);

    const eventOps = success(Engine.getOperations("event"), profile);
    assert.deepEqual(eventOps, [], profile);

    const [eventVariant] = variants("event", Engine, [], 1);
    assertEventSchemaFields(eventVariant, profile);

    const circuit = success(Engine.createCircuit(stationScenario(facts), facts), profile);
    const sender = success(circuit.getCombinator("sender"), profile);
    assert.equal(sender.type, "event");
    assert.equal(sender.entry, "Sender");
    assert.deepEqual(sender.input, ["R", "O", "G"]);
    assert.deepEqual(sender.output, ["O"]);
  }
});

test("EP-02", async () => {
  const { Engine, facts } = await setup();
  const definition = stationScenario(facts);

  const programProbe = programCompileProbe();
  const { matches: compiledProgram } = await watchCompilation(programProbe, async () => {
    const circuit = success(Engine.createCircuit(structuredClone(definition), facts), "станция");
    assert.equal(typeof circuit.createSimulation, "function");

    const firstRead = success(circuit.getConnections("O"), "первое чтение O");
    const secondRead = success(circuit.getConnections("O"), "второе чтение O");
    assert.deepEqual(secondRead, firstRead, "повторное чтение O");
    assert.deepEqual(firstRead, expectedConnections.O);

    const pending = circuit.createSimulation();
    assert.ok(pending instanceof Promise);
    const refused = await pending;
    rejected(refused, "not-ready", "запуск станции без executor");
    assert.equal(refused.value, undefined, "нет экземпляра Simulation");
  });
  assertNoCompilation(compiledProgram, "Program.code не компилировался при сборке, чтении и отказе запуска");

  const e02 = await startE02(Engine, facts);
  const done = success(await e02.step(), "шаг E02");
  assert.equal(done.tick, 1);
  assert.equal(success(e02.read("n1", A)), 10);
  assert.equal(success(e02.read("n2", B)), 20);
  assert.equal(success(e02.read("n3", C)), 5);
});

test("EP-03", async () => {
  const { Engine, facts, saved } = await reference();
  for (const [label, change, code, path] of [
    ["нет program", (d) => { delete d.program; }, "invalid-input", "/program"],
    ["нет entry у sender", (d) => { delete d.devices[3].entry; }, "invalid-input", "/devices/3/entry"],
    ["everyTick", (d) => { d.devices[3].everyTick = true; }, "invalid-input", "/devices/3/everyTick"],
    ["trusted в program", (d) => { d.program.trusted = true; }, "invalid-input", "/program/trusted"],
    ["timeoutMs в модуле", (d) => { d.program.modules[0].timeoutMs = 1000; }, "invalid-input", "/program/modules/0/timeoutMs"],
    ["code числом", (d) => { d.program.modules[0].code = 0; }, "invalid-input", "/program/modules/0/code"],
    ["version 2", (d) => { d.program.version = 2; }, "unsupported-version", "/program/version"],
  ]) {
    assertRejectedBuild(Engine, facts, saved, change, code, label, path);
  }
});

test("EP-04", async () => {
  const { Engine, facts, saved } = await reference();
  for (const [label, change, code, path] of [
    ["нет записи Sender", (d) => {
      d.program.entries = d.program.entries.filter((e) => e.entry !== "Sender");
    }, "unknown-id", "/devices/3/entry"],
    ["неизвестный deviceId", (d) => {
      d.program.entries[0].deviceId = "missing-device";
    }, "unknown-id", "/program/entries/0/deviceId"],
    ["повтор Sender", (d) => {
      d.program.entries.push(structuredClone(d.program.entries[0]));
    }, "duplicate-id", "/program/entries/2/entry"],
    ["запись на src", (d) => {
      d.program.entries.push({
        entry: "ExtraSrc",
        deviceId: "src",
        sectionId: "s",
        publicFields: [],
        networks: [],
        peers: [],
      });
    }, "invalid-input", "/program/entries/2/deviceId"],
    ["раздел missing", (d) => {
      d.program.entries[0].sectionId = "missing";
    }, "unknown-id", "/program/entries/0/sectionId"],
  ]) {
    assertRejectedBuild(Engine, facts, saved, change, code, label, path);
  }
});

test("EP-05", async () => {
  const { Engine, facts, saved } = await reference();
  assert.deepEqual(success(saved.getConnections("R")), expectedConnections.R);
  assert.deepEqual(success(saved.getConnections("O")), expectedConnections.O);
  assert.deepEqual(success(saved.getConnections("G")), expectedConnections.G);

  for (const [label, change, path] of [
    ["два красных входа O", (d) => { d.devices[3].input.push("O"); }, "/devices/3/input/3"],
    ["нет G во входе", (d) => {
      d.devices[3].input = d.devices[3].input.filter((id) => id !== "G");
    }, "/devices/3/input"],
    ["только out на O", (d) => {
      const binding = d.program.entries[0].networks.find((n) => n.path === "r.output");
      binding.directions = ["out"];
    }, "/program/entries/0/networks/1/directions"],
  ]) {
    assertRejectedBuild(Engine, facts, saved, change, "invalid-input", label, path);
  }

  const acceptedWithoutBinding = [];
  for (const [label, change, path] of [
    ["вход R у Sender без привязки", (d) => {
      d.program.entries[0].networks.splice(0, 1);
    }, "/devices/3/input"],
    ["вход и выход O у Sender без привязки", (d) => {
      d.program.entries[0].networks.splice(1, 1);
    }, "/devices/3/input"],
    ["выход G у Receiver без привязки", (d) => {
      d.devices[4].output.push("G");
    }, "/devices/4/output"],
  ]) {
    const definition = stationScenario(facts);
    change(definition);
    const result = Engine.createCircuit(definition, facts);
    assertOriginalO(saved, `${label} — топология сохранена`);
    if (result.ok === true) acceptedWithoutBinding.push(label);
    else rejected(result, "invalid-input", label, path);
  }
  assert.deepEqual(acceptedWithoutBinding, [], "Circuit принял порты без явной привязки");
});

test("EP-06", async () => {
  const { Engine, facts, saved } = await reference();
  for (const [label, change, code, path] of [
    ["только события на O", (d) => {
      d.devices = d.devices.filter((device) => device.id !== "anchor");
    }, "invalid-input", "/networks/1"],
    ["r.storage на green", (d) => {
      const binding = d.program.entries[0].networks.find((n) => n.path === "r.storage");
      binding.path = "g.storage";
    }, "invalid-input", "/program/entries/0/networks/0/path"],
    ["направление read", (d) => {
      const binding = d.program.entries[0].networks.find((n) => n.path === "r.storage");
      binding.directions = ["read"];
    }, "invalid-input", "/program/entries/0/networks/0/directions/0"],
    ["повтор r.storage", (d) => {
      d.program.entries[0].networks.push({
        path: "r.storage",
        networkId: "O",
        directions: ["in"],
      });
    }, "duplicate-id", "/program/entries/0/networks/3/path"],
    ["сеть unknown", (d) => {
      d.program.entries[0].networks[0].networkId = "unknown-net";
    }, "unknown-id", "/program/entries/0/networks/0/networkId"],
  ]) {
    assertRejectedBuild(Engine, facts, saved, change, code, label, path);
  }
});

test("EP-07", async () => {
  const { Engine, facts, saved } = await reference();
  for (const [label, change, code, path] of [
    ["peer missing", (d) => {
      d.program.entries[0].peers[0].deviceId = "missing-peer";
    }, "unknown-id", "/program/entries/0/peers/0/deviceId"],
    ["peer src", (d) => {
      d.program.entries[0].peers[0].deviceId = "src";
    }, "invalid-input", "/program/entries/0/peers/0/deviceId"],
    ["повтор S.Receiver", (d) => {
      d.program.entries[0].peers.push({ path: "S.Receiver", deviceId: "receiver" });
    }, "duplicate-id", "/program/entries/0/peers/1/path"],
    ["второй peer тот же path", (d) => {
      d.program.entries[0].peers.push({ path: "S.Receiver", deviceId: "sender" });
    }, "duplicate-id", "/program/entries/0/peers/1/path"],
  ]) {
    assertRejectedBuild(Engine, facts, saved, change, code, label, path);
  }
});

test("EP-08", async () => {
  const { Engine, facts, saved } = await reference();
  for (const [label, change, code, path] of [
    ["пустой publicFields", (d) => {
      d.program.entries[0].publicFields = [""];
    }, "invalid-input", "/program/entries/0/publicFields/0"],
    ["повтор n", (d) => {
      d.program.entries[0].publicFields = ["n", "n"];
    }, "duplicate-id", "/program/entries/0/publicFields/1"],
    ["пустой path peer", (d) => {
      d.program.entries[0].peers[0].path = "";
    }, "invalid-input", "/program/entries/0/peers/0/path"],
    ["лишнее поле networks", (d) => {
      d.program.entries[0].networks[0].extra = true;
    }, "invalid-input", "/program/entries/0/networks/0/extra"],
    ["удалить peers", (d) => {
      delete d.program.entries[0].peers;
    }, "invalid-input", "/program/entries/0/peers"],
  ]) {
    assertRejectedBuild(Engine, facts, saved, change, code, label, path);
  }
  const accepted = stationScenario(facts);
  assert.deepEqual(accepted.program.entries[0].publicFields, ["n"], "единственное поле n");
  success(Engine.createCircuit(accepted, facts), "исходная запись n");
});

test("EP-09", async () => {
  const { Engine, facts, saved } = await reference();
  const generatedPath = "/program/modules/0/map/0/generated";
  const insidePair = moduleCode().indexOf("\uD800");
  const codeLength = moduleCodeLength();

  for (const [label, change, path] of [
    ["полный диапазон", (d) => {
      d.program.modules[0].map[0].generated = { from: 0, to: codeLength };
    }, null],
    ["to за длиной", (d) => {
      d.program.modules[0].map[0].generated = { from: 0, to: codeLength + 1 };
    }, `${generatedPath}/to`],
    ["from больше to", (d) => {
      d.program.modules[0].map[0].generated = { from: 20, to: 10 };
    }, `${generatedPath}/from`],
    ["отрицательный from", (d) => {
      d.program.modules[0].map[0].generated = { from: -1, to: 4 };
    }, `${generatedPath}/from`],
    ["разрез суррогатной пары", (d) => {
      d.program.modules[0].map[0].generated = { from: insidePair + 1, to: insidePair + 2 };
    }, `${generatedPath}/from`],
  ]) {
    const definition = stationScenario(facts);
    change(definition);
    const result = Engine.createCircuit(definition, facts);
    if (path === null) {
      success(result, label);
    } else {
      rejected(result, "invalid-input", label, path);
      assertOriginalO(saved, label);
    }
  }

  for (const [label, change, path] of [
    ["documentRevision −1", (d) => {
      d.program.modules[0].map[0].original.documentRevision = -1;
    }, "/program/modules/0/map/0/original/documentRevision"],
    ["kind configuration", (d) => {
      d.program.modules[0].map[0].original.kind = "configuration";
    }, "/program/modules/0/map/0/original/kind"],
  ]) {
    assertRejectedBuild(Engine, facts, saved, change, "invalid-input", label, path);
  }
});

test("EP-10", async () => {
  const { Engine, facts } = await setup();
  const definition = stationScenario(facts);
  const circuit = success(Engine.createCircuit(definition, facts), "неизменяемая станция");
  const baselineSender = structuredClone(success(circuit.getCombinator("sender")));
  const baselineO = structuredClone(success(circuit.getConnections("O")));
  assertStationTopology(circuit, definition, "до мутации");

  definition.devices[3].output = [];
  definition.devices[3].input = ["R"];
  definition.program.entries[0].peers = [];
  definition.program.entries[0].networks[1].directions = ["out"];
  definition.program.modules[0].code = "broken";
  definition.program.modules[0].map[0].generated = { from: 0, to: 1 };

  assert.deepEqual(success(circuit.getCombinator("sender")), baselineSender, "свежий sender");
  assert.deepEqual(success(circuit.getConnections("O")), baselineO, "свежий O");

  const oRows = success(circuit.getConnections("O"));
  Reflect.set(oRows[0].directions, 0, "in");
  assert.deepEqual(success(circuit.getConnections("O")), baselineO, "изменение результатов O");
  assert.deepEqual(success(circuit.getCombinator("sender")), baselineSender, "изменение результатов sender");
});