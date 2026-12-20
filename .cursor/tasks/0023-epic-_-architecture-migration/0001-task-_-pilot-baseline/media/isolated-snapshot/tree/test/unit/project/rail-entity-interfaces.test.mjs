import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decodeDraftFile } from "../../../src/draft-store.js";
import { Signal } from "../../../src/index.js";
import { compileProjectSections } from "../../../src/section-compile.js";

const DRAFT_TEXT = readFileSync(
  new URL("../../../data/examples/rail-stations-dispatcher.f-logic-draft.json", import.meta.url),
  "utf8",
);
const PLATE = Signal.Intermediate.iron_plate;
const ORE = Signal.Intermediate.iron_ore;
const Y = Signal.Signals.signal_Y;
const A = Signal.Signals.signal_A;

const TEST_CLOCK = `Constant RailEntityTestClockSeed(
  red_output: red_entity_test_clock,
  enabled: true,
  signals: [{ signal: Signal.Signals.signal_clock, constant: 0 }]
)
Arithmetic RailEntityTestClock(
  red_input: red_entity_test_clock,
  red_output: red_entity_test_clock,
  left_operand: { red: true, green: false, signal: Signal.Signals.signal_clock },
  right_operand: { constant: 1 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_clock
)`;

const PULSE_X_AT = (tick) => `Decider RailEntityTestPulseX(
  red_input: red_entity_test_clock,
  green_output: green_rail_bus,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_clock },
    right_operand: { constant: ${tick} },
    operation: Decider.Operation.EQ
  }],
  when_true: [{ signal: Signal.Signals.signal_X, constant: 1 }]
)`;

const PULSE_Y_AT = (tick) => `Decider RailEntityTestPulseY(
  red_input: red_entity_test_clock,
  green_output: green_rail_bus,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_clock },
    right_operand: { constant: ${tick} },
    operation: Decider.Operation.EQ
  }],
  when_true: [{ signal: Signal.Signals.signal_Y, constant: 1 }]
)`;

const DEPOT_RESERVATIONS_STUB = `RailReservations {
  public counts = {}
  init() {
    this.counts = {
      LoadingStation: 0,
      LoadingStationIronOre: 0,
      UnloadingStation: 0,
    }
  }
  main() {}
}`;

const DEPOT_STUB_SECTION = {
  id: "stub-depot",
  type: "section",
  name: "Depot",
  scheme: "// Заглушка RailReservations для изолированных тестов станций.\n",
  scenario: {
    source: "RailReservations { public counts = {} init() { this.counts = { LoadingStation: 0, LoadingStationIronOre: 0, UnloadingStation: 0 } } main() {} }",
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  },
};

const PULSE_A_ORE_AT = (tick) => `Decider RailEntityTestPulseAddress(
  red_input: red_entity_test_clock,
  green_output: green_rail_bus,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_clock },
    right_operand: { constant: ${tick} },
    operation: Decider.Operation.EQ
  }],
  when_true: [
    { signal: Signal.Signals.signal_A, constant: 1 },
    { signal: Signal.Intermediate.iron_ore, constant: 1 }
  ]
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

function compile(text) {
  const decoded = decodeDraftFile(text);
  assert.equal(decoded.ok, true);
  return compileDraft(decoded.snapshot);
}

async function start(snapshot) {
  const compiled = compileDraft(snapshot);
  function wire(name) {
    const plan = compiled.plan.wires.find((entry) => entry.name === name);
    assert.ok(plan, name);
    return compiled.circuit.networks.find(({ id }) => id === plan.id);
  }
  return { simulation: await compiled.circuit.createSimulation(), wire };
}

function busAmount(simulation, bus, signal) {
  const value = simulation.read(bus, signal);
  return value === undefined ? 0 : value;
}

test("черновик rail-stations-dispatcher собирается целиком", () => {
  compile(DRAFT_TEXT);
});

test("опрос станции погрузки даёт однотиковое предложение на зелёной шине", async () => {
  const draft = JSON.parse(DRAFT_TEXT);
  const pulseTick = 8;
  const loading = draft.tree.find(({ name }) => name === "LoadingStation");
  const railNetwork = draft.tree.find(({ name }) => name === "RailNetwork");
  loading.scheme += `\n${[TEST_CLOCK, PULSE_X_AT(pulseTick)].join("\n")}`;
  draft.tree = [loading, railNetwork, DEPOT_STUB_SECTION];
  draft.active = loading.id;
  draft.scheme = loading.scheme;
  draft.scenario = loading.scenario;
  const { simulation, wire } = await start(draft);
  const offer = wire("green_rail_bus");
  const seen = [];

  for (let tick = 0; tick <= 20; tick++) {
    const amount = busAmount(simulation, offer, PLATE);
    if (amount > 0) seen.push({ tick, amount });
    if (tick < 20) await simulation.step();
  }

  assert.equal(seen.length, 1);
  assert.ok(seen[0].amount > 0);
});

test("опрос станции разгрузки даёт однотиковый спрос на красной шине", async () => {
  const draft = JSON.parse(DRAFT_TEXT);
  const pulseTick = 8;
  const unloading = draft.tree.find(({ name }) => name === "UnloadingStation");
  const railNetwork = draft.tree.find(({ name }) => name === "RailNetwork");
  unloading.scheme += `\n${[TEST_CLOCK, PULSE_X_AT(pulseTick)].join("\n")}`;
  draft.tree = [unloading, railNetwork, DEPOT_STUB_SECTION];
  draft.active = unloading.id;
  draft.scheme = unloading.scheme;
  draft.scenario = unloading.scenario;
  const { simulation, wire } = await start(draft);
  const demand = wire("red_rail_bus");
  const seen = [];

  for (let tick = 0; tick <= 20; tick++) {
    const amount = busAmount(simulation, demand, ORE);
    if (amount > 0) seen.push({ tick, amount });
    if (tick < 20) await simulation.step();
  }

  assert.equal(seen.length, 1);
  assert.ok(seen[0].amount > 0);
});

async function runDepotDispatchTest(readyPosts) {
  const draft = JSON.parse(DRAFT_TEXT);
  const pollTick = 8;
  const dispatchTick = 16;
  const depot = draft.tree.find(({ name }) => name === "Depot");
  const railNetwork = draft.tree.find(({ name }) => name === "RailNetwork");
  const presenceLines = readyPosts
    .map((post) => `    Network.red_depot_presence_${post}.set(Signal.Signals.signal_T, this.tick >= 1 ? 1 : 0)`)
    .join("\n");
  depot.scenario.source = `${DEPOT_RESERVATIONS_STUB}

DepotTestPresence {
  main() {
${presenceLines}
  }
}
`;
  depot.scheme += `\n${[TEST_CLOCK, PULSE_Y_AT(pollTick), PULSE_A_ORE_AT(dispatchTick)].join("\n")}`;
  draft.tree = [depot, railNetwork];
  draft.active = depot.id;
  draft.scheme = depot.scheme;
  draft.scenario = depot.scenario;
  const { simulation, wire } = await start(draft);
  const bus = wire("green_rail_bus");
  const postCommands = Array.from({ length: 5 }, (_, index) => wire(`green_depot_${index}_commands`));
  const depotReplies = [];
  const commands = [];

  for (let tick = 0; tick <= dispatchTick + 6; tick++) {
    const addressCount = busAmount(simulation, bus, A);
    if (addressCount > 0 && busAmount(simulation, bus, ORE) === 0) {
      depotReplies.push({ tick, count: addressCount });
    }
    for (const [post, index] of postCommands.map((entry, postIndex) => [entry, postIndex])) {
      if (busAmount(simulation, post, ORE) === 1) commands.push({ tick, post: index });
    }
    if (tick < dispatchTick + 6) await simulation.step();
  }

  return { depotReplies, commands, expectedPost: Math.min(...readyPosts) };
}

test("опрос депо даёт однотиковый адрес при готовом посте", async () => {
  const { depotReplies } = await runDepotDispatchTest([1]);
  assert.equal(depotReplies.length, 1);
  assert.equal(depotReplies[0].count, 1);
});

for (const readyPosts of [
  [0],
  [0, 1],
  [1, 2],
  [2],
  [3],
  [4],
  [2, 4],
  [3, 4],
  [0, 1, 2, 3, 4],
]) {
  test(`адресная команда даёт один тик руды на посту ${readyPosts.join(",")}`, async () => {
    const { commands, expectedPost } = await runDepotDispatchTest(readyPosts);
    assert.equal(commands.length, 1, JSON.stringify(commands));
    assert.equal(commands[0].post, expectedPost);
    for (const post of readyPosts) {
      const oreTicks = commands.filter(({ post: station }) => station === post);
      assert.ok(oreTicks.length <= 1, `пост ${post}`);
    }
    for (const { post } of commands) {
      assert.ok(readyPosts.includes(post), `неожиданный пост ${post}`);
    }
  });
}