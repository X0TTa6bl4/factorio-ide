import assert from "node:assert/strict";
import test from "node:test";
import { parseEventDeclarations, rewriteDeclarationHeaders } from "../../../src/event-declarations.js";
import { runScript } from "../../../src/event.js";
import { fnv1a32, initialRng, xorshift32 } from "../../../src/rng.js";
import { canonicalSignal } from "../../../src/signal-codec.js";
import {
  Arithmetic,
  Circuit,
  ConfigError,
  EventCombinator,
  INT32_MAX,
  INT32_MIN,
  Network,
  RuntimeError,
  Signal,
  openProfile,
} from "../../../src/index.js";
import { rejectsCode, throwsCode } from "../signals/support.mjs";
import { addEdge, connect, proveEdge } from "./named-edge.mjs";

const A = Signal.Signals.signal_A;
const B = Signal.Signals.signal_B;
const C = Signal.Signals.signal_C;
const redOnly = { red: true, green: false };
const greenOnly = { red: false, green: true };
const both = { red: true, green: true };
const neither = { red: false, green: false };

function count(signal, constant) {
  return { signal, constant };
}

function output(red, green, signals) {
  return { red, green, signals };
}

function source(ports, signals) {
  return { enabled: true, signals, ...ports };
}

function computed(ports, compute) {
  return { ...ports, compute };
}

async function rejectsRuntime(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.name, "RuntimeError");
    assert.equal(error.code, code);
    return true;
  });
}

function envelope(overrides) {
  return {
    from: "d1",
    to: "d1",
    sentTick: 0,
    deliveryTick: 1,
    sequence: 0,
    type: "x",
    data: null,
    ...overrides,
  };
}

async function steps(simulation, countSteps) {
  for (let index = 0; index < countSteps; index += 1) await simulation.step();
}

test("векторы FNV-1a и xorshift32 совпадают с контрактом", () => {
  assert.equal(fnv1a32(""), 2166136261);
  assert.equal(fnv1a32("a"), 3826002220);
  assert.equal(fnv1a32("d1"), 2283607014);
  assert.equal(fnv1a32("я"), 1086369929);
  assert.equal(initialRng(fnv1a32("d1"), "d1"), 0x6d2b79f5);
  assert.notEqual(initialRng(1, "d1"), 0x6d2b79f5);
  let state = 1;
  assert.equal(state = xorshift32(state), 270369);
  assert.equal(state = xorshift32(state), 67634689);
  assert.equal(xorshift32(state), 2647435461);
  const iron = openProfile("space-age").tree.Intermediate.iron_plate;
  const rare = canonicalSignal("space-age", { type: iron.type, name: iron.name, quality: "rare" });
  assert.equal(rare.quality, "rare");
  assert.equal(canonicalSignal("space-age", { type: iron.type, name: iron.name, quality: "rare" }), rare);
  assert.equal(canonicalSignal("base", { type: A.type, name: A.name, quality: A.quality }), A);
  assert.equal(canonicalSignal("base", { type: A.type, name: A.name }), A);
  throwsCode(() => canonicalSignal("base", null), "invalid-signal");
  throwsCode(() => canonicalSignal("base", []), "invalid-signal");
  throwsCode(() => canonicalSignal("base", { type: "missing", name: "missing" }), "unknown-signal");
});









test("неверный rng в правке не публикуется", async () => {
  const circuit = new Circuit();
  const event = { participate: true };
  circuit.add(event);
  const values = ["1", 1.5, -1, 4294967296];
  for (const rng of values) {
    const executor = {
      prepare(request) {
        return {
          runId: request.runId,
          revision: request.revision,
          stepId: request.stepId,
          phase: request.phase,
          tick: request.tick,
          devices: request.phase === "init" ? [] : [{ id: circuit.deviceId(event), rng }],
        };
      },
    };
    const simulation = await circuit.createSimulation({ executor });
    await rejectsRuntime(simulation.step(), "invalid-rng");
    assert.equal(simulation.tick, 0);
    assert.equal(simulation.device(event).rng, null);
  }
});




test("объявленный main вызывается на каждом шаге", async () => {
  class Counter extends EventCombinator {
    main() {
      this.state.ticks = [...(this.state.ticks ?? []), this.tick];
    }
  }
  const always = new Circuit();
  const wire = always.network("red_1");
  const steady = new Counter({});
  always.add(source({ red_output: wire }, [count(A, 3)]));
  always.add(steady);
  const ticking = await always.createSimulation();
  await steps(ticking, 3);
  assert.deepEqual(ticking.device(steady).state.ticks, [0, 1, 2]);
});











test("снимок отвергает повреждённую форму и не сдвигает границу", async () => {
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  circuit.add(source({ red_output: red }, [count(A, 2)]));
  const event = new EventCombinator({ state: { n: 1 } });
  circuit.add(event);
  const plain = { participate: true };
  circuit.add(plain);
  const simulation = await circuit.createSimulation();
  await simulation.step();
  const good = simulation.capture();
  const tick = simulation.tick;
  const broken = [
    null,
    [],
    { ...good, extra: 1 },
    { ...good, profile: "space-age" },
    { ...good, gameVersion: "0" },
    { ...good, tick: -1 },
    { ...good, tick: 1.5 },
    { ...good, networks: {} },
    { ...good, devices: {} },
    { ...good, networks: [null] },
    { ...good, networks: [{ ...good.networks[0], extra: 1 }] },
    { ...good, networks: [{ id: "missing", signals: [] }] },
    { ...good, networks: [good.networks[0], good.networks[0]] },
    { ...good, networks: [] },
    { ...good, networks: [{ id: good.networks[0].id, signals: {} }] },
    { ...good, networks: [{ id: good.networks[0].id, signals: [{ signal: { type: A.type, name: A.name, quality: A.quality }, constant: 1.5 }] }] },
    { ...good, networks: [{ id: good.networks[0].id, signals: [{ signal: { type: "no", name: "no", quality: "normal" }, constant: 1 }] }] },
    { ...good, devices: [null] },
    { ...good, devices: [{ ...good.devices[0], extra: true }] },
    { ...good, devices: [{ ...good.devices[0], id: "missing" }] },
    { ...good, devices: [good.devices[0], good.devices[0], good.devices[1]] },
    { ...good, devices: [good.devices[0]] },
  ];
  for (const snapshot of broken) {
    await assert.rejects(simulation.restore(snapshot));
    assert.equal(simulation.tick, tick);
    assert.equal(simulation.read(red, A), 2);
  }
  const eventSnap = good.devices.find((item) => item.id === circuit.deviceId(event));
  const plainSnap = good.devices.find((item) => item.id === circuit.deviceId(plain));
  const constantSnap = good.devices.find((item) => item !== eventSnap && item !== plainSnap);
  const more = [
    { ...good, devices: good.devices.map((item) => (item === constantSnap ? { ...item, state: {} } : item)) },
    { ...good, devices: good.devices.map((item) => (item === eventSnap ? { ...item, rng: -1 } : item)) },
    { ...good, devices: good.devices.map((item) => (item === plainSnap ? { ...item, rng: 1 } : item)) },
    { ...good, devices: good.devices.map((item) => (item === eventSnap ? { ...item, seenInputs: 1 } : item)) },
    { ...good, devices: good.devices.map((item) => (item === eventSnap ? { ...item, wakes: [-1] } : item)) },
    { ...good, devices: good.devices.map((item) => (item === eventSnap ? { ...item, messages: {} } : item)) },
    { ...good, devices: good.devices.map((item) => (item === eventSnap ? { ...item, messages: [envelope({ type: "" })] } : item)) },
    { ...good, devices: good.devices.map((item) => (item === eventSnap ? { ...item, messages: [envelope({ from: 1 })] } : item)) },
    { ...good, devices: good.devices.map((item) => (item === eventSnap ? { ...item, messages: [envelope({ sentTick: -1 })] } : item)) },
    { ...good, networks: [{ id: good.networks[0].id, signals: [{ signal: { type: "", name: A.name, quality: "normal" }, constant: 1 }] }] },
    { ...good, devices: good.devices.map((item) => (item === eventSnap ? { ...item, pulses: {} } : item)) },
    { ...good, devices: good.devices.map((item) => (item === eventSnap ? { ...item, pulses: [{ color: "blue", start: 0, end: 1, signals: [] }] } : item)) },
    { ...good, devices: good.devices.map((item) => (item === eventSnap ? { ...item, pulses: [{ color: "red", start: 2, end: 1, signals: [] }] } : item)) },
    { ...good, devices: good.devices.map((item) => (item === eventSnap ? { ...item, output: [] } : item)) },
  ];
  for (const snapshot of more) {
    await assert.rejects(simulation.restore(snapshot), (error) => error instanceof RuntimeError || error instanceof ConfigError);
    assert.equal(simulation.tick, tick);
  }
  const copy = JSON.parse(JSON.stringify(good));
  copy.devices[0].output.red[0].constant = 0;
  await simulation.restore(copy);
  await simulation.restore(good);
  assert.equal(simulation.read(red, A), 2);
});

test("повтор снимка и занятый шаг не смешивают init", async () => {
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const event = {
    participate: true,
    red_output: red,
    state: { n: 1 },
  };
  const executor = {
    replayInit: true,
    prepare(request) {
      if (request.phase === "init") {
        return {
          runId: request.runId,
          revision: request.revision,
          stepId: request.stepId,
          phase: request.phase,
          tick: request.tick,
          devices: [{ id: circuit.deviceId(event), state: { n: request.devices[0].state.n ?? 1 } }],
        };
      }
      return gate.then(() => {
        throw new Error("late");
      });
    },
  };
  circuit.add(event);
  const simulation = await circuit.createSimulation({ executor });
  const running = simulation.step();
  await rejectsRuntime(simulation.restore(simulation.capture()), "step-busy");
  await rejectsRuntime(simulation.step(), "step-busy");
  release();
  await assert.rejects(running, (error) => error.message === "late");
  assert.equal(simulation.tick, 0);
  const failing = {
    replayInit: true,
    prepare() {
      throw new Error("init-broke");
    },
  };
  const again = new Circuit();
  const block = { participate: true, state: { n: 4 } };
  again.add(block);
  again.add(source({ red_output: again.network("red_1") }, [count(A, 6)]));
  const started = await again.createSimulation({
    executor: {
      replayInit: true,
      prepare(request) {
        if (request.phase === "init" && request.runId === 1) {
          return {
            runId: request.runId,
            revision: request.revision,
            stepId: request.stepId,
            phase: request.phase,
            tick: request.tick,
            devices: [{ id: again.deviceId(block), state: { n: 4 }, wake: [2] }],
          };
        }
        if (request.phase === "step") {
          return {
            runId: request.runId,
            revision: request.revision,
            stepId: request.stepId,
            phase: request.phase,
            tick: request.tick,
            devices: [],
          };
        }
        return failing.prepare();
      },
    },
  });
  await started.step().catch(() => {});
  assert.equal(started.tick, 1);
  await assert.rejects(started.reset(), (error) => error.message === "init-broke");
  assert.equal(started.tick, 1);
  assert.equal(started.read(again.network("red_1"), A), 6);
});

test("поздний init reset 2 не заменяет state reset 3", async () => {
  const circuit = new Circuit();
  const block = { participate: true, state: { n: 0 } };
  circuit.add(block);
  const id = circuit.deviceId(block);
  const inits = [];
  const executor = {
    replayInit: true,
    prepare(request) {
      if (request.phase === "step") {
        return {
          runId: request.runId,
          revision: request.revision,
          stepId: request.stepId,
          phase: request.phase,
          tick: request.tick,
          devices: [{ id, state: { n: request.tick + 1 } }],
        };
      }
      return new Promise((resolve, reject) => {
        inits.push({ request, resolve, reject });
      });
    },
  };
  const starting = circuit.createSimulation({ executor, historyLimit: 4 });
  const opened = inits[0];
  opened.resolve({
    runId: opened.request.runId,
    revision: opened.request.revision,
    stepId: opened.request.stepId,
    phase: opened.request.phase,
    tick: opened.request.tick,
    devices: [{ id, state: { n: opened.request.runId } }],
  });
  const simulation = await starting;
  await simulation.step();
  const older = simulation.reset();
  const newer = simulation.reset();
  await rejectsRuntime(simulation.step(), "step-busy");
  await rejectsRuntime(simulation.restore(simulation.capture()), "step-busy");
  const third = inits[2];
  third.resolve({
    runId: third.request.runId,
    revision: third.request.revision,
    stepId: third.request.stepId,
    phase: third.request.phase,
    tick: third.request.tick,
    devices: [{ id, state: { n: third.request.runId } }],
  });
  await newer;
  assert.equal(simulation.runId, 3);
  assert.equal(simulation.device(block).state.n, 3);
  assert.deepEqual(simulation.historyTicks(), [0]);
  const second = inits[1];
  second.resolve({
    runId: second.request.runId,
    revision: second.request.revision,
    stepId: second.request.stepId,
    phase: second.request.phase,
    tick: second.request.tick,
    devices: [{ id, state: { n: second.request.runId } }],
  });
  await rejectsRuntime(older, "step-cancelled");
  assert.equal(simulation.device(block).state.n, 3);
  assert.equal(simulation.runId, 3);
  assert.deepEqual(simulation.historyTicks(), [0]);
  assert.equal(simulation.tick, 0);
});

const quietChange = { every_tick: false, input_changed: true };



test("фронт на границе 20 публикует выход на 25, импульс живёт один тик", async () => {
  const circuit = new Circuit();
  const { edge, red4 } = addEdge(circuit);
  const simulation = await circuit.createSimulation();
  await proveEdge(simulation, edge, red4, circuit);
});

function mul(signal, factor, ports, returned) {
  return new Arithmetic({
    ...ports,
    left_operand: { red: ports.red_input ? true : false, green: ports.green_input ? true : false, signal },
    right_operand: { constant: factor },
    operation: Arithmetic.Operation.MUL,
    return: returned,
  });
}

function phaseCircuit(order = "forward") {
  class Scenario extends EventCombinator {
    init() {
      this.state.log = [];
      this.state.beforeB = null;
      this.state.afterB = null;
    }

    before() {
      this.state.log.push(`before:${this.tick}`);
    }

    main() {
      this.state.log.push(`main:${this.tick}`);
      this.state.readB = Network.red_1.get(B);
      if (this.tick === 10) {
        Network.red_1.set(A, 1);
        Network.green_1.set(C, 5);
      }
    }

    after() {
      this.state.log.push(`after:${this.tick}`);
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const later = circuit.network("green_1");
  const follow = circuit.network("green_2");
  const copy = circuit.network("red_2");
  const event = new Scenario({});
  const first = mul(A, 2, { red_input: red, red_output: red }, B);
  const second = mul(B, 3, { red_input: red, green_output: follow }, C);
  const watcher = mul(C, 1, { green_input: later, red_output: copy }, A);
  const devices = order === "forward"
    ? [event, first, second, watcher]
    : [watcher, second, first, event];
  for (const device of devices) circuit.add(device);
  circuit.setEventNetworks(event, [
    { name: "red_1", network: red },
    { name: "green_1", network: later },
  ]);
  return { circuit, event, red, later, follow, copy };
}

async function phaseTrace(scheduler, order) {
  const built = phaseCircuit(order);
  const simulation = await built.circuit.createSimulation({ scheduler });
  const frames = [];
  for (let step = 0; step < 12; step += 1) {
    await simulation.step();
    frames.push({
      tick: simulation.tick,
      a: simulation.read(built.red, A),
      b: simulation.read(built.red, B),
      follow: simulation.read(built.follow, C),
      later: simulation.read(built.later, C),
      copy: simulation.read(built.copy, A),
      readB: simulation.device(built.event).state.readB,
      log: simulation.device(built.event).state.log.slice(),
    });
  }
  return { simulation, ...built, frames };
}

test("main на чтении тика 10 публикует запись на 11, комбинатор отвечает на 12", async () => {
  const full = await phaseTrace("full", "forward");
  const optimized = await phaseTrace("optimized", "forward");
  const reversed = await phaseTrace("full", "reverse");
  assert.deepEqual(optimized.frames, full.frames);
  assert.deepEqual(reversed.frames, full.frames);
  const at10 = full.frames[9];
  const at11 = full.frames[10];
  const at12 = full.frames[11];
  assert.equal(at10.tick, 10);
  assert.equal(at10.log.includes("before:10"), false);
  assert.equal(at10.log.includes("after:10"), false);
  assert.equal(at10.log.filter((item) => item.startsWith("main:")).length, 10);
  assert.equal(at10.log[9], "main:9");
  assert.equal(at10.readB, 0);
  assert.equal(at10.a, 0);
  assert.equal(at10.b, 0);
  assert.equal(at10.follow, 0);
  assert.equal(at10.later, 0);
  assert.equal(at10.copy, 0);
  assert.equal(at11.a, 1);
  assert.equal(at11.b, 0);
  assert.equal(at11.later, 5);
  assert.equal(at11.copy, 0);
  assert.equal(at11.readB, 0);
  assert.equal(at11.log.at(-1), "main:10");
  assert.equal(at12.a, 1);
  assert.equal(at12.b, 2);
  assert.equal(at12.follow, 0);
  assert.equal(at12.later, 5);
  assert.equal(at12.copy, 5);
  assert.equal(at12.readB, 0);

  const held = phaseCircuit();
  const simulation = await held.circuit.createSimulation();
  for (let step = 0; step < 10; step += 1) await simulation.step();
  const saved = simulation.capture();
  const stored = saved.devices.find((item) => item.id === held.circuit.deviceId(held.event));
  assert.equal(stored.deferred, undefined);
  assert.equal(simulation.tick, 10);
  assert.equal(simulation.read(held.later, C), 0);
  assert.equal(simulation.read(held.red, A), 0);
  await simulation.step();
  assert.equal(simulation.tick, 11);
  assert.equal(simulation.read(held.later, C), 5);
  assert.equal(simulation.read(held.red, A), 1);
  assert.equal(simulation.read(held.red, B), 0);
  await simulation.restore(saved);
  assert.equal(simulation.tick, 10);
  assert.equal(simulation.read(held.later, C), 0);
  assert.equal(simulation.read(held.red, A), 0);
  await simulation.step();
  assert.equal(simulation.tick, 11);
  assert.equal(simulation.read(held.later, C), 5);
  assert.equal(simulation.read(held.red, B), 0);
  await simulation.step();
  assert.equal(simulation.tick, 12);
  assert.equal(simulation.read(held.red, B), 2);
  assert.equal(simulation.read(held.follow, C), 0);
  assert.equal(simulation.read(held.copy, A), 5);
});


function attach(circuit, device, wires) {
  circuit.setEventNetworks(device, wires.map((wire) => ({ name: wire.name, network: wire.network })));
}

function assembledClass(source, name) {
  const parsed = parseEventDeclarations(source);
  assert.equal(parsed.ok, true, parsed.diagnostics.map((item) => item.message).join("\n"));
  const rewritten = rewriteDeclarationHeaders(source, parsed.declarations);
  return new Function(
    "EventCombinator",
    "Signal",
    "Network",
    `"use strict";\n${rewritten}\nreturn ${name};`,
  )(EventCombinator, Signal, Network);
}

test("Network читает снимок фазы и пишет только вклад сценария", async () => {
  class Primary extends EventCombinator {
    init() {
      this.state.trace = [];
      this.state.during = null;
      this.state.missing = null;
      this.state.snapshot = null;
      this.state.frozen = false;
    }

    main() {
      const rows = Network.green_1.read();
      this.state.trace.push([this.tick, "main", Network.green_1.get(A), Network.green_1.get(C), Network.red_1.get(B)]);
      if (this.tick === 1) {
        this.state.missing = Network.green_1.get(B);
        this.state.snapshot = rows.map((row) => [row.signal.name, row.constant]);
        this.state.frozen = Object.isFrozen(rows) && rows.every((row) => Object.isFrozen(row));
        Network.green_1.set(A, 1);
        Network.green_1.set(C, 5);
        this.state.during = Network.green_1.get(A);
      }
      if (this.tick === 3) Network.green_1.clear();
    }
  }
  class Other extends EventCombinator {
    main() {
      if (this.tick === 1) Network.green_1.pulse(A, 5, 1);
      if (this.tick === 2) Network.green_1.set(A, 7);
      if (this.tick === 4) Network.green_1.set(A, 0);
    }
  }
  function build() {
    const circuit = new Circuit();
    const green = circuit.network("green_1");
    const red = circuit.network("red_1");
    const primary = new Primary({});
    const other = new Other({});
    const constant = source({ green_output: green }, [count(A, 3)]);
    const mirror = mul(A, 1, { green_input: green, red_output: red }, B);
    circuit.add(constant);
    circuit.add(primary);
    circuit.add(other);
    circuit.add(mirror);
    attach(circuit, primary, [
      { name: "green_1", network: green },
      { name: "red_1", network: red },
    ]);
    attach(circuit, other, [{ name: "green_1", network: green }]);
    return { circuit, primary, green, red };
  }
  async function framesOf(scheduler) {
    const built = build();
    const simulation = await built.circuit.createSimulation({ scheduler });
    const frames = [];
    for (let step = 0; step < 4; step += 1) {
      await simulation.step();
      frames.push({
        tick: simulation.tick,
        a: simulation.read(built.green, A),
        c: simulation.read(built.green, C),
        b: simulation.read(built.red, B),
      });
    }
    return { frames, state: simulation.device(built.primary).state };
  }
  const full = await framesOf("full");
  const optimized = await framesOf("optimized");
  assert.deepEqual(optimized.frames, full.frames);
  assert.deepEqual(optimized.state.trace, full.state.trace);
  assert.deepEqual(full.frames, [
    { tick: 1, a: 3, c: 0, b: 3 },
    { tick: 2, a: 9, c: 5, b: 3 },
    { tick: 3, a: 11, c: 5, b: 9 },
    { tick: 4, a: 10, c: 0, b: 11 },
  ]);
  assert.deepEqual(full.state.trace, [
    [0, "main", 3, 0, 0],
    [1, "main", 3, 0, 3],
    [2, "main", 9, 5, 3],
    [3, "main", 11, 5, 9],
  ]);
  assert.equal(full.state.during, 3);
  assert.equal(full.state.missing, 0);
  assert.deepEqual(full.state.snapshot, [["signal-A", 3]]);
  assert.equal(full.state.frozen, true);
});

test("set заменяет один канал вклада, ноль снимает его", async () => {
  class Writer extends EventCombinator {
    main() {
      if (this.tick === 1) {
        Network.green_1.set(A, 1);
        Network.green_1.set(A, 4);
        Network.green_1.set(B, 2);
      }
      if (this.tick === 2) Network.green_1.set(A, 0);
    }
  }
  const circuit = new Circuit();
  const green = circuit.network("green_1");
  const writer = new Writer({});
  circuit.add(writer);
  attach(circuit, writer, [{ name: "green_1", network: green }]);
  const simulation = await circuit.createSimulation();
  await simulation.step();
  assert.equal(simulation.read(green, A), 0);
  assert.equal(simulation.read(green, B), 0);
  await simulation.step();
  assert.equal(simulation.read(green, A), 4);
  assert.equal(simulation.read(green, B), 2);
  await simulation.step();
  assert.equal(simulation.read(green, A), 0);
  assert.equal(simulation.read(green, B), 2);
});

test("собранный блок: set(signal) удерживает 1, затем -2 и 0 оставляют чужой вклад", async () => {
  const hold = `Hold {
  main() {
    const channel = Signal.Signals.signal_A;
    if (this.tick === 1) Network.green_1.set(channel);
    if (this.tick === 2) Network.green_1.set(channel, -2);
    if (this.tick === 3) Network.green_1.set(channel, 0);
  }
}
`;
  const keeper = `Keeper {
  main() {
    if (this.tick === 1) Network.green_1.set(Signal.Signals.signal_B, 6);
  }
}
`;
  async function framesOf(scheduler) {
    const circuit = new Circuit();
    const green = circuit.network("green_1");
    const Hold = assembledClass(hold, "Hold");
    const Keeper = assembledClass(keeper, "Keeper");
    const writer = new Hold({});
    const other = new Keeper({});
    circuit.add(source({ green_output: green }, [count(A, 3)]));
    circuit.add(writer);
    circuit.add(other);
    attach(circuit, writer, [{ name: "green_1", network: green }]);
    attach(circuit, other, [{ name: "green_1", network: green }]);
    const simulation = await circuit.createSimulation({ scheduler });
    const frames = [];
    for (let step = 0; step < 4; step += 1) {
      await simulation.step();
      frames.push({
        tick: simulation.tick,
        a: simulation.read(green, A),
        b: simulation.read(green, B),
      });
    }
    return frames;
  }
  const full = await framesOf("full");
  const optimized = await framesOf("optimized");
  assert.deepEqual(optimized, full);
  assert.deepEqual(full, [
    { tick: 1, a: 3, b: 0 },
    { tick: 2, a: 4, b: 6 },
    { tick: 3, a: 1, b: 6 },
    { tick: 4, a: 3, b: 6 },
  ]);
});

test("собранный блок отклоняет set(), null, строку и число вне int32", async () => {
  const cases = [
    ["EmptyCall", "Network.green_1.set();", "invalid-signal"],
    ["NullValue", "Network.green_1.set(Signal.Signals.signal_A, null);", "invalid-constant"],
    ["TextValue", "Network.green_1.set(Signal.Signals.signal_A, \"1\");", "invalid-constant"],
    ["WideValue", `Network.green_1.set(Signal.Signals.signal_A, ${INT32_MAX + 1});`, "invalid-constant"],
    ["Fraction", "Network.green_1.set(Signal.Signals.signal_A, 1.5);", "invalid-constant"],
  ];
  for (const [name, call, code] of cases) {
    const sourceText = `${name} {\n  main() {\n    ${call}\n  }\n}\n`;
    const circuit = new Circuit();
    const green = circuit.network("green_1");
    const Writer = assembledClass(sourceText, name);
    const writer = new Writer({});
    circuit.add(source({ green_output: green }, [count(A, 3), count(B, 5)]));
    circuit.add(writer);
    attach(circuit, writer, [{ name: "green_1", network: green }]);
    const simulation = await circuit.createSimulation();
    await rejectsCode(simulation.step(), code);
    assert.equal(simulation.tick, 0);
    assert.equal(simulation.read(green, A), 3);
    assert.equal(simulation.read(green, B), 5);
  }
});

test("сумма Network и константы складывается по int32", async () => {
  class Writer extends EventCombinator {
    main() {
      if (this.tick === 1) Network.green_1.set(A, 1);
    }
  }
  const circuit = new Circuit();
  const green = circuit.network("green_1");
  const writer = new Writer({});
  circuit.add(source({ green_output: green }, [count(A, INT32_MAX)]));
  circuit.add(writer);
  attach(circuit, writer, [{ name: "green_1", network: green }]);
  const simulation = await circuit.createSimulation();
  await simulation.step();
  assert.equal(simulation.read(green, A), INT32_MAX);
  await simulation.step();
  assert.equal(simulation.read(green, A), INT32_MIN);
});

test("Network.green_1 разных областей — разные провода", async () => {
  class Side extends EventCombinator {
    main() {
      try {
        Network.green_s2_1.get(A);
        this.state.foreign = "visible";
      } catch (error) {
        this.state.foreign = error.code;
      }
      if (this.tick === 1) Network.green_1.set(A, this.state.amount);
    }
  }
  const circuit = new Circuit();
  const north = circuit.network("green_1");
  const south = circuit.network("green_s2_1");
  const left = new Side({ state: { amount: 1 } });
  const right = new Side({ state: { amount: 7 } });
  circuit.add(left);
  circuit.add(right);
  attach(circuit, left, [{ name: "green_1", network: north }]);
  attach(circuit, right, [{ name: "green_1", network: south }]);
  const stray = new EventCombinator({});
  circuit.add(stray);
  throwsCode(() => circuit.setEventNetworks(stray, [{ name: "blue_1", network: north }]), "invalid-network");
  throwsCode(() => circuit.setEventNetworks(stray, [{ name: "red_1", network: north }]), "wrong-color");
  const simulation = await circuit.createSimulation();
  await simulation.step();
  assert.equal(simulation.read(north, A), 0);
  assert.equal(simulation.read(south, A), 0);
  await simulation.step();
  assert.equal(simulation.read(north, A), 1);
  assert.equal(simulation.read(south, A), 7);
  assert.equal(simulation.device(left).state.foreign, "unknown-network");
  assert.equal(simulation.device(right).state.foreign, "unknown-network");
});

test("чтение Network вне шага, в init и по чужому имени останавливает запись", async () => {
  assert.throws(
    () => Network.green_1.get(A),
    (error) => error instanceof RuntimeError && error.code === "inactive-script",
  );
  class Early extends EventCombinator {
    init() {
      Network.green_1.get(A);
    }
  }
  class Missing extends EventCombinator {
    main() {
      Network.green_9.get(A);
    }
  }
  class Short extends EventCombinator {
    main() {
      Network.green_1.pulse(A, 1, 0);
    }
  }
  const early = new Circuit();
  const green = early.network("green_1");
  const first = new Early({});
  early.add(source({ green_output: green }, [count(A, 3)]));
  early.add(first);
  attach(early, first, [{ name: "green_1", network: green }]);
  await rejectsRuntime(early.createSimulation(), "forbidden-read");

  const missing = new Circuit();
  const wire = missing.network("green_1");
  const second = new Missing({});
  missing.add(source({ green_output: wire }, [count(A, 3)]));
  missing.add(second);
  attach(missing, second, [{ name: "green_1", network: wire }]);
  const simulation = await missing.createSimulation();
  await rejectsRuntime(simulation.step(), "unknown-network");
  assert.equal(simulation.tick, 0);
  assert.equal(simulation.read(wire, A), 3);

  const pulse = new Circuit();
  const held = pulse.network("green_1");
  const third = new Short({});
  pulse.add(third);
  attach(pulse, third, [{ name: "green_1", network: held }]);
  const failed = await pulse.createSimulation();
  await rejectsRuntime(failed.step(), "invalid-pulse");
  assert.equal(failed.tick, 0);
  assert.equal(failed.read(held, A), 0);
});
