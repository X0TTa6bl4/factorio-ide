import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { chooseSelect } from "./choose-select.mjs";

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

async function openCircuit() {
  const page = await browser.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/circuit/`);
  await page.waitForFunction(() => document.querySelector("#run-status")?.dataset.status === "ready");
  return { page, errors };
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

test("страница показывает A=3, после шага B=5 и возвращает границу 0", { timeout: 60_000 }, async () => {
  const { page, errors } = await openCircuit();
  try {
    await page.getByRole("button", { name: "Меню" }).click();
    assert.equal(await page.getByRole("link", { name: "Документация" }).count(), 1);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    assert.match(await page.locator("#red-body").textContent(), /signal-A/);
    assert.match(await page.locator("#red-body").textContent(), /3/);
    assert.match(await page.locator("#green-body").textContent(), /Нет сигналов/);
    assert.match(await page.locator("#event-state").textContent(), /observe/);
    assert.equal(await page.locator("#device-count").textContent(), "3");
    const resources = await page.evaluate(() => performance.getEntriesByType("resource").map((entry) => entry.name));
    assert.equal(resources.some((name) => name.includes("/src/event-worker.js")), true);
    assert.equal(resources.some((name) => name.includes("/api/")), false);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "1");
    assert.match(await page.locator("#green-body").textContent(), /signal-B/);
    assert.match(await page.locator("#green-body").textContent(), /5/);
    assert.match(await page.locator("#red-body").textContent(), /signal-A/);
    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "0");
    assert.match(await page.locator("#green-body").textContent(), /Нет сигналов/);
    assert.equal(await page.locator("#run").isDisabled(), true);
    assert.equal(await page.locator("#speed .fl-selectbox__control").isDisabled(), true);
    const label = await page.locator("#timeout-ms").evaluate((element) => element.labels?.[0]?.textContent ?? "");
    assert.match(label, /Лимит/);
    await page.locator("#reset").focus();
    await page.keyboard.press("Shift+Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "ui-ping");
    await page.keyboard.press("Shift+Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "step");
    assert.equal(await page.locator("#step").evaluate((element) => getComputedStyle(element).outlineStyle), "solid");
    await page.locator("[data-device='constant']").click();
    assert.equal(await page.locator("[data-device='constant']").getAttribute("aria-pressed"), "true");
    assert.match(await page.locator("#output-body").textContent(), /signal-A/);
    await page.locator("#unsupported").click();
    await page.waitForFunction(() => (document.querySelector("#diagnostic")?.textContent ?? "").includes("unsupported-mode"));
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    assert.match(await page.locator("#red-body").textContent(), /3/);
    assert.equal(await page.locator("#device-count").textContent(), "3");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

async function startSpin(page, timeoutMs = "30000") {
  await page.locator("#timeout-ms").fill(timeoutMs);
  await chooseSelect(page, "preset", "spin");
  await page.waitForFunction(() => document.querySelector("#preset-active")?.textContent === "spin"
    && document.querySelector("#run-status")?.dataset.status === "ready");
}

test("таймаут шага публикует диагностику с блоком и оставляет интерфейс отзывчивым", { timeout: 60_000 }, async () => {
  const { page, errors } = await openCircuit();
  try {
    await page.locator("#timeout-ms").fill("300");
    await chooseSelect(page, "preset", "spin");
    await page.waitForFunction(() => document.querySelector("#preset-active")?.textContent === "spin"
      && document.querySelector("#run-status")?.dataset.status === "ready");
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    const pending = page.evaluate(() => window.__circuitPage.step().catch((error) => error.code));
    await page.locator("#ui-ping").click();
    assert.equal(await page.locator("#ui-alive").textContent(), "Интерфейс: alive");
    assert.equal(await pending, "timeout");
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    assert.match(await page.locator("#red-body").textContent(), /signal-A/);
    assert.doesNotMatch(await page.locator("#green-body").textContent(), /signal-B/);
    const diagnostic = await page.locator("#diagnostic").textContent();
    assert.match(diagnostic, /timeout/);
    assert.match(diagnostic, /блок /);
    assert.match(diagnostic, /тик 0/);
    const status = await page.locator("#run-status").getAttribute("data-status");
    assert.ok(status === "paused" || status === "failed", status);
    assert.equal(await page.locator("#toolbar").getAttribute("aria-busy"), "false");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("сброс кнопкой во время незавершённого шага отменяет Worker и запускает новый прогон", { timeout: 60_000 }, async () => {
  const { page, errors } = await openCircuit();
  try {
    await startSpin(page);
    const pending = page.evaluate(() => window.__circuitPage.step().catch((error) => error.code));
    await page.waitForFunction(() => document.querySelector("#toolbar")?.getAttribute("aria-busy") === "true");
    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#run-status")?.dataset.status === "ready"
      && document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false"
      && document.querySelector("#step")?.disabled === false);
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    assert.doesNotMatch(await page.locator("#green-body").textContent(), /signal-B/);
    assert.doesNotMatch(await page.locator("#diagnostic").textContent(), /timeout|блок /);
    const stepCode = await pending;
    assert.ok(stepCode === "worker-stopped" || stepCode === "timeout", stepCode);
    await page.locator("#timeout-ms").fill("30000");
    const hanging = page.evaluate(() => window.__circuitPage.step().catch((error) => error.code));
    await page.waitForFunction(() => document.querySelector("#toolbar")?.getAttribute("aria-busy") === "true");
    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#run-status")?.dataset.status === "ready"
      && document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false");
    const afterReset = await page.evaluate(() => window.__circuitPage.view());
    await hanging;
    const afterLate = await page.evaluate(() => window.__circuitPage.view());
    assert.equal(afterLate.tick, afterReset.tick);
    assert.equal(afterLate.tick, 0);
    assert.doesNotMatch(await page.locator("#green-body").textContent(), /signal-B/);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("сброс через API сразу синхронизирует DOM", { timeout: 60_000 }, async () => {
  const { page, errors } = await openCircuit();
  try {
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "1");
    assert.match(await page.locator("#green-body").textContent(), /signal-B/);
    const returned = await page.evaluate(() => window.__circuitPage.reset());
    assert.equal(returned.tick, 0);
    assert.equal(returned.status, "ready");
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    assert.equal(await page.locator("#run-status").getAttribute("data-status"), "ready");
    assert.doesNotMatch(await page.locator("#green-body").textContent(), /signal-B/);
    assert.doesNotMatch(await page.locator("#diagnostic").textContent(), /timeout|блок /);
    assert.equal(await page.locator("#step").isDisabled(), false);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("после шага читается собственный выход", { timeout: 60_000 }, async () => {
  const { page, errors } = await openCircuit();
  try {
    await page.locator("#step").click();
    await page.waitForFunction(() => (document.querySelector("#output-body")?.textContent ?? "").includes("signal-B"));
    for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      const row = await page.locator("#output-body tr", { hasText: "signal-B" }).evaluate((node) => {
        node.scrollIntoView({ block: "nearest" });
        const rect = node.getBoundingClientRect();
        const wrap = node.closest(".fl-table-wrap").getBoundingClientRect();
        return {
          text: node.textContent,
          inside: rect.height > 12 && rect.top >= wrap.top - 1 && rect.bottom <= wrap.bottom + 1,
          wrapHeight: wrap.height,
        };
      });
      assert.match(row.text, /зелёный/);
      assert.match(row.text, /signal-B/);
      assert.match(row.text, /5/);
      assert.equal(row.inside, true, `${width}x${height} wrap ${row.wrapHeight}`);
    }
    await page.locator("[data-device='constant']").evaluate((node) => node.click());
    await page.waitForFunction(() => !(document.querySelector("#output-body")?.textContent ?? "").includes("signal-B"));
    assert.match(await page.locator("#output-body").textContent(), /signal-A/);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});
