/** Сброс и первая правка возвращают общий редактор к виду до запуска. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { waitEditorTopologyPublished } from "./analysis-topology-readiness.mjs";
import {
  PROFILE_FAST_MOCK,
  PROFILE_PRODUCTION,
  withBrowserProfile,
} from "./editor-browser-profile.mjs";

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

async function observe(page) {
  return page.evaluate(() => ({
    tick: document.querySelector("#tick-value")?.textContent ?? "",
    current: document.querySelector("#tick-value")?.dataset.current ?? "",
    run: document.querySelector("#signal-panel")?.dataset.run ?? "",
    playback: document.querySelector("#toolbar")?.dataset.playback ?? "",
    busy: document.querySelector("#toolbar")?.getAttribute("aria-busy") ?? "",
    backDisabled: document.querySelector("#back")?.disabled === true,
    resetDisabled: document.querySelector("#reset")?.disabled === true,
    play: document.querySelector("#play")?.getAttribute("aria-label") ?? "",
    values: [...document.querySelectorAll("#live-signals [data-value]")].map((node) => node.dataset.value),
    disclosures: document.querySelectorAll("[data-signal-disclosure]").length,
    indexes: [...document.querySelectorAll(".fl-combinator-index")].map((node) => node.textContent),
    networks: [...document.querySelectorAll("#live-signals .fl-live-signals__row[data-network]")].map((node) => `${node.dataset.scope ?? ""}:${node.dataset.network}`),
    state: document.querySelector("#document-state")?.textContent ?? "",
    filter: document.querySelector("#signal-filter")?.value ?? "",
    section: document.querySelector("[data-section-name]")?.textContent ?? "",
    text: document.querySelector("#document")?.value ?? "",
  }));
}

function assertIdle(actual, baseline) {
  assert.equal(actual.tick, "—");
  assert.equal(actual.current, "false");
  assert.equal(actual.run, "none");
  assert.equal(actual.playback, "paused");
  assert.equal(actual.busy, "false");
  assert.equal(actual.backDisabled, true);
  assert.equal(actual.play, "Запустить");
  assert.deepEqual(actual.values, []);
  assert.equal(actual.disclosures, 0);
  assert.deepEqual(actual.indexes, []);
  assert.deepEqual(actual.networks, baseline.networks);
  assert.equal(actual.filter, baseline.filter);
  assert.equal(actual.section, baseline.section);
  assert.equal(actual.run, baseline.run);
  assert.equal(actual.tick, baseline.tick);
}

async function openEditor(pathname, raw = "", { profile = PROFILE_FAST_MOCK } = {}) {
  const context = await browser.newContext(
    withBrowserProfile({ viewport: { width: 1280, height: 900 } }, profile),
  );
  if (raw) {
    await context.addInitScript((payload) => {
      localStorage.setItem(payload.key, payload.raw);
    }, { key: draftStorageKey(pathname), raw });
  }
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}${pathname}`);
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
    && document.querySelector("#tick-value")?.textContent === "—"
    && document.querySelector("#toolbar")?.dataset.playback === "paused");
  return { context, page, errors };
}

function constant(name, wire, value) {
  const portName = wire.startsWith("green") ? "green_output" : "red_output";
  return `constant ${name} = new Constant({
  enabled: true,
  ${portName}: ${wire},
  signals: [{ signal: Signal.Signals.signal_A, constant: ${value} }]
})`;
}

function multiDraft() {
  const scenario = {
    source: "export class Idle extends EventCombinator {\n  main() {}\n}\n",
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
  const tree = [
    {
      id: "s1",
      type: "section",
      name: "North",
      scheme: constant("north", "green_1", 2),
      scenario,
    },
    {
      id: "s2",
      type: "section",
      name: "South",
      scheme: constant("south", "red_1", 5),
      scenario,
    },
  ];
  return JSON.stringify({
    version: 1,
    revision: 1,
    scheme: tree[0].scheme,
    scenario,
    active: "s1",
    tree,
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

test("односекционный редактор очищает сброс и правку к виду до запуска", { timeout: 240_000 }, async () => {
  for (const pathname of ["/", "/factorio-ide/"]) {
    const { context, page, errors } = await openEditor(pathname);
    try {
      await page.locator("#signal-filter").fill("clock");
      const baseline = await observe(page);
      assert.equal(baseline.tick, "—");
      assert.equal(baseline.run, "none");
      assert.deepEqual(baseline.indexes, []);
      assert.equal(baseline.filter, "clock");

      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
        && document.querySelector(".fl-combinator-index"));
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
      const clock = page.locator("#live-signals .fl-live-signals__row[data-network='red_1'][data-channel='signal-clock']");
      await clock.locator("[data-signal-disclosure]").click();
      assert.equal(await clock.locator("[data-signal-disclosure]").getAttribute("aria-expanded"), "true");
      assert.equal(await page.locator("#back").isDisabled(), false);

      await page.locator("[data-work-view='events']").click();
      assert.equal(await page.locator("#tick-value").textContent(), "1");
      await page.locator("#document").focus();
      await page.keyboard.press("ArrowLeft");
      await page.locator("[data-work-view='code']").click();
      assert.equal(await page.locator("#tick-value").textContent(), "1");
      assert.equal(await page.locator("#signal-panel").getAttribute("data-run"), "current");

      await page.locator("#play").click();
      await page.waitForFunction(() => document.querySelector("#play")?.getAttribute("aria-label") === "Приостановить"
        && document.querySelector("#reset")?.disabled === true);
      const moving = await page.locator("#tick-value").textContent();
      await page.locator("#play").click();
      await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused"
        && document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false");
      assert.equal(await page.locator("#tick-value").textContent(), moving);
      assert.equal(await page.locator("#reset").isDisabled(), false);
      assert.equal(await page.locator("#signal-panel").getAttribute("data-run"), "current");

      const text = await page.locator("#document").inputValue();
      await page.locator("#reset").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—");
      await page.locator("#reset").click();
      const cleared = await observe(page);
      assertIdle(cleared, baseline);
      assert.equal(cleared.text, text);
      assert.equal(cleared.state, "Код проверен");
      assert.equal(await page.evaluate(() => document.activeElement?.id), "reset");

      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
        && document.querySelector("#tick-value")?.dataset.current === "true");
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");

      await page.locator("#document").focus();
      await page.keyboard.press("End");
      await page.keyboard.type(" ");
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
        && document.querySelector("#signal-panel")?.dataset.run === "none"
        && document.querySelectorAll(".fl-combinator-index").length === 0
        && document.querySelectorAll("[data-signal-disclosure]").length === 0);
      const edited = await observe(page);
      assertIdle(edited, baseline);
      assert.notEqual(edited.text, text);
      assert.equal(await page.locator("#undo").isDisabled(), false);
      await page.locator("#undo").click();
      await page.waitForFunction((source) => document.querySelector("#document")?.value === source, text);
      const undone = await observe(page);
      assertIdle(undone, baseline);
      assert.equal(undone.text, text);
      await page.locator("#redo").click();
      await page.waitForFunction((source) => document.querySelector("#document")?.value !== source, text);
      assertIdle(await observe(page), baseline);

      await page.locator("#undo").click();
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
      await page.evaluate(() => {
        const area = document.querySelector("#document");
        area.focus();
        area.setSelectionRange(area.value.length, area.value.length);
        area.setRangeText("\n", area.value.length, area.value.length, "end");
        area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: "\n" }));
      });
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—");
      assertIdle(await observe(page), baseline);

      await page.locator("#undo").click();
      await page.locator("#document").focus();
      await page.keyboard.press("Control+End");
      await page.keyboard.press("Tab");
      await page.waitForFunction(() => document.querySelector("#document")?.value.includes("\t")
        && document.querySelector("#tick-value")?.textContent === "—");
      assertIdle(await observe(page), baseline);

      await page.locator("#undo").click();
      const compact = "Constant({enabled:true,red_output:red_1,signals:[{signal:Signal.Signals.signal_A,constant:4}]})";
      await page.locator("#document").fill(compact);
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
      await page.locator("#format").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
        && document.querySelector("#document")?.value.includes("enabled: true"));
      const formatted = await observe(page);
      assert.equal(formatted.tick, "—");
      assert.equal(formatted.run, "none");
      assert.deepEqual(formatted.indexes, []);
      assert.equal(formatted.filter, "clock");

      await page.locator("#document").fill(text);
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
      await page.locator("#document").focus();
      await page.keyboard.press("Control+End");
      await page.keyboard.type("Dec", { delay: 20 });
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
        && document.querySelector("[data-suggest='caret'] [data-active='true']")?.dataset.value === "Decider");
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => document.querySelector("#document")?.value.includes("Decider"));
      assert.equal(await page.locator("#tick-value").textContent(), "—");
      assert.equal(await page.locator("#signal-panel").getAttribute("data-run"), "none");

      await page.locator("#document").fill(text);
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
      await page.locator("[data-work-view='events']").click();
      assert.equal(await page.locator("#tick-value").textContent(), "0");
      await page.locator("#event-source").focus();
      await page.keyboard.press("Control+End");
      await page.keyboard.type("\n");
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
        && document.querySelector("#signal-panel")?.dataset.run === "none");

      const division = `Arithmetic({
  left_operand: { constant: 8 },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.DIV,
  return: Signal.Signals.signal_A
})`;
      await page.locator("[data-work-view='code']").click();
      await page.locator("#document").fill(division);
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
      await page.locator("#step").click();
      await page.waitForFunction(() => (document.querySelector("#document-state")?.textContent ?? "").includes("Остановлено"));
      assert.equal(await page.locator("#reset").isDisabled(), false);
      await page.locator("#reset").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
        && document.querySelector("#document-state")?.textContent === "Код проверен"
        && document.querySelector("#toolbar")?.dataset.playback === "paused");
      assert.equal(await page.locator("#document").inputValue(), division);

      await page.locator("#document").fill(text);
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
      await page.evaluate(() => {
        document.querySelector("#step").click();
        const area = document.querySelector("#document");
        area.focus();
        area.setRangeText("\n", area.value.length, area.value.length, "end");
        area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "\n" }));
      });
      await page.waitForTimeout(500);
      const raced = await observe(page);
      assert.equal(raced.tick, "—");
      assert.equal(raced.run, "none");
      assert.equal(raced.busy, "false");
      assert.equal(raced.playback, "paused");
      assert.deepEqual(raced.indexes, []);
      assert.deepEqual(raced.values, []);
      await page.locator("#undo").click();
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
        && document.querySelector("#tick-value")?.dataset.current === "true");
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");

      await page.locator("#live-signals [data-signal-disclosure]").first().focus();
      await page.evaluate(() => {
        const area = document.querySelector("#document");
        area.value = `${area.value}\n`;
        area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "\n" }));
      });
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
        && document.activeElement?.id === "document");
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("ввод без фокуса остаётся в истории и диагностике", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openEditor("/");
  try {
    const lines = `${Array.from({ length: 60 }, (_, index) => `// row ${index}`).join("\n")}\n`;
    const field = page.locator("#document");
    await field.fill(lines);
    await page.waitForFunction((value) => document.querySelector("#document")?.value === value
      && document.querySelector("#editor-status")?.dataset.revision !== ""
      && document.querySelector("#document-state")?.textContent === "Код проверен", lines);
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.blur();
      area.value = "Arith";
      area.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        inputType: "insertText",
        data: "Arith",
      }));
    });
    await page.waitForFunction(() => {
      const area = document.querySelector("#document");
      const status = document.querySelector("#editor-status");
      const label = document.querySelector("#status-list")?.getAttribute("aria-label") ?? "";
      return area?.value === "Arith"
        && status?.dataset.kind === "error"
        && status.dataset.revision !== ""
        && label.includes("ошибк");
    });
    const edited = await observe(page);
    assert.equal(edited.tick, "—");
    assert.equal(edited.run, "none");
    assert.equal(edited.playback, "paused");
    assert.deepEqual(edited.indexes, []);
    assert.equal(edited.text, "Arith");
    await page.locator("#undo").click();
    assert.equal(await field.inputValue(), lines);
    assert.equal(await page.locator("#document-state").textContent(), "Код проверен");
    await page.locator("#redo").click();
    await page.waitForFunction(() => document.querySelector("#document")?.value === "Arith"
      && document.querySelector("#editor-status")?.dataset.kind === "error");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("многосекционный прогон очищается тем же способом", { timeout: 120_000 }, async () => {
  const { context, page, errors } = await openEditor("/", multiDraft(), { profile: PROFILE_PRODUCTION });
  try {
    await page.locator("[data-section-name]").waitFor();
    assert.equal(await page.locator("[data-section-name]").innerText(), "North");
    await page.locator("#signal-filter").fill("green");
    await waitEditorTopologyPublished(page, undefined, { requireNetworkBlocks: true });
    const networkBlocks = await page.locator("#live-signals [data-signal-body] .fl-network-block").count();
    assert.ok(networkBlocks > 0, "после фильтра green сети не пусты");
    const baseline = await observe(page);
    assert.equal(baseline.tick, "—");
    assert.equal(baseline.run, "none");

    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
      && document.querySelector("#live-signals [data-value]"));
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1"
      && document.querySelector(".fl-combinator-index"));
    const section = await page.locator("[data-section-name]").innerText();
    const scheme = await page.locator("#document").inputValue();

    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#reset")?.disabled === true
      && document.querySelector("#play")?.getAttribute("aria-label") === "Приостановить");
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false"
      && document.querySelector("#toolbar")?.dataset.playback === "paused");
    assert.equal(await page.locator("#reset").isDisabled(), false);
    const paused = await page.locator("#tick-value").textContent();
    assert.notEqual(paused, "—");

    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—");
    const cleared = await observe(page);
    assertIdle(cleared, baseline);
    assert.equal(cleared.text, scheme);
    assert.equal(cleared.section, section);
    assert.equal(cleared.state, "Код проверен");

    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    await page.locator("#document").focus();
    await page.keyboard.type(" ");
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelector("#signal-panel")?.dataset.run === "none"
      && document.querySelectorAll(".fl-combinator-index").length === 0);
    const edited = await observe(page);
    assertIdle(edited, baseline);
    assert.equal(edited.section, "North");
    assert.notEqual(edited.text, scheme);

    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
      || (document.querySelector("#tick-value")?.textContent ?? "") !== "—");
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
