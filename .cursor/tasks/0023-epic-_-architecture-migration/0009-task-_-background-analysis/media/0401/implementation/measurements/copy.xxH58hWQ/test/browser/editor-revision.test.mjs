/** Браузер 0004: автозапуск, правка при pending, пауза, reset, back, неверная схема и замер perform/render. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { chooseSelect } from "./choose-select.mjs";
import { fastAnalysisInitScript } from "./fast-analysis-hooks.mjs";
import { constantsSource } from "../unit/editor/revision-profile.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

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

async function openConfigure() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(fastAnalysisInitScript);
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
    && document.querySelector("#toolbar")?.dataset.playback === "paused"
    && document.querySelector("#tick-value")?.textContent === "—");
  return { page, context, errors };
}

function durations(entries) {
  return entries.map((entry) => entry.duration);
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

test("автозапуск, пауза, шаг назад, сброс и правка во время шага", { timeout: 120_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    await chooseSelect(page, "speed", "10");
    await page.locator("#play").click();
    await page.waitForFunction(() => Number(document.querySelector("#tick-value")?.textContent) >= 1);
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused"
      && document.querySelector("#play")?.getAttribute("aria-pressed") === "false");
    const paused = await page.locator("#tick-value").textContent();
    await page.locator("#back").click();
    await page.waitForFunction((current) => document.querySelector("#tick-value")?.textContent !== current, paused);
    const text = await page.locator("#document").inputValue();
    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelector("#signal-panel")?.dataset.run === "none");
    assert.equal(await page.locator("#document").inputValue(), text);

    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.focus();
      document.querySelector("#play").click();
      area.value = area.value.replace("constant: 60", "constant: 1.5");
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "1.5" }));
    });
    await page.waitForFunction(() => document.querySelector("[data-code='invalid-constant']")
      && document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelector("#tick-value")?.dataset.current === "false"
      && document.querySelector("#signal-panel")?.getAttribute("data-run") === "none"
      && !document.querySelector("#live-signals [data-value]")
      && document.querySelector("#play")?.disabled === true
      && document.querySelector("#toolbar")?.dataset.playback !== "running"
      && document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("запуск схемы пишет perform и render", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    await chooseSelect(page, "speed", "10");
    const text = constantsSource(8);
    await page.evaluate((source) => {
      const area = document.querySelector("#document");
      area.value = source;
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: source }));
    }, text);
    await page.waitForFunction(() => document.querySelector("#play")?.disabled === false);
    await page.evaluate(() => performance.clearMeasures());
    await page.locator("#play").click();
    await page.waitForFunction(() => performance.getEntriesByName("fl-editor-perform").length >= 1
      && performance.getEntriesByName("fl-editor-render").length >= 1
      && document.querySelector("#toolbar")?.dataset.playback === "running");
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused"
      && Number(document.querySelector("#tick-value")?.textContent) >= 0);
    const measured = await page.evaluate(() => ({
      perform: performance.getEntriesByName("fl-editor-perform").length,
      render: performance.getEntriesByName("fl-editor-render").length,
    }));
    assert.ok(measured.perform >= 1);
    assert.ok(measured.render >= 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
