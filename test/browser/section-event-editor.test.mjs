/** Сценарий раздела: создание без декларации, перезагрузка и старый проект. */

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
  "../../.cursor/tasks/0011-epic-_-event-and-network-cleanup/0006-task-_-section-event-editor/media",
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
  before() {
    if (this.tick === 1) Network.green_1.set(Signal.Signals.signal_A, 1);
  }

  after() {
    this.state.b = Network.green_1.get(Signal.Signals.signal_B);
  }
}
`;

const EAST = "export class East extends EventCombinator {\n  main() { this.state.n = 1; }\n}\n";
const WEST = "export class West extends EventCombinator {\n  main() { this.state.n = 2; }\n}\n";
const LEGACY_SCHEME = `event east = new EventCombinator({
  run: { every_tick: true, input_changed: false },
  state: { armed: 1 }
})
event west = new EventCombinator({
  run: { every_tick: false, input_changed: true },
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

test("новый сценарий создаётся без event, переживает перезагрузку и старый проект открывается", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.locator("#document").waitFor();
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").fill("");
    await page.locator("#event-source").evaluate((node) => node.blur());
    await page.locator("[data-event-empty]").waitFor();
    await page.locator("[data-event-create]").click();
    await page.waitForFunction(() => document.querySelector("#event-source")?.value.includes("Block {"));
    assert.equal((await page.locator("#document").inputValue()).includes("new EventCombinator"), false);
    assert.equal(await page.locator("[data-event-open-settings]").isHidden(), true);
    assert.equal(await page.locator("[data-event-open-debug], #event-debug-dialog").count(), 0);
    await page.screenshot({ path: path.join(media, "create-1440.png") });

    await page.locator("[data-work-view='code']").click();
    await page.locator("#document").fill(SCHEME);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").fill(SOURCE);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await page.locator("#step").click();
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#live-signals tr[data-channel='signal-B'][data-value='2']"));
    assert.equal(await page.locator("[data-event-open-debug], #event-debug-dialog").count(), 0);
    assert.equal((await page.locator("#document").inputValue()).includes("event "), false);

    await page.reload();
    await page.locator("#document").waitFor({ state: "attached" });
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    assert.match(await page.locator("#document").inputValue(), /arithmetic double/);
    assert.equal((await page.locator("#document").inputValue()).includes("event "), false);
    await page.locator("[data-work-view='events']").click();
    assert.match(await page.locator("#event-source").inputValue(), /Network\.green_1\.set/);
    await page.screenshot({ path: path.join(media, "reload-1440.png") });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }

  const legacyContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const key = draftStorageKey("/");
  await legacyContext.addInitScript((payload) => localStorage.setItem(payload.key, payload.raw), {
    key,
    raw: legacyDraft(),
  });
  const legacyPage = await legacyContext.newPage();
  const legacyErrors = [];
  legacyPage.on("pageerror", (error) => legacyErrors.push(error.message));
  try {
    await legacyPage.goto(`http://127.0.0.1:${port}/`);
    await legacyPage.locator("#document").waitFor({ state: "attached" });
    await legacyPage.waitForFunction(() => document.querySelector("#document")?.value.includes("event east"));
    assert.match(await legacyPage.locator("#document").inputValue(), /armed: 1/);
    assert.match(await legacyPage.locator("#document").inputValue(), /ready: true/);
    await legacyPage.locator("[data-work-view='events']").click();
    await legacyPage.locator("#event-block").waitFor();
    assert.equal(await legacyPage.locator("[data-event-open-settings]").isVisible(), true);
    await legacyPage.locator("#event-block .fl-selectbox__control").click();
    await legacyPage.locator("#event-block [role='option']", { hasText: "west" }).click();
    assert.match(await legacyPage.locator("#event-source").inputValue(), /class West/);
    await legacyPage.locator("#event-block .fl-selectbox__control").click();
    await legacyPage.locator("#event-block [role='option']", { hasText: "east" }).click();
    assert.match(await legacyPage.locator("#event-source").inputValue(), /class East/);
    const stored = await legacyPage.evaluate((storageKey) => JSON.parse(localStorage.getItem(storageKey)), key);
    const blocks = stored.book?.blocks ?? stored.tree?.[0]?.book?.blocks ?? [];
    assert.equal(blocks.length, 2);
    assert.equal(blocks[0].bindings[0].network, "green_1");
    assert.equal(blocks[1].bindings[0].network, "red_2");
    assert.match(blocks[0].source, /class East/);
    assert.match(blocks[1].source, /class West/);
    await legacyPage.screenshot({ path: path.join(media, "legacy-1440.png") });
    assert.deepEqual(legacyErrors, []);
  } finally {
    await legacyContext.close();
  }
});
