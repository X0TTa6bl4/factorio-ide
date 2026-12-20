#!/usr/bin/env node
/** Сравнение режима preload test:full и рабочего профиля (debounce 1000, Worker). */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { startServer } from "../../../../../dev/server.mjs";
import { fastAnalysisInitScript } from "../../../../../test/browser/fast-analysis-hooks.mjs";
import { draftStorageKey } from "../../../../../src/draft-store.js";
import { confirmAppDialogIfOpen } from "../../../../../test/browser/app-dialog-helpers.mjs";
import {
  collectRailPortEditEvidence,
  readWorkerProfile,
  waitForTopologyQuiet,
} from "./baseline-rail-worker-evidence.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../../..");
const RAIL_DRAFT = path.join(root, "data/examples/rail-stations-dispatcher.f-logic-draft.json");
const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

async function probe(profile) {
  const server = await startServer({ host: "127.0.0.1", port: 0 });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (profile === "test-preload") await context.addInitScript(fastAnalysisInitScript);
  const page = await context.newPage();
  if (profile === "production-ui") {
    const draftKey = draftStorageKey("/factorio-ide/pages/configure/");
    await page.addInitScript(({ key, body }) => {
      localStorage.setItem(key, body);
    }, { key: draftKey, body: readFileSync(RAIL_DRAFT, "utf8") });
  }
  await page.goto(`${origin}/factorio-ide/pages/configure/`);
  if (profile === "test-preload") {
    const draftText = readFileSync(RAIL_DRAFT, "utf8");
    await page.locator("[data-draft-file]").setInputFiles({
      name: "rail-stations-dispatcher.f-logic-draft.json",
      mimeType: "application/json",
      buffer: Buffer.from(draftText),
    });
    await confirmAppDialogIfOpen(page);
  }
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен", { timeout: 240_000 });
  if (profile === "production-ui") {
    await waitForTopologyQuiet(page, 240_000);
  }

  const result = profile === "production-ui"
    ? await collectRailPortEditEvidence(page)
    : { ...(await readWorkerProfile(page)) };
  if (profile === "production-ui" && result.ok === false) {
    throw new Error(result.reason ?? "rail port edit probe failed");
  }
  if (profile === "production-ui") {
    result.workerActive = result.workerCreated;
    result.hasTopologyPlanner = await page.evaluate(() => Boolean(document.__topologyPlanner?.current));
  }

  await browser.close();
  await new Promise((resolve) => server.close(resolve));
  return { profile, ...result };
}

const payload = {
  capturedAt: new Date().toISOString(),
  controlScenario: "import rail-stations-dispatcher + edit red_dispatcher_timer + inspectProject on configure",
  profiles: {
    "test-preload": await probe("test-preload"),
    "production-ui": await probe("production-ui"),
  },
  acceptance: {
    productionUi: "workerCreated=true, documentEdited, inspectProject revisionMatch, effectiveDebounceMs=1000",
    testPreload: "workerCreated=false, noWorkerFlag=true",
  },
  notes: [
    "test-preload соответствует playwright-test-setup.mjs + fast-analysis-hooks.mjs",
    "production-ui без fast hooks; debounce по умолчанию 1000 мс из pages/configure/page.js",
    "checkSection не используется; после правки порта фиксируется inspectProject Worker (request/response revision)",
  ],
};

writeFileSync(path.join(here, "worker-mode-probe.json"), `${JSON.stringify(payload, null, 2)}\n`);
console.log(JSON.stringify(payload, null, 2));