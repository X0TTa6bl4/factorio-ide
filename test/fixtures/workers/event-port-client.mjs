import { check } from "./observe.mjs";
import { EXECUTION_PROFILE } from "./event-port-contract.mjs";

async function run({ setup, cell }) {
  const { mode, testId, prefix } = setup;
  check(crossOriginIsolated === (mode === "atomic") && Boolean(cell) === crossOriginIsolated,
    "режим SimulationWorker");
  if (cell) Atomics.add(cell, 0, 1);
  if (testId === "WE-00") {
    const { runControl } = await import("./event-port-control.mjs");
    return runControl(setup);
  }
  const { runScenario, probeBeforeEntry } = await import("./event-port-scenarios.mjs");
  if (setup.missing) return { missing: true, probe: await probeBeforeEntry(testId) };
  const { watchTimers } = await import("./event-port-port-log.mjs");
  const clock = watchTimers();
  const { createEventPort } = await import(prefix + "/src/application/event-port.js");
  check(typeof createEventPort === "function", "нет createEventPort");
  return runScenario(testId, { ...setup, createEventPort, clock, profile: EXECUTION_PROFILE });
}

self.addEventListener("message", ({ data }) => {
  run(data).then((value) => self.postMessage({ finished: true, value }),
    (error) => self.postMessage({ finished: true, error: error.stack }));
}, { once: true });
