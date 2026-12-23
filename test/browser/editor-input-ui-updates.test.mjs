/** Эпик 0020 · 0009: локальный путь ввода без лишнего renderView. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../fixtures/analysis-draft/draft-storage-key.mjs";
import { readAnalysisCounters, resetAnalysisCounters } from "./analysis-counter-probe.mjs";
import { fastAnalysisInitScript } from "./fast-analysis-hooks.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const SCHEME = `arithmetic double = new Arithmetic({
  green_input: green_1,
  green_output: green_1,
  left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.MUL,
  return: Signal.Signals.signal_B
})
`;

const SCENARIO_SOURCE = `export class SectionScenario extends EventCombinator {
  main() {
    if (this.tick === 1) Network.green_1.set(Signal.Signals.signal_A, 1);
    this.state.b = Network.green_1.get(Signal.Signals.signal_B);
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

async function openConfigure(init) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(fastAnalysisInitScript);
  if (init) {
    await context.addInitScript((payload) => {
      localStorage.setItem(payload.key, payload.raw);
    }, init);
  }
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
    && document.querySelector("#toolbar")?.dataset.playback === "paused");
  return { context, page, errors };
}

function schemeDraft(scheme, scenarioSource = SCENARIO_SOURCE) {
  return JSON.stringify({
    version: 1,
    revision: 1,
    scheme,
    scenario: {
      source: scenarioSource,
      everyTick: true,
      inputChanged: false,
      stateText: "{}",
      timeoutMs: "1000",
    },
    active: "s1",
    tree: [{
      id: "s1",
      type: "section",
      name: "Lab",
      scheme,
      scenario: {
        source: scenarioSource,
        everyTick: true,
        inputChanged: false,
        stateText: "{}",
        timeoutMs: "1000",
      },
    }],
  });
}

async function resetMetrics(page) {
  await page.evaluate(() => {
    document.__flSchemeInputMetrics.renderViewCalls = 0;
    document.__flSchemeInputMetrics.runChromeCalls = 0;
    document.__flSchemeInputMetrics.workbenchRefreshCalls = 0;
    performance.clearMeasures("fl-editor-render");
  });
}

async function readMetrics(page) {
  return page.evaluate(() => ({
    renderViewCalls: document.__flSchemeInputMetrics.renderViewCalls,
    runChromeCalls: document.__flSchemeInputMetrics.runChromeCalls,
    workbenchRefreshCalls: document.__flSchemeInputMetrics.workbenchRefreshCalls,
    renderMeasures: performance.getEntriesByName("fl-editor-render").length,
  }));
}

async function appendInput(page, text) {
  await page.evaluate((chunk) => {
    const area = document.querySelector("#document");
    area.focus();
    const end = area.value.length;
    area.setSelectionRange(end, end);
    area.setRangeText(chunk, end, end, "end");
    area.dispatchEvent(new InputEvent("input", {
      bubbles: true,
      inputType: "insertText",
      data: chunk,
    }));
  }, text);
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

test("UI-01: пробел и комментарий без renderView", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    await resetAnalysisCounters(page);
    const counterBase = await readAnalysisCounters(page);
    await resetMetrics(page);
    await appendInput(page, " ");
    await page.waitForFunction(() => document.querySelector("#document")?.value.endsWith(" "));
    let metrics = await readMetrics(page);
    assert.equal(metrics.renderViewCalls, 0);
    assert.equal(metrics.runChromeCalls, 0);
    assert.equal(metrics.workbenchRefreshCalls, 0);
    assert.equal(metrics.renderMeasures, 1);

    await resetMetrics(page);
    await appendInput(page, "// note");
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("// note"));
    metrics = await readMetrics(page);
    assert.equal(metrics.renderViewCalls, 0);
    assert.equal(metrics.renderMeasures, 1);
    const counterAfter = await readAnalysisCounters(page);
    assert.equal(counterAfter.inspectWork, counterBase.inspectWork, "BG-01: пробел без inspectSectionsWork");
    assert.equal(counterAfter.buildPlan, counterBase.buildPlan, "BG-01: комментарий без recalc");
    assert.equal(counterAfter.renderView, counterBase.renderView, "BG-01: лёгкий ввод без renderView");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-01: после шага пробел сбрасывает прогон одним runChrome", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await page.waitForFunction(() => document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false");
    await resetMetrics(page);
    await appendInput(page, " ");
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelector("#signal-panel")?.dataset.run === "none");
    const metrics = await readMetrics(page);
    assert.equal(metrics.renderViewCalls, 0);
    assert.equal(metrics.runChromeCalls, 1);
    assert.equal(metrics.workbenchRefreshCalls, 1);
    assert.equal(metrics.renderMeasures, 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-02: правки во время шага не возвращают старый тик", { timeout: 90_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    const before = await page.locator("#document").inputValue();
    void page.locator("#step").click();
    await page.waitForFunction(
      () => document.querySelector("#toolbar")?.getAttribute("aria-busy") === "true",
      null,
      { timeout: 2000 },
    ).catch(() => {});
    await resetMetrics(page);
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      for (const chunk of ["A", "B", "C"]) {
        const end = area.value.length;
        area.setSelectionRange(end, end);
        area.setRangeText(chunk, end, end, "end");
        area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: chunk }));
      }
    });
    await page.waitForFunction(() => document.querySelector("#document")?.value.endsWith("ABC")
      && document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false");
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    assert.equal(await page.locator("#signal-panel").getAttribute("data-run"), "none");
    await page.waitForTimeout(400);
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    assert.match(await page.locator("#document").inputValue(), /ABC$/);
    assert.notEqual(await page.locator("#document").inputValue(), before);
    const metrics = await readMetrics(page);
    assert.equal(metrics.renderViewCalls, 0);
    assert.equal(metrics.renderMeasures, 3);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-02: ошибка шага и гонка с правкой очищают прогон", { timeout: 90_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    const division = `Arithmetic({
  left_operand: { constant: 8 },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.DIV,
  return: Signal.Signals.signal_A
})`;
    await page.locator("#document").fill(division);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await page.locator("#step").click();
    await page.waitForFunction(() => (document.querySelector("#document-state")?.textContent ?? "").includes("Остановлено"));
    const failedTick = await page.locator("#tick-value").textContent();
    await page.evaluate(() => {
      document.querySelector("#step").click();
      const area = document.querySelector("#document");
      area.focus();
      const end = area.value.length;
      area.setSelectionRange(end, end);
      area.setRangeText("\n", end, end, "end");
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "\n" }));
    });
    await page.waitForTimeout(500);
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    assert.equal(await page.locator("#signal-panel").getAttribute("data-run"), "none");
    assert.equal(await page.locator("#toolbar").getAttribute("aria-busy"), "false");
    assert.notEqual(failedTick, "1");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-03: автопара, замена, вставка, IME и undo", { timeout: 120_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  const area = page.locator("#document");
  try {
    await area.fill("Arithmetic({ operation: ");
    await resetMetrics(page);
    await area.focus();
    await page.keyboard.press("(");
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("()"));
    let metrics = await readMetrics(page);
    assert.equal(metrics.renderViewCalls, 0);
    assert.ok(metrics.renderMeasures >= 1);

    const probeConstant = "constant probe = new Constant({ enabled: true, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] })";
    await page.evaluate((text) => {
      const area = document.querySelector("#document");
      area.focus();
      area.value = text;
      area.setSelectionRange(text.length, text.length);
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: text }));
    }, probeConstant);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    const replaced = await area.inputValue();
    await resetMetrics(page);
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      const token = "probe";
      const start = area.value.indexOf(token);
      area.focus();
      area.setSelectionRange(start, start + token.length);
      area.setRangeText("renamed", start, start + token.length, "end");
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "renamed" }));
    });
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("renamed")
      && !document.querySelector("#document")?.value.includes("probe"));
    metrics = await readMetrics(page);
    assert.equal(metrics.renderViewCalls, 0);

    const paste = "\n// pasted\n";
    await resetMetrics(page);
    await page.evaluate((chunk) => {
      const area = document.querySelector("#document");
      area.focus();
      const end = area.value.length;
      area.setSelectionRange(end, end);
      area.setRangeText(chunk, end, end, "end");
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: chunk }));
    }, paste);
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("// pasted"));
    metrics = await readMetrics(page);
    assert.equal(metrics.renderViewCalls, 0);

    await page.locator("#undo").click();
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("renamed")
      && !document.querySelector("#document")?.value.includes("// pasted"));
    await page.locator("#undo").click();
    await page.waitForFunction((source) => document.querySelector("#document")?.value === source, replaced);

    const beforeCompose = await area.inputValue();
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      const end = area.value.length;
      area.focus();
      area.setSelectionRange(end, end);
      area.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
      area.setRangeText("z", end, end, "end");
      area.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        inputType: "insertCompositionText",
        data: "z",
        isComposing: true,
      }));
      area.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "z" }));
    });
    await page.waitForFunction((previous) => document.querySelector("#document")?.value !== previous, beforeCompose);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-03: перезагрузка восстанавливает последний текст", { timeout: 90_000 }, async () => {
  const key = draftStorageKey("/factorio-ide/pages/configure/");
  const { page, context, errors } = await openConfigure();
  try {
    const marker = "\n// kept-after-input\n";
    await appendInput(page, marker);
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("kept-after-input"));
    const saved = await page.locator("#document").inputValue();
    await page.reload();
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    assert.equal(await page.locator("#document").inputValue(), saved);
    const raw = await page.evaluate((storageKey) => localStorage.getItem(storageKey), key);
    assert.match(raw ?? "", /kept-after-input/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-04: переименование блока, сценарий, сброс и навигация", { timeout: 180_000 }, async () => {
  const key = draftStorageKey("/factorio-ide/pages/configure/");
  const { page, context, errors } = await openConfigure({
    key,
    raw: schemeDraft(SCHEME),
  });
  try {
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("double"));
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");

    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.value = area.value.replaceAll("double", "twice");
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
    });
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("twice")
      && document.querySelector("#tick-value")?.textContent === "—");
    await page.locator("[data-work-view='events']").click();
    await page.waitForFunction(() => document.querySelector("#event-source")?.value.includes("SectionScenario"));
    assert.match(await page.locator("#document").inputValue(), /twice/);
    await page.locator("[data-work-view='code']").click();
    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelector("#signal-panel")?.dataset.run === "none"
      && document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.locator("[data-work-view='events']").click();
    assert.match(await page.locator("#event-source").inputValue(), /Network\.green_1/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});