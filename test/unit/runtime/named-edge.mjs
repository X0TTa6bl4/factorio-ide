/** Шаблон фронта: нуль → ненулевое на границе 20, wakeAt(24), публикация на 25. */

import assert from "node:assert/strict";
import { EventCombinator, Signal } from "../../../src/index.js";

const A = Signal.Signals.signal_A;
const B = Signal.Signals.signal_B;
const C = Signal.Signals.signal_C;
const quietChange = { every_tick: false, input_changed: true };
const manual = { every_tick: false, input_changed: false };

function count(signal, constant) {
  return { signal, constant };
}

function output(red, green, signals) {
  return { red, green, signals };
}

export function connect(circuit, device, specs) {
  circuit.setEventBindings(device, specs.map((spec) => {
    const network = circuit.network(spec.port);
    return {
      id: spec.id,
      direction: spec.direction,
      port: spec.port,
      networkId: network.id,
      network: spec.port,
      color: network.color,
    };
  }));
}

export class Feed extends EventCombinator {
  init() {
    this.wakeAt(19);
  }

  main() {
    if (this.nextTick === 20) this.setOutput(output(false, true, [count(A, 6)]));
  }
}

export class Edge extends EventCombinator {
  init() {
    this.state.level = 0;
    this.state.plans = 0;
    this.wakeAt(14);
  }

  main() {
    if (this.nextTick === 15) this.pulse({ network: "red_4", signals: [count(B, 1)] }, 1);
    const value = this.readSignal(A, "green_1");
    const previous = this.state.level ?? 0;
    if (previous === 0 && value !== 0) {
      this.state.plans += 1;
      this.state.edgeTick = this.tick;
      this.state.scheduled = this.tick + 4;
      this.wakeAt(this.tick + 4);
    }
    this.state.level = value;
    if (this.nextTick === 25) this.setOutput({ network: "red_4", signals: [count(C, 1)] });
  }
}

export function addEdge(circuit) {
  const green1 = circuit.network("green_1");
  const feed = new Feed({ green_output: green1, run: manual });
  const edge = new Edge({ run: quietChange });
  circuit.add(feed);
  circuit.add(edge);
  connect(circuit, edge, [
    { id: "in-1", direction: "in", port: "green_1" },
    { id: "out-4", direction: "out", port: "red_4" },
  ]);
  return { feed, edge, red4: circuit.network("red_4") };
}

export async function proveEdge(simulation, edge, red4, circuit) {
  const taken = [];
  while (simulation.tick <= 26) {
    const tick = simulation.tick;
    taken.push({
      tick,
      pulse: simulation.read(red4, B),
      delayed: simulation.read(red4, C),
      plans: simulation.device(edge).state.plans,
      edgeTick: simulation.device(edge).state.edgeTick ?? null,
      scheduled: simulation.device(edge).state.scheduled ?? null,
      wakes: simulation.device(edge).wakes.slice(),
    });
    if (tick === 15) {
      const saved = simulation.capture();
      const stored = saved.devices.find((item) => item.id === circuit.deviceId(edge));
      assert.equal(stored.wires[0].pulses.length, 1);
      assert.match(stored.seenInputs, /in-1=/);
      await simulation.step();
      assert.equal(simulation.read(red4, B), 0);
      await simulation.restore(saved);
      assert.equal(simulation.tick, 15);
      assert.equal(simulation.read(red4, B), 1);
    }
    if (simulation.tick === 26) break;
    await simulation.step();
  }
  const at = (tick) => taken.find((item) => item.tick === tick);
  assert.equal(at(15).pulse, 1);
  assert.equal(at(16).pulse, 0);
  assert.equal(at(20).delayed, 0);
  assert.equal(at(21).edgeTick, 20);
  assert.equal(at(21).scheduled, 24);
  assert.equal(at(21).plans, 1);
  assert.equal(at(21).wakes.includes(24), true);
  assert.equal(at(24).delayed, 0);
  assert.equal(at(25).delayed, 1);
  assert.equal(at(25).pulse, 0);
  assert.equal(at(26).delayed, 1);
  assert.equal(at(26).plans, 1);
  assert.equal(at(26).wakes.includes(28), false);
  assert.equal(simulation.tick, 26);
}
