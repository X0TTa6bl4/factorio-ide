import assert from "node:assert/strict";
import { randomUnit } from "../../../src/engine/random.js";
import { GUARD_BOUNDARIES, GUARD_IDS, SIGNAL_B } from "./guard.mjs";
import { SIGNAL_A, SIGNAL_C } from "./station.mjs";

export function value(result, label) {
  assert.equal(result?.ok, true, label + " " + JSON.stringify(result));
  return result.value;
}

export function decision(result, tick, completed, stop, runId, expectedFault) {
  const actual = value(result, "решение шага");
  assert.deepEqual([actual.runId, actual.tick, actual.version, actual.completed, actual.stop],
    [runId, tick, tick, completed, stop], "результат относится к точной принятой границе");
  if (expectedFault) {
    const keys = { retryable: false, tick: tick + 1, ...expectedFault };
    assert.deepEqual(Object.fromEntries(Object.keys(keys).map((key) => [key, actual.fault?.[key]])), keys,
      "Fault принятого шага");
  } else {
    assert.equal(actual.fault, undefined, "решение без Fault");
  }
}

export function failure(result, code) {
  assert.deepEqual([result?.ok, result?.error?.code, result?.error?.retryable],
    [false, code, false], "внешний отказ " + code);
}

export function expectedQueue(tick) {
  if (!tick) return [];
  return [{
    from: { deviceId: "Sender" }, to: { deviceId: "Receiver" }, sentTick: tick - 1, deliveryTick: tick,
    sequence: 0, type: "n", data: { n: tick },
  }];
}

function expected(tick) {
  return GUARD_BOUNDARIES[tick] ?? {
    a: tick, b: 0, c: Math.max(0, (tick - 1) * 2), count: tick, calls: tick, seen: Math.max(0, tick - 1),
  };
}

export function assertBoundary(actual, tick) {
  const { a, b, c, count, calls, seen } = expected(tick);
  assert.deepEqual([actual.tick, actual.version], [tick, tick], "тик и версия владельца");
  assert.deepEqual([actual.a, actual.b, actual.c], [a, b, c], "суммы O.A, O.B и G.C");
  assert.deepEqual([actual.count, actual.calls, actual.seen], [count, calls, seen], "поля принятой границы");
  assert.deepEqual(actual.queue, expectedQueue(tick), "очередь принятой границы");
  const parts = (deviceId, value) => value ? [{ deviceId, value }] : [];
  assert.deepEqual(actual.aParts, parts("Sender", a), "вклад Sender в A");
  assert.deepEqual(actual.bParts, parts("Sender", b), "вклад Sender в B");
  assert.deepEqual(actual.cParts, parts("copy", c), "вклад copy в C");
  if (!tick) assert.equal(actual.randomPair, undefined, "конструктор не выполняет main");
  else {
    assert.equal(typeof actual.seed, "string", "seed принятого прогона");
    assert.deepEqual(actual.randomPair, [0, 1].map((index) =>
      randomUnit({ seed: actual.seed, phase: "step", tick: tick - 1, deviceId: "Sender", index })),
    "две последовательные дроби");
  }
}

export function assertSameBoundary(after, before) {
  assert.deepEqual(after, before, "сети, поля, вложенное состояние, random, версия и почта сохраняются вместе");
}

export async function observePublic(client, version, seed) {
  const owner = await client.observe(version);
  const [sender, receiver, guard] = await Promise.all(GUARD_IDS.map(async (id) =>
    value(await client.getDeviceState(id), "публичные поля " + id)));
  const channels = [["O", SIGNAL_A], ["O", SIGNAL_B], ["G", SIGNAL_C]];
  const totals = await Promise.all(channels.map(async ([net, signal]) => value(await client.read(net, signal), net)));
  const parts = await Promise.all(channels.map(async ([net, signal]) =>
    value(await client.getContributions(net, signal), net + " вклады")));
  assert.deepEqual([sender.tick, receiver.tick, guard.tick], [version, version, version], "общая граница полей");
  assert.equal(owner.version, version);
  return {
    runId: owner.runId, tick: owner.tick, version: owner.version, queue: owner.queue, seed,
    a: totals[0], b: totals[1], c: totals[2], aParts: parts[0], bParts: parts[1], cParts: parts[2],
    count: sender.fields.box.count, randomPair: sender.fields.randomPair, seen: receiver.fields.seen, calls: guard.fields.calls,
  };
}

function channelTotal(rows, signal) {
  return rows.find(({ signal: key }) => key.name === signal.name)?.constant ?? 0;
}

export function assertPublication(row, tick, runId, seed) {
  assert.deepEqual([row.runId, row.seed], [runId, seed]);
  const [sender, receiver, guard] = row.states;
  assert.deepEqual(row.states.map(({ deviceId, tick }) => [deviceId, tick]), GUARD_IDS.map((id) => [id, tick]));
  const [a, b, c] = [
    channelTotal(row.totals[0], SIGNAL_A), channelTotal(row.totals[0], SIGNAL_B), channelTotal(row.totals[1], SIGNAL_C),
  ];
  const parts = (deviceId, output) => output ? [{ deviceId, value: output }] : [];
  assertBoundary({
    ...row, a, b, c, aParts: parts("Sender", channelTotal(sender.outputs, SIGNAL_A)),
    bParts: parts("Sender", channelTotal(sender.outputs, SIGNAL_B)),
    cParts: row.cParts, count: sender.fields.box.count, randomPair: sender.fields.randomPair,
    seen: receiver.fields.seen, calls: guard.fields.calls,
  }, tick);
}

export function exchange(packet, reply) {
  for (const key of ["projectId", "sessionId", "protocol", "epoch", "lane", "generation", "seq", "requestId", "op"]) {
    assert.equal(reply[key], packet[key], "связь Header " + key);
  }
}

export function assertTraffic(actual, expected) {
  assert.deepEqual(actual.map(({ op }) => op), expected, "порядок и количество операций");
}

export function assertDiscard(operations, turn) {
  assertTraffic(operations, ["evaluate", "discard"]);
  assert.deepEqual(operations.map(({ payload }) => payload.turn), [turn, turn], "отзывается исходный Turn");
}

export function assertGuestProposal(result, tick) {
  const trusted = value(result, "реальный ответ EventWorker");
  const ids = tick === 1 ? ["Sender", "Guard"] : GUARD_IDS;
  assert.deepEqual(trusted.changes.map(({ state }) => state.deviceId), ids, "состояния, изменившиеся у гостя");
  const [sender, receiver, guard] = GUARD_IDS.map((id) => trusted.changes.find(({ state }) => state.deviceId === id));
  assert.deepEqual([sender.state.fields.box.count, guard.state.fields.calls], [tick, tick], "поля предложения EventWorker");
  if (tick !== 1) assert.equal(receiver.state.fields.seen, tick - 1, "доставленный Receiver номер");
  assert.deepEqual(sender.messages, expectedQueue(tick), "сообщение предложения EventWorker");
  return sender.state.fields.randomPair;
}

export function assertNoChanges(result, tick, runId) {
  const published = value(result, "последняя граница");
  assert.deepEqual(published, { runId, base: tick, version: tick, tick, channels: [] }, "после отказа нет дельты");
}
