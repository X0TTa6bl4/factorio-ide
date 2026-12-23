/** Сквозной прогон примера двух станций из редактора. */

import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import {
  STATION_WIRES,
  TWO_STATION_SOURCE,
  twoStationScheme,
} from "../../src/scenario-examples.js";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");
const media = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.cursor/tasks/_archive/0006-epic-_-event-scenarios-on-scheme/0005-task-_-two-stations-acceptance/media",
);
const W = STATION_WIRES;
const INPUTS = [W.inputC, W.inputT, W.readyA, W.readyB];
const OUTPUTS = [W.pulseA, W.edgeB, W.delayC, W.pickA, W.pickB];

let server;
let browser;
let port;

function track(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

async function openEditor(width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator("#document").waitFor();
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
  return { context, page, errors };
}

async function shot(page, name) {
  mkdirSync(media, { recursive: true });
  await page.screenshot({ path: path.join(media, name) });
}

async function channel(page, network, name) {
  const row = page.locator(`#live-signals .fl-live-signals__row[data-network="${network}"][data-channel="${name}"]`);
  if (await row.count() === 0) return 0;
  return Number(await row.first().getAttribute("data-value"));
}

async function oneStep(page) {
  const before = await page.locator("#tick-value").evaluate((node) => ({
    text: node.textContent,
    current: node.dataset.current,
  }));
  await page.locator("#step").click();
  try {
    await page.waitForFunction((prev) => {
      const node = document.querySelector("#tick-value");
      const value = node?.textContent ?? "";
      if (value === "—") return false;
      if (value !== prev.text) return true;
      return prev.current !== "true" && node?.dataset.current === "true";
    }, before, { timeout: 20000 });
  } catch (error) {
    const scheme = await page.locator("#document-state").textContent();
    const scenario = await page.locator("[data-event-status-line]").textContent();
    const detail = await page.locator("[data-event-diagnostic-list]").textContent();
    throw new Error(`Шаг с «${before.text}» не опубликован. ${scheme} ${scenario} ${detail}`, { cause: error });
  }
}

async function stepTo(page, tick) {
  for (let guard = 0; guard < 40; guard += 1) {
    const ready = await page.evaluate((target) => {
      const node = document.querySelector("#tick-value");
      return node?.textContent === String(target) && node.dataset.current === "true";
    }, tick);
    if (ready) return;
    await oneStep(page);
  }
  throw new Error(`Не дошли до границы ${tick}`);
}

async function bindWires(page) {
  await page.locator("#event-bindings-dialog").evaluate((node) => {
    if (!node.open) node.show();
  });
  const dialog = page.locator("#event-bindings-dialog");
  await dialog.waitFor();
  await dialog.getByRole("button", { name: "Читает из" }).click();
  for (const name of INPUTS) {
    await dialog.locator("[data-event-wire-search]").fill(name);
    await dialog.locator("label").filter({ hasText: name }).locator("input").check();
  }
  await dialog.getByRole("button", { name: "Пишет в" }).click();
  for (const name of OUTPUTS) {
    await dialog.locator("[data-event-wire-search]").fill(name);
    await dialog.locator("label").filter({ hasText: name }).locator("input").check();
  }
  await dialog.getByRole("button", { name: "Закрыть" }).click();
  await page.waitForFunction(() => document.querySelector("#event-bindings-dialog")?.open !== true);
}

async function loadExample(page, ready = "a") {
  await page.locator("[data-work-view='code']").click();
  await page.locator("#document").fill(twoStationScheme(ready));
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
  await page.locator("[data-work-view='events']").click();
  await page.locator("#event-source").waitFor();
  if (ready === "a") {
    await bindWires(page);
    await page.locator("#event-source").fill(TWO_STATION_SOURCE);
    await page.waitForFunction(() => document.querySelector("[data-event-edit-status]")?.textContent === "Код проверен");
  }
}

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  await server?.close();
});

test("редактор проводит расписание и сменяет станцию после сброса", { timeout: 180000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900);
  try {
    await loadExample(page, "a");
    await page.locator("#event-example-dialog").evaluate((node) => {
      if (!node.open) node.show();
    });
    const templates = await page.locator("#event-example-template [role='option']").allTextContents();
    assert.deepEqual(templates, [
      "Счётчик",
      "Импульс на тике 15",
      "B после появления C",
      "C через пять тиков после T",
    ]);
    await page.locator("#event-example-template .fl-selectbox__control").click();
    await page.locator("#event-example-template [role='option'][data-value='delay']").click();
    assert.match(await page.locator("[data-event-example-code]").innerText(), /green_5/);
    assert.match(await page.locator("[data-event-example-code]").innerText(), /red_7/);
    await page.locator("#event-example-template .fl-selectbox__control").click();
    await page.locator("#event-example-template [role='option'][data-value='edge']").click();
    assert.match(await page.locator("[data-event-example-code]").innerText(), /green_1/);
    assert.match(await page.locator("[data-event-example-code]").innerText(), /red_4/);
    await page.locator("#event-example-dialog").getByRole("button", { name: "Закрыть" }).click();

    await stepTo(page, 0);
    assert.equal(await channel(page, W.pickA, "signal-C"), 0);
    assert.equal(await channel(page, W.edgeB, "signal-B"), 0);
    await stepTo(page, 1);
    assert.equal(await channel(page, W.pickA, "signal-C"), 1);
    assert.equal(await channel(page, W.pickB, "signal-C"), 0);
    assert.equal(await channel(page, W.seenA, "signal-B"), 0);
    assert.equal(await channel(page, W.edgeB, "signal-B"), 1);
    await stepTo(page, 2);
    assert.equal(await channel(page, W.seenA, "signal-B"), 1);
    assert.equal(await channel(page, W.seenB, "signal-B"), 0);
    assert.equal(await channel(page, W.pickB, "signal-C"), 0);
    assert.equal(await channel(page, W.edgeB, "signal-B"), 0);
    const eventsText = await page.locator("#live-signals").innerText();
    assert.match(eventsText, /red_pick_a/);
    assert.match(eventsText, /signal-C/);
    assert.match(eventsText, /red_pick_b/);
    assert.equal(await page.locator("[data-signal-mode], [data-signal-mode-switch]").count(), 0);
    await page.locator("#signal-filter").fill("red_pick_a");
    await page.waitForFunction(() => document.querySelector("#live-signals .fl-live-signals__row[data-network='red_pick_a']")
      && document.querySelectorAll("#live-signals .fl-live-signals__row[data-network='red_pick_b']").length === 0);
    await page.locator("#signal-filter").fill("");
    await page.locator("[data-work-view='code']").click();
    await page.waitForFunction(() => document.querySelector("#live-signals .fl-live-signals__row[data-network='red_pick_a']"));
    assert.equal(await channel(page, W.pickA, "signal-C"), 1);
    assert.equal(await channel(page, W.seenA, "signal-B"), 1);
    await page.locator("[data-work-view='events']").click();
    await shot(page, "stations-1440.png");

    await stepTo(page, 14);
    assert.equal(await channel(page, W.pulseA, "signal-A"), 0);
    await stepTo(page, 15);
    assert.equal(await channel(page, W.pulseA, "signal-A"), 1);
    await stepTo(page, 16);
    assert.equal(await channel(page, W.pulseA, "signal-A"), 0);
    await stepTo(page, 24);
    assert.equal(await channel(page, W.delayC, "signal-C"), 0);
    assert.equal(await channel(page, W.inputT, "signal-T"), 1);
    await stepTo(page, 25);
    assert.equal(await channel(page, W.delayC, "signal-C"), 1);
    assert.equal(await channel(page, W.inputT, "signal-T"), 1);
    await shot(page, "stations-pulse-1440.png");
    await stepTo(page, 26);
    assert.equal(await channel(page, W.delayC, "signal-C"), 0);
    assert.equal(await channel(page, W.inputT, "signal-T"), 1);
    assert.equal(await channel(page, W.pickA, "signal-C"), 1);
    assert.equal(await channel(page, W.pickB, "signal-C"), 0);

    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelector("#signal-panel")?.dataset.run === "none");
    assert.equal(await channel(page, W.pickA, "signal-C"), 0);
    assert.equal(await channel(page, W.pulseA, "signal-A"), 0);
    assert.equal(await channel(page, W.delayC, "signal-C"), 0);
    await page.locator("[data-work-view='code']").click();
    await page.locator("#document").fill(twoStationScheme("b"));
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelector("#tick-value")?.dataset.current === "false"
      && document.querySelector("#signal-panel")?.dataset.run === "none");
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("[data-work-view='events']").click();
    await stepTo(page, 0);
    assert.equal(await channel(page, W.pickB, "signal-C"), 0);
    await stepTo(page, 1);
    assert.equal(await channel(page, W.pickB, "signal-C"), 1);
    assert.equal(await channel(page, W.pickA, "signal-C"), 0);
    await stepTo(page, 2);
    assert.equal(await channel(page, W.seenB, "signal-B"), 1);
    assert.equal(await channel(page, W.seenA, "signal-B"), 0);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("узкий экран показывает выбор станции в общем прогоне", { timeout: 120000 }, async () => {
  const { context, page, errors } = await openEditor(390, 700);
  try {
    await loadExample(page, "a");
    await stepTo(page, 2);
    assert.equal(await channel(page, W.pickA, "signal-C"), 1);
    assert.equal(await channel(page, W.pickB, "signal-C"), 0);
    assert.equal(await channel(page, W.seenA, "signal-B"), 1);
    assert.equal(await channel(page, W.seenB, "signal-B"), 0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
    assert.equal(overflow, true);
    await shot(page, "stations-390.png");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});
