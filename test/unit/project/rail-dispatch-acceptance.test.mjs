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

const ORE = Signal.Intermediate.iron_ore;
const X = Signal.Signals.signal_X;
const Y = Signal.Signals.signal_Y;
const A = Signal.Signals.signal_A;
const CLOCK = Signal.Signals.signal_clock;

const CYCLE_PERIOD = 60;

function acceptanceDepotScenario({ muteFromTick = null } = {}) {
  const muteActive = muteFromTick == null ? "false" : `this.nextTick >= ${muteFromTick}`;
  return `RailReservations {
  public counts = { LoadingStationIronOre: 0, UnloadingStation: 0 }
  init() {
    this.counts = { LoadingStationIronOre: 0, UnloadingStation: 0 }
  }
  main() {}
}

AcceptanceDepotPresence {
  main() {
    if (${muteActive}) {
      for (let post = 0; post <= 4; post += 1) {
        Network["red_depot_presence_" + post].set(Signal.Signals.signal_T, 0);
      }
      return;
    }
    for (let post = 0; post <= 4; post += 1) {
      Network["red_depot_presence_" + post].set(Signal.Signals.signal_T, 1);
    }
  }
}
`;
}

/** В черновике два раздела погрузки делят имена `green_loading_*`; для сквозного прогона — руда на погрузке и разгрузке. */
function trimLoadingConflict(snapshot) {
  snapshot.tree = snapshot.tree.filter(({ name }) => name !== "LoadingStation");
  const depot = snapshot.tree.find(({ name }) => name === "Depot");
  depot.scenario.source = depot.scenario.source.replace(
    "            LoadingStation.StationSim,\n",
    "",
  );
}

function warmStationPollSnapshots(snapshot) {
  const addWarm = (section, inventoryWire, slotsWire) => {
    section.scheme += `

Constant AcceptanceWarmInventory(
  green_output: ${inventoryWire},
  enabled: true,
  signals: [{ signal: Signal.Intermediate.iron_ore, constant: 12000 }]
)
Constant AcceptanceWarmSlots(
  green_output: ${slotsWire},
  enabled: true,
  signals: [{ signal: Signal.Signals.signal_L, constant: 2 }]
)`;
  };
  addWarm(
    snapshot.tree.find(({ name }) => name === "LoadingStationIronOre"),
    "green_loading_inventory",
    "green_loading_stop_commands",
  );
  addWarm(
    snapshot.tree.find(({ name }) => name === "UnloadingStation"),
    "green_unloading_inventory",
    "green_unloading_stop_commands",
  );
}

function prepareSnapshot(options = {}) {
  const decoded = decodeDraftFile(DRAFT_TEXT);
  assert.equal(decoded.ok, true);
  const snapshot = decoded.snapshot;
  trimLoadingConflict(snapshot);
  warmStationPollSnapshots(snapshot);
  const depot = snapshot.tree.find(({ name }) => name === "Depot");
  depot.scenario.source = acceptanceDepotScenario({ muteFromTick: options.busyDepotFromTick ?? null });
  if (options.staleDemandConstant) {
    const dispatcher = snapshot.tree.find(({ name }) => name === "Dispatcher");
    const stale = `Constant AcceptanceStaleDemand(
  red_output: red_rail_bus,
  enabled: true,
  signals: [{ signal: Signal.Intermediate.iron_ore, constant: 9 }]
)`;
    dispatcher.scheme += `\n${stale}`;
    if (snapshot.active === dispatcher.id) snapshot.scheme += `\n${stale}`;
  }
  return snapshot;
}

function compileSnapshot(snapshot) {
  const compiled = compileProjectSections(snapshot);
  assert.equal(
    compiled.diagnostics.map(({ message }) => message).join("\n"),
    "",
    compiled.diagnostics.map(({ message }) => message).join("\n"),
  );
  assert.equal(compiled.ok, true);
  return compiled;
}

async function start(snapshot) {
  const compiled = compileSnapshot(snapshot);
  function wire(name) {
    const plan = compiled.plan.wires.find((entry) => entry.name === name);
    assert.ok(plan, name);
    return compiled.circuit.networks.find(({ id }) => id === plan.id);
  }
  const simulation = await compiled.circuit.createSimulation();
  for (let tick = 0; tick < CYCLE_PERIOD; tick++) {
    await simulation.step();
  }
  return {
    simulation,
    wire,
    dispatcher: snapshot.tree.find(({ name }) => name === "Dispatcher"),
    tickAtWarmupEnd: CYCLE_PERIOD,
  };
}

function busAmount(simulation, bus, signal) {
  const value = simulation.read(bus, signal);
  return value === undefined ? 0 : value;
}

function inWindow(tick, start, end) {
  return tick >= start && tick <= end;
}

function assertExactlyOneTick(events, label) {
  const ticks = [...new Set(events.map(({ tick }) => tick))];
  assert.equal(ticks.length, 1, `${label}: ${JSON.stringify(events)}`);
}

async function observeProtocol(simulation, wire, untilTick) {
  const greenBus = wire("green_rail_bus");
  const redBus = wire("red_rail_bus");
  const timer = wire("red_dispatcher_timer");
  const depotCommands = Array.from({ length: 5 }, (_, index) => wire(`green_depot_${index}_commands`));

  const polls = { x: [], y: [] };
  const stationReplies = { demandOre: [], supplyOre: [] };
  const depotReplies = [];
  const busCommands = [];
  const postCommands = [];

  let tick = CYCLE_PERIOD;
  while (tick < untilTick) {
    await simulation.step();
    tick += 1;
    const phase = simulation.read(timer, CLOCK);

    if (busAmount(simulation, greenBus, X) > 0) polls.x.push({ tick, phase });
    if (busAmount(simulation, greenBus, Y) > 0) polls.y.push({ tick, phase });

    const oreDemand = busAmount(simulation, redBus, ORE);
    const oreSupply = busAmount(simulation, greenBus, ORE);
    const addressOnBus = busAmount(simulation, greenBus, A);
    if (oreDemand > 0) stationReplies.demandOre.push({ tick, amount: oreDemand });
    if (oreSupply > 0 && addressOnBus === 0) {
      stationReplies.supplyOre.push({ tick, amount: oreSupply });
    }

    const depotAddress = busAmount(simulation, greenBus, A);
    const oreOnGreen = busAmount(simulation, greenBus, ORE);
    if (depotAddress > 0 && oreOnGreen === 0) {
      depotReplies.push({ tick, count: depotAddress });
    }

    {
      const address = busAmount(simulation, greenBus, A);
      const ore = busAmount(simulation, greenBus, ORE);
      if (address === 1 && ore === 1) busCommands.push({ tick, phase });
    }

    for (const [post, commands] of depotCommands.entries()) {
      if (busAmount(simulation, commands, ORE) === 1) {
        postCommands.push({ tick, post });
      }
    }
  }

  return { polls, stationReplies, depotReplies, busCommands, postCommands };
}

const cycle1Start = CYCLE_PERIOD + 1;
const cycle1End = CYCLE_PERIOD * 2;
const cycle2Start = CYCLE_PERIOD * 2 + 1;
const cycle2End = CYCLE_PERIOD * 3;

test("decodeDraftFile: диспетчерская без исполняемого сценария", () => {
  const dispatcher = prepareSnapshot().tree.find(({ name }) => name === "Dispatcher");
  assert.equal(dispatcher.scenario.source.trim(), "");
  assert.match(dispatcher.scheme, /Decider DispatcherPulseX/);
  assert.doesNotMatch(dispatcher.scenario.source, /Dispatch/);
});

test("сквозной цикл: штатные X=1 Y=3, однотиковые ответы, команда A+руда на шине", async () => {
  const snapshot = prepareSnapshot();
  const { simulation, wire } = await start(snapshot);
  const trace = await observeProtocol(simulation, wire, cycle1End + 5);

  const pollsX = trace.polls.x.filter(({ tick }) => inWindow(tick, cycle1Start, cycle1End));
  const pollsY = trace.polls.y.filter(({ tick }) => inWindow(tick, cycle1Start, cycle1End));
  assert.deepEqual(
    pollsX.map(({ tick }) => tick),
    [cycle1Start],
    JSON.stringify(pollsX),
  );
  assert.deepEqual(
    pollsY.map(({ tick }) => tick),
    [cycle1Start + 2],
    JSON.stringify(pollsY),
  );

  const demandOre = trace.stationReplies.demandOre.filter(({ tick }) => inWindow(tick, cycle1Start, cycle1End));
  const supplyOre = trace.stationReplies.supplyOre.filter(({ tick }) => inWindow(tick, cycle1Start, cycle1End));
  assertExactlyOneTick(demandOre, "спрос руды");
  assertExactlyOneTick(supplyOre, "предложение руды");
  assert.ok(demandOre[0].tick > pollsX[0].tick);
  assert.ok(supplyOre[0].tick > pollsX[0].tick);

  const depotOnY = trace.depotReplies.filter(
    ({ tick }) => inWindow(tick, cycle1Start, cycle1End) && tick >= pollsY[0].tick,
  );
  assertExactlyOneTick(depotOnY, "ответ депо на Y");

  const cycleCommands = trace.busCommands.filter(({ tick }) => inWindow(tick, cycle1Start, cycle1End));
  assertExactlyOneTick(cycleCommands, "команда A+руда на шине");
  assert.ok(cycleCommands[0].tick > pollsY[0].tick);
});

test("молчащее депо с tick 1: нет ответа и команд в одном цикле", async () => {
  const mutedSnapshot = prepareSnapshot({ busyDepotFromTick: 1 });
  const mutedRun = await start(mutedSnapshot);
  const mutedTrace = await observeProtocol(mutedRun.simulation, mutedRun.wire, cycle1End + 5);

  const mutedCommands = mutedTrace.busCommands.filter(({ tick }) => inWindow(tick, cycle1Start, cycle1End));
  const mutedDepotReplies = mutedTrace.depotReplies.filter(({ tick }) => inWindow(tick, cycle1Start, cycle1End));
  const mutedPosts = mutedTrace.postCommands.filter(({ tick }) => inWindow(tick, cycle1Start, cycle1End));
  assert.equal(mutedCommands.length, 0, JSON.stringify(mutedCommands));
  assert.equal(mutedDepotReplies.length, 0, JSON.stringify(mutedDepotReplies));
  assert.equal(mutedPosts.length, 0, JSON.stringify(mutedPosts));
});

test("два цикла подряд: команда в первом, без команды по старым ответам во втором", async () => {
  const snapshot = prepareSnapshot({ busyDepotFromTick: cycle2Start });
  const { simulation, wire } = await start(snapshot);
  const trace = await observeProtocol(simulation, wire, cycle2End + 10);

  const cycle1Commands = trace.busCommands.filter(({ tick }) => inWindow(tick, cycle1Start, cycle1End));
  assertExactlyOneTick(cycle1Commands, "команда в цикле 1");

  const pollsX2 = trace.polls.x.filter(({ tick }) => inWindow(tick, cycle2Start, cycle2End));
  const pollsY2 = trace.polls.y.filter(({ tick }) => inWindow(tick, cycle2Start, cycle2End));
  assert.deepEqual(
    pollsX2.map(({ tick }) => tick),
    [cycle2Start],
    JSON.stringify(pollsX2),
  );
  assert.deepEqual(
    pollsY2.map(({ tick }) => tick),
    [cycle2Start + 2],
    JSON.stringify(pollsY2),
  );

  const demandOre2 = trace.stationReplies.demandOre.filter(({ tick }) => inWindow(tick, cycle2Start, cycle2End));
  const supplyOre2 = trace.stationReplies.supplyOre.filter(({ tick }) => inWindow(tick, cycle2Start, cycle2End));
  assertExactlyOneTick(demandOre2, "спрос руды цикл 2");
  assertExactlyOneTick(supplyOre2, "предложение руды цикл 2");
  assert.ok(demandOre2[0].tick > pollsX2[0].tick);
  assert.ok(supplyOre2[0].tick > pollsX2[0].tick);

  const depotOnY2 = trace.depotReplies.filter(
    ({ tick }) => inWindow(tick, cycle2Start, cycle2End) && tick >= pollsY2[0].tick,
  );
  assert.equal(depotOnY2.length, 0, JSON.stringify(depotOnY2));

  const cycle2Commands = trace.busCommands.filter(({ tick }) => inWindow(tick, cycle2Start, cycle2End));
  assert.equal(cycle2Commands.length, 0, JSON.stringify(cycle2Commands));

  const mutedPosts2 = trace.postCommands.filter(({ tick }) => inWindow(tick, cycle2Start, cycle2End));
  assert.equal(mutedPosts2.length, 0, JSON.stringify(mutedPosts2));

  const probeTick = cycle2Start + 9;
  assert.ok(
    !trace.busCommands.some(({ tick }) => tick === probeTick),
    `команда на шине в тик ${probeTick}`,
  );
});

test("уровень спроса без свежего цикла не даёт выдачи после wipe", async () => {
  const snapshot = prepareSnapshot({ staleDemandConstant: true });
  const { simulation, wire } = await start(snapshot);
  const wipePhaseTick = cycle1Start + 13;
  const trace = await observeProtocol(simulation, wire, cycle1Start + 20);

  const commandsAfterWipe = trace.busCommands.filter(
    ({ tick }) => tick >= wipePhaseTick && tick <= cycle1End,
  );
  assert.equal(commandsAfterWipe.length, 0, JSON.stringify(commandsAfterWipe));
});