/** Обзор глобального раздела, смена типа и группы сетей. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { followEditorLink } from "./app-dialog-helpers.mjs";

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

async function openRetype(page) {
  if (await page.locator("#project-tree").isHidden()) {
    await page.locator("[data-tree-open]").click();
    await page.locator("#project-tree").waitFor({ state: "visible" });
  }
  await page.locator("[data-tree-section][aria-current='true']").locator("xpath=ancestor::li[@data-tree-node][1]").locator("[data-tree-menu]").click();
  await page.locator("#tree-row-menu [data-tree-action='retype']").click();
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
    await dialog.locator("#tree-name-input").fill("Dispatch");
    await dialog.locator("input[value='global-section']").check();
    await dialog.locator("button[value='ok']").click();
    await dialog.waitFor({ state: "hidden" });
    await page.locator(".fl-tree-node__name", { hasText: "Dispatch" }).click();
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

    await openRetype(page);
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

    await openRetype(page);
    await typeDialog.waitFor({ state: "visible" });
    await page.locator("#tree-type-apply").focus();
    await page.keyboard.press("Enter");
    await typeDialog.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.querySelector("[data-section-kind]")?.hidden === true);
    assert.equal(await page.locator("[data-work-view='overview']").count(), 0);
    assert.match(await page.locator("#document").inputValue(), /green_1/);
    assert.match(await page.locator("#document").inputValue(), /red_1/);

    await openRetype(page);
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
    section({ id: "s2", type: "section", name: "North", scheme: many("green", 20, 2) }),
    section({ id: "s3", type: "section", name: "South", scheme: constant("south", "green_3", 3) }),
    section({ id: "s4", type: "global-section", name: "Dispatch", scheme: `${constant("hub", "green_1", 7)}\n${constant("lamp", "red_1", 1)}\n${many("red", 18, 2)}` }),
  ];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.addInitScript((payload) => {
      localStorage.setItem(payload.key, payload.raw);
    }, { key: draftStorageKey("/"), raw: draftBody(tree, "s2") });
    const { page, errors } = await openPage(context);
    assert.equal(await page.locator("[data-section-name]").innerText(), "North");
    await page.locator(".fl-tree-node__name", { hasText: "Dispatch" }).click();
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
    await page.locator(".fl-tree-node__name", { hasText: "North" }).click();
    await page.locator("#live-signals tr[data-scope='global']").first().waitFor();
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
      await page.locator(".fl-tree-node__name", { hasText: "Dispatch" }).click();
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
    await openRetype(page);
    const typeDialog = page.locator("#tree-type-dialog");
    await typeDialog.waitFor({ state: "visible" });
    await typeDialog.locator("button[value='cancel']").click();
    await typeDialog.waitFor({ state: "hidden" });
    assert.match(await page.locator("[data-section-kind]").innerText(), /Глобальный раздел/);
    await openRetype(page);
    await typeDialog.waitFor({ state: "visible" });
    const tickBefore = await page.locator("#tick-value").textContent();
    const stageTop = await page.locator(".fl-screen__stage").evaluate((node) => node.getBoundingClientRect().top);
    const valueHeight = await page.locator("#live-signals tr[data-network='red_1']").first().evaluate((node) => Math.round(node.getBoundingClientRect().height));
    await page.locator("#tree-type-apply").click();
    await typeDialog.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.querySelector("#signal-panel")?.dataset.run === "stale"
      && !document.querySelector("#live-signals [data-value]")
      && document.querySelector("#live-signals tr[data-quiet]"));
    assert.equal(await page.locator("#stale-note, [data-run-pending]").count(), 0);
    assert.equal(await page.locator("#tick-value").textContent(), tickBefore);
    assert.equal(await page.locator("#tick-value").getAttribute("data-current"), "false");
    assert.doesNotMatch(await page.locator("#signal-panel").innerText(), /\{|Старый прогон|Симуляция ещё не запущена/);
    const quietHeight = await page.locator("#live-signals tr[data-quiet]").first().evaluate((node) => Math.round(node.getBoundingClientRect().height));
    assert.equal(quietHeight, valueHeight);
    const stageAfter = await page.locator(".fl-screen__stage").evaluate((node) => node.getBoundingClientRect().top);
    assert.equal(stageAfter, stageTop);
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#signal-panel")?.dataset.run === "current"
      && document.querySelector("#live-signals [data-value]"));
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("одноимённые локальные сети, фильтр, прокрутка и 390 px", { timeout: 180_000 }, async () => {
  const tree = [
    section({
      id: "s2",
      type: "section",
      name: "North",
      scheme: `${constant("north", "red_1", 2)}\n${constant("shared", "green_1", 5)}\n${many("red", 40, 2)}`,
    }),
    section({ id: "s3", type: "section", name: "South", scheme: constant("south", "red_1", 3) }),
    section({
      id: "s4",
      type: "global-section",
      name: "Dispatch",
      scheme: `${constant("hub", "green_1", 7)}\n${many("green", 40, 2)}`,
    }),
  ];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.addInitScript((payload) => {
      localStorage.setItem(payload.key, payload.raw);
    }, { key: draftStorageKey("/"), raw: draftBody(tree, "s2") });
    const { page, errors } = await openPage(context);
    const quiet = await page.locator("[data-signal-body='global'] tr[data-quiet], [data-signal-body='local'] tr[data-quiet]").evaluateAll((nodes) => nodes.map((node) => ({
      text: node.innerText.replace(/\u00a0/g, "").trim(),
      height: Math.round(node.getBoundingClientRect().height),
    })));
    assert.equal(quiet.length, 2);
    assert.deepEqual(quiet.map((row) => row.text), ["", ""]);
    assert.ok(quiet[0].height > 0 && quiet[0].height === quiet[1].height);
    assert.doesNotMatch(await page.locator("#live-signals").innerText(), /Симуляция ещё не запущена/);
    assert.equal(await page.locator("#stale-note, [data-run-pending]").count(), 0);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    const dataHeight = await page.locator("#live-signals tr[data-value]").first().evaluate((node) => Math.round(node.getBoundingClientRect().height));
    assert.equal(dataHeight, quiet[0].height);
    const north = await page.locator("#live-signals tr[data-network]").evaluateAll((nodes) => nodes.map((node) => ({
      scope: node.dataset.scope,
      network: node.dataset.network,
      value: node.dataset.value,
    })));
    const northGlobal = north.filter((row) => row.scope === "global").map((row) => row.network);
    const northLocal = north.filter((row) => row.scope === "local");
    assert.equal(northGlobal.includes("green_1"), true);
    assert.equal(northGlobal.includes("red_1"), false);
    assert.equal(northGlobal.filter((name) => name === "green_1").length, 1);
    assert.equal(northLocal.filter((row) => row.network === "red_1").length, 1);
    assert.equal(northLocal.find((row) => row.network === "red_1")?.value, "2");
    assert.equal(northLocal.some((row) => row.network === "green_1"), false);

    const beforeScroll = await page.evaluate(() => {
      const localBand = document.querySelector("[data-signal-band='local'] .fl-signal-band__scroll");
      localBand.scrollTop = 48;
      return localBand.scrollTop;
    });
    assert.ok(beforeScroll > 20, `прокрутка ${beforeScroll}`);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    const afterScroll = await page.evaluate(() => document.querySelector("[data-signal-band='local'] .fl-signal-band__scroll").scrollTop);
    assert.equal(afterScroll, beforeScroll);
    const fit = await page.evaluate(() => {
      const panel = document.querySelector("#signal-panel").getBoundingClientRect().height;
      const globalBand = document.querySelector("[data-signal-band='global'] .fl-signal-band__scroll");
      const localBand = document.querySelector("[data-signal-band='local'] .fl-signal-band__scroll");
      const value = document.querySelector("#live-signals tr[data-value] td:last-child");
      return {
        globalShare: globalBand.getBoundingClientRect().height / panel,
        globalScrolls: globalBand.scrollHeight > globalBand.clientHeight + 1,
        localScrolls: localBand.scrollHeight > localBand.clientHeight + 1,
        align: getComputedStyle(value).textAlign,
        pad: getComputedStyle(value).padding,
      };
    });
    assert.ok(fit.globalShare <= 0.45, `доля глобальных ${fit.globalShare}`);
    assert.equal(fit.globalScrolls, true);
    assert.equal(fit.localScrolls, true);
    assert.equal(fit.align, "right");
    assert.equal(fit.pad, "4px 8px");

    await page.locator(".fl-tree-node__name", { hasText: "South" }).click();
    await page.locator("#live-signals tr[data-scope='local'][data-network='red_1'][data-value='3']").waitFor();
    assert.equal(await page.locator("#live-signals tr[data-scope='local'][data-network='red_2']").count(), 0);
    assert.equal(await page.locator("#live-signals tr[data-scope='global'][data-network='green_1']").count(), 1);
    await page.locator("#signal-filter").fill("red_1");
    await page.waitForFunction(() => document.querySelectorAll("#live-signals tr[data-scope='global'][data-network]").length === 0
      && document.querySelectorAll("#live-signals tr[data-scope='local'][data-network]").length === 1);
    assert.equal(await page.locator("#live-signals tr[data-scope='local'][data-network='red_1']").count(), 1);
    await page.locator("#signal-filter").fill("");

    await page.locator("[data-signal-group='global']").click();
    await page.locator("[data-signal-group='local']").click();
    const collapsed = await page.evaluate(() => {
      const bands = [...document.querySelectorAll("#signal-panel [data-signal-band]")];
      const first = bands[0].getBoundingClientRect();
      const second = bands[1].getBoundingClientRect();
      const button = bands[0].querySelector("button").getBoundingClientRect();
      return {
        gap: second.top - first.bottom,
        onlyHeader: Math.abs(first.height - button.height) < 2,
      };
    });
    assert.ok(Math.abs(collapsed.gap - 8) < 1.5, `промежуток ${collapsed.gap}`);
    assert.equal(collapsed.onlyHeader, true);
    await page.locator("[data-signal-group='global']").click();
    await page.locator("[data-signal-group='local']").click();

    await page.setViewportSize({ width: 390, height: 800 });
    await page.locator("[data-work-view='networks']").click();
    await page.locator("#live-signals tr[data-scope='global'][data-network='green_2']").waitFor();
    const phone = await page.evaluate(() => {
      const localBand = document.querySelector("[data-signal-band='local'] .fl-signal-band__scroll");
      const globalBand = document.querySelector("[data-signal-band='global'] .fl-signal-band__scroll");
      return {
        pad: getComputedStyle(document.querySelector("#signal-panel .fl-table td")).padding,
        localScrolls: localBand.scrollHeight > localBand.clientHeight + 1,
        globalScrolls: globalBand.scrollHeight > globalBand.clientHeight + 1,
        overflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
      };
    });
    assert.equal(phone.pad, "4px 8px");
    assert.equal(phone.globalScrolls, true);
    assert.equal(phone.overflow, true);
    assert.equal(await page.locator("#live-signals tr[data-scope='local'][data-network='red_1']").count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("обзор глобального раздела возвращается из документации и не запускает прогон", { timeout: 180_000 }, async () => {
  const tree = [
    {
      id: "f1",
      type: "folder",
      name: "Внешняя",
      children: [{
        id: "f2",
        type: "folder",
        name: "Внутренняя",
        children: [section({ id: "s1", type: "global-section", name: "Dispatch", scheme: constant("hub", "green_1", 1) })],
      }],
    },
    {
      id: "f3",
      type: "folder",
      name: "Архив",
      children: [section({ id: "s2", type: "section", name: "North", scheme: constant("north", "red_2", 2) })],
    },
  ];
  for (const pathname of ["/", "/factorio-ide/"]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      await context.addInitScript((payload) => {
        localStorage.setItem(payload.key, payload.raw);
      }, { key: draftStorageKey(pathname), raw: draftBody(tree, "s1") });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(url(pathname));
      await page.locator("#overview-view").waitFor();
      assert.equal(await page.locator("#overview-view").isVisible(), true);
      await page.locator("[data-work-view='overview']").click();
      const archive = page.locator("[data-tree-node]", { hasText: "Архив" }).locator("[data-tree-toggle]").first();
      await archive.click();
      assert.equal(await archive.getAttribute("aria-expanded"), "false");
      await page.locator("[data-signal-group='global']").click();
      await page.waitForFunction(() => document.querySelector("#step")?.disabled === false);
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
      assert.equal(await page.locator("[data-work-view='overview']").getAttribute("aria-expanded"), "true");
      assert.equal(await page.locator("[data-signal-group='local']").getAttribute("aria-expanded"), "true");
      await page.locator("[data-topbar-menu] summary").click();
      await followEditorLink(page, page.getByRole("link", { name: "Документация" }));
      await page.locator("[data-docs]").waitFor();
      await page.getByRole("button", { name: "Меню" }).click();
      await followEditorLink(page, page.getByRole("link", { name: "В редактор" }));
      await page.locator("#overview-view").waitFor();
      assert.equal(await page.locator("#overview-view").isVisible(), true);
      assert.equal(await page.locator("[data-work-view='overview']").getAttribute("aria-expanded"), "true");
      assert.equal(await page.locator("[data-signal-group='global']").getAttribute("aria-expanded"), "false");
      assert.equal(await page.locator("[data-signal-group='local']").getAttribute("aria-expanded"), "true");
      const folders = await page.evaluate(() => [...document.querySelectorAll("[data-tree-toggle]")].map((node) => ({
        name: node.textContent,
        open: node.getAttribute("aria-expanded"),
      })));
      assert.equal(folders.find((item) => item.name.includes("Внутренняя"))?.open, "true");
      assert.equal(folders.find((item) => item.name.includes("Архив"))?.open, "false");
      assert.equal(await page.locator("#toolbar").getAttribute("data-playback"), "paused");
      assert.equal(await page.locator("#tick-value").textContent(), "—");
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }
});
