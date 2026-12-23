/** Модальные предупреждения: фокус, Escape и узкая ширина. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import {
  APP_DIALOG_OPEN,
  cancelAppDialog,
  confirmAppDialog,
  waitAppDialog,
} from "./app-dialog-helpers.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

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

async function openConfigure(viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/pages/configure/`);
  await page.locator("#document").waitFor();
  return { context, page, errors };
}

test("подтверждение очистки на узкой ширине", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openConfigure({ width: 320, height: 700 });
  try {
    await page.locator("#document").fill("narrow-modal");
    await page.locator("[data-topbar-menu] summary").click();
    await page.getByRole("button", { name: "Очистить проект" }).click();
    const dialog = await waitAppDialog(page);
    const box = await dialog.boundingBox();
    assert.ok(box.x >= -1);
    assert.ok(box.x + box.width <= 321);
    assert.ok(box.y >= -1);
    const focused = await page.evaluate(() => {
      const root = document.querySelector("dialog[data-app-dialog][open]");
      return root?.contains(document.activeElement);
    });
    assert.equal(focused, true);
    assert.equal(await page.locator(`${APP_DIALOG_OPEN} #app-confirm-cancel`).evaluate((node) => document.activeElement === node), true);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("dialog[data-app-dialog][open]"));
    assert.equal(await page.locator("#document").inputValue(), "narrow-modal");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("диалог связан с текстом через aria-describedby", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openConfigure({ width: 390, height: 800 });
  try {
    await page.locator("#document").fill("aria-check");
    await page.locator("[data-topbar-menu] summary").click();
    await page.getByRole("button", { name: "Очистить проект" }).click();
    const dialog = await waitAppDialog(page);
    assert.equal(await dialog.getAttribute("aria-describedby"), "app-confirm-text");
    assert.match(await page.locator("#app-confirm-text").textContent(), /черн/i);
    await cancelAppDialog(page);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("первое подтверждение на чистой вкладке принимает клик", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openConfigure({ width: 390, height: 800 });
  try {
    await page.locator("#document").fill("first-dialog");
    await page.locator("[data-topbar-menu] summary").click();
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await waitAppDialog(page);
    const inert = await page.evaluate(() => {
      const dialog = document.querySelector("dialog[data-app-dialog][open]");
      return dialog?.inert ?? true;
    });
    assert.equal(inert, false);
    await page.locator(`${APP_DIALOG_OPEN} #app-confirm-cancel`).click();
    await page.waitForFunction(() => !document.querySelector("dialog[data-app-dialog][open]"));
    assert.equal(await page.locator("#document").inputValue(), "first-dialog");
    await page.locator("[data-topbar-menu] summary").click();
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await page.locator(`${APP_DIALOG_OPEN} #app-confirm-cancel`).click();
    await page.waitForFunction(() => !document.querySelector("dialog[data-app-dialog][open]"));
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("отмена подтверждения оставляет текст", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openConfigure({ width: 390, height: 800 });
  try {
    await page.locator("#document").fill("kept-text");
    await page.locator("[data-topbar-menu] summary").click();
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await cancelAppDialog(page);
    assert.equal(await page.locator("#document").inputValue(), "kept-text");
    await page.locator("[data-topbar-menu] summary").click();
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await confirmAppDialog(page);
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("signal_clock"));
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});