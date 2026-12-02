/** Браузер 0007: фильтр, тик, прокрутка и выбранная отметка не путают слой подсветки. */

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

async function openConfigure() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
    && document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint")?.dataset.builds);
  return { page, context, errors };
}

async function paintOf(page) {
  return page.locator("#document").evaluate((area) => {
    const paint = area.closest(".fl-editor")?.querySelector(".fl-editor__paint");
    return paint?.dataset.builds ?? "";
  });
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

test("фильтр, тик и прокрутка не пересоздают слой, смена отметки пересоздаёт", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    const initial = await paintOf(page);
    await page.locator("#signal-filter").fill("chest");
    await page.locator("#signal-filter").fill("");
    assert.equal(await paintOf(page), initial);

    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    assert.equal(await paintOf(page), initial);

    await page.locator("#document").evaluate((area) => {
      area.scrollTop = 30;
      area.dispatchEvent(new Event("scroll"));
    });
    assert.equal(await paintOf(page), initial);
    assert.match(await page.locator("#gutter").innerText(), /01/);

    const broken = "Arithmetic({})\nDecider({})";
    await page.locator("#document").evaluate((area, text) => {
      area.focus();
      area.value = text;
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: null }));
    }, broken);
    await page.waitForFunction(() => document.querySelectorAll("#diagnostics-list [data-notice]").length >= 2
      || document.querySelectorAll("[data-notice]").length >= 2);
    const marked = await paintOf(page);
    assert.notEqual(marked, initial);
    await page.locator("#status-list").click();
    await page.locator("#diagnostics-list [data-notice]").nth(1).click();
    await page.waitForFunction((previous) => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return paint?.dataset.builds !== previous;
    }, marked);
    assert.notEqual(await paintOf(page), marked);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("вставка, synthetic input и undo обновляют подсветку текущей ревизии", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    const before = await paintOf(page);
    await page.locator("#document").focus();
    await page.locator("#document").evaluate((area) => {
      const end = area.value.length;
      area.setSelectionRange(end, end);
      area.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
      area.setRangeText("я", end, end, "end");
      area.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        inputType: "insertCompositionText",
        data: "я",
        isComposing: true,
      }));
      area.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "я" }));
    });
    await page.waitForFunction((previous) => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return paint?.dataset.builds !== previous;
    }, before);
    await page.locator("#undo").click();
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    const restored = await paintOf(page);
    await page.locator("#document").evaluate((area) => {
      const end = area.value.length;
      area.focus();
      area.setSelectionRange(end, end);
      area.setRangeText(" ", end, end, "end");
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: " " }));
    });
    await page.waitForFunction((previous) => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return paint?.dataset.builds !== previous;
    }, restored);
    const pasted = await paintOf(page);
    await page.locator("#undo").click();
    await page.waitForFunction((previous) => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return paint?.dataset.builds !== previous;
    }, pasted);
    assert.equal(await page.locator("#document-state").textContent(), "Код проверен");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});
