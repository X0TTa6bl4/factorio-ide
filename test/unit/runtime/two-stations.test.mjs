/** Две независимые станции и расписание трёх шаблонов. */

import assert from "node:assert/strict";
import test from "node:test";
import { Arithmetic, Circuit, Constant, Decider, EventCombinator, Signal } from "../../../src/index.js";
import { createConfigurationEditor } from "../../../src/config-editor.js";
import {
  DELAY_TICKS,
  PULSE_TICK,
  STATION_WIRES,
  TRAIN_GATE,
  TRAIN_VISIBLE_TICK,
  TWO_STATION_SCHEME,
  TWO_STATION_SOURCE,
  twoStationScheme,
} from "../../../src/scenario-examples.js";
import { connect } from "./named-edge.mjs";

const A = Signal.Signals.signal_A;
const B = Signal.Signals.signal_B;
const C = Signal.Signals.signal_C;
const T = Signal.Signals.signal_T;
const W = STATION_WIRES;

function dispatcherClass(source = TWO_STATION_SOURCE) {
  const body = source.replace(/^export\s+/, "return ");
  return new Function("EventCombinator", "Signal", body)(EventCombinator, Signal);
}

function count(signal, constant) {
  return { signal, constant };
}

function buildCircuit(ready) {
  const circuit = new Circuit({ profile: "base" });
  const readyA = circuit.network(W.readyA);
  const readyB = circuit.network(W.readyB);
  const pickA = circuit.network(W.pickA);
  const pickB = circuit.network(W.pickB);
  const seenA = circuit.network(W.seenA);
  const seenB = circuit.network(W.seenB);
  const clock = circuit.network(W.clock);
  const inputC = circuit.network(W.inputC);
  const pulseA = circuit.network(W.pulseA);
  const edgeB = circuit.network(W.edgeB);
  const inputT = circuit.network(W.inputT);
  const delayC = circuit.network(W.delayC);
  const readyNet = ready === "b" ? readyB : readyA;
  circuit.add(new Constant({ enabled: true, green_output: readyNet, signals: [count(A, 1)] }));
  circuit.add(new Constant({ enabled: true, green_output: inputC, signals: [count(C, 1)] }));
  circuit.add(new Constant({ enabled: true, green_output: pulseA, signals: [] }));
  circuit.add(new Constant({ enabled: true, red_output: edgeB, signals: [] }));
  circuit.add(new Constant({ enabled: true, red_output: delayC, signals: [] }));
  circuit.add(new Arithmetic({
    green_input: clock,
    green_output: clock,
    left_operand: { red: false, green: true, signal: A },
    right_operand: { constant: 1 },
    operation: Arithmetic.Operation.SUM,
    return: A,
  }));
  circuit.add(new Decider({
    green_input: clock,
    green_output: inputT,
    conditions: [{
      left_operand: { red: false, green: true, signal: A },
      right_operand: { constant: TRAIN_GATE },
      operation: Decider.Operation.GT,
    }],
    when_true: [count(T, 1)],
  }));
  circuit.add(new Decider({
    red_input: pickA,
    green_output: seenA,
    conditions: [{
      left_operand: { red: true, green: false, signal: C },
      right_operand: { constant: 0 },
      operation: Decider.Operation.GT,
    }],
    when_true: [count(B, 1)],
  }));
  circuit.add(new Decider({
    red_input: pickB,
    green_output: seenB,
    conditions: [{
      left_operand: { red: true, green: false, signal: C },
      right_operand: { constant: 0 },
      operation: Decider.Operation.GT,
    }],
    when_true: [count(B, 1)],
  }));
  const Dispatcher = dispatcherClass();
  const event = new Dispatcher({
    run: { every_tick: true, input_changed: false },
    state: {},
  });
  circuit.add(event);
  connect(circuit, event, [
    { id: "in-c", direction: "in", port: W.inputC },
    { id: "in-t", direction: "in", port: W.inputT },
    { id: "in-a", direction: "in", port: W.readyA },
    { id: "in-b", direction: "in", port: W.readyB },
    { id: "out-pulse", direction: "out", port: W.pulseA },
    { id: "out-edge", direction: "out", port: W.edgeB },
    { id: "out-delay", direction: "out", port: W.delayC },
    { id: "out-pick-a", direction: "out", port: W.pickA },
    { id: "out-pick-b", direction: "out", port: W.pickB },
  ]);
  return { circuit, event };
}

async function trace(ready, until = 26) {
  const { circuit, event } = buildCircuit(ready);
  const simulation = await circuit.createSimulation();
  const rows = [];
  const wires = {
    pulse: circuit.network(W.pulseA),
    edge: circuit.network(W.edgeB),
    delay: circuit.network(W.delayC),
    train: circuit.network(W.inputT),
    pickA: circuit.network(W.pickA),
    pickB: circuit.network(W.pickB),
    seenA: circuit.network(W.seenA),
    seenB: circuit.network(W.seenB),
    clock: circuit.network(W.clock),
  };
  while (simulation.tick <= until) {
    rows.push({
      tick: simulation.tick,
      pulse: simulation.read(wires.pulse, A),
      edge: simulation.read(wires.edge, B),
      delay: simulation.read(wires.delay, C),
      train: simulation.read(wires.train, T),
      clock: simulation.read(wires.clock, A),
      pickA: simulation.read(wires.pickA, C),
      pickB: simulation.read(wires.pickB, C),
      seenA: simulation.read(wires.seenA, B),
      seenB: simulation.read(wires.seenB, B),
      station: simulation.device(event).state.station,
      edgeT: simulation.device(event).state.edgeT,
    });
    if (simulation.tick === until) break;
    await simulation.step();
  }
  return { simulation, event, circuit, rows, wires };
}

function at(rows, tick) {
  const row = rows.find((item) => item.tick === tick);
  assert.ok(row, `нет границы ${tick}`);
  return row;
}

test("текст примера называет провода шаблонов и выбор станции", () => {
  assert.match(TWO_STATION_SOURCE, new RegExp(`nextTick === ${PULSE_TICK}`));
  assert.match(TWO_STATION_SOURCE, new RegExp(W.pulseA));
  assert.match(TWO_STATION_SOURCE, new RegExp(W.inputC));
  assert.match(TWO_STATION_SOURCE, new RegExp(W.edgeB));
  assert.match(TWO_STATION_SOURCE, new RegExp(W.inputT));
  assert.match(TWO_STATION_SOURCE, new RegExp(W.delayC));
  assert.match(TWO_STATION_SOURCE, /signal_C/);
  assert.match(TWO_STATION_SOURCE, new RegExp(`tick \\+ ${DELAY_TICKS - 1}`));
  assert.match(twoStationScheme("b"), /green_output: green_ready_b,\n  signals: \[{ signal: Signal\.Signals\.signal_A/);
  assert.match(twoStationScheme("b"), /green_output: green_ready_a,\n  signals: \[\]/);
  assert.equal(twoStationScheme("a").includes("green_output: green_ready_b,\n  signals: []"), true);
  const ids = Object.values(W);
  assert.equal(new Set(ids).size, ids.length);
});

test("схема без сценария публикует T на границе 20 и держит его", async () => {
  const editor = createConfigurationEditor({ text: TWO_STATION_SCHEME });
  const launched = await editor.launch();
  assert.equal(launched.applied, true, editor.diagnostics.map((item) => item.message).join("; "));
  let tick = editor.publication().tick;
  const seen = new Map();
  while (tick <= 26) {
    seen.set(tick, editor.publication());
    if (tick === 26) break;
    const stepped = await editor.step();
    assert.equal(stepped.applied, true, String(tick));
    tick = stepped.tick;
  }
  const signal = (boundary, network, name) => {
    const row = seen.get(boundary).networks.find((item) => item.name === network);
    const hit = row.signals.find((item) => item.name === name);
    return hit ? hit.constant : 0;
  };
  assert.equal(signal(0, W.inputC, "signal-C"), 1);
  assert.equal(signal(0, W.readyA, "signal-A"), 1);
  assert.equal(signal(0, W.readyB, "signal-A"), 0);
  assert.equal(signal(19, W.clock, "signal-A"), 19);
  assert.equal(signal(19, W.inputT, "signal-T"), 0);
  assert.equal(signal(TRAIN_VISIBLE_TICK, W.inputT, "signal-T"), 1);
  assert.equal(signal(26, W.inputT, "signal-T"), 1);
  assert.equal(signal(2, W.pickA, "signal-C"), 0);
  assert.equal(signal(2, W.seenA, "signal-B"), 0);
});

test("первый прогон выбирает станцию A, импульсы сидят на 15 и 25", async () => {
  const { rows, circuit } = await trace("a");
  const stationIds = [W.readyA, W.readyB, W.pickA, W.pickB, W.seenA, W.seenB, W.clock, W.inputC, W.pulseA, W.edgeB, W.inputT, W.delayC]
    .map((name) => circuit.network(name).id);
  assert.equal(new Set(stationIds).size, stationIds.length);
  assert.equal(at(rows, 0).pickA, 0);
  assert.equal(at(rows, 0).pickB, 0);
  assert.equal(at(rows, 0).edge, 0);
  assert.equal(at(rows, 1).pickA, 1);
  assert.equal(at(rows, 1).pickB, 0);
  assert.equal(at(rows, 1).seenA, 0);
  assert.equal(at(rows, 1).seenB, 0);
  assert.equal(at(rows, 1).edge, 1);
  assert.equal(at(rows, 1).station, "a");
  assert.equal(at(rows, 2).seenA, 1);
  assert.equal(at(rows, 2).seenB, 0);
  assert.equal(at(rows, 2).pickB, 0);
  assert.equal(at(rows, 2).edge, 0);
  assert.equal(at(rows, PULSE_TICK - 1).pulse, 0);
  assert.equal(at(rows, PULSE_TICK).pulse, 1);
  assert.equal(at(rows, PULSE_TICK + 1).pulse, 0);
  assert.equal(at(rows, TRAIN_VISIBLE_TICK - 1).train, 0);
  assert.equal(at(rows, TRAIN_VISIBLE_TICK).train, 1);
  assert.equal(at(rows, TRAIN_VISIBLE_TICK).edgeT, null);
  assert.equal(at(rows, TRAIN_VISIBLE_TICK + 1).edgeT, TRAIN_VISIBLE_TICK);
  const delayed = TRAIN_VISIBLE_TICK + DELAY_TICKS;
  assert.equal(at(rows, delayed - 1).delay, 0);
  assert.equal(at(rows, delayed - 1).train, 1);
  assert.equal(at(rows, delayed).delay, 1);
  assert.equal(at(rows, delayed).train, 1);
  assert.equal(at(rows, delayed + 1).delay, 0);
  assert.equal(at(rows, delayed + 1).train, 1);
  assert.equal(at(rows, delayed + 1).edgeT, TRAIN_VISIBLE_TICK);
  assert.equal(rows.filter((row) => row.delay === 1).map((row) => row.tick).join(","), String(delayed));
  assert.equal(rows.filter((row) => row.edge === 1).map((row) => row.tick).join(","), "1");
  assert.equal(rows.every((row) => row.pickB === 0 && row.seenB === 0), true);
});

test("после сброса та же готовность снова выбирает A, другая готовность выбирает B", async () => {
  const first = await trace("a", 2);
  await first.simulation.reset();
  assert.equal(first.simulation.tick, 0);
  assert.equal(first.simulation.read(first.wires.pickA, C), 0);
  assert.equal(first.simulation.read(first.wires.pulse, A), 0);
  await first.simulation.step();
  await first.simulation.step();
  assert.equal(first.simulation.tick, 2);
  assert.equal(first.simulation.read(first.wires.pickA, C), 1);
  assert.equal(first.simulation.read(first.wires.pickB, C), 0);
  assert.equal(first.simulation.read(first.wires.seenA, B), 1);
  assert.equal(first.simulation.read(first.wires.seenB, B), 0);

  const second = await trace("b", 2);
  assert.equal(at(second.rows, 1).pickA, 0);
  assert.equal(at(second.rows, 1).pickB, 1);
  assert.equal(at(second.rows, 1).seenB, 0);
  assert.equal(at(second.rows, 2).seenB, 1);
  assert.equal(at(second.rows, 2).seenA, 0);
  assert.equal(at(second.rows, 2).pickA, 0);
  assert.equal(at(second.rows, 2).station, "b");
});
