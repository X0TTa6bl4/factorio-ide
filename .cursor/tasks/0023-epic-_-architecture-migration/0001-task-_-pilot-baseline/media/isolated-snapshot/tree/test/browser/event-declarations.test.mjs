/** Ввод нескольких блоков, диагностика повтора и восстановление текста. */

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

const SOURCE = `Arrivals {
  main() {
    if (this.tick === 1) Network.green_1.set(Signal.Signals.signal_A, 1);
  }
}

Departures {
  main() {
    if (this.tick === 1) Network.green_1.set(Signal.Signals.signal_B, 3);
  }
}
`;

const DUPLICATE = `Arrivals {
  main() {}
}

Arrivals {
  main() {}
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

test("создание, два блока, повтор имени и перезагрузка", { timeout: 180_000 }, async () => {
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
    await page.waitForFunction(() => {
      const field = document.querySelector("#event-source");
      return field?.value.startsWith("Block {")
        && field.selectionStart === 0
        && field.selectionEnd === "Block".length;
    });
    assert.equal((await page.locator("#document").inputValue()).includes("new EventCombinator"), false);

    await page.locator("[data-work-view='code']").click();
    await page.locator("#document").fill(SCHEME);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").fill(SOURCE);
    await page.waitForFunction(() => document.querySelector("[data-event-edit-status]")?.textContent === "Код проверен");
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await page.locator("#step").click();
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#live-signals .fl-live-signals__row[data-channel='signal-A'][data-value='1']"));
    await page.waitForFunction(() => document.querySelector("#live-signals .fl-live-signals__row[data-channel='signal-B'][data-value='3']"));
    assert.equal((await page.locator("#document").inputValue()).includes("event "), false);

    await page.locator("#event-source").fill(DUPLICATE);
    await page.locator("[data-event-diagnostic-toggle]").click();
    await page.waitForFunction(() => document.querySelector("[data-event-diagnostic-list]")?.textContent.includes("уже есть"));
    await page.locator("[data-event-diagnostic-list]").getByRole("button", { name: "К месту" }).click();
    const selected = await page.locator("#event-source").evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
      text: node.value.slice(node.selectionStart, node.selectionEnd),
    }));
    assert.equal(selected.text, "Arrivals");
    assert.equal(DUPLICATE.indexOf("Arrivals", selected.start + 1), -1);

    await page.locator("#event-source").fill(SOURCE);
    await page.reload();
    await page.locator("#document").waitFor({ state: "attached" });
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("[data-work-view='events']").click();
    const restored = await page.locator("#event-source").inputValue();
    assert.equal(restored, SOURCE);
    assert.ok(restored.indexOf("Arrivals") < restored.indexOf("Departures"));
    assert.equal((await page.locator("#document").inputValue()).includes("event "), false);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
