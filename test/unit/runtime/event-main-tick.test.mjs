/** main() один раз на общем шаге: тот же снимок, что у комбинаторов, публикация на следующей границе. */

import assert from "node:assert/strict";
import test from "node:test";
import { EventCombinator, Signal } from "../../../src/index.js";
import { compileProjectSections } from "../../../src/section-compile.js";
import { compileDeclarationModule } from "../../../src/event-script.js";
import { createWorkerExecutor } from "../../../src/event-host.js";
import { installEventWorker } from "../../../src/event-host.js";

const CLOCK = Signal.Signals.signal_clock;
const ENGINE = new URL("../../../src/index.js", import.meta.url).href;

const SCHEME = `constant clock = new Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_clock, constant: 1 }]
})
decider copy = new Decider({
  red_input: red_1,
  red_output: red_1,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_clock },
    right_operand: { constant: 60 },
    operation: Decider.Operation.LT
  }],
  when_true: [{ red: true, green: false, signal: Signal.Signals.signal_clock }]
})
`;

const SOURCE = `Clock {
  before() {
    this.manual = (this.manual ?? 0) + 1;
  }
  after() {
    this.late = (this.late ?? 0) + 1;
  }
  main() {
    this.calls = (this.calls ?? 0) + 1;
    this.marks = this.marks ?? [];
    this.marks.push([this.tick, this.nextTick, Network.red_1.get(Signal.Signals.signal_clock)]);
    if (this.tick === 1) this.before();
    if (Network.red_1.get(Signal.Signals.signal_clock) === 2) {
      Network.red_1.pulse(Signal.Signals.signal_clock, 10);
    }
  }
}
Quiet {
  init() {
    this.ready = true;
  }
  before() {
    this.auto = 1;
  }
  after() {
    this.auto = 2;
  }
}
`;

function scenario(source) {
  return {
    source,
    everyTick: false,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function project(source = SOURCE, scheme = SCHEME) {
  const section = {
    id: "s1",
    type: "section",
    name: "Main",
    scheme,
    scenario: scenario(source),
  };
  return {
    active: "s1",
    scheme,
    scenario: section.scenario,
    tree: [section],
  };
}

function compile(source = SOURCE, scheme = SCHEME) {
  const compiled = compileProjectSections(project(source, scheme), { seed: 1, engineHref: ENGINE });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  return compiled;
}

function deviceNamed(compiled, name) {
  const found = compiled.circuit.devices.find((device) => device.constructor.name === name);
  assert.ok(found, name);
  return found;
}

function linkedWorker() {
  const hostListeners = [];
  const scopeListeners = [];
  const worker = {
    terminated: false,
    postMessage(data) {
      queueMicrotask(() => {
        for (const listener of scopeListeners) listener({ data });
      });
    },
    addEventListener(type, listener) {
      if (type === "message") hostListeners.push(listener);
    },
    terminate() {
      this.terminated = true;
    },
  };
  const scope = {
    postMessage(data) {
      queueMicrotask(() => {
        for (const listener of hostListeners) listener({ data });
      });
    },
    addEventListener(type, listener) {
      if (type === "message") scopeListeners.push(listener);
    },
  };
  installEventWorker(scope);
  return worker;
}

async function clockFrames(simulation, compiled) {
  const clock = deviceNamed(compiled, "Clock");
  const quiet = deviceNamed(compiled, "Quiet");
  const wire = compiled.circuit.networks.find((network) => network.name === "red_1");
  const frames = [{ tick: simulation.tick, value: simulation.read(wire, CLOCK) }];
  for (let step = 0; step < 4; step += 1) {
    await simulation.step();
    frames.push({ tick: simulation.tick, value: simulation.read(wire, CLOCK) });
  }
  return {
    frames,
    clock: simulation.device(clock).state,
    quiet: simulation.device(quiet).state,
  };
}

test("именованный блок публикует 1, 2, 13, 14, 15 и не вызывает before/after сам", async () => {
  const compiled = compile();
  const direct = await clockFrames(await compiled.circuit.createSimulation({ scheduler: "full" }), compiled);
  const again = compile();
  const optimized = await clockFrames(await again.circuit.createSimulation({ scheduler: "optimized" }), again);
  assert.deepEqual(optimized.frames, direct.frames);
  assert.deepEqual(direct.frames, [
    { tick: 0, value: 1 },
    { tick: 1, value: 2 },
    { tick: 2, value: 13 },
    { tick: 3, value: 14 },
    { tick: 4, value: 15 },
  ]);
  assert.equal(direct.clock.calls, 4);
  assert.equal(direct.clock.manual, 1);
  assert.equal(direct.clock.late, undefined);
  assert.deepEqual(direct.clock.marks[1], [1, 2, 2]);
  assert.equal(direct.quiet.ready, true);
  assert.equal(direct.quiet.auto, undefined);

  const repeated = compile();
  const simulation = await repeated.circuit.createSimulation();
  await clockFrames(simulation, repeated);
  await simulation.reset();
  const reset = await clockFrames(simulation, repeated);
  assert.deepEqual(reset.frames, direct.frames);
  assert.equal(reset.clock.manual, 1);
});

test("Worker исполняет тот же main и ту же последовательность", async () => {
  const compiled = compile();
  const events = compiled.circuit.devices.filter((device) => device instanceof EventCombinator);
  const module = compileDeclarationModule(
    SOURCE,
    events.map((device) => ({ id: compiled.circuit.deviceId(device) })),
    ENGINE,
    ["Main"],
  );
  assert.equal(module.ok, true, module.message);
  const worker = linkedWorker();
  const executor = await createWorkerExecutor(worker, {
    scriptUrl: `data:text/javascript,${encodeURIComponent(module.moduleSource)}`,
    timeoutMs: 1000,
  });
  const hosted = compile();
  const simulation = await hosted.circuit.createSimulation({ executor });
  const run = await clockFrames(simulation, hosted);
  assert.deepEqual(run.frames, [
    { tick: 0, value: 1 },
    { tick: 1, value: 2 },
    { tick: 2, value: 13 },
    { tick: 3, value: 14 },
    { tick: 4, value: 15 },
  ]);
  assert.deepEqual(run.clock.marks[1], [1, 2, 2]);
  assert.equal(run.clock.manual, 1);
  assert.equal(run.quiet.auto, undefined);
  executor.stop();
});

test("main один раз за шаг при неизменном входе, сообщении и нескольких блоках", async () => {
  const source = `Left {
  main() {
    this.calls = (this.calls ?? 0) + 1;
    if (this.tick === 1) this.send(self.Right, { type: "ping", data: { n: 1 } });
  }
}
Right {
  main() {
    this.calls = (this.calls ?? 0) + 1;
    if (this.messages.getNew()) this.got = (this.got ?? 0) + 1;
  }
}
`;
  const scheme = `constant hold = new Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 4 }]
})`;
  const compiled = compile(source, scheme);
  const simulation = await compiled.circuit.createSimulation();
  const left = deviceNamed(compiled, "Left");
  const right = deviceNamed(compiled, "Right");
  for (let step = 0; step < 4; step += 1) await simulation.step();
  assert.equal(simulation.device(left).state.calls, 4);
  assert.equal(simulation.device(right).state.calls, 4);
  assert.equal(simulation.device(right).state.got, 1);
});

test("ошибка main оставляет прошлый опубликованный снимок", async () => {
  const source = `Boom {
  main() {
    this.n = (this.n ?? 0) + 1;
    if (this.tick === 1) throw new Error("сбой main");
    Network.green_1.set(Signal.Signals.signal_A, this.n);
  }
}
`;
  const scheme = `constant hold = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_B, constant: 3 }]
})`;
  const compiled = compile(source, scheme);
  const simulation = await compiled.circuit.createSimulation();
  const boom = deviceNamed(compiled, "Boom");
  const wire = compiled.circuit.networks.find((network) => network.name === "green_1");
  await simulation.step();
  assert.equal(simulation.tick, 1);
  assert.equal(simulation.read(wire, Signal.Signals.signal_A), 1);
  assert.equal(simulation.read(wire, Signal.Signals.signal_B), 3);
  assert.equal(simulation.device(boom).state.n, 1);
  await assert.rejects(simulation.step(), (error) => {
    assert.equal(error.code, "script-error");
    assert.equal(error.phase, "main");
    assert.equal(error.tick, 1);
    assert.equal(error.deviceId, compiled.circuit.deviceId(boom));
    return true;
  });
  assert.equal(simulation.tick, 1);
  assert.equal(simulation.read(wire, Signal.Signals.signal_A), 1);
  assert.equal(simulation.read(wire, Signal.Signals.signal_B), 3);
  assert.equal(simulation.device(boom).state.n, 1);
});
