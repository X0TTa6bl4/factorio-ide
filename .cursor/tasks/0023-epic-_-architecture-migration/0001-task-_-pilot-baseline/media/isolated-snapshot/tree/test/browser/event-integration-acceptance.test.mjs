/** Сквозная приёмка: каталог сети, шаг 9→10→11, сохранение и раскладка. */

import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");
const media = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.cursor/tasks/_archive/0011-epic-_-event-and-network-cleanup/0007-task-_-event-integration-acceptance/media",
);

const SCHEME = `arithmetic double = new Arithmetic({
  green_input: green_1,
  green_output: green_1,
  left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.MUL,
  return: Signal.Signals.signal_B
})
`;

const SOURCE = `export class SectionScenario extends EventCombinator {
  main() {
    if (this.tick === 10) {
      Network.green_1.set(Signal.Signals.signal_A, 1);
      Network.green_1.set(Signal.Signals.signal_C, 7);
    }
    this.state.b = Network.green_1.get(Signal.Signals.signal_B);
  }
}
`;

const EAST = "export class East extends EventCombinator {\n  main() { this.state.n = 1; }\n}\n";
const WEST = "export class West extends EventCombinator {\n  main() { this.state.n = 2; }\n}\n";
const LEGACY_SCHEME = `event east = new EventCombinator({
  state: { armed: 1 }
})
event west = new EventCombinator({
  state: { ready: true }
})
`;

let server;
let browser;
let port;

test.before(async () => {
  mkdirSync(media, { recursive: true });
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

function legacyDraft() {
  const scenario = {
    source: EAST,
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
  const book = {
    migrated: true,
    selected: "d1",
    pending: null,
    legacy: null,
    blocks: [
      {
        id: "d1",
        name: "east",
        source: EAST,
        stateEdit: null,
        bindings: [{
          id: "b1",
          direction: "out",
          port: "green_1",
          networkId: "n1",
          network: "green_1",
          color: "green",
        }],
      },
      {
        id: "d2",
        name: "west",
        source: WEST,
        stateEdit: null,
        bindings: [{
          id: "b2",
          direction: "in",
          port: "red_2",
          networkId: "n2",
          network: "red_2",
          color: "red",
        }],
      },
    ],
    nextBinding: 3,
    seenNetworks: [],
    choice: null,
  };
  const tree = [{
    id: "s1",
    type: "section",
    name: "North",
    scheme: LEGACY_SCHEME,
    scenario,
    book,
  }];
  return JSON.stringify({
    version: 1,
    revision: 1,
    scheme: LEGACY_SCHEME,
    scenario,
    active: "s1",
    tree,
    book,
  });
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(media, name) });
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
  for (let guard = 0; guard < 20; guard += 1) {
    const ready = await page.evaluate((target) => {
      const node = document.querySelector("#tick-value");
      return node?.textContent === String(target) && node.dataset.current === "true";
    }, tick);
    if (ready) return;
    await oneStep(page);
  }
  throw new Error(`Не дошли до границы ${tick}`);
}

async function channel(page, name) {
  const row = page.locator(`#live-signals .fl-live-signals__row[data-network="green_1"][data-channel="${name}"]`);
  if (await row.count() === 0) return null;
  return await row.first().getAttribute("data-value");
}

async function assertTick10(page) {
  assert.equal(await channel(page, "signal-A"), null);
  assert.equal(await channel(page, "signal-B"), null);
  assert.equal(await channel(page, "signal-C"), null);
}

async function assertTick11(page) {
  assert.equal(await channel(page, "signal-A"), "1");
  assert.equal(await channel(page, "signal-B"), null);
  assert.equal(await channel(page, "signal-C"), "7");
}

async function assertTick12(page) {
  assert.equal(await channel(page, "signal-A"), "1");
  assert.equal(await channel(page, "signal-B"), "2");
  assert.equal(await channel(page, "signal-C"), "7");
}

async function showNetworks(page) {
  const narrow = await page.evaluate(() => window.matchMedia("(max-width: 900px)").matches);
  const toggle = page.locator("[data-work-view='networks']");
  if (narrow || (await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await page.locator("#networks-column").waitFor({ state: "visible" });
  if (narrow) await page.locator("#events-view").waitFor({ state: "hidden" });
}

test("шаг 9→10→11, сохранение и обе раскладки", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.locator("#document").waitFor();
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").fill("");
    await page.locator("#event-source").evaluate((node) => node.blur());
    await page.locator("[data-event-empty]").waitFor();
    await page.locator("[data-event-create]").click();
    await page.waitForFunction(() => document.querySelector("#event-source")?.value.includes("Block {"));

    const field = page.locator("#event-source");
    await field.evaluate((node) => {
      node.focus();
      const end = node.value.length;
      node.setSelectionRange(end, end);
    });
    await page.keyboard.type("\nNetwork.");
    const menu = page.locator("[data-suggest='event-caret']");
    await menu.waitFor();
    const created = menu.locator("[role='option']", { hasText: "Создать сеть" }).filter({ hasText: "green_1" });
    await created.click();
    await page.waitForFunction(() => document.querySelector("#event-source")?.value.includes("Network.green_1"));
    assert.equal((await page.locator("#document").inputValue()).includes("new EventCombinator"), false);

    await page.locator("[data-work-view='code']").click();
    await page.locator("#document").fill(SCHEME);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").fill(SOURCE);
    await page.waitForFunction(() => document.querySelector("[data-event-edit-status]")?.textContent === "Код проверен");
    await showNetworks(page);
    assert.doesNotMatch(await page.locator("#signal-panel").innerText(), /Глобальных сетей пока нет|Нет прогона|Симуляция ещё не запущена/);
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    await shot(page, "idle-1440.png");

    await page.setViewportSize({ width: 390, height: 844 });
    await showNetworks(page);
    assert.doesNotMatch(await page.locator("#signal-panel").innerText(), /Глобальных сетей пока нет|Нет прогона/);
    await shot(page, "idle-390.png");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("[data-work-view='events']").click();

    await stepTo(page, 10);
    await assertTick10(page);
    await stepTo(page, 11);
    await assertTick11(page);
    await stepTo(page, 12);
    await assertTick12(page);
    await page.locator("[data-work-view='events']").click();
    assert.equal(await page.locator("[data-event-open-debug], #event-debug-dialog").count(), 0);
    await showNetworks(page);
    await shot(page, "tick11-1440.png");

    const storageKey = draftStorageKey("/");
    await page.waitForFunction((key) => {
      const raw = localStorage.getItem(key) ?? "";
      return raw.includes("Network.green_1") && raw.includes("signal_C") && raw.includes("arithmetic double");
    }, storageKey);
    await page.reload();
    await page.locator("#document").waitFor({ state: "attached" });
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("[data-work-view='events']").click();
    assert.match(await page.locator("#event-source").inputValue(), /Network\.green_1\.set/);
    assert.equal((await page.locator("#document").inputValue()).includes("event "), false);
    await stepTo(page, 10);
    await assertTick10(page);
    await stepTo(page, 11);
    await assertTick11(page);
    await stepTo(page, 12);
    await assertTick12(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await showNetworks(page);
    await assertTick12(page);
    await shot(page, "tick11-390.png");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("старый проект открывает оба блока и привязки", { timeout: 90_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const key = draftStorageKey("/");
  await context.addInitScript((payload) => localStorage.setItem(payload.key, payload.raw), {
    key,
    raw: legacyDraft(),
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.locator("#document").waitFor({ state: "attached" });
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("event east"));
    assert.match(await page.locator("#document").inputValue(), /armed: 1/);
    assert.match(await page.locator("#document").inputValue(), /ready: true/);
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-block").waitFor();
    assert.equal(await page.locator("[data-event-open-settings]").isVisible(), true);
    await page.locator("#event-block .fl-selectbox__control").click();
    await page.locator("#event-block [role='option']", { hasText: "west" }).click();
    assert.match(await page.locator("#event-source").inputValue(), /class West/);
    await page.locator("#event-block .fl-selectbox__control").click();
    await page.locator("#event-block [role='option']", { hasText: "east" }).click();
    assert.match(await page.locator("#event-source").inputValue(), /class East/);
    const stored = await page.evaluate((storageKey) => JSON.parse(localStorage.getItem(storageKey)), key);
    const blocks = stored.book?.blocks ?? stored.tree?.[0]?.book?.blocks ?? [];
    assert.equal(blocks.length, 2);
    assert.equal(blocks[0].bindings[0].network, "green_1");
    assert.equal(blocks[1].bindings[0].network, "red_2");
    await shot(page, "legacy-1440.png");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
