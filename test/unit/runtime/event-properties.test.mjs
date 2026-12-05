/** Поля состояния, снимок публичных полей и адреса разделов. */

import assert from "node:assert/strict";
import test from "node:test";
import { EventCombinator } from "../../../src/index.js";
import { createWorkerExecutor, installEventWorker } from "../../../src/event-host.js";
import { eventCompletion } from "../../../src/event-complete.js";
import { parseEventDeclarations } from "../../../src/event-declarations.js";
import { compileDeclarationModule, formatDiagnostic } from "../../../src/event-script.js";
import { compileProjectSections, projectEventCatalog } from "../../../src/section-compile.js";
import { normalizeDraftSnapshot } from "../../../src/project-sections.js";

const ENGINE = new URL("../../../src/index.js", import.meta.url).href;

function scenario(source = "") {
  return {
    source,
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function constant(name, wire) {
  const port = wire.startsWith("green") ? "green_output" : "red_output";
  return `constant ${name} = new Constant({
  enabled: true,
  ${port}: ${wire},
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})`;
}

function section(spec) {
  return {
    id: spec.id,
    type: spec.type,
    name: spec.name,
    scheme: spec.scheme,
    scenario: spec.scenario ?? scenario(),
  };
}

function project(tree, active) {
  const current = tree.find((node) => node.id === active);
  const normalized = normalizeDraftSnapshot({
    scheme: current.scheme,
    scenario: current.scenario,
    active,
    tree,
  });
  assert.ok(normalized, "снимок разделов не собрался");
  return normalized;
}

const SOURCE = `Arrivals {
  lastTrain = null;
  public arrivedTrains = [];
  public nested = { train: { id: "a" } };
  before() {
    this.state.ready = this.state.lastTrain === null && Array.isArray(this.state.arrivedTrains);
    this.state.probes = [];
    const checks = [
      ["section", () => Depot.Arrivals.arrivedTrains],
      ["block", () => self.Missing.arrivedTrains],
      ["closed", () => self.Arrivals.lastTrain],
      ["field", () => self.Arrivals.missing],
      ["write", () => { self.Arrivals.arrivedTrains = []; }],
    ];
    for (const [label, probe] of checks) {
      try {
        probe();
        this.state.probes.push(label + ":ok");
      } catch (error) {
        this.state.probes.push(label + ":" + error.code);
      }
    }
    try {
      North.Arrivals.nested.train.id = "hack";
      this.state.probes.push("mutate:ok");
    } catch (error) {
      this.state.probes.push("mutate:" + error.name);
    }
    if (this.tick === 1 && self.Arrivals === North.Arrivals) this.state.nested.train.id = "north";
    if (this.tick === 1 && self.Arrivals === South.Arrivals) this.state.arrivedTrains.push("south");
    const mark = globalThis.__fLogicPropertySnap;
    if (!mark || mark.tick !== this.tick) globalThis.__fLogicPropertySnap = { tick: this.tick, value: North.Arrivals.arrivedTrains };
  }
  after() {
    const mark = globalThis.__fLogicPropertySnap;
    this.state.same = mark.tick === this.tick && mark.value === North.Arrivals.arrivedTrains;
    this.state.seenId = North.Arrivals.nested.train.id;
    this.state.ownId = this.state.nested.train.id;
    this.state.southTrains = South.Arrivals.arrivedTrains.slice();
    this.state.ownTrains = this.state.arrivedTrains.slice();
  }
}
`;

function snapshot() {
  return project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: constant("feed", "green_1"),
      scenario: scenario(SOURCE),
    }),
    section({
      id: "s2",
      type: "section",
      name: "South",
      scheme: constant("other", "green_2"),
      scenario: scenario(SOURCE),
    }),
    section({
      id: "s3",
      type: "section",
      name: "Depot",
      scheme: constant("yard", "green_3"),
      scenario: scenario(""),
    }),
  ], "s1");
}

function eventsOf(compiled) {
  return compiled.circuit.devices.filter((device) => device instanceof EventCombinator);
}

test("поле и public задают состояние, повтор и чужое значение отмечаются диапазоном", () => {
  const source = "Arrivals {\n  lastTrain = null;\n  public arrivedTrains = [];\n  before() { this.state.arrivedTrains.push(1); }\n}\n";
  const parsed = parseEventDeclarations(source);
  assert.equal(parsed.ok, true, parsed.diagnostics.map((item) => item.message).join("\n"));
  assert.deepEqual(parsed.declarations[0].state, { lastTrain: null, arrivedTrains: [] });
  assert.deepEqual(parsed.declarations[0].publicFields, ["arrivedTrains"]);
  assert.deepEqual(parsed.declarations[0].fieldNames, ["lastTrain", "arrivedTrains"]);
  const compiled = compileDeclarationModule(source, [{ id: "d1" }], ENGINE, ["North"]);
  assert.equal(compiled.ok, true, compiled.message);
  assert.match(compiled.moduleSource, /class Arrivals extends EventCombinator \{/);
  assert.equal(compiled.moduleSource.split("\n")[1].trim(), "");
  assert.match(compiled.moduleSource.split("\n")[3], /before\(\)/);
  assert.match(compiled.moduleSource, /const self = globalThis\.__fLogicAddresses\.self/);
  assert.match(compiled.moduleSource, /const North = globalThis\.__fLogicAddresses\.section\("North"\)/);
  const marked = formatDiagnostic({
    code: "script-error",
    message: "сбой",
    location: "Arrivals.before (scenario.js:4:5)",
  }, compiled.blocks);
  assert.equal(marked.sourceLine, 4);

  const duplicate = "Arrivals {\n  public item = [];\n  item = null;\n}\n";
  const repeated = parseEventDeclarations(duplicate);
  const clash = repeated.diagnostics.find((item) => item.code === "duplicate-field");
  const second = duplicate.lastIndexOf("item");
  assert.equal(clash.message.includes("item"), true);
  assert.deepEqual(clash.range, { start: second, end: second + 4 });

  const invalid = "Arrivals {\n  count = undefined;\n}\n";
  const rejected = parseEventDeclarations(invalid);
  const bad = rejected.diagnostics.find((item) => item.code === "invalid-field");
  const value = invalid.indexOf("undefined");
  assert.deepEqual(bad.range, { start: value, end: value + "undefined".length });
  const projectRejected = compileProjectSections(project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: constant("feed", "green_1"),
      scenario: scenario(invalid),
    }),
  ], "s1"), { seed: 1 });
  assert.equal(projectRejected.ok, false);
  assert.equal(projectRejected.diagnostics.some((item) => item.code === "invalid-field" && item.view === "events"), true);
});

test("два экземпляра читают один снимок начала тика и не делят массивы", async () => {
  const compiled = compileProjectSections(snapshot(), { seed: 1, engineHref: ENGINE });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  const devices = eventsOf(compiled);
  assert.equal(devices.length, 2);
  assert.notEqual(devices[0].state.arrivedTrains, devices[1].state.arrivedTrains);
  assert.notEqual(devices[0].state.nested, devices[1].state.nested);
  assert.equal(devices[0].state.lastTrain, null);
  const simulation = await compiled.circuit.createSimulation();
  await simulation.step();
  const states = devices.map((device) => simulation.device(device).state);
  for (const state of states) {
    assert.equal(state.ready, true);
    assert.equal(state.same, true);
    assert.equal(state.seenId, "a");
    assert.deepEqual(state.southTrains, []);
    assert.deepEqual(state.probes, [
      "section:unknown-section",
      "block:unknown-block",
      "closed:closed-field",
      "field:unknown-field",
      "write:readonly-state",
      "mutate:TypeError",
    ]);
  }
  const north = states.find((state) => state.ownId === "north");
  const south = states.find((state) => state.ownTrains.includes("south"));
  assert.ok(north);
  assert.ok(south);
  assert.deepEqual(north.ownTrains, []);
  assert.equal(south.ownId, "a");
  assert.equal(north.nested.train.id, "north");
  assert.equal(south.nested.train.id, "a");

  await simulation.step();
  const next = devices.map((device) => simulation.device(device).state);
  assert.equal(next.every((state) => state.seenId === "north" && state.same === true), true);
  assert.deepEqual(next[0].southTrains, ["south"]);
  assert.deepEqual(next[1].southTrains, ["south"]);

  const saved = simulation.capture();
  await simulation.reset();
  const fresh = devices.map((device) => simulation.device(device).state);
  assert.equal(fresh.every((state) => state.lastTrain === null && state.arrivedTrains.length === 0), true);
  assert.equal(fresh.every((state) => state.nested.train.id === "a"), true);
  assert.notEqual(fresh[0].arrivedTrains, fresh[1].arrivedTrains);
  await simulation.restore(saved);
  const restored = devices.map((device) => simulation.device(device).state);
  assert.equal(restored.some((state) => state.ownId === "north"), true);
  assert.equal(restored.some((state) => state.ownTrains.includes("south")), true);
});

function linkedWorker() {
  const hostListeners = [];
  const scopeListeners = [];
  const worker = {
    terminated: false,
    postMessage(data) {
      queueMicrotask(() => {
        for (const listener of scopeListeners) listener({ data });
      });
    },
    addEventListener(type, listener) {
      if (type === "message") hostListeners.push(listener);
    },
    terminate() {
      this.terminated = true;
    },
  };
  const scope = {
    postMessage(data) {
      queueMicrotask(() => {
        for (const listener of hostListeners) listener({ data });
      });
    },
    addEventListener(type, listener) {
      if (type === "message") scopeListeners.push(listener);
    },
  };
  installEventWorker(scope);
  return { worker };
}

test("Worker восстанавливает опубликованный снимок публичных полей", async () => {
  const compiled = compileProjectSections(snapshot(), { seed: 3, engineHref: ENGINE, adoptScripts: false });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  const { worker } = linkedWorker();
  const executor = await createWorkerExecutor(worker, {
    scriptUrl: `data:text/javascript,${encodeURIComponent(compiled.moduleSource)}`,
    timeoutMs: 1000,
  });
  const devices = eventsOf(compiled);
  const simulation = await compiled.circuit.createSimulation({ executor });
  await simulation.step();
  const saved = simulation.capture();
  await simulation.step();
  const drifted = devices.map((device) => simulation.device(device).state);
  assert.equal(drifted.every((state) => state.seenId === "north"), true);
  await simulation.restore(saved);
  const restored = devices.map((device) => simulation.device(device).state);
  assert.equal(restored.every((state) => state.seenId === "a" && state.same === true), true);
  assert.equal(restored.some((state) => state.ownId === "north"), true);
  await simulation.step();
  const again = devices.map((device) => simulation.device(device).state);
  assert.equal(again.every((state) => state.seenId === "north" && state.southTrains[0] === "south"), true);
  executor.stop();
});

test("подсказки предлагают разделы, блоки и публичные поля", () => {
  const catalog = projectEventCatalog(snapshot());
  assert.equal(catalog.section, "North");
  assert.deepEqual(catalog.sections.map((item) => item.name), ["North", "South", "Depot"]);
  assert.deepEqual(catalog.sections[0].blocks[0].publicFields, ["arrivedTrains", "nested"]);
  const sections = eventCompletion("Nor", 3, 3, [], catalog);
  assert.equal(sections.items.some((item) => item.value === "North" && item.label === "раздел"), true);
  const blocks = eventCompletion("self.", "self.".length, "self.".length, [], catalog);
  assert.deepEqual(blocks.items.map((item) => item.value), ["Arrivals"]);
  assert.equal(blocks.context.kind, "address");
  const fields = eventCompletion("South.Arrivals.", "South.Arrivals.".length, "South.Arrivals.".length, [], catalog);
  assert.deepEqual(fields.items.map((item) => item.value), ["arrivedTrains", "nested"]);
  assert.equal(fields.items.every((item) => item.label === "публичное поле"), true);
  assert.equal(fields.items.some((item) => item.value === "lastTrain"), false);
  const hidden = eventCompletion("// self.", "// self.".length, "// self.".length, [], catalog);
  assert.equal(hidden.items.length, 0);
});
