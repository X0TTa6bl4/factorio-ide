import assert from "node:assert/strict";
import test from "node:test";
import { Circuit, EventCombinator, Signal } from "../../../src/index.js";
import { STATION_SOURCE, TRAIN_SOURCE, STORAGE_SOURCE } from "../../../pages/docs/event-entities.js";

test("сценарии готовых сущностей дают описанные сигналы по границам", async () => {
  const cases = [
    [STATION_SOURCE, "Station", Signal.Signals.signal_T, [0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0]],
    [TRAIN_SOURCE, "Train", Signal.Signals.signal_T, [1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0]],
    [STORAGE_SOURCE, "Storage", Signal.Intermediate.iron_plate, [100, 100, 100, 140, 140, 140, 80, 80, 80, 80, 80]],
  ];
  for (const [source, name, signal, expected] of cases) {
    const Entity = new Function("EventCombinator", "Signal", `${source.replace("export class", "class")}\nreturn ${name};`)(EventCombinator, Signal);
    const circuit = new Circuit();
    const red = circuit.network("red_1");
    circuit.add(new Entity({ red_output: red }));
    const simulation = await circuit.createSimulation();
    for (const [tick, value] of expected.entries()) {
      assert.equal(simulation.read(red, signal), value, `${name}: ${tick}`);
      if (tick < expected.length - 1) await simulation.step();
    }
  }
});
