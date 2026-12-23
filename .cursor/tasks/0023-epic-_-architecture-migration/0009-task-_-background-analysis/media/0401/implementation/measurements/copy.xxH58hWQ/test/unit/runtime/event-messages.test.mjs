/** Прямая доставка: адрес, ящик getNew/getLast/getAll, следующий тик. */

import assert from "node:assert/strict";
import test from "node:test";
import { EventCombinator } from "../../../src/index.js";
import { eventCompletion } from "../../../src/event-complete.js";
import { compileProjectSections } from "../../../src/section-compile.js";

function scenario(source) {
  return {
    source,
    everyTick: false,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function section(spec) {
  return {
    id: spec.id,
    type: "section",
    name: spec.name,
    scheme: spec.scheme ?? "",
    scenario: scenario(spec.source),
  };
}

const NORTH = `Ping {
  main() {
    if (this.tick === 4) {
      const data = { n: 1 };
      this.send(self.Ping, { type: "self", data });
      data.n = 9;
      this.send(South.Inbox, { type: "south", data: { n: 2 } });
      this.send(South.Inbox, { type: "after", data: { n: 3 } });
    }
    this.seenTick = this.tick;
    const message = this.messages.getNew();
    this.selfType = message ? message.type : null;
    this.selfData = message ? message.data.n : null;
    this.selfAgain = this.messages.getNew() === message;
    this.selfLast = this.messages.getLast() ? this.messages.getLast().type : null;
  }
}
`;

const SOUTH = `Echo {
  main() {
    if (this.tick === 4) this.send(self.Inbox, { type: "echo", data: { n: 4 } });
  }
}
Inbox {
  main() {
    const all = this.messages.getAll();
    const fresh = this.messages.getNew();
    this.seenTick = this.tick;
    this.types = all.map((message) => message.type);
    this.again = this.messages.getNew() === fresh;
    this.sameLast = this.messages.getLast() === fresh;
    this.last = this.messages.getLast() ? this.messages.getLast().type : null;
    this.empty = fresh === null && this.messages.getLast() === null;
    this.afterTypes = all.map((message) => message.type);
    this.afterNew = fresh === (all.length > 0 ? all[all.length - 1] : null);
    this.afterAgain = this.messages.getAll() === all;
  }
}
`;

function project() {
  const tree = [
    section({ id: "north", name: "North", source: NORTH }),
    section({ id: "south", name: "South", source: SOUTH }),
  ];
  return { active: "north", scheme: "", scenario: tree[0].scenario, tree };
}

async function boot() {
  const compiled = compileProjectSections(project(), { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  const simulation = await compiled.circuit.createSimulation();
  const events = compiled.circuit.devices.filter((device) => device instanceof EventCombinator);
  const byName = new Map(events.map((device) => [device.constructor.name, device]));
  return { compiled, simulation, byName };
}

async function until(simulation, tick) {
  while (simulation.tick < tick) await simulation.step();
}

function stateOf(simulation, device) {
  return simulation.device(device).state;
}

test("отправка на тике 4 читается на тике 5 и остаётся в getLast на тике 6", async () => {
  const { simulation, byName } = await boot();
  const inbox = byName.get("Inbox");
  const ping = byName.get("Ping");
  await until(simulation, 1);
  assert.equal(stateOf(simulation, inbox).empty, true);
  assert.equal(stateOf(simulation, inbox).last, null);
  assert.equal(simulation.device(inbox).lastMessage, null);
  assert.deepEqual(simulation.device(inbox).messages, []);

  await until(simulation, 5);
  assert.equal(stateOf(simulation, inbox).empty, true);
  assert.equal(stateOf(simulation, ping).selfType, null);
  const queuedMessages = simulation.device(inbox).messages;
  const queued = queuedMessages.map((message) => message.type);
  assert.equal(queued.length, 3);
  const ordered = queuedMessages.slice().sort((left, right) => (
    left.from === right.from ? left.sequence - right.sequence : left.from < right.from ? -1 : 1
  ));
  assert.deepEqual(queuedMessages, ordered);
  assert.equal(queuedMessages.find((message) => message.type === "south").data.n, 2);
  assert.equal(simulation.device(ping).messages[0].data.n, 1);
  assert.equal(simulation.device(ping).messages[0].sentTick, 4);
  assert.equal(simulation.device(ping).messages[0].deliveryTick, 5);

  await until(simulation, 6);
  const seen = stateOf(simulation, inbox);
  assert.equal(seen.seenTick, 5);
  assert.deepEqual(seen.types, queued);
  assert.deepEqual(seen.afterTypes, queued);
  assert.equal(seen.again, true);
  assert.equal(seen.afterAgain, true);
  assert.equal(seen.afterNew, true);
  assert.equal(seen.sameLast, true);
  assert.equal(seen.last, queued[queued.length - 1]);
  assert.equal(stateOf(simulation, ping).selfType, "self");
  assert.equal(stateOf(simulation, ping).selfData, 1);
  assert.equal(stateOf(simulation, ping).selfAgain, true);
  assert.equal(stateOf(simulation, ping).selfLast, "self");
  assert.deepEqual(simulation.device(inbox).messages, []);
  assert.equal(simulation.device(inbox).lastMessage.type, queued[queued.length - 1]);

  const saved = simulation.capture();
  await until(simulation, 7);
  const later = stateOf(simulation, inbox);
  assert.equal(later.seenTick, 6);
  assert.deepEqual(later.types, []);
  assert.deepEqual(later.afterTypes, []);
  assert.equal(later.again, true);
  assert.equal(later.sameLast, false);
  assert.equal(later.last, queued[queued.length - 1]);
  assert.equal(stateOf(simulation, ping).selfType, null);
  assert.equal(stateOf(simulation, ping).selfLast, "self");
  assert.equal(simulation.device(inbox).lastMessage.type, queued[queued.length - 1]);

  await simulation.restore(saved);
  assert.equal(simulation.tick, 6);
  assert.equal(stateOf(simulation, inbox).seenTick, 5);
  assert.deepEqual(stateOf(simulation, inbox).types, queued);
  assert.equal(simulation.device(inbox).lastMessage.type, queued[queued.length - 1]);
  await simulation.reset();
  assert.equal(simulation.tick, 0);
  assert.equal(simulation.device(inbox).lastMessage, null);
  assert.deepEqual(simulation.device(inbox).messages, []);
});

test("подсказки ящика не предлагают peers", () => {
  const dot = eventCompletion("this.", "this.".length);
  const names = dot.items.map((item) => item.name);
  assert.equal(names.includes("this.peers"), false);
  assert.equal(names.includes("this.tick"), true);
  assert.equal(names.includes("this.messages"), true);
  assert.equal(names.includes("this.messages.getNew"), true);
  assert.equal(names.includes("this.messages.getLast"), true);
  assert.equal(names.includes("this.messages.getAll"), true);
  assert.equal(names.includes("this.send"), true);
});
