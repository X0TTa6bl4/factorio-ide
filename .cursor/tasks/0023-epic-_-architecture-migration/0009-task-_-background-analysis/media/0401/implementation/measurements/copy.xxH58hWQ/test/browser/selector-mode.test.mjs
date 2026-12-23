/** Браузер 0005: COUNT с комментарием SELECT запускается, форматируется и отменяется. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";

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
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
    && document.querySelector("#toolbar")?.dataset.playback === "paused");
  return { page, context, errors };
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

test("COUNT с комментарием SELECT запускается, форматируется и отменяется", { timeout: 120_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  const area = page.locator("#document");
  const source = `Selector({
  signal: Signal.Signals.signal_A,
  operation: Selector.Operation.COUNT
})`;
  try {
    await area.fill(source);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
      && document.querySelector("#play")?.disabled === false);
    await area.evaluate((node) => {
      const at = node.value.indexOf("operation");
      node.focus();
      node.setSelectionRange(at, at);
    });
    await area.pressSequentially("/* Selector.Operation.SELECT */ ");
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
      && document.querySelector("#play")?.disabled === false
      && !document.querySelector("[data-code='missing-field']"));
    const typed = await area.inputValue();
    assert.equal(typed.includes("/* Selector.Operation.SELECT */"), true);
    assert.equal(typed.includes("Selector.Operation.COUNT"), true);

    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent !== "—");
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused");

    await page.locator("#format").click();
    await page.waitForFunction((before) => document.querySelector("#document")?.value !== before, typed);
    const formatted = await area.inputValue();
    assert.equal(formatted.includes("/* Selector.Operation.SELECT */"), true);
    assert.equal(formatted.includes("Selector.Operation.COUNT"), true);
    assert.ok(formatted.indexOf("operation:") < formatted.indexOf("signal:"));
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
      && document.querySelector("#play")?.disabled === false);

    await page.locator("#undo").click();
    await page.waitForFunction((before) => document.querySelector("#document")?.value === before, typed);
    assert.equal(await area.inputValue(), typed);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
