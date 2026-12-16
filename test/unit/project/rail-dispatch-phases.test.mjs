import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DISPATCHER_PHASES_SCHEME } from "../../../dev/dispatcher-phases-scheme.mjs";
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
const B = Signal.Signals.signal_B;
const D = Signal.Signals.signal_D;
const CLOCK = Signal.Signals.signal_clock;

const EMPTY_SCENARIO = {
  source: "",
  everyTick: true,
  inputChanged: false,
  stateText: "{}",
  timeoutMs: "1000",
};

const CYCLE_PERIOD = 60;
/** Окно выдачи: фазы 10/11/13 в схеме; в однотиковой модели чтение clock в Decider отстаёт на 1. */
const DISPATCH_EMIT_PHASES = new Set([10, 11, 12, 13, 14]);

function compileDispatcher(extraScheme = "", period = CYCLE_PERIOD) {
  const draft = JSON.parse(DRAFT_TEXT);
  const dispatcher = draft.tree.find(({ name }) => name === "Dispatcher");
  const railNetwork = draft.tree.find(({ name }) => name === "RailNetwork");
  const scheme = `${DISPATCHER_PHASES_SCHEME.replace(
    "signal: Signal.Signals.signal_P, constant: 60",
    `signal: Signal.Signals.signal_P, constant: ${period}`,
  )}\n${extraScheme}`;
  dispatcher.scheme = scheme;
  dispatcher.scenario = { ...EMPTY_SCENARIO };
  draft.tree = [dispatcher, railNetwork];
  draft.active = dispatcher.id;
  draft.scheme = scheme;
  draft.scenario = { ...EMPTY_SCENARIO };
  const compiled = compileProjectSections(draft);
  assert.equal(compiled.diagnostics.map(({ message }) => message).join("\n"), "");
  assert.equal(compiled.ok, true);
  return compiled;
}

function phaseGate(name, clockPhase, bus, signals) {
  const whenTrue = signals.map((entry) => `{ ${entry} }`).join(", ");
  const outputKey = bus === "green" ? "green_output: green_rail_bus" : "red_output: red_rail_bus";
  return `Decider DispatcherTest${name}(
  red_input: red_dispatcher_timer,
  ${outputKey},
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_clock },
    right_operand: { constant: ${clockPhase} },
    operation: Decider.Operation.EQ
  }],
  when_true: [${whenTrue}]
)`;
}

/** Импульсы спроса/предложения (rail-entity-interfaces), без уровней на шине в фазах выдачи. */
function matchedSupplyDemandPulse(oreQty, phases = [2, 3, 4, 5]) {
  const ore = `signal: Signal.Intermediate.iron_ore, constant: ${oreQty}`;
  return phases
    .flatMap((phase) => [
      phaseGate(`Supply${phase}`, phase, "green", [ore]),
      phaseGate(`Demand${phase}`, phase, "red", [ore]),
    ])
    .join("\n");
}

/** Однотиковые импульсы: спрос и предложение на разных фазах, без удержания на 2–4. */
function staggeredStationPulse(oreQty, demandPhase = 2, supplyPhase = 3) {
  const ore = `signal: Signal.Intermediate.iron_ore, constant: ${oreQty}`;
  return [
    phaseGate("DemandOnce", demandPhase, "red", [ore]),
    phaseGate("SupplyOnce", supplyPhase, "green", [ore]),
  ].join("\n");
}

function depotPulse(addrLabel, signalName, qty, phases = [4, 5]) {
  const ore = `signal: ${signalName}, constant: ${qty}`;
  return phases.map((phase) => phaseGate(`Depot${addrLabel}${phase}`, phase, "green", [ore])).join("\n");
}

const MATCHED_SUPPLY_DEMAND = matchedSupplyDemandPulse(3);
const DEPOTS_ABD = [
  depotPulse("A", "Signal.Signals.signal_A", 10),
  depotPulse("B", "Signal.Signals.signal_B", 3),
  depotPulse("D", "Signal.Signals.signal_D", 5),
].join("\n");

async function start(extraScheme = "", period = CYCLE_PERIOD) {
  const compiled = compileDispatcher(extraScheme, period);
  function wire(name) {
    const plan = compiled.plan.wires.find((entry) => entry.name === name);
    assert.ok(plan, name);
    return compiled.circuit.networks.find(({ id }) => id === plan.id);
  }
  return {
    simulation: await compiled.circuit.createSimulation(),
    wire,
  };
}

async function collectCycle({ simulation, wire }, until = CYCLE_PERIOD + 2) {
  const bus = wire("green_rail_bus");
  const timer = wire("red_dispatcher_timer");
  const polls = { x: [], y: [] };
  const commands = [];
  const seen = new Set();
  for (let tick = 1; tick <= until; tick++) {
    await simulation.step();
    const phase = simulation.read(timer, CLOCK);
    if (simulation.read(bus, X) > 0) polls.x.push({ tick, phase });
    if (simulation.read(bus, Y) > 0) polls.y.push({ tick, phase });
    if (DISPATCH_EMIT_PHASES.has(phase)) {
      for (const [addr, label] of [[A, "signal_A"], [B, "signal_B"], [D, "signal_D"]]) {
        const ore = simulation.read(bus, ORE) ?? 0;
        const address = simulation.read(bus, addr) ?? 0;
        const key = `${tick}:${label}`;
        if (ore === 1 && address === 1 && !seen.has(key)) {
          seen.add(key);
          commands.push({ tick, phase, addr: label });
        }
      }
    }
  }
  return { polls, commands };
}

test("схема фаз диспетчерской собирается", () => {
  compileDispatcher();
});

test("опросы X и Y на фазах 1 и 3 таймера", async () => {
  const period = 60;
  const compiled = compileDispatcher("", period);
  const simulation = await compiled.circuit.createSimulation();
  const timer = compiled.plan.wires.find((w) => w.name === "red_dispatcher_timer");
  const bus = compiled.plan.wires.find((w) => w.name === "green_rail_bus");
  const timerNet = compiled.circuit.networks.find((n) => n.id === timer.id);
  const busNet = compiled.circuit.networks.find((n) => n.id === bus.id);
  const xTicks = [];
  const yTicks = [];
  for (let tick = 0; tick <= period * 2 + 3; tick++) {
    const phase = simulation.read(timerNet, CLOCK);
    assert.equal(phase, (tick % period) + 1, `фаза на тике ${tick}`);
    if (simulation.read(busNet, X) > 0) xTicks.push(tick);
    if (simulation.read(busNet, Y) > 0) yTicks.push(tick);
    if (tick < period * 2 + 3) await simulation.step();
  }
  assert.deepEqual(xTicks, [1, period + 1, period * 2 + 1]);
  assert.deepEqual(yTicks, [3, period + 3, period * 2 + 3]);
});

test("без сопоставленного спроса команды не выдаются", async () => {
  const ctx = await start(DEPOTS_ABD);
  const { commands } = await collectCycle(ctx);
  assert.equal(commands.length, 0);
});

test("предложение без спроса не даёт заявок и команд", async () => {
  const supplyOnly = phaseGate("SupplyOnly", 2, "green", [
    "signal: Signal.Intermediate.iron_ore, constant: 3",
  ]);
  const ctx = await start(`${supplyOnly}\n${DEPOTS_ABD}`);
  const { commands } = await collectCycle(ctx);
  assert.equal(commands.length, 0);
});

test("без готовых депо команды не выдаются", async () => {
  const ctx = await start(MATCHED_SUPPLY_DEMAND);
  const { commands } = await collectCycle(ctx);
  assert.equal(commands.length, 0);
});


test("однотиковый спрос и предложение дают заявку после сопоставления", async () => {
  const ctx = await start(matchedSupplyDemandPulse(1, [2, 3]));
  const orders = ctx.wire("red_dispatcher_orders");
  const timer = ctx.wire("red_dispatcher_timer");
  let captured = 0;
  for (let tick = 1; tick <= 12; tick++) {
    await ctx.simulation.step();
    const phase = ctx.simulation.read(timer, CLOCK);
    if (phase >= 6 && phase <= 12) captured = Math.max(captured, ctx.simulation.read(orders, ORE) ?? 0);
  }
  assert.ok(captured >= 1);
});

test("одна заявка и одно депо дают одну команду на A", async () => {
  const oneOre = [matchedSupplyDemandPulse(1), depotPulse("A", "Signal.Signals.signal_A", 1)].join("\n");
  const ctx = await start(oneOre);
  const { commands } = await collectCycle(ctx);
  const firstCycle = commands.filter(({ tick }) => tick <= CYCLE_PERIOD);
  assert.equal(firstCycle.length, 1);
  assert.equal(firstCycle[0].addr, "signal_A");
});

test("три заявки и депо A,B,D дают три команды за цикл", async () => {
  const ctx = await start(`${MATCHED_SUPPLY_DEMAND}\n${DEPOTS_ABD}`);
  const { commands } = await collectCycle(ctx, CYCLE_PERIOD * 2);
  const byAddr = new Map();
  for (const entry of commands) {
    if (entry.tick <= CYCLE_PERIOD && entry.phase >= 10 && entry.phase <= 14) byAddr.set(entry.addr, entry);
  }
  const firstCycle = commands.filter(({ tick }) => tick <= CYCLE_PERIOD);
  assert.equal(firstCycle.length, 3);
  const addrs = new Set(firstCycle.map((e) => e.addr));
  assert.deepEqual([...addrs].sort(), ["signal_A", "signal_B", "signal_D"]);
});

test("избыток заявок ограничивает одной командой на адрес за цикл", async () => {
  const manyOre = `${matchedSupplyDemandPulse(8)}\n${DEPOTS_ABD}`;
  const ctx = await start(manyOre);
  const { commands } = await collectCycle(ctx, CYCLE_PERIOD * 2);
  const perAddr = new Map();
  for (const entry of commands) {
    if (entry.tick <= CYCLE_PERIOD * 2) {
      perAddr.set(entry.addr, (perAddr.get(entry.addr) ?? 0) + 1);
    }
  }
  assert.ok((perAddr.get("signal_A") ?? 0) >= 1);
  for (const count of perAddr.values()) assert.ok(count <= 2);
  assert.ok((perAddr.get("signal_A") ?? 0) <= 2);
});

test("память заявок очищается на фазе 14 перед новым циклом", async () => {
  const ctx = await start(`${MATCHED_SUPPLY_DEMAND}\n${DEPOTS_ABD}`);
  const orders = ctx.wire("red_dispatcher_orders");
  const depots = ctx.wire("red_dispatcher_depots");
  const spent = ctx.wire("red_dispatcher_spent");
  const timer = ctx.wire("red_dispatcher_timer");
  let snapshot = null;
  for (let tick = 1; tick <= CYCLE_PERIOD + 5; tick++) {
    await ctx.simulation.step();
    const phase = ctx.simulation.read(timer, CLOCK);
    if (phase === 14 && tick <= CYCLE_PERIOD + 1) {
      snapshot = {
        orders: ctx.simulation.read(orders, ORE) ?? 0,
        depotA: ctx.simulation.read(depots, A) ?? 0,
        spentA: ctx.simulation.read(spent, A) ?? 0,
      };
    }
    if (phase === 15 && tick <= CYCLE_PERIOD + 1) {
      assert.equal(ctx.simulation.read(orders, ORE) ?? 0, 0);
      assert.equal(ctx.simulation.read(depots, A) ?? 0, 0);
      assert.equal(ctx.simulation.read(depots, B) ?? 0, 0);
      assert.equal(ctx.simulation.read(depots, D) ?? 0, 0);
      assert.equal(ctx.simulation.read(spent, A) ?? 0, 0);
      assert.equal(ctx.simulation.read(spent, B) ?? 0, 0);
    }
  }
  assert.ok(snapshot);
});

test("только B: одна команда на B без A", async () => {
  const scheme = `${matchedSupplyDemandPulse(1, [2, 3])}\n${depotPulse("B", "Signal.Signals.signal_B", 1)}`;
  const ctx = await start(scheme);
  const { commands } = await collectCycle(ctx);
  const first = commands.filter(({ tick }) => tick <= CYCLE_PERIOD);
  assert.equal(first.length, 1);
  assert.equal(first[0].addr, "signal_B");
});

test("только D: одна команда на D", async () => {
  const scheme = `${matchedSupplyDemandPulse(1, [2, 3])}\n${depotPulse("D", "Signal.Signals.signal_D", 1)}`;
  const ctx = await start(scheme);
  const { commands } = await collectCycle(ctx);
  const first = commands.filter(({ tick }) => tick <= CYCLE_PERIOD);
  assert.equal(first.length, 1);
  assert.equal(first[0].addr, "signal_D");
});

test("B и D без депо A дают две команды", async () => {
  const scheme = `${matchedSupplyDemandPulse(2, [2, 3])}\n${depotPulse("B", "Signal.Signals.signal_B", 1)}\n${depotPulse("D", "Signal.Signals.signal_D", 1)}`;
  const ctx = await start(scheme);
  const { commands } = await collectCycle(ctx);
  const first = commands.filter(({ tick }) => tick <= CYCLE_PERIOD);
  assert.equal(first.length, 2);
  assert.deepEqual([...new Set(first.map((e) => e.addr))].sort(), ["signal_B", "signal_D"]);
});

test("A=1 B=1 D=1 даёт три команды за цикл", async () => {
  const scheme = `${matchedSupplyDemandPulse(3, [2, 3])}\n${depotPulse("A", "Signal.Signals.signal_A", 1)}\n${depotPulse("B", "Signal.Signals.signal_B", 1)}\n${depotPulse("D", "Signal.Signals.signal_D", 1)}`;
  const ctx = await start(scheme);
  const { commands } = await collectCycle(ctx);
  const first = commands.filter(({ tick }) => tick <= CYCLE_PERIOD);
  assert.equal(first.length, 3);
});