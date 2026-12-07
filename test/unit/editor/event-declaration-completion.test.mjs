/** Подсказки именованного блока: объявление, поля, фазы и сообщения. */

import assert from "node:assert/strict";
import test from "node:test";
import { applyEventCompletion, eventCompletion } from "../../../src/event-complete.js";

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
  assert.equal(names.includes("this.lastTrain"), true);
  assert.equal(names.includes("this.arrived"), true);
  assert.equal(names.includes("this.state"), false);
  const labels = dot.items.filter((item) => item.name === "this.lastTrain" || item.name === "this.arrived");
  assert.deepEqual(labels.map((item) => [item.value, item.label]), [
    ["this.lastTrain", "внутреннее поле"],
    ["this.arrived", "публичное поле"],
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

test("класс EventCombinator предлагает send и не предлагает снятые методы", () => {
  const source = "export class Arrival extends EventCombinator {\n  main() {\n    this.sen\n  }\n}\n";
  const found = namesAt(source, "this.sen");
  assert.equal(found.items.some((item) => item.name === "this.send"), true);
  assert.equal(found.items.some((item) => item.name === "this.pulse"), false);
  assert.equal(found.items.some((item) => item.name === "this.setOutput"), false);
  assert.equal(found.items.some((item) => item.name === "this.random"), false);
  const body = "export class Arrival extends EventCombinator {\n  \n}\n";
  const caret = body.indexOf("{\n  ") + "{\n  ".length;
  const init = eventCompletion(body, caret);
  assert.equal(init.items.some((item) => item.name === "init"), true);
  assert.equal(init.items.some((item) => item.name === "main"), true);
  assert.equal(init.items.some((item) => item.name === "EventCombinator"), true);
  assert.equal(init.items.some((item) => item.name === "this.state"), true);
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

function placed(source, needle, wires = [], catalog = null) {
  const caret = source.indexOf(needle) + needle.length;
  return eventCompletion(source, caret, caret, wires, catalog);
}

function inserted(source, needle, pick, wires = [], catalog = null) {
  const found = placed(source, needle, wires, catalog);
  const item = found.items.find(pick);
  assert.ok(item, found.items.map((entry) => entry.value).join(", "));
  const applied = applyEventCompletion(source, found.anchor, item);
  return {
    found,
    item,
    applied,
    text: source.slice(0, found.anchor.range.start) + applied.token + source.slice(found.anchor.range.end),
  };
}

test("префиксы Network, Signal, this, фазы и раздела раскрываются по уровням", () => {
  const body = "Block {\n  before() {\n    \n  }\n  after() {\n    \n  }\n}\n";
  const before = body.replace("    \n  }\n  after", "    Netw\n  }\n  after");
  const network = inserted(before, "Netw", (item) => item.value === "Network", [{ name: "red_1", color: "red" }]);
  assert.equal(network.item.reopen, true);
  assert.equal(network.applied.token, "Network.");
  assert.match(network.text, /Network\./);
  const wires = eventCompletion(network.text, network.found.anchor.range.start + network.applied.cursor);
  assert.equal(wires.items.some((item) => item.kind === "network" && item.value === "red_1"), false);
  const withWire = eventCompletion(
    network.text,
    network.found.anchor.range.start + network.applied.cursor,
    network.found.anchor.range.start + network.applied.cursor,
    [{ name: "red_1", color: "red" }],
  );
  assert.equal(withWire.items.some((item) => item.kind === "network" && item.value === "red_1"), true);
  const chosen = applyEventCompletion(network.text, withWire.anchor, withWire.items.find((item) => item.value === "red_1"));
  const wired = network.text.slice(0, withWire.anchor.range.start) + chosen.token + network.text.slice(withWire.anchor.range.end);
  const dotted = `${wired.slice(0, withWire.anchor.range.start + chosen.cursor)}.`;
  const calls = eventCompletion(dotted, dotted.length, dotted.length, [{ name: "red_1", color: "red" }]);
  const setCall = calls.items.find((item) => item.value === "set");
  assert.equal(setCall.label, "set(signal, value = 1); вызов set(signal)");
  const manual = placed(body.replace("    \n  }\n  after", "    Network.\n  }\n  after"), "Network.", [{ name: "green_1", color: "green" }]);
  assert.equal(manual.context.kind, "network");
  assert.equal(manual.items.some((item) => item.value === "green_1"), true);

  const signal = inserted(body.replace("    \n  }\n  after", "    Sig\n  }\n  after"), "Sig", (item) => item.value === "Signal");
  assert.equal(signal.item.reopen, true);
  assert.equal(signal.applied.token, "Signal.");
  const group = eventCompletion(signal.text, signal.found.anchor.range.start + signal.applied.cursor);
  assert.equal(group.items.some((item) => item.value === "Signal.Signals" && item.reopen), true);
  const leaf = inserted(
    body.replace("    \n  }\n  after", "    Signal.Signals.signal_a\n  }\n  after"),
    "signal_a",
    (item) => item.value === "Signal.Signals.signal_A",
  );
  assert.equal(leaf.applied.token, "Signal.Signals.signal_A");
  assert.equal(leaf.text.includes("signal_a"), false);
  assert.equal((leaf.text.match(/Signal\.Signals\.signal_A/gu) ?? []).length, 1);

  const api = placed(body.replace("    \n  }\n  after", "    thi\n  }\n  after"), "thi");
  assert.equal(api.items.some((item) => item.name === "this.tick"), true);
  assert.equal(api.items.some((item) => item.name === "this.send"), true);
  assert.equal(api.items.every((item) => item.name.startsWith("this.")), true);
  const tick = inserted(body.replace("    \n  }\n  after", "    thi\n  }\n  after"), "thi", (item) => item.name === "this.tick");
  assert.equal(tick.applied.token, "this.tick");

  const phase = inserted("Block {\n  bef\n}\n", "bef", (item) => item.name === "before");
  assert.equal(phase.item.snippet, "method");
  assert.equal(phase.text, "Block {\n  before() {\n  \t\n  }\n}\n");
  const after = inserted("Block {\n  aft\n}\n", "aft", (item) => item.name === "after");
  assert.equal(after.text, "Block {\n  after() {\n  \t\n  }\n}\n");
  const kept = placed("Block {\n  before()\n}\n", "before");
  const again = applyEventCompletion("Block {\n  before()\n}\n", kept.anchor, kept.items.find((item) => item.snippet === "method"));
  assert.equal(again.token, "before");

  const section = inserted("Block {\n  before() {\n    Sou\n  }\n}\n", "Sou", (item) => item.value === "South", [], CATALOG);
  assert.equal(section.item.reopen, true);
  assert.equal(section.applied.token, "South.");
  const blocks = eventCompletion(section.text, section.found.anchor.range.start + section.applied.cursor, section.found.anchor.range.start + section.applied.cursor, [], CATALOG);
  assert.deepEqual(blocks.items.map((item) => item.value), ["Inbox"]);
  assert.equal(blocks.items[0].reopen, true);
  const block = applyEventCompletion(section.text, blocks.anchor, blocks.items[0]);
  const addressed = section.text.slice(0, blocks.anchor.range.start) + block.token + section.text.slice(blocks.anchor.range.end);
  const fields = eventCompletion(addressed, blocks.anchor.range.start + block.cursor, blocks.anchor.range.start + block.cursor, [], CATALOG);
  assert.deepEqual(fields.items.map((item) => item.value), ["seen"]);
  assert.equal(fields.items[0].reopen, false);

  assert.equal(placed("Block {\n  before() {\n    const text = \"Netw\";\n  }\n}\n", "Netw").items.length, 0);
  assert.equal(placed("Block {\n  before() {\n    // Sig signal_a\n  }\n}\n", "Sig").items.length, 0);
  assert.equal(placed("Block {\n  Netw\n}\n", "Netw").items.some((item) => item.value === "Network"), false);
});

test("if, for и методы блока вставляются один раз и не путают соседей", () => {
  const condition = inserted("Alpha {\n  before() {\n    if\n  }\n}\n", "if", (item) => item.snippet === "if");
  assert.equal(condition.applied.cursor, "if (".length);
  assert.equal(condition.text, "Alpha {\n  before() {\n    if () {\n    \t\n    }\n  }\n}\n");
  const nested = "Alpha {\n\tbefore() {\n\t\tfor\n\t}\n}\n";
  const loop = inserted(nested, "\tfor", (item) => item.snippet === "for");
  assert.equal(loop.applied.cursor, "for (".length);
  assert.equal(loop.applied.token, "for (;;) {\n\t\t\t\n\t\t}");
  const paired = "Alpha {\n\tbefore() {\n\t\tif (\n\t}\n}\n";
  const kept = inserted(paired, "if", (item) => item.snippet === "if");
  assert.equal(kept.applied.token, "if");
  assert.equal(kept.text, paired);

  const alpha = "Alpha {\n  last = 1;\n  before() {\n    this.up\n  }\n  update() {}\n}\nBeta {\n  other() {}\n}\n";
  const own = placed(alpha, "this.up");
  const names = own.items.map((item) => item.value);
  assert.equal(names.includes("this.update"), true);
  assert.equal(names.includes("this.other"), false);
  assert.equal(names.includes("this.last"), false);
  assert.equal(names.includes("this.tick"), false);
  const call = inserted(alpha, "this.up", (item) => item.value === "this.update");
  assert.equal(call.applied.token, "this.update()");
  assert.equal(call.applied.cursor, "this.update(".length);
  const beta = "Alpha {\n  update() {}\n}\nBeta {\n  before() {\n    this.\n  }\n  other() {}\n}\n";
  const foreign = placed(beta, "this.").items.map((item) => item.name);
  assert.equal(foreign.includes("this.other"), true);
  assert.equal(foreign.includes("this.update"), false);
  assert.equal(foreign.includes("this.state"), false);
  const ready = "Alpha {\n  before() {\n    this.update()\n  }\n  update() {}\n}\n";
  const same = inserted(ready, "this.update", (item) => item.value === "this.update");
  assert.equal(same.applied.token, "this.update");
  const field = inserted("Block {\n  lastRun\n}\n", "lastRun", (item) => item.label === "внутреннее поле");
  assert.equal(field.applied.token.slice(field.applied.cursor, field.applied.selectionEnd), "null");
});

function atCaret(source, caret, pick, wires = [], catalog = null) {
  const found = eventCompletion(source, caret, caret, wires, catalog);
  const item = found.items.find(pick);
  assert.ok(item, found.items.map((entry) => entry.value ?? entry.name).join(", "));
  const applied = applyEventCompletion(source, found.anchor, item);
  const text = source.slice(0, found.anchor.range.start) + applied.token + source.slice(found.anchor.range.end);
  return { found, item, applied, text, caret: found.anchor.range.start + applied.cursor };
}

test("продолжение пути сохраняет готовую точку и суффикс", () => {
  const wires = [{ name: "green_1", color: "green" }, { name: "red_1", color: "red" }];
  const suffix = ".green_1.set(Signal.Signals.signal_A, 1)";
  const source = `Block {\n  before() {\n    Netw${suffix}\n    this.tick;\n  }\n  after() {\n  }\n}\n`;
  const caret = source.indexOf("Netw") + "Netw".length;
  const network = atCaret(source, caret, (item) => item.value === "Network", wires);
  assert.equal(network.found.anchor.slice, "Netw");
  assert.equal(source.slice(network.found.anchor.range.end), `${suffix}\n    this.tick;\n  }\n  after() {\n  }\n}\n`);
  assert.equal(network.applied.token, "Network");
  assert.equal(network.applied.reopen, true);
  assert.equal(network.applied.cursor, "Network".length + 1);
  assert.equal(network.text.includes(".."), false);
  assert.match(network.text, /Network\.green_1\.set\(Signal\.Signals\.signal_A, 1\)\n    this\.tick;/);
  assert.equal(network.text[network.caret - 1], ".");
  assert.equal(network.text.slice(network.caret, network.caret + "green_1".length), "green_1");
  const again = eventCompletion(network.text, network.caret, network.caret, wires);
  assert.equal(again.context.kind, "network");
  assert.equal(again.anchor.slice, "green_1");
  assert.equal(again.items.some((item) => item.kind === "namespace"), false);
  assert.equal(again.items.some((item) => item.value === "red_1"), true);
  const chosen = applyEventCompletion(network.text, again.anchor, again.items.find((item) => item.value === "red_1"));
  const replaced = network.text.slice(0, again.anchor.range.start) + chosen.token + network.text.slice(again.anchor.range.end);
  assert.match(replaced, /Network\.red_1\.set\(Signal\.Signals\.signal_A, 1\)\n    this\.tick;/);
  assert.equal(replaced.includes("green_1"), false);

  const fresh = "Block {\n  before() {\n    Netw\n  }\n}\n";
  const empty = atCaret(fresh, fresh.indexOf("Netw") + 4, (item) => item.value === "Network", wires);
  assert.equal(empty.applied.token, "Network.");
  assert.equal(empty.applied.cursor, "Network.".length);
  assert.equal(empty.text[empty.caret - 1], ".");
  const listed = eventCompletion(empty.text, empty.caret, empty.caret, wires);
  assert.equal(listed.context.kind, "network");
  assert.equal(listed.items.some((item) => item.value === "green_1"), true);

  const dotted = fresh.replace("Netw", "Netw.");
  const ended = atCaret(dotted, dotted.indexOf("Netw") + 4, (item) => item.value === "Network", wires);
  assert.equal(ended.applied.token, "Network");
  assert.equal(ended.text.includes(".."), false);
  assert.equal(ended.text.slice(ended.caret - "Network.".length, ended.caret), "Network.");
  const afterDot = eventCompletion(ended.text, ended.caret, ended.caret, wires);
  assert.equal(afterDot.context.kind, "network");
  assert.equal(afterDot.anchor.range.start, afterDot.anchor.range.end);

  const consumed = "Netw.green_1.set(Signal.Signals.signal_A, 1)";
  const inside = applyEventCompletion(consumed, { range: { start: 0, end: "Netw.".length } }, { value: "Network", reopen: true });
  assert.equal(inside.token, "Network.");
  assert.equal(inside.cursor, "Network.".length);
  assert.equal(inside.token + consumed.slice("Netw.".length), "Network.green_1.set(Signal.Signals.signal_A, 1)");

  const signalSuffix = ".Signals.signal_A";
  const signalSource = `Block {\n  before() {\n    Sig${signalSuffix}\n    this.tick;\n  }\n}\n`;
  const signal = atCaret(signalSource, signalSource.indexOf("Sig") + 3, (item) => item.value === "Signal");
  assert.equal(signal.applied.token, "Signal");
  assert.equal(signal.text.includes(".."), false);
  assert.match(signal.text, /Signal\.Signals\.signal_A\n    this\.tick;/);
  assert.equal(signal.text.slice(signal.caret, signal.caret + "Signals".length), "Signals");
  const categories = eventCompletion(signal.text, signal.caret, signal.caret);
  assert.equal(categories.anchor.slice, "Signal.Signals");
  assert.equal(categories.items.some((item) => item.value === "Signal.Signals" && item.reopen), true);

  const categorySource = `Block {\n  before() {\n    Signal.Sig.signal_A\n  }\n}\n`;
  const category = atCaret(categorySource, categorySource.indexOf("Signal.Sig") + "Signal.Sig".length, (item) => item.value === "Signal.Signals");
  assert.equal(category.applied.token, "Signal.Signals");
  assert.equal(category.text.includes(".."), false);
  assert.match(category.text, /Signal\.Signals\.signal_A/);
  assert.equal(category.text.slice(category.caret, category.caret + "signal_A".length), "signal_A");
  const leaves = eventCompletion(category.text, category.caret, category.caret);
  assert.equal(leaves.anchor.slice, "Signal.Signals.signal_A");
  assert.equal(leaves.items.some((item) => item.value === "Signal.Signals.signal_A" && item.reopen !== true), true);

  const addressed = "Block {\n  before() {\n    Sou.Inbox.seen\n    this.tick;\n  }\n}\n";
  const section = atCaret(addressed, addressed.indexOf("Sou") + 3, (item) => item.value === "South", [], CATALOG);
  assert.equal(section.applied.token, "South");
  assert.equal(section.text.includes(".."), false);
  assert.match(section.text, /South\.Inbox\.seen\n    this\.tick;/);
  assert.equal(section.text.slice(section.caret, section.caret + "Inbox".length), "Inbox");
  const blocks = eventCompletion(section.text, section.caret, section.caret, [], CATALOG);
  assert.equal(blocks.context.kind, "address");
  assert.equal(blocks.anchor.slice, "Inbox");
  assert.equal(blocks.items.some((item) => item.value === "Inbox" && item.reopen), true);
  const block = applyEventCompletion(section.text, blocks.anchor, blocks.items.find((item) => item.value === "Inbox"));
  const withBlock = section.text.slice(0, blocks.anchor.range.start) + block.token + section.text.slice(blocks.anchor.range.end);
  const blockCaret = blocks.anchor.range.start + block.cursor;
  assert.match(withBlock, /South\.Inbox\.seen/);
  assert.equal(withBlock.slice(blockCaret, blockCaret + "seen".length), "seen");
  const fields = eventCompletion(withBlock, blockCaret, blockCaret, [], CATALOG);
  assert.equal(fields.anchor.slice, "seen");
  assert.equal(fields.items[0].reopen, false);
});
