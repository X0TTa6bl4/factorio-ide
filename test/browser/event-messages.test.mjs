/** Браузер: доставка в свой и другой раздел на тиках 4 → 5 → 6 и шаг назад. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const SCHEME = `constant feed = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_C, constant: 1 }]
})
`;

const NORTH = `Loop {
  before() {
    if (this.tick === 4) this.send(self.Loop, { type: "self", data: { n: 1 } });
  }
  after() {
    const message = this.messages.getNew();
    if (this.tick === 5 && message?.type === "self" && this.messages.getNew() === message) {
      Network.green_1.set(Signal.Signals.signal_E, 1);
    }
  }
}

Inbox {
  before() {
    const all = this.messages.getAll();
    const fresh = this.messages.getNew();
    if (this.tick === 5 && all.length === 3 && fresh === all[2] && this.messages.getNew() === fresh && this.messages.getLast() === fresh) {
      this.state.seen = fresh.type;
      Network.green_1.set(Signal.Signals.signal_A, 3);
    }
    if (this.tick === 6 && this.messages.getNew() === null && this.messages.getLast()?.type === this.state.seen) {
      Network.green_1.set(Signal.Signals.signal_B, 1);
    }
  }
  after() {
    const all = this.messages.getAll();
    if (this.tick === 5 && all.length === 3 && this.messages.getNew() === all[2] && this.messages.getAll() === all) {
      Network.green_1.set(Signal.Signals.signal_D, 1);
    }
  }
}
`;

const SOUTH = `Ping {
  before() {
    if (this.tick === 4) this.send(Main.Inbox, { type: "south", data: { n: 2 } });
  }
  after() {
    if (this.tick === 4) this.send(Main.Inbox, { type: "after", data: { n: 3 } });
  }
}

Echo {
  before() {
    if (this.tick === 4) this.send(Main.Inbox, { type: "echo", data: { n: 4 } });
  }
}
`;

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

async function tick(page, value) {
  await page.waitForFunction((expected) => document.querySelector("#tick-value")?.textContent === expected, String(value));
}

async function channel(page, name) {
  return page.evaluate((channelName) => {
    const row = document.querySelector(`#live-signals tr[data-channel='${channelName}']`);
    return row ? row.getAttribute("data-value") : null;
  }, name);
}

test("сообщение тика 4 видно на 5, пропадает как новое на 6 и возвращается шагом назад", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.locator("[data-section-name]").waitFor();
    await page.locator("[data-tree-root='section']").click();
    const dialog = page.locator("#tree-name-dialog");
    await dialog.waitFor({ state: "visible" });
    await dialog.locator("#tree-name-input").fill("South");
    await dialog.locator("button[value='ok']").click();
    await dialog.waitFor({ state: "hidden" });
    await page.locator(".fl-tree-node__name", { hasText: "South" }).click();
    await page.waitForFunction(() => document.querySelector("[data-section-name]")?.textContent === "South");
    await page.locator("[data-work-view='events']").click();
    await page.locator("[data-event-create]").click();
    await page.locator("#event-source").waitFor({ state: "visible" });
    await page.locator("#event-source").fill(SOUTH);
    await page.waitForFunction(() => document.querySelector("[data-event-edit-status]")?.textContent === "Код проверен");

    await page.locator(".fl-tree-node__name", { hasText: "Main" }).click();
    await page.waitForFunction(() => document.querySelector("[data-section-name]")?.textContent === "Main");
    await page.locator("[data-work-view='code']").click();
    await page.locator("#document").fill(SCHEME);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").waitFor({ state: "visible" });
    await page.locator("#event-source").fill(NORTH);
    await page.waitForFunction(() => document.querySelector("[data-event-edit-status]")?.textContent === "Код проверен");

    await page.locator("#step").click();
    await tick(page, "0");
    for (let step = 1; step <= 5; step += 1) {
      await page.locator("#step").click();
      await tick(page, String(step));
    }
    assert.equal(await channel(page, "signal-A"), null);
    assert.equal(await channel(page, "signal-E"), null);
    assert.equal(await channel(page, "signal-C"), "1");

    await page.locator("#step").click();
    await tick(page, "6");
    assert.equal(await channel(page, "signal-A"), "3");
    assert.equal(await channel(page, "signal-D"), "1");
    assert.equal(await channel(page, "signal-E"), "1");
    assert.equal(await channel(page, "signal-B"), null);

    await page.locator("#step").click();
    await tick(page, "7");
    assert.equal(await channel(page, "signal-B"), "1");
    assert.equal(await channel(page, "signal-A"), "3");

    await page.locator("#back").click();
    await tick(page, "6");
    assert.equal(await channel(page, "signal-B"), null);
    assert.equal(await channel(page, "signal-A"), "3");
    assert.equal(await channel(page, "signal-E"), "1");
    await page.locator("#step").click();
    await tick(page, "7");
    assert.equal(await channel(page, "signal-B"), "1");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
