import { mountHost } from "./event-turns-host.mjs";

/** Одноразовый прогон (legacy): host + runCase по testName. */
export async function run(setup) {
  const host = await mountHost(setup);
  try {
    if (setup.action === "e02") return await host.call("e02");
    const opened = await host.call("open");
    if (opened.unavailable) return opened;
    return await host.call("runCase", { name: setup.testName, variant: setup.variant });
  } finally {
    await host.dispose();
  }
}
