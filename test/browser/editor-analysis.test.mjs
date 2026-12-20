/** Браузер 0007: фильтр, тик, прокрутка и выбранная отметка не путают слой подсветки. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { fastAnalysisInitScript } from "./fast-analysis-hooks.mjs";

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
  await context.addInitScript(fastAnalysisInitScript);
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
  await page.waitForFunction(() => {
    const status = document.querySelector("#editor-status");
    const step = document.querySelector("#step");
    const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
    return status?.dataset.kind === "ok" && status.dataset.revision !== "" && step?.disabled === false && Boolean(paint?.dataset.builds);
  });
  return { page, context, errors };
}

function schemeReady() {
  const status = document.querySelector("#editor-status");
  const step = document.querySelector("#step");
  return status?.dataset.kind === "ok" && status.dataset.revision !== "" && step?.disabled === false;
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

test("фильтр и прокрутка не пересоздают слой, индексы и смена отметки пересоздают", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    const initial = await paintOf(page);
    await page.locator("#signal-filter").fill("chest");
    await page.locator("#signal-filter").fill("");
    assert.equal(await paintOf(page), initial);

    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    const indexed = await paintOf(page);
    assert.notEqual(indexed, initial);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    assert.equal(await paintOf(page), indexed);

    await page.locator("#document").evaluate((area) => {
      area.scrollTop = 30;
      area.dispatchEvent(new Event("scroll"));
    });
    assert.equal(await paintOf(page), indexed);
    await page.waitForFunction(() => {
      const gutter = document.querySelector("#gutter");
      const nums = (gutter?.textContent ?? "").split("\n").map((line) => line.trim());
      return nums.some((line) => line === "1" || line === "01");
    });

    const broken = "Arithmetic({})\nDecider({})";
    await page.locator("#document").evaluate((area, text) => {
      area.focus();
      area.value = text;
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: null }));
    }, broken);
    await page.waitForFunction(() => document.querySelectorAll("#diagnostics-list [data-notice]").length >= 2
      || document.querySelectorAll("[data-notice]").length >= 2);
    const marked = await paintOf(page);
    assert.notEqual(marked, indexed);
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

test("вставка, synthetic input и undo обновляют подсветку текущей ревизии", { timeout: 120_000 }, async () => {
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
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
      && document.querySelector("#step")?.disabled === false
      && (document.querySelector("#editor-status")?.dataset.kind ?? "ok") === "ok", { timeout: 120_000 });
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
    assert.equal(await page.locator("#editor-status").isHidden(), true);
    assert.equal(await page.locator("#step").isDisabled(), false);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("успех без высоты, компактная ошибка и указатель без рамки", { timeout: 120_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  const touchContext = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true });
  await touchContext.addInitScript(fastAnalysisInitScript);
  const touch = await touchContext.newPage();
  const touchErrors = track(touch);
  try {
    const area = page.locator("#document");
    const editor = page.locator("#scheme-view .fl-editor");
    const status = page.locator("#editor-status");
    assert.equal(await status.isHidden(), true);
    assert.equal(await status.evaluate((node) => node.getBoundingClientRect().height), 0);
    const openHeight = await editor.evaluate((node) => node.getBoundingClientRect().height);

    await area.fill("Constant({ enabled: true, signals: [{ signal: Signal.Signals.signal_A, constant: 1.5 }] })");
    await page.waitForFunction(() => document.querySelector("#status-count")?.textContent?.trim() === "1");
    assert.equal(await status.isHidden(), false);
    const oneHeight = await status.evaluate((node) => node.getBoundingClientRect().height);
    assert.ok(oneHeight > 0 && oneHeight < 80, String(oneHeight));
    assert.equal((await page.locator("#status-count").innerText()).trim(), "1");
    assert.ok(await editor.evaluate((node) => node.getBoundingClientRect().height) < openHeight);
    if (await page.locator("#document-diagnostic").getAttribute("data-open") !== "true") {
      await page.locator("#status-list").click();
    }
    await page.locator("#diagnostics [data-jump]").click();
    const value = await area.evaluate((node) => ({
      text: node.value.slice(node.selectionStart, node.selectionEnd),
      outline: getComputedStyle(node.closest(".fl-editor")).outlineStyle,
    }));
    assert.equal(value.text, "1.5");
    assert.equal(value.outline, "none");

    await area.fill("arithmetic adder = new Arithmetic({ left_operand: { constant: 20 } })");
    await page.waitForFunction(() => Number(document.querySelector("#status-count")?.textContent) >= 2);
    const many = (await page.locator("#status-count").innerText()).trim();
    assert.match(many, /^\d+$/);
    assert.equal((await page.locator("#status-list").innerText()).trim(), many);
    if (await page.locator("#document-diagnostic").getAttribute("data-open") !== "true") {
      await page.locator("#status-list").click();
    }
    await page.locator("#diagnostics [data-code='missing-field'] [data-jump]").first().click();
    const caret = await area.evaluate((node) => ({
      collapsed: node.selectionStart === node.selectionEnd,
      char: node.value[node.selectionStart] ?? "",
      outline: getComputedStyle(node.closest(".fl-editor")).outlineStyle,
    }));
    assert.equal(caret.collapsed, true);
    assert.equal(caret.char, ")");
    assert.equal(caret.outline, "none");

    await area.fill("Constant({ enabled: true, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] })");
    await page.waitForFunction(schemeReady);
    assert.equal(await status.evaluate((node) => node.getBoundingClientRect().height), 0);
    const restoredHeight = await editor.evaluate((node) => node.getBoundingClientRect().height);
    assert.ok(Math.abs(restoredHeight - openHeight) < 1, `${restoredHeight} ${openHeight}`);

    await area.evaluate((node) => node.setSelectionRange(2, 6));
    await page.locator("#toolbar").click();
    assert.deepEqual(await area.evaluate((node) => [node.selectionStart, node.selectionEnd]), [2, 6]);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    await area.evaluate((node) => node.setSelectionRange(2, 6));
    await page.locator("#back").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    const afterBack = await area.evaluate((node) => ({
      range: [node.selectionStart, node.selectionEnd],
      outline: getComputedStyle(node.closest(".fl-editor")).outlineStyle,
    }));
    assert.deepEqual(afterBack.range, [2, 6]);
    assert.equal(afterBack.outline, "none");

    await page.setViewportSize({ width: 390, height: 800 });
    await page.locator("[data-work-view='networks']").click();
    await page.waitForFunction(() => document.querySelector("#scheme-view").hidden === true);
    const beforeReturn = await page.evaluate(() => {
      const take = (selector) => {
        const rect = document.querySelector(selector).getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      };
      return { code: take("[data-work-view='code']"), networks: take("[data-work-view='networks']") };
    });
    await page.locator("[data-work-view='code']").click();
    await page.waitForFunction(() => document.querySelector("#scheme-view").hidden === false);
    assert.equal(await editor.evaluate((node) => getComputedStyle(node).outlineStyle), "none");
    const afterReturn = await page.evaluate(() => {
      const take = (selector) => {
        const rect = document.querySelector(selector).getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      };
      return { code: take("[data-work-view='code']"), networks: take("[data-work-view='networks']") };
    });
    assert.deepEqual(afterReturn, beforeReturn);
    assert.equal(await area.evaluate((node) => node.selectionEnd - node.selectionStart === node.value.length && node.value.length > 1), false);

    const kept = await area.inputValue();
    await area.fill(`${kept}\n`);
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), kept);
    assert.equal(await editor.evaluate((node) => getComputedStyle(node).outlineStyle), "none");
    await area.click({ position: { x: 80, y: 30 } });
    const clicked = await area.evaluate((node) => ({
      collapsed: node.selectionStart === node.selectionEnd,
      outline: getComputedStyle(node.closest(".fl-editor")).outlineStyle,
    }));
    assert.equal(clicked.collapsed, true);
    assert.equal(clicked.outline, "none");

    await touch.goto(page.url());
    await touch.locator("#document").waitFor();
    await touch.waitForFunction(schemeReady);
    await touch.locator("#step").tap();
    await touch.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await touch.locator("#step").tap();
    await touch.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    await touch.locator("#document").evaluate((node) => node.setSelectionRange(3, 7));
    await touch.locator("#back").tap();
    await touch.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    const touched = await touch.locator("#document").evaluate((node) => ({
      range: [node.selectionStart, node.selectionEnd],
      outline: getComputedStyle(node.closest(".fl-editor")).outlineStyle,
    }));
    assert.deepEqual(touched.range, [3, 7]);
    assert.equal(touched.outline, "none");
    assert.equal(errors.length, 0, errors.join("\n"));
    assert.equal(touchErrors.length, 0, touchErrors.join("\n"));
  } finally {
    await touchContext.close();
    await context.close();
  }
});
