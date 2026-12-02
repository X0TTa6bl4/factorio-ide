/** Панели кода и сетей: одна таблица, история и фокус при смене ширины. */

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

async function openEditor(width, height, pathname) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}${pathname}`);
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
  return { page, context, errors };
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

test("переключение панелей сохраняет схему, историю и одну таблицу", { timeout: 90_000 }, async () => {
  for (const pathname of ["/", "/pages/configure/"]) {
    const { page, context, errors } = await openEditor(1280, 800, pathname);
    try {
      assert.equal(await page.locator('[role="tablist"]').count(), 0);
      assert.equal(await page.locator("#open-events").count(), 0);
      assert.equal(await page.locator("#code-panel > .fl-panel__head [role='group'] [data-work-view]").count(), 3);
      const viewButtons = page.locator("#code-panel > .fl-panel__head [data-work-view]");
      assert.deepEqual(await viewButtons.evaluateAll((nodes) => nodes.map((node) => node.tagName)), ["BUTTON", "BUTTON", "BUTTON"]);
      assert.deepEqual(await viewButtons.evaluateAll((nodes) => nodes.map((node) => node.className)), [
        "fl-button fl-button--quiet",
        "fl-button fl-button--quiet",
        "fl-button fl-button--quiet",
      ]);
      assert.equal(await page.locator("#toolbar #undo").count(), 0);
      assert.equal(await page.locator("#live-signals").count(), 1);
      assert.equal(await page.locator("#document").count(), 1);
      assert.equal(await page.locator("#gutter").count(), 1);

      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
      const before = await page.evaluate(() => {
        document.querySelector("#document").dataset.panelMark = "kept";
        document.querySelector("#live-signals").dataset.panelMark = "kept";
        return {
          tick: document.querySelector("#tick-value").textContent,
          text: document.querySelector("#document").value,
          rows: document.querySelectorAll("#live-signals tr").length,
        };
      });
      await page.locator('[data-work-view="networks"]').click();
      assert.equal(await page.locator("#networks-column").isHidden(), true);
      assert.equal(await page.locator("#code-panel").isHidden(), false);
      assert.equal(await page.locator('[data-work-view="networks"]').getAttribute("aria-expanded"), "false");
      assert.equal(await page.locator('[data-work-view="code"]').getAttribute("aria-expanded"), "true");
      const hidden = await page.evaluate(() => ({
        tick: document.querySelector("#tick-value").textContent,
        text: document.querySelector("#document").value,
        rows: document.querySelectorAll("#live-signals tr").length,
        area: document.querySelector("#document").dataset.panelMark,
        table: document.querySelector("#live-signals").dataset.panelMark,
      }));
      assert.equal(hidden.tick, before.tick);
      assert.equal(hidden.text, before.text);
      assert.equal(hidden.rows, before.rows);
      assert.equal(hidden.area, "kept");
      assert.equal(hidden.table, "kept");
      await page.locator('[data-work-view="networks"]').click();
      assert.equal(await page.locator("#networks-column").isHidden(), false);

      const area = page.locator("#document");
      await area.focus();
      await area.evaluate((node) => node.setSelectionRange(node.value.length, node.value.length));
      await page.keyboard.type("Q");
      const edited = `${before.text}Q`;
      assert.equal(await area.inputValue(), edited);
      await page.locator('[data-work-view="networks"]').click();
      await page.locator("#undo").click();
      assert.equal(await area.inputValue(), before.text);
      assert.equal(await page.locator("#redo").isDisabled(), false);
      await page.locator("#redo").click();
      assert.equal(await area.inputValue(), edited);
      assert.equal(await page.locator("#live-signals").count(), 1);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("узкая ширина показывает одну панель и не теряет фокус при resize", { timeout: 90_000 }, async () => {
  const { page, context, errors } = await openEditor(390, 700, "/");
  try {
    assert.equal(await page.locator("#code-panel").isHidden(), false);
    assert.equal(await page.locator("#networks-column").isHidden(), true);
    assert.equal(await page.locator('[data-work-view="code"]').getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator('[data-work-view="networks"]').getAttribute("aria-expanded"), "false");
    const narrowUndo = await page.locator("#undo").boundingBox();
    assert.ok(narrowUndo.x >= 0 && narrowUndo.y >= 0);
    assert.ok(narrowUndo.x + narrowUndo.width <= 391);
    assert.ok(narrowUndo.y + narrowUndo.height <= 701);

    await page.locator('[data-work-view="networks"]').click();
    assert.equal(await page.locator("#code-panel").isHidden(), false);
    assert.equal(await page.locator("#scheme-view").isHidden(), true);
    assert.equal(await page.locator("#code-panel .fl-panel__head [data-work-view='code']").isVisible(), true);
    assert.equal(await page.locator("#networks-column").isHidden(), false);
    assert.equal(await page.locator("#live-signals").count(), 1);
    await page.locator('[data-work-view="code"]').click();
    assert.equal(await page.locator("#scheme-view").isHidden(), false);

    await page.locator("#document").focus();
    await page.setViewportSize({ width: 1440, height: 800 });
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#networks-column")).display !== "none"
      && document.activeElement?.id === "document");
    assert.equal(await page.locator("#code-panel").isHidden(), false);

    await page.locator("#signal-filter").focus();
    await page.setViewportSize({ width: 390, height: 700 });
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#scheme-view")).display === "none"
      && getComputedStyle(document.querySelector("#code-panel")).display !== "none"
      && document.activeElement?.id === "signal-filter");
    assert.equal(await page.locator("#networks-column").isHidden(), false);
    const text = await page.locator("#document").inputValue();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#code-panel")).display !== "none"
      && getComputedStyle(document.querySelector("#networks-column")).display !== "none"
      && document.activeElement?.id === "signal-filter");
    assert.equal(await page.locator("#document").inputValue(), text);
    const scrolled = await page.evaluate(() => {
      const scroller = document.scrollingElement;
      const before = scroller.scrollTop;
      scroller.scrollTop = before + 200;
      const moved = scroller.scrollTop > before + 1;
      scroller.scrollTop = before;
      return moved;
    });
    assert.equal(scrolled, false);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("грубый указатель увеличивает кнопки истории", { timeout: 60_000 }, async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 800 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const errors = track(page);
  try {
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    const coarse = await page.evaluate(() => window.matchMedia("(pointer: coarse)").matches);
    assert.equal(coarse, true);
    const box = await page.locator("#undo").boundingBox();
    const play = await page.locator("#play").boundingBox();
    assert.equal(Math.round(box.width), 26);
    assert.equal(Math.round(box.height), 26);
    assert.ok(Math.abs(box.width - play.width) <= 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("три представления одной страницы держат тексты, историю и таблицу режима", { timeout: 180_000 }, async () => {
  for (const pathname of ["/", "/pages/configure/"]) {
    const { page, context, errors } = await openEditor(1280, 800, pathname);
    try {
      const address = page.url();
      const controls = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll("#code-panel > .fl-panel__head [data-work-view]")];
        const ids = buttons.map((button) => button.getAttribute("aria-controls"));
        return {
          labels: buttons.map((button) => button.textContent.trim()),
          ids,
          unique: new Set(ids).size === ids.length,
          present: ids.every((id) => document.getElementById(id)),
          tables: document.querySelectorAll("#live-signals").length,
          headInside: document.querySelector("#code-panel > .fl-panel__head") !== null,
          separateHead: document.querySelector("[data-workbench] > .fl-panel__head") === null,
        };
      });
      assert.deepEqual(controls.labels, ["Код", "Сети", "События"]);
      assert.equal(controls.unique, true);
      assert.equal(controls.present, true);
      assert.equal(controls.tables, 1);
      assert.equal(controls.headInside, true);
      assert.equal(controls.separateHead, true);

      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
      const circuitRows = await page.locator("#live-signals tr[data-network]").count();
      assert.ok(circuitRows > 0, pathname);
      const scheme = await page.locator("#document").inputValue();
      await page.locator("[data-work-view='events']").click();
      assert.equal(page.url(), address);
      assert.equal(await page.locator("#live-signals tr[data-network]").count(), circuitRows);
      assert.equal(await page.locator("#tick-value").textContent(), "0");
      await page.locator("[data-work-view='code']").click();
      assert.equal(await page.locator("#live-signals tr[data-network]").count(), circuitRows);
      assert.equal(await page.locator("#tick-value").textContent(), "0");
      await page.locator("#document").focus();
      await page.locator("#document").evaluate((node) => node.setSelectionRange(node.value.length, node.value.length));
      await page.keyboard.type("Q");
      const editedScheme = `${scheme}Q`;

      await page.locator("[data-work-view='events']").click();
      assert.equal(page.url(), address);
      assert.equal(await page.locator("#code-panel > .fl-panel__head").isVisible(), true);
      assert.equal(await page.locator("#scheme-view").isHidden(), true);
      assert.equal(await page.locator("#events-view").isHidden(), false);
      assert.equal(await page.locator("#signal-mode").textContent(), "События");
      assert.equal(await page.locator("#signal-panel").getAttribute("data-source"), "events");
      assert.equal(await page.locator("#signal-panel").getAttribute("data-run"), "stale");
      assert.ok(await page.locator("#live-signals tr[data-network]").count() > 0);

      const script = await page.locator("#event-source").inputValue();
      assert.match(script, /class Arrival/);
      await page.locator("#event-settings").evaluate((node) => {
        node.open = true;
      });
      await page.locator("#event-every-tick").uncheck();
      const withRun = await page.locator("#document").inputValue();
      assert.match(withRun, /every_tick: false/);
      assert.match(withRun, /Q$/);
      await page.locator("#event-source").fill(`${script}\n// mark`);
      await page.locator("#undo").click();
      assert.equal(await page.locator("#event-source").inputValue(), script);
      assert.equal(await page.locator("#document").inputValue(), withRun);
      await page.locator("#redo").click();
      assert.match(await page.locator("#event-source").inputValue(), /\/\/ mark/);

      await page.locator("[data-work-view='code']").click();
      assert.equal(page.url(), address);
      assert.equal(await page.locator("#signal-mode").textContent(), "Схема");
      assert.equal(await page.locator("#document").inputValue(), withRun);
      await page.locator("#undo").click();
      assert.equal(await page.locator("#document").inputValue(), editedScheme);
      assert.equal(await page.locator("#event-every-tick").isChecked(), true);
      await page.locator("#undo").click();
      assert.equal(await page.locator("#document").inputValue(), scheme);
      assert.match(await page.locator("#event-source").inputValue(), /\/\/ mark/);
      await page.locator("[data-work-view='events']").click();
      await page.locator("#event-every-tick").uncheck();
      const savedScheme = await page.locator("#document").inputValue();
      assert.match(savedScheme, /every_tick: false/);

      const draftKey = "f-logic.draft.v1:/:workbench";
      await page.waitForFunction((key) => {
        const raw = localStorage.getItem(key);
        if (!raw) return false;
        const stored = JSON.parse(raw);
        return stored.scheme?.includes("constant: 3")
          && stored.scenario?.source?.includes("// mark")
          && stored.scenario?.everyTick === false;
      }, draftKey);
      const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), draftKey);
      assert.equal(stored.scheme.includes("// mark"), false);
      assert.match(stored.scheme, /Constant|Circuit|Arithmetic|wire/);
      await page.reload();
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
      assert.equal(await page.locator("#document").inputValue(), savedScheme);
      assert.match(await page.locator("#event-source").inputValue(), /class Arrival/);
      assert.match(await page.locator("#event-source").inputValue(), /\/\/ mark/);
      assert.equal(await page.locator("#event-every-tick").isChecked(), false);
      assert.equal(await page.locator("#tick-value").textContent(), "—");
      await page.locator("#event-every-tick").evaluate((node) => {
        node.checked = true;
      });

      await page.locator("[data-work-view='events']").click();
      const circuitTick = await page.locator("#tick-value").textContent();
      assert.equal(await page.locator("#live-signals").count(), 1);
      assert.equal(await page.locator("#red-body").count(), 0);
      await page.locator("[data-work-view='networks']").click();
      await page.locator("[data-work-view='networks']").click();
      await page.locator("[data-work-view='code']").click();
      await page.locator("[data-work-view='events']").click();
      assert.equal(await page.locator("#tick-value").textContent(), circuitTick);
      assert.equal(page.url(), address);

      await page.locator("#event-source").fill("export class Bad extends EventCombinator {\n  main(\n}\n");
      await page.waitForFunction(() => document.querySelector("[data-event-diagnostic-toggle]")?.hidden === false);
      assert.match(await page.locator("[data-event-status-line]").textContent(), /Ошибки/);
      assert.equal(await page.locator("#tick-value").textContent(), circuitTick);

      await page.locator("#event-source").focus();
      await page.setViewportSize({ width: 900, height: 700 });
      await page.waitForFunction(() => window.matchMedia("(max-width: 900px)").matches
        && document.querySelector("#events-view").hidden === false
        && document.querySelector("#networks-column").hidden === true
        && document.activeElement?.id === "event-source");
      assert.equal(await page.locator("#code-panel > .fl-panel__head").isVisible(), true);
      await page.setViewportSize({ width: 901, height: 700 });
      await page.waitForFunction(() => !window.matchMedia("(max-width: 900px)").matches
        && document.querySelector("#events-view").hidden === false
        && document.querySelector("#networks-column").hidden === false
        && document.activeElement?.id === "event-source");
      assert.equal(await page.locator("#document").inputValue(), savedScheme);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});
