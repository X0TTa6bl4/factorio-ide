/** Сборка разделов: общий тик, изоляция проводов и устойчивые ID. */

import assert from "node:assert/strict";
import test from "node:test";
import { EventCombinator, Signal } from "../../../src/index.js";
import { runPrepare } from "../../../src/scenario.js";
import { decodeDraftFile, encodeDraftFile, packWorkbench } from "../../../src/draft-store.js";
import {
  compareWirePlans,
  compileProjectSections,
  createSectionRun,
  previewEditorTopology,
  previewSectionWires,
  previewTypeChange,
  projectWireCatalog,
  resolveSectionWire,
  resetInspectSectionsMemo,
  resetSectionBundleCache,
  sectionSourceKey,
  stabilizeNetworkRecords,
  treeSectionLayoutKey,
} from "../../../src/section-compile.js";
import { editorTopologyForRevision } from "../../../src/editor-topology.js";
import {
  declareDraftNetwork,
  focusDraftSection,
  moveDraftNode,
  normalizeDraftSnapshot,
  removeDraftNode,
  renameDraftNode,
  retypeDraftSection,
} from "../../../src/project-sections.js";
import { projectWireScope } from "../../../src/wire-scope.js";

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
  state: {}
})`;
}

const MARK_SOURCE = `export class Mark extends EventCombinator {
  init() {
    Network.red_1.set(Signal.Signals.signal_B, 2);
  }
  main() {
    Network.red_1.set(Signal.Signals.signal_B, this.tick + 3);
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
  if (spec.networks) node.networks = spec.networks;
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
          name: "North",
          scheme: constant("north", "green_1", 5),
        }),
        section({
          id: "s2",
          type: "section",
          name: "South",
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
          name: "Desk",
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
    section({ id: "s1", type: "section", name: "North", scheme: constant("north", "green_1", 3) }),
    section({ id: "s2", type: "section", name: "South", scheme: constant("south", "green_1", 4) }),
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
    section({ id: "s1", type: "global-section", name: "North", scheme: constant("north", "green_1", 3) }),
    section({ id: "s2", type: "global-section", name: "South", scheme: `${constant("south", "green_1", 4)}\n${constant("lamp", "red_1", 1, "signal_B")}` }),
  ], "s1");
  const compiled = compileProjectSections(snapshot, { seed: 3 });
  assert.equal(compiled.ok, true);
  const green = wireOf(compiled, "s1", "green_1");
  const red = wireOf(compiled, "s2", "red_1");
  assert.equal(green.wire.scope, "global");
  assert.deepEqual(green.wire.sections, ["s1", "s2"]);
  assert.equal(green.wire.ownerSectionId, "s1");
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
      name: "North",
      scheme: eventText("clock"),
      book: book("clock", "export class Clock extends EventCombinator {}", "green_1", [
        { id: "n4", name: "red_9", color: "red" },
      ]),
    }),
    section({ id: "s2", type: "section", name: "South", scheme: constant("south", "green_1", 6) }),
  ], "s2");
  const compiled = compileProjectSections(snapshot, { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  const shared = wireOf(compiled, "s2", "green_1");
  assert.equal(shared.wire.scope, "global");
  assert.deepEqual(shared.wire.sections, ["s1", "s2"]);
  assert.equal(shared.wire.ownerSectionId, "s1");
  assert.equal(compiled.plan.wires.some((wire) => wire.name === "red_9"), false);
  assert.equal(compiled.events[0].bindings[0].port, "green_1");
  assert.equal(compiled.events[0].bindings[0].networkId, shared.wire.id);
});

test("невалидный глобальный раздел не объявляет общий провод", () => {
  const snapshot = project([
    section({
      id: "s1",
      type: "global-section",
      name: "North",
      scheme: "constant broken = new Constant({\n  green_output: green_1",
    }),
    section({ id: "s2", type: "section", name: "South", scheme: constant("south", "green_1", 4) }),
  ], "s2");
  const preview = previewSectionWires(snapshot);
  assert.equal(preview.ok, false);
  const issue = preview.diagnostics.find((item) => item.sectionId === "s1");
  assert.ok(issue);
  assert.match(issue.path, /North/);
  assert.equal(typeof issue.line, "number");
  const green = preview.plan.wires.find((wire) => wire.name === "green_1");
  assert.equal(green.scope, "local");
  assert.equal(green.sectionId, "s2");
});

test("ошибка скрытого раздела хранит раздел и строку и не стирает границу", async () => {
  const good = project([
    section({ id: "s1", type: "section", name: "North", scheme: constant("north", "green_1", 3) }),
    section({ id: "s2", type: "section", name: "South", scheme: constant("south", "red_1", 4, "signal_B") }),
  ], "s1");
  const run = createSectionRun({ seed: 5 });
  const launched = await run.launch(good);
  assert.equal(launched.applied, true);
  await run.step();
  await run.step();
  const kept = run.publication;
  assert.equal(kept.tick, 2);
  const broken = project([
    section({ id: "s1", type: "section", name: "North", scheme: constant("north", "green_1", 3) }),
    section({
      id: "s2",
      type: "section",
      name: "South",
      scheme: `${constant("source", "red_1", 4, "signal_B")}\n${constant("source", "red_2", 1, "signal_B")}`,
    }),
  ], "s1");
  const checked = run.check(broken);
  assert.equal(checked.ok, false);
  const issue = checked.diagnostics.find((item) => item.sectionId === "s2");
  assert.ok(issue);
  assert.match(issue.path, /South/);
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
    section({ id: "s1", type: "global-section", name: "North", scheme: constant("north", "green_1", 3) }),
    section({
      id: "s2",
      type: "global-section",
      name: "South",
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
      name: "North",
      scheme: `${constant("source", "red_1", 1)}\n${constant("source", "red_2", 2)}`,
    }),
  ], "s1");
  const names = compileProjectSections(duplicated);
  assert.equal(names.ok, false);
  const clash = names.diagnostics.find((item) => item.code === "duplicate-device");
  assert.match(clash.path, /North/);
  assert.equal(clash.block, "source");
  assert.ok(clash.line > 1);

  const paired = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: `${eventText("clock")}\npeers clock { receiver: other }`,
    }),
    section({
      id: "s2",
      type: "section",
      name: "South",
      scheme: eventText("other"),
    }),
  ], "s1");
  const peers = compileProjectSections(paired);
  const link = peers.diagnostics.find((item) => item.code === "invalid-peers");
  const peerLine = paired.tree[0].scheme.split("\n").findIndex((line) => line.includes("peers")) + 1;
  assert.equal(link.sectionId, "s1");
  assert.match(link.path, /North/);
  assert.equal(link.line, peerLine);
  assert.equal(link.block, "clock");
  const repeated = project([
    section({ id: "s1", type: "section", name: "North", scheme: constant("source", "green_1", 1) }),
    section({ id: "s2", type: "section", name: "South", scheme: constant("source", "green_1", 2) }),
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

test("green_1 и Network.green_1 — один провод, неизвестное имя диагностируется", () => {
  const old = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: constant("north", "green_1", 3),
      scenario: scenario("const seen = Network.green_1;\n// Network.green_9\nconst label = \"Network.green_8\";\n"),
    }),
  ], "s1");
  assert.equal(Object.hasOwn(old.tree[0], "networks"), false);
  const compiled = compileProjectSections(old, { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  const plain = resolveSectionWire(old, "s1", "green_1");
  const member = resolveSectionWire(old, "s1", "Network.green_1");
  assert.equal(plain.id, member.id);
  assert.equal(plain.engineName, member.engineName);
  assert.equal(projectWireCatalog(old, "s1").wires.some((wire) => wire.name === "green_1"), true);

  const unknown = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: constant("north", "green_1", 3),
      scenario: scenario("const missing = Network.green_9;\nconst bad = Network.not_a_wire;\n"),
    }),
  ], "s1");
  const refused = compileProjectSections(unknown, { seed: 1 });
  assert.equal(refused.ok, false);
  assert.equal(refused.diagnostics.some((item) => item.code === "unknown-network" && item.message === "Неизвестная сеть green_9" && item.view === "events"), true);
  assert.equal(refused.diagnostics.some((item) => item.code === "unknown-network" && item.message === "Неизвестное имя сети not_a_wire"), true);
  assert.equal(refused.plan.wires.some((wire) => wire.name === "green_9"), false);
  assert.ok(resolveSectionWire(unknown, "s1", "green_1"));
  assert.equal(resolveSectionWire(unknown, "s1", "Network.green_9"), null);
});

test("локальные одноимённые провода различаются, глобальные совпадают", () => {
  const local = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: constant("north", "green_1", 3),
      scenario: scenario("const north = Network.green_1;\n"),
    }),
    section({
      id: "s2",
      type: "section",
      name: "South",
      scheme: constant("south", "green_1", 4),
      scenario: scenario("const south = Network.green_1;\n"),
    }),
  ], "s1");
  const north = resolveSectionWire(local, "s1", "Network.green_1");
  const south = resolveSectionWire(local, "s2", "green_1");
  assert.notEqual(north.id, south.id);
  assert.equal(north.id, resolveSectionWire(local, "s1", "green_1").id);

  const global = project([
    section({
      id: "s1",
      type: "global-section",
      name: "North",
      scheme: constant("north", "green_1", 3),
    }),
    section({
      id: "s2",
      type: "section",
      name: "South",
      scheme: constant("south", "red_1", 1, "signal_B"),
      scenario: scenario("const shared = Network.green_1;\n"),
    }),
  ], "s2");
  const shared = resolveSectionWire(global, "s2", "Network.green_1");
  assert.equal(shared.scope, "global");
  assert.equal(shared.id, resolveSectionWire(global, "s1", "green_1").id);
  assert.equal(compileProjectSections(global, { seed: 1 }).ok, true);
});

test("созданная сеть хранится в черновике и видна каталогу без ссылки в схеме", () => {
  const base = project([
    section({ id: "s1", type: "section", name: "North", scheme: constant("north", "red_1", 1, "signal_B") }),
    section({ id: "s2", type: "section", name: "South", scheme: constant("south", "red_1", 2, "signal_B") }),
  ], "s1");
  const declared = declareDraftNetwork(base, "s1", "green_1");
  assert.ok(declared);
  const wire = resolveSectionWire(declared, "s1", "Network.green_1");
  assert.equal(wire.name, "green_1");
  assert.equal(wire.scope, "local");
  assert.equal(resolveSectionWire(declared, "s2", "Network.green_1"), null);
  assert.equal(projectWireCatalog(declared, "s1").wires.some((item) => item.name === "green_1" && item.uses.length === 0), true);
  assert.equal(projectWireScope(declared, "s1").local.some((item) => item.name === "green_1"), true);
  assert.equal(projectWireScope(declared, "s2").local.some((item) => item.name === "green_1"), false);

  const decoded = decodeDraftFile(encodeDraftFile(declared));
  assert.equal(decoded.ok, true);
  const restored = resolveSectionWire(decoded.snapshot, "s1", "green_1");
  assert.equal(restored.id, wire.id);
  assert.equal(restored.scope, "local");
  const reopened = compileProjectSections(decoded.snapshot, { seed: 1 });
  assert.equal(reopened.ok, true, reopened.diagnostics.map((item) => item.message).join("\n"));

  const broken = {
    ...declared,
    scheme: "constant broken = new Constant({\n  green_output:",
    scenario: scenario("const wire = Network.green_1;\n"),
  };
  const checked = compileProjectSections(broken, { seed: 1 });
  assert.equal(checked.diagnostics.some((item) => item.message === "Неизвестная сеть green_1"), false);
  assert.equal(resolveSectionWire(broken, "s1", "Network.green_1")?.name, "green_1");

  const unparsed = project([
    section({
      id: "s1",
      type: "section",
      name: "South",
      scheme: `${constant("ready", "green_ready", 1)}\n${constant("pick", "red_pick", 1, "signal_C")}\n???`,
      scenario: scenario("const ready = Network.green_ready.get(Signal.Signals.signal_A);\nconst pick = Network.red_pick.get(Signal.Signals.signal_C);\n"),
    }),
  ], "s1");
  const noisy = compileProjectSections(unparsed, { seed: 1 });
  assert.equal(noisy.ok, false);
  assert.equal(noisy.diagnostics.some((item) => item.message === "Неизвестная сеть green_ready"), false);
  assert.equal(noisy.diagnostics.some((item) => item.message === "Неизвестная сеть red_pick"), false);
  assert.equal(noisy.diagnostics.some((item) => item.code === "unknown-network"), false);
  assert.equal(noisy.diagnostics.some((item) => item.view !== "events"), true);

  const stray = project([
    section({
      id: "s1",
      type: "section",
      name: "South",
      scheme: `${constant("ready", "green_ready", 1)}\n???`,
      scenario: scenario("const missing = Network.green_9;\n"),
    }),
  ], "s1");
  const strayCheck = compileProjectSections(stray, { seed: 1 });
  assert.equal(strayCheck.diagnostics.some((item) => item.message === "Неизвестная сеть green_9" && item.view === "events"), true);
});

function networkClass(name, added) {
  return scenario(`export class ${name} extends EventCombinator {
  main() {
    this.state.seen = Network.green_1.get(Signal.Signals.signal_A);
    if (this.tick === 1) Network.green_1.set(Signal.Signals.signal_A, ${added});
  }
}`);
}

test("сценарии разделов пишут свой Network.green_1, глобальное имя складывается", async () => {
  const local = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: `${constant("feed", "green_1", 3)}\n${eventText("north")}`,
      scenario: networkClass("North", 1),
    }),
    section({
      id: "s2",
      type: "section",
      name: "South",
      scheme: `${constant("feed", "green_1", 4)}\n${eventText("south")}`,
      scenario: networkClass("South", 1),
    }),
  ], "s1");
  const isolated = compileProjectSections(local, { seed: 4 });
  assert.equal(isolated.ok, true, isolated.diagnostics.map((item) => item.message).join("\n"));
  const north = wireOf(isolated, "s1", "green_1");
  const south = wireOf(isolated, "s2", "green_1");
  const simulation = await isolated.circuit.createSimulation();
  await simulation.step();
  assert.equal(simulation.read(north.network, A), 3);
  assert.equal(simulation.read(south.network, A), 4);
  const events = isolated.circuit.devices.filter((device) => device instanceof EventCombinator);
  assert.deepEqual(events.map((device) => simulation.device(device).state.seen), [3, 4]);
  await simulation.step();
  assert.equal(simulation.read(north.network, A), 4);
  assert.equal(simulation.read(south.network, A), 5);

  const shared = project([
    section({
      id: "s1",
      type: "global-section",
      name: "North",
      scheme: `${constant("feed", "green_1", 3)}\n${eventText("north")}`,
      scenario: networkClass("North", 1),
    }),
    section({
      id: "s2",
      type: "section",
      name: "South",
      scheme: eventText("south"),
      scenario: networkClass("South", 4),
    }),
  ], "s1");
  const joined = compileProjectSections(shared, { seed: 4 });
  assert.equal(joined.ok, true, joined.diagnostics.map((item) => item.message).join("\n"));
  const wire = wireOf(joined, "s2", "green_1");
  assert.equal(wire.wire.scope, "global");
  const run = await joined.circuit.createSimulation();
  await run.step();
  assert.equal(run.read(wire.network, A), 3);
  await run.step();
  assert.equal(run.read(wire.network, A), 8);
});

const SECTION_CLASS = `export class SectionScenario extends EventCombinator {
  main() {
    if (this.tick === 1) Network.green_1.set(Signal.Signals.signal_A, 1);
    this.state.b = Network.green_1.get(Signal.Signals.signal_B);
  }
}`;

const DOUBLE = `arithmetic double = new Arithmetic({
  green_input: green_1,
  green_output: green_1,
  left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.MUL,
  return: Signal.Signals.signal_B
})`;

test("сценарий раздела запускается без декларации event и не меняет текст схемы", async () => {
  const snapshot = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: DOUBLE,
      scenario: scenario(SECTION_CLASS),
    }),
  ], "s1");
  const scheme = snapshot.scheme;
  const compiled = compileProjectSections(snapshot, { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  assert.equal(snapshot.scheme, scheme);
  assert.equal(scheme.includes("event "), false);
  assert.equal(compiled.events.length, 1);
  assert.equal(compiled.events[0].name, null);
  assert.equal(compiled.events[0].bindings.length, 0);
  const simulation = await compiled.circuit.createSimulation();
  await simulation.step();
  const wire = wireOf(compiled, "s1", "green_1");
  assert.equal(simulation.tick, 1);
  assert.equal(simulation.read(wire.network, A), 0);
  assert.equal(simulation.read(wire.network, B), 0);
  const event = compiled.circuit.devices.find((device) => device instanceof EventCombinator);
  assert.equal(simulation.device(event).state.b, 0);
  await simulation.step();
  assert.equal(simulation.tick, 2);
  assert.equal(simulation.read(wire.network, A), 1);
  assert.equal(simulation.read(wire.network, B), 0);
  assert.equal(simulation.device(event).state.b, 0);
  await simulation.step();
  assert.equal(simulation.tick, 3);
  assert.equal(simulation.read(wire.network, A), 1);
  assert.equal(simulation.read(wire.network, B), 2);
  assert.equal(simulation.device(event).state.b, 0);

  const fragment = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: constant("feed", "green_1", 1),
      scenario: scenario("const wire = Network.green_1;\n"),
    }),
  ], "s1");
  const plain = compileProjectSections(fragment, { seed: 1 });
  assert.equal(plain.ok, true, plain.diagnostics.map((item) => item.message).join("\n"));
  assert.equal(plain.circuit.devices.some((device) => device instanceof EventCombinator), false);
});

test("старый проект с несколькими блоками сохраняет исходники, привязки и начальное состояние", () => {
  const east = "export class East extends EventCombinator {\n  main() { this.state.n = 1; }\n}\n";
  const west = "export class West extends EventCombinator {\n  main() { this.state.n = 2; }\n}\n";
  const scheme = `event east = new EventCombinator({
  state: { armed: 1 }
})
event west = new EventCombinator({
  state: { ready: true }
})
`;
  const legacyBook = {
    migrated: true,
    selected: "d1",
    pending: null,
    legacy: null,
    blocks: [
      {
        id: "d1",
        name: "east",
        source: east,
        stateEdit: null,
        bindings: [{
          id: "b1",
          direction: "out",
          port: "green_1",
          networkId: "n1",
          network: "green_1",
          color: "green",
        }],
      },
      {
        id: "d2",
        name: "west",
        source: west,
        stateEdit: null,
        bindings: [{
          id: "b2",
          direction: "in",
          port: "red_2",
          networkId: "n2",
          network: "red_2",
          color: "red",
        }],
      },
    ],
    nextBinding: 3,
    seenNetworks: [],
    choice: null,
  };
  const snapshot = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme,
      scenario: scenario(east),
      book: legacyBook,
    }),
  ], "s1");
  const compiled = compileProjectSections(snapshot, { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  assert.equal(snapshot.scheme, scheme);
  assert.equal(compiled.events.length, 2);
  assert.equal(compiled.events[0].name, "east");
  assert.equal(compiled.events[0].source, east);
  assert.equal(compiled.events[0].bindings[0].network, "green_1");
  assert.equal(compiled.events[0].bindings[0].direction, "out");
  assert.equal(compiled.events[1].name, "west");
  assert.equal(compiled.events[1].source, west);
  assert.equal(compiled.events[1].bindings[0].network, "red_2");
  assert.equal(compiled.events[1].bindings[0].direction, "in");
  const devices = compiled.circuit.devices.filter((device) => device instanceof EventCombinator);
  assert.equal(devices.length, 2);
  assert.deepEqual(devices[0].state, { armed: 1 });
  assert.deepEqual(devices[1].state, { ready: true });
  assert.equal(devices[1].runMode, undefined);
});

const NAMED_BLOCKS = `Arrivals {
  main() {
    const text = "Departures {";
    const obj = { a: { b: 1 } };
    this.n = text.length + obj.a.b;
  }
}

Departures {
  main() { this.n = 2; }
}
`;

test("два объявления дают два экземпляра в порядке текста и не пишут event в схему", async () => {
  const scheme = constant("feed", "green_1", 1);
  const snapshot = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme,
      scenario: scenario(NAMED_BLOCKS),
    }),
  ], "s1");
  const compiled = compileProjectSections(snapshot, { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  assert.equal(snapshot.scheme, scheme);
  assert.equal(snapshot.scheme.includes("event "), false);
  assert.deepEqual(compiled.events.map((event) => event.name), ["Arrivals", "Departures"]);
  assert.equal(compiled.events[0].sectionId, "s1");
  assert.equal(compiled.events[1].source, NAMED_BLOCKS);
  const simulation = await compiled.circuit.createSimulation();
  await simulation.step();
  const events = compiled.circuit.devices.filter((device) => device instanceof EventCombinator);
  assert.deepEqual(events.map((device) => simulation.device(device).state.n), ["Departures {".length + 1, 2]);

  const opened = decodeDraftFile(encodeDraftFile(snapshot));
  assert.equal(opened.ok, true);
  assert.equal(opened.snapshot.tree[0].scenario.source, NAMED_BLOCKS);
  assert.ok(opened.snapshot.tree[0].scenario.source.indexOf("Arrivals") < opened.snapshot.tree[0].scenario.source.indexOf("Departures"));
});

test("одно имя допустимо в другом разделе, а повтор в том же разделе отмечается на заголовке", async () => {
  const gate = (value) => `Gate {\n  main() { this.n = ${value}; }\n}\n`;
  const shared = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: constant("feed", "green_1", 1),
      scenario: scenario(gate(1)),
    }),
    section({
      id: "s2",
      type: "section",
      name: "South",
      scheme: constant("other", "green_2", 1),
      scenario: scenario(gate(2)),
    }),
  ], "s1");
  const compiled = compileProjectSections(shared, { seed: 1 });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  assert.deepEqual(compiled.events.map((event) => [event.sectionId, event.name]), [["s1", "Gate"], ["s2", "Gate"]]);
  const simulation = await compiled.circuit.createSimulation();
  await simulation.step();
  const events = compiled.circuit.devices.filter((device) => device instanceof EventCombinator);
  assert.deepEqual(events.map((device) => simulation.device(device).state.n), [1, 2]);

  const duplicate = `Gate {\n  main() {}\n}\n\nGate {\n  main() {}\n}\n`;
  const again = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: constant("feed", "green_1", 1),
      scenario: scenario(duplicate),
    }),
  ], "s1");
  const rejected = compileProjectSections(again, { seed: 1 });
  assert.equal(rejected.ok, false);
  const clash = rejected.diagnostics.find((item) => item.code === "duplicate-name");
  assert.ok(clash);
  assert.equal(clash.view, "events");
  assert.equal(clash.line, duplicate.slice(0, clash.range.start).split("\n").length);
  assert.equal(duplicate.slice(clash.range.start, clash.range.end), "Gate");
  assert.equal(duplicate.indexOf("Gate", clash.range.start + 1), -1);
});

test("очистка прогона снимает снимок и не принимает поздний шаг", async () => {
  const snapshot = project([
    section({ id: "s1", type: "section", name: "North", scheme: constant("north", "green_1", 3) }),
    section({ id: "s2", type: "section", name: "South", scheme: constant("south", "red_1", 4, "signal_B") }),
  ], "s1");
  const run = createSectionRun({ seed: 1 });
  assert.equal((await run.launch(snapshot)).applied, true);
  await run.step();
  assert.equal(run.publication.tick, 1);
  const pending = run.step();
  const cleared = run.abandon();
  assert.equal(cleared.publication, null);
  assert.equal(cleared.staleRun, null);
  const outcome = await pending;
  assert.equal(outcome.stale, true);
  assert.equal(run.publication, null);
  assert.equal(run.staleRun, null);
  assert.equal(run.combinatorIndex, null);
  run.abandon();
  assert.equal(run.publication, null);
  assert.equal(run.staleRun, null);
  const again = await run.launch(snapshot);
  assert.equal(again.applied, true);
  assert.equal(run.publication.tick, 0);
  await run.step();
  assert.equal(run.publication.tick, 1);
});

test("поздний Worker после очистки не публикует прогон", async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const stops = [];
  const snapshot = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: `${constant("north", "red_1", 1)}\n${eventText("mark")}`,
      book: book("mark", "export class Mark extends EventCombinator { main() {} }", "red_1"),
    }),
    section({ id: "s2", type: "section", name: "South", scheme: constant("south", "green_1", 2) }),
  ], "s1");
  const run = createSectionRun({ seed: 3 });
  const pending = run.launch(snapshot, {
    open: async (compiled) => {
      await gate;
      const simulation = await compiled.circuit.createSimulation();
      return {
        simulation,
        stop() {
          stops.push("stop");
        },
      };
    },
  });
  run.abandon();
  release();
  const outcome = await pending;
  assert.equal(outcome.stale, true);
  assert.equal(outcome.applied, false);
  assert.equal(run.publication, null);
  assert.equal(run.staleRun, null);
  assert.deepEqual(stops, ["stop"]);
  const restarted = await run.launch(snapshot, {
    open: async (compiled) => ({
      simulation: await compiled.circuit.createSimulation(),
      stop() {},
    }),
  });
  assert.equal(restarted.applied, true);
  assert.equal(run.publication.tick, 0);
});

function emptyConstant(name, wire) {
  const port = wire.startsWith("green") ? "green_output" : "red_output";
  return `constant ${name} = new Constant({
  enabled: true,
  ${port}: ${wire},
  signals: []
})`;
}

test("владелец глобальной сети стабилен, второй глобальный раздел и резерв не переназначают", async () => {
  const tree = [
    section({ id: "s1", type: "global-section", name: "Dispatch", scheme: emptyConstant("stub", "green_1") }),
    section({ id: "s3", type: "global-section", name: "Reserve", scheme: constant("hold", "green_1", 9) }),
    section({ id: "s2", type: "section", name: "Depot", scheme: constant("depot", "green_1", 4) }),
    section({ id: "s4", type: "section", name: "Station", scheme: constant("station", "green_1", 5) }),
  ];
  const snapshot = normalizeDraftSnapshot({
    scheme: tree[1].scheme,
    scenario: scenario(),
    active: "s1",
    tree,
  });
  assert.ok(snapshot);
  const plan = compileProjectSections(snapshot, { seed: 2 });
  assert.equal(plan.ok, true, plan.diagnostics.map((item) => item.message).join("\n"));
  const wire = plan.plan.wires.find((item) => item.name === "green_1" && item.scope === "global");
  assert.ok(wire);
  assert.equal(wire.ownerSectionId, "s1");
  assert.equal(resolveSectionWire(snapshot, "s2", "green_1").id, wire.id);
  assert.equal(resolveSectionWire(snapshot, "s4", "green_1").id, wire.id);

  const shuffled = moveDraftNode(snapshot, "s1", null, 0);
  const again = compileProjectSections(shuffled, { seed: 2 });
  assert.equal(again.plan.wires.find((item) => item.name === "green_1").ownerSectionId, "s1");
});

test("удаление объявления оставляет запись и диагностику, очистка снимает сеть", () => {
  const declared = project([
    section({ id: "s1", type: "global-section", name: "Dispatch", scheme: constant("feed", "green_1", 3) }),
    section({
      id: "s2",
      type: "section",
      name: "Station",
      scheme: constant("pick", "red_1", 1, "signal_B"),
      scenario: scenario("const seen = Network.green_1;\n"),
    }),
  ], "s1");
  const stored = stabilizeNetworkRecords(declared);
  const stripped = {
    ...focusDraftSection(stored, "s1"),
    scheme: eventText("idle"),
    scenario: scenario(),
    tree: stored.tree,
  };
  const preview = previewSectionWires(stripped);
  const wire = preview.plan.wires.find((item) => item.name === "green_1" && item.scope === "global");
  assert.ok(wire);
  assert.equal(wire.declared, false);
  assert.equal(
    preview.diagnostics.some((item) => item.code === "undeclared-global-network" && item.message === "Глобальная сеть green_1 не объявлена"),
    true,
  );
  const packed = packWorkbench(stripped);
  assert.ok(packed);
  const owner = findNode(packed.tree, "s1");
  assert.ok(owner.networks?.some((item) => item.name === "green_1"));

  const cleared = normalizeDraftSnapshot({
    ...focusDraftSection(stripped, "s2"),
    scheme: constant("pick", "red_1", 1, "signal_B"),
    scenario: scenario(),
  });
  const empty = stabilizeNetworkRecords(cleared);
  assert.ok(empty);
  const node = findNode(empty.tree, "s1");
  assert.equal(Object.hasOwn(node, "networks"), false);
});

test("миграция выбирает верхний глобальный раздел в порядке дерева и сохраняет ID", () => {
  const tree = [
    section({ id: "s9", type: "global-section", name: "Lower", scheme: constant("low", "green_1", 2) }),
    section({ id: "s2", type: "global-section", name: "Upper", scheme: constant("high", "green_1", 3) }),
    section({ id: "s3", type: "section", name: "Use", scheme: "", scenario: scenario("const x = Network.green_1;\n") }),
  ];
  const snapshot = normalizeDraftSnapshot({ scheme: tree[1].scheme, scenario: scenario(), active: "s2", tree });
  const first = previewSectionWires(snapshot);
  const wire = first.plan.wires.find((item) => item.name === "green_1" && item.scope === "global");
  assert.equal(wire.ownerSectionId, "s9");
  const saved = stabilizeNetworkRecords(snapshot);
  assert.equal(findNode(saved.tree, "s9").networks[0].ownerSectionId, "s9");
  const encoded = decodeDraftFile(encodeDraftFile(saved));
  assert.equal(encoded.ok, true);
  const reopened = previewSectionWires(encoded.snapshot);
  assert.equal(reopened.plan.wires.find((item) => item.name === "green_1").ownerSectionId, "s9");
  const moved = moveDraftNode(encoded.snapshot, "s9", null, 0);
  const persisted = previewSectionWires(moved);
  assert.equal(persisted.plan.wires.find((item) => item.name === "green_1").ownerSectionId, "s9");
});

test("legacy-сеть только в networks без порта даёт необъявленную глобальную диагностику", () => {
  const snapshot = project([
    section({
      id: "s1",
      type: "global-section",
      name: "Dispatch",
      scheme: eventText("idle"),
      networks: [{ name: "green_1", color: "green" }],
    }),
    section({
      id: "s2",
      type: "section",
      name: "Station",
      scheme: constant("feed", "red_1", 1, "signal_B"),
      scenario: scenario("const link = Network.green_1;\n"),
    }),
  ], "s2");
  const preview = previewSectionWires(snapshot);
  const wire = preview.plan.wires.find((item) => item.name === "green_1");
  assert.equal(wire.scope, "global");
  assert.equal(wire.declared, false);
  assert.equal(
    preview.diagnostics.some((item) => item.message === "Глобальная сеть green_1 не объявлена" && item.sectionId === "s2"),
    true,
  );
  const fixed = normalizeDraftSnapshot({
    ...focusDraftSection(snapshot, "s1"),
    scheme: `${eventText("idle")}\n${constant("feed", "green_1", 1)}`,
  });
  const healed = previewSectionWires(fixed);
  assert.equal(healed.diagnostics.some((item) => item.code === "undeclared-global-network"), false);
});

test("невалидный глобальный раздел не сбрасывает сохранённого владельца", () => {
  const base = project([
    section({
      id: "s1",
      type: "global-section",
      name: "Dispatch",
      scheme: constant("feed", "green_1", 1),
      networks: [{ name: "green_1", color: "green", ownerSectionId: "s1" }],
    }),
    section({
      id: "s2",
      type: "section",
      name: "Station",
      scheme: constant("pick", "green_1", 2),
      scenario: scenario("const x = Network.green_1;\n"),
    }),
  ], "s1");
  const broken = {
    ...focusDraftSection(base, "s1"),
    scheme: "constant broken = new Constant({\n  green_output: green_1",
  };
  const preview = previewSectionWires(broken);
  const wire = preview.plan.wires.find((item) => item.name === "green_1" && item.scope === "global");
  assert.ok(wire);
  assert.equal(wire.ownerSectionId, "s1");
  assert.equal(resolveSectionWire(broken, "s2", "Network.green_1")?.scope, "global");
  const packed = packWorkbench(stabilizeNetworkRecords(broken));
  assert.ok(packed);
  const kept = packed.tree.find((node) => node.id === "s1");
  assert.equal(kept.networks?.find((item) => item.name === "green_1")?.ownerSectionId, "s1");
});

test("битый порт не-владельца не локализует сеть с записью владельца", () => {
  const snapshot = project([
    section({
      id: "s1",
      type: "global-section",
      name: "Dispatch",
      scheme: eventText("idle"),
      networks: [{ name: "green_1", color: "green", ownerSectionId: "s1" }],
    }),
    section({
      id: "s2",
      type: "section",
      name: "Station",
      scheme: "constant broken = new Constant({\n  green_output: green_1,",
      scenario: scenario(),
    }),
  ], "s2");
  const preview = previewSectionWires(snapshot);
  const wire = preview.plan.wires.find((item) => item.name === "green_1");
  assert.equal(wire?.scope, "global", JSON.stringify(preview.plan.wires));
  assert.equal(wire?.ownerSectionId, "s1");
  assert.equal(resolveSectionWire(snapshot, "s2", "green_1")?.scope, "global");
  assert.equal(
    preview.diagnostics.some((item) => item.code === "undeclared-global-network" && item.field === "green_output"),
    true,
  );
  const packed = packWorkbench(normalizeDraftSnapshot(snapshot));
  assert.ok(packed);
  assert.equal(findNode(packed.tree, "s1").networks?.[0]?.ownerSectionId, "s1");
});

test("необъявленная глобальная сеть диагностируется на порту constant", () => {
  const snapshot = project([
    section({
      id: "s1",
      type: "global-section",
      name: "Dispatch",
      scheme: eventText("idle"),
      networks: [{ name: "green_1", color: "green", ownerSectionId: "s1" }],
    }),
    section({
      id: "s2",
      type: "section",
      name: "Station",
      scheme: constant("pick", "green_1", 2),
      scenario: scenario(),
    }),
  ], "s2");
  const preview = previewSectionWires(snapshot);
  const code = preview.diagnostics.find((item) => (
    item.code === "undeclared-global-network"
    && item.sectionId === "s2"
    && item.view === "code"
    && item.field === "green_output"
  ));
  assert.ok(code, preview.diagnostics.map((item) => item.message).join("\n"));
  assert.match(code.message, /Глобальная сеть green_1 не объявлена/);
});

test("смена типа владельца локализует порт и предупреждает о ссылке в сценарии", () => {
  const snapshot = project([
    section({
      id: "s1",
      type: "global-section",
      name: "Dispatch",
      scheme: constant("feed", "green_1", 1),
      networks: [{ name: "green_1", color: "green", ownerSectionId: "s1" }],
    }),
    section({
      id: "s2",
      type: "section",
      name: "Station",
      scheme: constant("pick", "green_2", 1),
      scenario: scenario("const x = Network.green_1;\n"),
    }),
  ], "s1");
  const preview = previewTypeChange(snapshot, "s1", "section");
  assert.equal(preview.ok, false);
  assert.equal(
    preview.diagnostics.some((item) => item.code === "unknown-network" && item.sectionId === "s2"),
    true,
  );
  const retyped = retypeDraftSection(snapshot, "s1", "section");
  stabilizeNetworkRecords(retyped);
  const after = previewSectionWires(retyped);
  const wire = after.plan.wires.find((item) => item.name === "green_1");
  assert.equal(wire.scope, "local");
  assert.equal(wire.sectionId, "s1");
  assert.equal(
    after.diagnostics.some((item) => item.code === "unknown-network" && item.sectionId === "s2"),
    true,
  );
  assert.equal(resolveSectionWire(retyped, "s2", "Network.green_1"), null);
});

test("удаление раздела-владельца не локализует оставшиеся ссылки", () => {
  const snapshot = stabilizeNetworkRecords(project([
    section({
      id: "s1",
      type: "global-section",
      name: "Dispatch",
      scheme: constant("feed", "green_1", 1),
    }),
    section({
      id: "s2",
      type: "section",
      name: "Station",
      scheme: constant("pick", "red_1", 1, "signal_B"),
      scenario: scenario("const x = Network.green_1;\n"),
    }),
  ], "s1"));
  const removed = removeDraftNode(snapshot, "s1");
  const preview = previewSectionWires(removed);
  const wire = preview.plan.wires.find((item) => item.name === "green_1");
  assert.equal(wire?.scope, "global");
  assert.equal(wire?.ownerSectionId, "s1");
  assert.equal(wire?.declared, false);
  assert.equal(resolveSectionWire(removed, "s2", "Network.green_1")?.scope, "global");
  assert.equal(
    preview.diagnostics.some((item) => item.code === "undeclared-global-network" && item.sectionId === "s2"),
    true,
  );
});

test("топология редактора доступна без Worker и после сброса прогона", async () => {
  const snapshot = project([
    section({ id: "s1", type: "section", name: "North", scheme: constant("north", "green_1", 3) }),
    section({ id: "s2", type: "section", name: "South", scheme: constant("south", "red_1", 4, "signal_B") }),
  ], "s1");
  const idle = previewEditorTopology(snapshot);
  assert.equal(idle.revision, sectionSourceKey(snapshot));
  assert.equal(idle.networks.length >= 2, true);
  assert.equal(idle.connections.length >= 2, true);
  assert.equal(idle.combinatorIndex?.entries?.length, 2);
  const run = createSectionRun({ seed: 1 });
  assert.equal((await run.launch(snapshot)).applied, true);
  await run.abandon();
  assert.equal(run.combinatorIndex, null);
  const again = previewEditorTopology(snapshot);
  assert.deepEqual(
    again.connections.map((item) => item.blockLabel),
    idle.connections.map((item) => item.blockLabel),
  );
});

test("вход и выход одного блока на одной сети дают одну строку подключения", () => {
  const source = `constant feed = new Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})
Arithmetic({
  red_input: red_1,
  red_output: red_1,
  left_operand: { constant: 1 },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`;
  const snapshot = project([section({ id: "s1", type: "section", name: "Main", scheme: source })], "s1");
  const preview = previewEditorTopology(snapshot);
  const wire = preview.networks.find((item) => item.name === "red_1");
  const rows = preview.connections.filter((item) => item.networkId === wire.id);
  assert.equal(rows.length, 2);
  const bridge = rows.find((item) => item.directionLabel === "Вход · Выход");
  assert.ok(bridge);
  assert.deepEqual(bridge.directions, ["in", "out"]);
});

test("событие с двумя привязками группирует направления в одной строке", () => {
  const scheme = eventText("bridge");
  const book = {
    migrated: true,
    selected: "d1",
    pending: null,
    legacy: null,
    blocks: [{
      id: "d1",
      name: "bridge",
      source: "export class Bridge extends EventCombinator { main() {} }",
      stateEdit: null,
      bindings: [
        { id: "b1", direction: "in", port: "green_1", networkId: "n1", network: "green_1", color: "green" },
        { id: "b2", direction: "out", port: "green_2", networkId: "n2", network: "green_2", color: "green" },
      ],
    }],
    nextBinding: 3,
    seenNetworks: [],
    choice: null,
  };
  const snapshot = project([section({
    id: "s1",
    type: "section",
    name: "Events",
    scheme,
    scenario: scenario(),
    book,
  })], "s1");
  const preview = previewEditorTopology(snapshot);
  const rows = preview.connections.filter((item) => item.view === "events");
  assert.equal(rows.length, 2);
  const grouped = rows.find((item) => item.blockLabel === "bridge" && item.directions.length === 1);
  assert.ok(grouped);
  assert.equal(grouped.directionLabel, grouped.directions[0] === "in" ? "Вход" : "Выход");
});

test("одноимённые локальные сети различаются в топологии", () => {
  const snapshot = project([
    section({ id: "s1", type: "section", name: "North", scheme: constant("north", "green_1", 1) }),
    section({ id: "s2", type: "section", name: "South", scheme: constant("south", "green_1", 2) }),
  ], "s1");
  const preview = previewEditorTopology(snapshot);
  const wires = preview.networks.filter((item) => item.name === "green_1");
  assert.equal(wires.length, 2);
  assert.notEqual(wires[0].id, wires[1].id);
  assert.deepEqual(new Set(preview.connections.map((item) => item.networkId)), new Set(wires.map((item) => item.id)));
});

test("переименование раздела и папки обновляет индекс и топологию при том же scheme", () => {
  const scheme = constant("feed", "green_1", 1);
  const before = project([{
    id: "f1",
    type: "folder",
    name: "Line",
    children: [section({ id: "s1", type: "section", name: "North", scheme })],
  }], "s1");
  resetSectionBundleCache();
  resetInspectSectionsMemo();
  const first = previewSectionWires(before);
  assert.equal(first.combinatorIndex.entries[0].sectionName, "North");
  assert.equal(first.editorTopology.connections[0].address.sectionName, "North");
  assert.equal(first.editorTopology.connections[0].path, "Line / North");

  const renamedSection = renameDraftNode(before, "s1", "South");
  assert.equal(sectionSourceKey(before), sectionSourceKey(renamedSection));
  assert.notEqual(treeSectionLayoutKey(before.tree), treeSectionLayoutKey(renamedSection.tree));
  resetInspectSectionsMemo();
  const second = previewSectionWires(renamedSection);
  assert.equal(second.combinatorIndex.entries[0].sectionName, "South");
  assert.equal(second.editorTopology.connections[0].address.sectionName, "South");
  assert.equal(second.editorTopology.connections[0].path, "Line / South");

  const renamedFolder = renameDraftNode(renamedSection, "f1", "Route");
  assert.equal(sectionSourceKey(renamedSection), sectionSourceKey(renamedFolder));
  resetInspectSectionsMemo();
  const third = previewSectionWires(renamedFolder);
  assert.equal(third.combinatorIndex.entries[0].sectionName, "South");
  assert.equal(third.editorTopology.connections[0].path, "Route / South");
});

test("после переименования блока адрес и ревизия топологии обновляются", () => {
  const before = project([section({ id: "s1", type: "section", name: "Hub", scheme: constant("feed", "green_1", 1) })], "s1");
  const first = previewEditorTopology(before);
  const link = first.connections[0];
  assert.equal(link.address.blockName, "feed");
  assert.equal(editorTopologyForRevision(first, sectionSourceKey(before)), first);
  const after = project([section({ id: "s1", type: "section", name: "Hub", scheme: constant("pump", "green_1", 1) })], "s1");
  const second = previewEditorTopology(after);
  assert.notEqual(sectionSourceKey(before), sectionSourceKey(after));
  assert.equal(editorTopologyForRevision(first, sectionSourceKey(after)), null);
  const moved = second.connections[0];
  assert.equal(moved.address.blockName, "pump");
  assert.equal(after.scheme.includes("feed"), false);
  assert.equal(after.scheme.includes("pump"), true);
  assert.ok(moved.range.start >= 0);
  assert.equal(after.scheme.slice(moved.range.start, moved.range.end).includes("pump"), true);
});

test("previewSectionWires отдаёт индекс и топологию без сборки Circuit", () => {
  const scheme = `Arithmetic({
  green_output: green_1,
  left_operand: { constant: 1 },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})
Decider({
  green_input: green_1,
  green_output: green_2,
  conditions: [{
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ red: false, green: true, signal: Signal.Signals.signal_B }]
})
Constant({
  enabled: true,
  green_output: green_2,
  signals: [{ signal: Signal.Signals.signal_C, constant: 3 }]
})`;
  const snapshot = project([section({ id: "s1", type: "section", name: "Only", scheme })], "s1");
  const preview = previewSectionWires(snapshot);
  assert.equal(preview.circuit, null);
  assert.equal(preview.combinatorIndex?.entries?.length, 3);
  assert.equal(preview.editorTopology?.connections?.length >= 3, true);
});

test("повторная локализация green_1 после смены типа Dispatch как в trial", () => {
  const readerScheme = `Decider({
  green_input: green_1,
  green_output: green_note,
  conditions: [{
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Signals.signal_B, constant: 1 }]
})`;
  let snap = project([
    section({ id: "s1", type: "section", name: "Main", scheme: constant("idle", "red_9", 0) }),
    section({
      id: "s2",
      type: "section",
      name: "North",
      scheme: `${constant("north", "green_1", 2)}\n${eventText("note")}`,
    }),
    section({ id: "s3", type: "section", name: "South", scheme: constant("south", "green_1", 5) }),
    section({ id: "s4", type: "global-section", name: "Dispatch", scheme: readerScheme }),
    section({ id: "s5", type: "section", name: "Empty", scheme: constant("idle2", "red_9", 0) }),
  ], "s2");
  snap = stabilizeNetworkRecords(structuredClone(snap));
  const global = compileProjectSections(snap, { seed: 1, build: false });
  assert.equal(global.plan.wires.some((wire) => wire.name === "green_1" && wire.scope === "global"), true);
  const split = retypeDraftSection(snap, "s4", "section");
  stabilizeNetworkRecords(split);
  const after = previewSectionWires(split);
  assert.equal(after.plan.wires.some((wire) => wire.name === "green_1" && wire.scope === "global"), false);
  assert.equal(after.plan.wires.filter((wire) => wire.name === "green_1" && wire.scope === "local").length, 3);
});

