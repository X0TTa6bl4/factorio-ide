/** Объявленные поля читаются как this.<имя>, живут между тиками и возвращаются при сбросе и откате. */

import assert from "node:assert/strict";
import test from "node:test";
import { EventCombinator } from "../../../src/index.js";
import { eventCompletion } from "../../../src/event-complete.js";
import { compileProjectSections } from "../../../src/section-compile.js";

function scenario(source) {
  return {
    source,
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function project(source) {
  const section = {
    id: "s1",
    type: "section",
    name: "North",
    scheme: "",
    scenario: scenario(source),
  };
  return {
    active: "s1",
    scheme: "",
    scenario: section.scenario,
    tree: [section],
  };
}

async function open(source) {
  const compiled = compileProjectSections(project(source), { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  const simulation = await compiled.circuit.createSimulation();
  const devices = compiled.circuit.devices.filter((device) => device instanceof EventCombinator);
  const state = (key) => devices.map((device) => simulation.device(device).state).find((item) => Object.hasOwn(item, key));
  return { compiled, simulation, devices, state };
}

const COUNTER = `Counter {
  counter = 0;
  public total = 0;
  public box = { items: [1] };
  main() {
    this.seenOwn = self.Counter.total;
    this.counter += 1;
    this.total += 1;
    if (this.tick === 0) this.box.items.push(2);
    if (this.tick === 1) this.box = { items: [9] };
    try {
      this.stateNote = this.state ? "open" : "missing";
    } catch (error) {
      this.stateNote = error.code;
    }
  }
}
`;

const READER = `Reader {
  seen = null;
  seenBox = null;
  frozen = "";
  main() {
    this.seen = self.Counter.total;
    this.seenBox = self.Counter.box.items.slice();
    try {
      self.Counter.box.items.push(7);
      this.frozen = "open";
    } catch (error) {
      this.frozen = error.name;
    }
    try {
      self.Counter.total = 5;
      this.write = "open";
    } catch (error) {
      this.write = error.code;
    }
  }
}
`;

function pair(readerFirst) {
  return readerFirst ? `${READER}\n${COUNTER}` : `${COUNTER}\n${READER}`;
}

test("this.counter и this.total живут между тиками и не зависят от порядка блоков", async () => {
  for (const readerFirst of [false, true]) {
    const run = await open(pair(readerFirst));
    const counter = run.devices.find((device) => Object.hasOwn(device.state, "counter"));
    assert.equal(counter.counter, 0);
    assert.equal(counter.total, 0);
    assert.deepEqual(counter.box.items, [1]);
    assert.equal(run.simulation.tick, 0);
    assert.equal(run.state("counter").counter, 0);
    assert.equal(run.state("total").total, 0);

    await run.simulation.step();
    assert.equal(run.state("counter").counter, 1);
    assert.equal(run.state("total").total, 1);
    assert.equal(run.state("counter").seenOwn, 0);
    assert.equal(run.state("counter").stateNote, "retired-state");
    assert.deepEqual(run.state("counter").box.items, [1, 2]);
    assert.equal(run.state("seen").seen, 0);
    assert.deepEqual(run.state("seen").seenBox, [1]);
    assert.equal(run.state("seen").frozen, "TypeError");
    assert.equal(run.state("seen").write, "readonly-state");

    await run.simulation.step();
    assert.equal(run.state("counter").counter, 2);
    assert.equal(run.state("total").total, 2);
    assert.equal(run.state("counter").seenOwn, 1);
    assert.deepEqual(run.state("counter").box.items, [9]);
    assert.equal(run.state("seen").seen, 1);
    assert.deepEqual(run.state("seen").seenBox, [1, 2]);

    const saved = run.simulation.capture();
    await run.simulation.step();
    assert.equal(run.state("counter").counter, 3);
    assert.equal(run.state("seen").seen, 2);
    await run.simulation.restore(saved);
    assert.equal(run.simulation.tick, 2);
    assert.equal(run.state("counter").counter, 2);
    assert.equal(run.state("total").total, 2);
    assert.deepEqual(run.state("counter").box.items, [9]);
    assert.equal(run.state("seen").seen, 1);
    await run.simulation.step();
    assert.equal(run.state("counter").counter, 3);
    assert.equal(run.state("seen").seen, 2);

    await run.simulation.reset();
    assert.equal(run.simulation.tick, 0);
    assert.equal(run.state("counter").counter, 0);
    assert.equal(run.state("total").total, 0);
    assert.deepEqual(run.state("counter").box.items, [1]);
    assert.equal(run.state("seen").seen, null);
  }
});

test("ошибка после правки поля оставляет опубликованное значение", async () => {
  const run = await open(`Boom {
  public total = 0;
  box = { n: 1 };
  main() {
    this.total += 1;
    this.box.n += 1;
    if (this.tick === 1) throw new Error("стоп");
  }
}
`);
  await run.simulation.step();
  assert.equal(run.state("total").total, 1);
  assert.equal(run.state("total").box.n, 2);
  await assert.rejects(run.simulation.step(), (error) => error.phase === "main");
  assert.equal(run.simulation.tick, 1);
  assert.equal(run.state("total").total, 1);
  assert.equal(run.state("total").box.n, 2);
});

test("несовместимое с JSON значение не публикует поле", async () => {
  const run = await open(`Bad {
  counter = 0;
  main() {
    this.counter = 1;
    this.counter = undefined;
  }
}
`);
  await assert.rejects(run.simulation.step(), (error) => error.code === "invalid-state" || error.code === "script-error");
  assert.equal(run.simulation.tick, 0);
  assert.equal(run.state("counter").counter, 0);
});

test("init и сообщение пишут поля напрямую", async () => {
  const run = await open(`Boot {
  counter = 0;
  public total = 0;
  init() {
    this.counter = 4;
    this.total = 4;
  }
  main() {
    this.counter += 1;
    this.total += 1;
  }
}
Ping {
  sent = false;
  main() {
    if (this.tick === 0) {
      this.send(self.Pong, { type: "go", data: { n: 3 } });
      this.sent = true;
    }
  }
}
Pong {
  note = "";
  amount = 0;
  main() {
    const message = this.messages.getNew();
    if (message) {
      this.note = message.type;
      this.amount = message.data.n;
    }
  }
}
`);
  assert.equal(run.state("counter").counter, 4);
  assert.equal(run.state("total").total, 4);
  assert.equal(run.state("sent").sent, false);
  assert.equal(run.state("note").note, "");
  await run.simulation.step();
  assert.equal(run.state("counter").counter, 5);
  assert.equal(run.state("sent").sent, true);
  assert.equal(run.state("note").note, "");
  await run.simulation.step();
  assert.equal(run.state("note").note, "go");
  assert.equal(run.state("amount").amount, 3);
  await run.simulation.reset();
  assert.equal(run.state("counter").counter, 4);
  assert.equal(run.state("note").note, "");
  assert.equal(run.state("sent").sent, false);
});

test("автодополнение предлагает this.<поле>", () => {
  const text = "Counter {\n  counter = 0;\n  public total = 0;\n  main() {\n    this.\n  }\n}\n";
  const caret = text.indexOf("this.") + "this.".length;
  const found = eventCompletion(text, caret, caret);
  const names = found.items.map((item) => item.name);
  assert.equal(names.includes("this.counter"), true);
  assert.equal(names.includes("this.total"), true);
  assert.equal(names.includes("this.state"), false);
  assert.equal(found.items.find((item) => item.name === "this.counter").label, "внутреннее поле");
  assert.equal(found.items.find((item) => item.name === "this.total").label, "публичное поле");
});
