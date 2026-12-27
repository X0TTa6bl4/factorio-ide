import { check } from "../workers/observe.mjs";
import { runScenario } from "./event-runtime-scenarios.mjs";
import { createEventPort } from "../../../src/application/event-port.js";

async function run({ setup, cell }) {
  check(crossOriginIsolated === (setup.mode === "atomic") && Boolean(cell) === crossOriginIsolated,
    "режим SimulationWorker");
  check(/\[native code\]/.test(String(self.setTimeout)), "таймер Simulation");
  if (cell) Atomics.add(cell, 0, 1);
  return runScenario({ ...setup, createEventPort });
}

self.addEventListener("message", ({ data }) => {
  run(data).then((value) => self.postMessage({ finished: true, value }),
    (error) => self.postMessage({ finished: true, error: error.stack }));
}, { once: true });
