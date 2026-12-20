import assert from "node:assert/strict";
import test from "node:test";
import { Circuit, EventCombinator } from "../../../src/index.js";
import { createConfigurationEditor } from "../../../src/config-editor.js";
import { createDraftSession, draftStorageKey } from "../../../src/draft-store.js";
import { serializeRequest } from "../../../src/event-host.js";
import { createScenarioBook, readEventSettings } from "../../../src/scenario-book.js";

const broken = "class {\n";

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

function clock() {
  let id = 0;
  const jobs = new Map();
  return {
    schedule(fn) {
      id += 1;
      jobs.set(id, fn);
      return id;
    },
    cancel() {},
    run() {
      for (const fn of jobs.values()) fn();
      jobs.clear();
    },
  };
}

function scenario(patch = {}) {
  return {
    source: broken,
    everyTick: false,
    inputChanged: true,
    stateText: "{",
    timeoutMs: "2500",
    ...patch,
  };
}

function catalog(editor) {
  const index = editor.index();
  return {
    events: index.devices.filter((device) => device.kind === "event" && device.id).map((device) => ({ id: device.id, name: device.name })),
    networks: index.networks.map((network) => ({ id: network.id, name: network.name, color: network.color })),
    settings(name) {
      return readEventSettings(editor.text, name);
    },
  };
}

function openBook(text, storedScenario = null) {
  const editor = createConfigurationEditor({ text });
  const book = createScenarioBook();
  const opened = book.open({
    stored: storedScenario !== null,
    scenario: storedScenario,
    book: null,
    catalog: catalog(editor),
  });
  return { editor, book, opened };
}

test("state читается из конфигурации и меняется одной отменой", () => {
  const editor = createConfigurationEditor({
    text: "event clock = new EventCombinator({ state: { started: false } })",
  });
  const before = editor.text;
  assert.equal(readEventSettings(before, "clock").everyTick, undefined);
  assert.deepEqual(readEventSettings(before, "clock").stateValue, { started: false });
  const applied = editor.applyEventSettings("clock", { stateText: "{\"n\":2}" });
  assert.equal(applied.ok, true);
  assert.equal(applied.changed, true);
  assert.equal(editor.canUndo, true);
  const written = readEventSettings(editor.text, "clock");
  assert.equal(written.everyTick, undefined);
  assert.equal(editor.text.includes("every_tick"), false);
  assert.deepEqual(written.stateValue, { n: 2 });
  const invalid = editor.applyEventSettings("clock", { everyTick: true, inputChanged: false, stateText: "{" });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.code, "invalid-state");
  assert.equal(editor.text, applied.ok ? editor.text : before);
  const kept = editor.text;
  editor.undo();
  assert.equal(editor.text, before);
  assert.equal(readEventSettings(editor.text, "clock").everyTick, undefined);
  assert.deepEqual(readEventSettings(editor.text, "clock").stateValue, { started: false });
  editor.redo();
  assert.equal(editor.text, kept);
  assert.equal(readEventSettings(editor.text, "clock").inputChanged, undefined);
  editor.replace(editor.text.replace("n: 2", "n: 9"));
  assert.deepEqual(readEventSettings(editor.text, "clock").stateValue, { n: 9 });
});

test("черновик без блока и с двумя блоками переживает отказ, autosave и повторное открытие", () => {
  const empty = "Constant({ enabled: true, red_output: red_1, signals: [] })";
  const pair = `event east = new EventCombinator({ state: {} })
event west = new EventCombinator({ state: { ready: true } })`;
  const originalScenario = scenario();
  const key = draftStorageKey("/");
  const original = JSON.stringify({ version: 1, revision: 3, scheme: empty, scenario: originalScenario });
  const local = memoryStorage({ [key]: original });
  const fail = local.setItem;
  local.setItem = (itemKey, value) => {
    if (itemKey === key) {
      const error = new Error("quota");
      error.name = "QuotaExceededError";
      throw error;
    }
    fail.call(local, itemKey, value);
  };
  const time = clock();
  const draft = createDraftSession({
    local,
    session: memoryStorage(),
    pathname: "/",
    pristineScenario: () => scenario({ source: "clean", stateText: "{}" }),
    schedule: time.schedule,
    cancel: time.cancel,
  });
  assert.equal(draft.load().scenario.source, broken);
  const denied = openBook(empty, originalScenario);
  const refused = draft.writeNow({ scheme: empty, scenario: originalScenario, book: denied.book.persistent() });
  assert.equal(refused.ok, false);
  assert.equal(local.getItem(key), original);

  local.setItem = fail;
  const none = openBook(empty, originalScenario);
  assert.equal(none.book.pending().source, broken);
  assert.equal(none.book.pending().stateText, "{");
  assert.equal(none.book.choice(), null);
  const saved = draft.writeNow({ scheme: empty, scenario: originalScenario, book: none.book.persistent() });
  assert.equal(saved.ok, true);
  draft.note({ scheme: empty, scenario: originalScenario, book: none.book.persistent() });
  time.run();
  const reloaded = createDraftSession({
    local,
    session: memoryStorage(),
    pathname: "/",
    pristineScenario: () => scenario({ source: "clean", stateText: "{}" }),
    schedule: time.schedule,
    cancel: time.cancel,
  }).load();
  const again = createScenarioBook();
  again.open({ stored: true, scenario: reloaded.scenario, book: reloaded.book, catalog: catalog(none.editor) });
  assert.equal(again.pending().source, broken);
  assert.equal(again.legacy().source, broken);
  assert.equal(again.legacy().inputChanged, true);
  const third = createScenarioBook();
  third.open({ stored: true, scenario: reloaded.scenario, book: again.persistent(), catalog: catalog(none.editor) });
  assert.equal(third.pending().source, broken);
  assert.equal(third.persistent().blocks.length, 0);

  const many = openBook(pair, originalScenario);
  assert.equal(many.book.choice().kind, "block");
  assert.equal(many.book.choice().blockIds.length, 2);
  assert.equal(many.book.pending().source, broken);
  const eastId = many.editor.index().devices.find((item) => item.name === "east").id;
  const westId = many.editor.index().devices.find((item) => item.name === "west").id;
  assert.equal(many.book.chooseBlock(eastId, catalog(many.editor)).ok, true);
  assert.equal(many.book.chooseBlock(westId, catalog(many.editor)).ok, true);
  many.book.setSource(eastId, "east-js");
  many.book.setSource(westId, "west-js");
  assert.equal(many.book.select(eastId).source, "east-js");
  assert.equal(many.book.select(westId).source, "west-js");
  assert.equal(many.book.select(westId).bindings.length, 0);
  const conflict = many.book.choice();
  assert.equal(conflict.kind, "settings");
  assert.equal(conflict.legacy.stateText, "{");
  assert.equal(conflict.config.stateText, "{\"ready\":true}");
  assert.equal(many.book.chooseSettings("legacy").stateText, "{");
  const configChoice = openBook(pair, scenario({ stateText: "{\"ready\":true}", everyTick: true, inputChanged: false }));
  const picked = configChoice.book.chooseBlock(configChoice.editor.index().devices.find((item) => item.name === "west").id, catalog(configChoice.editor));
  assert.equal(picked.choice, null);
  assert.equal(configChoice.book.selected().source, broken);
});

test("один блок держит несколько сетей одного цвета и не создаёт чужую сеть", async () => {
  const text = `Constant({ enabled: true, green_output: green_1, signals: [] })
Constant({ enabled: true, green_output: green_5, signals: [] })
Constant({ enabled: true, red_output: red_4, signals: [] })
Constant({ enabled: true, red_output: red_7, signals: [] })
event clock = new EventCombinator({ state: {} })`;
  const { editor, book } = openBook(text, scenario({ everyTick: true, inputChanged: false, stateText: "{}" }));
  const id = editor.index().devices.find((device) => device.name === "clock").id;
  const before = editor.index().networks.map((network) => network.name).sort();
  assert.equal(book.addBinding(id, { direction: "in", network: "green_missing" }, catalog(editor)).code, "missing-network");
  assert.deepEqual(editor.index().networks.map((network) => network.name).sort(), before);
  assert.equal(book.addBinding(id, { direction: "in", network: "green_1" }, catalog(editor)).ok, true);
  assert.equal(book.addBinding(id, { direction: "in", network: "green_5" }, catalog(editor)).ok, true);
  assert.equal(book.addBinding(id, { direction: "out", network: "red_4" }, catalog(editor)).ok, true);
  assert.equal(book.addBinding(id, { direction: "out", network: "red_7" }, catalog(editor)).ok, true);
  assert.equal(book.addBinding(id, { direction: "in", network: "green_1" }, catalog(editor)).code, "duplicate-binding");
  const ports = book.selected().bindings.map((binding) => `${binding.direction}:${binding.port}`);
  assert.deepEqual(ports, ["in:green_1", "in:green_5", "out:red_4", "out:red_7"]);
  assert.equal(new Set(book.selected().bindings.map((binding) => binding.id)).size, 4);

  const renamed = editor.text.replace("green_5", "green_6");
  editor.replace(renamed);
  book.reconcile(catalog(editor));
  assert.equal(book.selected().bindings.find((binding) => binding.direction === "in" && binding.color === "green" && binding.port !== "green_1").network, "green_6");
  assert.equal(editor.index().networks.some((network) => network.name === "green_5"), false);

  editor.replace(renamed.replace("Constant({ enabled: true, green_output: green_6, signals: [] })\n", ""));
  book.reconcile(catalog(editor));
  const issues = book.diagnostics(catalog(editor));
  assert.equal(issues.some((item) => item.code === "missing-network" && item.field === "green_6"), true);
  assert.equal(editor.index().networks.some((network) => network.name === "green_6"), false);
  assert.equal(book.selected().source, broken);

  editor.replace(text.replace("event clock = new EventCombinator({ state: {} })", ""));
  book.reconcile(catalog(editor));
  assert.equal(book.diagnostics(catalog(editor)).some((item) => item.code === "missing-block"), true);
  assert.equal(book.persistent().blocks[0].source, broken);
  assert.equal(book.launchGate(catalog(editor)).ok, false);

  const restored = createScenarioBook();
  restored.open({ stored: true, scenario: scenario({ everyTick: true, inputChanged: false, stateText: "{}" }), book: book.persistent(), catalog: catalog(createConfigurationEditor({ text })) });
  assert.equal(restored.persistent().blocks[0].source, broken);
  assert.equal(restored.persistent().blocks[0].bindings.length, 4);
});

test("consumeForm со вкладки Код не затирает pending.source", () => {
  const text = `event clock = new EventCombinator({ state: {} })`;
  const { editor, book } = openBook(text, scenario({ everyTick: true, inputChanged: false, stateText: "{}" }));
  book.ensure(catalog(editor));
  book.setSource(book.selected().id, "export class Keep extends EventCombinator {}");
  book.consumeForm(scenario({ source: "", everyTick: true, inputChanged: false, stateText: "{}" }), { includeSource: false });
  assert.match(book.selected().source, /class Keep/);
});

test("consumeForm с пустой формой не затирает source блока", () => {
  const text = `event clock = new EventCombinator({ state: {} })`;
  const { editor, book } = openBook(text, scenario({ everyTick: true, inputChanged: false, stateText: "{}" }));
  book.ensure(catalog(editor));
  book.setSource(book.selected().id, "export class Keep extends EventCombinator {}");
  book.consumeForm(scenario({ source: "", everyTick: true, inputChanged: false, stateText: "{}" }), { includeSource: true });
  assert.match(book.selected().source, /class Keep/);
});

test("consumeForm со вкладки Код не затирает pending.source без выбранного блока", () => {
  const text = `event clock = new EventCombinator({ state: {} })
event other = new EventCombinator({ state: {} })`;
  const { editor, book } = openBook(text, scenario({ everyTick: true, inputChanged: false, stateText: "{}" }));
  assert.equal(book.choice()?.kind, "block");
  book.consumeForm(scenario({
    source: "export class Pending extends EventCombinator {}",
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
  }), { includeSource: true });
  book.consumeForm(scenario({ source: "", everyTick: true, inputChanged: false, stateText: "{}" }), { includeSource: false });
  assert.match(book.pending()?.source ?? "", /class Pending/);
});

test("снятие привязки и первый блок без выбора", () => {
  const text = `Constant({ enabled: true, green_output: green_1, signals: [] })
event clock = new EventCombinator({ state: {} })
event other = new EventCombinator({ state: {} })`;
  const { editor, book } = openBook(text, scenario({ everyTick: true, inputChanged: false, stateText: "{}" }));
  const ensured = book.ensure(catalog(editor));
  assert.equal(ensured.name, "clock");
  assert.equal(book.addBinding(ensured.id, { direction: "out", network: "green_1" }, catalog(editor)).ok, true);
  const binding = book.selected().bindings[0];
  assert.equal(book.removeBinding(ensured.id, binding.id).ok, true);
  assert.equal(book.selected().bindings.length, 0);
  assert.equal(book.removeBinding(ensured.id, binding.id).code, "missing-binding");
});

test("два выхода одного цвета различимы в запросе Worker и в снимке", async () => {
  const circuit = new Circuit();
  const green1 = circuit.network("green_1");
  const green5 = circuit.network("green_5");
  const red4 = circuit.network("red_4");
  const red7 = circuit.network("red_7");
  const event = new EventCombinator({});
  circuit.add(event);
  circuit.setEventBindings(event, [
    { id: "b1", direction: "in", port: "green_1", networkId: green1.id, network: "green_1", color: "green" },
    { id: "b2", direction: "in", port: "green_5", networkId: green5.id, network: "green_5", color: "green" },
    { id: "b3", direction: "out", port: "red_4", networkId: red4.id, network: "red_4", color: "red" },
    { id: "b4", direction: "out", port: "red_7", networkId: red7.id, network: "red_7", color: "red" },
  ]);
  const seen = [];
  const simulation = await circuit.createSimulation({
    executor: {
      prepare(request) {
        seen.push(JSON.parse(JSON.stringify(request)));
        return {
          runId: request.runId,
          revision: request.revision,
          stepId: request.stepId,
          phase: request.phase,
          tick: request.tick,
          devices: [],
        };
      },
    },
  });
  const wire = serializeRequest(seen[0]).devices[0].bindings;
  const outs = wire.filter((binding) => binding.direction === "out");
  assert.deepEqual(outs.map((binding) => binding.port), ["red_4", "red_7"]);
  assert.notEqual(outs[0].id, outs[1].id);
  assert.notEqual(outs[0].networkId, outs[1].networkId);
  const snapshot = simulation.capture();
  const stored = snapshot.devices[0].bindings.filter((binding) => binding.direction === "out");
  assert.deepEqual(stored.map((binding) => [binding.id, binding.port, binding.networkId]), [
    ["b3", "red_4", red4.id],
    ["b4", "red_7", red7.id],
  ]);
  await simulation.restore(snapshot);
  assert.equal(simulation.capture().devices[0].bindings.length, 4);
});
