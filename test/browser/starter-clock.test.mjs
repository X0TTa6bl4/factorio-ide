/** Стартовая «Main»: таймер, пустой новый раздел и сохранённый исходник. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { pristineScenario } from "../../pages/event/defaults.js";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

let server;
let browser;
let port;

const SAVED = "Constant({ enabled: true, red_output: red_kept, signals: [{ signal: Signal.Signals.signal_A, constant: 4 }] })";

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

function url(pathname) {
  return `http://127.0.0.1:${port}${pathname}`;
}

async function openFresh() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url("/"));
  await page.locator("#document").waitFor();
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
  return { context, page, errors };
}

async function clockValue(page) {
  const row = page.locator("#live-signals tr[data-network='red_1'][data-channel='signal-clock']");
  if (await row.count() !== 1) return null;
  return row.getAttribute("data-value");
}

async function stepTo(page, expected) {
  for (let guard = 0; guard < 80; guard += 1) {
    if (await clockValue(page) === expected) return;
    const tick = await page.locator("#tick-value").textContent();
    await page.locator("#step").click();
    await page.waitForFunction((previous) => {
      const node = document.querySelector("#tick-value");
      return node && node.textContent !== previous && node.textContent !== "—";
    }, tick);
  }
  throw new Error(`red_1 не дошёл до ${expected}`);
}

test("первый вход показывает таймер, новый раздел пуст, сохранённый исходник остаётся", { timeout: 180_000 }, async () => {
  const fresh = await openFresh();
  try {
    assert.equal(await fresh.page.locator("[data-section-name]").innerText(), "Main");
    const source = await fresh.page.locator("#document").inputValue();
    assert.match(source, /Constant\(\{/);
    assert.match(source, /Decider\(\{/);
    assert.match(source, /Signal\.Signals\.signal_clock/);
    assert.match(source, /red_output: red_1/);
    assert.doesNotMatch(source, /Arithmetic|Selector|EventCombinator/);
    assert.match(await fresh.page.locator("#event-source").inputValue(), /^Block \{\n  before\(\) \{\n  \}\n\n  after\(\) \{\n  \}\n\}\n/);

    await stepTo(fresh.page, "60");
    await fresh.page.locator("#step").click();
    await fresh.page.waitForFunction(() => document.querySelector("#live-signals tr[data-network='red_1'][data-channel='signal-clock']")?.dataset.value === "61");
    await fresh.page.locator("#step").click();
    await fresh.page.waitForFunction(() => document.querySelector("#live-signals tr[data-network='red_1'][data-channel='signal-clock']")?.dataset.value === "1");

    await fresh.page.locator("[data-tree-root='section']").click();
    const dialog = fresh.page.locator("#tree-name-dialog");
    await dialog.waitFor({ state: "visible" });
    await dialog.locator("#tree-name-input").fill("Workshop");
    await dialog.locator("button[value='ok']").click();
    await dialog.waitFor({ state: "hidden" });
    await fresh.page.locator(".fl-tree-node__name", { hasText: "Workshop" }).click();
    assert.equal(await fresh.page.locator("[data-section-name]").innerText(), "Workshop");
    assert.equal(await fresh.page.locator("#document").inputValue(), "");
    await fresh.page.locator(".fl-tree-node__name", { hasText: "Main" }).click();
    assert.match(await fresh.page.locator("#document").inputValue(), /signal_clock/);
    assert.deepEqual(fresh.errors, []);
  } finally {
    await fresh.context.close();
  }

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(({ key, raw }) => {
    localStorage.setItem(key, raw);
  }, {
    key: draftStorageKey("/"),
    raw: JSON.stringify({
      version: 1,
      revision: 3,
      scheme: SAVED,
      scenario: pristineScenario(),
    }),
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(url("/"));
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), SAVED);
    assert.equal((await page.locator("#document").inputValue()).includes("signal_clock"), false);
    assert.equal(await page.locator("[data-section-name]").innerText(), "Main");
    await page.reload();
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), SAVED);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
