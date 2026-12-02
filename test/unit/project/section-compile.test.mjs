/** Сборка разделов: общий тик, изоляция проводов и устойчивые ID. */

import assert from "node:assert/strict";
import test from "node:test";
import { Signal } from "../../../src/index.js";
import { runPrepare } from "../../../src/scenario.js";
import {
  compareWirePlans,
  compileProjectSections,
  createSectionRun,
  previewSectionWires,
  sectionSourceKey,
} from "../../../src/section-compile.js";
import {
  focusDraftSection,
  moveDraftNode,
  normalizeDraftSnapshot,
  retypeDraftSection,
} from "../../../src/project-sections.js";

const A = Signal.Signals.signal_A;
const B = Signal.Signals.signal_B;

function scenario(source = "") {
  return {
    source,
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function constant(name, wire, value, signal = "signal_A") {
  const port = wire.startsWith("green") ? "green_output" : "red_output";
  return `constant ${name} = new Constant({
  enabled: true,
  ${port}: ${wire},
  signals: [{ signal: Signal.Signals.${signal}, constant: ${value} }]
})`;
}

function eventText(name) {
  return `event ${name} = new EventCombinator({
  run: { every_tick: true, input_changed: false },
  state: {}
})`;
}

const MARK_SOURCE = `export class Mark extends EventCombinator {
  init() {
    this.setOutput({
      network: "red_1",
      signals: [{ signal: Signal.Signals.signal_B, constant: 2 }]
    });
  }
  main() {
    const rolled = Math.trunc(this.random() * 1000);
    this.setOutput({
      network: "red_1",
      signals: [{ signal: Signal.Signals.signal_B, constant: rolled }]
    });
  }
}`;

function book(name, source, port, seen = []) {
  const color = port.startsWith("green") ? "green" : "red";
  return {
    migrated: true,
    selected: "d1",
    pending: null,
    legacy: null,
    blocks: [{
      id: "d1",
      name,
      source,
      stateEdit: null,
      bindings: [{
        id: "b1",
        direction: "out",
        port,
        networkId: "n9",
        network: port,
        color,
      }],
    }],
    nextBinding: 2,
    seenNetworks: [{ id: "n9", name: port, color }, ...seen],
    choice: null,
  };
}

function section(spec) {
  const node = {
    id: spec.id,
    type: spec.type,
    name: spec.name,
    scheme: spec.scheme,
    scenario: spec.scenario ?? scenario(),
  };
  if (spec.book) node.book = spec.book;
  return node;
}

function findNode(nodes, id) {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const nested = findNode(node.children, id);
      if (nested) return nested;
    }
  }
  return null;
}

function project(tree, active) {
  const current = findNode(tree, active);
  const snapshot = {
    scheme: current.scheme,
    scenario: current.scenario,
    active,
    tree,
  };
  if (current.book) snapshot.book = current.book;
  const normalized = normalizeDraftSnapshot(snapshot);
  assert.ok(normalized, "снимок разделов не собрался");
  return normalized;
}

function wireOf(compiled, sectionId, name) {
  const chosen = compiled.plan.wires.find((item) => item.scope === "global" && item.name === name)
    ?? compiled.plan.wires.find((item) => item.sectionId === sectionId && item.name === name);
  assert.ok(chosen, `${sectionId} ${name}`);
  const network = compiled.circuit.networks.find((item) => item.id === chosen.id);
  assert.ok(network);
  return { wire: chosen, network };
}

function signature(compiled) {
  return {
    devices: compiled.devices.map((device) => ({ ...device })),
    events: compiled.events.map((event) => ({
      id: event.id,
      sectionId: event.sectionId,
      name: event.name,
      source: event.source,
      bindings: event.bindings.map((binding) => ({
        direction: binding.direction,
        port: binding.port,
        network: binding.network,
        color: binding.color,
        networkId: binding.networkId,
      })),
    })),
  };
}

function stations() {
  return project([
    {
      id: "f1",
      type: "folder",
      name: "Станции",
      children: [
        section({
          id: "s1",
          type: "global-section",
          name: "Северная",
          scheme: constant("north", "green_1", 5),
        }),
        section({
          id: "s2",
          type: "section",
          name: "Южная",
          scheme: eventText("mark"),
          book: book("mark", MARK_SOURCE, "red_1", [{ id: "n8", name: "red_9", color: "red" }]),
        }),
      ],
    },
    {
      id: "f2",
      type: "folder",
      name: "Управление",
      children: [
        section({
          id: "s3",
          type: "section",
          name: "Диспетчер",
          scheme: constant("desk", "green_2", 1),
        }),
      ],
    },
  ], "s1");
}

async function samples(snapshot, ticks = 3) {
  const compiled = compileProjectSections(snapshot, { seed: 11 });
  assert.equal(compiled.diagnostics.map((item) => item.message).join("\n"), "");
  assert.equal(compiled.ok, true);
  const simulation = await compiled.circuit.createSimulation();
  const rows = [];
  for (let step = 0; step <= ticks; step += 1) {
    rows.push({
      tick: simulation.tick,
      green: simulation.read(wireOf(compiled, "s1", "green_1").network, A),
      red: simulation.read(wireOf(compiled, "s2", "red_1").network, B),
    });
    if (step < ticks) await simulation.step();
  }
  return { compiled, rows };
}

test("обычный и событийный блоки разных разделов идут одним тиком", async () => {
  const first = await samples(stations());
  assert.deepEqual(first.rows.map((row) => row.tick), [0, 1, 2, 3]);
  assert.ok(first.rows.every((row) => row.green === 5));
  assert.equal(first.rows[0].red, 2);
  assert.ok(new Set(first.rows.map((row) => row.red)).size > 1);

  const moved = moveDraftNode(moveDraftNode(stations(), "s2", "f2", 0), "s3", "f1", 0);
  const second = await samples(moved);
  assert.deepEqual(signature(first.compiled), signature(second.compiled));
  assert.deepEqual(first.rows, second.rows);
  assert.equal(sectionSourceKey(stations()), sectionSourceKey(moved));
  assert.equal(first.compiled.events[0].bindings[0].port, "red_1");
  assert.equal(first.compiled.events[0].bindings[0].network, "red_1");
  assert.equal(first.compiled.plan.wires.some((wire) => wire.name === "red_9"), false);
});

test("одинаковые локальные провода изолированы, пока нет глобального совпадения", async () => {
  const local = project([
    section({ id: "s1", type: "section", name: "Северная", scheme: constant("north", "green_1", 3) }),
    section({ id: "s2", type: "section", name: "Южная", scheme: constant("south", "green_1", 4) }),
  ], "s1");
  const isolated = compileProjectSections(local, { seed: 3 });
  assert.equal(isolated.ok, true);
  const north = wireOf(isolated, "s1", "green_1");
  const south = wireOf(isolated, "s2", "green_1");
  assert.notEqual(north.wire.id, south.wire.id);
  assert.equal(north.wire.engineName === "green_1" || south.wire.engineName === "green_1", true);
  assert.notEqual(north.wire.engineName, south.wire.engineName);
  const firstRun = await isolated.circuit.createSimulation();
  assert.equal(firstRun.read(north.network, A), 3);
  assert.equal(firstRun.read(south.network, A), 4);

  const global = retypeDraftSection(local, "s2", "global-section");
  const preview = previewSectionWires(global, { previous: isolated.plan, seed: 3 });
  const joined = compileProjectSections(global, { previous: isolated.plan, seed: 3 });
  assert.equal(joined.ok, true);
  assert.deepEqual(preview.comparison, joined.comparison);
  assert.equal(joined.comparison.some((item) => item.name === "green_1" && item.before === "local" && item.after === "global"), true);
  const shared = wireOf(joined, "s1", "green_1");
  assert.equal(shared.wire.scope, "global");
  assert.equal(wireOf(joined, "s2", "green_1").wire.id, shared.wire.id);
  const sharedRun = await joined.circuit.createSimulation();
  assert.equal(sharedRun.read(shared.network, A), 7);

  const split = retypeDraftSection(global, "s2", "section");
  const apart = compileProjectSections(split, { previous: joined.plan, seed: 3 });
  assert.equal(apart.comparison.some((item) => item.name === "green_1" && item.before === "global" && item.after === "local"), true);
  const apartRun = await apart.circuit.createSimulation();
  assert.equal(apartRun.read(wireOf(apart, "s1", "green_1").network, A), 3);
  assert.equal(apartRun.read(wireOf(apart, "s2", "green_1").network, A), 4);
});

test("два глобальных раздела сразу складывают одноимённый провод", async () => {
  const snapshot = project([
    section({ id: "s1", type: "global-section", name: "Северная", scheme: constant("north", "green_1", 3) }),
    section({ id: "s2", type: "global-section", name: "Южная", scheme: `${constant("south", "green_1", 4)}\n${constant("lamp", "red_1", 1, "signal_B")}` }),
  ], "s1");
  const compiled = compileProjectSections(snapshot, { seed: 3 });
  assert.equal(compiled.ok, true);
  const green = wireOf(compiled, "s1", "green_1");
  const red = wireOf(compiled, "s2", "red_1");
  assert.equal(green.wire.scope, "global");
  assert.deepEqual(green.wire.sections, ["s1", "s2"]);
  assert.notEqual(green.wire.id, red.wire.id);
  assert.equal(red.wire.color, "red");
  const simulation = await compiled.circuit.createSimulation();
  assert.equal(simulation.read(green.network, A), 7);
  assert.equal(simulation.read(red.network, B), 1);
});

test("привязка события создаёт провод, просмотр сети и подсказка — нет", () => {
  const snapshot = project([
    section({
      id: "s1",
      type: "global-section",
      name: "Северная",
      scheme: eventText("clock"),
      book: book("clock", "export class Clock extends EventCombinator {}", "green_1", [
        { id: "n4", name: "red_9", color: "red" },
      ]),
    }),
    section({ id: "s2", type: "section", name: "Южная", scheme: constant("south", "green_1", 6) }),
  ], "s2");
  const compiled = compileProjectSections(snapshot, { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  const shared = wireOf(compiled, "s2", "green_1");
  assert.equal(shared.wire.scope, "global");
  assert.deepEqual(shared.wire.sections, ["s1"]);
  assert.equal(compiled.plan.wires.some((wire) => wire.name === "red_9"), false);
  assert.equal(compiled.events[0].bindings[0].port, "green_1");
  assert.equal(compiled.events[0].bindings[0].networkId, shared.wire.id);
});

test("невалидный глобальный раздел не объявляет общий провод", () => {
  const snapshot = project([
    section({
      id: "s1",
      type: "global-section",
      name: "Северная",
      scheme: "constant broken = new Constant({\n  green_output: green_1",
    }),
    section({ id: "s2", type: "section", name: "Южная", scheme: constant("south", "green_1", 4) }),
  ], "s2");
  const preview = previewSectionWires(snapshot);
  assert.equal(preview.ok, false);
  const issue = preview.diagnostics.find((item) => item.sectionId === "s1");
  assert.ok(issue);
  assert.match(issue.path, /Северная/);
  assert.equal(typeof issue.line, "number");
  const green = preview.plan.wires.find((wire) => wire.name === "green_1");
  assert.equal(green.scope, "local");
  assert.equal(green.sectionId, "s2");
});

test("ошибка скрытого раздела хранит раздел и строку и не стирает границу", async () => {
  const good = project([
    section({ id: "s1", type: "section", name: "Северная", scheme: constant("north", "green_1", 3) }),
    section({ id: "s2", type: "section", name: "Южная", scheme: constant("south", "red_1", 4, "signal_B") }),
  ], "s1");
  const run = createSectionRun({ seed: 5 });
  const launched = await run.launch(good);
  assert.equal(launched.applied, true);
  await run.step();
  await run.step();
  const kept = run.publication;
  assert.equal(kept.tick, 2);
  const broken = project([
    section({ id: "s1", type: "section", name: "Северная", scheme: constant("north", "green_1", 3) }),
    section({
      id: "s2",
      type: "section",
      name: "Южная",
      scheme: `${constant("source", "red_1", 4, "signal_B")}\n${constant("source", "red_2", 1, "signal_B")}`,
    }),
  ], "s1");
  const checked = run.check(broken);
  assert.equal(checked.ok, false);
  const issue = checked.diagnostics.find((item) => item.sectionId === "s2");
  assert.ok(issue);
  assert.match(issue.path, /Южная/);
  assert.equal(issue.block, "source");
  assert.ok(issue.line >= 1);
  const opened = run.openIssue(broken, issue);
  assert.equal(opened.snapshot.active, "s2");
  assert.equal(opened.line, issue.line);
  assert.equal(run.publication.tick, kept.tick);
  assert.equal(run.publication.history, kept.history);
  const refused = await run.launch(broken);
  assert.equal(refused.applied, false);
  assert.equal(run.publication.tick, kept.tick);
  assert.equal(run.publication.history, kept.history);
});

test("повторный запуск после разделения сети не переносит старые суммы и Worker", async () => {
  const both = project([
    section({ id: "s1", type: "global-section", name: "Северная", scheme: constant("north", "green_1", 3) }),
    section({
      id: "s2",
      type: "global-section",
      name: "Южная",
      scheme: `${constant("south", "green_1", 4)}\n${eventText("mark")}`,
      book: book("mark", "export class Mark extends EventCombinator {}", "red_1"),
    }),
  ], "s1");
  const opens = [];
  const run = createSectionRun({ seed: 8 });
  const open = async (compiled) => {
    const byId = new Map();
    for (const event of compiled.events) {
      const device = compiled.circuit.devices.find((item) => compiled.circuit.deviceId(item) === event.id);
      byId.set(event.id, device);
    }
    const handle = { calls: 0, stopped: false };
    const executor = {
      replayInit: true,
      prepare(request) {
        if (handle.stopped) throw new Error("stale-worker");
        handle.calls += 1;
        return runPrepare(request, byId);
      },
    };
    const simulation = await compiled.circuit.createSimulation({ executor });
    opens.push(handle);
    return {
      simulation,
      stop() {
        handle.stopped = true;
      },
    };
  };
  const started = await run.launch(both, { open });
  assert.equal(started.applied, true, started.diagnostics?.map((item) => item.message).join("\n"));
  await run.step();
  await run.step();
  await run.step();
  const shared = run.publication.networks.find((network) => network.name === "green_1");
  assert.equal(shared.signals.find((signal) => signal.name === "signal-A").constant, 7);
  const spent = run.publication.history;
  const firstCalls = opens[0].calls;
  assert.ok(spent > 1);

  const split = retypeDraftSection(retypeDraftSection(both, "s1", "section"), "s2", "section");
  const again = await run.launch(split, { open });
  assert.equal(again.applied, true);
  assert.equal(opens[0].stopped, true);
  assert.equal(run.publication.tick, 0);
  assert.ok(run.publication.history < spent);
  const north = run.publication.networks.find((network) => network.name === "green_1" && network.sectionId === "s1");
  const south = run.publication.networks.find((network) => network.name === "green_1" && network.sectionId === "s2");
  assert.equal(north.signals.find((signal) => signal.name === "signal-A").constant, 3);
  assert.equal(south.signals.find((signal) => signal.name === "signal-A").constant, 4);
  await run.step();
  assert.equal(opens[0].calls, firstCalls);
  assert.equal(opens[0].stopped, true);
});

test("имена устройств уникальны внутри раздела, ссылка на чужой блок указывает раздел и строку", () => {
  const duplicated = project([
    section({
      id: "s1",
      type: "section",
      name: "Северная",
      scheme: `${constant("source", "red_1", 1)}\n${constant("source", "red_2", 2)}`,
    }),
  ], "s1");
  const names = compileProjectSections(duplicated);
  assert.equal(names.ok, false);
  const clash = names.diagnostics.find((item) => item.code === "duplicate-device");
  assert.match(clash.path, /Северная/);
  assert.equal(clash.block, "source");
  assert.ok(clash.line > 1);

  const paired = project([
    section({
      id: "s1",
      type: "section",
      name: "Северная",
      scheme: `${eventText("clock")}\npeers clock { receiver: other }`,
    }),
    section({
      id: "s2",
      type: "section",
      name: "Южная",
      scheme: eventText("other"),
    }),
  ], "s1");
  const peers = compileProjectSections(paired);
  const link = peers.diagnostics.find((item) => item.code === "invalid-peers");
  const peerLine = paired.tree[0].scheme.split("\n").findIndex((line) => line.includes("peers")) + 1;
  assert.equal(link.sectionId, "s1");
  assert.match(link.path, /Северная/);
  assert.equal(link.line, peerLine);
  assert.equal(link.block, "clock");
  const repeated = project([
    section({ id: "s1", type: "section", name: "Северная", scheme: constant("source", "green_1", 1) }),
    section({ id: "s2", type: "section", name: "Южная", scheme: constant("source", "green_1", 2) }),
  ], "s1");
  const allowed = compileProjectSections(repeated);
  assert.equal(allowed.ok, true, allowed.diagnostics.map((item) => item.message).join("\n"));
  assert.equal(new Set(allowed.devices.map((device) => device.id)).size, 2);
});

test("активный раздел и порядок дерева не меняют провода и ключ исходников", () => {
  const original = stations();
  const focused = focusDraftSection(original, "s3");
  const shuffled = moveDraftNode(original, "s1", "f2", 1);
  const first = previewSectionWires(original);
  const second = previewSectionWires(shuffled);
  const third = previewSectionWires(focused);
  assert.equal(first.ok, true, first.diagnostics.map((item) => item.message).join("\n"));
  assert.deepEqual(first.plan.wires, second.plan.wires);
  assert.deepEqual(first.plan.devices, third.plan.devices);
  assert.deepEqual(compareWirePlans(first.plan, second.plan), []);
  assert.equal(sectionSourceKey(original), sectionSourceKey(focused));
  assert.equal(sectionSourceKey(original), sectionSourceKey(shuffled));
});
