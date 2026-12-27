import assert from "node:assert/strict";
import { SIGNAL_A, SIGNAL_C } from "./station.mjs";

function expectCalls(outcome, prepare, evaluates) {
  assert.ok(["direct", "worker"].includes(outcome.route), "маршрут наблюдения тел");
  const records = (op) => outcome.traffic.filter((packet) => packet.op === op).map(({ calls }) => calls);
  assert.deepEqual(records("prepare"), [prepare]);
  assert.deepEqual(records("evaluate"), evaluates);
}

export function expectEv01(outcome) {
  assert.deepEqual(outcome.t0, { rA: 10, cG: 3, oA: 0, n: 0, seen: 0 });
  assert.deepEqual([outcome.t1.oA, outcome.t1.n, outcome.t1.seen], [11, 1, 0]);
  assert.deepEqual([outcome.t2.oA, outcome.t2.n, outcome.t2.seen], [11, 2, 11]);
  assert.deepEqual(outcome.parts, [{ deviceId: "sender", value: 11 }]);
  assert.deepEqual(outcome.traffic.map(({ op, accepted }) => [op, accepted]),
    ["prepare", "evaluate", "commit", "evaluate", "commit"].map((op) => [op, true]));
  expectCalls(outcome, ["init_sender", "init_receiver"], [
    ["main_sender", "main_receiver"], ["main_sender", "main_receiver"],
  ]);
}

export function expectEv02(outcome, variant) {
  if (variant === "super-plus") assert.equal(outcome.child, 6);
  else if (variant === "abstract") {
    assert.equal(outcome.parent, "unknown-id");
    assert.equal(outcome.child, 5);
  }
  else {
    assert.equal(outcome.parent, 2);
    assert.equal(outcome.child, 5);
  }
  if (variant === "abstract") expectCalls(outcome, ["init_child", "init_parent"], [["main_child", "main_parent"]]);
  else expectCalls(outcome, ["init_parent", "init_child", "init_parent"],
    [["main_parent", "main_child", "main_parent"]]);
}

export function expectEv03(outcome, variant) {
  if (variant === "forbidden-peer-write") {
    expectDiscarded(outcome, "forbidden-operation");
    return;
  }
  assert.deepEqual(outcome.pairs, [[1, 0], [2, 1], [3, 2]]);
  const order = variant === "reverse" ? ["receiver", "sender"] : ["sender", "receiver"];
  expectCalls(outcome, order.map((id) => "init_" + id),
    Array.from({ length: 3 }, () => order.map((id) => "main_" + id)));
}

export function expectEv04(outcome) {
  assert.deepEqual(outcome.oValues, [150, 150, 150, 50, 50]);
  assert.deepEqual(outcome.receiver, [0, 150, 150, 150, 50]);
  assert.deepEqual(outcome.parts, [150, 150, 150, 50, 50].map((value) => [{ deviceId: "sender", value }]));
}

export function expectEv05(outcome) {
  assert.deepEqual(outcome.first, [207, 1, 4]);
  assert.deepEqual(outcome.second, [7, 1, 0]);
  assert.equal(outcome.cBeforeStep2, 4);
  assert.deepEqual(outcome.third, [0, 1, 0]);
}

export function expectEv06(outcome, variant) {
  if (variant === "clear-signal") {
    expectDiscarded(outcome, "invalid-input");
    return;
  }
  const a1 = outcome.after1;
  assert.equal(a1.oA, 8);
  assert.equal(a1.oB, 9);
  assert.equal(a1.gA, 8);
  assert.deepEqual(a1.parts, [{ deviceId: "anchor", value: 3 }, { deviceId: "sender", value: 5 }]);
  const a2 = outcome.after2;
  assert.equal(a2.oA, 3);
  assert.equal(a2.oB, 0);
  assert.equal(a2.gA, 8);
  assert.equal(a2.gC, 3);
  assert.deepEqual(a2.parts, [{ deviceId: "anchor", value: 3 }]);
  assert.deepEqual(a2.partsB, []);
}

/** Сообщение M по постановке EV-07 (доставка на читаемом t=5). */
export function ev07MessageM() {
  return {
    from: { deviceId: "sender" },
    to: { deviceId: "receiver" },
    sentTick: 4,
    deliveryTick: 5,
    sequence: 0,
    type: "sample",
    data: { value: 10 },
  };
}

export function ev07EmptyMailTriple() {
  return { all: [], new: null, last: null };
}

function assertEv07MailTriple(triple, { all, new: newly, last }) {
  assert.deepEqual(triple.all, all);
  assert.deepEqual(triple.new, newly);
  assert.deepEqual(triple.last, last);
}

function assertEv07BothReadings(row, first, second) {
  assert.equal(row.length, 2, "два независимых чтения в одном main");
  assertEv07MailTriple(row[0], first);
  assertEv07MailTriple(row[1], second);
}

export function expectEv07(outcome) {
  const M = ev07MessageM();
  const atDelivery = { all: [M], new: M, last: M };
  const afterDelivery = { all: [], new: null, last: M };
  const empty = ev07EmptyMailTriple();
  const readings = outcome.readings;
  assert.equal(readings.length, 7, "семь читаемых границ после шагов 1…7");
  for (let readable = 0; readable < 5; readable++) {
    assertEv07BothReadings(readings[readable], empty, empty);
  }
  assertEv07BothReadings(readings[5], atDelivery, atDelivery);
  assertEv07BothReadings(readings[6], afterDelivery, afterDelivery);
  const { boundaries, inbox } = outcome;
  assert.equal(boundaries.length, 8);
  const { runId } = boundaries[0];
  assert.ok(runId, "идентичность прогона");
  for (const [tick, boundary] of boundaries.entries()) {
    assert.deepEqual(boundary, { tick, version: tick, runId, queue: tick === 5 ? [M] : [],
      error: null, lost: false }, "принятая граница " + tick);
  }
  assert.deepEqual(inbox, Array.from({ length: 7 }, (_, tick) =>
    ({ tick, messages: tick === 5 ? [M] : [] })), "фактический inbox evaluate");
}

function message(from, to, sentTick, sequence, type, data = null) {
  return { from: { deviceId: from }, to: { deviceId: to }, sentTick,
    deliveryTick: sentTick + 1, sequence, type, data };
}

export function ev08Expected() {
  const a0 = message("a", "receiver", 0, 0, "a0");
  const a1 = message("a", "receiver", 0, 1, "a1");
  const z0 = message("z", "receiver", 0, 0, "z0");
  const a2 = message("a", "receiver", 1, 0, "a2");
  return { t1: { all: [a0, a1, z0], new: z0, last: z0 }, t2: { all: [a2], new: a2, last: a2 } };
}

export function expectEv08(outcome) {
  assert.deepEqual(outcome, ev08Expected());
}

export function ev09Expected() {
  return {
    request: message("sender", "receiver", 0, 0, "q", { box: [2] }),
    before: null,
    reply: message("receiver", "sender", 1, 0, "reply", { value: 2 }),
  };
}

export function ev09NestedSeqExpected(runId) {
  const request = message("sender", "receiver", 0, 0, "q", { box: [{ seq: 0 }] });
  return {
    boundary: { runId, tick: 1, version: 1, queue: [structuredClone(request)], error: null, lost: false },
    request,
  };
}

export function expectEv09(outcome, variant) {
  if (variant === "forbidden-address") {
    expectDiscarded(outcome, "forbidden-operation");
    return;
  }
  if (variant === "nested-seq") {
    const { runId } = outcome.boundary;
    assert.equal(typeof runId, "string");
    assert.ok(runId.length, "идентичность принятого прогона");
    assert.deepEqual(outcome, ev09NestedSeqExpected(runId));
    return;
  }
  assert.deepEqual(outcome, ev09Expected());
}

export function ev10Networks() {
  return [
    [
      { networkId: "R", signals: [{ signal: SIGNAL_A, value: 10 }] },
      { networkId: "G", signals: [{ signal: SIGNAL_C, value: 3 }] },
      { networkId: "O", signals: [] },
    ],
    [{ networkId: "O", signals: [{ signal: SIGNAL_A, value: 11 }] }],
    [],
    [{ networkId: "O", signals: [] }],
    [],
  ];
}

export function expectEv10(outcome) {
  assert.deepEqual(outcome.receiver, [0, 11, 11, 0, 0]);
  const [prepare, ...turns] = outcome.traffic;
  assert.deepEqual([prepare.op, prepare.accepted], ["prepare", true]);
  assert.equal(turns.length, 10);
  const networks = ev10Networks();
  const sorted = (tables) => [...tables].sort((a, b) => a.networkId.localeCompare(b.networkId));
  for (let tick = 0; tick < 5; tick++) {
    const [evaluate, commit] = turns.slice(tick * 2, tick * 2 + 2);
    assert.deepEqual([evaluate.op, evaluate.accepted], ["evaluate", true]);
    assert.deepEqual([commit.op, commit.accepted], ["commit", true]);
    const [turn, inputs] = evaluate.args;
    assert.equal(turn.runId, prepare.args[0]);
    assert.equal(turn.tick, tick);
    assert.equal(inputs.base, tick);
    assert.deepEqual(sorted(inputs.networks), sorted(networks[tick]));
    assert.deepEqual(commit.args, [turn, tick + 1]);
  }
}

export function expectEv11(outcome, variant) {
  assert.deepEqual(outcome.listR, [{ signal: SIGNAL_A, value: 10 }]);
  assert.deepEqual([outcome.rA, outcome.gC], [10, 3]);
  if (variant === "mutate-read") {
    assert.deepEqual(outcome.blocked, [true, true, true]);
    return;
  }
  assert.deepEqual(outcome.listG, [{ signal: SIGNAL_C, value: 3 }]);
  assert.deepEqual([outcome.missBR, outcome.missBG], [0, 0]);
}

export function discardOutcome(code) {
  return { code, accepted: [["evaluate", false], ["discard", true]] };
}

function expectDiscarded(outcome, code) {
  const expected = discardOutcome(code);
  assert.equal(outcome.code, expected.code);
  assert.deepEqual(outcome.accepted, expected.accepted);
  const { before, after, publishedBefore, publishedAfter } = outcome;
  assert.ok(before?.runId, "идентичность прогона");
  assert.deepEqual(after, { ...before, error: after?.error }, "принятая граница после discard");
  assert.equal(after.error?.code, code);
  assert.deepEqual(publishedAfter, publishedBefore, "опубликованные поля и дельта после discard");
}

export const EV12_VALUES = Object.freeze({
  "i32-min": [-2147483648, -2147483648],
  "i32-max": [2147483647, 2147483647],
  "pulse-i32-min": [-2147483648, 0],
  "pulse-i32-max": [2147483647, 0],
  "pulse-two-steps": [1, 0],
  "pulse-max-safe": [1, 1],
});

export function expectEv12(outcome, variant) {
  if (Object.hasOwn(EV12_VALUES, variant)) {
    assert.deepEqual([outcome.t1, outcome.t2], EV12_VALUES[variant]);
    return;
  }
  expectDiscarded(outcome, "invalid-input");
  assert.deepEqual(outcome.noContribution, []);
}

export function expectEv13(outcome) {
  assert.deepEqual(outcome.rSeries, [1, 2, 13, 14, 15]);
  assert.deepEqual(outcome.pairs, [[0, 1], [1, 2], [2, 13], [3, 14]]);
  expectCalls(outcome, ["init_clock"], Array.from({ length: 4 }, () => ["main_clock"]));
}

export function expectedRandomInputs(seed, deviceIds) {
  return [
    ...deviceIds.flatMap((deviceId) => [0, 1].map((index) =>
      ({ seed, phase: "constructor", tick: 0, deviceId, index }))),
    ...deviceIds.flatMap((deviceId) => [0, 1].map((index) =>
      ({ seed, phase: "step", tick: 0, deviceId, index }))),
    ...deviceIds.flatMap((deviceId) => [0, 1, 2].map((index) =>
      ({ seed, phase: "step", tick: 1, deviceId, index }))),
  ];
}

export function expectEv14(outcome, variant) {
  if (variant.startsWith("invalid-")) {
    expectDiscarded(outcome, "invalid-input");
    return;
  }
  assert.deepEqual(outcome.records, expectedRandomInputs(outcome.seed, ["ra", "rb"]));
  assert.deepEqual(outcome.initialRa, outcome.ra.slice(0, 2));
  for (const [first, second] of [[outcome.ra, outcome.ra2], [outcome.rb, outcome.rb2]]) {
    assert.equal(first.length, 4);
    for (const value of first) assert.ok(value >= 0 && value < 1);
    assert.equal(second.length, 7);
    assert.deepEqual(second.slice(0, 4), first);
    assert.deepEqual(second.slice(4, 6), [-2147483648, 2147483647]);
    const full = second[6];
    assert.ok(Number.isInteger(full) && full >= -2147483648 && full <= 2147483647);
  }
}

const ASSERTERS = {
  "EV-01": (o) => expectEv01(o),
  "EV-02": (o, v) => expectEv02(o, v),
  "EV-03": (o, v) => expectEv03(o, v),
  "EV-04": (o) => expectEv04(o),
  "EV-05": (o) => expectEv05(o),
  "EV-06": (o, v) => expectEv06(o, v),
  "EV-07": (o) => expectEv07(o),
  "EV-08": (o) => expectEv08(o),
  "EV-09": (o, v) => expectEv09(o, v),
  "EV-10": (o) => expectEv10(o),
  "EV-11": (o, v) => expectEv11(o, v),
  "EV-12": (o, v) => expectEv12(o, v),
  "EV-13": (o) => expectEv13(o),
  "EV-14": (o, v) => expectEv14(o, v),
};

export function assertPositiveOutcome(testName, variant, outcome) {
  const fn = ASSERTERS[testName];
  assert.ok(fn, "нет ожиданий для " + testName);
  fn(outcome, variant);
}