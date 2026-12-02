import { Circuit, Constant, Decider, EventCombinator, Signal, createWorkerExecutor } from "../../../src/index.js";
import { compileBoundSources } from "../../../src/event-script.js";
import { HoldPulse } from "./trace-devices.js";
import { Later } from "./promise-devices.js";
import { Spin } from "./spin-devices.js";

const A = Signal.Signals.signal_A;
const B = Signal.Signals.signal_B;
const C = Signal.Signals.signal_C;
const status = document.querySelector("#status");
const alive = document.querySelector("#alive");

function worker(scriptUrl, timeoutMs) {
  return createWorkerExecutor(new Worker(new URL("../../../src/event-worker.js", import.meta.url), { type: "module" }), {
    scriptUrl: new URL(scriptUrl, import.meta.url).href,
    timeoutMs,
  });
}

async function trace() {
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  circuit.add(new HoldPulse({
    red_output: red,
    run: { every_tick: false, input_changed: false },
  }));
  const simulation = await circuit.createSimulation({
    executor: await worker("./trace-devices.js", 1000),
  });
  const values = [simulation.read(red, A)];
  for (let step = 0; step < 3; step += 1) {
    await simulation.step();
    values.push(simulation.read(red, A));
  }
  return values.join(",");
}

async function promiseCase() {
  const circuit = new Circuit();
  circuit.add(new Later({}));
  const simulation = await circuit.createSimulation({
    executor: await worker("./promise-devices.js", 1000),
  });
  try {
    await simulation.step();
    return "no-async";
  } catch (error) {
    return error.code;
  }
}

async function spin() {
  const circuit = new Circuit();
  circuit.add(new Spin({}));
  const simulation = await circuit.createSimulation({
    executor: await worker("./spin-devices.js", 400),
  });
  try {
    await simulation.step();
    return "no-timeout";
  } catch (error) {
    alive.textContent = "alive";
    return `${error.code}:${simulation.tick}:${alive.textContent}`;
  }
}

async function shared() {
  const engineHref = new URL("../../../src/index.js", import.meta.url).href;
  const source = `export class Relay extends EventCombinator {
  main() {
    const value = this.readSignal(Signal.Signals.signal_A, { red: true, green: false });
    this.setOutput({ red: false, green: true, signals: [{ signal: Signal.Signals.signal_B, constant: value }] });
  }
}
`;
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const mid = circuit.network("green_1");
  const out = circuit.network("green_2");
  circuit.add(new Constant({ enabled: true, red_output: red, signals: [{ signal: A, constant: 4 }] }));
  const event = circuit.add(new EventCombinator({
    red_input: red,
    green_output: mid,
    run: { every_tick: true, input_changed: false },
  }));
  circuit.add(new Decider({
    green_input: mid,
    green_output: out,
    conditions: [{
      left_operand: { red: false, green: true, signal: B },
      right_operand: { constant: 0 },
      operation: Decider.Operation.GT,
    }],
    when_true: [{ signal: C, constant: 9 }],
  }));
  const compiled = compileBoundSources([{ id: circuit.deviceId(event), source }], engineHref);
  if (!compiled.ok) throw new Error(compiled.message);
  const scriptUrl = URL.createObjectURL(new Blob([compiled.moduleSource], { type: "text/javascript" }));
  try {
    const simulation = await circuit.createSimulation({
      executor: await worker(scriptUrl, 1000),
    });
    const values = [simulation.read(mid, B), simulation.read(out, C)];
    await simulation.step();
    values.push(simulation.read(mid, B), simulation.read(out, C));
    await simulation.step();
    values.push(simulation.read(out, C));
    return values.join(",");
  } finally {
    URL.revokeObjectURL(scriptUrl);
  }
}

try {
  const parts = [await trace(), await promiseCase(), await spin(), await shared()];
  status.textContent = parts.join("|");
} catch (error) {
  status.textContent = `fail:${error.name}:${error.message}`;
}
