/** Снятый API события не возвращается: один способ записи — Network, main на каждом шаге. */

import assert from "node:assert/strict";
import test from "node:test";
import { eventCompletion } from "../../../src/event-complete.js";
import {
  Circuit,
  ConfigError,
  EventCombinator,
  Network,
  Signal,
} from "../../../src/index.js";
import { throwsCode } from "../signals/support.mjs";

const A = Signal.Signals.signal_A;

function namesAt(source, needle) {
  const caret = source.indexOf(needle) + needle.length;
  return eventCompletion(source, caret, caret).items.map((item) => item.name);
}

test("конструктор принимает только state и не публикует снятые члены", () => {
  const event = new EventCombinator({ state: { n: 1 } });
  assert.equal(event.participate, undefined);
  assert.equal(event.runMode, undefined);
  assert.equal(event.red_input, undefined);
  assert.equal(event.green_output, undefined);
  assert.deepEqual(event.state, { n: 1 });
  for (const name of ["readSignal", "readSignals", "setOutput", "clearOutput", "pulse", "wakeAt", "cancelWake", "random"]) {
    assert.equal(typeof event[name], "undefined", name);
  }
  for (const config of [
    { run: { every_tick: true, input_changed: false } },
    { red_input: null },
    { green_input: null },
    { red_output: null },
    { green_output: null },
    { participate: true },
  ]) {
    throwsCode(() => new EventCombinator(config), "invalid-event-config");
  }
  assert.equal(new ConfigError("x", "y").name, "ConfigError");
});

test("объявленный main выполняется каждый шаг и пишет Network", async () => {
  const calls = [];
  class Counter extends EventCombinator {
    main() {
      calls.push(this.tick);
      this.state.n = (this.state.n ?? 0) + 1;
      if (this.nextTick === 2) Network.red_1.pulse(A, 1, 1);
      Network.red_1.set(A, this.state.n);
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const event = new Counter({});
  circuit.add(event);
  circuit.setEventNetworks(event, [{ name: "red_1", network: red }]);
  const simulation = await circuit.createSimulation();
  assert.equal(simulation.tick, 0);
  assert.equal(simulation.read(red, A), 0);
  await simulation.step();
  assert.equal(simulation.tick, 1);
  assert.equal(simulation.read(red, A), 1);
  await simulation.step();
  assert.equal(simulation.tick, 2);
  assert.equal(simulation.read(red, A), 3);
  await simulation.step();
  assert.equal(simulation.read(red, A), 3);
  assert.deepEqual(calls, [0, 1, 2]);
  assert.equal(simulation.device(event).state.n, 3);
});

test("подсказка не предлагает снятые методы", () => {
  const names = namesAt("Block {\n  main() {\n    this.\n  }\n}\n", "this.");
  for (const name of [
    "this.readSignal",
    "this.readSignals",
    "this.setOutput",
    "this.clearOutput",
    "this.pulse",
    "this.wakeAt",
    "this.cancelWake",
    "this.random",
  ]) {
    assert.equal(names.includes(name), false, name);
  }
  assert.equal(names.includes("this.send"), true);
  assert.equal(names.includes("this.tick"), true);
  assert.equal(names.includes("this.messages"), true);
});
