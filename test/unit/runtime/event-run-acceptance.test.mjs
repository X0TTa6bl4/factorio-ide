/** Сквозная приёмка: адреса, фазы, сообщения 4→5→6, сеть 9→10→11 и нулевая сумма. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { EventCombinator } from "../../../src/index.js";
import { eventCompletion } from "../../../src/event-complete.js";
import { describeNetworkSignals } from "../../../src/signal-contributors.js";
import { compileProjectSections, resolveBlockAddress } from "../../../src/section-compile.js";
import { docArticles } from "../../../pages/docs/content.js";
import {
  ORDER_LOG,
  acceptanceProject,
} from "../../fixtures/event-run-acceptance.mjs";

function eventsOf(compiled) {
  return compiled.circuit.devices.filter((device) => device instanceof EventCombinator);
}

function stateOf(simulation, device) {
  return simulation.device(device).state;
}

async function boot(test2First = false, scheduler = "full") {
  const project = acceptanceProject(test2First);
  const compiled = compileProjectSections(project, { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  const simulation = await compiled.circuit.createSimulation({ scheduler });
  const events = eventsOf(compiled);
  const byName = new Map(events.map((device) => [device.constructor.name, device]));
  return { compiled, simulation, project, byName };
}

async function until(simulation, tick) {
  while (simulation.tick < tick) await simulation.step();
}

function wireSignals(compiled, simulation, name) {
  const wire = compiled.plan.wires.find((item) => item.name === name && item.scope === "global");
  assert.ok(wire, name);
  const described = describeNetworkSignals(
    simulation.capture(),
    compiled.plan.outputs,
    compiled.combinatorIndex,
  );
  return described.get(wire.id) ?? [];
}

function channel(signals, name) {
  return signals.find((item) => item.name === name) ?? null;
}

function sourcePairs(row) {
  return (row?.sources ?? []).map((source) => `${source.label} ${source.value > 0 ? "+" : ""}${source.value}`);
}

test("адреса не включают папку, индексы совпадают с объявлениями", async () => {
  const { compiled, project } = await boot();
  assert.equal(resolveBlockAddress(project, "Test2.Inbox")?.sectionId, "s2");
  assert.equal(resolveBlockAddress(project, "Test1.Feed")?.blockName, "Feed");
  assert.equal(resolveBlockAddress(project, "Узел.Inbox"), null);
  assert.equal(resolveBlockAddress(project, "Линия.Feed"), null);
  const labels = compiled.combinatorIndex.entries.map((entry) => `${entry.sectionName}.${entry.label}`);
  assert.deepEqual(labels, ["Test1.A1", "Test1.A2", "Test2.C1", "Test2.D2"]);
  const green = compiled.plan.wires.filter((wire) => wire.name === "green_1");
  assert.equal(green.length, 1);
  assert.equal(green[0].scope, "global");
});

test("сообщения 4→5→6, публичный снимок и сеть 9→10→11 не зависят от порядка разделов", async () => {
  async function trace(test2First, scheduler) {
    globalThis[ORDER_LOG] = [];
    const { compiled, simulation, byName } = await boot(test2First, scheduler);
    const feed = byName.get("Feed");
    const watch = byName.get("Watch");
    const inbox = byName.get("Inbox");
    const frames = [];
    for (const tick of [1, 4, 5, 6, 9, 10, 11]) {
      await until(simulation, tick);
      const signals = wireSignals(compiled, simulation, "green_1");
      const feedState = stateOf(simulation, feed);
      const watchState = stateOf(simulation, watch);
      const inboxState = stateOf(simulation, inbox);
      frames.push({
        tick,
        order: globalThis[ORDER_LOG].slice(-3),
        phase: feedState.phase,
        afterTick: feedState.afterTick,
        c: feedState.c,
        scaled: feedState.scaled,
        e: feedState.e,
        watchTypes: watchState.types,
        watchNew: watchState.newType,
        watchAgain: watchState.again,
        watchSame: watchState.sameAll,
        watchLast: watchState.last,
        watchClosed: watchState.closed,
        watchOwn: watchState.ownOpened,
        watchSnap: watchState.snapOpened,
        inboxTypes: inboxState.types,
        inboxNew: inboxState.newType,
        inboxAgain: inboxState.again,
        inboxLast: inboxState.last,
        inboxSecret: inboxState.secret,
        inboxStamp: inboxState.stamp,
        inboxOpened: inboxState.opened,
        inboxAfter: inboxState.afterTypes,
        a: channel(signals, "signal-A"),
        cRow: channel(signals, "signal-C"),
        dRow: channel(signals, "signal-D"),
        eRow: channel(signals, "signal-E"),
        fRow: channel(signals, "signal-F"),
      });
      globalThis[ORDER_LOG].length = 0;
    }
    return frames;
  }

  try {
    const forward = await trace(false, "full");
    const reversed = await trace(true, "full");
    const optimized = await trace(false, "optimized");
    assert.deepEqual(reversed.map(({ order, ...rest }) => rest), forward.map(({ order, ...rest }) => rest));
    assert.deepEqual(optimized, forward);
    assert.deepEqual(forward[0].order, ["Feed", "Watch", "Inbox"]);
    assert.deepEqual(reversed[0].order, ["Inbox", "Feed", "Watch"]);

    const at1 = forward[0];
    assert.equal(at1.a.constant, 0);
    assert.deepEqual(sourcePairs(at1.a), ["Test1.A1 +1", "Test2.D2 -1"]);
    assert.equal(at1.inboxStamp, 0);
    assert.equal(at1.inboxSecret, "closed-field");
    assert.equal(at1.watchClosed, "closed-field");

    const at4 = forward[1];
    assert.deepEqual(at4.watchTypes, []);
    assert.equal(at4.watchNew, null);
    assert.equal(at4.watchLast, null);
    assert.deepEqual(at4.inboxTypes, []);
    assert.equal(at4.fRow, null);

    const at5 = forward[2];
    assert.equal(at5.phase, 5);
    assert.equal(at5.afterTick, 5);
    assert.deepEqual(at5.watchTypes, ["local"]);
    assert.equal(at5.watchNew, "local");
    assert.equal(at5.watchAgain, true);
    assert.equal(at5.watchSame, true);
    assert.equal(at5.watchLast, "local");
    assert.deepEqual(at5.inboxTypes, ["cross"]);
    assert.equal(at5.inboxNew, "cross");
    assert.equal(at5.inboxAgain, true);
    assert.deepEqual(at5.inboxAfter, ["cross"]);
    assert.equal(at5.inboxStamp, 4);
    assert.equal(at5.watchOwn, 5);
    assert.equal(at5.watchSnap, 0);
    assert.equal(at5.inboxOpened, 0);
    assert.equal(at5.fRow, null);
    assert.equal(at5.c, 0);
    assert.equal(at5.scaled, 0);
    assert.equal(at5.e, 0);

    const at6 = forward[3];
    assert.deepEqual(at6.watchTypes, []);
    assert.equal(at6.watchNew, null);
    assert.equal(at6.watchAgain, true);
    assert.equal(at6.watchLast, "local");
    assert.deepEqual(at6.inboxTypes, []);
    assert.equal(at6.inboxLast, "cross");
    assert.equal(at6.inboxStamp, 5);
    assert.equal(at6.watchSnap, 5);
    assert.equal(at6.inboxOpened, 5);
    assert.equal(at6.fRow.constant, 1);
    assert.deepEqual(sourcePairs(at6.fRow), ["Test1.Watch +1"]);

    const at9 = forward[4];
    assert.equal(at9.cRow, null);
    assert.equal(at9.dRow, null);
    assert.equal(at9.eRow, null);

    const at10 = forward[5];
    assert.equal(at10.phase, 10);
    assert.equal(at10.afterTick, 10);
    assert.equal(at10.c, 0);
    assert.equal(at10.scaled, 0);
    assert.equal(at10.e, 0);
    assert.equal(at10.cRow, null);
    assert.equal(at10.dRow, null);
    assert.equal(at10.eRow, null);
    assert.equal(at10.a.constant, 0);

    const at11 = forward[6];
    assert.equal(at11.c, 1);
    assert.equal(at11.scaled, 2);
    assert.equal(at11.e, 7);
    assert.equal(at11.cRow.constant, 1);
    assert.deepEqual(sourcePairs(at11.cRow), ["Test1.Feed +1"]);
    assert.equal(at11.dRow.constant, 2);
    assert.deepEqual(sourcePairs(at11.dRow), ["Test1.A2 +2"]);
    assert.equal(at11.eRow.constant, 7);
    assert.deepEqual(sourcePairs(at11.eRow), ["Test1.Feed +7"]);
  } finally {
    delete globalThis[ORDER_LOG];
  }
});

test("руководство, подсказки и каталог называют один контракт", () => {
  const event = docArticles().find((article) => article.slug === "event");
  const text = JSON.stringify(event);
  assert.equal(text.includes("Отладка"), false);
  assert.match(text, /self\.Watch/);
  assert.match(text, /Test2\.Inbox/);
  assert.match(text, /public /);
  assert.match(text, /getNew\(\)/);
  assert.match(text, /getAll\(\)/);
  assert.match(text, /getLast\(\)/);
  assert.match(text, /Test1\.A1/);
  assert.match(text, /Test2\.D2/);
  assert.match(text, /границе 10/);
  assert.match(text, /границе 11/);
  const names = eventCompletion("this.", "this.".length).items.map((item) => item.name);
  assert.equal(names.includes("this.messages.getNew"), true);
  assert.equal(names.includes("this.messages.getAll"), true);
  assert.equal(names.includes("this.messages.getLast"), true);
  assert.equal(names.includes("this.send"), true);
  assert.equal(names.includes("this.peers"), false);
  const root = new URL("../../../", import.meta.url);
  const editor = readFileSync(new URL(".cursor/docs/specs/editor.md", root), "utf8");
  const combinator = readFileSync(new URL(".cursor/docs/specs/event-combinator.md", root), "utf8");
  const ticks = readFileSync(new URL(".cursor/docs/specs/factorio/ticks.md", root), "utf8");
  assert.equal(editor.includes("справа «Отладка»"), false);
  assert.match(editor, /Test1\.A1/);
  assert.match(combinator, /getNew\(\)/);
  assert.match(combinator, /границе 11/);
  assert.match(ticks, /границе 11/);
  assert.equal(ticks.includes("публикует `B = 2` на границе 10"), false);
  const block = readFileSync(new URL("ui/components/event-block-editor.html", root), "utf8");
  const table = readFileSync(new URL("ui/components/live-signal-table.html", root), "utf8");
  const indexes = readFileSync(new URL("ui/components/runtime-combinator-index.html", root), "utf8");
  assert.match(block, /public /);
  assert.match(block, /getNew\(\)/);
  assert.equal(block.includes("Отладка"), false);
  assert.match(table, /Test1\.A1/);
  assert.match(table, /Test2\.D2/);
  assert.match(indexes, /A1/);
  assert.match(indexes, /D2/);
});
