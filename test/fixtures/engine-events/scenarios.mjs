import { runTurnsBrowser } from "./event-turns-browser.mjs";
import { runEventRuntimeBrowser } from "./event-runtime-browser.mjs";
import { variantsFor as runtimeVariantsFor } from "./runtime-launch.mjs";
import { assertTurnsAllowlistClosure } from "./turns-allowlist.mjs";
import { K16_EXECUTION_PROFILE } from "./runtime-profile.mjs";
import { bindTurnsClient } from "./turns-remote-client.mjs";
import { TURNS_DEFAULT_CATALOG_PROFILE } from "./turns-catalog-profile.mjs";
import { TURNS_BROWSER_PROFILE } from "./turns-stand-profile.mjs";

const MODES = ["atomic", "cooperative"];
const ROUTES = ["direct", "worker"];
const PREFIX = "/factorio-ide";

function variantsFor(t, options) {
  const {
    route = null,
    mode = null,
    catalogProfile = TURNS_DEFAULT_CATALOG_PROFILE,
    scenario = "station",
    variant = "default",
    variants = [variant],
    nestedControl = false,
  } = options;
  const routes = route ? [route] : ROUTES;
  const modes = mode ? [mode] : MODES;
  const list = [];
  for (const r of routes) {
    for (const m of modes) {
      for (const name of variants) list.push({
        test: t.name,
        testName: t.name,
        route: r,
        mode: m,
        catalogProfile,
        browserProfile: TURNS_BROWSER_PROFILE,
        scenario,
        variant: name,
        nestedControl,
        prefix: PREFIX,
        executionProfile: K16_EXECUTION_PROFILE,
      });
    }
  }
  return list;
}

/**
 * @param {import("node:test").TestContext} t
 * @param {object} options
 * @param {(client: ReturnType<typeof bindTurnsClient>, variant: object, stand: object) => Promise<unknown>} exercise
 */
export async function runEventCase(t, options, exercise) {
  if (typeof exercise !== "function") {
    throw new Error("runEventCase требует exercise(client)");
  }
  assertTurnsAllowlistClosure();
  const variants = variantsFor(t, options);
  await runTurnsBrowser(t, variants, async (page, variant, stand) => {
    await page.evaluate(async (input) => {
      const { installPageHost } = await import("./event-turns-host.mjs");
      await installPageHost(input);
    }, variant);
    try {
      const client = bindTurnsClient(page);
      return await exercise(client, variant, stand);
    } finally {
      await page.evaluate(async () => {
        const { disposePageHost } = await import("./event-turns-host.mjs");
        await disposePageHost();
      });
    }
  });
}

export async function runEw01Control(t) {
  const variants = runtimeVariantsFor("EW-01", MODES, PREFIX);
  await runEventRuntimeBrowser(t, variants, async (page, setup, stand) => {
    const actual = await page.evaluate(async (input) => {
      const { run } = await import("./event-runtime-page.mjs");
      return run(input);
    }, setup);
    if (actual.testId !== "EW-01" || actual.kind !== setup.kind || !(actual.phases?.length >= 2)) {
      throw new Error("EW-01: неполный отчёт " + JSON.stringify(actual));
    }
    if (actual.isolated !== stand.isolated || actual.appOrigin !== stand.appOrigin ||
        !stand.starts.includes(stand.expectedGuest)) {
      throw new Error("EW-01: окружение не совпадает со стендом");
    }
    return actual;
  });
}

export { variantsFor, PREFIX, MODES, ROUTES };
