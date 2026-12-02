import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");
const media = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.cursor/tasks/0006-epic-_-event-scenarios-on-scheme/0004-task-_-scenario-workbench/media",
);

const SCHEME = `Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})
Constant({
  enabled: true,
  green_output: green_very_long_station_buffer_name,
  signals: []
})
event station_logic = new EventCombinator({
  run: { every_tick: true, input_changed: false },
  state: {}
})
event other_logic = new EventCombinator({
  run: { every_tick: true, input_changed: false },
  state: { kept: true }
})
`;

const SCRIPT = `export class StationLogic extends EventCombinator {
  main() {
    this.setOutput({
      network: "green_very_long_station_buffer_name",
      signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
    });
  }
}
`;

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

async function openEditor(width, height = 800) {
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

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  await server?.close();
});

test("пустой экран ведёт к схеме, блок и провода редактируются, шаг показывает сигнал", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900);
  try {
    await page.locator("#document").fill("Constant({ enabled: true, green_output: green_1, signals: [] })\n");
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("[data-work-view='events']").click();
    await page.locator("[data-event-empty]").waitFor();
    assert.match(await page.locator("[data-event-empty]").innerText(), /В схеме нет событийных блоков/);
    await page.locator("[data-event-add]").click();
    await page.waitForFunction(() => document.querySelector("#scheme-view").hidden === false);
    assert.equal(await page.locator("#document").evaluate((node) => document.activeElement === node), true);

    await page.locator("#document").fill(SCHEME);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-block").waitFor();
    assert.equal(await page.locator("#event-block option").first().textContent(), "station_logic");
    assert.equal(await page.locator("#event-side, .fl-event-side").isVisible(), true);
    const editorBox = await page.locator("#event-source").boundingBox();
    const toolbarBox = await page.locator("#toolbar").boundingBox();

    await page.locator(".fl-event-side [data-event-edit-bindings]").click();
    const bindings = page.locator("#event-bindings-dialog");
    await bindings.waitFor();
    const afterOpen = await page.locator("#event-source").boundingBox();
    const toolbarAfter = await page.locator("#toolbar").boundingBox();
    assert.equal(Math.round(afterOpen.height), Math.round(editorBox.height));
    assert.equal(Math.round(toolbarAfter.y), Math.round(toolbarBox.y));
    await bindings.locator("[data-event-wire-search]").fill("green_1");
    await bindings.locator("label").filter({ hasText: "green_1" }).locator("input").check();
    await bindings.getByRole("button", { name: "Пишет в" }).click();
    await bindings.locator("[data-event-wire-search]").fill("buffer");
    await bindings.locator("label").filter({ hasText: "buffer" }).locator("input").check();
    await shot(page, "events-bindings-1440.png");
    await bindings.getByRole("button", { name: "Вставить имя в код" }).click();
    await page.waitForFunction(() => document.activeElement?.id === "event-source");
    assert.match(await page.locator("#event-source").inputValue(), /green_very_long_station_buffer_name/);
    assert.match(await page.locator("[data-event-wire-summary]").innerText(), /green_1/);
    assert.match(await page.locator("[data-event-wire-summary]").innerText(), /green_very_long_station_buffer_name/);
    await shot(page, "events-1440.png");

    await page.locator("#event-source").fill("");
    await page.getByRole("button", { name: "Пример" }).click();
    await page.locator("[data-event-insert-example]").click();
    assert.match(await page.locator("#event-source").inputValue(), /this\.nextTick === 15/);
    assert.match(await page.locator("#event-source").inputValue(), /green_very_long_station_buffer_name/);
    await page.locator("#event-source").fill(`${SCRIPT}\n// station`);
    const caret = await page.locator("#event-source").evaluate((node) => {
      node.focus();
      node.setSelectionRange(4, 4);
      return node.selectionStart;
    });
    assert.equal(caret, 4);
    await page.locator("#event-block").selectOption({ label: "other_logic" });
    assert.equal(await page.locator("#event-source").inputValue(), "");
    await page.locator("#event-source").fill("export class OtherLogic extends EventCombinator {\n  main() {}\n}\n// other");
    await page.locator("#event-block").selectOption({ label: "station_logic" });
    const restored = await page.locator("#event-source").evaluate((node) => ({
      text: node.value,
      start: node.selectionStart,
    }));
    assert.match(restored.text, /\/\/ station/);
    assert.equal(restored.start, 4);

    await page.locator("#event-settings").evaluate((node) => {
      node.showModal();
    });
    await page.locator("#event-state-json").fill("{");
    await page.locator("[data-event-state-error]").waitFor();
    assert.doesNotMatch(await page.locator("#document").inputValue(), /state: \{[^}]*$/);
    await page.locator("#event-state-json").fill('{"armed":1}');
    await page.locator("#event-every-tick").uncheck();
    await page.waitForFunction(() => document.querySelector("#document").value.includes("every_tick: false"));
    assert.match(await page.locator("#document").inputValue(), /"armed": 1|armed: 1|"armed":1/);
    await page.locator("#event-settings").evaluate((node) => node.close());
    await page.locator("[data-work-view='code']").click();
    await page.locator("#undo").click();
    await page.waitForFunction(() => document.querySelector("#document").value.includes("every_tick: true"));
    await page.locator("[data-work-view='events']").click();
    assert.equal(await page.locator("#event-every-tick").isChecked(), true);

    await page.locator("#event-source").fill(SCRIPT);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    await page.waitForFunction(() => (document.querySelector(".fl-event-signals")?.innerText ?? "").includes("signal-A"));
    assert.match(await page.locator(".fl-event-signals").innerText(), /0 → 1|1/);
    await page.locator("#event-source").fill(`${SCRIPT}\n// again`);
    await page.locator("[data-run-pending]").waitFor();
    assert.match(await page.locator(".fl-event-signals").innerText(), /signal-A/);
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    assert.equal(await page.locator("#tick-value").getAttribute("data-current"), "false");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("узкий экран держит код, панель подключений и результат шага", { timeout: 180_000 }, async () => {
  for (const width of [390, 320]) {
    const { context, page, errors } = await openEditor(width, 700);
    try {
      await page.locator("#document").fill(SCHEME);
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
      await page.locator("[data-work-view='events']").click();
      await page.locator("#event-source").waitFor();
      assert.equal(await page.locator(".fl-event-side").isHidden(), true);
      assert.equal(await page.locator("#toolbar").isVisible(), true);
      const lines = Array.from({ length: 80 }, (_, index) => `// line ${index} ${"x".repeat(80)}`).join("\n");
      await page.locator("#event-source").fill(`${SCRIPT}\n${lines}`);
      const before = await page.locator("#event-source").evaluate((node) => {
        node.scrollTop = 180;
        node.dispatchEvent(new Event("scroll"));
        const gutter = document.querySelector("#event-gutter");
        return {
          height: node.getBoundingClientRect().height,
          scroll: node.scrollTop,
          gutter: gutter.scrollTop,
        };
      });
      assert.ok(before.scroll > 0);
      assert.equal(before.gutter, before.scroll);
      const opener = page.locator(".fl-event-narrow-tools [data-event-edit-bindings]");
      await opener.click();
      await page.locator("#event-bindings-dialog").waitFor();
      const during = await page.locator("#event-source").evaluate((node) => node.getBoundingClientRect().height);
      assert.equal(Math.round(during), Math.round(before.height));
      await page.locator("#event-bindings-dialog").getByRole("button", { name: "Закрыть" }).click();
      await page.waitForFunction(() => document.activeElement?.matches?.("[data-event-edit-bindings]"));
      assert.equal(await page.locator("#event-source").evaluate((node) => node.scrollTop) > 0, true);
      await page.evaluate(() => {
        document.documentElement.style.setProperty("--fl-vv-top", "0px");
        document.documentElement.style.setProperty("--fl-vv-height", "280px");
      });
      assert.equal(await page.locator(".fl-event-stepbar__detail").evaluate((node) => getComputedStyle(node).display), "none");
      assert.equal(await page.locator("[data-event-signals-open]").isVisible(), true);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
      assert.equal(overflow, true, String(width));
      await shot(page, `events-${width}.png`);
      await page.locator(".fl-event-narrow-tools [data-event-edit-bindings]").click();
      await shot(page, `events-bindings-${width}.png`);
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }
});
