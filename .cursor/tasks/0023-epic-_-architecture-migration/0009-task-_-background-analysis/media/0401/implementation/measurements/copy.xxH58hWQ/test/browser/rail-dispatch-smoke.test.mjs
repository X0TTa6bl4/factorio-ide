/** Smoke: загрузка черновика диспетчеризации и импульсы X/Y в Worker. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { confirmAppDialog } from "./app-dialog-helpers.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const DRAFT_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../data/examples/rail-stations-dispatcher.f-logic-draft.json",
);

let server;
let browser;
let port;

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("rail-stations-dispatcher в редакторе даёт импульсы X и Y на green_rail_bus", { timeout: 300_000 }, async () => {
  const draftText = readFileSync(DRAFT_PATH, "utf8");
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
    const fileInput = page.locator("[data-draft-file]");
    const importStarted = fileInput.setInputFiles({
      name: "rail-stations-dispatcher.f-logic-draft.json",
      mimeType: "application/json",
      buffer: Buffer.from(draftText),
    });
    await importStarted;
    if (await page.locator("[data-dialog-backdrop='true']").count() > 0) {
      await confirmAppDialog(page);
    }
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен", {
      timeout: 240_000,
    });
    const busRow = (channel) => page.locator(
      `#live-signals .fl-live-signals__row[data-network='green_rail_bus'][data-signal='${channel}'], `
      + `#live-signals .fl-live-signals__row[data-network='green_rail_bus'][data-channel='${channel}']`,
    );
    const seen = { x: false, y: false };
    for (let step = 0; step < 24; step++) {
      await page.waitForFunction(() => document.querySelector("#step")?.disabled === false);
      const beforeTick = await page.locator("#tick-value").textContent();
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false");
      await page.waitForFunction((prev) => {
        const node = document.querySelector("#tick-value");
        const text = node?.textContent ?? "";
        if (text === "—" || text === prev) return false;
        return node?.dataset.current === "true";
      }, beforeTick, { timeout: 120_000 });
      if (await busRow("signal-X").count() > 0) seen.x = true;
      if (await busRow("signal-Y").count() > 0) seen.y = true;
      if (seen.x && seen.y) break;
    }
    assert.equal(seen.x, true, "ожидался однотиковый импульс X на green_rail_bus");
    assert.equal(seen.y, true, "ожидался однотиковый импульс Y на green_rail_bus");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});