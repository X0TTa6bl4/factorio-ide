import assert from "node:assert/strict";
import test from "node:test";
import { Circuit, EventCombinator, Signal } from "../../../src/index.js";
import { STATION_SOURCE, TRAIN_SOURCE, STORAGE_SOURCE } from "../../../pages/docs/event-entities.js";

test("сценарии готовых сущностей дают описанные сигналы по границам", async () => {
  const cases = [
    {
      source: STATION_SOURCE,
      name: "StationScenario",
      signal: Signal.Signals.signal_T,
      expected: [0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0],
      state: (value) => value.trainPresent,
      states: [false, false, false, true, true, true, true, false, false, false, false],
    },
    {
      source: TRAIN_SOURCE,
      name: "TrainScenario",
      signal: Signal.Signals.signal_T,
      expected: [1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0],
      state: (value) => value.position,
      states: ["station", "station", "station", "transit", "transit", "transit", "transit", "station", "station", "station", "transit"],
    },
    {
      source: STORAGE_SOURCE,
      name: "Storage",
      signal: Signal.Intermediate.iron_plate,
      expected: [100, 100, 100, 140, 140, 140, 80, 80, 80, 80, 80],
      state: (value) => value.amount,
      states: [100, 100, 100, 140, 140, 140, 80, 80, 80, 80, 80],
    },
  ];
  for (const item of cases) {
    const Entity = new Function("EventCombinator", "Signal", `${item.source.replace("export class", "class")}\nreturn ${item.name};`)(EventCombinator, Signal);
    const circuit = new Circuit();
    const red = circuit.network("red_1");
    const entity = new Entity({ red_output: red });
    circuit.add(entity);
    const simulation = await circuit.createSimulation();
    for (const [tick, value] of item.expected.entries()) {
      assert.equal(simulation.read(red, item.signal), value, `${item.name} signal: ${tick}`);
      assert.equal(item.state(simulation.device(entity).state), item.states[tick], `${item.name} state: ${tick}`);
      if (tick < item.expected.length - 1) await simulation.step();
    }
  }
});
