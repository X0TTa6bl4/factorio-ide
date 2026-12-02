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

async function openEditor(context) {
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
  return { page, errors };
}

async function clearAndType(page, area, text) {
  await area.fill("");
  await area.pressSequentially(text, { delay: 15 });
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

test("клавиатура принимает класс, сигнал и API сценария без учёта регистра", { timeout: 90_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const { page, errors } = await openEditor(context);
  const area = page.locator("#document");
  const menu = page.locator("[data-suggest='caret']");
  try {
    for (const prefix of ["Ari", "ARI", "aRi"]) {
      await clearAndType(page, area, prefix);
      await menu.waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const active = document.querySelector("[data-suggest='caret'] [data-active='true']");
        return active?.dataset.value === "Arithmetic" && active.textContent.includes("Arithmetic");
      });
      await page.keyboard.press("Escape");
      assert.equal(await menu.evaluate((node) => node.matches(":popover-open")), false);
      assert.equal(await area.inputValue(), prefix);
    }

    await clearAndType(page, area, "ari");
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-active='true']")?.dataset.value === "Arithmetic");
    await page.keyboard.press("Enter");
    assert.equal(await area.inputValue(), "Arithmetic({\n\t\n})");
    assert.equal((await area.inputValue()).split("Arithmetic").length, 2);
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), "ari");

    await area.fill("Arithmetic({ left_operand: { signal: ");
    await area.pressSequentially("signal.logistic.wood", { delay: 12 });
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-active='true']")?.dataset.value === "Signal.Logistic.wooden_chest");
    await page.keyboard.press("Enter");
    const signalText = await area.inputValue();
    assert.equal(signalText.includes("Signal.Logistic.wooden_chest"), true);
    assert.equal(signalText.includes("signal.logistic"), false);
    assert.equal((signalText.match(/wooden_chest/g) ?? []).length, 1);
    await page.locator("#undo").click();
    assert.equal((await area.inputValue()).includes("signal.logistic.wood"), true);
    assert.equal((await area.inputValue()).includes("Signal.Logistic.wooden_chest"), false);

    const neighbor = "Arithmetic({ return: , green_output: green_1 })";
    await area.fill(neighbor);
    await area.evaluate((node) => {
      const caret = node.value.indexOf("return:") + "return: ".length;
      node.focus();
      node.setSelectionRange(caret, caret);
    });
    await area.pressSequentially("signal.logistic.wood", { delay: 12 });
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-active='true']")?.dataset.value === "Signal.Logistic.wooden_chest");
    await page.keyboard.press("Enter");
    const kept = await area.inputValue();
    assert.equal(kept.includes("Signal.Logistic.wooden_chest"), true);
    assert.equal((kept.match(/green_output/g) ?? []).length, 1);
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), neighbor.slice(0, neighbor.indexOf("return:") + "return: ".length) + "signal.logistic.wood" + neighbor.slice(neighbor.indexOf("return:") + "return: ".length));

    await page.locator("[data-work-view='events']").click();
    const script = page.locator("#event-source");
    await script.click();
    const before = await script.inputValue();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("pul", { delay: 15 });
    await page.waitForFunction(() => document.querySelector("[data-suggest='event-caret'] [data-active='true']")?.dataset.value === "this.pulse");
    await page.keyboard.press("Escape");
    assert.match(await script.inputValue(), /pul$/);
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Backspace");
    await page.keyboard.insertText(before);
    await page.keyboard.press("Control+End");
    await page.keyboard.type("this.PUL", { delay: 15 });
    const eventMenu = page.locator("[data-suggest='event-caret']");
    await page.waitForFunction(() => document.querySelector("[data-suggest='event-caret'] [data-active='true']")?.dataset.value === "this.pulse");
    await page.keyboard.press("Escape");
    assert.equal(await eventMenu.evaluate((node) => node.matches(":popover-open")), false);
    assert.match(await script.inputValue(), /this\.PUL$/);
    await page.keyboard.type("SE", { delay: 15 });
    await page.waitForFunction(() => document.querySelector("[data-suggest='event-caret'] [data-active='true']")?.dataset.value === "this.pulse");
    await page.keyboard.press("Enter");
    assert.match(await script.inputValue(), /this\.pulse$/);
    assert.equal((await script.inputValue()).includes("Arithmetic"), false);
    await page.locator("#undo").click();
    assert.match(await script.inputValue(), /this\.PULSE$/);
    assert.equal(await script.inputValue(), `${before}this.PULSE`);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("касание на узком экране вставляет Arithmetic", { timeout: 60_000 }, async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const { page, errors } = await openEditor(context);
  const area = page.locator("#document");
  const menu = page.locator("[data-suggest='caret']");
  try {
    await clearAndType(page, area, "aRi");
    await menu.waitFor({ state: "visible" });
    const option = menu.locator("[role='option'][data-value='Arithmetic']");
    await option.tap();
    assert.equal(await area.inputValue(), "Arithmetic({\n\t\n})");
    assert.equal((await area.inputValue()).split("Arithmetic").length, 2);
    await page.locator("#undo").tap();
    assert.equal(await area.inputValue(), "aRi");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
