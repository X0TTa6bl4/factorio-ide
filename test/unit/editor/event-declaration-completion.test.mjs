/** Подсказки именованного блока: объявление, поля, фазы и сообщения. */

import assert from "node:assert/strict";
import test from "node:test";
import { eventCompletion } from "../../../src/event-complete.js";

const BLOCK = `Arrivals {
  lastTrain = null;
  public arrived = [];
  before() {
    this.
  }
  after() {
  }
}
`;

const CATALOG = {
  section: "North",
  sections: [
    { name: "North", blocks: [{ name: "Arrivals", publicFields: ["arrived"] }] },
    { name: "South", blocks: [{ name: "Inbox", publicFields: ["seen"] }] },
  ],
};

function namesAt(source, needle, catalog = null) {
  const caret = source.indexOf(needle) + needle.length;
  return eventCompletion(source, caret, caret, [], catalog);
}

test("в теле блока предлагаются public, before и after", () => {
  const found = namesAt("Arrivals {\n  pu\n}\n", "pu");
  assert.deepEqual(found.items.map((item) => item.name), ["public"]);
  assert.equal(found.context.kind, "declaration");
  const open = namesAt("Arrivals {\n  \n}\n", "{\n  ");
  const offered = open.items.map((item) => item.name);
  assert.deepEqual(offered, ["public", "before", "after"]);
  assert.equal(offered.includes("init"), false);
  assert.equal(offered.includes("main"), false);
  assert.equal(offered.includes("EventCombinator"), false);
  assert.equal(offered.includes("this.peers"), false);
});

test("внутри before предлагаются фазы сообщений и свои поля", () => {
  const dot = namesAt(BLOCK, "this.");
  const names = dot.items.map((item) => item.name);
  assert.equal(names.includes("this.tick"), true);
  assert.equal(names.includes("this.send"), true);
  assert.equal(names.includes("this.messages.getNew"), true);
  assert.equal(names.includes("this.messages.getLast"), true);
  assert.equal(names.includes("this.messages.getAll"), true);
  assert.equal(names.includes("this.peers"), false);
  assert.equal(names.includes("init"), false);
  assert.equal(names.includes("main"), false);
  assert.equal(names.includes("receiver"), false);

  const state = namesAt(BLOCK.replace("this.", "this.state."), "this.state.");
  assert.equal(state.context.kind, "state");
  assert.deepEqual(state.items.map((item) => [item.value, item.label]), [
    ["arrived", "публичное поле"],
    ["lastTrain", "внутреннее поле"],
  ]);
});

test("адрес другого блока отдаёт только публичные поля", () => {
  const source = "Arrivals {\n  before() {\n    South.Inbox.\n  }\n}\n";
  const found = namesAt(source, "South.Inbox.", CATALOG);
  assert.equal(found.context.kind, "address");
  assert.deepEqual(found.items.map((item) => item.value), ["seen"]);
  assert.equal(found.items.every((item) => item.label === "публичное поле"), true);
  const sections = namesAt("Arrivals {\n  before() {\n    Sou\n  }\n}\n", "Sou", CATALOG);
  assert.equal(sections.items.some((item) => item.value === "South" && item.label === "раздел"), true);
});

test("класс EventCombinator сохраняет прежний API", () => {
  const source = "export class Arrival extends EventCombinator {\n  main() {\n    this.pul\n  }\n}\n";
  const found = namesAt(source, "this.pul");
  assert.equal(found.items.some((item) => item.name === "this.pulse"), true);
  const body = "export class Arrival extends EventCombinator {\n  \n}\n";
  const caret = body.indexOf("{\n  ") + "{\n  ".length;
  const init = eventCompletion(body, caret);
  assert.equal(init.items.some((item) => item.name === "init"), true);
  assert.equal(init.items.some((item) => item.name === "main"), true);
  assert.equal(init.items.some((item) => item.name === "EventCombinator"), true);
});

test("сценарий предлагает канонические сигналы, методы сети и заготовки своих полей", () => {
  const lookup = (query) => namesAt(BLOCK.replace("this.", query), query);
  const signal = lookup("Signal.Signals.signal_a");
  assert.ok(signal.items.some((item) => item.value === "Signal.Signals.signal_A"));
  const group = lookup("Signal.Sig");
  assert.ok(group.items.some((item) => item.value === "Signal.Signals" && item.reopen));

  const custom = namesAt("Block {\n  lastRun\n}\n", "lastRun");
  assert.deepEqual(custom.items.map((item) => item.label), ["метод", "внутреннее поле", "публичное поле"]);
  const typed = namesAt("Block {\n  public lastRun\n}\n", "lastRun");
  assert.deepEqual(typed.items.map((item) => item.value), ["lastRun = null;"]);
  const helper = namesAt("Block {\n  update() {\n    this.\n  }\n}\n", "this.");
  assert.ok(helper.items.some((item) => item.name === "this.tick"));
  const wireText = BLOCK.replace("this.", "Network.red_1.se");
  const at = wireText.indexOf(".se") + 3;
  const methods = eventCompletion(wireText, at, at, [{ name: "red_1", color: "red" }]);
  assert.deepEqual(methods.items.map((item) => item.value), ["set"]);
});
