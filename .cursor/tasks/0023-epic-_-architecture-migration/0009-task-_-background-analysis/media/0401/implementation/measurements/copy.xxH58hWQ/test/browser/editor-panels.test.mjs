/** Панели кода и сетей: одна таблица, история и фокус при смене ширины. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { followEditorLink } from "./app-dialog-helpers.mjs";
import { APP_TABLIST } from "./settings-screen-helpers.mjs";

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
  await context.addInitScript(() => {
    window.__configAnalysisNoWorker = true;
    window.__topologyDebounceMs = 0;
  });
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
      assert.equal(await page.locator(APP_TABLIST).count(), 0);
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
          rows: document.querySelectorAll("#live-signals .fl-live-signals__row").length,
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
        rows: document.querySelectorAll("#live-signals .fl-live-signals__row").length,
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
      const circuitRows = await page.locator("#live-signals .fl-live-signals__row[data-network]").count();
      assert.ok(circuitRows > 0, pathname);
      const scheme = await page.locator("#document").inputValue();
      await page.locator("[data-work-view='events']").click();
      assert.equal(page.url(), address);
      assert.equal(await page.locator("#live-signals .fl-live-signals__row[data-network]").count(), circuitRows);
      assert.equal(await page.locator("#tick-value").textContent(), "0");
      await page.locator("[data-work-view='code']").click();
      assert.equal(await page.locator("#live-signals .fl-live-signals__row[data-network]").count(), circuitRows);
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
      assert.equal(await page.locator("#signal-mode").count(), 0);
      assert.equal(await page.locator("#signal-panel").getAttribute("data-source"), "events");
      assert.equal(await page.locator("#signal-panel").getAttribute("data-run"), "none");
      assert.equal(await page.locator("#tick-value").textContent(), "—");
      assert.equal(await page.locator("#live-signals [data-value]").count(), 0);

      const script = await page.locator("#event-source").inputValue();
      assert.match(script, /Block \{/);
      await page.locator("#event-settings").evaluate((node) => {
        node.open = true;
      });
      const withRun = await page.locator("#document").inputValue();
      assert.equal(withRun, editedScheme);
      assert.equal(withRun.includes("every_tick"), false);
      await page.locator("#event-source").fill(`${script}\n// mark`);
      await page.locator("#undo").click();
      assert.equal(await page.locator("#event-source").inputValue(), script);
      assert.equal(await page.locator("#document").inputValue(), withRun);
      await page.locator("#redo").click();
      assert.match(await page.locator("#event-source").inputValue(), /\/\/ mark/);

      await page.locator("[data-work-view='code']").click();
      assert.equal(page.url(), address);
      assert.equal(await page.locator("#signal-mode").count(), 0);
      assert.equal(await page.locator("#signal-panel").getAttribute("data-source"), "scheme");
      assert.equal(await page.locator("#document").inputValue(), editedScheme);
      await page.locator("#undo").click();
      assert.equal(await page.locator("#document").inputValue(), scheme);
      assert.match(await page.locator("#event-source").inputValue(), /\/\/ mark/);
      await page.locator("[data-work-view='events']").click();
      const savedScheme = await page.locator("#document").inputValue();
      assert.match(savedScheme, /signal_clock/);
      assert.equal(savedScheme.includes("every_tick"), false);

      const draftKey = "f-logic.draft.v1:/:workbench";
      await page.waitForFunction((key) => {
        const raw = localStorage.getItem(key);
        if (!raw) return false;
        const stored = JSON.parse(raw);
        return stored.scheme?.includes("signal_clock")
          && stored.scenario?.source?.includes("// mark")
          && stored.scenario?.everyTick === true;
      }, draftKey);
      const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), draftKey);
      assert.equal(stored.scheme.includes("// mark"), false);
      assert.match(stored.scheme, /Constant|Circuit|Arithmetic|wire/);
      await page.reload();
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
      assert.equal(await page.locator("#document").inputValue(), savedScheme);
      assert.match(await page.locator("#event-source").inputValue(), /Block \{/);
      assert.match(await page.locator("#event-source").inputValue(), /\/\/ mark/);
      assert.equal(await page.locator("#tick-value").textContent(), "—");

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
      await page.waitForFunction(() => document.querySelector("[data-event-diagnostic-toggle]")?.hidden === false
        && document.querySelector("[data-event-diagnostic-count]")?.textContent === "1");
      assert.equal((await page.locator("[data-event-status-line]").textContent()).trim(), "");
      assert.match(await page.locator("[data-event-diagnostic-toggle]").getAttribute("aria-label"), /1 ошибка/);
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

function rgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255})`;
}

test("шапки колонок, значки представлений и кнопка дерева", { timeout: 180_000 }, async () => {
  for (const pathname of ["/", "/pages/configure/"]) {
    const { page, context, errors } = await openEditor(1440, 900, pathname);
    try {
      const geometry = await page.evaluate(() => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        const styleOf = (selector) => getComputedStyle(document.querySelector(selector));
        const titles = ["#project-tree .fl-project-tree__title", "#signals-title"].map((selector) => {
          const node = document.querySelector(selector);
          const rect = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return {
            top: rect.top,
            bottom: rect.bottom,
            fontSize: style.fontSize,
            lineHeight: style.lineHeight,
            weight: style.fontWeight,
          };
        });
        const head = box("#code-panel > .fl-panel__head");
        const views = [...document.querySelectorAll("#code-panel > .fl-panel__head [data-work-view]")];
        const viewBoxes = views.map((node) => node.getBoundingClientRect());
        const code = document.querySelector("[data-work-view='code']");
        const networks = document.querySelector("[data-work-view='networks']");
        const events = document.querySelector("[data-work-view='events']");
        const editor = box("#scheme-view .fl-editor");
        const buttons = [...document.querySelectorAll("#code-panel > .fl-panel__head button")]
          .filter((node) => node.offsetParent)
          .map((node) => node.getBoundingClientRect());
        const edit = [...document.querySelectorAll(".fl-work-edit button")].map((node) => node.getAttribute("aria-label"));
        return {
          titles,
          insetLeft: viewBoxes[0].left - head.left,
          insetRight: head.right - box("#redo").right,
          gaps: viewBoxes.slice(1).map((rect, index) => rect.left - viewBoxes[index].right),
          code: { width: viewBoxes[0].width, height: viewBoxes[0].height, padding: getComputedStyle(code).padding, icon: code.querySelector("svg") !== null, controls: code.getAttribute("aria-controls") },
          networksOpen: networks.getAttribute("aria-expanded"),
          eventsOpen: events.getAttribute("aria-expanded"),
          codePaint: { color: getComputedStyle(code).color, background: getComputedStyle(code).backgroundColor },
          eventsPaint: { color: getComputedStyle(events).color, background: getComputedStyle(events).backgroundColor },
          editorGap: editor.top - Math.max(...buttons.map((rect) => rect.bottom)),
          edit,
          treeCount: document.querySelectorAll("[data-tree-open]").length,
          treeInBar: document.querySelector(".fl-section-bar [data-tree-open]") !== null,
          treeVisible: styleOf("[data-tree-open]").display !== "none",
          editorWidth: editor.width,
        };
      });
      assert.equal(geometry.titles.every((title) => title.fontSize === "14px" && title.lineHeight === "20px" && title.weight === "650"), true, pathname);
      const tops = geometry.titles.map((title) => title.top);
      const bottoms = geometry.titles.map((title) => title.bottom);
      assert.ok(Math.max(...tops) - Math.min(...tops) <= 1, `${pathname} ${JSON.stringify(geometry.titles)}`);
      assert.ok(Math.max(...bottoms) - Math.min(...bottoms) <= 1, `${pathname} baselines`);
      assert.ok(Math.abs(geometry.insetLeft - 6) <= 1, `${pathname} left ${geometry.insetLeft}`);
      assert.ok(Math.abs(geometry.insetRight - 6) <= 1, `${pathname} right ${geometry.insetRight}`);
      assert.ok(geometry.gaps.every((gap) => Math.abs(gap - 4) <= 1), `${pathname} ${geometry.gaps}`);
      assert.equal(geometry.code.width, 36, pathname);
      assert.equal(geometry.code.height, 36, pathname);
      assert.equal(geometry.code.padding, "4px", pathname);
      assert.equal(geometry.code.icon, true, pathname);
      assert.equal(geometry.code.controls, "scheme-view", pathname);
      assert.equal(geometry.networksOpen, "true", pathname);
      assert.equal(geometry.eventsOpen, "false", pathname);
      assert.equal(geometry.codePaint.color, rgb("#e7b66c"), pathname);
      assert.equal(geometry.codePaint.background, rgb("#292e28"), pathname);
      assert.equal(geometry.eventsPaint.color, rgb("#a8b19f"), pathname);
      assert.equal(geometry.eventsPaint.background, "rgba(0, 0, 0, 0)", pathname);
      assert.ok(Math.abs(geometry.editorGap - 8) <= 1, `${pathname} gap ${geometry.editorGap}`);
      assert.deepEqual(geometry.edit, ["Дерево", "Форматировать код", "Отменить правку", "Повторить правку"], pathname);
      assert.equal(geometry.treeCount, 1, pathname);
      assert.equal(geometry.treeInBar, false, pathname);
      assert.equal(geometry.treeVisible, false, pathname);

      await page.locator("[data-work-view='events']").hover();
      await page.waitForFunction((color) => getComputedStyle(document.querySelector("[data-work-view='events']")).backgroundColor === color, rgb("#32382f"));

      await page.locator("[data-work-view='networks']").click();
      const closed = await page.evaluate(() => {
        const editor = document.querySelector("#scheme-view .fl-editor").getBoundingClientRect();
        const networks = document.querySelector("[data-work-view='networks']");
        const code = document.querySelector("[data-work-view='code']");
        return {
          editorWidth: editor.width,
          networks: networks.getAttribute("aria-expanded"),
          code: code.getAttribute("aria-expanded"),
          networksColor: getComputedStyle(networks).color,
          codeColor: getComputedStyle(code).color,
          hidden: getComputedStyle(document.querySelector("#networks-column")).display === "none",
        };
      });
      assert.equal(closed.hidden, true, pathname);
      assert.ok(closed.editorWidth > geometry.editorWidth + 8, pathname);
      assert.equal(closed.networks, "false", pathname);
      assert.equal(closed.code, "true", pathname);
      assert.equal(closed.networksColor, rgb("#a8b19f"), pathname);
      assert.equal(closed.codeColor, rgb("#e7b66c"), pathname);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }

  const { page, context, errors } = await openEditor(320, 700, "/");
  try {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 700 });
      const narrow = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll("#code-panel > .fl-panel__head button")]
          .filter((node) => node.offsetParent)
          .map((node) => {
            const rect = node.getBoundingClientRect();
            return { name: node.getAttribute("aria-label"), right: rect.right, width: rect.width, height: rect.height };
          });
        return {
          bar: document.querySelector(".fl-section-bar") !== null,
          buttons,
          treeName: document.querySelector("[data-tree-section][aria-current='true']")?.textContent ?? "",
        };
      });
      assert.equal(narrow.bar, false, `${width}`);
      assert.deepEqual(narrow.buttons.map((button) => button.name), ["Код", "Сети", "События", "Дерево", "Форматировать код", "Отменить правку", "Повторить правку"], `${width}`);
      for (const button of narrow.buttons) {
        assert.equal(button.width, 26, `${width} ${button.name}`);
        assert.equal(button.height, 26, `${width} ${button.name}`);
        assert.ok(button.right <= width + 1, `${width} ${button.name}`);
      }
      assert.match(narrow.treeName, /Main|North/);
    }

    await page.setViewportSize({ width: 220, height: 700 });
    const wrapped = await page.evaluate(() => {
      const view = [...document.querySelectorAll(".fl-work-views [data-work-view]")].map((node) => node.getBoundingClientRect());
      const edit = [...document.querySelectorAll(".fl-work-edit button")].filter((node) => node.offsetParent).map((node) => node.getBoundingClientRect());
      const editTop = Math.min(...edit.map((rect) => rect.top));
      return {
        dropped: editTop >= Math.max(...view.map((rect) => rect.bottom)) - 1,
        together: Math.max(...edit.map((rect) => rect.top)) - editTop <= 1,
        inside: Math.max(...edit.map((rect) => rect.right)) <= window.innerWidth + 1,
      };
    });
    assert.equal(wrapped.dropped, true, JSON.stringify(wrapped));
    assert.equal(wrapped.together, true, JSON.stringify(wrapped));
    assert.equal(wrapped.inside, true, JSON.stringify(wrapped));
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("группы сетей раскрыты, шаг и документация сохраняют выбор", { timeout: 120_000 }, async () => {
  const { page, context, errors } = await openEditor(1440, 900, "/");
  try {
    const globalToggle = page.locator("[data-signal-group='global']");
    const localToggle = page.locator("[data-signal-group='local']");
    await page.waitForFunction(() => document.querySelector("#signal-band-global")?.open === true
      && document.querySelector("#signal-band-local")?.open === true);
    assert.equal(await globalToggle.getAttribute("aria-expanded"), "true");
    assert.equal(await localToggle.getAttribute("aria-expanded"), "true");
    assert.equal(await globalToggle.getAttribute("aria-controls"), "signal-band-global");
    assert.equal(await localToggle.getAttribute("aria-controls"), "signal-band-local");
    assert.equal(await page.locator("#signal-mode, [data-signal-mode], [data-signal-mode-switch]").count(), 0);
    assert.equal(await localToggle.innerText(), "Сети раздела");
    assert.doesNotMatch(await page.locator("#signal-panel").innerText(), /Глобальных сетей пока нет|Нет прогона/);
    await page.waitForFunction(() => document.querySelectorAll("#live-signals .fl-live-signals__row[data-quiet]").length >= 1);
    const beforeRun = await page.evaluate(() => {
      const rows = [...document.querySelectorAll("#live-signals .fl-live-signals__row[data-quiet]")].map((node) => ({
        text: [...node.querySelectorAll("span")].map((span) => span.textContent).join(""),
        height: Math.round(node.getBoundingClientRect().height),
      }));
      return {
        rows,
        stage: document.querySelector(".fl-screen__stage").getBoundingClientRect().top,
      };
    });
    assert.ok(beforeRun.rows.length >= 1);
    assert.ok(beforeRun.rows.every((row) => row.text === "——"));
    const heights = [...new Set(beforeRun.rows.map((row) => row.height))];
    assert.ok(beforeRun.rows.every((row) => row.height > 0));
    assert.equal(heights.length, 1);
    const padding = await page.locator("#signal-panel .fl-network-block__empty[data-quiet]").first().evaluate((node) => getComputedStyle(node).padding);
    assert.equal(padding, "4px 6px 4px 22px");

    await localToggle.click();
    assert.equal(await localToggle.getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("#signal-band-local").evaluate((node) => node.open), false);
    assert.equal(await globalToggle.getAttribute("aria-expanded"), "true");
    await page.locator("#signal-filter").fill("red");
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    assert.equal(await page.locator("#signal-filter").inputValue(), "red");
    assert.equal(await localToggle.getAttribute("aria-expanded"), "false");
    assert.equal(await globalToggle.getAttribute("aria-expanded"), "true");
    const afterStep = await page.evaluate(() => document.querySelector(".fl-screen__stage").getBoundingClientRect().top);
    assert.equal(afterStep, beforeRun.stage);
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").waitFor();
    assert.equal(await page.locator("[data-signal-mode], [data-signal-mode-switch]").count(), 0);
    assert.equal(await page.locator("#signal-scroll").isVisible(), true);
    assert.equal(await page.locator("#signal-filter").inputValue(), "red");
    assert.equal(await page.evaluate(() => document.querySelector(".fl-screen__stage").getBoundingClientRect().top), beforeRun.stage);
    await page.locator("[data-work-view='code']").click();
    await page.locator("#document").waitFor();

    await page.locator("[data-topbar-menu] summary").click();
    await followEditorLink(page, page.getByRole("link", { name: "Документация" }));
    await page.locator("[data-docs]").waitFor();
    await page.getByRole("button", { name: "Меню" }).click();
    await followEditorLink(page, page.getByRole("link", { name: "В редактор" }));
    await page.waitForFunction(() => document.querySelector("[data-signal-group='local']")?.getAttribute("aria-expanded") === "false"
      && document.querySelector("[data-signal-group='global']")?.getAttribute("aria-expanded") === "true"
      && document.querySelector("#signal-band-local")?.open === false);

    await page.setViewportSize({ width: 390, height: 800 });
    await page.locator("[data-work-view='networks']").click();
    const narrow = await page.evaluate(() => {
      const summary = document.querySelector("#signal-panel .fl-network-block__signal summary")
        ?? document.querySelector("#signal-panel .fl-network-block__signal-flat");
      const empty = document.querySelector("#signal-panel .fl-network-block__empty[data-quiet]");
      const row = summary ?? empty;
      return {
        kind: summary ? "signal" : "empty",
        pad: row ? getComputedStyle(row).padding : "",
        overflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
        localOpen: document.querySelector("#signal-band-local").open,
      };
    });
    assert.equal(narrow.pad, narrow.kind === "signal" ? "4px 6px" : "4px 6px 4px 22px");
    assert.equal(narrow.overflow, true);
    assert.equal(narrow.localOpen, false);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
