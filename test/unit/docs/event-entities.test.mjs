import assert from "node:assert/strict";
import test from "node:test";
import { Signal } from "../../../src/index.js";
import { compileProjectSections } from "../../../src/section-compile.js";
import {
  ARRIVAL_SOURCE, DISPATCHER_SOURCE, LAMP_SCHEME, LAMP_SOURCE, PHASE_SCHEME, PHASE_SOURCE,
  STATION_SOURCE, STORAGE_SOURCE, TRAIN_SOURCE,
} from "../../../pages/docs/event-entities.js";
import { twoStationScheme } from "../../../src/scenario-examples.js";

async function boot(source, scheme = "") {
  const compiled = compileProjectSections({ tree: [{
    id: "s1", type: "section", name: "Main", scheme,
    networks: [{ name: "red_1", color: "red" }],
    scenario: { source, stateText: "{}" },
  }] });
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const simulation = await compiled.circuit.createSimulation();
  const read = (name, signal) => simulation.read(compiled.circuit.networks.find((wire) => wire.name === name), signal);
  return { simulation, read, device: compiled.circuit.devices.at(-1) };
}

test("именованные сценарии готовых сущностей публикуют описанные сигналы", async () => {
  const cases = [
    [ARRIVAL_SOURCE, Signal.Signals.signal_A, [0, 0, 1]],
    [STATION_SOURCE, Signal.Signals.signal_T, [0, 0, 0, 1, 1, 1, 1, 0]],
    [TRAIN_SOURCE, Signal.Signals.signal_T, [0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0]],
    [STORAGE_SOURCE, Signal.Intermediate.iron_plate, [0, 0, 100, 100, 140, 140, 140, 80]],
  ];
  for (const [source, signal, expected] of cases) {
    const { simulation, read } = await boot(source);
    for (const [tick, value] of expected.entries()) {
      assert.equal(read("red_1", signal), value, `${source.split(" ")[0]}, тик ${tick}`);
      if (tick < expected.length - 1) await simulation.step();
    }
  }
});

test("лампа наблюдает сигнал схемы и сохраняет состояние", async () => {
  const { simulation, read, device } = await boot(LAMP_SOURCE, LAMP_SCHEME);
  assert.equal(simulation.tick, 0);
  assert.equal(read("red_1", Signal.Signals.signal_A), 4);
  assert.equal(simulation.device(device).state.lit, false);
  await simulation.step();
  assert.equal(simulation.tick, 1);
  assert.equal(simulation.device(device).state.lit, true);
  assert.equal(read("red_1", Signal.Signals.signal_A), 4);
});

test("фазы Feed и множитель совпадают со статьёй", async () => {
  const { simulation, read, device } = await boot(PHASE_SOURCE, PHASE_SCHEME);
  const channel = (signal) => read("green_1", signal);
  for (let tick = 0; tick < 10; tick += 1) await simulation.step();
  assert.equal(simulation.tick, 10);
  assert.equal(channel(Signal.Signals.signal_A), 0);
  assert.equal(channel(Signal.Signals.signal_B), 0);
  assert.equal(channel(Signal.Signals.signal_C), 0);
  assert.equal(simulation.device(device).state.b, 0);
  await simulation.step();
  assert.equal(simulation.tick, 11);
  assert.equal(channel(Signal.Signals.signal_A), 1);
  assert.equal(channel(Signal.Signals.signal_B), 2);
  assert.equal(channel(Signal.Signals.signal_C), 7);
  assert.equal(simulation.device(device).state.b, 2);
  await simulation.back();
  assert.equal(simulation.tick, 10);
  assert.equal(channel(Signal.Signals.signal_A), 0);
  assert.equal(channel(Signal.Signals.signal_B), 0);
  assert.equal(channel(Signal.Signals.signal_C), 0);
  assert.equal(simulation.device(device).state.b, 0);
  await simulation.step();
  assert.equal(simulation.tick, 11);
  assert.equal(channel(Signal.Signals.signal_A), 1);
  assert.equal(channel(Signal.Signals.signal_B), 2);
  assert.equal(channel(Signal.Signals.signal_C), 7);
  assert.equal(simulation.device(device).state.b, 2);
});

test("диспетчер выбирает готовую станцию и соблюдает тики импульсов", async () => {
  for (const station of ["a", "b"]) {
    const { simulation, read } = await boot(DISPATCHER_SOURCE, twoStationScheme(station, { includeLegacyEvent: false }));
    const other = station === "a" ? "b" : "a";
    for (let tick = 1; tick <= 26; tick++) {
      await simulation.step();
      assert.equal(read(`red_pick_${station}`, Signal.Signals.signal_C), Number(tick >= 2));
      assert.equal(read(`green_seen_${station}`, Signal.Signals.signal_B), Number(tick >= 2));
      assert.equal(read(`red_pick_${other}`, Signal.Signals.signal_C), 0);
      assert.equal(read("red_4", Signal.Signals.signal_B), Number(tick === 2));
      assert.equal(read("green_2", Signal.Signals.signal_A), Number(tick === 15));
      assert.equal(read("red_7", Signal.Signals.signal_C), Number(tick === 25));
    }
  }
});
