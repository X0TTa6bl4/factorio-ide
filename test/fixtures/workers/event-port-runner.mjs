import { EXECUTION_PROFILE } from "./event-port-contract.mjs";

export async function run(setup) {
  const { testId, prefix = "/factorio-ide", mediatorOrigin, appOrigin, mode } = setup;
  if (testId === "WE-00") {
    const { runControl } = await import("./event-port-control.mjs");
    return runControl({ mediatorOrigin, appOrigin, mode });
  }
  const entry = prefix + "/src/application/event-port.js";
  let createEventPort;
  try {
    const entryModule = await import(entry);
    createEventPort = entryModule.createEventPort;
  } catch {
    return { missing: true, entry, testId };
  }
  const { runScenario } = await import("./event-port-scenarios.mjs");
  return runScenario(testId, { createEventPort, mediatorOrigin, appOrigin, prefix, mode,
    profile: EXECUTION_PROFILE });
}