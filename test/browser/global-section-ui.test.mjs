/** Обзор глобального раздела, смена типа и группы сетей. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";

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

function url(pathname) {
  return `http://127.0.0.1:${port}${pathname}`;
}

function scenario() {
  return { source: "", everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
}

function constant(name, wire, value) {
  const portName = wire.startsWith("green") ? "green_output" : "red_output";
  return `constant ${name} = new Constant({
  enabled: true,
  ${portName}: ${wire},
  signals: [{ signal: Signal.Signals.signal_A, constant: ${value} }]
})`;
}

function section(spec) {
  return {
    id: spec.id,
    type: spec.type,
    name: spec.name,
    scheme: spec.scheme,
    scenario: scenario(),
  };
}

function find(nodes, id) {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const nested = find(node.children, id);
      if (nested) return nested;
    }
  }
  return null;
}

function draftBody(tree, active) {
  const current = find(tree, active);
  return JSON.stringify({
    version: 1,
    revision: 1,
    scheme: current.scheme,
    scenario: current.scenario,
    active,
    tree,
  });
}

function many(color, count, start) {
  return Array.from({ length: count }, (_, index) => {
    const number = start + index;
    return constant(`${color}${number}`, `${color}_${number}`, number);
  }).join("\n");
}

async function openPage(context, pathname = "/") {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url(pathname));
  await page.locator("#document").waitFor();
  await page.locator("[data-section-name]").waitFor();
  return { page, errors };
}

test("создание, обзор, цвет имени и смена типа с клавиатуры", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const { page, errors } = await openPage(context);
    await page.locator("[data-tree-root='section']").click();
    const dialog = page.locator("#tree-name-dialog");
    await dialog.waitFor({ state: "visible" });
    assert.equal(await dialog.locator("input[value='section']").isChecked(), true);
    assert.match(await dialog.innerText(), /Все провода раздела доступны во всём проекте/);
    await dialog.locator("#tree-name-input").fill("Диспетчерская");
    await dialog.locator("input[value='global-section']").check();
    await dialog.locator("button[value='ok']").click();
    await dialog.waitFor({ state: "hidden" });
    await page.locator(".fl-tree-node__name", { hasText: "Диспетчерская" }).click();
    assert.match(await page.locator("[data-section-kind]").innerText(), /Глобальный раздел/);
    const current = page.locator("[data-tree-section][aria-current='true']");
    assert.equal(await current.locator(".fl-tree-globe").count(), 1);
    assert.match(await current.evaluate((node) => node.textContent), /Глобальный раздел/);
    assert.equal(await page.locator("#overview-view").isVisible(), true);
    assert.match(await page.locator("#overview-empty").innerText(), /Подключите провод к блоку этого раздела/);
    const listBox = await page.locator(".fl-overview__list").boundingBox();
    assert.ok(listBox.width >= 260 && listBox.width <= 320, `ширина списка ${listBox.width}`);

    const scheme = `${constant("ready", "green_1", 4)}\n${constant("alarm", "red_1", 2)}`;
    await page.locator("[data-work-view='code']").click();
    await page.locator("#document").fill(scheme);
    await page.locator("[data-work-view='overview']").click();
    await page.locator("[data-overview-wire='green_1']").waitFor();
    const order = await page.locator("[data-overview-wire]").evaluateAll((nodes) => nodes.map((node) => node.dataset.overviewWire));
    assert.deepEqual(order, ["green_1", "red_1"]);
    const colors = await page.locator(".fl-overview__wire .fl-wire-name").evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).color));
    assert.equal(colors[0], colors[1]);
    const dots = await page.locator(".fl-overview__wire .fl-wire-dot").evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).backgroundColor));
    assert.notEqual(dots[0], dots[1]);
    assert.match(await page.locator("#overview-uses").innerText(), /ready/);
    assert.match(await page.locator("#overview-uses").innerText(), /Пишет · Выход/);
    assert.match(await page.locator("#overview-scope").innerText(), /Глобальная сеть/);
    await page.locator("[data-overview-use]").first().click();
    assert.equal(await page.locator("#scheme-view").isVisible(), true);
    assert.match(await page.locator("#document").inputValue(), /green_1/);
    await page.locator(".fl-editor__paint .net-global").first().waitFor();

    await page.locator("[data-section-menu] summary").click();
    await page.locator("[data-section-retype]").click();
    const typeDialog = page.locator("#tree-type-dialog");
    await typeDialog.waitFor({ state: "visible" });
    const localRadio = typeDialog.locator("input[value='section']");
    const globalRadio = typeDialog.locator("input[value='global-section']");
    await localRadio.focus();
    assert.equal(await localRadio.isChecked(), true);
    await page.keyboard.press("ArrowDown");
    assert.equal(await globalRadio.isChecked(), true);
    await page.keyboard.press("ArrowUp");
    assert.equal(await localRadio.isChecked(), true);
    assert.match(await typeDialog.innerText(), /Станут локальными/);
    await page.keyboard.press("Escape");
    await typeDialog.waitFor({ state: "hidden" });
    assert.match(await page.locator("[data-section-kind]").innerText(), /Глобальный раздел/);
    assert.match(await page.locator("#document").inputValue(), /green_output:\s*green_1/);

    await page.locator("[data-section-menu] summary").click();
    await page.locator("[data-section-retype]").click();
    await typeDialog.waitFor({ state: "visible" });
    await page.locator("#tree-type-apply").focus();
    await page.keyboard.press("Enter");
    await typeDialog.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.querySelector("[data-section-kind]")?.hidden === true);
    assert.equal(await page.locator("[data-work-view='overview']").count(), 0);
    assert.match(await page.locator("#document").inputValue(), /green_1/);
    assert.match(await page.locator("#document").inputValue(), /red_1/);

    await page.locator("[data-section-menu] summary").click();
    await page.locator("[data-section-retype]").click();
    await typeDialog.waitFor({ state: "visible" });
    assert.equal(await globalRadio.isChecked(), true);
    assert.match(await typeDialog.innerText(), /Станут глобальными/);
    await page.locator("#tree-type-apply").click();
    await typeDialog.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.querySelector("[data-tree-section][aria-current='true']")?.closest("[data-tree-node]")?.dataset.nodeType === "global-section");
    assert.match(await page.locator("[data-section-kind]").innerText(), /Глобальный раздел/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("группы значений, узкий обзор и черновик при прогоне", { timeout: 180_000 }, async () => {
  const tree = [
    section({ id: "s2", type: "section", name: "Северная", scheme: many("green", 20, 2) }),
    section({ id: "s3", type: "section", name: "Южная", scheme: constant("south", "green_3", 3) }),
    section({ id: "s4", type: "global-section", name: "Диспетчерская", scheme: `${constant("hub", "green_1", 7)}\n${constant("lamp", "red_1", 1)}\n${many("red", 18, 2)}` }),
  ];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.addInitScript((payload) => {
      localStorage.setItem(payload.key, payload.raw);
    }, { key: draftStorageKey("/"), raw: draftBody(tree, "s2") });
    const { page, errors } = await openPage(context);
    assert.equal(await page.locator("[data-section-name]").innerText(), "Северная");
    await page.locator(".fl-tree-node__name", { hasText: "Диспетчерская" }).click();
    assert.equal(await page.locator("#overview-view").isVisible(), true);
    await page.locator("#overview-filter").fill("green_1");
    await page.waitForFunction(() => document.querySelectorAll("[data-overview-wire]").length === 1);
    await page.locator("#overview-filter").fill("");
    await page.locator("#play").click();
    await page.waitForFunction(() => {
      const tick = document.querySelector("#tick-value")?.textContent ?? "";
      return tick !== "" && tick !== "—";
    });
    assert.equal(await page.locator("#signal-scroll").getAttribute("data-signal-layout"), "top");
    await page.locator(".fl-tree-node__name", { hasText: "Северная" }).click();
    await page.locator("[data-network-group='global']").waitFor();
    const globals = await page.locator("#live-signals tr[data-scope='global']").evaluateAll((nodes) => nodes.map((node) => node.dataset.network));
    assert.equal(globals.includes("green_1"), true);
    assert.equal(globals.includes("red_1"), true);
    assert.equal(new Set(globals).size, globals.length);
    const northLocal = await page.locator("#live-signals tr[data-scope='local']").evaluateAll((nodes) => nodes.map((node) => node.dataset.network));
    assert.equal(northLocal.includes("green_2"), true);
    assert.equal(northLocal.includes("red_1"), false);
    const fit = await page.evaluate(() => {
      const panel = document.querySelector("#signal-panel").getBoundingClientRect().height;
      const globalBand = document.querySelector("[data-signal-band='global'] .fl-signal-band__scroll");
      const localBand = document.querySelector("[data-signal-band='local'] .fl-signal-band__scroll");
      return {
        globalShare: globalBand.getBoundingClientRect().height / panel,
        globalScrolls: globalBand.scrollHeight > globalBand.clientHeight + 1,
        localScrolls: localBand.scrollHeight > localBand.clientHeight + 1,
      };
    });
    assert.ok(fit.globalShare <= 0.45, `доля глобальных ${fit.globalShare}`);
    assert.equal(fit.globalScrolls, true);
    assert.equal(fit.localScrolls, true);
    await page.locator("#signal-filter").fill("green_1");
    await page.waitForFunction(() => document.querySelector("#live-signals tr[data-scope='global'][data-network='green_1']"));
    assert.equal(await page.locator("#live-signals tr[data-scope='local'][data-network='green_2']").count(), 0);
    await page.locator("#signal-filter").fill("");

    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 700 });
      await page.locator("[data-tree-open]").click();
      await page.locator(".fl-tree-node__name", { hasText: "Диспетчерская" }).click();
      await page.keyboard.press("Escape");
      await page.locator("[data-work-view='overview']").click();
      const wires = page.locator("#overview-wires");
      const before = await wires.evaluate((node) => {
        node.scrollTop = node.scrollHeight;
        return node.scrollTop;
      });
      assert.ok(before > 0, `${width} список`);
      await page.locator("[data-overview-wire='red_1']").evaluate((node) => node.click());
      await page.locator("#overview-detail[data-open='true']").waitFor();
      assert.match(await page.locator("#overview-name").innerText(), /red_1/);
      const opener = page.locator("[data-overview-wire='red_1']");
      await page.locator("[data-overview-close]").click();
      await page.waitForFunction(() => document.activeElement?.dataset?.overviewWire === "red_1");
      const after = await wires.evaluate((node) => node.scrollTop);
      assert.equal(after, before, `${width}`);
      await opener.click();
      await page.locator("[data-overview-use]").first().click();
      assert.equal(await page.locator("#scheme-view").isVisible(), true);
      await page.locator("[data-work-view='networks']").click();
      await page.locator("#live-signals tr[data-scope='global'][data-network='red_1']").waitFor();
      const value = await page.locator("#live-signals tr[data-network='red_1'][data-scope='global']").first().getAttribute("data-value");
      assert.equal(value, "1");
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("[data-work-view='code']").click();
    await page.locator("[data-section-menu] summary").click();
    await page.locator("[data-section-retype]").click();
    const typeDialog = page.locator("#tree-type-dialog");
    await typeDialog.waitFor({ state: "visible" });
    await typeDialog.locator("button[value='cancel']").click();
    await typeDialog.waitFor({ state: "hidden" });
    assert.match(await page.locator("[data-section-kind]").innerText(), /Глобальный раздел/);
    await page.locator("[data-section-menu] summary").click();
    await page.locator("[data-section-retype]").click();
    await typeDialog.waitFor({ state: "visible" });
    await page.locator("#tree-type-apply").click();
    await typeDialog.waitFor({ state: "hidden" });
    await page.locator("#stale-note").waitFor();
    assert.match(await page.locator("#stale-note").innerText(), /Схема изменена\. Значения предыдущего запуска/);
    assert.match(await page.locator("#stale-note").innerText(), /Старый прогон/);
    assert.equal(await page.locator("#live-signals tr[data-network='red_1']").first().getAttribute("data-value"), "1");
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#stale-note")?.hidden === true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
