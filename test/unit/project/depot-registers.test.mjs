import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decodeDraftFile } from "../../../src/draft-store.js";
import { Signal } from "../../../src/index.js";
import { compileProjectSections } from "../../../src/section-compile.js";

const DRAFT_TEXT = readFileSync(new URL("../../../data/examples/rail-stations.f-logic-draft.json", import.meta.url), "utf8");
const ORE = Signal.Intermediate.iron_ore;
const PRESENCE = Signal.Signals.signal_T;
const CLOCK = Signal.Signals.signal_clock;
const TURN = Signal.Signals.signal_Q;

const SUPPLY = `Constant DepotTestSupply(
  green_output: green_rail_bus,
  enabled: true,
  signals: [
    { signal: Signal.Intermediate.iron_ore, constant: 2 },
    { signal: Signal.Intermediate.copper_ore, constant: 4 }
  ]
)`;

const DEMAND = `Constant DepotTestDemand(
  red_output: red_rail_bus,
  enabled: true,
  signals: [
    { signal: Signal.Intermediate.iron_ore, constant: 1 },
    { signal: Signal.Intermediate.stone, constant: 4 }
  ]
)`;

const TRAIN_STATIONS = [0, 1].map((number) => `
station DepotStop${number} = new Station({
  green_input: green_depot_${number}_commands,
  red_output: red_depot_presence_${number},
  depart: Signal.Intermediate.iron_ore
})
station LoadingStop${number} = new Station({
  depart: Signal.Intermediate.iron_ore
})
train DepotTrain${number} = new Train({
  route: [DepotStop${number}, LoadingStop${number}],
  at: 0,
  transit: 5
})`).join("\n");

const DEMAND_UNTIL_DISPATCH = `Decider DepotTestDemand(
  red_input: red_depot_presence_1,
  red_output: red_rail_bus,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_T },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Intermediate.iron_ore, constant: 1 }]
)`;

function compile(text) {
  const decoded = decodeDraftFile(text);
  assert.equal(decoded.ok, true);
  const compiled = compileProjectSections(decoded.snapshot);
  assert.equal(compiled.diagnostics.map(({ message }) => message).join("\n"), "");
  assert.equal(compiled.ok, true);
  return compiled;
}

async function startDepot(inputs, period = 60) {
  const draft = JSON.parse(DRAFT_TEXT);
  const depot = draft.tree.find(({ name }) => name === "Depot");
  const railNetwork = draft.tree.find(({ name }) => name === "RailNetwork");
  depot.scheme = depot.scheme.replace(
    "signal: Signal.Signals.signal_P, constant: 60",
    `signal: Signal.Signals.signal_P, constant: ${period}`,
  );
  depot.scheme += "\n" + inputs;
  draft.tree = [depot, railNetwork];
  draft.active = depot.id;
  draft.scheme = depot.scheme;
  draft.scenario = depot.scenario;

  const compiled = compile(JSON.stringify(draft));
  function wire(name) {
    const plan = compiled.plan.wires.find((entry) => entry.name === name);
    assert.ok(plan, name);
    return compiled.circuit.networks.find(({ id }) => id === plan.id);
  }

  return {
    simulation: await compiled.circuit.createSimulation(),
    commands: Array.from({ length: 5 }, (_, number) => wire(`green_depot_${number}_commands`)),
    wire,
  };
}

function commandsAt({ simulation, commands }) {
  return commands.flatMap((wire, station) => {
    const signals = simulation.present(wire);
    if (!signals.length) return [];
    assert.equal(signals.length, 1);
    assert.equal(simulation.read(wire, ORE), 1);
    return [{ tick: simulation.tick, station }];
  });
}

test("схема станций собирается вместе с пятью регистрами депо", () => {
  compile(DRAFT_TEXT);
});

for (const period of [60, 7]) {
  test(`очередь сдвигается по нулевой фазе таймера с периодом ${period} тиков`, async () => {
    const depot = await startDepot([SUPPLY, DEMAND].join("\n"), period);
    const { simulation, wire } = depot;
    const clock = wire("green_depot_clock");
    const feedback = wire("red_depot_clock_feedback");
    const turn = wire("green_depot_turn");
    const commands = [];
    const end = 6 * period + 3;

    for (let tick = 0; tick <= end; tick++) {
      const phase = tick % period;
      assert.equal(simulation.read(clock, CLOCK), phase, `фаза на тике ${tick}`);
      assert.equal(simulation.read(feedback, CLOCK), phase + 1, `обратная связь на тике ${tick}`);
      const advances = Math.ceil(tick / period);
      assert.equal(simulation.read(turn, TURN), advances % 5, `очередь на тике ${tick}`);
      commands.push(...commandsAt(depot));
      if (tick < end) await simulation.step();
    }

    assert.deepEqual(commands, Array.from({ length: 6 }, (_, index) => ({
      tick: (index + 1) * period + 2,
      station: (index + 1) % 5,
    })));
  });
}

test("одна заявка выпускает один из двух поездов при фиксированной обратной связи", async () => {
  const depot = await startDepot([SUPPLY, TRAIN_STATIONS, DEMAND_UNTIL_DISPATCH].join("\n"));
  const { simulation, wire } = depot;
  const first = wire("red_depot_presence_0");
  const second = wire("red_depot_presence_1");
  const demand = wire("red_rail_bus");
  const commands = [];

  for (let tick = 0; tick <= 125; tick++) {
    commands.push(...commandsAt(depot));
    assert.equal(simulation.read(first, PRESENCE), 1);
    assert.equal(simulation.read(second, PRESENCE), tick < 63 ? 1 : 0);
    assert.equal(simulation.read(demand, ORE), tick >= 1 && tick < 64 ? 1 : 0);
    if (tick < 125) await simulation.step();
  }

  assert.deepEqual(commands, [{ tick: 62, station: 1 }]);
});
