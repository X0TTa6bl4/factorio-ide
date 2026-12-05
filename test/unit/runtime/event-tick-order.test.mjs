/** Фазы before/after: каждый тик, порядок дерева и запись на следующий тик. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  Arithmetic,
  Circuit,
  Constant,
  EventCombinator,
  Signal,
} from "../../../src/index.js";
import { compileProjectSections } from "../../../src/section-compile.js";

const A = Signal.Signals.signal_A;
const B = Signal.Signals.signal_B;
const LOG = "__fLogicPhaseLog";

function scenario(source) {
  return {
    source,
    everyTick: false,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function block(name, label) {
  return `${name} {
  before() {
    const bucket = globalThis.${LOG};
    if (Array.isArray(bucket)) bucket.push(${JSON.stringify(label)});
  }
  after() {
    const bucket = globalThis.${LOG};
    if (Array.isArray(bucket)) bucket.push(${JSON.stringify(`${label}:after`)});
  }
}`;
}

function section(spec) {
  return {
    id: spec.id,
    type: spec.type ?? "section",
    name: spec.name,
    scheme: spec.scheme ?? "",
    scenario: spec.scenario ?? scenario(""),
    ...(spec.children ? { children: spec.children } : {}),
  };
}

function snapshot(activeId) {
  const tree = [
    section({
      id: "folder",
      type: "folder",
      name: "Group",
      children: [
        section({
          id: "s2",
          name: "South",
          scenario: scenario(`${block("Alpha", "Alpha")}\n${block("Beta", "Beta")}\n`),
        }),
        section({
          id: "s10",
          name: "Nest",
          scenario: scenario(`${block("Gamma", "Gamma")}\n`),
        }),
      ],
    }),
    section({
      id: "s1",
      name: "North",
      scenario: scenario(`${block("Delta", "Delta")}\n`),
    }),
  ];
  const flat = [];
  const visit = (nodes) => {
    for (const node of nodes) {
      flat.push(node);
      if (node.children) visit(node.children);
    }
  };
  visit(tree);
  const active = flat.find((node) => node.id === activeId);
  return {
    active: activeId,
    scheme: active.scheme,
    scenario: active.scenario,
    tree,
  };
}

const PHASE_LOG = ["Alpha", "Beta", "Gamma", "Delta", "Alpha:after", "Beta:after", "Gamma:after", "Delta:after"];

async function phaseLog(activeId) {
  globalThis[LOG] = [];
  const compiled = compileProjectSections(snapshot(activeId), { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  const simulation = await compiled.circuit.createSimulation();
  await simulation.step();
  return globalThis[LOG].slice();
}

test("фазы идут по дереву и исходнику, активный раздел порядок не меняет", async () => {
  try {
    assert.deepEqual(await phaseLog("s1"), PHASE_LOG);
    globalThis[LOG] = [];
    assert.deepEqual(await phaseLog("s2"), PHASE_LOG);
  } finally {
    delete globalThis[LOG];
  }
});

test("this.tick === 10 срабатывает при неизменном входе и выключенном режиме запуска", async () => {
  class Quiet extends EventCombinator {
    before() {
      if (this.tick === 10) this.state.hit = true;
    }

    after() {
      this.state.seen = this.tick;
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  circuit.add(new Constant({
    enabled: true,
    red_output: red,
    signals: [{ signal: A, constant: 3 }],
  }));
  const event = circuit.add(new Quiet({
    red_input: red,
    run: { every_tick: false, input_changed: false },
  }));
  const simulation = await circuit.createSimulation();
  for (let step = 0; step < 10; step += 1) await simulation.step();
  assert.equal(simulation.tick, 10);
  assert.equal(simulation.read(red, A), 3);
  assert.equal(simulation.device(event).state.hit, true);
  assert.equal(simulation.device(event).state.seen, 10);
});

test("запись before на тике 10 меняет комбинатор на тике 11, after видит расчёт и своё состояние", async () => {
  class Feed extends EventCombinator {
    before() {
      this.state.mark = this.tick;
      if (this.tick === 10) this.setOutput({ red: true, green: false, signals: [{ signal: A, constant: 1 }] });
    }

    after() {
      this.state.own = this.state.mark;
      this.state.output = this.readSignal(B, { red: true, green: false });
    }
  }
  function build(scheduler) {
    const circuit = new Circuit();
    const red = circuit.network("red_1");
    const event = circuit.add(new Feed({ red_input: red, red_output: red }));
    circuit.add(new Arithmetic({
      red_input: red,
      red_output: red,
      left_operand: { red: true, green: false, signal: A },
      right_operand: { constant: 2 },
      operation: Arithmetic.Operation.MUL,
      return: B,
    }));
    return { circuit, event, red, scheduler };
  }
  async function trace(scheduler) {
    const built = build(scheduler);
    const simulation = await built.circuit.createSimulation({ scheduler });
    const frames = [];
    for (let step = 0; step < 11; step += 1) {
      await simulation.step();
      const state = simulation.device(built.event).state;
      frames.push({
        tick: simulation.tick,
        a: simulation.read(built.red, A),
        b: simulation.read(built.red, B),
        own: state.own,
        output: state.output,
      });
    }
    return frames;
  }
  const full = await trace("full");
  const optimized = await trace("optimized");
  assert.deepEqual(optimized, full);
  const at10 = full[9];
  const at11 = full[10];
  assert.equal(at10.tick, 10);
  assert.equal(at10.a, 0);
  assert.equal(at10.b, 0);
  assert.equal(at10.own, 10);
  assert.equal(at10.output, 0);
  assert.equal(at11.a, 1);
  assert.equal(at11.b, 2);
  assert.equal(at11.own, 11);
  assert.equal(at11.output, 2);
});

test("другой блок читает публичное поле на начало тика", async () => {
  const north = `Feed {
  public mark = 0;
  before() { this.state.mark = this.tick; }
  after() {
    this.state.own = this.state.mark;
    this.state.other = South.Watcher.flag;
  }
}
`;
  const south = `Watcher {
  public flag = 0;
  before() { this.state.flag = this.tick; }
  after() { this.state.other = North.Feed.mark; }
}
`;
  const tree = [
    section({ id: "s1", name: "North", scenario: scenario(north) }),
    section({ id: "s2", name: "South", scenario: scenario(south) }),
  ];
  const compiled = compileProjectSections({
    active: "s1",
    scheme: "",
    scenario: tree[0].scenario,
    tree,
  }, { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  const simulation = await compiled.circuit.createSimulation();
  const events = compiled.circuit.devices.filter((device) => device instanceof EventCombinator);
  await simulation.step();
  const first = events.map((device) => simulation.device(device).state);
  assert.deepEqual(first.map((state) => state.own ?? state.other), [1, 0]);
  assert.equal(first[0].other, 0);
  await simulation.step();
  const second = events.map((device) => simulation.device(device).state);
  assert.equal(second[0].own, 2);
  assert.equal(second[0].other, 1);
  assert.equal(second[1].other, 1);
});

test("сбой after оставляет опубликованную границу, повтор после восстановления совпадает", async () => {
  let failAfter = false;
  class Feed extends EventCombinator {
    before() {
      this.state.n = (this.state.n ?? 0) + 1;
      if (this.tick === 1) this.setOutput({ red: true, green: false, signals: [{ signal: A, constant: 4 }] });
    }

    after() {
      this.state.m = this.state.n;
      if (failAfter && this.tick === 2) throw new Error("сбой after");
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const event = circuit.add(new Feed({ red_output: red }));
  const simulation = await circuit.createSimulation();
  await simulation.step();
  const saved = simulation.capture();
  assert.equal(simulation.tick, 1);
  assert.equal(simulation.read(red, A), 0);
  failAfter = true;
  await assert.rejects(simulation.step(), (error) => error.phase === "after" && error.tick === 2);
  assert.equal(simulation.tick, 1);
  assert.equal(simulation.read(red, A), 0);
  assert.equal(simulation.device(event).state.n, 1);
  assert.equal(simulation.device(event).state.m, 1);
  failAfter = false;
  await simulation.restore(saved);
  await simulation.step();
  assert.equal(simulation.tick, 2);
  assert.equal(simulation.read(red, A), 4);
  const again = simulation.device(event).state.n;
  await simulation.restore(saved);
  await simulation.step();
  assert.equal(simulation.tick, 2);
  assert.equal(simulation.read(red, A), 4);
  assert.equal(simulation.device(event).state.n, again);
});

test("перестановка независимых блоков не меняет сеть и следует заданному порядку фаз", async () => {
  const log = [];
  class Left extends EventCombinator {
    before() {
      log.push("left");
      if (this.tick === 1) this.setOutput({ red: true, green: false, signals: [{ signal: A, constant: 2 }] });
    }
  }
  class Right extends EventCombinator {
    before() {
      log.push("right");
      if (this.tick === 1) this.setOutput({ red: false, green: true, signals: [{ signal: B, constant: 5 }] });
    }
  }
  async function run(addRightFirst, phaseRightFirst) {
    log.length = 0;
    const circuit = new Circuit();
    const red = circuit.network("red_1");
    const green = circuit.network("green_1");
    const left = new Left({ red_output: red });
    const right = new Right({ green_output: green });
    const devices = addRightFirst ? [right, left] : [left, right];
    for (const device of devices) circuit.add(device);
    if (phaseRightFirst) {
      circuit.setEventPhaseOrder([circuit.deviceId(right), circuit.deviceId(left)]);
    }
    const simulation = await circuit.createSimulation();
    await simulation.step();
    await simulation.step();
    return {
      log: log.slice(),
      a: simulation.read(red, A),
      b: simulation.read(green, B),
    };
  }
  const forward = await run(false, false);
  const reverse = await run(true, false);
  assert.deepEqual(forward.log, ["left", "right", "left", "right"]);
  assert.deepEqual(reverse.log, ["right", "left", "right", "left"]);
  assert.equal(forward.a, reverse.a);
  assert.equal(forward.b, reverse.b);
  assert.equal(forward.a, 2);
  assert.equal(forward.b, 5);
  const forced = await run(false, true);
  assert.deepEqual(forced.log, ["right", "left", "right", "left"]);
  assert.equal(forced.a, 2);
  assert.equal(forced.b, 5);
});
