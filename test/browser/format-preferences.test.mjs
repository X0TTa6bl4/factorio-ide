/** Профили переносов: предпросмотр, формат, отмена и повторное открытие. */

import assert from "node:assert/strict";
import test from "node:test";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { preferencesStorageKey } from "../../src/preferences.js";
import { chooseSelectIn } from "./choose-select.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const SHOTS = ".cursor/tasks/0004-epic-_-ui-minimization-round/0034-task-_-type-formatting-preferences/media";

let server;
let browser;
let port;

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  await mkdir(SHOTS, { recursive: true });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

async function openPage(width) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
  await page.locator("#document").waitFor();
  await page.waitForTimeout(400);
  return { context, page, errors };
}

async function openSettings(page) {
  await page.getByRole("button", { name: "Меню" }).click();
  await page.getByRole("button", { name: "Настройки" }).click();
  const dialog = page.getByRole("dialog", { name: "Настройки" });
  await dialog.waitFor();
  return dialog;
}

test("настройка типа, предпросмотр, формат, отмена и повторное открытие", { timeout: 180_000 }, async () => {
  const formatted = [];
  for (const width of [1440, 390]) {
    const { context, page, errors } = await openPage(width);
    try {
      const area = page.locator("#document");
      const before = await area.inputValue();
      const undo = page.getByRole("button", { name: "Отменить правку" });
      assert.equal(await undo.isDisabled(), true);

      const dialog = await openSettings(page);
      const type = dialog.locator("[data-format-type]");
      const names = await type.locator("[role='option']").allTextContents();
      assert.ok(names.includes("Operand"));
      assert.ok(names.includes("OperandConst"));
      assert.ok(names.includes("SignalCount"));
      assert.ok(names.includes("Peers"));
      assert.equal(names.includes("Arithmetic"), false);
      assert.equal(names.includes("EventOutput"), false);
      assert.equal(new Set(names).size, names.length);
      await chooseSelectIn(type, "Operand");
      const preview = dialog.locator("[data-format-preview]");
      const ordinary = await preview.innerText();
      await dialog.getByRole("radio", { name: "Свои переносы" }).check();
      await dialog.getByRole("checkbox", { name: "signal" }).check();
      const custom = await preview.innerText();
      assert.notEqual(custom, ordinary);
      assert.match(custom, /signal:/);
      assert.match(custom, /\n/);
      assert.equal(await area.inputValue(), before);
      assert.equal(await undo.isDisabled(), true);

      await dialog.getByRole("radio", { name: "По полю на строку" }).check();
      const fields = await preview.innerText();
      assert.match(fields, /red: true,\n/);
      assert.notEqual(fields, custom);
      await page.screenshot({ path: `${SHOTS}/format-${width}.png` });
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => {
        const summary = document.querySelector("[data-topbar-menu] summary");
        return !document.querySelector("[data-display-settings]")?.open && document.activeElement === summary;
      });
      assert.equal(await area.inputValue(), before);

      await page.locator("#format").click();
      const byButton = await area.inputValue();
      assert.notEqual(byButton, before);
      assert.match(byButton, /left_operand: \{\n/);
      assert.match(byButton, /right_operand: \{ constant: 60 \}/);
      assert.equal(await undo.isDisabled(), false);
      await undo.click();
      assert.equal(await area.inputValue(), before);

      await area.focus();
      await area.press("Control+Alt+KeyL");
      const byKey = await area.inputValue();
      assert.equal(byKey, byButton);
      await undo.click();
      assert.equal(await area.inputValue(), before);
      await page.locator("#format").click();
      assert.equal(await area.inputValue(), byButton);

      await page.reload();
      await page.locator("#document").waitFor();
      await page.waitForTimeout(400);
      assert.equal(await page.locator("#document").inputValue(), byButton);
      const stored = await page.evaluate((key) => localStorage.getItem(key), preferencesStorageKey("/factorio-ide/pages/configure/"));
      assert.match(stored, /"Operand":\{"mode":"fields"\}/);
      const again = await openSettings(page);
      await chooseSelectIn(again.locator("[data-format-type]"), "Operand");
      assert.equal(await again.getByRole("radio", { name: "По полю на строку" }).isChecked(), true);
      await again.getByRole("button", { name: "Сбросить настройки" }).click();
      assert.equal(await page.locator("#document").inputValue(), byButton);
      await page.keyboard.press("Escape");
      await page.locator("#format").click();
      const restored = await page.locator("#document").inputValue();
      assert.match(restored, /left_operand: \{ red: true, green: false, signal: Signal\.Signals\.signal_clock \}/);
      formatted.push(byButton);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
  assert.equal(formatted[0], formatted[1]);
});
