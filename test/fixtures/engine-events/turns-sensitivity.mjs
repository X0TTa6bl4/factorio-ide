import assert from "node:assert/strict";
import {
  assertPositiveOutcome,
  discardOutcome,
  ev08Expected,
  ev09Expected,
  ev09NestedSeqExpected,
  ev10Networks,
  EV12_VALUES,
  expectedRandomInputs,
  ev07EmptyMailTriple,
  ev07MessageM,
} from "./turns-expectations.mjs";
import { EV12_VARIANTS } from "./turns-programs.mjs";
import { SIGNAL_A, SIGNAL_C } from "./station.mjs";

function calls(prepare, evaluates) {
  return [
    { op: "prepare", accepted: true, calls: prepare },
    ...evaluates.flatMap((body) => [
      { op: "evaluate", accepted: true, calls: body }, { op: "commit", accepted: true },
    ]),
  ];
}

function stationOutcome(route) {
  return {
    route, t0: { rA: 10, cG: 3, oA: 0, n: 0, seen: 0 },
    t1: { oA: 11, n: 1, seen: 0 }, t2: { oA: 11, n: 2, seen: 11 },
    parts: [{ deviceId: "sender", value: 11 }],
    traffic: calls(["init_sender", "init_receiver"], [
      ["main_sender", "main_receiver"], ["main_sender", "main_receiver"],
    ]),
  };
}

export function rejectFalseEv01Pass() {
  for (const route of ["direct", "worker"]) {
    const good = stationOutcome(route);
    controlScenario("EV-01", "default", good, { ...good, t1: { ...good.t1, oA: 0 } });
    const extraMain = structuredClone(good);
    extraMain.traffic[1].calls.push("main_sender");
    controlScenario("EV-01", "default", good, extraMain);
  }
}

export function rejectEmptyDeliveryAtT5() {
  const good = ev07Outcome();
  const empty = ev07EmptyMailTriple();
  const noFields = structuredClone(good);
  noFields.readings[5] = ev07ReadingsRow(empty, empty);
  controlScenario("EV-07", "default", good, noFields);
  const noQueue = structuredClone(good);
  noQueue.boundaries[5].queue = [];
  controlScenario("EV-07", "default", good, noQueue);
  const noInput = structuredClone(good);
  noInput.inbox[5].messages = [];
  controlScenario("EV-07", "default", good, noInput);
}

export function controlScenario(testName, variant, good, bad) {
  assertPositiveOutcome(testName, variant, good);
  assert.throws(() => assertPositiveOutcome(testName, variant, bad), { code: "ERR_ASSERTION" });
}

function ev07ReadingsRow(triple0, triple1) {
  return [structuredClone(triple0), structuredClone(triple1)];
}

function ev07Outcome() {
  const M = ev07MessageM();
  const empty = ev07EmptyMailTriple();
  const at5 = { all: [structuredClone(M)], new: structuredClone(M), last: structuredClone(M) };
  const at6 = { all: [], new: null, last: structuredClone(M) };
  const readings = [];
  for (let readable = 0; readable < 5; readable++) {
    readings.push(ev07ReadingsRow(empty, empty));
  }
  readings.push(ev07ReadingsRow(at5, at5));
  readings.push(ev07ReadingsRow(at6, at6));
  return {
    readings,
    boundaries: Array.from({ length: 8 }, (_, tick) => ({
      tick, version: tick, runId: "control-run", queue: tick === 5 ? [M] : [], error: null, lost: false,
    })),
    inbox: Array.from({ length: 7 }, (_, tick) => ({ tick, messages: tick === 5 ? [M] : [] })),
  };
}

export function controlAllPrepared() {
  for (const route of ["direct", "worker"]) {
    for (const [variant, parent, child] of [["default", 2, 5], ["abstract", "unknown-id", 5], ["super-plus", 2, 6]]) {
      const traffic = variant === "abstract"
        ? calls(["init_child", "init_parent"], [["main_child", "main_parent"]])
        : calls(["init_parent", "init_child", "init_parent"], [["main_parent", "main_child", "main_parent"]]);
      const good = { route, parent, child, traffic };
      controlScenario("EV-02", variant, good, { ...good, child: 0 });
      const missing = structuredClone(good);
      missing.traffic[1].calls.pop();
      controlScenario("EV-02", variant, good, missing);
    }
    for (const variant of ["default", "reverse"]) {
      const order = variant === "reverse" ? ["receiver", "sender"] : ["sender", "receiver"];
      const good = {
        route, pairs: [[1, 0], [2, 1], [3, 2]],
        traffic: calls(order.map((id) => "init_" + id),
          Array.from({ length: 3 }, () => order.map((id) => "main_" + id))),
      };
      controlScenario("EV-03", variant, good, { ...good, pairs: [[1, undefined], [2, 1], [3, 2]] });
      const reordered = structuredClone(good);
      reordered.traffic[1].calls.reverse();
      controlScenario("EV-03", variant, good, reordered);
    }
  }
  controlDiscard("EV-03", "forbidden-peer-write", "forbidden-operation");
  const hold = {
    oValues: [150, 150, 150, 50, 50], receiver: [0, 150, 150, 150, 50],
    parts: [150, 150, 150, 50, 50].map((value) => [{ deviceId: "sender", value }]),
  };
  controlScenario("EV-04", "default", hold, { ...hold, oValues: [50, 50, 50, 50, 50] });
  const overwrite = { first: [207, 1, 4], second: [7, 1, 0], third: [0, 1, 0], cBeforeStep2: 4 };
  controlScenario("EV-05", "default", overwrite, { ...overwrite, second: [0, 1, 0] });
  const clear = {
    after1: { oA: 8, oB: 9, gA: 8, parts: [{ deviceId: "anchor", value: 3 }, { deviceId: "sender", value: 5 }] },
    after2: { oA: 3, oB: 0, gA: 8, gC: 3, parts: [{ deviceId: "anchor", value: 3 }], partsB: [] },
  };
  controlScenario("EV-06", "default", clear, { ...clear, after2: { ...clear.after2, oA: 8 } });
  controlDiscard("EV-06", "clear-signal", "invalid-input");
  const sorted = ev08Expected();
  const unsorted = structuredClone(sorted);
  unsorted.t1.all.reverse();
  controlScenario("EV-08", "default", sorted, unsorted);
  const reply = ev09Expected();
  const badReply = structuredClone(reply);
  badReply.request.data.box[0] = 9;
  controlScenario("EV-09", "default", reply, badReply);
  const nested = ev09NestedSeqExpected("control-run");
  const wrongQueue = structuredClone(nested);
  wrongQueue.boundary.queue[0].data.box[0].seq = 9;
  controlScenario("EV-09", "nested-seq", nested, wrongQueue);
  const wrongDelivery = structuredClone(nested);
  delete wrongDelivery.request.data.box[0].seq;
  controlScenario("EV-09", "nested-seq", nested, wrongDelivery);
  controlDiscard("EV-09", "forbidden-address", "forbidden-operation");
  const mirror = { receiver: [0, 11, 11, 0, 0], traffic: [
    { op: "prepare", accepted: true, args: ["run"] },
    ...ev10Networks().flatMap((networks, tick) => {
      const turn = { runId: "run", tick };
      return [
        { op: "evaluate", accepted: true, args: [turn, { base: tick, networks, inbox: [] }] },
        { op: "commit", accepted: true, args: [turn, tick + 1] },
      ];
    }),
  ] };
  const badMirror = structuredClone(mirror);
  badMirror.traffic[5].args[1].networks.push({ networkId: "H", signals: [] });
  controlScenario("EV-10", "default", mirror, badMirror);
  const read = { listR: [{ signal: SIGNAL_A, value: 10 }], listG: [{ signal: SIGNAL_C, value: 3 }],
    missBR: 0, missBG: 0, rA: 10, gC: 3 };
  controlScenario("EV-11", "default", read, { ...read, missBG: 9 });
  controlScenario("EV-11", "mutate-read", { ...read, blocked: [true, true, true] },
    { ...read, blocked: [true, false, true] });
  for (const variant of EV12_VARIANTS) {
    if (Object.hasOwn(EV12_VALUES, variant)) {
      const [t1, t2] = EV12_VALUES[variant];
      controlScenario("EV-12", variant, { t1, t2 }, { t1, t2: t2 ? 0 : 1 });
    } else {
      controlDiscard("EV-12", variant, "invalid-input", { noContribution: [] });
    }
  }
  for (const route of ["direct", "worker"]) {
    const clock = { route, rSeries: [1, 2, 13, 14, 15], pairs: [[0, 1], [1, 2], [2, 13], [3, 14]],
      traffic: calls(["init_clock"], Array.from({ length: 4 }, () => ["main_clock"])) };
    controlScenario("EV-13", "default", clock, { ...clock, rSeries: [1, 2, 3, 14, 15] });
    const duplicate = structuredClone(clock);
    duplicate.traffic[3].calls.push("main_clock");
    controlScenario("EV-13", "default", clock, duplicate);
  }
  const ra = [0.1, 0.2, 0.3, 0.4];
  const rb = [0.5, 0.6, 0.7, 0.8];
  const seed = "control-seed";
  const numbers = { initialRa: ra.slice(0, 2), ra, rb, seed,
    records: expectedRandomInputs(seed, ["ra", "rb"]),
    ra2: [...ra, -2147483648, 2147483647, 1], rb2: [...rb, -2147483648, 2147483647, 2] };
  controlScenario("EV-14", "default", numbers, { ...numbers, ra2: [...ra, -2147483647, 2147483647, 1] });
  for (const variant of ["invalid-min-max-swap", "invalid-min-under", "invalid-max-over", "invalid-random-float-arg"]) {
    controlDiscard("EV-14", variant, "invalid-input");
  }
}

function controlDiscard(testName, variant, code, extra = {}) {
  const before = { tick: 0, version: 0, runId: "control-run", queue: [], error: null, lost: false };
  const publishedBefore = { states: [{ deviceId: "device", fields: { n: 0 } }] };
  const accepted = { ...discardOutcome(code), ...extra, before, after: { ...before, error: { code } },
    publishedBefore, publishedAfter: structuredClone(publishedBefore) };
  const falseSuccess = { ...accepted, accepted: [["evaluate", false], ["commit", true]] };
  controlScenario(testName, variant, accepted, falseSuccess);
  const changed = structuredClone(accepted);
  changed.publishedAfter.states[0].fields.n++;
  controlScenario(testName, variant, accepted, changed);
}
