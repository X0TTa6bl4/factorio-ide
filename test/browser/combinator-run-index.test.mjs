/** Метки индексов в редакторе: прогон, пауза, перенос, прокрутка и копирование. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { fastAnalysisInitScript } from "./fast-analysis-hooks.mjs";
import { waitEditorTopologyPublished } from "./analysis-topology-readiness.mjs";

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

function scenario() {
  return { source: "", everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
}

const MIXED = `${"// ".padEnd(180, "x")}
Arithmetic({
  green_output: green_1,
  left_operand: { red: false, green: false, signal: Signal.Signals.signal_A },
  right_operand: { constant: 1 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})
Decider({
  green_input: green_1,
  green_output: green_2,
  conditions: [{
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ red: false, green: true, signal: Signal.Signals.signal_B }]
})
Constant({
  enabled: true,
  green_output: green_2,
  signals: [{ signal: Signal.Signals.signal_C, constant: 3 }]
})
${"\n".repeat(40)}`;

const NEXT = `Constant({
  enabled: true,
  green_output: green_3,
  signals: [{ signal: Signal.Signals.signal_A, constant: 4 }]
})`;

function draftBody() {
  const tree = [
    { id: "s1", type: "section", name: "Test1", scheme: MIXED, scenario: scenario() },
    { id: "s2", type: "section", name: "Test2", scheme: NEXT, scenario: scenario() },
  ];
  return JSON.stringify({
    version: 1,
    revision: 1,
    scheme: MIXED,
    scenario: scenario(),
    active: "s1",
    tree,
  });
}

async function openEditor() {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await context.addInitScript(fastAnalysisInitScript);
  await context.addInitScript((payload) => {
    localStorage.setItem(payload.key, payload.raw);
  }, { key: draftStorageKey("/"), raw: draftBody() });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator("#document").waitFor();
  await page.locator("[data-section-name]").waitFor();
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
    && document.querySelector("#step")?.disabled === false);
  await waitEditorTopologyPublished(page, 90_000);
  return { context, page, errors };
}

async function badges(page) {
  return page.locator("#document").evaluate((area) => {
    const paint = area.closest(".fl-editor")?.querySelector(".fl-editor__paint");
    return [...(paint?.querySelectorAll(".fl-combinator-index") ?? [])].map((node) => node.textContent);
  });
}

function combinatorBraceOffset(value, label) {
  const order = { A1: 0, D2: 1, C3: 2, C1: 0 }[label] ?? 0;
  const re = /\b(?:Arithmetic|Decider|Constant)\(\{/gu;
  let match;
  let index = 0;
  while ((match = re.exec(value)) !== null) {
    if (index === order) return match.index + match[0].indexOf("{");
    index += 1;
  }
  return value.indexOf("{");
}

async function expectRunLabels(page, labels) {
  await page.waitForFunction((count) => document.querySelectorAll(".fl-editor__paint .fl-combinator-index").length >= count,
    labels.length, { timeout: 60_000 });
  for (const label of labels) {
    await scrollCombinatorIndexIntoView(page, label);
    await page.waitForFunction((name) => {
      const paint = document.querySelector("#document")?.closest(".fl-editor")?.querySelector(".fl-editor__paint");
      return [...(paint?.querySelectorAll(".fl-combinator-index") ?? [])].some((node) => node.textContent === name);
    }, label, { timeout: 60_000 });
  }
}

async function scrollCombinatorIndexIntoView(page, label) {
  const offset = combinatorBraceOffset(await page.locator("#document").inputValue(), label);
  await page.locator("#document").evaluate((braceOffset) => {
    const area = document.querySelector("#document");
    const line = area.value.slice(0, braceOffset).split("\n").length;
    const unit = Number.parseFloat(getComputedStyle(area).lineHeight) || 22;
    area.scrollTop = Math.max(0, (line - 3) * unit);
    area.setSelectionRange(braceOffset, braceOffset);
    area.dispatchEvent(new Event("scroll", { bubbles: true }));
  }, offset);
  await page.waitForFunction((name) => {
    const area = document.querySelector("#document");
    const paint = area.closest(".fl-editor")?.querySelector(".fl-editor__paint");
    const badge = [...paint.querySelectorAll(".fl-combinator-index")].find((node) => node.textContent === name);
    const areaBox = area.getBoundingClientRect();
    if (badge) {
      const box = badge.getBoundingClientRect();
      if (box.width > 0 && box.bottom >= areaBox.top && box.top <= areaBox.bottom) return true;
    }
    const step = Math.max(40, area.clientHeight - 80);
    const next = Math.min(area.scrollTop + step, Math.max(0, area.scrollHeight - area.clientHeight));
    if (next === area.scrollTop && !badge) return false;
    area.scrollTop = next;
    area.setSelectionRange(area.selectionStart, area.selectionEnd);
    area.dispatchEvent(new Event("scroll", { bubbles: true }));
    return false;
  }, label, { timeout: 60_000 });
}

async function badgePlace(page, label) {
  return page.locator("#document").evaluate((area, name) => {
    const paint = area.closest(".fl-editor")?.querySelector(".fl-editor__paint");
    const badge = [...paint.querySelectorAll(".fl-combinator-index")].find((node) => node.textContent === name);
    const walker = document.createTreeWalker(paint, NodeFilter.SHOW_TEXT);
    let brace = null;
    let node = walker.nextNode();
    while (node) {
      if (node.parentElement?.closest(".fl-combinator-index")) {
        node = walker.nextNode();
        continue;
      }
      const at = node.textContent.indexOf("{");
      if (at >= 0) {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + 1);
        brace = range.getBoundingClientRect();
        break;
      }
      node = walker.nextNode();
    }
    const box = badge?.getBoundingClientRect();
    const style = getComputedStyle(area);
    return {
      badge: box ? { top: box.top, left: box.left, width: box.width } : null,
      brace: brace ? { top: brace.top, right: brace.right, height: brace.height } : null,
      fontSize: style.fontSize,
      wrap: document.documentElement.dataset.codeWrap,
      focused: document.activeElement?.id ?? "",
      value: area.value,
    };
  }, label);
}

test("метки видны только во время прогона и не попадают в текст", { timeout: 120_000 }, async () => {
  const { context, page, errors } = await openEditor();
  try {
    assert.equal(await page.locator("[data-section-name]").innerText(), "Test1");
    assert.deepEqual(await badges(page), []);
    const source = await page.locator("#document").inputValue();
    assert.equal(source.includes("A1"), false);

    await page.locator("#play").click();
    await page.waitForFunction(() => {
      const tick = document.querySelector("#tick-value")?.textContent ?? "";
      return tick !== "" && tick !== "—";
    });
    assert.equal(await page.locator("#document").inputValue(), source);

    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused");
    await page.locator("#document").evaluate((area) => {
      area.scrollTop = 1;
      area.dispatchEvent(new Event("scroll", { bubbles: true }));
      area.scrollTop = 0;
      area.dispatchEvent(new Event("scroll", { bubbles: true }));
    });
    await expectRunLabels(page, ["A1", "D2", "C3"]);

    const paused = await badgePlace(page, "A1");
    assert.ok(paused.badge && paused.brace);
    assert.ok(Math.abs(paused.badge.top - paused.brace.top) < paused.brace.height + 4);
    assert.ok(paused.badge.left >= paused.brace.right - 2);

    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    await expectRunLabels(page, ["A1", "D2", "C3"]);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "2");
    await page.locator("#back").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    await expectRunLabels(page, ["A1", "D2", "C3"]);

    await scrollCombinatorIndexIntoView(page, "A1");
    const point = await badgePlace(page, "A1");
    await page.mouse.click(point.badge.left + 4, point.badge.top + 4);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "document");

    await page.keyboard.press("Control+A");
    await page.keyboard.press("Control+C");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(copied, source);
    assert.equal(copied.includes("A1"), false);
    const stored = JSON.parse(await page.evaluate((key) => localStorage.getItem(key) ?? "{}", draftStorageKey("/")));
    const savedSchemes = [];
    const walkSchemes = (nodes) => {
      for (const node of nodes ?? []) {
        if (typeof node.scheme === "string") savedSchemes.push(node.scheme);
        walkSchemes(node.children);
      }
    };
    walkSchemes(stored.tree);
    if (typeof stored.scheme === "string") savedSchemes.push(stored.scheme);
    assert.equal(savedSchemes.includes(source), true);
    assert.equal(savedSchemes.some((item) => item.includes("A1")), false);

    await page.evaluate(() => {
      const root = document.documentElement;
      root.dataset.codeWrap = "on";
      root.style.setProperty("--fl-code-size", "20px");
      const area = document.querySelector("#document");
      area.wrap = "soft";
      area.scrollTop = 48;
      area.scrollLeft = 36;
      document.dispatchEvent(new CustomEvent("fl-display-preferences", {
        bubbles: true,
        detail: { fontSize: 20, wrap: true, formats: {} },
      }));
    });
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#document")).fontSize === "20px");
    await scrollCombinatorIndexIntoView(page, "A1");
    const moved = await badgePlace(page, "A1");
    assert.equal(moved.fontSize, "20px");
    assert.equal(moved.wrap, "on");
    assert.ok(moved.badge && moved.brace);
    assert.ok(Math.abs(moved.badge.top - moved.brace.top) < moved.brace.height + 6);
    assert.ok(moved.badge.left >= moved.brace.right - 2);
    await expectRunLabels(page, ["A1", "D2", "C3"]);

    await page.locator(".fl-tree-node__name", { hasText: "Test2" }).click();
    await page.waitForFunction(() => document.querySelector("[data-section-name]")?.textContent === "Test2");
    await expectRunLabels(page, ["C1"]);
    await page.locator(".fl-tree-node__name", { hasText: "Test1" }).click();
    await expectRunLabels(page, ["A1", "D2", "C3"]);

    await page.locator("#document").focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" ");
    await page.waitForFunction(() => document.querySelectorAll(".fl-editor__paint .fl-combinator-index").length === 0);
    assert.equal((await page.locator("#document").inputValue()).includes("A1"), false);

    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "running");
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused");
    await expectRunLabels(page, ["A1", "D2", "C3"]);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
