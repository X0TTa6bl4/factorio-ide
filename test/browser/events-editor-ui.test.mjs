/** Редактор событий: нет меню отладки, диагностика блока и подсказки нового формата. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { STATION_SOURCE, TRAIN_SOURCE } from "../../pages/docs/event-entities.js";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const DUPLICATE = `Arrivals {
  before() {}
}

Arrivals {
  before() {}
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

async function openEvents(width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator("#document").waitFor();
  await page.locator("[data-work-view='events']").click();
  await page.locator("#event-source").waitFor();
  return { context, page, errors };
}

test("широкий и узкий экран: редактор, диагностика строки и подсказки", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  try {
    assert.equal(await page.locator("[data-event-open-debug], #event-debug-dialog, [data-event-debug-tab]").count(), 0);
    await page.locator("#event-source").fill("");
    await page.locator("#event-source").evaluate((node) => node.blur());
    await page.locator("[data-event-create]").click();
    await page.waitForFunction(() => {
      const field = document.querySelector("#event-source");
      return field?.value.startsWith("Block {") && field.selectionEnd === "Block".length;
    });

    await page.locator("#event-source").fill(DUPLICATE);
    await page.locator("[data-event-diagnostic-toggle]").click();
    const list = page.locator("[data-event-diagnostic-list]");
    await page.waitForFunction(() => {
      const text = document.querySelector("[data-event-diagnostic-list]")?.textContent ?? "";
      return text.includes("уже есть") && text.includes("блок Arrivals") && text.includes("строка");
    });
    await list.locator("[data-notice]").focus();
    await page.keyboard.press("Enter");
    const selected = await page.locator("#event-source").evaluate((node) => ({
      start: node.selectionStart,
      text: node.value.slice(node.selectionStart, node.selectionEnd),
      later: node.value.indexOf("Arrivals", node.selectionStart + 1),
    }));
    assert.equal(selected.text, "Arrivals");
    assert.equal(selected.later, -1);

    const broken = await page.locator("#event-source").inputValue();
    await page.locator("#event-source").focus();
    await page.locator("#event-source").evaluate((node) => {
      const at = node.value.length;
      node.setSelectionRange(at, at);
    });
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#event-source").inputValue(), `${broken}\n`);

    await page.locator("#event-source").fill("Arrivals {\n  before() {\n    \n  }\n}\n");
    await page.locator("#event-source").evaluate((node) => {
      const at = node.value.indexOf("before() {") + "before() {".length;
      node.focus();
      node.setSelectionRange(at, at);
    });
    await page.keyboard.type("this.");
    const menu = page.locator("[data-suggest='event-caret']");
    await menu.waitFor();
    const options = await menu.locator("[role='option']").allTextContents();
    assert.equal(options.some((item) => item.includes("this.tick")), true);
    assert.equal(options.some((item) => item.includes("this.send")), true);
    assert.equal(options.some((item) => item.includes("this.messages.getNew")), true);
    assert.equal(options.some((item) => item.includes("this.messages.getLast")), true);
    assert.equal(options.some((item) => item.includes("peers")), false);
    await page.keyboard.press("Escape");

    await page.setViewportSize({ width: 390, height: 700 });
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").waitFor({ state: "visible" });
    assert.equal(await page.locator("[data-event-open-debug], #event-debug-dialog").count(), 0);
    await page.locator("#event-source").fill("Arrivals {\n  pub\n}\n");
    await page.locator("#event-source").evaluate((node) => {
      const at = node.value.indexOf("pub") + 3;
      node.focus();
      node.setSelectionRange(at, at);
    });
    await page.keyboard.press("Control+Space");
    await menu.waitFor();
    assert.match(await menu.innerText(), /public/);
    await page.locator("[data-event-diagnostic-toggle]").waitFor({ state: "hidden" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
    assert.equal(overflow, true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("форматирование, подсказки и диагностика в редакторе событий", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  const source = page.locator("#event-source");
  const menu = page.locator("[data-suggest='event-caret']");
  async function fillAt(text, marker) {
    await source.fill(text);
    await source.evaluate((field, marker) => {
      const at = field.value.indexOf(marker) + marker.length;
      field.setSelectionRange(at, at);
    }, marker);
  }
  try {
    await fillAt("Block {\n\tbe\n}\n", "be");
    await page.keyboard.press("Control+Space");
    await menu.getByRole("option", { name: /before/ }).waitFor();
    await page.keyboard.press("Enter");
    assert.equal(await source.inputValue(), "Block {\n\tbefore() {\n\t\t\n\t}\n}\n");
    await page.keyboard.type("Network.red_1.se");
    await menu.getByRole("option", { name: /set/ }).waitFor();
    await page.keyboard.press("Tab");
    await page.keyboard.type("Signal.Signals.signal_a");
    await menu.getByRole("option", { name: /signal_A/ }).waitFor();
    await page.keyboard.press("Enter");
    assert.match(await source.inputValue(), /Network\.red_1\.set\(Signal\.Signals\.signal_A\)/);
    assert.ok(await page.locator("#events-view .fl-editor__paint .method").getByText("before", { exact: true }).count());

    await fillAt("Block {\n\tlastRun\n}\n", "lastRun");
    await page.keyboard.press("Control+Space");
    assert.equal(await menu.getByRole("option", { name: /lastRun/ }).count(), 3);
    await menu.getByRole("option", { name: /lastRun.*публичное поле/ }).click();
    assert.equal(await source.inputValue(), "Block {\n\tpublic lastRun = null;\n}\n");
    assert.equal(await source.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "null");

    const messy = "Block {\n  before(){\nif(this.tick === 10) {\nNetwork.red_1.set(Signal.Signal.signal_a, 1)\n}\n}\n}";
    await source.fill(messy);
    await page.locator("#format").click();
    const neat = "Block {\n\tbefore() {\n\t\tif (this.tick === 10) {\n\t\t\tNetwork.red_1.set(Signal.Signal.signal_a, 1)\n\t\t}\n\t}\n}";
    assert.equal(await source.inputValue(), neat);
    await page.locator("#undo").click();
    assert.equal(await source.inputValue(), messy);
    await page.locator("#redo").click();
    assert.equal(await source.inputValue(), neat);
    await page.locator("#events-view .fl-editor__paint .err").getByText("Signal", { exact: true }).waitFor();
    await page.locator("[data-event-diagnostic-toggle]").click();
    await page.locator("[data-event-diagnostic-list] [data-code='unknown-signal-path']").getByText(/Signals/).waitFor();
    await source.fill(neat.replace("Signal.Signal.signal_a", "Signal.Signals.signal_A"));
    await page.locator("[data-event-diagnostic-toggle]").waitFor({ state: "hidden" });

    await fillAt("Block {\n\tafter() {}\n}\n", "after() {");
    await page.keyboard.press("Enter");
    assert.equal(await source.inputValue(), "Block {\n\tafter() {\n\t\t\n\t}\n}\n");
    await page.keyboard.press("Enter");
    assert.equal(await source.inputValue(), "Block {\n\tafter() {\n\t\t\n\t\t\n\t}\n}\n");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("заготовки станции и поезда из руководства работают в общем прогоне", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openEvents(1440, 900);
  try {
    const field = page.locator("#event-source");
    for (const [source, present] of [
      [STATION_SOURCE, (tick) => tick >= 3 && tick <= 6],
      [TRAIN_SOURCE, (tick) => tick >= 2 && tick <= 3],
    ]) {
      await field.fill(source);
      for (let tick = 0; tick <= 7; tick++) {
        await page.locator("#step").click();
        await page.waitForFunction((value) => {
          const output = document.querySelector("#tick-value");
          return output?.textContent === String(value) && output.dataset.current === "true";
        }, tick);
        const signal = page.locator('#live-signals tr[data-network="red_1"][data-channel="signal-T"]');
        assert.equal(await signal.count(), Number(present(tick)), `${source.split(" ")[0]}: ${tick}`);
        if (present(tick)) assert.equal(await signal.getAttribute("data-value"), "1");
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
