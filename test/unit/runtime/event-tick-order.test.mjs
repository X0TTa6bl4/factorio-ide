/** main() на общем шаге: порядок дерева, один снимок и запись на nextTick. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  Arithmetic,
  Circuit,
  Constant,
  EventCombinator,
  Network,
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
    if (Array.isArray(bucket)) bucket.push(${JSON.stringify(`${label}:before`)});
  }
  main() {
    const bucket = globalThis.${LOG};
    if (Array.isArray(bucket)) bucket.push(${JSON.stringify(label)});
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

const PHASE_LOG = ["Alpha", "Beta", "Gamma", "Delta"];

async function phaseLog(activeId) {
  globalThis[LOG] = [];
  const compiled = compileProjectSections(snapshot(activeId), { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  const simulation = await compiled.circuit.createSimulation();
  await simulation.step();
  return globalThis[LOG].slice();
}

test("main идёт по дереву и исходнику, активный раздел порядок не меняет", async () => {
  try {
    assert.deepEqual(await phaseLog("s1"), PHASE_LOG);
    globalThis[LOG] = [];
    assert.deepEqual(await phaseLog("s2"), PHASE_LOG);
  } finally {
    delete globalThis[LOG];
  }
});

test("main вызывается каждый шаг, before сам не исполняется", async () => {
  class Quiet extends EventCombinator {
    before() {
      this.state.auto = true;
    }

    main() {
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
  const event = circuit.add(new Quiet({}));
  const simulation = await circuit.createSimulation();
  for (let step = 0; step < 10; step += 1) await simulation.step();
  assert.equal(simulation.tick, 10);
  assert.equal(simulation.read(red, A), 3);
  assert.equal(simulation.device(event).state.auto, undefined);
  assert.equal(simulation.device(event).state.seen, 9);
});

test("запись main на чтении тика 10 публикуется на 11, комбинатор отвечает на 12", async () => {
  class Feed extends EventCombinator {
    main() {
      this.state.mark = this.tick;
      this.state.own = this.state.mark;
      this.state.output = Network.red_1.get(B);
      if (this.tick === 10) Network.red_1.set(A, 1);
    }
  }
  function build(scheduler) {
    const circuit = new Circuit();
    const red = circuit.network("red_1");
    const event = circuit.add(new Feed({}));
    circuit.setEventNetworks(event, [{ name: "red_1", network: red }]);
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
    for (let step = 0; step < 12; step += 1) {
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
  const at12 = full[11];
  assert.equal(at10.tick, 10);
  assert.equal(at10.a, 0);
  assert.equal(at10.b, 0);
  assert.equal(at10.own, 9);
  assert.equal(at10.output, 0);
  assert.equal(at11.a, 1);
  assert.equal(at11.b, 0);
  assert.equal(at11.own, 10);
  assert.equal(at11.output, 0);
  assert.equal(at12.a, 1);
  assert.equal(at12.b, 2);
  assert.equal(at12.own, 11);
  assert.equal(at12.output, 0);
});

test("другой блок читает публичное поле на начало тика", async () => {
  const north = `Feed {
  public mark = 0;
  before() { this.skipped = true; }
  main() {
    this.mark = this.tick;
    this.own = this.mark;
    this.other = South.Watcher.flag;
  }
}
`;
  const south = `Watcher {
  public flag = 0;
  main() {
    this.flag = this.tick;
    this.other = North.Feed.mark;
  }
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
  assert.equal(first[0].skipped, undefined);
  assert.equal(first[0].own, 0);
  assert.equal(first[0].other, 0);
  assert.equal(first[1].other, 0);
  await simulation.step();
  const second = events.map((device) => simulation.device(device).state);
  assert.equal(second[0].own, 1);
  assert.equal(second[0].other, 0);
  assert.equal(second[1].other, 0);
  await simulation.step();
  const third = events.map((device) => simulation.device(device).state);
  assert.equal(third[0].own, 2);
  assert.equal(third[0].other, 1);
  assert.equal(third[1].other, 1);
});

test("сбой main оставляет опубликованную границу, повтор после восстановления совпадает", async () => {
  let failMain = false;
  class Feed extends EventCombinator {
    main() {
      this.state.n = (this.state.n ?? 0) + 1;
      this.state.m = this.state.n;
      if (this.tick === 0) Network.red_1.set(A, 4);
      if (failMain && this.tick === 1) throw new Error("сбой main");
    }
  }
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const event = circuit.add(new Feed({}));
  circuit.setEventNetworks(event, [{ name: "red_1", network: red }]);
  const simulation = await circuit.createSimulation();
  await simulation.step();
  const saved = simulation.capture();
  assert.equal(simulation.tick, 1);
  assert.equal(simulation.read(red, A), 4);
  failMain = true;
  await assert.rejects(simulation.step(), (error) => error.phase === "main" && error.tick === 1);
  assert.equal(simulation.tick, 1);
  assert.equal(simulation.read(red, A), 4);
  assert.equal(simulation.device(event).state.n, 1);
  assert.equal(simulation.device(event).state.m, 1);
  failMain = false;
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

test("перестановка независимых блоков не меняет сеть и следует заданному порядку main", async () => {
  const log = [];
  class Left extends EventCombinator {
    main() {
      log.push("left");
      if (this.tick === 1) Network.red_1.set(A, 2);
    }
  }
  class Right extends EventCombinator {
    main() {
      log.push("right");
      if (this.tick === 1) Network.green_1.set(B, 5);
    }
  }
  async function run(addRightFirst, phaseRightFirst) {
    log.length = 0;
    const circuit = new Circuit();
    const red = circuit.network("red_1");
    const green = circuit.network("green_1");
    const left = new Left({});
    const right = new Right({});
    const devices = addRightFirst ? [right, left] : [left, right];
    for (const device of devices) circuit.add(device);
    circuit.setEventNetworks(left, [{ name: "red_1", network: red }]);
    circuit.setEventNetworks(right, [{ name: "green_1", network: green }]);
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
