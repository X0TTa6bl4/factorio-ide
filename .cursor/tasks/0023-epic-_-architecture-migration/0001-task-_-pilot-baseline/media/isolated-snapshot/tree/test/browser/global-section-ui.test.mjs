/** Глобальный раздел, панель «Сети», смена типа и группы сетей. */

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
  await context.addInitScript(() => {
    window.__configAnalysisNoWorker = true;
    window.__topologyDebounceMs = 0;
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url(pathname));
  await page.locator("#document").waitFor();
  await page.locator("[data-section-name]").waitFor();
  await page.evaluate(() => {
    for (const node of document.querySelectorAll(".fl-network-panel__group")) {
      if (node instanceof HTMLDetailsElement) node.open = true;
    }
  });
  return { page, errors };
}

test("создание, панель сетей, цвет имени и смена типа с клавиатуры", { timeout: 180_000 }, async () => {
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
    assert.equal(await page.locator("#scheme-view").isVisible(), true);
    assert.equal(await page.locator("[data-work-view='code']").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("[data-work-view='overview']").count(), 0);

    const scheme = `${constant("ready", "green_1", 4)}\n${constant("alarm", "red_1", 2)}`;
    await page.locator("#document").fill(scheme);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.waitForTimeout(1200);
    await page.waitForFunction(() => document.querySelector("#signal-band-global .fl-network-block[data-network='green_1']"), null, { timeout: 60_000 });
    await page.waitForFunction(() => document.querySelector("#signal-band-global details.fl-network-block__links[data-network='green_1'] [data-connection-jump]"), null, { timeout: 60_000 });
    const order = await page.locator("#signal-band-global .fl-network-block").evaluateAll((nodes) => nodes.map((node) => node.dataset.network));
    assert.deepEqual(order, ["green_1", "red_1"]);
    const colors = await page.locator("#signal-band-global details.fl-network-block__links .fl-wire-name").evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).color));
    assert.equal(colors[0], colors[1]);
    const dots = await page.locator("#signal-band-global details.fl-network-block__links .fl-wire-dot").evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).backgroundColor));
    assert.notEqual(dots[0], dots[1]);
    const greenLinks = page.locator("#signal-band-global details.fl-network-block__links[data-network='green_1']");
    await greenLinks.evaluate((node) => {
      if (node instanceof HTMLDetailsElement) node.open = true;
    });
    const greenConnections = greenLinks.locator("[data-connection-jump]");
    await greenConnections.first().waitFor({ state: "visible" });
    assert.match(await greenConnections.first().innerText(), /ready/);
    assert.match(await greenConnections.first().getAttribute("aria-label"), /Выход/);
    await greenConnections.first().click();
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

test("группы значений, узкая панель сетей и черновик при прогоне", { timeout: 180_000 }, async () => {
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
    assert.equal(await page.locator("#scheme-view").isVisible(), true);
    await page.locator("#signal-filter").fill("green_1");
    await page.waitForFunction(() => document.querySelectorAll("#live-signals details.fl-network-panel__disclosure[data-scope='global']").length === 1);
    await page.locator("#signal-filter").fill("");
    await page.locator("#play").click();
    await page.waitForFunction(() => {
      const tick = document.querySelector("#tick-value")?.textContent ?? "";
      return tick !== "" && tick !== "—";
    });
    await page.locator(".fl-tree-node__name", { hasText: "North" }).click();
    await page.locator("#live-signals .fl-live-signals__row[data-scope='global']").first().waitFor();
    const globals = await page.locator("#live-signals .fl-live-signals__row[data-scope='global']").evaluateAll((nodes) => nodes.map((node) => node.dataset.network));
    assert.equal(globals.includes("green_1"), true);
    assert.equal(globals.includes("red_1"), true);
    assert.equal(new Set(globals).size, globals.length);
    const northLocal = await page.locator("#live-signals .fl-live-signals__row[data-scope='local']").evaluateAll((nodes) => nodes.map((node) => node.dataset.network));
    assert.equal(northLocal.includes("green_2"), true);
    assert.equal(northLocal.includes("red_1"), false);
    const fit = await page.evaluate(() => {
      const scroller = document.querySelector("#signal-scroll");
      return scroller.scrollHeight > scroller.clientHeight + 1;
    });
    assert.equal(fit, true);
    await page.locator("#signal-filter").fill("green_1");
    await page.waitForFunction(() => document.querySelector("#live-signals .fl-live-signals__row[data-scope='global'][data-network='green_1']"));
    assert.equal(await page.locator("#live-signals .fl-live-signals__row[data-scope='local'][data-network='green_2']").count(), 0);
    await page.locator("#signal-filter").fill("");

    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 700 });
      await page.locator("[data-tree-open]").click();
      await page.locator(".fl-tree-node__name", { hasText: "Dispatch" }).click();
      await page.keyboard.press("Escape");
      await page.locator("[data-work-view='networks']").click();
      const scroller = page.locator("#signal-scroll");
      const before = await scroller.evaluate((node) => {
        node.scrollTop = node.scrollHeight;
        return node.scrollTop;
      });
      assert.ok(before > 0, `${width} список`);
      await page.locator("#live-signals details.fl-network-block__links[data-network='red_1']").evaluate((node) => {
        if (node instanceof HTMLDetailsElement) node.open = true;
      });
      const jump = page.locator("#live-signals details.fl-network-block__links[data-network='red_1'] [data-connection-jump]").first();
      await jump.waitFor({ state: "visible" });
      await jump.click();
      assert.equal(await page.locator("#scheme-view").isVisible(), true);
      await page.locator("[data-work-view='networks']").click();
      await page.locator("#live-signals .fl-live-signals__row[data-scope='global'][data-network='red_1']").waitFor();
      const value = await page.locator("#live-signals .fl-live-signals__row[data-network='red_1'][data-scope='global']").first().getAttribute("data-value");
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
    const valueHeight = await page.locator("#live-signals .fl-live-signals__row[data-network='red_1']").first().evaluate((node) => Math.round(node.getBoundingClientRect().height));
    await page.locator("#tree-type-apply").click();
    await typeDialog.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.querySelector("#signal-panel")?.dataset.run === "stale"
      && !document.querySelector("#live-signals [data-value]")
      && document.querySelector("#live-signals details.fl-network-block__links[data-network='red_1']"));
    assert.equal(await page.locator("#stale-note, [data-run-pending]").count(), 0);
    assert.equal(await page.locator("#tick-value").textContent(), tickBefore);
    assert.equal(await page.locator("#tick-value").getAttribute("data-current"), "false");
    assert.doesNotMatch(await page.locator("#signal-panel").innerText(), /\{|Старый прогон|Симуляция ещё не запущена/);
    assert.equal(await page.locator("#live-signals details.fl-network-block__links[data-network='red_1']").count(), 1);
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
    await page.locator("#live-signals details.fl-network-block__links[data-network='green_1']").waitFor();
    const idle = await page.locator("#live-signals details.fl-network-block__links[data-network]").evaluateAll((nodes) => nodes.map((node) => node.dataset.network));
    assert.equal(idle.includes("green_1"), true);
    assert.ok(idle.length >= 3);
    assert.doesNotMatch(await page.locator("#live-signals").innerText(), /Симуляция ещё не запущена/);
    assert.equal(await page.locator("#stale-note, [data-run-pending]").count(), 0);
    const connections = await page.locator("#live-signals [data-connection-jump]").count();
    assert.ok(connections > 0);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    const north = await page.locator("#live-signals .fl-live-signals__row[data-network]").evaluateAll((nodes) => nodes.map((node) => ({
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
      const scroller = document.querySelector("#signal-scroll");
      scroller.scrollTop = 48;
      return scroller.scrollTop;
    });
    assert.ok(beforeScroll > 20, `прокрутка ${beforeScroll}`);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    const afterScroll = await page.evaluate(() => document.querySelector("#signal-scroll").scrollTop);
    assert.equal(afterScroll, beforeScroll);
    const fit = await page.evaluate(() => {
      const scroller = document.querySelector("#signal-scroll");
      const value = document.querySelector("#live-signals .fl-live-signals__row[data-value] .fl-live-signals__value");
      const summary = value?.closest("summary") ?? value?.closest(".fl-network-block__signal-flat");
      return {
        scrolls: scroller.scrollHeight > scroller.clientHeight + 1,
        align: value ? getComputedStyle(value).textAlign : "",
        pad: summary ? getComputedStyle(summary).padding : "",
      };
    });
    assert.equal(fit.scrolls, true);
    assert.equal(fit.align, "end");
    assert.equal(fit.pad, "4px 6px");

    await page.locator(".fl-tree-node__name", { hasText: "South" }).click();
    await page.locator("#live-signals .fl-live-signals__row[data-scope='local'][data-network='red_1'][data-value='3']").waitFor();
    assert.equal(await page.locator("#live-signals .fl-live-signals__row[data-scope='local'][data-network='red_2']").count(), 0);
    assert.equal(await page.locator("#live-signals .fl-live-signals__row[data-scope='global'][data-network='green_1']").count(), 1);
    await page.locator("#signal-filter").fill("red_1");
    await page.waitForFunction(() => document.querySelectorAll("#live-signals .fl-live-signals__row[data-scope='global'][data-network]").length === 0
      && document.querySelectorAll("#live-signals .fl-live-signals__row[data-scope='local'][data-network]").length === 1);
    assert.equal(await page.locator("#live-signals .fl-live-signals__row[data-scope='local'][data-network='red_1']").count(), 1);
    await page.locator("#signal-filter").fill("");

    await page.locator("#signal-group-global").click();
    await page.locator("#signal-group-local").click();
    const collapsed = await page.evaluate(() => {
      const bands = [...document.querySelectorAll("#live-signals .fl-network-panel__group")];
      const first = bands[0].getBoundingClientRect();
      const second = bands[1].getBoundingClientRect();
      const summary = bands[0].querySelector("summary").getBoundingClientRect();
      return {
        gap: second.top - first.bottom,
        onlyHeader: Math.abs(first.height - summary.height) <= 10,
        bothClosed: !bands[0].open && !bands[1].open,
      };
    });
    assert.equal(collapsed.bothClosed, true);
    assert.equal(collapsed.onlyHeader, true);
    await page.locator("#signal-group-global").click();
    await page.locator("#signal-group-local").click();

    await page.setViewportSize({ width: 390, height: 800 });
    await page.locator("[data-work-view='networks']").click();
    await page.locator("#live-signals .fl-live-signals__row[data-scope='global'][data-network='green_2']").waitFor();
    const phone = await page.evaluate(() => {
      const scroller = document.querySelector("#signal-scroll");
      const summary = document.querySelector("#signal-panel .fl-network-block__signal summary")
        ?? document.querySelector("#signal-panel .fl-network-block__signal-flat");
      return {
        pad: summary ? getComputedStyle(summary).padding : "",
        scrolls: scroller.scrollHeight > scroller.clientHeight + 1,
        overflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
      };
    });
    assert.equal(phone.pad, "4px 6px");
    assert.equal(phone.scrolls, true);
    assert.equal(phone.overflow, true);
    assert.equal(await page.locator("#live-signals .fl-live-signals__row[data-scope='local'][data-network='red_1']").count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("глобальный раздел сохраняет «Код» после документации и не запускает прогон", { timeout: 180_000 }, async () => {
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
      await page.locator("#document").waitFor();
      assert.equal(await page.locator("#scheme-view").isVisible(), true);
      assert.equal(await page.locator("[data-work-view='code']").getAttribute("aria-expanded"), "true");
      assert.equal(await page.locator("[data-work-view='overview']").count(), 0);
      const archive = page.locator("[data-tree-node]", { hasText: "Архив" }).locator("[data-tree-toggle]").first();
      await archive.click();
      assert.equal(await archive.getAttribute("aria-expanded"), "false");
      await page.locator("#signal-group-global").click();
      await page.waitForFunction(() => document.querySelector("#step")?.disabled === false);
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
      assert.equal(await page.locator("[data-work-view='code']").getAttribute("aria-expanded"), "true");
      assert.equal(await page.locator("#signal-panel").getAttribute("data-run"), "current");
      await page.locator("[data-topbar-menu] summary").click();
      await followEditorLink(page, page.getByRole("link", { name: "Документация" }));
      await page.locator("[data-docs]").waitFor();
      await page.getByRole("button", { name: "Меню" }).click();
      await followEditorLink(page, page.getByRole("link", { name: "В редактор" }));
      await page.locator("#document").waitFor();
      assert.equal(await page.locator("#scheme-view").isVisible(), true);
      assert.equal(await page.locator("[data-work-view='code']").getAttribute("aria-expanded"), "true");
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
