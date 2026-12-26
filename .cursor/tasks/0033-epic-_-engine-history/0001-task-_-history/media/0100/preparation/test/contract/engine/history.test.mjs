import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Catalog } from "../../../src/catalog/index.js";

const schemeId = "bb34e36a-19bc-49c9-b57f-22f873fe804c";

const SCENARIOS = new URL("../../fixtures/engine-events/scenarios.mjs", import.meta.url);

const EVENT_ROUTES = ["direct", "worker"];
const EVENT_MODES = ["atomic", "cooperative"];

const EV07_MESSAGE_M = Object.freeze({
  from: Object.freeze({ deviceId: "sender" }),
  to: Object.freeze({ deviceId: "receiver" }),
  sentTick: 4,
  deliveryTick: 5,
  sequence: 0,
  type: "sample",
  data: Object.freeze({ value: 10 }),
});

const MAIL_NONE = Object.freeze({ all: [], new: null, last: null });
const MAIL_EMPTY = Object.freeze({ all: [], new: null, last: EV07_MESSAGE_M });
const MAIL_FULL = Object.freeze({
  all: [EV07_MESSAGE_M],
  new: EV07_MESSAGE_M,
  last: EV07_MESSAGE_M,
});

/** Константы границ guard (таблица EF-01, 0032/0004). */
const GUARD_BOUNDARY = Object.freeze({
  73: Object.freeze({ oA: 73, oB: 100, gC: 144, count: 73, seen: 72, calls: 73, queueN: 73 }),
  74: Object.freeze({ oA: 74, oB: 100, gC: 146, count: 74, seen: 73, calls: 74, queueN: 74 }),
});

const NET_R = "R";
const NET_O = "O";
const NET_G = "G";

const GUARD_LAST_MAIL_73 = Object.freeze({
  from: Object.freeze({ deviceId: "Sender" }),
  to: Object.freeze({ deviceId: "Receiver" }),
  sentTick: 71,
  deliveryTick: 72,
  sequence: 0,
  type: "n",
  data: Object.freeze({ n: 72 }),
});

const GUARD_MAIL_73 = Object.freeze({
  from: Object.freeze({ deviceId: "Sender" }),
  to: Object.freeze({ deviceId: "Receiver" }),
  sentTick: 72,
  deliveryTick: 73,
  sequence: 0,
  type: "n",
  data: Object.freeze({ n: 73 }),
});

function virtual(letter) {
  return Object.freeze({ type: "virtual", name: `signal-${letter}`, quality: "normal" });
}

const SIG_A = virtual("A");
const SIG_B = virtual("B");
const SIG_C = virtual("C");
const X = virtual("X");
const Y = virtual("Y");
const Z = virtual("Z");

function count(signal, constant) {
  return Object.freeze({ signal, constant });
}

const STATION_MIRROR = Object.freeze([
  Object.freeze({ networkId: NET_R, signals: Object.freeze([count(SIG_A, 10)]) }),
  Object.freeze({ networkId: NET_O, signals: Object.freeze([count(SIG_A, 11)]) }),
  Object.freeze({ networkId: NET_G, signals: Object.freeze([count(SIG_C, 3)]) }),
]);

const GUARD_MIRROR_73 = Object.freeze([]);

function loop({ profile, version }) {
  return {
    schemeId,
    profile,
    version,
    networks: [
      { id: "R", color: "red" },
      { id: "G", color: "green" },
      { id: "H", color: "green" },
    ],
    devices: [
      {
        id: "X",
        type: "arithmetic",
        input: ["R"],
        output: ["R"],
        leftOperand: { signal: { ...X }, source: ["red"] },
        rightOperand: { constant: 1 },
        operation: "SUM",
        outputSignal: { ...X },
      },
      {
        id: "P",
        type: "arithmetic",
        input: ["R"],
        output: ["G"],
        leftOperand: { signal: { ...X }, source: ["red"] },
        rightOperand: { constant: 1 },
        operation: "MUL",
        outputSignal: { ...Z },
      },
      {
        id: "N",
        type: "arithmetic",
        input: ["R"],
        output: ["G"],
        leftOperand: { signal: { ...X }, source: ["red"] },
        rightOperand: { constant: -1 },
        operation: "MUL",
        outputSignal: { ...Z },
      },
      {
        id: "Y",
        type: "arithmetic",
        input: ["R"],
        output: ["H"],
        leftOperand: { signal: { ...X }, source: ["red"] },
        rightOperand: { constant: -1 },
        operation: "SUM",
        outputSignal: { ...Y },
      },
    ],
  };
}

function success(result, label = "успех") {
  assert.equal(result?.ok, true, `${label}${result?.error ? ` — ${result.error.code} ${result.error.path ?? ""}` : ""}`);
  assert.ok(result.value != null, label);
  assert.ok(!("error" in result), label);
  return result.value;
}

function failure(result, code, label = code, path) {
  assert.equal(result?.ok, false, label);
  assert.ok(!("value" in result), label);
  assert.equal(result.error.code, code, label);
  assert.equal(typeof result.error.retryable, "boolean", label);
  if (path !== undefined) assert.equal(result.error.path, path, label);
}

function rejectSuccess(result, label) {
  assert.equal(result?.ok, false, `${label}: ожидался отказ, не успех`);
}

async function loadFacts(profile = "base") {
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

function doneStep(result, completed, tick, previous) {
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

function assertLoopAt(sim, tick) {
  if (tick === 0) {
    assertChannel(sim, "R", X, 0, []);
    assertDevice(sim, "X", 0, []);
    assertChannel(sim, "G", Z, 0, []);
    assertChannel(sim, "H", Y, 0, []);
    return;
  }

  assertChannel(sim, "R", X, tick, [{ deviceId: "X", value: tick }]);
  assertDevice(sim, "X", tick, [{ signal: X, constant: tick }]);

  const zParts = tick >= 2
    ? [{ deviceId: "P", value: tick - 1 }, { deviceId: "N", value: -(tick - 1) }]
    : [];
  assertChannel(sim, "G", Z, 0, zParts);

  const yTotal = tick - 2;
  const yParts = tick === 1
    ? [{ deviceId: "Y", value: -1 }]
    : tick >= 3
      ? [{ deviceId: "Y", value: tick - 2 }]
      : [];
  assertChannel(sim, "H", Y, yTotal, yParts);

  assert.deepEqual(success(sim.getSignals("G")), []);
  for (const id of ["X", "P", "N", "Y"]) {
    assert.equal(success(sim.getDeviceState(id)).tick, tick, id);
  }
}

async function startLoopSimulation(historyLimit) {
  const { Engine, facts } = await setup();
  const circuit = success(Engine.createCircuit(loop(facts), facts));
  const options = historyLimit === undefined ? {} : { historyLimit };
  const pending = circuit.createSimulation(options);
  assert.ok(pending instanceof Promise);
  return { sim: success(await pending), circuit, facts };
}

function requireSimulationApi(sim, names) {
  for (const name of names) {
    assert.equal(typeof sim[name], "function", `Simulation.${name} отсутствует`);
  }
}

function assertHistoryTicks(sim, expected, label) {
  const ticks = success(sim.historyTicks(), label);
  assert.deepEqual(ticks, expected, label);
}

async function assertBack(sim, previous, expectedTick, label) {
  const reply = success(await sim.back(), label);
  assert.equal(reply.runId, previous.runId, label);
  assert.ok(reply.version > previous.version, label);
  assert.equal(reply.tick, expectedTick, label);
  assertLoopAt(sim, expectedTick);
  return structuredClone(reply);
}

function assertHistoryExhausted(result, label) {
  failure(result, "history-exhausted", label);
}

function assertBackReplyShape(reply, expectedTick, label) {
  assert.deepEqual(Object.keys(reply).sort(), ["runId", "tick", "version"], label);
  assert.equal(reply.tick, expectedTick, label);
  assert.match(reply.runId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, label);
  assert.ok(Number.isInteger(reply.version) && reply.version >= 0, label);
}

function assertCheckpointContract(snap, { runId, profile, version, label }) {
  assert.equal(snap.formatVersion, 1, label);
  assert.equal(snap.tick, 2, label);
  assert.equal(snap.schemeId, schemeId, label);
  assert.equal(snap.runId, runId, label);
  assert.equal(snap.profile, profile, label);
  assert.equal(snap.version, version, label);
  assert.equal(typeof snap.seed, "string", label);
  assert.ok(snap.seed.length > 0, label);
  assert.ok(snap.state != null && typeof snap.state === "object", label);
}

function tamperCheckpointTick(snap) {
  snap.tick += 10_000;
}

async function loadRunEventCase() {
  let mod;
  try {
    mod = await import(SCENARIOS.href);
  } catch (error) {
    assert.fail(
      `Нет test/fixtures/engine-events/scenarios.mjs: ${error?.message ?? error}`,
    );
  }
  assert.equal(typeof mod.runEventCase, "function", "runEventCase");
  return mod.runEventCase;
}

function requireHb00EventClient(client) {
  for (const name of ["step", "read", "getDeviceState", "observe", "traffic"]) {
    assert.equal(typeof client[name], "function", `client.${name}`);
  }
}

function requireHistoryEventClient(client) {
  for (const name of [
    "step",
    "back",
    "recall",
    "historyTicks",
    "read",
    "getDeviceState",
    "getContributions",
    "observe",
    "traffic",
    "hold",
  ]) {
    assert.equal(typeof client[name], "function", `client.${name}`);
  }
}

async function doneStepClient(stepPromise, completed, tick, previous, label) {
  const reply = success(await stepPromise, label);
  assert.equal(reply.stop, "done", label);
  assert.equal(reply.completed, completed, label);
  assert.equal(reply.tick, tick, label);
  assert.match(reply.runId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, label);
  assert.ok(Number.isSafeInteger(reply.version) && reply.version >= 0, label);
  if (previous) {
    assert.equal(reply.runId, previous.runId, label);
    assert.ok(reply.version > previous.version, label);
  }
  return structuredClone(reply);
}

function assertFaultScriptError(reply, label) {
  assert.equal(reply.stop, "error", label);
  assert.ok(reply.fault, label);
  assert.equal(reply.fault.code, "script-error", label);
  assert.equal(reply.fault.deviceId, "Guard", label);
  assert.equal(reply.fault.tick, 75, label);
  assert.equal(typeof reply.fault.source, "object", label);
}

function assertFaultScriptErrorSingleStep(reply, label) {
  assertFaultScriptError(reply, label);
  assert.equal(reply.completed, 0, label);
}

async function assertEf01Step100(client, label) {
  const reply = success(await client.step(100), label);
  assertFaultScriptError(reply, label);
  assert.equal(reply.completed, 74, label);
  assert.equal(reply.tick, 74, label);
  return reply;
}

async function assertGuardBoundaryClient(client, tick, label) {
  const row = GUARD_BOUNDARY[tick];
  assert.ok(row, `константа границы ${tick}`);
  assert.equal(success(await client.read(NET_O, SIG_A)), row.oA, `${label} O.A@${tick}`);
  assert.equal(success(await client.read(NET_O, SIG_B)), row.oB, `${label} O.B@${tick}`);
  assert.equal(success(await client.read(NET_G, SIG_C)), row.gC, `${label} G.C@${tick}`);
  const sender = success(await client.getDeviceState("Sender"), "Sender");
  assert.equal(sender.fields.box.count, row.count, `${label} count@${tick}`);
  const receiver = success(await client.getDeviceState("Receiver"), "Receiver");
  assert.equal(receiver.fields.seen, row.seen, `${label} seen@${tick}`);
  const guard = success(await client.getDeviceState("Guard"), "Guard");
  assert.equal(guard.fields.calls, row.calls, `${label} calls@${tick}`);
}

async function assertObserveFaultScriptError75(client, label) {
  const obs = await client.observe();
  assert.ok(obs.error, `${label}: observe.error`);
  assert.equal(obs.error.code, "script-error", `${label}: error.code`);
  assert.equal(obs.error.deviceId, "Guard", `${label}: error.deviceId`);
  assert.equal(obs.error.tick, 75, `${label}: error.tick`);
}

async function assertObserveNoError(client, label) {
  const obs = await client.observe();
  assert.ok(!obs.error, `${label}: ошибка снята, observe.error=${obs.error ?? "null"}`);
}

async function assertGuardQueueN(client, tick, label) {
  const row = GUARD_BOUNDARY[tick];
  const obs = await client.observe();
  assert.equal(obs.tick, tick, `${label} observe.tick`);
  const match = obs.queue.find((message) => message.data?.n === row.queueN);
  assert.ok(match, `${label}: queue n=${row.queueN}@${tick}`);
  assert.deepEqual(match.from, { deviceId: "Sender" }, `${label}: доставка from`);
  assert.deepEqual(match.to, { deviceId: "Receiver" }, `${label}: доставка to`);
  assert.equal(match.sentTick, tick - 1, `${label}: sentTick`);
  assert.equal(match.deliveryTick, tick, `${label}: deliveryTick`);
  assert.deepEqual(match.data, { n: row.queueN }, `${label}: data.n`);
}

async function readSenderRandomPair(client, label) {
  const sender = success(await client.getDeviceState("Sender"), label);
  const pair = sender.fields.randomPair;
  assert.ok(Array.isArray(pair) && pair.length === 2, `${label}: Sender.fields.randomPair`);
  return structuredClone(pair);
}

async function assertHistoryNo75Client(client, label) {
  const ticks = success(await client.historyTicks(), label);
  assert.ok(!ticks.includes(75), `${label}: тик 75 не в historyTicks`);
}

async function assertBackClient(client, previous, expectedTick, label) {
  const reply = success(await client.back(), label);
  assert.equal(reply.runId, previous.runId, label);
  assert.ok(reply.version > previous.version, label);
  assert.equal(reply.tick, expectedTick, label);
  await assertGuardBoundaryClient(client, expectedTick, label);
  return structuredClone(reply);
}

async function assertEf01AfterBackClient(client, tick, backReply, label) {
  assertBackReplyShape(backReply, tick, label);
  await assertGuardBoundaryClient(client, tick, label);
  await assertHistoryNo75Client(client, label);
}

async function assertReceiverReadings(client, expected, label) {
  const receiver = success(await client.getDeviceState("receiver"), label);
  const readings = receiver.fields.readings;
  assert.ok(Array.isArray(readings), `${label}: readings`);
  assert.equal(readings.length, 2, `${label}: две тройки readings`);
  for (let i = 0; i < 2; i++) {
    const tripleLabel = `${label}: тройка readings[${i}]`;
    assert.deepEqual(readings[i].all, expected.all, `${tripleLabel}.all`);
    assert.deepEqual(readings[i].new, expected.new, `${tripleLabel}.new`);
    assert.deepEqual(readings[i].last, expected.last, `${tripleLabel}.last`);
  }
}

async function assertStationNetworks(client, label) {
  assert.equal(success(await client.read(NET_R, SIG_A)), 10, `${label} R.A`);
  assert.equal(success(await client.read(NET_O, SIG_A)), 11, `${label} O.A`);
  assert.equal(success(await client.read(NET_G, SIG_C)), 3, `${label} G.C`);
}

async function assertStationHistoryClient(client, previous, expectedTick, reply, label) {
  assert.equal(reply.runId, previous.runId, label);
  assert.ok(reply.version > previous.version, label);
  assert.equal(reply.tick, expectedTick, label);
  await assertStationNetworks(client, label);
  return structuredClone(reply);
}

function requireTraffic(traffic, label) {
  assert.ok(Array.isArray(traffic), `${label}: traffic`);
  return traffic;
}

function lastOp(traffic, op, label) {
  const entries = requireTraffic(traffic, label);
  const found = [...entries].reverse().find((entry) => entry.op === op);
  assert.ok(found, `${label}: нет ${op}`);
  return found;
}

function evaluatesAfterLastOp(traffic, op, label) {
  const entries = requireTraffic(traffic, label);
  const lastIdx = entries.map((entry, index) => [entry, index])
    .filter(([entry]) => entry.op === op)
    .at(-1)?.[1];
  assert.notEqual(lastIdx, undefined, `${label}: нет ${op}`);
  return entries.slice(lastIdx + 1).filter((entry) => entry.op === "evaluate");
}

function assertSignals(actual, expected, label) {
  assert.ok(Array.isArray(actual), `${label}: signals`);
  assert.equal(actual.length, expected.length, `${label}: число сигналов`);
  for (const item of expected) {
    const found = actual.find((row) => row?.signal?.name === item.signal.name);
    assert.ok(found, `${label}: ${item.signal.name}`);
    assert.equal(found.constant, item.constant, `${label}: ${item.signal.name}`);
    assert.equal(found.signal.type, item.signal.type, `${label}: тип ${item.signal.name}`);
  }
}

function assertFullMirror(networks, expectedTables, label) {
  assert.ok(Array.isArray(networks), `${label}: args[1].networks`);
  assert.deepEqual(
    [...networks.map((row) => row?.networkId)].sort(),
    [...expectedTables.map((row) => row.networkId)].sort(),
    `${label}: закреплённые сети`,
  );
  for (const table of expectedTables) {
    const matches = networks.filter((row) => row?.networkId === table.networkId);
    assert.equal(matches.length, 1, `${label}: сеть ${table.networkId}`);
    assertSignals(matches[0].signals, table.signals, `${label} ${table.networkId}`);
  }
}

function assertEvaluatePayload(ev, { mirror, inbox }, label) {
  assert.equal(ev.op, "evaluate", label);
  assert.ok(Array.isArray(ev.args), `${label}: evaluate.args`);
  const inputs = ev.args[1];
  assert.ok(inputs && typeof inputs === "object", label);
  assert.ok(Array.isArray(inputs.networks), `${label}: args[1].networks`);
  assert.ok(Array.isArray(inputs.inbox), `${label}: args[1].inbox`);
  if (mirror) {
    assertFullMirror(inputs.networks, mirror, label);
  }
  if (inbox === "hasM") {
    assert.deepEqual(inputs.inbox, [EV07_MESSAGE_M], `${label}: inbox содержит M`);
  }
  if (inbox === "hasN73") {
    assert.deepEqual(inputs.inbox, [GUARD_MAIL_73], `${label}: inbox содержит n=73`);
  }
  if (inbox === "empty" || inbox === "noNewDelivery") {
    assert.deepEqual(inputs.inbox, [], `${label}: нет новой доставки`);
  }
}

function assertRestoreInbox(restore, expected, label) {
  assert.equal(restore.op, "restore", label);
  assert.ok(Array.isArray(restore.args), `${label}: restore.args`);
  assert.equal(restore.args[2], null, `${label}: args[2] наблюдения null`);
  assert.ok(Array.isArray(restore.args[3]), `${label}: restore.args[3]`);
  assert.deepEqual(restore.args[3], expected, `${label}: restore.args[3]`);
}

async function assertBackMustNotSucceed(client, label) {
  const back = await client.back();
  if (back?.ok === true) {
    assert.fail(`${label}: любой успех back при lost — провал проверки`);
  }
}

async function assertRecallMustNotSucceed(client, label) {
  const recall = await client.recall(0);
  if (recall?.ok === true) {
    assert.fail(`${label}: любой успех recall при lost — провал проверки`);
  }
}

async function waitUntilLost(client, label, timeoutMs = 5000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const obs = await client.observe();
    if (obs.lost) return obs;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(`${label}: lost не наступил за ${timeoutMs} мс`);
}

async function exerciseHb00Guard(t, runEventCase, route, mode) {
  await runEventCase(
    t,
    { route, mode, profile: "base", scenario: "guard", fault: true },
    async (client) => {
      requireHb00EventClient(client);
      const reply = await assertEf01Step100(client, `HB-00 ${route}/${mode}`);
      await assertGuardBoundaryClient(client, 74, `HB-00 ${route}/${mode}`);
      assert.equal(reply.completed, 74);
    },
  );
}

async function exerciseHb06(t, runEventCase, route, mode) {
  await runEventCase(
    t,
    { route, mode, profile: "base", scenario: "guard", fault: true },
    async (client) => {
      requireHistoryEventClient(client);
      const tag = `HB-06 ${route}/${mode}`;
      const faultReply = await assertEf01Step100(client, tag);
      await assertGuardBoundaryClient(client, 74, tag);
      await assertHistoryNo75Client(client, tag);
      await assertObserveFaultScriptError75(client, `${tag} после step(100)`);

      const firstBack = await assertBackClient(client, faultReply, 74, `${tag} первый Back`);
      await assertObserveNoError(client, `${tag} после первого Back`);
      await assertEf01AfterBackClient(client, 74, firstBack, `${tag} после первого Back`);

      const secondBack = await assertBackClient(client, firstBack, 73, `${tag} второй Back`);
      await assertObserveNoError(client, `${tag} после второго Back`);
      await assertEf01AfterBackClient(client, 73, secondBack, `${tag} после второго Back`);
    },
  );

  await runEventCase(
    t,
    { route, mode, profile: "base", scenario: "guard", fault: true },
    async (client) => {
      const tag = `HB-06 отдельный прогон ${route}/${mode}`;
      const r0 = await assertEf01Step100(client, tag);
      await assertBackClient(client, r0, 74, `${tag} первый Back`);
      const stepAgain = success(await client.step(), tag);
      assertFaultScriptErrorSingleStep(stepAgain, `${tag}: step без второго Back`);
      assert.equal(stepAgain.tick, 74, tag);
    },
  );
}

async function exerciseHb07Guard(t, runEventCase, route, mode) {
  const tag = `HB-07 guard ${route}/${mode}`;
  await runEventCase(
    t,
    { route, mode, profile: "base", scenario: "guard", fault: true },
    async (client) => {
      requireHistoryEventClient(client);
      const faultReply = await assertEf01Step100(client, tag);
      await assertGuardBoundaryClient(client, 74, tag);
      const firstRandom = await readSenderRandomPair(client, tag);

      const afterFirstBack = await assertBackClient(client, faultReply, 74, `${tag} первый Back`);
      const afterSecondBack = await assertBackClient(client, afterFirstBack, 73, `${tag} второй Back`);
      await assertGuardBoundaryClient(client, 73, `${tag} граница 73 после Back`);

      const trafficAfterBack = await client.traffic();
      assertRestoreInbox(
        lastOp(trafficAfterBack, "restore", `${tag} restore после Back на 73`),
        [GUARD_LAST_MAIL_73],
        `${tag} restore.args[3] на границе 73`,
      );

      const ok74 = success(await client.step(), tag);
      assert.equal(ok74.stop, "done");
      assert.equal(ok74.completed, 1);
      assert.equal(ok74.tick, 74);
      await assertGuardBoundaryClient(client, 74, tag);
      assert.deepEqual(await readSenderRandomPair(client, tag), firstRandom, `${tag}: random replay`);

      const trafficAfter74 = await client.traffic();
      const afterRestore = evaluatesAfterLastOp(trafficAfter74, "restore", `${tag} evaluate после restore`);
      assert.ok(afterRestore.length >= 1, `${tag}: первый evaluate после restore`);
      assertEvaluatePayload(
        afterRestore[0],
        { mirror: GUARD_MIRROR_73, inbox: "hasN73" },
        `${tag} первый evaluate после restore — полное зеркало`,
      );

      const fail75 = success(await client.step(), tag);
      assertFaultScriptErrorSingleStep(fail75, tag);
      assert.equal(fail75.tick, 74);

      await assertGuardQueueN(client, 74, tag);
    },
  );
}

async function exerciseHb07Station(t, runEventCase, route, mode) {
  const tag = `HB-07 station ${route}/${mode}`;
  await runEventCase(
    t,
    { route, mode, profile: "base", scenario: "station" },
    async (client) => {
      requireHistoryEventClient(client);
      let previous;
      for (let i = 0; i < 7; i++) {
        previous = await doneStepClient(client.step(), 1, i + 1, previous, `${tag} step ${i + 1}`);
      }
      assert.equal(success(await client.getDeviceState("receiver")).tick, 7);
      await assertStationNetworks(client, `${tag} граница 7`);

      const back6 = success(await client.back(), `${tag} back 7→6`);
      await assertStationHistoryClient(client, previous, 6, back6, `${tag} back 7→6`);
      await assertReceiverReadings(client, MAIL_FULL, `${tag}: граница 6 после back с 7`);
      assertRestoreInbox(
        lastOp(await client.traffic(), "restore", `${tag} restore после back 7→6`),
        [EV07_MESSAGE_M],
        `${tag} restore.args[3] после back на 6`,
      );

      const to7 = await doneStepClient(client.step(), 1, 7, back6, `${tag} 6→7`);
      assert.equal(to7.tick, 7);
      await assertReceiverReadings(client, MAIL_EMPTY, `${tag}: граница 7 после шага с 6`);
      const afterBackRestore = evaluatesAfterLastOp(
        await client.traffic(),
        "restore",
        `${tag} evaluate после back`,
      );
      assert.equal(afterBackRestore.length, 1, `${tag}: один evaluate после back 7→6`);
      assertEvaluatePayload(
        afterBackRestore[0],
        { mirror: STATION_MIRROR, inbox: "noNewDelivery" },
        `${tag} первый evaluate после back — полное зеркало`,
      );

      const recall5 = success(await client.recall(5), `${tag} recall(5)`);
      await assertStationHistoryClient(client, to7, 5, recall5, `${tag} recall(5)`);
      assert.equal(success(await client.getDeviceState("receiver")).tick, 5);
      await assertReceiverReadings(client, MAIL_NONE, `${tag}: граница 5 после recall(5)`);
      assertRestoreInbox(
        lastOp(await client.traffic(), "restore", `${tag} restore после recall(5)`),
        [],
        `${tag} restore.args[3] после recall(5)`,
      );

      const at6 = await doneStepClient(client.step(), 1, 6, recall5, `${tag} 5→6`);
      await assertReceiverReadings(client, MAIL_FULL, `${tag}: граница 6 после шага с 5`);

      const trafficAfter6 = await client.traffic();
      const afterRestoreAt6 = evaluatesAfterLastOp(trafficAfter6, "restore", `${tag} evaluate после recall`);
      assert.equal(afterRestoreAt6.length, 1, `${tag}: один evaluate после шага 5→6`);
      assertEvaluatePayload(
        afterRestoreAt6[0],
        { mirror: STATION_MIRROR, inbox: "hasM" },
        `${tag} первый evaluate после restore`,
      );

      await doneStepClient(client.step(), 1, 7, at6, `${tag} 6→7`);

      const trafficAfter7 = await client.traffic();
      const afterRestoreAt7 = evaluatesAfterLastOp(trafficAfter7, "restore", `${tag} второй evaluate`);
      assert.equal(afterRestoreAt7.length, 2, `${tag}: два evaluate после шага 6→7`);
      assertEvaluatePayload(
        afterRestoreAt7[1],
        { inbox: "noNewDelivery" },
        `${tag} второй evaluate после restore`,
      );
      assert.equal(success(await client.getDeviceState("receiver")).tick, 7);
      await assertReceiverReadings(client, MAIL_EMPTY, `${tag}: граница 7 после шага 6→7`);
    },
  );
}

async function exerciseHb08Busy(t, runEventCase, route, mode) {
  const tag = `HB-08 busy ${route}/${mode}`;
  await runEventCase(
    t,
    { route, mode, profile: "base", scenario: "guard", fault: false },
    async (client) => {
      requireHistoryEventClient(client);
      const at = await doneStepClient(client.step(), 1, 1, undefined, tag);
      const hold = await client.hold("evaluate");
      const stepPromise = client.step(1);
      await hold.captured;
      try {
        failure(await client.back(), "busy", `${tag}: back`);
        failure(await client.recall(at.tick), "busy", `${tag}: recall`);
      } finally {
        await hold.release();
      }
      await doneStepClient(stepPromise, 1, 2, at, `${tag}: завершение шага`);
    },
  );
}

async function exerciseHb08LostCommit(t, runEventCase, route, mode) {
  const tag = `HB-08 lost commit ${route}/${mode}`;
  await runEventCase(
    t,
    { route, mode, profile: "base", scenario: "guard", fault: false },
    async (client) => {
      requireHistoryEventClient(client);
      const frozen = await doneStepClient(client.step(), 1, 1, undefined, tag);
      const hold = await client.hold("commit");
      const stepPromise = client.step(1);
      try {
        await hold.captured;
        await waitUntilLost(client, tag);
        failure(await stepPromise, "outcome-unknown", `${tag}: удержанный шаг с commit`);
        await assertBackMustNotSucceed(client, tag);
        await assertRecallMustNotSucceed(client, tag);
        failure(await client.step(), "not-ready", `${tag}: следующий step после lost`);
        const obs = await client.observe();
        assert.equal(obs.tick, frozen.tick, `${tag}: прогон не продвинулся`);
      } finally {
        await hold.release();
      }
    },
  );
}

async function exerciseHb08LostRestore(t, runEventCase, route, mode) {
  const tag = `HB-08 lost restore ${route}/${mode}`;
  await runEventCase(
    t,
    { route, mode, profile: "base", scenario: "guard", fault: false },
    async (client) => {
      requireHistoryEventClient(client);
      const frozen = await doneStepClient(client.step(2), 2, 2, undefined, tag);
      const hold = await client.hold("restore");
      const backPromise = client.back();
      try {
        await hold.captured;
        await waitUntilLost(client, tag);
        rejectSuccess(await backPromise, `${tag}: удержанный back`);
        await assertBackMustNotSucceed(client, tag);
        await assertRecallMustNotSucceed(client, tag);
        failure(await client.step(), "not-ready", `${tag}: step после lost`);
        const obs = await client.observe();
        assert.equal(obs.tick, frozen.tick, `${tag}: прогон не продвинулся`);
      } finally {
        await hold.release();
      }
    },
  );
}

async function forEachEventVariant(t, runEventCase, exercise) {
  for (const route of EVENT_ROUTES) {
    for (const mode of EVENT_MODES) {
      await exercise(t, runEventCase, route, mode);
    }
  }
}

test("HB-00", async (t) => {
  const { sim } = await startLoopSimulation();
  assertLoopAt(sim, 0);
  const first = doneStep(await sim.step(), 1, 1);
  const second = doneStep(await sim.step(), 1, 2, first);
  doneStep(await sim.step(), 1, 3, second);
  assertLoopAt(sim, 3);

  const runEventCase = await loadRunEventCase();
  await forEachEventVariant(t, runEventCase, exerciseHb00Guard);
});

test("HB-01", async () => {
  const { sim } = await startLoopSimulation(1);
  requireSimulationApi(sim, ["historyTicks", "back"]);
  const first = doneStep(await sim.step(), 1, 1);
  const second = doneStep(await sim.step(), 1, 2, first);
  const third = doneStep(await sim.step(), 1, 3, second);
  assertLoopAt(sim, 3);

  assertHistoryTicks(sim, [2, 3], "после трёх шагов");
  const afterFirst = await assertBack(sim, third, 2, "первый Back");
  assertHistoryTicks(sim, [2], "после первого Back");

  const refused = await sim.back();
  assertHistoryExhausted(refused, "второй Back");
  assertHistoryTicks(sim, [2], "список после отказа");
  assertLoopAt(sim, 2);
  const versionAfterRefusal = success(await sim.getChanges(afterFirst.version)).version;
  assert.equal(versionAfterRefusal, afterFirst.version, "версия без роста при history-exhausted");
});

test("HB-02", async () => {
  for (const limit of [100, undefined]) {
    const label = limit === undefined ? "лимит по умолчанию" : "явный лимит 100";
    const { sim } = await startLoopSimulation(limit);
    requireSimulationApi(sim, ["historyTicks", "back"]);
    const at101 = doneStep(await sim.step(101), 101, 101);
    assertLoopAt(sim, 101);

    const ticks = success(sim.historyTicks(), label);
    assert.equal(ticks.length, 101, label);
    for (let i = 1; i <= 101; i++) {
      assert.equal(ticks[i - 1], i, `${label} — непрерывность ${i}`);
    }

    let previous = { runId: at101.runId, version: at101.version };
    for (let n = 0; n < 100; n++) {
      const expectedTick = 101 - n - 1;
      previous = await assertBack(sim, previous, expectedTick, `${label} — Back ${n + 1}`);
    }
    assertLoopAt(sim, 1);

    const snapshotVersion = previous.version;
    const exhausted = await sim.back();
    assertHistoryExhausted(exhausted, `${label} — 101-й Back`);
    assertLoopAt(sim, 1);
    assertHistoryTicks(sim, [1], `${label} — история после отказа`);
    const versionStill = success(await sim.getChanges(snapshotVersion)).version;
    assert.equal(versionStill, snapshotVersion, `${label} — версия без сдвига`);
  }
});

test("HB-03", async () => {
  const { Engine, facts } = await setup();
  const circuit = success(Engine.createCircuit(loop(facts), facts));

  for (const [limit, path] of [
    [0, "/historyLimit"],
    [-1, "/historyLimit"],
    [1.5, "/historyLimit"],
  ]) {
    const refused = await circuit.createSimulation({ historyLimit: limit });
    failure(refused, "invalid-input", `historyLimit=${limit}`, path);
  }

  const { sim } = await startLoopSimulation(3);
  requireSimulationApi(sim, ["historyTicks"]);
  for (let i = 0; i < 5; i++) {
    await sim.step();
  }
  assertLoopAt(sim, 5);
  assertHistoryTicks(sim, [2, 3, 4, 5], "пять шагов при глубине 3");

  const { sim: probe } = await startLoopSimulation(3);
  for (let i = 0; i < 5; i++) await probe.step();
  const baseline = success(probe.historyTicks());

  const { Engine: E2, facts: f2 } = await setup();
  const broken = success(E2.createCircuit(loop(f2), f2));
  failure(await broken.createSimulation({ historyLimit: -1 }), "invalid-input", "чужой прогон");

  assert.deepEqual(success(probe.historyTicks()), baseline, "чужой отказ не очищает историю");
  assertLoopAt(probe, 5);
});

test("HB-04", async () => {
  const { sim, facts } = await startLoopSimulation(5);
  requireSimulationApi(sim, ["historyTicks", "historySnapshot", "back"]);
  let previous;
  for (let i = 0; i < 4; i++) {
    previous = doneStep(await sim.step(), 1, i + 1, previous);
    if (i === 1) assertLoopAt(sim, 2);
  }
  assertLoopAt(sim, 4);
  const listBefore = success(sim.historyTicks());
  const versionBefore = previous.version;
  const runId = previous.runId;

  const snapReturned = success(sim.historySnapshot(2));
  const untouched = structuredClone(snapReturned);
  assertCheckpointContract(snapReturned, {
    runId,
    profile: facts.profile,
    version: facts.version,
    label: "первый historySnapshot(2)",
  });
  try {
    tamperCheckpointTick(snapReturned);
  } catch {
    // Замороженный Checkpoint: отказ мутации tick — допустимая неизменяемость.
  }
  const snapAgain = success(sim.historySnapshot(2));
  assertCheckpointContract(snapAgain, {
    runId,
    profile: facts.profile,
    version: facts.version,
    label: "повторный historySnapshot(2)",
  });
  assert.deepEqual(snapAgain, untouched, "повторное чтение границы 2");

  assertLoopAt(sim, 4);
  assert.deepEqual(success(sim.historyTicks()), listBefore);
  assert.equal(success(sim.getChanges(versionBefore)).version, versionBefore, "версия после снимков");
  assert.equal(success(sim.getChanges(versionBefore)).tick, 4);

  assertHistoryExhausted(await sim.historySnapshot(5), "граница 5 отсутствует");
});

test("HB-05", async () => {
  const { sim } = await startLoopSimulation(5);
  requireSimulationApi(sim, ["historyTicks", "recall", "step"]);
  let previous;
  for (let i = 0; i < 4; i++) {
    previous = doneStep(await sim.step(), 1, i + 1, previous);
  }
  assertLoopAt(sim, 4);

  const at4 = structuredClone(previous);
  const recall2 = success(await sim.recall(2));
  assert.equal(recall2.runId, at4.runId);
  assert.ok(recall2.version > at4.version);
  assert.equal(recall2.tick, 2);
  assertHistoryTicks(sim, [0, 1, 2], "после recall(2)");
  assertLoopAt(sim, 2);

  assertHistoryExhausted(await sim.recall(4), "recall(4) после отброшенного будущего");
  assertLoopAt(sim, 2);
  assertHistoryTicks(sim, [0, 1, 2], "будущее 4 недоступно");

  const stepped = doneStep(await sim.step(), 1, 3, recall2);
  assertLoopAt(sim, 3);
  assert.ok(stepped.version > recall2.version);
  assert.ok(!success(sim.historyTicks()).includes(4), "ветвь без старого тика 4");
});

test("HB-06", async (t) => {
  const runEventCase = await loadRunEventCase();
  await forEachEventVariant(t, runEventCase, exerciseHb06);
});

test("HB-07", async (t) => {
  const runEventCase = await loadRunEventCase();
  await forEachEventVariant(t, runEventCase, async (t2, rec, route, mode) => {
    await exerciseHb07Guard(t2, rec, route, mode);
    await exerciseHb07Station(t2, rec, route, mode);
  });
});

test("HB-08", async (t) => {
  const runEventCase = await loadRunEventCase();
  await forEachEventVariant(t, runEventCase, exerciseHb08Busy);
  await forEachEventVariant(t, runEventCase, exerciseHb08LostCommit);
  await forEachEventVariant(t, runEventCase, exerciseHb08LostRestore);
});