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
    const { baseline, builds } = await longUniqueLines(page);

    await page.locator("#document").evaluate((area) => {
      area.focus({ preventScroll: true });
      area.setSelectionRange(0, 0);
    });
    await page.keyboard.press("Enter");
    const afterEnter = await waitPaintRebuild(page, builds);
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
      return paint.dataset.builds !== previous && area.value.startsWith("arithmetic node_0");
    }, buildsAfterEnter);
    const afterBackspace = await paintMeasures(page);
    assert.ok(afterBackspace <= 3, `после Backspace ${afterBackspace}, ожидалось не больше 3 строк`);
    assert.ok(afterBackspace < baseline / 10, `ожидалось сильное сокращение после Backspace: ${afterBackspace} vs ${baseline}`);
  } finally {
    await context.close();
  }
});

async function longUniqueLines(page) {
  const body = schemeCombinators(30);
  await fillEditor(page, body);
  await page.waitForFunction(() => {
    const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
    return Number(paint?.dataset.lineMeasures ?? 0) > 20;
  }, { timeout: 120_000 });
  const baseline = await paintMeasures(page);
  assert.ok(baseline > 20, `первая заливка ${baseline}`);
  const builds = await page.locator("#document").evaluate(() => document.querySelector("#document")
    .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds);
  return { body, baseline, builds };
}

async function waitPaintRebuild(page, previousBuilds) {
  await page.waitForFunction((prev) => {
    const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
    return paint?.dataset.builds && paint.dataset.builds !== prev;
  }, previousBuilds, { timeout: 120_000 });
  return paintMeasures(page);
}

test("после Enter первый символ не мерит весь хвост", { timeout: 120_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    await enableWrap(page);
    const { baseline, builds } = await longUniqueLines(page);

    await page.locator("#document").evaluate((area) => {
      area.focus({ preventScroll: true });
      area.setSelectionRange(0, 0);
    });
    await page.keyboard.press("Enter");
    const enterMeasures = await waitPaintRebuild(page, builds);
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
    const { baseline, builds } = await longUniqueLines(page);

    await page.locator("#document").evaluate((area) => {
      area.focus({ preventScroll: true });
      area.setSelectionRange(0, 0);
    });
    await page.keyboard.press("Enter");
    const afterEnter = await waitPaintRebuild(page, builds);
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
      return paint.dataset.builds !== previous && area.value.startsWith("arithmetic node_0");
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

test("большой документ держит ограниченное число живых рядов", { timeout: 120_000 }, async () => {
  const { page, context } = await openConfigure(1440);
  try {
    const body = Array.from({ length: 520 }, (_, index) => `combo_${index} = Arithmetic({})`).join("\n");
    await fillEditor(page, body);
    await page.waitForFunction(() => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return Number(paint?.dataset.builds ?? 0) > 0 && Number(paint?.dataset.liveRows ?? 0) > 0;
    }, { timeout: 120_000 });
    const baseline = await page.locator("#document").evaluate(() => {
      const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
      return {
        liveRows: Number(paint.dataset.liveRows ?? 0),
        builds: paint.dataset.builds,
      };
    });
    assert.ok(baseline.liveRows < 160, `живых строк ${baseline.liveRows}`);

    const midLine = Math.floor(body.split("\n").length / 2);
    const at = body.split("\n").slice(0, midLine).join("\n").length;
    await page.evaluate(({ offset, line }) => {
      const area = document.querySelector("#document");
      area.focus({ preventScroll: true });
      const unit = Number.parseFloat(getComputedStyle(area).lineHeight) || 22;
      area.scrollTop = Math.max(0, (line - 2) * unit);
      area.setSelectionRange(offset, offset);
      const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertText",
        data: "z",
      }));
      if (!proceed || !document.execCommand("insertText", false, "z")) {
        throw new Error("вставка в середине не сработала");
      }
    }, { offset: at, line: midLine });
    await page.waitForFunction((prev) => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return paint?.dataset.builds && paint.dataset.builds !== prev;
    }, baseline.builds);
    const after = await page.locator("#document").evaluate(() => ({
      liveRows: Number(document.querySelector("#document").closest(".fl-editor")
        .querySelector(".fl-editor__paint").dataset.liveRows ?? 0),
      paintLines: Number(document.querySelector("#document").closest(".fl-editor")
        .querySelector(".fl-editor__paint").dataset.paintLines ?? 0),
    }));
    assert.ok(after.liveRows < 160, `после правки живых строк ${after.liveRows}`);
    assert.ok(after.paintLines < 160, `обработано строк ${after.paintLines}`);
  } finally {
    await context.close();
  }
});

test("прокрутка материализует новое окно без полного документа", { timeout: 180_000 }, async () => {
  const { page, context } = await openConfigure(1440);
  try {
    const body = Array.from({ length: 300 }, (_, index) => `row_${index}`).join("\n");
    await fillEditor(page, body);
    await page.waitForFunction(() => Number(document.querySelector("#document")
      ?.closest(".fl-editor")?.querySelector(".fl-editor__paint")?.dataset.liveRows) > 0);
    const before = await page.locator("#document").evaluate(() => {
      const area = document.querySelector("#document");
      return {
        live: Number(area.closest(".fl-editor").querySelector(".fl-editor__paint").dataset.liveRows),
        from: Number(area.closest(".fl-editor").querySelector(".fl-editor__paint").dataset.viewportFrom ?? 0),
      };
    });
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.scrollTop = area.scrollHeight;
    });
    await page.waitForFunction((prev) => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return Number(paint?.dataset.liveRows) > 0
        && Number(paint.dataset.viewportFrom ?? 0) > prev;
    }, before.from);
    const after = await page.locator("#document").evaluate(() => ({
      live: Number(document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint").dataset.liveRows),
      from: Number(document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint").dataset.viewportFrom),
    }));
    assert.ok(after.live < 200);
    assert.ok(after.from > before.from);
  } finally {
    await context.close();
  }
});

test("смена выбранной диагностики не запускает измерение строк", { timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1024, height: 900 } });
  await context.addInitScript(() => {
    window.__configAnalysisNoWorker = true;
  });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
  await page.waitForFunction(() => document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint"));
  try {
    await enableWrap(page);
    const broken = "Decider({ when_true: [{ signal: SSignal.Signals.signal_A, constant: 1.5 }] })\nArithmetic({})";
    await fillEditor(page, broken);
    await page.waitForFunction(() => document.documentElement.dataset.codeWrap === "on"
      && document.querySelector("#status-list")?.hidden === false
      && document.querySelector("#diagnostics-list [data-notice]"), { timeout: 60_000 });
    await page.locator("#status-list").click();
    await page.locator("#diagnostics-list [data-notice]").nth(1).waitFor();
    const before = await page.locator("#document").evaluate(() => {
      const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
      return { builds: paint.dataset.builds, measures: Number(paint.dataset.lineMeasures ?? -1) };
    });
    await page.locator("#diagnostics-list [data-notice]").nth(1).click();
    await page.waitForFunction((previous) => document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds !== previous, before.builds, { timeout: 60_000 });
    const after = await paintMeasures(page);
    assert.equal(after, before.measures);
  } finally {
    await context.close();
  }
});