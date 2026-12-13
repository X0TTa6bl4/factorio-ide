/** Сквозная приёмка редактора: индексы, ноль, тики 6 и 11, пауза и обе ширины. */

import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { acceptanceDraft } from "../fixtures/event-run-acceptance.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");
const media = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.cursor/tasks/_archive/0012-epic-_-named-events-and-run-inspection/0010-task-_-event-run-acceptance/media",
);

let server;
let browser;
let port;

test.before(async () => {
  mkdirSync(media, { recursive: true });
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

async function openEditor(width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript((payload) => {
    localStorage.setItem(payload.key, payload.raw);
  }, { key: draftStorageKey("/"), raw: acceptanceDraft() });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator("#document").waitFor();
  await page.locator("[data-section-name]").waitFor();
  return { context, page, errors };
}

async function badges(page) {
  return page.locator("#document").evaluate((area) => {
    const paint = area.closest(".fl-editor")?.querySelector(".fl-editor__paint");
    return [...(paint?.querySelectorAll(".fl-combinator-index") ?? [])].map((node) => node.textContent);
  });
}

async function showSignals(page) {
  const narrow = await page.evaluate(() => window.matchMedia("(max-width: 900px)").matches);
  const toggle = page.locator("[data-work-view='networks']");
  if (narrow || (await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await page.locator("#live-signals").waitFor({ state: "visible" });
}

async function oneStep(page) {
  const before = await page.locator("#tick-value").evaluate((node) => ({
    text: node.textContent,
    current: node.dataset.current,
  }));
  await page.locator("#step").click();
  await page.waitForFunction((prev) => {
    const node = document.querySelector("#tick-value");
    const value = node?.textContent ?? "";
    if (value === "—") return false;
    if (value !== prev.text) return true;
    return prev.current !== "true" && node?.dataset.current === "true";
  }, before, { timeout: 20000 });
}

async function stepTo(page, tick) {
  for (let guard = 0; guard < 16; guard += 1) {
    const ready = await page.evaluate((target) => {
      const node = document.querySelector("#tick-value");
      return node?.textContent === String(target) && node.dataset.current === "true";
    }, tick);
    if (ready) return;
    await oneStep(page);
  }
  throw new Error(`Не дошли до границы ${tick}`);
}

function signalRow(page, signal) {
  return page.locator(`#live-signals tr.fl-live-signals__row[data-scope='global'][data-network='green_1'][data-channel='${signal}']`);
}

async function channelValue(page, signal) {
  const row = signalRow(page, signal);
  if (await row.count() === 0) return null;
  return row.first().getAttribute("data-value");
}

async function expandSignal(page, signal) {
  const button = signalRow(page, signal).locator("[data-signal-disclosure]");
  await button.waitFor();
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
  const id = await button.getAttribute("aria-controls");
  await page.locator(`#${id}`).waitFor({ state: "visible" });
  return id;
}

async function contributionRows(page, id) {
  return page.locator(`#${id} .fl-live-signals__sources div`).evaluateAll((nodes) => nodes.map((node) => ({
    name: node.querySelector("[data-source-jump]")?.textContent ?? "",
    value: node.querySelector("dd")?.textContent ?? "",
  })));
}

test("контрольный прогон на 1440 и 390: индексы, ноль, пауза и новый запуск", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openEditor(1440, 900);
  try {
    assert.equal(await page.locator("[data-section-name]").innerText(), "Test1");
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    assert.deepEqual(await badges(page), []);
    assert.equal((await page.locator("#document").inputValue()).includes("A1"), false);

    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").waitFor();
    assert.equal(await page.locator("[data-event-open-debug], #event-debug-dialog, [data-event-debug-tab]").count(), 0);
    assert.equal((await page.locator("[data-event-codehead]").innerText()).includes("Отладка"), false);
    await page.locator("[data-work-view='code']").click();

    await showSignals(page);
    await stepTo(page, 1);
    assert.deepEqual(await badges(page), ["A1", "A2"]);
    assert.equal(await channelValue(page, "signal-A"), "0");
    const zero = await expandSignal(page, "signal-A");
    assert.deepEqual(await contributionRows(page, zero), [
      { name: "Test1.A1", value: "+1" },
      { name: "Test2.D2", value: "−1" },
    ]);

    await page.locator(".fl-tree-node__name", { hasText: "Test2" }).click();
    await page.waitForFunction(() => document.querySelector("[data-section-name]")?.textContent === "Test2");
    assert.deepEqual(await badges(page), ["C1", "D2"]);
    await page.locator(".fl-tree-node__name", { hasText: "Test1" }).click();
    await page.waitForFunction(() => document.querySelector("[data-section-name]")?.textContent === "Test1");

    await stepTo(page, 5);
    assert.equal(await channelValue(page, "signal-F"), null);
    await stepTo(page, 6);
    assert.equal(await channelValue(page, "signal-F"), "1");
    await stepTo(page, 10);
    assert.equal(await channelValue(page, "signal-C"), null);
    assert.equal(await channelValue(page, "signal-D"), null);
    assert.equal(await channelValue(page, "signal-E"), null);
    assert.equal(await channelValue(page, "signal-A"), "0");
    await stepTo(page, 11);
    assert.equal(await channelValue(page, "signal-C"), "1");
    assert.equal(await channelValue(page, "signal-D"), null);
    assert.equal(await channelValue(page, "signal-E"), "7");
    await stepTo(page, 12);
    assert.equal(await channelValue(page, "signal-D"), "2");
    assert.equal(await signalRow(page, "signal-A").locator("[data-signal-disclosure]").getAttribute("aria-expanded"), "true");
    await page.screenshot({ path: path.join(media, "acceptance-1440.png") });

    await page.setViewportSize({ width: 390, height: 844 });
    await showSignals(page);
    const narrowId = await expandSignal(page, "signal-A");
    const narrow = await page.locator(`#${narrowId} .fl-live-signals__sources div`).first().evaluate((node) => {
      const name = node.querySelector("dt").getBoundingClientRect();
      const value = node.querySelector("dd").getBoundingClientRect();
      const panel = document.querySelector("#networks-column").getBoundingClientRect();
      const box = node.getBoundingClientRect();
      return {
        sameRow: Math.abs(name.top - value.top) < 4,
        order: name.left < value.left,
        inside: box.left >= panel.left - 1 && box.right <= panel.right + 1,
        contained: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
      };
    });
    assert.equal(narrow.sameRow, true);
    assert.equal(narrow.order, true);
    assert.equal(narrow.inside, true);
    assert.equal(narrow.contained, true);
    assert.equal(await channelValue(page, "signal-A"), "0");
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").waitFor({ state: "visible" });
    assert.equal(await page.locator("[data-event-open-debug], #event-debug-dialog").count(), 0);
    await showSignals(page);
    await page.screenshot({ path: path.join(media, "acceptance-390.png") });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("[data-work-view='code']").click();
    const held = await page.locator("#tick-value").textContent();
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#play")?.getAttribute("aria-label") === "Приостановить");
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused");
    const paused = await page.locator("#tick-value").textContent();
    assert.notEqual(paused, "—");
    await page.waitForTimeout(300);
    assert.equal(await page.locator("#tick-value").textContent(), paused);
    assert.deepEqual(await badges(page), ["A1", "A2"]);

    await page.locator("#reset").click();
    await page.waitForFunction(() => {
      const node = document.querySelector("#tick-value");
      return node?.textContent === "—" && node.dataset.current === "false";
    });
    assert.deepEqual(await badges(page), []);
    await page.locator("#play").click();
    await page.waitForFunction(() => {
      const tick = document.querySelector("#tick-value")?.textContent ?? "";
      return tick !== "—" && tick !== "";
    });
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused");
    assert.deepEqual(await badges(page), ["A1", "A2"]);
    assert.notEqual(held, null);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
