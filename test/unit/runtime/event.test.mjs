import assert from "node:assert/strict";
import test from "node:test";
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

test("конструктор проверяет настройки и не запускает сценарий", () => {
  let calls = 0;
  class Probe extends EventCombinator {
    init() {
      calls += 1;
    }
  }
  const event = new Probe({});
  assert.equal(calls, 0);
  assert.equal(event.participate, true);
  assert.deepEqual(event.runMode, { every_tick: true, input_changed: false });
  assert.deepEqual(event.state, {});
  event.state = { n: 1 };
  assert.deepEqual(event.state, { n: 1 });
  const quiet = new Probe({ run: { every_tick: false, input_changed: false }, state: { ok: true } });
  assert.equal(quiet.state.ok, true);
  assert.throws(() => quiet.tick, (error) => error instanceof RuntimeError && error.code === "inactive-script");
  assert.throws(() => quiet.readSignal(A, redOnly), (error) => error instanceof RuntimeError && error.code === "inactive-script");
  assert.throws(() => { quiet.tick = 1; }, (error) => error instanceof RuntimeError && error.code === "readonly");
  for (const config of [undefined, null, [], "x", 1]) {
    throwsCode(() => new Probe(config), "invalid-event-config");
  }
  throwsCode(() => new Probe({ peers: {} }), "invalid-event-config");
  throwsCode(() => new Probe({ red_input: "red_1" }), "invalid-port");
  throwsCode(() => new Probe({ green_output: 1 }), "invalid-port");
  throwsCode(() => new Probe({ red_output: [] }), "invalid-port");
  throwsCode(() => new Probe({ state: undefined }), "invalid-state");
  for (const run of [null, [], 1, {}, { every_tick: true }, { every_tick: true, input_changed: false, extra: 1 }, { every_tick: 1, input_changed: false }]) {
    throwsCode(() => new Probe({ run }), "invalid-run");
  }
});

test("ER-01 init и константа дают A=5 независимо от порядка", async () => {
  class Hold extends EventCombinator {
    init() {
      this.setOutput(output(true, false, [count(A, 2)]));
    }
  }
  for (const eventsFirst of [true, false]) {
    const circuit = new Circuit();
    const red = circuit.network("red_1");
    const event = new Hold({ red_output: red, run: { every_tick: false, input_changed: false } });
    const constant = source({ red_output: red }, [count(A, 3)]);
    if (eventsFirst) {
      circuit.add(event);
      circuit.add(constant);
    } else {
      circuit.add(constant);
      circuit.add(event);
    }
    const simulation = await circuit.createSimulation();
    assert.equal(simulation.tick, 0);
    assert.equal(simulation.read(red, A), 5);
  }
});

test("ER-02 чтение в init отменяет весь старт", async () => {
  let first = 0;
  class First extends EventCombinator {
    init() {
      first += 1;
      this.setOutput(output(true, false, [count(A, 2)]));
    }
  }
  class Second extends EventCombinator {
    init() {
      this.readSignals(redOnly);
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const spare = circuit.network("green_spare");
  circuit.add(new First({ red_output: red }));
  circuit.add(new Second({ red_input: red }));
  await rejectsRuntime(circuit.createSimulation(), "forbidden-read");
  assert.equal(first, 1);
  assert.equal(circuit.network("green_spare"), spare);
  assert.equal(circuit.network("red_1"), red);
});

test("ER-03 вход неизменяем, выход виден следующему вычислителю на следующем тике", async () => {
  class Mirror extends EventCombinator {
    main() {
      const seen = this.readSignals(redOnly);
      assert.equal(Object.isFrozen(seen), true);
      assert.throws(() => {
        seen[0].constant = 0;
      }, TypeError);
      this.state.value = this.readSignal(A, redOnly);
      this.setOutput(output(false, true, [count(B, this.state.value)]));
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const green = circuit.network("green_1");
  circuit.add(source({ red_output: red }, [count(A, 3)]));
  circuit.add(new Mirror({ red_input: red, green_output: green }));
  circuit.add(computed({ green_input: green, red_output: red }, (view) => ({
    signals: [count(C, view.read(B, greenOnly))],
  })));
  const simulation = await circuit.createSimulation();
  assert.equal(simulation.read(red, A), 3);
  assert.equal(simulation.read(green, B), 0);
  await simulation.step();
  assert.equal(simulation.read(green, B), 3);
  assert.equal(simulation.read(red, C), 0);
  await simulation.step();
  assert.equal(simulation.read(red, C), 3);
  assert.equal(simulation.read(red, A), 3);
});

test("ER-04 ER-05 импульс живёт заданное число границ без main", async () => {
  class Pulse extends EventCombinator {
    init() {
      this.setOutput(output(true, false, [count(A, 2)]));
      this.wakeAt(0);
    }

    main() {
      this.state.runs = (this.state.runs ?? 0) + 1;
      this.pulse(output(true, false, [count(A, 3)]), 2);
    }
  }
  class Short extends EventCombinator {
    init() {
      this.pulse(output(true, false, [count(A, 4)]));
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const event = new Pulse({ red_output: red, run: { every_tick: false, input_changed: false } });
  circuit.add(event);
  const simulation = await circuit.createSimulation();
  const trace = [simulation.read(red, A)];
  for (let step = 0; step < 3; step += 1) {
    await simulation.step();
    trace.push(simulation.read(red, A));
  }
  assert.deepEqual(trace, [2, 5, 5, 2]);
  assert.equal(simulation.device(event).state.runs, 1);

  const other = new Circuit();
  const wire = other.network("red_1");
  other.add(new Short({ red_output: wire, run: { every_tick: false, input_changed: false } }));
  const short = await other.createSimulation();
  assert.equal(short.read(wire, A), 4);
  await short.step();
  assert.equal(short.read(wire, A), 0);
});

test("ER-06 пересечение импульсов суммируется, сроки независимы", async () => {
  class Mix extends EventCombinator {
    init() {
      this.setOutput(output(true, false, [count(A, 2)]));
      this.pulse(output(true, false, [count(A, 3)]), 2);
      this.pulse(output(true, false, [count(A, 4)]), 1);
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  circuit.add(new Mix({ red_output: red, run: { every_tick: false, input_changed: false } }));
  const simulation = await circuit.createSimulation();
  assert.equal(simulation.read(red, A), 9);
  await simulation.step();
  assert.equal(simulation.read(red, A), 5);
  await simulation.step();
  assert.equal(simulation.read(red, A), 2);
});

test("ER-07 ER-08 ER-10 удержание заменяется, импульс переживает set", async () => {
  class Replace extends EventCombinator {
    init() {
      this.setOutput(output(true, false, [count(A, 1), count(B, 2)]));
      this.setOutput(output(true, false, [count(A, 3)]));
      this.setOutput(output(false, true, [count(C, 4)]));
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const green = circuit.network("green_1");
  circuit.add(new Replace({ red_output: red, green_output: green, run: { every_tick: false, input_changed: false } }));
  const replaced = await circuit.createSimulation();
  assert.equal(replaced.read(red, A), 3);
  assert.equal(replaced.read(red, B), 0);
  assert.equal(replaced.read(green, C), 4);

  class ClearHold extends EventCombinator {
    init() {
      this.setOutput(output(true, false, [count(A, 2)]));
      this.pulse(output(true, false, [count(A, 3)]), 3);
      this.wakeAt(0);
    }

    main() {
      this.setOutput(output(true, false, []));
    }
  }
  const second = new Circuit();
  const wire = second.network("red_1");
  second.add(new ClearHold({ red_output: wire, run: { every_tick: false, input_changed: false } }));
  const cleared = await second.createSimulation();
  assert.equal(cleared.read(wire, A), 5);
  await cleared.step();
  assert.equal(cleared.read(wire, A), 3);
  await cleared.step();
  assert.equal(cleared.read(wire, A), 3);
  await cleared.step();
  assert.equal(cleared.read(wire, A), 0);

  class KeepPulse extends EventCombinator {
    init() {
      this.setOutput(output(true, false, [count(A, 1)]));
      this.pulse(output(true, false, [count(A, 3)]), 2);
      this.setOutput(output(true, false, [count(A, 4)]));
    }
  }
  const third = new Circuit();
  const kept = third.network("red_1");
  third.add(new KeepPulse({ red_output: kept, run: { every_tick: false, input_changed: false } }));
  const simulation = await third.createSimulation();
  assert.equal(simulation.read(kept, A), 7);
  await simulation.step();
  assert.equal(simulation.read(kept, A), 7);
  await simulation.step();
  assert.equal(simulation.read(kept, A), 4);
});

test("ER-09 порядок clear и pulse в одном main", async () => {
  class Order extends EventCombinator {
    init() {
      this.pulse(output(true, false, [count(A, 3)]), 2);
      if (this.state.order === "pulse-clear") this.clearOutput(redOnly);
      if (this.state.order === "clear-pulse") {
        this.clearOutput(redOnly);
        this.pulse(output(true, false, [count(B, 4)]), 2);
      }
    }
  }
  const empty = new Circuit();
  const red = empty.network("red_1");
  empty.add(new Order({
    red_output: red,
    state: { order: "pulse-clear" },
    run: { every_tick: false, input_changed: false },
  }));
  const cleared = await empty.createSimulation();
  assert.equal(cleared.read(red, A), 0);
  assert.equal(cleared.device(empty.devices[0]).pulses.length, 0);

  const next = new Circuit();
  const wire = next.network("red_1");
  next.add(new Order({
    red_output: wire,
    state: { order: "clear-pulse" },
    run: { every_tick: false, input_changed: false },
  }));
  const created = await next.createSimulation();
  assert.equal(created.read(wire, B), 4);
  assert.equal(created.device(next.devices[0]).pulses.length, 1);
});

test("оба цвета одного вызова получают независимые копии", async () => {
  class Both extends EventCombinator {
    init() {
      this.setOutput(output(true, true, [count(C, 3)]));
      this.pulse(output(true, true, [count(A, 1)]), 2);
      this.pulse(output(false, true, [count(B, 2)]), 1);
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const green = circuit.network("green_1");
  circuit.add(new Both({
    red_output: red,
    green_output: green,
    run: { every_tick: false, input_changed: false },
  }));
  const simulation = await circuit.createSimulation();
  assert.equal(simulation.read(red, C), 3);
  assert.equal(simulation.read(green, C), 3);
  assert.equal(simulation.read(red, A), 1);
  assert.equal(simulation.read(green, A), 1);
  assert.equal(simulation.read(green, B), 2);
  assert.equal(simulation.read(red, B), 0);
  await simulation.step();
  assert.equal(simulation.read(green, B), 0);
  assert.equal(simulation.read(red, A), 1);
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

test("две новые границы сортируются, readSignals в init запрещён, пустой rng отклоняется", async () => {
  class Plan extends EventCombinator {
    init() {
      this.wakeAt(8);
      this.wakeAt(9);
      this.wakeAt(0);
      this.setOutput(output(false, true, [count(B, 1)]));
      this.clearOutput({ red: false, green: true });
    }

    main() {
      this.cancelWake(8);
      this.cancelWake(9);
      this.wakeAt(5);
      this.wakeAt(2);
      this.send(this, { type: "list", data: [1, { ok: true }] });
    }
  }
  const circuit = new Circuit();
  const event = new Plan({});
  circuit.add(event);
  const simulation = await circuit.createSimulation();
  simulation.capture();
  assert.deepEqual(simulation.device(event).wakes, [0, 8, 9]);
  await simulation.step();
  assert.deepEqual(simulation.device(event).wakes, [2, 5]);

  class Reads extends EventCombinator {
    init() {
      this.readSignal(A, redOnly);
    }
  }
  const other = new Circuit();
  other.add(new Reads({}));
  await rejectsRuntime(other.createSimulation(), "forbidden-read");

  class Bare extends EventCombinator {
    main() {
      this.random();
    }
  }
  const bare = new Bare({});
  assert.throws(() => runScript(bare, {
    id: "d9",
    phase: "step",
    tick: 0,
    nextTick: 1,
    profile: "base",
    view: {
      state: {},
      rng: null,
      messages: [],
      wakes: [],
      receiverId: null,
      inputs: { red: [], green: [] },
    },
    ids: new Map(),
    byId: new Map(),
  }), (error) => error.code === "invalid-rng");
});

test("ER-11 цвета независимы, false-false ничего не меняет, пустой порт молчит", async () => {
  class Colors extends EventCombinator {
    init() {
      this.setOutput(output(true, false, [count(A, 2)]));
      this.setOutput(output(false, true, [count(B, 5)]));
      this.setOutput(output(false, false, [count(C, 9)]));
      this.clearOutput(neither);
      this.pulse(output(false, false, [count(C, 8)]), 2);
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  circuit.add(new Colors({ red_output: red, run: { every_tick: false, input_changed: false } }));
  const simulation = await circuit.createSimulation();
  assert.equal(simulation.read(red, A), 2);
  assert.equal(simulation.read(red, B), 0);
  assert.equal(simulation.read(red, C), 0);
  const orphan = new Circuit();
  const detached = new Colors({ run: { every_tick: false, input_changed: false } });
  orphan.add(detached);
  const quiet = await orphan.createSimulation();
  assert.equal(quiet.capture().networks.length, 0);
  assert.equal(quiet.device(detached).output.red[0].constant, 2);
  assert.equal(quiet.device(detached).output.green[0].constant, 5);
});

test("ER-12 дубли, ноль и отрицательные складываются по int32", async () => {
  class Sum extends EventCombinator {
    init() {
      this.setOutput(output(true, false, [
        count(A, 1),
        count(A, 2),
        count(B, 5),
        count(B, -5),
        count(C, -2),
      ]));
      this.setOutput(output(false, true, [count(C, INT32_MAX), count(C, 1)]));
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const green = circuit.network("green_1");
  circuit.add(new Sum({ red_output: red, green_output: green, run: { every_tick: false, input_changed: false } }));
  const simulation = await circuit.createSimulation();
  assert.equal(simulation.read(red, A), 3);
  assert.equal(simulation.read(red, B), 0);
  assert.equal(simulation.read(red, C), -2);
  assert.equal(simulation.read(green, A), 0);
  assert.equal(simulation.read(green, C), INT32_MIN);
});

test("ER-13 неверный импульс, сигнал и state не публикуют шаг", async () => {
  let mode = "ok";
  class Probe extends EventCombinator {
    init() {
      this.setOutput(output(true, false, [count(A, 1)]));
    }

    main() {
      if (mode === "zero") this.pulse(output(true, false, [count(B, 1)]), 0);
      if (mode === "negative") this.pulse(output(true, false, [count(B, 1)]), -1);
      if (mode === "fraction") this.pulse(output(true, false, [count(B, 1)]), 1.5);
      if (mode === "meta") this.setOutput(output(true, false, [count(Signal.Meta.signal_each, 1)]));
      if (mode === "mixed") this.setOutput(output(true, false, [1]));
      if (mode === "state") this.state = { bad: undefined };
      if (mode === "profile") {
        this.setOutput(output(true, false, [count(openProfile("space-age").tree.Intermediate.iron_plate, 1)]));
      }
    }
  }
  const cases = [
    ["zero", "invalid-pulse"],
    ["negative", "invalid-pulse"],
    ["fraction", "invalid-pulse"],
    ["meta", "meta-signal"],
    ["mixed", "invalid-signal-count"],
    ["state", "invalid-state"],
    ["profile", "wrong-profile"],
  ];
  for (const [next, code] of cases) {
    mode = next;
    const circuit = new Circuit();
    const red = circuit.network("red_1");
    circuit.add(new Probe({ red_output: red }));
    const simulation = await circuit.createSimulation();
    const before = simulation.capture();
    if (code === "meta-signal" || code === "invalid-signal-count" || code === "wrong-profile") {
      await rejectsCode(simulation.step(), code);
    } else await rejectsRuntime(simulation.step(), code);
    assert.equal(simulation.tick, 0);
    assert.equal(simulation.read(red, A), 1);
    assert.deepEqual(simulation.capture(), before);
  }
});

test("ER-14 every_tick и input_changed дают один main", async () => {
  class Counter extends EventCombinator {
    main() {
      this.state.ticks = [...(this.state.ticks ?? []), this.tick];
    }
  }
  const changed = new Circuit();
  const red = changed.network("red_1");
  const event = new Counter({
    red_input: red,
    run: { every_tick: false, input_changed: true },
  });
  changed.add(event);
  changed.add(computed({ red_output: red }, (view) => ({
    signals: [count(B, view.tick === 0 ? 1 : view.tick === 2 ? 2 : 1)],
  })));
  const simulation = await changed.createSimulation();
  await steps(simulation, 4);
  assert.deepEqual(simulation.device(event).state.ticks, [0, 1, 3]);

  const always = new Circuit();
  const wire = always.network("red_1");
  const steady = new Counter({ red_input: wire });
  always.add(source({ red_output: wire }, [count(A, 3)]));
  always.add(steady);
  const ticking = await always.createSimulation();
  await steps(ticking, 3);
  assert.deepEqual(ticking.device(steady).state.ticks, [0, 1, 2]);

  const pair = new Circuit();
  const left = pair.network("red_1");
  const right = pair.network("green_1");
  const bothInputs = new Counter({
    red_input: left,
    green_input: right,
    run: { every_tick: false, input_changed: true },
  });
  pair.add(bothInputs);
  pair.add(computed({ red_output: left }, () => ({ signals: [count(A, 1)] })));
  pair.add(computed({ green_output: right }, () => ({ signals: [count(B, 1)] })));
  const joined = await pair.createSimulation();
  await steps(joined, 3);
  assert.deepEqual(joined.device(bothInputs).state.ticks, [0, 1]);
});

test("ER-15 wake, вход и сообщение будят один main", async () => {
  class Sender extends EventCombinator {
    init() {
      this.wakeAt(98);
    }

    main() {
      this.send(receiver, { type: "go", data: { n: 1 } });
    }
  }
  class Receiver extends EventCombinator {
    init() {
      this.wakeAt(99);
    }

    main() {
      this.state.ticks = [...(this.state.ticks ?? []), this.tick];
      this.state.next = this.nextTick;
      this.state.inbox = this.messages.getAll().length;
      this.state.input = this.readSignal(B, redOnly);
      if (this.tick === 99) this.setOutput(output(true, false, [count(A, 7)]));
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const receiver = new Receiver({
    red_input: red,
    red_output: red,
    run: { every_tick: false, input_changed: true },
  });
  const sender = new Sender({ run: { every_tick: false, input_changed: false } });
  circuit.add(receiver);
  circuit.add(computed({ red_output: red }, (view) => ({
    signals: view.tick === 98 ? [count(B, 5)] : [],
  })));
  circuit.add(sender);
  circuit.setPeers(sender, { receiver });
  const simulation = await circuit.createSimulation();
  await steps(simulation, 100);
  assert.equal(simulation.tick, 100);
  assert.equal(simulation.read(red, A), 7);
  assert.deepEqual(simulation.device(receiver).state.ticks, [0, 99]);
  assert.equal(simulation.device(receiver).state.next, 100);
  assert.equal(simulation.device(receiver).state.inbox, 1);
  assert.equal(simulation.device(receiver).state.input, 5);
});

test("ER-16 прошлое пробуждение — ошибка, отменённое будущее не наступает", async () => {
  let mode = "current";
  class Waker extends EventCombinator {
    main() {
      if (mode === "current") this.wakeAt(this.tick);
      if (mode === "past") this.wakeAt(0);
      if (mode === "idle") this.state.ready = true;
      if (mode === "fraction") this.wakeAt(1.5);
      if (mode === "text") this.wakeAt("1");
    }
  }
  for (const [next, code] of [["current", "invalid-wake"], ["fraction", "invalid-wake"], ["text", "invalid-wake"]]) {
    mode = next;
    const circuit = new Circuit();
    circuit.add(new Waker({}));
    const simulation = await circuit.createSimulation();
    await rejectsRuntime(simulation.step(), code);
    assert.equal(simulation.tick, 0);
  }
  mode = "idle";
  const later = new Circuit();
  later.add(new Waker({}));
  const simulation = await later.createSimulation();
  await simulation.step();
  mode = "past";
  await rejectsRuntime(simulation.step(), "invalid-wake");
  assert.equal(simulation.tick, 1);

  class Plan extends EventCombinator {
    init() {
      this.wakeAt(0);
      this.wakeAt(3);
      this.wakeAt(3);
    }

    main() {
      this.cancelWake(3);
      this.wakeAt(4);
      this.cancelWake(4);
      this.state.n = (this.state.n ?? 0) + 1;
    }
  }
  const planned = new Circuit();
  const event = new Plan({ run: { every_tick: false, input_changed: false } });
  planned.add(event);
  const run = await planned.createSimulation();
  await steps(run, 5);
  assert.equal(run.device(event).state.n, 1);
  assert.deepEqual(run.device(event).wakes, []);
});

test("ER-17 сообщение шага 0 читается на 1 и влияет на выход на 2", async () => {
  class Sender extends EventCombinator {
    init() {
      this.wakeAt(0);
    }

    main() {
      const data = { trainId: "train-1", nested: { ok: true } };
      this.send(receiver, { type: "train-arrived", data });
      data.trainId = "changed";
      data.nested.ok = false;
    }
  }
  class Receiver extends EventCombinator {
    main() {
      const message = this.messages.getNew();
      const again = this.messages.getNew();
      let frozen = false;
      try {
        message.data.trainId = "mutated";
      } catch (error) {
        frozen = error instanceof TypeError;
      }
      this.state.trainId = message.data.trainId;
      this.state.frozen = frozen && message === again && Object.isFrozen(this.messages) && Object.isFrozen(this.messages.getAll());
      this.setOutput(output(true, false, [count(B, 1)]));
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const sender = new Sender({ run: { every_tick: false, input_changed: false } });
  const receiver = new Receiver({
    red_output: red,
    run: { every_tick: false, input_changed: false },
  });
  circuit.add(sender);
  circuit.add(receiver);
  circuit.setPeers(sender, { receiver });
  const simulation = await circuit.createSimulation();
  await simulation.step();
  assert.equal(simulation.tick, 1);
  assert.equal(simulation.read(red, B), 0);
  const inbox = simulation.device(receiver).messages;
  assert.equal(inbox[0].type, "train-arrived");
  assert.equal(inbox[0].sentTick, 0);
  assert.equal(inbox[0].deliveryTick, 1);
  assert.deepEqual(inbox[0].data, { trainId: "train-1", nested: { ok: true } });
  await simulation.step();
  assert.equal(simulation.tick, 2);
  assert.equal(simulation.read(red, B), 1);
  assert.equal(simulation.device(receiver).state.trainId, "train-1");
  assert.equal(simulation.device(receiver).state.frozen, true);
  assert.deepEqual(simulation.device(receiver).messages, []);
});

test("ER-18 порядок доставки зависит от id, а не от порядка добавления", async () => {
  function build(names) {
    const circuit = new Circuit();
    const red = circuit.network("red_1");
    const receiver = new EventCombinator({
      red_output: red,
      run: { every_tick: false, input_changed: false },
    });
    const senders = names.map((name) => {
      const sender = new class extends EventCombinator {
        init() {
          this.wakeAt(0);
        }

        main() {
          this.send(receiver, { type: name, data: { name } });
          this.send(receiver, { type: `${name}-2`, data: { name } });
          this.setOutput(output(true, false, [count(name === "a" ? A : name === "b" ? B : C, 1)]));
        }
      }({ red_output: red, run: { every_tick: false, input_changed: false } });
      return sender;
    });
    circuit.add(receiver);
    for (const sender of senders) circuit.add(sender);
    for (const sender of senders) circuit.setPeers(sender, { receiver });
    return { circuit, receiver };
  }
  async function inbox(names) {
    const { circuit, receiver } = build(names);
    const simulation = await circuit.createSimulation();
    await simulation.step();
    const messages = simulation.device(receiver).messages;
    const sorted = messages.slice().sort((left, right) => (
      left.from === right.from ? left.sequence - right.sequence : left.from < right.from ? -1 : 1
    ));
    assert.deepEqual(messages, sorted);
    await simulation.step();
    assert.deepEqual(simulation.device(receiver).messages, []);
    return {
      values: [simulation.read(circuit.network("red_1"), A), simulation.read(circuit.network("red_1"), B), simulation.read(circuit.network("red_1"), C)],
      types: messages.map((message) => message.type),
    };
  }
  const forward = await inbox(["a", "b", "c"]);
  const reverse = await inbox(["c", "b", "a"]);
  assert.deepEqual(forward.values, [1, 1, 1]);
  assert.deepEqual(reverse.values, [1, 1, 1]);
  assert.deepEqual(forward.types, ["a", "a-2", "b", "b-2", "c", "c-2"]);
  assert.deepEqual(reverse.types, ["c", "c-2", "b", "b-2", "a", "a-2"]);
  assert.deepEqual(await inbox(["a", "b", "c"]), forward);
});

test("ER-19 чужой получатель и send в init не оставляют сообщение", async () => {
  class Early extends EventCombinator {
    init() {
      this.send(this, { type: "x", data: {} });
    }
  }
  const circuit = new Circuit();
  const spare = circuit.network("green_spare");
  circuit.add(new Early({}));
  await rejectsRuntime(circuit.createSimulation(), "forbidden-send");
  assert.equal(circuit.network("green_spare"), spare);

  const foreign = new Circuit();
  const outsider = new EventCombinator({});
  foreign.add(outsider);
  let mode = "foreign";
  class Sender extends EventCombinator {
    init() {
      this.wakeAt(0);
    }

    main() {
      if (mode === "foreign") this.send(outsider, { type: "x", data: {} });
      if (mode === "object") this.send({}, { type: "x", data: {} });
      if (mode === "text") this.send("red_1", { type: "x", data: {} });
      if (mode === "null") this.send(null, { type: "x", data: {} });
      if (mode === "shape") this.send(receiver, { type: "", data: {} });
      if (mode === "extra") this.send(receiver, { type: "x", data: {}, extra: 1 });
      if (mode === "data") this.send(receiver, { type: "x", data: undefined });
    }
  }
  const home = new Circuit();
  const receiver = new EventCombinator({ run: { every_tick: false, input_changed: false } });
  const sender = new Sender({ run: { every_tick: false, input_changed: false } });
  home.add(receiver);
  home.add(sender);
  home.setPeers(sender, { receiver });
  const simulation = await home.createSimulation();
  for (const [next, code] of [
    ["foreign", "invalid-message"],
    ["object", "invalid-message"],
    ["text", "invalid-message"],
    ["null", "invalid-message"],
    ["shape", "invalid-message"],
    ["extra", "invalid-message"],
    ["data", "invalid-state"],
  ]) {
    mode = next;
    const before = simulation.capture();
    await rejectsRuntime(simulation.step(), code);
    assert.equal(simulation.tick, 0);
    assert.deepEqual(simulation.device(receiver).messages, []);
    assert.deepEqual(simulation.capture(), before);
  }
});

test("ER-20 ошибка после действий восстанавливает весь checkpoint", async () => {
  let fail = true;
  class Actor extends EventCombinator {
    main() {
      this.state.n = 2;
      this.random();
      this.send(receiver, { type: "ping", data: { n: 1 } });
      this.setOutput(output(true, false, [count(A, 9)]));
      this.wakeAt(this.tick + 4);
      if (fail) throw new Error("boom");
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const receiver = new EventCombinator({ run: { every_tick: false, input_changed: false } });
  const actor = new Actor({ red_output: red });
  circuit.add(source({ red_output: red }, [count(C, 3)]));
  circuit.add(actor);
  circuit.add(receiver);
  circuit.setPeers(actor, { receiver });
  const simulation = await circuit.createSimulation();
  const before = simulation.capture();
  const rng = simulation.device(actor).rng;
  await assert.rejects(simulation.step(), (error) => {
    assert.equal(error.name, "RuntimeError");
    assert.equal(error.code, "script-error");
    assert.equal(error.deviceId, circuit.deviceId(actor));
    assert.equal(error.tick, 0);
    assert.equal(error.cause.message, "boom");
    return true;
  });
  assert.equal(simulation.tick, 0);
  assert.equal(simulation.read(red, A), 0);
  assert.equal(simulation.read(red, C), 3);
  assert.equal(simulation.device(actor).rng, rng);
  assert.deepEqual(simulation.device(actor).state, {});
  assert.deepEqual(simulation.device(actor).wakes, []);
  assert.deepEqual(simulation.device(receiver).messages, []);
  assert.deepEqual(simulation.capture(), before);
  fail = false;
  await simulation.step();
  assert.equal(simulation.tick, 1);
  assert.equal(simulation.read(red, A), 9);
  assert.equal(simulation.device(receiver).messages.length, 1);
});

test("ER-21 reset повторяет init, restore продолжает без init", async () => {
  let inits = 0;
  class Story extends EventCombinator {
    init() {
      inits += 1;
      this.state.n = 1;
      this.pulse(output(true, false, [count(A, 3)]), 4);
    }

    main() {
      this.state.n += 1;
      this.send(inbox, { type: "tick", data: { n: this.tick } });
    }
  }
  class Inbox extends EventCombinator {
    main() {
      this.state.seen = this.messages.getAll().map((message) => message.type);
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const story = new Story({ red_output: red });
  const inbox = new Inbox({ run: { every_tick: false, input_changed: false } });
  circuit.add(story);
  circuit.add(inbox);
  circuit.setPeers(story, { receiver: inbox });
  const simulation = await circuit.createSimulation();
  assert.equal(inits, 1);
  await simulation.step();
  const saved = JSON.parse(JSON.stringify(simulation.capture()));
  const tampered = JSON.parse(JSON.stringify(saved));
  tampered.devices[0].state.n = 9;
  assert.equal(simulation.device(story).state.n, 2);
  await simulation.step();
  const continued = simulation.capture();
  assert.equal(inits, 1);
  await simulation.restore(saved);
  assert.equal(inits, 1);
  assert.equal(simulation.tick, saved.tick);
  await simulation.step();
  assert.deepEqual(simulation.capture(), continued);
  await simulation.reset();
  assert.equal(inits, 2);
  assert.equal(simulation.tick, 0);
  assert.equal(simulation.read(red, A), 3);
  assert.equal(simulation.device(story).state.n, 1);
  const fresh = await circuit.createSimulation();
  assert.equal(fresh.read(red, A), simulation.read(red, A));
  assert.deepEqual(fresh.device(story).wakes, simulation.device(story).wakes);
});

test("ER-22 Promise из main не публикует поздний эффект", async () => {
  let late = false;
  class AsyncMain extends EventCombinator {
    init() {
      this.setOutput(output(true, false, [count(A, 1)]));
    }

    main() {
      const promise = Promise.resolve().then(() => {
        late = true;
      });
      return promise;
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  circuit.add(new AsyncMain({ red_output: red }));
  const simulation = await circuit.createSimulation();
  await rejectsRuntime(simulation.step(), "async-main");
  await Promise.resolve();
  assert.equal(late, true);
  assert.equal(simulation.tick, 0);
  assert.equal(simulation.read(red, A), 1);

  class Thenable extends EventCombinator {
    main() {
      return { then() {} };
    }
  }
  class FunctionThenable extends EventCombinator {
    main() {
      const fn = function delay() {};
      fn.then = function then() {};
      return fn;
    }
  }
  const other = new Circuit();
  other.add(new Thenable({}));
  const second = await other.createSimulation();
  await rejectsRuntime(second.step(), "async-main");
  assert.equal(second.tick, 0);
  const third = new Circuit();
  third.add(new FunctionThenable({}));
  const functionRun = await third.createSimulation();
  await rejectsRuntime(functionRun.step(), "async-main");
  assert.equal(functionRun.tick, 0);
});

test("ER-23 seed и восстановленный x=1 дают одну последовательность", async () => {
  class Roll extends EventCombinator {
    main() {
      const draws = [];
      for (let index = 0; index < 3; index += 1) draws.push(this.random() * 4294967296);
      this.state.draws = draws;
    }
  }
  async function play(seed) {
    const circuit = new Circuit({ seed });
    const event = new Roll({});
    circuit.add(event);
    const simulation = await circuit.createSimulation();
    await simulation.step();
    return simulation.device(event).state.draws;
  }
  assert.deepEqual(await play(1), await play(1));
  assert.notDeepEqual(await play(1), await play(2));

  const circuit = new Circuit();
  const event = new Roll({ run: { every_tick: true, input_changed: false } });
  circuit.add(event);
  const simulation = await circuit.createSimulation();
  const snapshot = simulation.capture();
  const device = snapshot.devices.find((item) => item.id === circuit.deviceId(event));
  device.rng = 1;
  await simulation.restore(snapshot);
  await simulation.step();
  assert.deepEqual(simulation.device(event).state.draws, [270369, 67634689, 2647435461]);
});

test("ER-24 обмен сообщениями идёт по одной границе", async () => {
  class Left extends EventCombinator {
    init() {
      this.wakeAt(0);
    }

    main() {
      this.state.ticks = [...(this.state.ticks ?? []), this.tick];
      if (this.messages.getNew() === null) this.send(right, { type: "ping", data: {} });
    }
  }
  class Right extends EventCombinator {
    main() {
      this.state.ticks = [...(this.state.ticks ?? []), this.tick];
      this.send(left, { type: "pong", data: {} });
    }
  }
  const circuit = new Circuit();
  const left = new Left({ run: { every_tick: false, input_changed: false } });
  const right = new Right({ run: { every_tick: false, input_changed: false } });
  circuit.add(left);
  circuit.add(right);
  circuit.setPeers(left, { receiver: right });
  circuit.setPeers(right, { receiver: left });
  const simulation = await circuit.createSimulation();
  await simulation.step();
  assert.deepEqual(simulation.device(left).state.ticks, [0]);
  assert.deepEqual(simulation.device(right).state, {});
  assert.equal(simulation.device(right).messages[0].type, "ping");
  await simulation.step();
  assert.deepEqual(simulation.device(right).state.ticks, [1]);
  assert.deepEqual(simulation.device(left).state.ticks, [0]);
  assert.equal(simulation.device(left).messages[0].type, "pong");
  await simulation.step();
  assert.deepEqual(simulation.device(left).state.ticks, [0, 2]);
});

test("чтение, запись и пробуждение проверяют форму аргументов", async () => {
  let mode = "signals";
  class Forms extends EventCombinator {
    main() {
      if (mode === "signals") {
        assert.equal(this.readSignal(A, neither), 0);
        assert.deepEqual(this.readSignals(neither), []);
        assert.equal(this.readSignal(B, redOnly), 0);
        const listed = this.readSignals(redOnly);
        assert.equal(listed[0].signal, A);
        const again = this.readSignals(both);
        assert.equal(again[0].constant, 4);
      }
      if (mode === "mask") this.readSignal(A, { red: true });
      if (mode === "meta") this.readSignal(Signal.Meta.signal_each, redOnly);
      if (mode === "output") this.setOutput({ red: true, green: false });
      if (mode === "flag") this.setOutput({ red: 1, green: false, signals: [] });
      if (mode === "clear") this.clearOutput({ red: true });
      if (mode === "clear-flag") this.clearOutput({ red: true, green: "no" });
      if (mode === "wake-miss") this.cancelWake(9);
      if (mode === "readonly") this.nextTick = 4;
      if (mode === "messages") this.messages = [];
      if (mode === "null") this.setOutput(null);
      if (mode === "list") this.setOutput([]);
      if (mode === "number") this.setOutput(1);
      if (mode === "bad-signals") this.setOutput({ red: true, green: false, signals: 1 });
      if (mode === "string") throw "boom";
      if (mode === "return") return 0;
      if (mode === "self") this.send(this, { type: "self", data: null });
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const green = circuit.network("green_1");
  const event = new Forms({ red_input: red, green_input: green, red_output: red });
  circuit.add(source({ red_output: red }, [count(A, 1)]));
  circuit.add(source({ green_output: green }, [count(A, 3)]));
  circuit.add(event);
  const simulation = await circuit.createSimulation();
  await simulation.step();
  assert.deepEqual(simulation.device(event).state, {});
  const cases = [
    ["mask", "invalid-mask", ConfigError],
    ["meta", "meta-signal", ConfigError],
    ["output", "invalid-output", RuntimeError],
    ["flag", "invalid-output", RuntimeError],
    ["clear", "invalid-output", RuntimeError],
    ["clear-flag", "invalid-output", RuntimeError],
    ["wake-miss", "unknown-wake", RuntimeError],
    ["readonly", "readonly", RuntimeError],
    ["messages", "readonly", RuntimeError],
    ["null", "invalid-output", RuntimeError],
    ["list", "invalid-output", RuntimeError],
    ["number", "invalid-output", RuntimeError],
    ["bad-signals", "invalid-output", RuntimeError],
    ["string", "script-error", RuntimeError],
  ];
  for (const [next, code, ErrorClass] of cases) {
    mode = next;
    await assert.rejects(simulation.step(), (error) => {
      assert.equal(error instanceof ErrorClass, true);
      assert.equal(error.code, code);
      assert.equal(simulation.tick, 1);
      return true;
    });
  }
  mode = "return";
  await simulation.step();
  assert.equal(simulation.tick, 2);
  mode = "self";
  await simulation.step();
  assert.equal(simulation.device(event).messages[0].type, "self");
  assert.equal(simulation.device(event).messages[0].data, null);
});

test("снимок отвергает повреждённую форму и не сдвигает границу", async () => {
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  circuit.add(source({ red_output: red }, [count(A, 2)]));
  const event = new EventCombinator({ red_output: red, state: { n: 1 } });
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
    { ...good, devices: good.devices.map((item) => (item === eventSnap ? { ...item, rng: null } : item)) },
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

test("два зелёных входа меняют местами значения и читаются раздельно", async () => {
  class Driver extends EventCombinator {
    main() {
      if (this.nextTick === 1) {
        this.setOutput({ network: "green_1", signals: [count(A, 2)] });
        this.setOutput({ network: "green_5", signals: [count(A, 5)] });
      }
      if (this.nextTick === 2) {
        this.setOutput({ network: "green_1", signals: [count(A, 5)] });
        this.setOutput({ network: "green_5", signals: [count(A, 2)] });
      }
      if (this.nextTick === 4) {
        this.setOutput({ network: "green_1", signals: [count(A, 1)] });
        this.setOutput({ network: "green_5", signals: [count(A, 6)] });
      }
    }
  }
  class Watch extends EventCombinator {
    main() {
      const rows = this.readSignals("green_1");
      const left = this.readSignal(A, "green_1");
      const right = this.readSignal(A, "green_5");
      this.state.frozen = Object.isFrozen(rows);
      this.state.trace = [...(this.state.trace ?? []), [left, right]];
      if (this.nextTick === 3) this.setOutput({ network: "red_4", signals: [count(A, left)] });
    }
  }
  const circuit = new Circuit();
  const red7 = circuit.network("red_7");
  const driver = new Driver({ run: { every_tick: true, input_changed: false } });
  const watch = new Watch({ run: quietChange });
  circuit.add(driver);
  circuit.add(watch);
  circuit.add(source({ red_output: red7 }, [count(A, 8)]));
  connect(circuit, driver, [
    { id: "out-1", direction: "out", port: "green_1" },
    { id: "out-5", direction: "out", port: "green_5" },
  ]);
  connect(circuit, watch, [
    { id: "in-1", direction: "in", port: "green_1" },
    { id: "in-5", direction: "in", port: "green_5" },
    { id: "out-4", direction: "out", port: "red_4" },
  ]);
  const simulation = await circuit.createSimulation();
  const red4 = circuit.network("red_4");
  const green1 = circuit.network("green_1");
  const green5 = circuit.network("green_5");
  await steps(simulation, 3);
  assert.deepEqual(simulation.device(watch).state.trace, [[0, 0], [2, 5], [5, 2]]);
  assert.equal(simulation.device(watch).state.frozen, true);
  assert.equal(simulation.device(watch).state.trace[1][0] + simulation.device(watch).state.trace[1][1], 7);
  assert.equal(simulation.device(watch).state.trace[2][0] + simulation.device(watch).state.trace[2][1], 7);
  assert.equal(simulation.read(red4, A), 5);
  assert.equal(simulation.read(red7, A), 8);
  assert.equal(simulation.read(green1, A), 5);
  assert.equal(simulation.read(green5, A), 2);
  assert.match(simulation.device(watch).seenInputs, /in-1=/);
  assert.match(simulation.device(watch).seenInputs, /in-5=/);
  const saved = simulation.capture();
  const watchSnap = saved.devices.find((item) => item.id === circuit.deviceId(watch));
  assert.equal(watchSnap.wires.find((wire) => wire.id === "out-4").held[0].constant, 5);
  await simulation.step();
  assert.equal(simulation.read(green1, A), 1);
  assert.equal(simulation.read(green5, A), 6);
  await simulation.step();
  assert.deepEqual(simulation.device(watch).state.trace, [[0, 0], [2, 5], [5, 2], [1, 6]]);
  await simulation.restore(saved);
  assert.equal(simulation.tick, 3);
  assert.deepEqual(simulation.device(watch).state.trace, [[0, 0], [2, 5], [5, 2]]);
  assert.equal(simulation.device(watch).seenInputs, watchSnap.seenInputs);
  assert.equal(simulation.read(red4, A), 5);
  assert.equal(simulation.read(red7, A), 8);
});

test("цветовая маска не смешивает именованный вход", async () => {
  class Both extends EventCombinator {
    main() {
      this.state.mask = this.readSignal(A, redOnly);
      this.state.named = this.readSignal(A, "green_1");
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const event = new Both({ red_input: red, run: quietChange });
  circuit.add(source({ red_output: red }, [count(A, 4)]));
  circuit.add(event);
  connect(circuit, event, [{ id: "in-1", direction: "in", port: "green_1" }]);
  circuit.add(source({ green_output: circuit.network("green_1") }, [count(A, 9)]));
  const simulation = await circuit.createSimulation();
  await simulation.step();
  assert.equal(simulation.device(event).state.mask, 4);
  assert.equal(simulation.device(event).state.named, 9);
});

test("именованный выход суммирует канал, очищается и возвращается после reset", async () => {
  class Hold extends EventCombinator {
    init() {
      this.setOutput({ network: "red_4", signals: [count(A, 1), count(A, 2)] });
    }

    main() {
      if (this.nextTick === 1) this.clearOutput({ network: "red_4" });
    }
  }
  const circuit = new Circuit();
  const event = new Hold({ run: { every_tick: true, input_changed: false } });
  circuit.add(event);
  connect(circuit, event, [{ id: "out-4", direction: "out", port: "red_4" }]);
  const simulation = await circuit.createSimulation();
  const red4 = circuit.network("red_4");
  assert.equal(simulation.read(red4, A), 3);
  const origin = simulation.capture();
  await simulation.step();
  assert.equal(simulation.read(red4, A), 0);
  await simulation.restore(origin);
  assert.equal(simulation.read(red4, A), 3);
  await simulation.reset();
  assert.equal(simulation.tick, 0);
  assert.equal(simulation.read(red4, A), 3);
});

test("фронт на границе 20 публикует выход на 25, импульс живёт один тик", async () => {
  const circuit = new Circuit();
  const { edge, red4 } = addEdge(circuit);
  const simulation = await circuit.createSimulation();
  await proveEdge(simulation, edge, red4, circuit);
});

test("чужая сеть и запись во вход сохраняют последнюю границу", async () => {
  class Writer extends EventCombinator {
    main() {
      if (this.state.mode === "read-out") {
        this.readSignal(A, "red_4");
        return;
      }
      if (this.nextTick === 1) {
        this.setOutput({ network: "red_4", signals: [count(A, 3)] });
        return;
      }
      this.state.broke = true;
      if (this.state.mode === "write") this.setOutput({ network: "green_1", signals: [count(A, 9)] });
      if (this.state.mode === "missing") this.readSignal(A, "green_9");
    }
  }
  async function failAt(mode, code) {
    const circuit = new Circuit();
    const event = new Writer({ run: { every_tick: true, input_changed: false }, state: { mode } });
    circuit.add(event);
    connect(circuit, event, [
      { id: "in-1", direction: "in", port: "green_1" },
      { id: "out-4", direction: "out", port: "red_4" },
    ]);
    const simulation = await circuit.createSimulation();
    const red4 = circuit.network("red_4");
    if (mode === "read-out") {
      await assert.rejects(simulation.step(), (error) => {
        assert.equal(error.code, code);
        assert.equal(error.deviceId, circuit.deviceId(event));
        assert.equal(error.tick, 0);
        assert.equal(error.phase, "main");
        return true;
      });
      assert.equal(simulation.tick, 0);
      assert.equal(simulation.read(red4, A), 0);
      return;
    }
    await simulation.step();
    assert.equal(simulation.read(red4, A), 3);
    await assert.rejects(simulation.step(), (error) => {
      assert.equal(error.code, code);
      assert.equal(error.deviceId, circuit.deviceId(event));
      assert.equal(error.tick, 1);
      assert.equal(error.phase, "main");
      return true;
    });
    assert.equal(simulation.tick, 1);
    assert.equal(simulation.read(red4, A), 3);
    assert.equal(simulation.device(event).state.broke, undefined);
  }
  await failAt("write", "readonly-network");
  await failAt("missing", "unknown-network");
  await failAt("read-out", "writeonly-network");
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
      this.state.beforeB = this.readSignal(B, redOnly);
      if (this.tick === 10) this.setOutput(output(true, false, [count(A, 1)]));
    }

    after() {
      this.state.log.push(`after:${this.tick}`);
      this.state.afterB = this.readSignal(B, redOnly);
      if (this.tick === 10) this.setOutput(output(false, true, [count(C, 5)]));
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const later = circuit.network("green_1");
  const follow = circuit.network("green_2");
  const copy = circuit.network("red_2");
  const event = new Scenario({ red_input: red, red_output: red, green_output: later });
  const first = mul(A, 2, { red_input: red, red_output: red }, B);
  const second = mul(B, 3, { red_input: red, green_output: follow }, C);
  const watcher = mul(C, 1, { green_input: later, red_output: copy }, A);
  const devices = order === "forward"
    ? [event, first, second, watcher]
    : [watcher, second, first, event];
  for (const device of devices) circuit.add(device);
  return { circuit, event, red, later, follow, copy };
}

async function phaseTrace(scheduler, order) {
  const built = phaseCircuit(order);
  const simulation = await built.circuit.createSimulation({ scheduler });
  const frames = [];
  for (let step = 0; step < 11; step += 1) {
    await simulation.step();
    frames.push({
      tick: simulation.tick,
      a: simulation.read(built.red, A),
      b: simulation.read(built.red, B),
      follow: simulation.read(built.follow, C),
      later: simulation.read(built.later, C),
      copy: simulation.read(built.copy, A),
      beforeB: simulation.device(built.event).state.beforeB,
      afterB: simulation.device(built.event).state.afterB,
      log: simulation.device(built.event).state.log.slice(),
    });
  }
  return { simulation, ...built, frames };
}

test("before и after на тике 10: общий снимок, отложенная запись и воспроизводимость", async () => {
  const full = await phaseTrace("full", "forward");
  const optimized = await phaseTrace("optimized", "forward");
  const reversed = await phaseTrace("full", "reverse");
  assert.deepEqual(optimized.frames, full.frames);
  assert.deepEqual(reversed.frames, full.frames);
  const at10 = full.frames[9];
  const at11 = full.frames[10];
  assert.equal(at10.tick, 10);
  assert.deepEqual(
    at10.log.filter((item) => item.endsWith(":10")),
    ["before:10", "after:10"],
  );
  for (let tick = 1; tick <= 10; tick += 1) {
    assert.equal(at10.log[(tick - 1) * 2], `before:${tick}`);
    assert.equal(at10.log[(tick - 1) * 2 + 1], `after:${tick}`);
  }
  assert.equal(at10.beforeB, 0);
  assert.equal(at10.afterB, 0);
  assert.equal(at10.a, 0);
  assert.equal(at10.b, 0);
  assert.equal(at10.follow, 0);
  assert.equal(at10.later, 0);
  assert.equal(at10.copy, 0);
  assert.equal(at11.a, 1);
  assert.equal(at11.b, 2);
  assert.equal(at11.follow, 0);
  assert.equal(at11.later, 5);
  assert.equal(at11.copy, 5);
  assert.equal(at11.beforeB, 0);
  assert.equal(at11.afterB, 2);

  const held = phaseCircuit();
  const simulation = await held.circuit.createSimulation();
  for (let step = 0; step < 10; step += 1) await simulation.step();
  const saved = simulation.capture();
  const stored = saved.devices.find((item) => item.id === held.circuit.deviceId(held.event));
  const deferredGreen = stored.deferred.steps.flatMap((step) => step.held?.green ?? []);
  const deferredRed = stored.deferred.steps.flatMap((step) => step.held?.red ?? []);
  assert.equal(deferredGreen[0].constant, 5);
  assert.equal(deferredGreen[0].signal.name, "signal-C");
  assert.equal(deferredRed[0].constant, 1);
  assert.equal(simulation.read(held.later, C), 0);
  await simulation.step();
  assert.equal(simulation.tick, 11);
  assert.equal(simulation.read(held.later, C), 5);
  assert.equal(simulation.read(held.follow, C), 0);
  assert.equal(simulation.read(held.red, B), 2);
  await simulation.restore(saved);
  assert.equal(simulation.tick, 10);
  assert.equal(simulation.read(held.later, C), 0);
  assert.equal(simulation.read(held.follow, C), 0);
  const again = simulation.capture().devices.find((item) => item.id === held.circuit.deviceId(held.event));
  const againGreen = again.deferred.steps.flatMap((step) => step.held?.green ?? []);
  assert.equal(againGreen[0].constant, 5);
  await simulation.step();
  assert.equal(simulation.tick, 11);
  assert.equal(simulation.read(held.later, C), 5);
  assert.equal(simulation.read(held.follow, C), 0);
  assert.equal(simulation.read(held.red, B), 2);
  assert.equal(simulation.read(held.copy, A), 5);
});

test("before и after можно опустить по отдельности", async () => {
  class OnlyBefore extends EventCombinator {
    init() {
      this.state.ticks = [];
    }

    before() {
      this.state.ticks.push(this.tick);
      if (this.tick === 2) this.setOutput(output(true, false, [count(A, 4)]));
    }
  }
  class OnlyAfter extends EventCombinator {
    init() {
      this.state.ticks = [];
    }

    after() {
      this.state.ticks.push(this.tick);
      if (this.tick === 1) this.setOutput(output(false, true, [count(C, 3)]));
    }
  }
  const early = new Circuit();
  const red = early.network("red_1");
  const beforeOnly = new OnlyBefore({ red_output: red });
  early.add(beforeOnly);
  const first = await early.createSimulation();
  await first.step();
  await first.step();
  assert.deepEqual(first.device(beforeOnly).state.ticks, [1, 2]);
  assert.equal(first.read(red, A), 0);
  await first.step();
  assert.equal(first.read(red, A), 4);

  const late = new Circuit();
  const green = late.network("green_1");
  const afterOnly = new OnlyAfter({ green_output: green });
  const mirror = mul(C, 1, { green_input: green, red_output: late.network("red_1") }, A);
  late.add(mirror);
  late.add(afterOnly);
  const second = await late.createSimulation();
  await second.step();
  assert.deepEqual(second.device(afterOnly).state.ticks, [1]);
  assert.equal(second.read(green, C), 0);
  assert.equal(second.read(late.network("red_1"), A), 0);
  await second.step();
  assert.deepEqual(second.device(afterOnly).state.ticks, [1, 2]);
  assert.equal(second.read(green, C), 3);
  assert.equal(second.read(late.network("red_1"), A), 3);
});

test("ошибка before или after оставляет прежний опубликованный тик", async () => {
  class Breaking extends EventCombinator {
    before() {
      this.state.n += 1;
      if (this.state.mode === "before" && this.tick === 2) throw new Error("сбой before");
      this.setOutput(output(true, false, [count(A, this.state.n)]));
    }

    after() {
      this.state.m += 1;
      if (this.state.mode === "after" && this.tick === 2) throw new Error("сбой after");
    }
  }
  async function fail(mode, phase) {
    const circuit = new Circuit();
    const red = circuit.network("red_1");
    const event = new Breaking({ red_output: red, state: { n: 0, m: 0, mode } });
    circuit.add(event);
    const simulation = await circuit.createSimulation();
    await simulation.step();
    assert.equal(simulation.tick, 1);
    assert.equal(simulation.read(red, A), 0);
    await assert.rejects(simulation.step(), (error) => {
      assert.equal(error.code, "script-error");
      assert.equal(error.phase, phase);
      assert.equal(error.tick, 2);
      assert.equal(error.deviceId, circuit.deviceId(event));
      return true;
    });
    assert.equal(simulation.tick, 1);
    assert.equal(simulation.read(red, A), 0);
    assert.equal(simulation.device(event).state.n, 1);
    assert.equal(simulation.device(event).state.m, 1);
  }
  await fail("before", "before");
  await fail("after", "after");
});

function attach(circuit, device, wires) {
  circuit.setEventNetworks(device, wires.map((wire) => ({ name: wire.name, network: wire.network })));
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

    before() {
      const rows = Network.green_1.read();
      this.state.trace.push([this.tick, "before", Network.green_1.get(A), Network.green_1.get(C)]);
      if (this.tick === 1) {
        this.state.missing = Network.green_1.get(B);
        this.state.snapshot = rows.map((row) => [row.signal.name, row.constant]);
        this.state.frozen = Object.isFrozen(rows) && rows.every((row) => Object.isFrozen(row));
        Network.green_1.set(A, 1);
        this.state.during = Network.green_1.get(A);
      }
      if (this.tick === 3) Network.green_1.clear();
    }

    after() {
      this.state.trace.push([this.tick, "after", Network.green_1.get(A), Network.red_1.get(B)]);
      if (this.tick === 1) Network.green_1.set(C, 5);
    }
  }
  class Other extends EventCombinator {
    before() {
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
    { tick: 2, a: 9, c: 5, b: 9 },
    { tick: 3, a: 11, c: 5, b: 11 },
    { tick: 4, a: 10, c: 0, b: 10 },
  ]);
  assert.deepEqual(full.state.trace, [
    [1, "before", 3, 0],
    [1, "after", 3, 3],
    [2, "before", 9, 5],
    [2, "after", 9, 9],
    [3, "before", 11, 5],
    [3, "after", 11, 11],
    [4, "before", 10, 0],
    [4, "after", 10, 10],
  ]);
  assert.equal(full.state.during, 3);
  assert.equal(full.state.missing, 0);
  assert.deepEqual(full.state.snapshot, [["signal-A", 3]]);
  assert.equal(full.state.frozen, true);
});

test("set заменяет один канал вклада, ноль снимает его", async () => {
  class Writer extends EventCombinator {
    before() {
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

test("сумма Network и константы складывается по int32", async () => {
  class Writer extends EventCombinator {
    before() {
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
    before() {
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
    before() {
      Network.green_9.get(A);
    }
  }
  class Short extends EventCombinator {
    before() {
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
