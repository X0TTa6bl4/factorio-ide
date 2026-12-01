/** Совместная приёмка 0030: руководство, макеты и схема без объявления wire. */

import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { pristineScenario } from "../../pages/event/defaults.js";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const media = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.cursor/tasks/0004-epic-_-ui-minimization-round/0030-task-_-docs-implicit-networks-acceptance/media",
);

const implicit = [
  "Constant({",
  "  enabled: true,",
  "  red_output: red_1,",
  "  signals: [{ signal: Signal.Logistic.wooden_chest, constant: 3 }]",
  "})",
  "Arithmetic({",
  "  red_input: red_1,",
  "  green_output: green_1,",
  "  left_operand: { red: true, green: true, signal: Signal.Logistic.wooden_chest },",
  "  right_operand: { constant: 2 },",
  "  operation: Arithmetic.Operation.SUM,",
  "  return: Signal.Logistic.wooden_chest",
  "})",
].join("\n");

const legacy = "wire red_main { label: \"шины\" }\nConstant({ enabled: true, red_output: red_main, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] })";
const fixed = "Constant({ enabled: true, red_output: red_main, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] })";
const marker = "round4-keep";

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

function pageUrl(prefix, pathname) {
  return `http://127.0.0.1:${port}${prefix}${pathname}`;
}

function track(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

async function fits(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(media, name), fullPage: false });
}

async function storageSnapshot(page) {
  return page.evaluate(() => JSON.stringify(
    Object.keys(localStorage).filter((key) => key.startsWith("f-logic")).sort().map((key) => [key, localStorage.getItem(key)]),
  ));
}

async function openMenu(page) {
  await page.locator("[data-topbar-menu] summary").click();
  await page.waitForFunction(() => {
    const root = document.querySelector("[data-topbar-menu]");
    const panel = root?.querySelector(".fl-menu__drawer");
    if (!root?.open || !panel) return false;
    const box = panel.getBoundingClientRect();
    return box.width > 0 && box.x >= -1 && box.right <= window.innerWidth + 1;
  });
}

test("совместный сценарий руководства, макетов и неявных сетей", { timeout: 300_000 }, async () => {
  mkdirSync(media, { recursive: true });
  const matrix = { prefixes: {} };
  for (const prefix of ["", "/factorio-ide"]) {
    const shots = prefix === "";
    matrix.prefixes[prefix || "/"] = await walkGuide(prefix, shots);
    matrix.prefixes[prefix || "/"].legacy = await openLegacyDraft(prefix, shots);
  }
  matrix.touch = await touchGuide();
  writeFileSync(path.join(media, "matrix.json"), `${JSON.stringify(matrix, null, 2)}\n`);
});

async function walkGuide(prefix, shots) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const editor = await context.newPage();
  const guide = await context.newPage();
  const editorErrors = track(editor);
  const guideErrors = track(guide);
  const key = draftStorageKey(prefix === "" ? "/" : `${prefix}/`);
  try {
    await editor.goto(pageUrl(prefix, "/"));
    await editor.locator("#document").waitFor();
    await editor.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
      && document.querySelector("#tick-value")?.textContent === "—");
    const stock = await editor.locator("#document").inputValue();
    assert.doesNotMatch(stock, /\bwire\b/, prefix);
    assert.match(stock, /red_output: red_1/, prefix);
    await editor.locator("#document").fill(marker);
    await editor.waitForFunction((storageKey) => localStorage.getItem(storageKey)?.includes("round4-keep"), key);
    const draft = await editor.locator("#document").inputValue();
    const pressed = await editor.locator("#play").getAttribute("aria-pressed");
    const speed = await editor.locator("#speed").getAttribute("data-value");
    const tick = await editor.locator("#tick-value").textContent();
    const stored = await storageSnapshot(editor);
    assert.equal(speed, "1", prefix);
    assert.equal(editor.workers().length, 0, prefix);

    await guide.goto(pageUrl(prefix, "/pages/docs/index.html#quick-start"));
    await guide.locator("#quick-start").waitFor();
    await guide.waitForFunction(() => document.querySelector("[data-docs]")?.dataset.docsMounted === "true");
    const duplicateIds = await guide.evaluate(() => {
      const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
      return ids.filter((id, index) => ids.indexOf(id) !== index);
    });
    assert.deepEqual(duplicateIds, [], prefix);
    const highlighted = await guide.locator("[data-doc-lang='configuration']").first().evaluate((node) => {
      const area = node.querySelector("textarea");
      const paint = node.querySelector(".fl-editor__paint");
      const word = paint?.querySelector(".kw");
      return {
        value: area?.value ?? "",
        paint: paint?.textContent ?? "",
        readOnly: area?.readOnly === true,
        word: word?.textContent ?? "",
        wordColor: word ? getComputedStyle(word).color : "",
        baseColor: paint ? getComputedStyle(paint).color : "",
      };
    });
    assert.equal(highlighted.paint, highlighted.value, prefix);
    assert.equal(highlighted.readOnly, true, prefix);
    assert.equal(highlighted.word, "true", prefix);
    assert.notEqual(highlighted.wordColor, highlighted.baseColor, prefix);
    assert.doesNotMatch(highlighted.value, /\bwire\b/, prefix);
    const sample = guide.locator("[data-doc-article='quick-start'] textarea").first();
    const before = await sample.inputValue();
    await sample.focus();
    const outline = await sample.evaluate((node) => getComputedStyle(node.closest(".fl-editor")).outlineStyle);
    assert.equal(outline, "solid", prefix);
    await guide.keyboard.press("Control+A");
    await sample.press("x");
    assert.equal(await sample.inputValue(), before, prefix);
    const listings = await guide.evaluate(() => [...document.querySelectorAll("[data-doc-lang='configuration'] textarea")].map((node) => node.value));
    assert.ok(listings.length > 5, `${prefix} ${listings.length}`);
    for (const listing of listings) assert.doesNotMatch(listing, /\bwire\b/, prefix);
    assert.equal(guide.workers().length, 0, prefix);

    await guide.goto(pageUrl(prefix, "/pages/docs/index.html#arithmetic-example"));
    await guide.locator("#arithmetic-example").waitFor();
    const arithmetic = await guide.locator("[data-doc-article='arithmetic'] textarea").first().inputValue();
    assert.match(arithmetic, /red_output: red_1/, prefix);
    assert.doesNotMatch(arithmetic, /\bwire\b/, prefix);
    if (shots) {
      await guide.locator("[data-doc-article='arithmetic'] textarea").first().scrollIntoViewIfNeeded();
      await shot(guide, "docs-wide-1440.png");
    }
    await guide.goto(pageUrl(prefix, "/pages/docs/index.html#types-operand"));
    await guide.locator("#types-operand").waitFor();
    const inline = await guide.locator("[data-doc-article='types'] code.fl-docs__token").first().innerText();
    assert.match(inline, /signal:/, prefix);
    assert.doesNotMatch(inline, /\bwire\b/, prefix);
    for (const id of ["constant-example", "decider", "selector"]) {
      await guide.goto(pageUrl(prefix, `/pages/docs/index.html#${id}`));
      await guide.locator(`#${id}`).waitFor();
      assert.equal(await guide.locator(`#${id}`).isVisible(), true, `${prefix} ${id}`);
    }
    await guide.goto(pageUrl(prefix, "/pages/docs/index.html#simulation"));
    await guide.locator("#simulation-controls").waitFor();
    const toc = await guide.locator("[data-doc-toc] a").allTextContents();
    assert.equal(toc.includes("Начальное состояние"), false, prefix);
    assert.equal(toc.includes("Запуск, пауза, шаг, назад и сброс"), true, prefix);
    await guide.goto(pageUrl(prefix, "/pages/docs/index.html#simulation-initial"));
    await guide.locator("[data-doc-missing]:not([hidden]) h1").waitFor();
    assert.equal(await guide.locator("[data-doc-missing] h1").textContent(), "Раздел не найден", prefix);

    const narrow = {};
    await guide.goto(pageUrl(prefix, "/pages/docs/index.html#quick-start"));
    await guide.locator("#quick-start").waitFor();
    for (const width of [320, 390]) {
      await guide.setViewportSize({ width, height: 800 });
      await sample.scrollIntoViewIfNeeded();
      assert.equal(await fits(guide), true, `${prefix} ${width}`);
      if (shots && width === 320) await shot(guide, "docs-320.png");
      await sample.evaluate((node) => { node.scrollLeft = 64; });
      await guide.waitForFunction(() => {
        const field = document.querySelector("[data-doc-article='quick-start'] textarea");
        const paint = field?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
        return paint?.style.transform === `translate(${-field.scrollLeft}px, ${-field.scrollTop}px)`;
      });
      const left = await sample.evaluate((node) => node.scrollLeft);
      assert.ok(left > 0, `${prefix} ${width}`);
      narrow[width] = { fit: true, scrollLeft: left };
      if (shots) await shot(guide, `docs-scroll-${width}.png`);
    }

    await guide.setViewportSize({ width: 390, height: 800 });
    await guide.goto(pageUrl(prefix, "/pages/docs/index.html#simulation-controls"));
    await guide.locator("#docs-demo-speed").waitFor();
    const speedBox = guide.locator("#docs-demo-speed .fl-selectbox__control");
    await speedBox.focus();
    await guide.keyboard.press("ArrowDown");
    await guide.waitForFunction(() => document.querySelector("#docs-demo-speed")?.dataset.open === "true");
    const menu = await guide.locator("#docs-demo-speed .fl-selectbox__popover").boundingBox();
    assert.ok(menu.x >= -1 && menu.x + menu.width <= 391, `${prefix} ${menu.x}`);
    if (shots) await shot(guide, "docs-keyboard-390.png");
    await guide.keyboard.press("Escape");
    await guide.waitForFunction(() => document.querySelector("#docs-demo-speed")?.dataset.open !== "true");
    assert.equal(await guide.locator("#docs-demo-speed").getAttribute("data-value"), "1", prefix);
    await speedBox.focus();
    await guide.keyboard.press("ArrowDown");
    await guide.keyboard.press("Enter");
    await guide.waitForFunction(() => document.querySelector("#docs-demo-speed")?.dataset.value === "2");
    const play = guide.locator("#docs-demo-play");
    await play.click();
    assert.equal(await play.getAttribute("aria-pressed"), "true", prefix);
    assert.equal(await play.getAttribute("aria-label"), "Приостановить", prefix);
    await guide.locator("#docs-demo-step").click();
    assert.equal(await guide.locator("[data-demo-tick]").textContent(), "1", prefix);
    await guide.locator("#docs-demo-back").click();
    assert.equal(await guide.locator("[data-demo-tick]").textContent(), "0", prefix);
    await guide.locator("#docs-demo-step").click();
    const playBox = await play.boundingBox();
    assert.ok(playBox.width >= 36 && playBox.height >= 36, `${prefix} ${playBox.width}x${playBox.height}`);
    assert.equal(await fits(guide), true, `${prefix} toolbar`);
    assert.equal(guide.workers().length, 0, prefix);
    if (shots) await shot(guide, "docs-390.png");
    await guide.setViewportSize({ width: 320, height: 800 });
    const playNarrow = await play.boundingBox();
    assert.ok(playNarrow.width >= 36 && playNarrow.height >= 36, `${prefix} 320 ${playNarrow.width}`);
    assert.equal(await fits(guide), true, `${prefix} toolbar 320`);
    if (shots) await shot(guide, "docs-toolbar-320.png");
    narrow.play390 = { width: Math.round(playBox.width), height: Math.round(playBox.height) };
    await guide.locator("#docs-demo-reset").click();
    assert.equal(await play.getAttribute("aria-pressed"), "false", prefix);
    assert.equal(await guide.locator("[data-demo-tick]").textContent(), "0", prefix);

    await guide.setViewportSize({ width: 1280, height: 800 });
    await guide.goto(pageUrl(prefix, "/pages/docs/index.html#editor-format"));
    await guide.locator("#docs-demo-format").waitFor();
    const sources = await guide.evaluate(() => [...document.querySelectorAll("textarea")].map((node) => node.value).join("\n"));
    await guide.locator("#docs-demo-format").click();
    assert.equal(await guide.evaluate(() => [...document.querySelectorAll("textarea")].map((node) => node.value).join("\n")), sources, prefix);
    assert.equal(await guide.locator("#docs-demo-format-events").isDisabled(), true, prefix);

    await guide.setViewportSize({ width: 390, height: 800 });
    await guide.goto(pageUrl(prefix, "/pages/docs/index.html#editor-errors"));
    const diagnostic = guide.locator("[data-doc-example='diagnostic'] [data-diagnostic]");
    await diagnostic.waitFor();
    await guide.emulateMedia({ reducedMotion: "reduce" });
    await diagnostic.locator(".fl-diagnostic__trigger").click();
    await guide.waitForFunction(() => document.querySelector("[data-doc-example='diagnostic'] [data-diagnostic]")?.dataset.open === "true");
    const duration = await diagnostic.locator(".fl-diagnostic__panel").evaluate((node) => getComputedStyle(node).transitionDuration);
    assert.equal(duration, "0s", `${prefix} ${duration}`);
    if (shots) {
      await diagnostic.scrollIntoViewIfNeeded();
      await shot(guide, "docs-reduced-390.png");
    }
    await guide.keyboard.press("Escape");
    await guide.waitForFunction(() => document.querySelector("[data-doc-example='diagnostic'] [data-diagnostic]")?.dataset.open !== "true");
    await diagnostic.locator(".fl-diagnostic__trigger").click();
    await diagnostic.getByRole("button", { name: "К месту" }).click();
    assert.equal(await diagnostic.locator("[data-doc-example-note]").textContent(), "Пример не открывает редактор.", prefix);
    assert.equal(new URL(guide.url()).hash, "#editor-errors", prefix);
    await guide.emulateMedia({ reducedMotion: "no-preference" });

    assert.equal(await editor.locator("#document").inputValue(), draft, prefix);
    assert.equal(await editor.locator("#play").getAttribute("aria-pressed"), pressed, prefix);
    assert.equal(await editor.locator("#speed").getAttribute("data-value"), speed, prefix);
    assert.equal(await editor.locator("#tick-value").textContent(), tick, prefix);
    assert.equal(await storageSnapshot(editor), stored, prefix);
    assert.equal(editor.workers().length, 0, prefix);
    assert.deepEqual(editorErrors, [], editorErrors.join("\n"));
    await editor.close();

    await openMenu(guide);
    assert.equal(await guide.getByRole("button", { name: "Очистить проект" }).count(), 0, prefix);
    assert.equal(await guide.getByRole("link", { name: "Документация" }).count(), 0, prefix);
    await guide.getByRole("link", { name: "В редактор" }).click();
    await guide.locator("#document").waitFor();
    const landed = new URL(guide.url()).pathname;
    const homes = prefix === "" ? ["/", "/index.html"] : ["/factorio-ide/", "/factorio-ide/index.html"];
    assert.equal(homes.includes(landed), true, `${prefix} ${landed}`);
    await guide.waitForFunction((expected) => document.querySelector("#document")?.value === expected, marker);
    assert.equal(await guide.locator("#tick-value").textContent(), "—", prefix);
    assert.equal(await guide.locator("#speed").getAttribute("data-value"), "1", prefix);

    await guide.setViewportSize({ width: 1440, height: 900 });
    await guide.waitForFunction(() => document.querySelector("#networks-column")?.hidden === false);
    await guide.locator("#document").fill(implicit);
    await guide.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
      && document.querySelector("#play")?.disabled === false);
    assert.doesNotMatch(await guide.locator("#document").inputValue(), /\bwire\b/, prefix);
    await guide.locator("#step").click();
    await guide.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await guide.locator("#step").click();
    await guide.waitForFunction(() => document.querySelector("#live-signals [data-network='green_1'][data-value='5']"));
    const green = await guide.locator("#live-signals [data-network='green_1'][data-value='5']").count();
    assert.equal(green, 1, prefix);
    if (shots) await shot(guide, "editor-implicit-1440.png");
    await guide.setViewportSize({ width: 320, height: 800 });
    await guide.waitForFunction(() => document.querySelector("#networks-column")?.hidden === true);
    await guide.locator("[data-work-view='networks']").click();
    await guide.waitForFunction(() => document.querySelector("#networks-column")?.hidden === false);
    assert.equal(await fits(guide), true, `${prefix} editor 320`);
    if (shots) await shot(guide, "editor-implicit-320.png");
    assert.deepEqual(guideErrors, [], guideErrors.join("\n"));
    return {
      highlight: highlighted.word,
      mockSpeed: "2",
      editorSpeed: speed,
      green: 5,
      narrow,
      reducedMotion: duration,
    };
  } finally {
    await context.close();
  }
}

async function openLegacyDraft(prefix, shots) {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const key = draftStorageKey(prefix === "" ? "/" : `${prefix}/`);
  await context.addInitScript(({ storageKey, raw }) => {
    localStorage.setItem(storageKey, raw);
  }, {
    storageKey: key,
    raw: JSON.stringify({
      version: 1,
      revision: 2,
      scheme: legacy,
      scenario: pristineScenario(),
    }),
  });
  const page = await context.newPage();
  const errors = track(page);
  try {
    await page.goto(pageUrl(prefix, "/"));
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), legacy, prefix);
    await page.waitForFunction(() => (document.querySelector("#status-list")?.getAttribute("aria-label") ?? "").includes("Объявление wire удалено"));
    const message = await page.locator("#status-list").getAttribute("aria-label");
    assert.match(message, /подключением порта/, prefix);
    assert.equal(await page.locator("#play").isDisabled(), true, prefix);
    await page.reload();
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), legacy, prefix);
    await page.waitForFunction(() => (document.querySelector("#status-list")?.getAttribute("aria-label") ?? "").includes("Объявление wire удалено"));
    if (shots) {
      await page.locator("#status-list").scrollIntoViewIfNeeded();
      await shot(page, "editor-wire-390.png");
    }
    await page.locator("#document").fill(fixed);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
      && document.querySelector("#play")?.disabled === false);
    assert.equal(await page.locator("#document").inputValue(), fixed, prefix);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#live-signals [data-network='red_main'][data-signal='signal-A']")?.dataset.value === "1");

    await openMenu(page);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await page.waitForFunction(() => {
      const value = document.querySelector("#document")?.value ?? "";
      return value.includes("wooden_chest") && !/\bwire\b/.test(value)
        && document.querySelector("#document-state")?.textContent === "Код проверен";
    });
    assert.doesNotMatch(await page.locator("#document").inputValue(), /\bwire\b/, prefix);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#live-signals [data-network='red_1']"));
    await page.waitForFunction(() => document.querySelector("#live-signals [data-network='green_1']"));
    assert.deepEqual(errors, [], errors.join("\n"));
    return { kept: true, fixed: true, clearedWithoutWire: true };
  } finally {
    await context.close();
  }
}

async function touchGuide() {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true });
  const editor = await context.newPage();
  const guide = await context.newPage();
  const errors = track(guide);
  const key = draftStorageKey("/");
  try {
    await editor.goto(pageUrl("", "/"));
    await editor.locator("#document").waitFor();
    await editor.locator("#document").fill(marker);
    await editor.waitForFunction((storageKey) => localStorage.getItem(storageKey)?.includes("round4-keep"), key);
    const stored = await storageSnapshot(editor);
    const pressed = await editor.locator("#play").getAttribute("aria-pressed");
    await guide.goto(pageUrl("", "/pages/docs/index.html#simulation-controls"));
    await guide.locator("#docs-demo-play").waitFor();
    assert.equal(await guide.evaluate(() => matchMedia("(pointer: coarse)").matches), true);
    const box = await guide.locator("#docs-demo-play").boundingBox();
    assert.ok(box.width >= 40 && box.height >= 40, `${box.width}x${box.height}`);
    await guide.locator("#docs-demo-play").tap();
    assert.equal(await guide.locator("#docs-demo-play").getAttribute("aria-pressed"), "true");
    assert.equal(guide.workers().length, 0);
    assert.equal(await fits(guide), true);
    await shot(guide, "docs-touch-390.png");
    assert.equal(await editor.locator("#document").inputValue(), marker);
    assert.equal(await editor.locator("#play").getAttribute("aria-pressed"), pressed);
    assert.equal(await editor.locator("#speed").getAttribute("data-value"), "1");
    assert.equal(await storageSnapshot(editor), stored);
    assert.deepEqual(errors, [], errors.join("\n"));
    return { play: Math.round(box.width), coarse: true };
  } finally {
    await context.close();
  }
}
