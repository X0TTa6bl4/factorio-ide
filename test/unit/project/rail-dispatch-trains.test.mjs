import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Signal } from "../../../src/index.js";
import { compileProjectSections } from "../../../src/section-compile.js";

const DRAFT_TEXT = readFileSync(
  new URL("../../../data/examples/rail-stations-dispatcher.f-logic-draft.json", import.meta.url),
  "utf8",
);

const ORE = Signal.Intermediate.iron_ore;
const T = Signal.Signals.signal_T;
const L = Signal.Signals.signal_L;
const P = Signal.Signals.signal_P;
const C = Signal.Signals.signal_C;

const TEST_CLOCK = `Constant RailTrainTestClockSeed(
  red_output: red_train_test_clock,
  enabled: true,
  signals: [{ signal: Signal.Signals.signal_clock, constant: 0 }]
)
Arithmetic RailTrainTestClock(
  red_input: red_train_test_clock,
  red_output: red_train_test_clock,
  left_operand: { red: true, green: false, signal: Signal.Signals.signal_clock },
  right_operand: { constant: 1 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_clock
)`;

const PULSE_X_AT = (tick) => `Decider RailTrainTestPulseX${tick}(
  red_input: red_train_test_clock,
  green_output: green_rail_bus,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_clock },
    right_operand: { constant: ${tick} },
    operation: Decider.Operation.EQ
  }],
  when_true: [{ signal: Signal.Signals.signal_X, constant: 1 }]
)`;

const ORE_PULSE_ON_POST = (post, tick) => `Decider RailTrainTestOrePost${post}(
  red_input: red_train_test_clock,
  green_output: green_depot_${post}_commands,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_clock },
    right_operand: { constant: ${tick} },
    operation: Decider.Operation.EQ
  }],
  when_true: [{ signal: Signal.Intermediate.iron_ore, constant: 1 }]
)`;

function compileDraft(draft) {
  const compiled = compileProjectSections(draft);
  assert.equal(
    compiled.diagnostics.map(({ message }) => message).join("\n"),
    "",
    compiled.diagnostics.map(({ message }) => message).join("\n"),
  );
  assert.equal(compiled.ok, true);
  return compiled;
}

async function start(snapshot) {
  const compiled = compileDraft(snapshot);
  const simulation = await compiled.circuit.createSimulation();
  function wire(name) {
    const plan = compiled.plan.wires.find((entry) => entry.name === name);
    assert.ok(plan, name);
    return compiled.circuit.networks.find(({ id }) => id === plan.id);
  }
  return {
    compiled,
    simulation,
    wire,
    trainState: (name) => {
      const device = compiled.circuit.devices.find((entry) => entry.constructor.name === name);
      assert.ok(device, name);
      return simulation.device(device).state.train;
    },
  };
}

function busAmount(simulation, bus, signal) {
  const value = simulation.read(bus, signal);
  return value === undefined ? 0 : value;
}

function trimLoadingPlate(snapshot) {
  snapshot.tree = snapshot.tree.filter(({ name }) => name !== "LoadingStation");
  const depot = snapshot.tree.find(({ name }) => name === "Depot");
  depot.scenario.source = depot.scenario.source.replace(
    "            LoadingStation.StationSim,\n",
    "",
  );
}

function fastDepotScenario(source) {
  let text = source
    .replaceAll('"depotIdleTicks": 300', '"depotIdleTicks": 0')
    .replaceAll("idle: this.config.depotIdleTicks", "idle: 0");

  const trainZeroInit = `TrainZero {
    public config = {"name": "TrainZero", "type": "item", "depotIdleTicks": 0, "refuelTo": 40, "fuelPerTrip": 3}
    public train = null

    init() {
        this.train = {
            phase: "ready", stop: self.DepotZero.stop, target: null, remaining: 0,
            idle: 0, fuel: 40, order: null, cargo: null,
            interrupt: null, pendingTransfer: false, plan: null, reason: "start"
        }
    }

    main() {
        this.train = TrainCore.step(this, this.train, this.config)
    }
}`;
  text = text.replace(/TrainZero \{[\s\S]*?main\(\) \{\s*this\.train = TrainCore\.step\(this, this\.train, this\.config\)\s*\}\s*\}/, trainZeroInit);

  const trainOneInit = `TrainOne {
    public config = {"name": "TrainOne", "type": "item", "depotIdleTicks": 0, "refuelTo": 40, "fuelPerTrip": 3}
    public train = null

    init() {
        this.train = {
            phase: "ready", stop: self.DepotOne.stop, target: null, remaining: 0,
            idle: 0, fuel: 40, order: null, cargo: { name: "iron-ore", type: "item", amount: 50 },
            interrupt: null, pendingTransfer: false, plan: null, reason: "start"
        }
    }

    main() {
        this.train = TrainCore.step(this, this.train, this.config)
    }
}`;
  text = text.replace(/TrainOne \{[\s\S]*?main\(\) \{\s*this\.train = TrainCore\.step\(this, this\.train, this\.config\)\s*\}\s*\}/, trainOneInit);

  const trainTwoInit = `TrainTwo {
    public config = {"name": "TrainTwo", "type": "item", "depotIdleTicks": 0, "refuelTo": 40, "fuelPerTrip": 3}
    public train = null

    init() {
        this.train = {
            phase: "travel", stop: null, target: self.DepotTwo.stop, remaining: 3,
            idle: 0, fuel: 40, order: null, cargo: null,
            interrupt: null, pendingTransfer: false, plan: null, reason: "start"
        }
    }

    main() {
        this.train = TrainCore.step(this, this.train, this.config)
    }
}`;
  text = text.replace(/TrainTwo \{[\s\S]*?main\(\) \{\s*this\.train = TrainCore\.step\(this, this\.train, this\.config\)\s*\}\s*\}/, trainTwoInit);

  return text;
}

function railTrainSections(patchDepot = () => {}) {
  const draft = JSON.parse(DRAFT_TEXT);
  trimLoadingPlate(draft);
  const depot = draft.tree.find(({ name }) => name === "Depot");
  const loading = draft.tree.find(({ name }) => name === "LoadingStationIronOre");
  const unloading = draft.tree.find(({ name }) => name === "UnloadingStation");
  const railNetwork = draft.tree.find(({ name }) => name === "RailNetwork");
  depot.scenario.source = fastDepotScenario(depot.scenario.source);
  patchDepot(depot);
  draft.tree = [loading, unloading, depot, railNetwork];
  draft.active = depot.id;
  draft.scheme = depot.scheme;
  draft.scenario = depot.scenario;
  return draft;
}

function loadingScenarioWithoutCountPublish(source) {
  return source.replace(
    "Network.red_loading_train_count.set(Signal.Signals.signal_C, count)",
    "void count",
  );
}

const HOLD_C_FROM = (tick, count = 1) => `Decider RailTrainHoldC${tick}(
  red_input: red_train_test_clock,
  red_output: red_loading_train_count,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_clock },
    right_operand: { constant: ${tick} },
    operation: Decider.Operation.GTE
  }],
  when_true: [{ signal: Signal.Signals.signal_C, constant: ${count} }]
)`;

function depotOnlyDraft(patchDepot = () => {}, { pulsePost = 0, pulseTick = 5 } = {}) {
  const draft = railTrainSections((depot) => {
    depot.scheme += `\n${[TEST_CLOCK, ORE_PULSE_ON_POST(pulsePost, pulseTick)].join("\n")}`;
    patchDepot(depot);
  });
  return draft;
}

test("посты без готового пустого поезда не принимают команду руды", async () => {
  const draft = depotOnlyDraft(() => {}, { pulsePost: 1, pulseTick: 5 });
  draft.tree.find(({ name }) => name === "Depot").scheme += `\n${ORE_PULSE_ON_POST(2, 5)}`;
  const { compiled, simulation, wire } = await start(draft);
  const posts = Array.from({ length: 5 }, (_, index) => wire(`green_depot_${index}_commands`));
  const train = (name) => simulation.device(
    compiled.circuit.devices.find((entry) => entry.constructor.name === name),
  ).state.train;

  await simulation.step();
  assert.equal(busAmount(simulation, wire("red_depot_presence_0"), T), 1);
  assert.equal(busAmount(simulation, wire("red_depot_presence_1"), T), 0);
  assert.equal(busAmount(simulation, wire("red_depot_presence_2"), T), 0);

  for (let tick = 0; tick < 8; tick++) await simulation.step();
  assert.equal(busAmount(simulation, posts[1], ORE), 0);
  assert.equal(busAmount(simulation, posts[2], ORE), 0);
  assert.equal(train("TrainZero").order, null);
  assert.equal(train("TrainOne").order, null);
});

test("однотиковая команда руды на готовом посту запускает поездку", async () => {
  const { compiled, simulation, wire } = await start(depotOnlyDraft());
  const post0 = wire("green_depot_0_commands");
  const train = () => simulation.device(
    compiled.circuit.devices.find((entry) => entry.constructor.name === "TrainZero"),
  ).state.train;

  const oreTicks = [];
  for (let tick = 0; tick < 12; tick++) {
    const ore = busAmount(simulation, post0, ORE);
    if (ore > 0) oreTicks.push(simulation.tick);
    await simulation.step();
  }

  assert.deepEqual(oreTicks, [6]);
  const state = train();
  assert.ok(["reserve", "travel", "approach", "service"].includes(state.phase), JSON.stringify(state));
  assert.ok(state.order || state.target, JSON.stringify(state));
});

test("станция погрузки публикует L и P на командах остановки и учитывает C из симуляции", async () => {
  const draft = JSON.parse(DRAFT_TEXT);
  trimLoadingPlate(draft);
  const loading = draft.tree.find(({ name }) => name === "LoadingStationIronOre");
  const unloading = draft.tree.find(({ name }) => name === "UnloadingStation");
  const depot = draft.tree.find(({ name }) => name === "Depot");
  const railNetwork = draft.tree.find(({ name }) => name === "RailNetwork");
  loading.scenario.source = loadingScenarioWithoutCountPublish(loading.scenario.source);
  loading.scheme += `\n${[TEST_CLOCK, PULSE_X_AT(5), PULSE_X_AT(15), HOLD_C_FROM(12)].join("\n")}`;
  loading.scheme += `
Constant RailTrainWarmInventory(
  green_output: green_loading_inventory,
  enabled: true,
  signals: [{ signal: Signal.Intermediate.iron_ore, constant: 32000 }]
)`;
  draft.tree = [loading, unloading, depot, railNetwork];
  draft.active = loading.id;
  draft.scheme = loading.scheme;
  draft.scenario = loading.scenario;

  const { simulation, wire } = await start(draft);
  const stopCommands = wire("green_loading_stop_commands");
  const offerBus = wire("green_rail_bus");
  let lpSeen = false;
  const offers = [];

  for (let tick = 0; tick < 18; tick++) {
    if (busAmount(simulation, stopCommands, L) > 0 && busAmount(simulation, stopCommands, P) > 0) lpSeen = true;
    const offer = busAmount(simulation, offerBus, ORE);
    if (offer > 0) {
      offers.push({
        tick: simulation.tick,
        offer,
        c: busAmount(simulation, wire("red_loading_train_count"), C),
      });
    }
    await simulation.step();
  }

  assert.equal(lpSeen, true);
  const beforeC = offers.filter(({ c }) => c === 0);
  const afterC = offers.filter(({ c }) => c >= 1);
  assert.ok(beforeC.length >= 1, JSON.stringify(offers));
  assert.ok(afterC.length >= 1, JSON.stringify(offers));
  assert.ok(afterC[0].offer < beforeC[0].offer, JSON.stringify(offers));
});

test("при C >= L положительного ответа погрузки на опрос нет", async () => {
  const draft = JSON.parse(DRAFT_TEXT);
  trimLoadingPlate(draft);
  const loading = draft.tree.find(({ name }) => name === "LoadingStationIronOre");
  const unloading = draft.tree.find(({ name }) => name === "UnloadingStation");
  const depot = draft.tree.find(({ name }) => name === "Depot");
  const railNetwork = draft.tree.find(({ name }) => name === "RailNetwork");
  loading.scenario.source = loadingScenarioWithoutCountPublish(loading.scenario.source);
  loading.scheme = loading.scheme.replace("{ signal: resource, constant: 4 }", "{ signal: resource, constant: 1 }");
  loading.scheme += `\n${[
    TEST_CLOCK,
    PULSE_X_AT(8),
    HOLD_C_FROM(1),
    `Constant RailTrainForceL(
  green_output: green_loading_stop_commands,
  enabled: true,
  signals: [{ signal: Signal.Signals.signal_L, constant: 1 }]
)`,
  ].join("\n")}`;
  loading.scheme += `
Constant RailTrainWarmInventory(
  green_output: green_loading_inventory,
  enabled: true,
  signals: [{ signal: Signal.Intermediate.iron_ore, constant: 8000 }]
)`;
  draft.tree = [loading, unloading, depot, railNetwork];
  draft.active = loading.id;
  draft.scheme = loading.scheme;
  draft.scenario = loading.scenario;

  const { simulation, wire } = await start(draft);
  const replies = [];
  for (let tick = 0; tick <= 12; tick++) {
    const amount = busAmount(simulation, wire("green_rail_bus"), ORE);
    if (amount > 0) replies.push({ tick: simulation.tick, amount });
    await simulation.step();
  }
  assert.equal(replies.length, 0, JSON.stringify(replies));
});

test("RailReservations при одинаковых именах выбирает по P и не отдаёт два слота", async () => {
  const oreTarget = "[item=steel-chest][item=train-stop][virtual-signal=right-arrow][item=iron-ore]";
  const probe = `
TwinStopHigh {
    public stop = {"id": "TwinHigh", "name": ${JSON.stringify(oreTarget)}, "kind": "load", "commodity": "iron-ore", "type": "item", "capacity": 8000, "limit": 1, "priority": 200}
    main() {}
}
TwinStopLow {
    public stop = {"id": "TwinLow", "name": ${JSON.stringify(oreTarget)}, "kind": "load", "commodity": "iron-ore", "type": "item", "capacity": 8000, "limit": 1, "priority": 10}
    main() {}
}
ReserveProbe {
    main() {
        if (this.tick !== 2) return;
        this.send(self.RailReservations, { type: "reserve", data: {
            train: "TrainZero", from: "DepotZero", target: ${JSON.stringify(oreTarget)}, fallback: null,
        }});
        this.send(self.RailReservations, { type: "reserve", data: {
            train: "TrainOne", from: "DepotOne", target: ${JSON.stringify(oreTarget)}, fallback: null,
        }});
    }
}`;
  const draft = depotOnlyDraft((depot) => {
    depot.scenario.source = probe + depot.scenario.source
      .replace(
        "UnloadingStation.StationSim,",
        "UnloadingStation.StationSim,\n            self.TwinStopHigh,\n            self.TwinStopLow,",
      )
      .replace(
        'order: null, cargo: { name: "iron-ore", type: "item", amount: 50 }',
        "order: null, cargo: null",
      );
  });

  const { compiled, simulation } = await start(draft);
  const counts = () => simulation.device(
    compiled.circuit.devices.find((entry) => entry.constructor.name === "RailReservations"),
  ).state.counts;

  for (let tick = 0; tick < 6; tick++) await simulation.step();
  const c = counts();
  assert.equal(c.TwinHigh, 1);
  assert.equal(c.TwinLow, 1);
});

test("снижение L после брони не отменяет поездку в пути", async () => {
  const oreTarget = "[item=steel-chest][item=train-stop][virtual-signal=right-arrow][item=iron-ore]";
  const fixture = `
TwinStopHigh {
    public stop = {"id": "TwinHigh", "name": ${JSON.stringify(oreTarget)}, "kind": "load", "commodity": "iron-ore", "type": "item", "capacity": 8000, "limit": 1, "priority": 200}
    main() {
        if (this.tick === 5) this.stop = { ...this.stop, limit: 0, priority: 0 };
    }
}`;
  const draft = depotOnlyDraft((depot) => {
    depot.scenario.source = fixture + depot.scenario.source
      .replace(
        "UnloadingStation.StationSim,",
        "UnloadingStation.StationSim,\n            self.TwinStopHigh,",
      )
      .replace("reserved = {}", 'reserved = { TrainZero: "TwinHigh" }')
      .replace(
        'phase: "ready", stop: self.DepotZero.stop, target: null',
        'phase: "travel", stop: null, target: self.TwinStopHigh.stop',
      )
      .replace("remaining: 0,", "remaining: 20,");
  });

  const { compiled, simulation } = await start(draft);
  const train = () => simulation.device(
    compiled.circuit.devices.find((entry) => entry.constructor.name === "TrainZero"),
  ).state.train;

  for (let tick = 0; tick < 8; tick++) await simulation.step();
  assert.equal(train().phase, "travel");
  assert.equal(train().target.id, "TwinHigh");
});