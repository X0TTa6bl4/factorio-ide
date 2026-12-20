/** Сквозной Worker: рейс сухого поезда с погрузкой и разгрузкой руды. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { confirmAppDialog } from "./app-dialog-helpers.mjs";
import { chooseSelect } from "./choose-select.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const DRAFT_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../data/examples/rail-stations-dispatcher.f-logic-draft.json",
);

const FULL_LOAD = 8000;
const TRIP_TICK = 349;

let server;
let browser;
let port;

function trimLoadingPlateConflict(snapshot) {
  snapshot.tree = snapshot.tree.filter(({ name }) => name !== "LoadingStation");
  const depot = snapshot.tree.find(({ name }) => name === "Depot");
  depot.scenario.source = depot.scenario.source.replace(
    "            LoadingStation.StationSim,\n",
    "",
  );
}

async function openSection(page, name) {
  await page.getByRole("button", { name, exact: true }).click();
  await page.waitForFunction(
    (expected) => document.querySelector("[data-section-name]")?.textContent === expected,
    name,
  );
}

async function pauseRun(page) {
  await page.waitForFunction(() => document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false");
}

async function oneStep(page) {
  const before = await page.locator("#tick-value").evaluate((node) => ({
    text: node.textContent,
    current: node.dataset.current,
  }));
  await page.locator("#step").click();
  await page.waitForFunction(
    (prev) => {
      const node = document.querySelector("#tick-value");
      const value = node?.textContent ?? "";
      if (value === "—") return false;
      if (value !== prev.text) return true;
      return prev.current !== "true" && node?.dataset.current === "true";
    },
    before,
    { timeout: 120_000 },
  );
  await pauseRun(page);
}

async function localItem(page, network, item) {
  const row = page.locator(
    `#live-signals .fl-live-signals__row[data-scope="local"][data-network="${network}"][data-type="item"][data-channel="${item}"]`,
  );
  if (await row.count() === 0) return 0;
  return Number(await row.first().getAttribute("data-value"));
}

async function waitItem(page, network, item, min) {
  await page.waitForFunction(
    ({ net, channel, floor }) => {
      const row = document.querySelector(
        `#live-signals .fl-live-signals__row[data-scope="local"][data-network="${net}"][data-type="item"][data-channel="${channel}"]`,
      );
      return row && Number(row.dataset.value) >= floor;
    },
    { net: network, channel: item, floor: min },
    { timeout: 120_000 },
  );
}

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test(
  "rail-stations-dispatcher: TrainZero загружает и разгружает партию железной руды",
  { timeout: 300_000 },
  async () => {
    const draft = JSON.parse(readFileSync(DRAFT_PATH, "utf8"));
    trimLoadingPlateConflict(draft);

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    try {
      await context.addInitScript((key) => {
        localStorage.removeItem(key);
      }, draftStorageKey("/pages/configure/"));
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(error.message));

      await page.goto(`http://127.0.0.1:${port}/pages/configure/`);
      await page.locator("#document").waitFor();
      await page.locator("[data-draft-file]").setInputFiles({
        name: "rail-stations-dispatcher.f-logic-draft.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(draft)),
      });
      if (await page.locator("[data-dialog-backdrop='true']").count() > 0) {
        await confirmAppDialog(page);
      }
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен", {
        timeout: 240_000,
      });

      for (let warm = 0; warm < 12; warm += 1) {
        const tick = Number(await page.locator("#tick-value").textContent());
        if (Number.isFinite(tick) && tick >= 1) break;
        await oneStep(page);
      }
      await page.waitForFunction(() => Number(document.querySelector("#tick-value")?.textContent) >= 1);

      await openSection(page, "UnloadingStation");
      await waitItem(page, "green_unloading_inventory", "iron-ore", 12_000);
      const unloadBaseline = await localItem(page, "green_unloading_inventory", "iron-ore");

      await openSection(page, "LoadingStationIronOre");
      await waitItem(page, "green_loading_inventory", "iron-ore", 32_000);
      const loadingBaseline = await localItem(page, "green_loading_inventory", "iron-ore");

      await chooseSelect(page, "speed", "10");
      await page.locator("#play").click();
      await page.waitForFunction(
        (target) => Number(document.querySelector("#tick-value")?.textContent) >= target,
        TRIP_TICK,
        { timeout: 180_000 },
      );
      await page.locator("#play").click();
      await pauseRun(page);

      await openSection(page, "LoadingStationIronOre");
      const loadingNow = await localItem(page, "green_loading_inventory", "iron-ore");
      assert.ok(
        loadingBaseline - loadingNow >= FULL_LOAD,
        `погрузка: было ${loadingBaseline}, стало ${loadingNow}`,
      );

      await openSection(page, "UnloadingStation");
      const unloadNow = await localItem(page, "green_unloading_inventory", "iron-ore");
      assert.ok(
        unloadNow - unloadBaseline >= FULL_LOAD,
        `разгрузка: было ${unloadBaseline}, стало ${unloadNow}`,
      );

      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  },
);