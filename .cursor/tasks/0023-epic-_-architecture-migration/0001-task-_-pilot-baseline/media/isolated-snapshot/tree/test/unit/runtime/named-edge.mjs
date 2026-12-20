/** Шаблон фронта: нуль → ненулевое на границе 20, публикация на 25. */

import assert from "node:assert/strict";
import { EventCombinator, Network, Signal } from "../../../src/index.js";

const A = Signal.Signals.signal_A;
const B = Signal.Signals.signal_B;
const C = Signal.Signals.signal_C;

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
  main() {
    if (this.nextTick === 20) Network.green_1.set(A, 6);
  }
}

export class Edge extends EventCombinator {
  init() {
    this.state.level = 0;
    this.state.plans = 0;
  }

  main() {
    if (this.nextTick === 15) Network.red_4.pulse(B, 1, 1);
    const value = Network.green_1.get(A);
    const previous = this.state.level ?? 0;
    if (previous === 0 && value !== 0) {
      this.state.plans += 1;
      this.state.edgeTick = this.tick;
      this.state.scheduled = this.tick + 4;
    }
    this.state.level = value;
    if (this.nextTick === 25) Network.red_4.set(C, 1);
  }
}

export function addEdge(circuit) {
  const green1 = circuit.network("green_1");
  const red4 = circuit.network("red_4");
  const feed = new Feed({});
  const edge = new Edge({});
  circuit.add(feed);
  circuit.add(edge);
  const catalog = [
    { name: "green_1", network: green1 },
    { name: "red_4", network: red4 },
  ];
  circuit.setEventNetworks(feed, catalog);
  circuit.setEventNetworks(edge, catalog);
  return { feed, edge, red4 };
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
    });
    if (tick === 15) {
      const saved = simulation.capture();
      const stored = saved.devices.find((item) => item.id === circuit.deviceId(edge));
      const pulses = (stored.wires ?? []).flatMap((wire) => wire.pulses ?? []);
      assert.equal(pulses.length, 1);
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
  assert.equal(at(24).delayed, 0);
  assert.equal(at(25).delayed, 1);
  assert.equal(at(25).pulse, 0);
  assert.equal(at(26).delayed, 1);
  assert.equal(at(26).plans, 1);
  assert.equal(simulation.tick, 26);
}
