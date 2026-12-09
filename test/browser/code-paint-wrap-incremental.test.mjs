/** Инкрементальные измерения переноса в code-paint. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { schemeCombinators } from "./performance/editor-timing/fixtures.mjs";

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

function fillEditor(page, text) {
  return page.locator("#document").evaluate((area, value) => {
    area.focus({ preventScroll: true });
    area.value = value;
    area.setSelectionRange(0, 0);
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
  }, text);
}

async function openConfigure(width = 1024) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
  await page.waitForFunction(() => document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint"));
  return { page, context };
}

async function enableWrap(page) {
  await page.evaluate(() => {
    document.documentElement.dataset.codeWrap = "on";
    document.documentElement.style.setProperty("--fl-code-size", "12px");
    for (const area of document.querySelectorAll(".fl-editor textarea")) {
      area.wrap = "soft";
    }
    document.dispatchEvent(new CustomEvent("fl-display-preferences", {
      bubbles: true,
      detail: { fontSize: 12, wrap: true, formats: {} },
    }));
  });
  await page.waitForFunction(() => document.documentElement.dataset.codeWrap === "on");
}

function paintMeasures(page) {
  return page.locator("#document").evaluate(() => {
    const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
    return Number(paint.dataset.lineMeasures ?? -1);
  });
}

test("перенос повторно мерит только изменённую строку", { timeout: 120_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    await enableWrap(page);
    const body = schemeCombinators(30);
    await fillEditor(page, body);
    await page.waitForFunction(() => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return Number(paint?.dataset.lineMeasures ?? 0) > 20;
    }, { timeout: 120_000 });
    const first = await paintMeasures(page);
    assert.ok(first > 20, `первая заливка ${first}`);

    const editAt = body.indexOf("// output") + "// output ".length;
    await page.evaluate((at) => {
      const area = document.querySelector("#document");
      area.focus({ preventScroll: true });
      area.setSelectionRange(at, at);
      const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertText",
        data: "z",
      }));
      if (!proceed || !document.execCommand("insertText", false, "z")) {
        throw new Error("вставка символа не сработала");
      }
    }, editAt);
    await page.waitForFunction((prev) => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return paint?.dataset.builds && Number(paint.dataset.lineMeasures ?? -1) >= 0 && paint.dataset.lineMeasures !== prev;
    }, String(first));

    const second = await paintMeasures(page);
    assert.ok(second <= 2, `после символа ${second}, ожидалось не больше 2 строк`);
    assert.ok(second < first / 4, `ожидалось сильное сокращение: ${second} vs ${first}`);
  } finally {
    await context.close();
  }
});

test("вставка и удаление перевода в начале не мерят неизменившийся хвост", { timeout: 120_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    await enableWrap(page);
    const body = Array.from({ length: 80 }, (_, index) => `line_${index}`).join("\n");
    await fillEditor(page, body);
    await page.waitForFunction(() => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return Number(paint?.dataset.lineMeasures ?? 0) >= 70;
    }, { timeout: 120_000 });
    const baseline = await paintMeasures(page);
    assert.ok(baseline >= 70, `первая заливка ${baseline}`);

    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.focus({ preventScroll: true });
      area.setSelectionRange(0, 0);
      const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertLineBreak",
        data: null,
      }));
      if (!proceed || !document.execCommand("insertLineBreak")) {
        throw new Error("Enter в начале не сработал");
      }
    });
    await page.waitForFunction((prev) => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return paint?.dataset.builds && paint.dataset.lineMeasures !== prev;
    }, String(baseline));
    const afterEnter = await paintMeasures(page);
    assert.ok(afterEnter <= 3, `после Enter ${afterEnter}, ожидалось не больше 3 строк`);
    assert.ok(afterEnter < baseline / 10, `ожидалось сильное сокращение после Enter: ${afterEnter} vs ${baseline}`);

    const buildsAfterEnter = await page.locator("#document").evaluate(() => document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds);
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.focus({ preventScroll: true });
      area.setSelectionRange(1, 1);
      const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "deleteContentBackward",
        data: null,
      }));
      if (!proceed || !document.execCommand("delete")) {
        throw new Error("Backspace не сработал");
      }
    });
    await page.waitForFunction((previous) => {
      const area = document.querySelector("#document");
      const paint = area.closest(".fl-editor").querySelector(".fl-editor__paint");
      return paint.dataset.builds !== previous && area.value.startsWith("line_0");
    }, buildsAfterEnter);
    const afterBackspace = await paintMeasures(page);
    assert.ok(afterBackspace <= 3, `после Backspace ${afterBackspace}, ожидалось не больше 3 строк`);
    assert.ok(afterBackspace < baseline / 10, `ожидалось сильное сокращение после Backspace: ${afterBackspace} vs ${baseline}`);
  } finally {
    await context.close();
  }
});

async function longUniqueLines(page) {
  const body = Array.from({ length: 80 }, (_, index) => `line_${index}`).join("\n");
  await fillEditor(page, body);
  await page.waitForFunction(() => {
    const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
    return Number(paint?.dataset.lineMeasures ?? 0) >= 70;
  }, { timeout: 120_000 });
  const baseline = await paintMeasures(page);
  assert.ok(baseline >= 70, `первая заливка ${baseline}`);
  return { body, baseline };
}

async function waitMeasuresChange(page, previous) {
  await page.waitForFunction((prev) => {
    const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
    return paint?.dataset.builds && paint.dataset.lineMeasures !== prev;
  }, String(previous));
  return paintMeasures(page);
}

test("после Enter первый символ не мерит весь хвост", { timeout: 120_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    await enableWrap(page);
    const { baseline } = await longUniqueLines(page);

    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.focus({ preventScroll: true });
      area.setSelectionRange(0, 0);
      const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertLineBreak",
        data: null,
      }));
      if (!proceed || !document.execCommand("insertLineBreak")) {
        throw new Error("Enter в начале не сработал");
      }
    });
    const enterMeasures = await waitMeasuresChange(page, baseline);
    assert.ok(enterMeasures <= 3, `после Enter ${enterMeasures}, ожидалось не больше 3 строк`);

    const buildsAfterEnter = await page.locator("#document").evaluate(() => document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds);
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.focus({ preventScroll: true });
      area.setSelectionRange(1, 1);
      const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertText",
        data: "z",
      }));
      if (!proceed || !document.execCommand("insertText", false, "z")) {
        throw new Error("вставка символа не сработала");
      }
    });
    await page.waitForFunction((previous) => {
      const area = document.querySelector("#document");
      const paint = area.closest(".fl-editor").querySelector(".fl-editor__paint");
      return paint.dataset.builds !== previous && area.value[1] === "z";
    }, buildsAfterEnter);
    const afterFirstChar = await paintMeasures(page);
    assert.ok(afterFirstChar <= 3, `после первого символа ${afterFirstChar}, ожидалось не больше 3 строк`);
    assert.ok(afterFirstChar < baseline / 10, `ожидалось сильное сокращение: ${afterFirstChar} vs ${baseline}`);
  } finally {
    await context.close();
  }
});

test("после Backspace первый символ не мерит весь хвост", { timeout: 120_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    await enableWrap(page);
    const { baseline } = await longUniqueLines(page);

    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.focus({ preventScroll: true });
      area.setSelectionRange(0, 0);
      const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertLineBreak",
        data: null,
      }));
      if (!proceed || !document.execCommand("insertLineBreak")) {
        throw new Error("Enter в начале не сработал");
      }
    });
    const afterEnter = await waitMeasuresChange(page, baseline);
    assert.ok(afterEnter <= 3, `после Enter ${afterEnter}, ожидалось не больше 3 строк`);

    const buildsAfterEnter = await page.locator("#document").evaluate(() => document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds);
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.focus({ preventScroll: true });
      area.setSelectionRange(1, 1);
      const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "deleteContentBackward",
        data: null,
      }));
      if (!proceed || !document.execCommand("delete")) {
        throw new Error("Backspace не сработал");
      }
    });
    await page.waitForFunction((previous) => {
      const area = document.querySelector("#document");
      const paint = area.closest(".fl-editor").querySelector(".fl-editor__paint");
      return paint.dataset.builds !== previous && area.value.startsWith("line_0");
    }, buildsAfterEnter);
    const afterBackspace = await paintMeasures(page);
    assert.ok(afterBackspace <= 3, `после Backspace ${afterBackspace}, ожидалось не больше 3 строк`);

    const buildsAfterBackspace = await page.locator("#document").evaluate(() => document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds);
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.focus({ preventScroll: true });
      area.setSelectionRange(0, 0);
      const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertText",
        data: "z",
      }));
      if (!proceed || !document.execCommand("insertText", false, "z")) {
        throw new Error("вставка символа не сработала");
      }
    });
    await page.waitForFunction((previous) => {
      const area = document.querySelector("#document");
      const paint = area.closest(".fl-editor").querySelector(".fl-editor__paint");
      return paint.dataset.builds !== previous && area.value[0] === "z";
    }, buildsAfterBackspace);
    const afterFirstChar = await paintMeasures(page);
    assert.ok(afterFirstChar <= 3, `после первого символа ${afterFirstChar}, ожидалось не больше 3 строк`);
    assert.ok(afterFirstChar < baseline / 10, `ожидалось сильное сокращение: ${afterFirstChar} vs ${baseline}`);
  } finally {
    await context.close();
  }
});

test("кнопка формата переиспользует измерения повторяющихся строк", { timeout: 120_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    await enableWrap(page);
    const body = schemeCombinators(40);
    await fillEditor(page, body);
    await page.waitForFunction(() => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return Number(paint?.dataset.lineMeasures ?? 0) >= 80;
    }, { timeout: 120_000 });
    await page.locator("#format").click();
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    const measures = await paintMeasures(page);
    assert.ok(measures <= 90, `после формата ${measures} измерений, ожидалось не больше 90 на ~240 строках`);
    assert.ok(measures < 200, `ожидалось существенно меньше полного документа: ${measures}`);
  } finally {
    await context.close();
  }
});

test("смена выбранной диагностики не запускает измерение строк", { timeout: 60_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    await enableWrap(page);
    const broken = "Arithmetic({})\nDecider({})";
    await fillEditor(page, broken);
    await page.waitForFunction(() => Number(
      document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint")?.dataset.lineMeasures,
    ) >= 1, { timeout: 60_000 });
    await page.locator("#status-list").click();
    await page.locator("#diagnostics-list [data-notice]").nth(1).waitFor();
    const before = await page.locator("#document").evaluate(() => {
      const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
      return { builds: paint.dataset.builds, measures: Number(paint.dataset.lineMeasures ?? -1) };
    });
    await page.locator("#diagnostics-list [data-notice]").nth(1).click();
    await page.waitForFunction((previous) => document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds !== previous, before.builds);
    const after = await paintMeasures(page);
    assert.equal(after, before.measures);
  } finally {
    await context.close();
  }
});