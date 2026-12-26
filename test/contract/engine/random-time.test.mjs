import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import test, { after } from "node:test";
import { Catalog } from "../../../src/catalog/index.js";

// node:test изолирует файл в своём процессе. Единственная вставка сохраняет
// снимок входа выбора и уже рассчитанного u, не меняя их и результат выбора.
const calls = [];
const observer = Symbol.for("f-logic.test.random-draws");
globalThis[observer] = calls;
after(() => { delete globalThis[observer]; });
let markers = 0;

async function loadEngine() {
  const random = new URL("../../../src/engine/random.js", import.meta.url).href;
  const hook = registerHooks({
    load(url, context, nextLoad) {
      const loaded = nextLoad(url, context);
      if (url !== random) return loaded;
      const source = Buffer.from(loaded.source).toString("utf8");
      const anchor = "const u = randomUnit(tuple);";
      markers = source.split(anchor).length - 1;
      if (markers !== 1) return loaded;
      const note = 'globalThis[Symbol.for("f-logic.test.random-draws")].push(structuredClone({candidates, tuple, u}));';
      return { ...loaded, source: source.replace(anchor, anchor + "\n  " + note) };
    },
  });
  try {
    return (await import("../../../src/engine/index.js")).Engine;
  } finally {
    hook.deregister();
  }
}

const Engine = await loadEngine();

function virtual(letter) {
  return Object.freeze({ type: "virtual", name: `signal-${letter}`, quality: "normal" });
}

const A = virtual("A");
const B = virtual("B");
const C = virtual("C");
const Z = virtual("Z");
const MAX_I32 = 2147483647;

function count(signal, constant) {
  return { signal, constant };
}

function success(result, label) {
  assert.equal(result.ok, true, `${label} — ${result.error?.code} ${result.error?.path}`);
  assert.ok(!("error" in result), label);
  assert.ok(result.value != null, label);
  return result.value;
}

function rejected(result, path, label) {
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

function definition({ profile, version }, signals, mode, writer) {
  const networks = [{ id: "R", color: "red" }, { id: "O", color: "red" }];
  const devices = [{ id: "src", type: "constant", enabled: true, input: [], output: ["R"], signals }];
  if (writer) devices.push(writer);
  devices.push({ id: "s", type: "selector", input: ["R"], output: ["O"], ...mode });
  return { schemeId: "bb34e36a-19bc-49c9-b57f-22f873fe804c", profile, version, networks, devices };
}

function loop(facts, mode) {
  return definition(facts, [count(A, 1)], mode, {
    id: "inc", type: "arithmetic", input: ["R"], output: ["R"], operation: "SUM",
    leftOperand: { signal: A, source: ["red"] }, rightOperand: { constant: 0 }, outputSignal: A,
  });
}

function time({ profile, version }, fields, world = { origin: 5, dayLength: 4 }) {
  return {
    schemeId: "bb34e36a-19bc-49c9-b57f-22f873fe804c", profile, version, world,
    networks: [{ id: "O", color: "red" }],
    devices: [{ id: "s", type: "selector", input: [], output: ["O"], operation: "TIME", ...fields }],
  };
}

function assertRows(actual, expected, label) {
  assert.ok(Array.isArray(actual), label);
  assert.equal(actual.length, expected.length, label);
  for (const row of expected) {
    const found = actual.find((entry) => entry.signal.name === row.signal.name);
    assert.deepEqual(found, row, label);
  }
}

function assertDevice(sim, id, tick, expected, label) {
  const state = success(sim.getDeviceState(id), label);
  assert.equal(state.deviceId, id, label);
  assert.equal(state.tick, tick, label);
  assertRows(state.outputs, expected, label);
}

function assertOutput(sim, tick, expected, label) {
  assertDevice(sim, "s", tick, expected, label);
  assertRows(success(sim.getSignals("O"), label), expected, label);
  for (const signal of [A, B, C, Z]) {
    const value = expected.find((row) => row.signal === signal)?.constant ?? 0;
    assert.equal(success(sim.read("O", signal), label), value, label);
    const parts = success(sim.getContributions("O", signal), label);
    assert.deepEqual(parts, value === 0 ? [] : [{ deviceId: "s", value }], label);
  }
}

function assertInputA(sim, expected, parts, label) {
  assert.equal(success(sim.read("R", A), label), expected, label);
  assertRows(success(sim.getSignals("R"), label), expected === 0 ? [] : [count(A, expected)], label);
  assert.deepEqual(success(sim.getContributions("R", A), label), parts, label);
}

async function start(input, facts, label) {
  const circuit = success(Engine.createCircuit(input, facts), label);
  const sim = success(await circuit.createSimulation(), label);
  assertOutput(sim, 0, [], label);
  return sim;
}

function done(result, tick, label) {
  const reply = success(result, label);
  assert.equal(reply.stop, "done", label);
  assert.equal(reply.completed, 1, label);
  assert.equal(reply.tick, tick, label);
}

function secondStepError(result, label) {
  const reply = success(result, label);
  assert.equal(reply.stop, "error", label);
  assert.equal(reply.completed, 0, label);
  assert.equal(reply.tick, 1, label);
  assert.equal(reply.fault.code, "unsupported-case", label);
  assert.equal(reply.fault.tick, 2, label);
}

function assertUnit(u, label) {
  assert.equal(typeof u, "number", label);
  assert.ok(u >= 0 && u < 1, label);
}

function assertDraw(call, tick, candidates, label) {
  const { tuple, u } = call;
  assert.equal(tuple.phase, "step", label);
  assert.equal(tuple.tick, tick, label);
  assert.equal(tuple.deviceId, "s", label);
  assert.equal(tuple.index, 0, label);
  assert.ok(typeof tuple.seed === "string" && tuple.seed.length > 0, label);
  assertUnit(u, label);
  assert.equal(call.candidates.length, candidates.length, label);
  for (const [i, row] of candidates.entries()) {
    assert.deepEqual(call.candidates[i].signal, row.signal, label);
    assert.equal(call.candidates[i].constant, row.constant, label);
  }
}

async function checkObserver(facts) {
  calls.length = 0;
  const input = definition(facts, [count(A, 7)], { operation: "RANDOM", interval: 1 });
  const sim = await start(input, facts, "контроль наблюдения");
  assert.equal(calls.length, 0);
  done(await sim.step(), 1, "контроль наблюдения");
  assertOutput(sim, 1, [count(A, 7)], "контроль наблюдения");
  assert.equal(markers, 1, "единственная точка наблюдения");
  assert.equal(calls.length, 1, "вызов при interval=1");
  assertDraw(calls[0], 0, [count(A, 7)], "контроль наблюдения");
  calls.length = 0;
}

test("KT-00", async () => {
  const facts = await loadFacts();
  const input = loop(facts, { operation: "COUNT", signal: Z });
  const sim = await start(input, facts, "COUNT");
  assertInputA(sim, 1, [{ deviceId: "src", value: 1 }], "t0");

  for (const [i, expected] of [2, 3, 4, 5, 6, 7].entries()) {
    const tick = i + 1;
    const label = `COUNT t${tick}`;
    const result = await sim.step();

    done(result, tick, label);
    assertInputA(sim, expected, [{ deviceId: "src", value: 1 }, { deviceId: "inc", value: tick }], label);
    assertOutput(sim, tick, [count(Z, 1)], label);
  }
});

test("KT-01", async () => {
  const facts = await loadFacts();
  await checkObserver(facts);
  const sim = await start(loop(facts, { operation: "RANDOM", interval: 3 }), facts, "interval=3");
  assert.equal(calls.length, 0);
  assertInputA(sim, 1, [{ deviceId: "src", value: 1 }], "t0");

  for (const [t, expected] of [0, 0, 3, 4, 5, 6].entries()) {
    const label = `interval=3, чтение t${t}`;
    const before = calls.length;
    const result = await sim.step();

    done(result, t + 1, label);
    assertInputA(sim, t + 2, [{ deviceId: "src", value: 1 }, { deviceId: "inc", value: t + 1 }], label);
    assertOutput(sim, t + 1, expected === 0 ? [] : [count(A, expected)], label);
    if (t === 2 || t === 5) {
      assert.equal(calls.length, before + 1, label);
      assertDraw(calls[before], t, [count(A, t + 1)], label);
    } else {
      assert.equal(calls.length, before, label);
    }
  }
  assert.equal(calls.length, 2);
  assert.equal(calls[0].tuple.seed, calls[1].tuple.seed);
});

test("KT-02", async () => {
  const facts = await loadFacts();
  for (const [label, signals, interval, draw] of [
    ["каждый шаг", [count(A, 7)], 1, true],
    ["пустая R", [], 1, false],
    ["максимальный интервал", [count(A, 7)], 4294967295, false],
  ]) {
    await checkObserver(facts);
    const input = definition(facts, signals, { operation: "RANDOM", interval });
    const sim = await start(input, facts, label);
    assert.equal(calls.length, 0, label);
    for (let t = 0; t < 3; t++) {
      const result = await sim.step();

      done(result, t + 1, label);
      assertRows(success(sim.getSignals("R"), label), signals, label);
      assertOutput(sim, t + 1, draw ? [count(A, 7)] : [], label);
      assert.equal(calls.length, draw ? t + 1 : 0, label);
      if (draw) assertDraw(calls[t], t, [count(A, 7)], label);
    }
  }
});

test("KT-03", async () => {
  const facts = await loadFacts();
  await checkObserver(facts);
  const delayed = definition(facts, [], { operation: "RANDOM", interval: 2 }, {
    id: "inc", type: "arithmetic", input: [], output: ["R"], operation: "SUM",
    leftOperand: { constant: 1 }, rightOperand: { constant: 0 }, outputSignal: A,
  });
  const first = await start(delayed, facts, "позднее появление A");
  assertInputA(first, 0, [], "пустая R на t0");
  assert.equal(calls.length, 0);
  for (const tick of [1, 2, 3]) {
    const result = await first.step();

    done(result, tick, "позднее появление A");
    assertInputA(first, 1, [{ deviceId: "inc", value: 1 }], "вход от inc");
    assertOutput(first, tick, tick === 3 ? [count(A, 1)] : [], "первый выбор");
    assert.equal(calls.length, tick === 3 ? 1 : 0);
  }
  assertDraw(calls[0], 2, [count(A, 1)], "второе непустое чтение");

  await checkObserver(facts);
  const lost = definition(facts, [count(A, 1)], { operation: "RANDOM", interval: 1 }, {
    id: "inc", type: "arithmetic", input: [], output: ["R"], operation: "SUM",
    leftOperand: { constant: -1 }, rightOperand: { constant: 0 }, outputSignal: A,
  });
  const second = await start(lost, facts, "исчезновение A");
  assertInputA(second, 1, [{ deviceId: "src", value: 1 }], "до погашения");
  assert.equal(calls.length, 0);
  const parts = [{ deviceId: "src", value: 1 }, { deviceId: "inc", value: -1 }];
  const step = await second.step();

  done(step, 1, "удержание A");
  assertInputA(second, 0, parts, "погашение");
  assertOutput(second, 1, [count(A, 1)], "удержание A");
  assert.equal(calls.length, 1);
  assertDraw(calls[0], 0, [count(A, 1)], "удержание A");

  const failed = await second.step();

  secondStepError(failed, "исчезновение A");
  assertInputA(second, 0, parts, "погашение после отказа");
  assertOutput(second, 1, [count(A, 1)], "сохранённая граница");
  assert.equal(calls.length, 1, "после исчезновения нет нового выбора");
});

test("KT-04", async () => {
  const facts = await loadFacts();
  const { randomUnit, choose } = await import("../../../src/engine/random.js");
  const tuple = { seed: "saved-seed", phase: "step", tick: 2, deviceId: "s", index: 0 };
  const first = randomUnit({ ...tuple });
  const other = randomUnit({ ...tuple, deviceId: "other" });
  const repeated = randomUnit({ ...tuple });
  assertUnit(first, "исходный кортеж");
  assertUnit(other, "чужой ID");
  assert.equal(repeated, first);

  // В каждой паре меняется ровно одно поле. Отдельные совпадения u допустимы.
  const samples = [
    { seed: "alpha", phase: "step", tick: 0, deviceId: "s", index: 0 },
    { seed: "beta", phase: "step", tick: 0, deviceId: "relay", index: 1 },
    { seed: "gamma", phase: "step", tick: 0, deviceId: "source", index: 2 },
  ];
  for (const [field, value] of [
    ["seed", "delta"], ["phase", "constructor"], ["tick", 2], ["deviceId", "other"], ["index", 3],
  ]) {
    let changed = false;
    for (const sample of samples) {
      const original = randomUnit({ ...sample });
      const varied = randomUnit({ ...sample, [field]: value });
      assertUnit(original, field);
      assertUnit(varied, field);
      if (original !== varied) changed = true;
    }
    assert.ok(changed, `randomUnit не реагирует на ${field}`);
  }

  const ordered = [count(A, 7), count(B, 4)];
  for (const [u, expected] of [[0, count(A, 7)], [0.499, count(A, 7)], [0.5, count(B, 4)], [0.999, count(B, 4)]]) {
    assert.deepEqual(choose(ordered, u), expected, `u=${u}`);
  }

  await checkObserver(facts);
  const input = definition(facts, [count(B, 4), count(A, 7)], { operation: "RANDOM", interval: 1 });
  const sim = await start(input, facts, "B перед A");
  assert.equal(calls.length, 0);
  for (let t = 0; t < 4; t++) {
    const label = `чтение t${t}`;
    const result = await sim.step();

    done(result, t + 1, label);
    assert.equal(calls.length, t + 1, label);
    const call = calls[t];
    assertDraw(call, t, [count(A, 7), count(B, 4)], label);
    assert.equal(call.tuple.seed, calls[0].tuple.seed, label);
    assert.equal(call.u, randomUnit({ ...call.tuple }), label);
    assertOutput(sim, t + 1, call.u < 0.5 ? [count(A, 7)] : [count(B, 4)], label);
  }
});

test("KT-05", async () => {
  const facts = await loadFacts();
  for (const fields of [
    { interval: 0 }, { interval: -1 }, { interval: 1.5 }, { interval: 4294967296 }, {}, { interval: "3" },
  ]) {
    const input = definition(facts, [count(A, 7)], { operation: "RANDOM", ...fields });

    const result = Engine.createCircuit(input, facts);

    rejected(result, "/devices/1/interval", JSON.stringify(fields));
  }
});

test("KT-06", async () => {
  const facts = await loadFacts();
  const input = time(facts, { gameTick: A, dayTick: B, dayLength: C });
  const sim = await start(input, facts, "все часы");
  for (const [tick, expected] of [
    [1, [count(A, 5), count(B, 1), count(C, 4)]],
    [2, [count(A, 6), count(B, 2), count(C, 4)]],
    [3, [count(A, 7), count(B, 3), count(C, 4)]],
    [4, [count(A, 8), count(C, 4)]],
  ]) {
    const result = await sim.step();

    done(result, tick, `TIME t${tick}`);
    assertOutput(sim, tick, expected, `TIME t${tick}`);
  }

  const length = await start(time(facts, { dayLength: C }), facts, "только длина дня");
  const step = await length.step();
  done(step, 1, "только длина дня");
  assertOutput(length, 1, [count(C, 4)], "только длина дня");
});

test("KT-07", async () => {
  const facts = await loadFacts();
  const missing = time(facts, { gameTick: A });
  delete missing.world;
  for (const [label, input, path] of [
    ["без world", missing, "/world"],
    ["нет каналов", time(facts, {}), "/devices/0"],
    ["повтор A", time(facts, { gameTick: A, dayTick: A }), "/devices/0/dayTick"],
    ["нулевой день", time(facts, { gameTick: A }, { origin: 5, dayLength: 0 }), "/world/dayLength"],
    ["отрицательное начало", time(facts, { gameTick: A }, { origin: -1, dayLength: 4 }), "/world/origin"],
  ]) {
    const result = Engine.createCircuit(input, facts);

    rejected(result, path, label);
  }

  const input = time(facts, { gameTick: A, dayTick: B, dayLength: C }, { origin: MAX_I32, dayLength: 1 });
  const sim = await start(input, facts, "граница i32");
  const first = await sim.step();

  done(first, 1, "граница i32");
  assertOutput(sim, 1, [count(A, MAX_I32), count(C, 1)], "до переполнения");

  const failed = await sim.step();

  secondStepError(failed, "переполнение TIME");
  assertOutput(sim, 1, [count(A, MAX_I32), count(C, 1)], "выход и вклады после отказа");
  assert.deepEqual(success(sim.getChanges(first.value.version), "дельта после отказа").channels, []);
});

test("KT-08", async () => {
  const facts = await loadFacts();
  const types = success(Engine.getCombinatorTypes(), "getCombinatorTypes");
  assert.ok(Array.isArray(types));
  for (const type of ["constant", "arithmetic", "decider", "selector"]) assert.ok(types.includes(type), type);

  const operations = success(Engine.getOperations("selector"), "getOperations");
  const schema = success(Engine.getSchema("selector"), "getSchema");
  assert.equal(schema.type, "selector");
  assert.ok(!("operation" in schema));
  assert.ok(Array.isArray(operations));
  assert.ok(Array.isArray(schema.variants));
  assert.equal(operations.length, 9);
  assert.equal(schema.variants.length, 9);
  const ports = [["id", "id"], ["input", "id[]"], ["output", "id[]"]];
  for (const [operation, fields] of [
    ["SELECT", [["sort", "ASC|DESC"], ["compare", "Cmp"], ["index", "{constant:i32}|{signal:Channel}"]]],
    ["COUNT", [["signal", "Channel"]]],
    ["RANDOM", [["interval", "pos"]]],
    ["STACK_SIZE", []],
    ["ROCKET_CAPACITY", []],
    ["QUALITY_FILTER", [["quality", "Quality|any"], ["compare", "Cmp"]]],
    ["QUALITY_TRANSFER", [["source", "{quality:Quality}|{signal:Channel}"], ["destination", "Channel"]]],
    ["QUALITY_SELECT", [["highest", "bool"]]],
    ["TIME", [["gameTick", "Channel", false], ["dayTick", "Channel", false], ["dayLength", "Channel", false]]],
  ]) {
    assert.ok(operations.includes(operation), operation);
    const variant = schema.variants.find((item) => item.operation === operation);
    assert.ok(variant, operation);
    assert.ok(Array.isArray(variant.fields), operation);
    assert.equal(variant.fields.length, ports.length + fields.length, operation);
    for (const [name, kind, required = true] of [...ports, ...fields]) {
      const field = variant.fields.find((entry) => entry.name === name);
      const label = `${operation} / ${name}`;
      assert.ok(field, label);
      assert.equal(field.kind, kind, label);
      assert.equal(field.required, required, label);
    }
  }

  const random = definition(facts, [count(A, 7)], { operation: "RANDOM", interval: 1, gameTick: B });
  const clock = time(facts, { gameTick: A, interval: 1 });
  rejected(Engine.createCircuit(random, facts), "/devices/1/gameTick", "чужое поле RANDOM");
  rejected(Engine.createCircuit(clock, facts), "/devices/0/interval", "чужое поле TIME");
});
