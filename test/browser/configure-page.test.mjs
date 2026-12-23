import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { CONFIGURATION_EXAMPLE } from "../../src/config-editor.js";
import {
  ANALYSIS_READY_FIXTURE_NETWORKS,
  STARTER_EXAMPLE_NETWORK,
  readStarterExamplePanel,
  starterExamplePanelAccepted,
  waitEditorTopologyPublished,
  waitStarterExampleNetworkVisible,
} from "./analysis-topology-readiness.mjs";
import { chooseSelect } from "./choose-select.mjs";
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

const WIDTHS = [320, 390, 768, 1024, 1440];

function track(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

async function waitEditorAnalysis(page, expect = "settled") {
  await page.waitForFunction((mode) => {
    const kind = document.querySelector("#editor-status")?.dataset.kind ?? "ok";
    if (kind === "checking" || kind === "dirty") return false;
    if (mode === "ok") {
      return kind === "ok" && document.querySelector("#document-state")?.textContent === "Код проверен";
    }
    if (mode === "invalid") {
      return (kind === "error" || kind === "errors") && document.querySelector("#play")?.disabled === true;
    }
    return true;
  }, expect, { timeout: 60_000 });
}

function caretSuggestClosed() {
  return !document.querySelector("[data-suggest='caret']")?.matches(":popover-open");
}

async function openConfigure(width = 1280, pathname = "/factorio-ide/pages/configure/", platform = "", { topology = true } = {}) {
  const profile = topology ? PROFILE_PRODUCTION : PROFILE_FAST_MOCK;
  const context = await browser.newContext(
    withBrowserProfile({ viewport: { width, height: 900 } }, profile),
  );
  if (platform) {
    await context.addInitScript((kind) => {
      const mac = kind === "mac";
      const platformName = mac ? "MacIntel" : "Win32";
      const agent = mac
        ? "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"
        : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";
      Object.defineProperty(Navigator.prototype, "platform", { configurable: true, get: () => platformName });
      Object.defineProperty(Navigator.prototype, "userAgent", { configurable: true, get: () => agent });
      Object.defineProperty(Navigator.prototype, "userAgentData", {
        configurable: true,
        get: () => ({ platform: mac ? "macOS" : "Windows" }),
      });
    }, platform);
  }
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}${pathname}`);
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
    && document.querySelector("#toolbar")?.dataset.playback === "paused"
    && document.querySelector("#tick-value")?.textContent === "—"
    && document.querySelector("#step")?.disabled === false);
  if (topology) {
    await waitEditorTopologyPublished(page, undefined, { requireNetworkBlocks: pathname.includes("/pages/configure/") });
  }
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

async function replaceInDocument(page, from, to) {
  await page.evaluate(({ from, to }) => {
    const area = document.querySelector("#document");
    area.focus();
    area.value = area.value.replace(from, to);
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: to }));
  }, { from, to });
}

async function waitSignalClock(page, value, { tick = null, timeout = 60_000 } = {}) {
  await page.waitForFunction(({ expectValue, expectTick }) => {
    if (expectTick !== null && document.querySelector("#tick-value")?.textContent !== String(expectTick)) return false;
    const row = document.querySelector("#live-signals .fl-live-signals__row[data-network='red_1'][data-channel='signal-clock']");
    return row?.dataset.value === expectValue;
  }, { expectValue: value, expectTick: tick }, { timeout });
}

async function clickStep(page) {
  const prevTick = await page.locator("#tick-value").textContent();
  await page.locator("#step").click();
  await page.waitForFunction((previous) => {
    const busy = document.querySelector("#toolbar")?.getAttribute("aria-busy") === "true";
    if (busy) return false;
    const tick = document.querySelector("#tick-value");
    if (!tick || tick.dataset.current !== "true" || tick.textContent === "—") return false;
    if (previous === "—" || previous === "") return true;
    return tick.textContent !== previous;
  }, prevTick ?? "", { timeout: 120_000 });
}

test("запуск, шаг и отказ ошибочной схемы", { timeout: 180_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    await clickStep(page);
    const clock = page.locator("#live-signals .fl-live-signals__row[data-network='red_1'][data-channel='signal-clock']");
    await clock.waitFor({ state: "attached", timeout: 60_000 });
    const first = Number(await clock.getAttribute("data-value"));
    assert.ok(Number.isFinite(first));
    await clickStep(page);
    assert.equal(Number(await clock.getAttribute("data-value")), first + 1);

    await replaceInDocument(page, "constant: 60", "constant: 1.5");
    await waitEditorAnalysis(page, "invalid");
    await page.waitForFunction(() => document.querySelector("#play")?.disabled === true
      && (document.querySelector("#editor-status")?.dataset.kind === "error"
        || document.querySelector("#editor-status")?.dataset.kind === "errors"), { timeout: 60_000 });
    assert.equal(await page.locator("#play").isDisabled(), true);
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    assert.equal(await page.locator("#tick-value").getAttribute("data-current"), "false");
    assert.equal(await page.locator("#signal-panel").getAttribute("data-run"), "none");
    assert.equal(await page.locator("#live-signals [data-value]").count(), 0);
    assert.equal(await page.locator("#stale-note, [data-run-pending]").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("редактор подсвечивает слова конфигурации и пути сигналов", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    const words = await page.locator(".fl-editor__paint .kw").allTextContents();
    const types = await page.locator(".fl-editor__paint .type").allTextContents();
    const paths = await page.locator(".fl-editor__paint .path").allTextContents();
    assert.ok(types.includes("Constant"));
    assert.ok(types.includes("Decider"));
    assert.ok(words.includes("true"));
    assert.ok(paths.includes("signal_clock"));
    const keyword = await page.locator(".fl-editor__paint .kw").first().evaluate((node) => getComputedStyle(node).color);
    const field = await page.locator("#document").evaluate((node) => getComputedStyle(node).color);
    assert.notEqual(keyword, field);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("код и таблица не растягивают документ на контрольных ширинах", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure(1440);
  try {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const metrics = await page.evaluate(() => ({
        document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        editor: getComputedStyle(document.querySelector("#document")).overflowY,
        table: getComputedStyle(document.querySelector("#signal-scroll")).overflow,
      }));
      assert.ok(metrics.document <= 1, `ширина ${width}: документ ${metrics.document}`);
      assert.equal(metrics.editor, "auto");
      assert.equal(metrics.table, "auto");
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("инспектор справа прокручивает секции и не забирает фокус", { timeout: 90_000 }, async () => {
  const networks = Array.from({ length: 24 }, (_, index) => `constant item_${index} = new Constant({
  enabled: true,
  red_output: red_${index},
  signals: [{ signal: Signal.Signals.signal_A, constant: ${index + 1} }]
})`).join("\n");
  for (const pathname of ["/", "/pages/configure/"]) {
    const { page, context, errors } = await openConfigure(1440, pathname);
    try {
      assert.equal(await page.locator(".fl-screen__drawers").count(), 0);
      assert.equal(await page.locator(".fl-editor-inspector").count(), 1);
      const ids = ["signal-panel", "editor-status", "document-state"];
      assert.equal(await page.locator("#devices-panel, #forms-panel").count(), 0);
      for (const id of ids) assert.equal(await page.locator(`[id="${id}"]`).count(), 1, `${pathname} ${id}`);
      const dupes = await page.evaluate(() => {
        const found = [...document.querySelectorAll("[id]")].map((node) => node.id);
        return found.filter((id, index) => found.indexOf(id) !== index);
      });
      assert.deepEqual(dupes, []);
      await page.locator("#document").fill(networks);
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelectorAll("#live-signals .fl-live-signals__row[data-network]").length >= 20);

      await page.setViewportSize({ width: 390, height: 600 });
      await page.waitForFunction(() => window.matchMedia("(max-width: 900px)").matches
        && document.querySelector("#networks-column")?.hidden === true);
      await page.locator('[data-work-view="networks"]').click();
      await page.locator("#signal-filter").focus();
      await page.locator("#signal-filter").fill("red_3");
      assert.equal(await page.evaluate(() => document.activeElement.id), "signal-filter");
      await page.locator("#signal-filter").fill("");
      await page.evaluate(() => {
        for (const node of document.querySelectorAll(".fl-network-panel__group")) {
          if (node instanceof HTMLDetailsElement) node.open = true;
        }
      });
      const metrics = await page.evaluate(() => {
        const scroller = document.scrollingElement;
        const before = scroller.scrollTop;
        scroller.scrollTop = before + 300;
        const documentScrolls = scroller.scrollTop > before + 1;
        scroller.scrollTop = before;
        const table = document.querySelector("#signal-scroll");
        return {
          documentScrolls,
          tableScrolls: table.scrollHeight > table.clientHeight + 1,
          scrollHeight: table.scrollHeight,
          clientHeight: table.clientHeight,
          rows: document.querySelectorAll("#live-signals .fl-live-signals__row").length,
        };
      });
      assert.equal(metrics.documentScrolls, false, pathname);
      assert.equal(metrics.tableScrolls, true, `${pathname}: rows ${metrics.rows}, ${metrics.scrollHeight}/${metrics.clientHeight}`);
      await page.locator('[data-work-view="code"]').click();
      const codeScrolls = await page.evaluate(() => {
        const area = document.querySelector("#document");
        return area.scrollHeight > area.clientHeight + 1;
      });
      assert.equal(codeScrolls, true, pathname);
      await page.setViewportSize({ width: 1440, height: 900 });

      await page.locator("#document").fill(networks.replace("constant: 1 }", "constant: 1.5 }"));
      await page.waitForFunction(() => document.querySelector("#status-list") && !document.querySelector("#status-list").hidden);
      await page.locator("#status-list").click();
      await page.locator("#status-jump").focus();
      await page.keyboard.press("Enter");
      const jumped = await page.evaluate(() => {
        const area = document.querySelector("#document");
        return {
          selected: area.value.slice(area.selectionStart, area.selectionEnd),
          focus: document.activeElement === area,
          status: document.querySelector("#status-list")?.getAttribute("aria-label") ?? "",
        };
      });
      assert.match(jumped.selected, /1\.5/);
      assert.match(jumped.status, /1 ошибка/);
      assert.match(jumped.status, /целым числом/);
      assert.equal(jumped.focus, true, pathname);

      await page.setViewportSize({ width: 390, height: 600 });
      await page.waitForFunction(() => window.matchMedia("(max-width: 900px)").matches
        && document.querySelector("#code-panel")?.hidden === false
        && document.querySelector("#networks-column")?.hidden === true);
      assert.equal(await page.evaluate(() => document.activeElement?.id), "document");
      await page.locator('[data-work-view="networks"]').click();
      const idleScroll = await page.evaluate(() => {
        const scroller = document.scrollingElement;
        const before = scroller.scrollTop;
        scroller.scrollTop = before + 300;
        const documentScrolls = scroller.scrollTop > before + 1;
        scroller.scrollTop = before;
        return documentScrolls;
      });
      assert.equal(idleScroll, false, pathname);
      assert.equal(await page.locator("#tick-value").textContent(), "—");
      assert.equal(await page.locator("#live-signals [data-value]").count(), 0);
      await page.locator('[data-work-view="code"]').click();
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("станция публикует присутствие и снимает его на следующем шаге", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    await page.locator("#document").fill(`constant go = new Constant({
  enabled: true,
  red_output: red_go,
  signals: [{ signal: Signal.Signals.signal_D, constant: 1 }]
})
station stop = new Station({
  depart: Signal.Signals.signal_D,
  red_input: red_go,
  red_output: red_stop
})
train loco = new Train({
  route: [stop],
  transit: 1,
  at: 0
})`);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#live-signals [data-network='red_stop'][data-signal='signal-T']")?.dataset.value === "1");
    await page.locator("#step").click();
    await page.waitForFunction(() => !document.querySelector("#live-signals [data-network='red_stop'][data-signal='signal-T']"));
    assert.equal(await page.locator("#tick-value").textContent(), "1");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("корень показывает редактор, прогон и две сети одного сигнала", { timeout: 60_000 }, async () => {
  for (const pathname of ["/", "/factorio-ide/"]) {
    const { page, context, errors } = await openConfigure(1280, pathname);
    try {
      assert.equal(await page.locator("#demo-rows").count(), 0);
      assert.equal(await page.locator("#forms-panel, #devices-panel").count(), 0);
      assert.equal(await page.locator("#diagnostics-panel, #document-hint").count(), 0);
      assert.equal(await page.locator("#open-events").count(), 0);
      assert.equal((await page.locator("[data-work-view='events']").textContent()).trim(), "События");
      assert.equal(await page.locator("[data-work-view='events']").evaluate((node) => node.tagName), "BUTTON");
      const widths = await page.evaluate(() => ({
        code: document.querySelector("#document").closest("section").getBoundingClientRect().width,
        signals: document.querySelector("#signal-panel").getBoundingClientRect().width,
      }));
      assert.ok(widths.code > widths.signals, `${pathname}: код ${widths.code}, сети ${widths.signals}`);

      const schemeBeforePlay = await page.locator("#document").inputValue();
      assert.equal(schemeBeforePlay, CONFIGURATION_EXAMPLE, `${pathname}: без собственного черновика открыт CONFIGURATION_EXAMPLE`);
      assert.equal(await page.locator("#tick-value").textContent(), "—", `${pathname}: наблюдение панели до Play`);
      await waitStarterExampleNetworkVisible(page, 10_000);
      const panelBeforePlay = await readStarterExamplePanel(page);
      assert.equal(panelBeforePlay.noWorker, false, JSON.stringify(panelBeforePlay));
      assert.equal(panelBeforePlay.bridgeInstalled, true, JSON.stringify(panelBeforePlay));
      assert.equal(panelBeforePlay.bridgeReady, true, JSON.stringify(panelBeforePlay));
      assert.equal(panelBeforePlay.pending, false, JSON.stringify(panelBeforePlay));
      assert.equal(panelBeforePlay.tick, "—", JSON.stringify(panelBeforePlay));
      assert.equal(panelBeforePlay.run, "none", JSON.stringify(panelBeforePlay));
      assert.equal(
        starterExamplePanelAccepted({
          ...panelBeforePlay,
          exampleLoaded: schemeBeforePlay === CONFIGURATION_EXAMPLE,
        }),
        true,
        `${pathname}: до Play панель показывает сеть ${STARTER_EXAMPLE_NETWORK}: ${JSON.stringify(panelBeforePlay)}`,
      );
      assert.ok(panelBeforePlay.networks.includes(STARTER_EXAMPLE_NETWORK), JSON.stringify(panelBeforePlay));
      for (const foreignNetwork of ANALYSIS_READY_FIXTURE_NETWORKS) {
        assert.equal(panelBeforePlay.networks.includes(foreignNetwork), false, JSON.stringify(panelBeforePlay));
      }

      await chooseSelect(page, "speed", "10");
      await page.locator("#play").click();
      await page.waitForFunction(() => Number(document.querySelector("#tick-value")?.textContent) >= 2);
      await page.locator("#play").click();
      await page.waitForFunction(() => document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false"
        && document.querySelector("#back")?.disabled === false
        && document.querySelector("#play")?.getAttribute("aria-label") === "Запустить"
        && document.querySelector("#play")?.getAttribute("aria-pressed") === "false");
      const paused = await page.locator("#tick-value").textContent();
      await page.waitForTimeout(350);
      assert.equal(await page.locator("#tick-value").textContent(), paused);
      const text = await page.locator("#document").inputValue();
      await page.locator("#back").click();
      await page.waitForFunction((current) => document.querySelector("#tick-value")?.textContent !== current, paused);
      assert.equal(await page.locator("#document").inputValue(), text);
      await page.locator("#reset").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—"
        && document.querySelector("#tick-value")?.dataset.current === "false"
        && document.querySelector("#signal-panel")?.dataset.run === "none");

      await page.locator("#document").fill(`Constant({
        enabled: true,
        red_output: red_a,
        signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
      })
      Constant({
        enabled: true,
        green_output: green_b,
        signals: [{ signal: Signal.Signals.signal_A, constant: 4 }]
      })
      Arithmetic({
        red_input: red_a,
        green_input: green_empty,
        left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
        right_operand: { constant: 0 },
        operation: Arithmetic.Operation.SUM,
        return: Signal.Signals.signal_A
      })`);
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
      const red = page.locator("#live-signals .fl-live-signals__row[data-network='red_a'][data-signal='signal-A']");
      const green = page.locator("#live-signals .fl-live-signals__row[data-network='green_b'][data-signal='signal-A']");
      assert.equal(await red.getAttribute("data-value"), "1");
      assert.equal(await red.getAttribute("data-color"), "red");
      assert.equal(await green.getAttribute("data-value"), "4");
      assert.equal(await green.getAttribute("data-color"), "green");
      assert.notEqual(await red.textContent(), await green.textContent());
      const empty = page.locator("#live-signals .fl-network-block__empty[data-network='green_empty']");
      assert.equal(await empty.getAttribute("data-empty"), "true");
      assert.equal(await empty.getAttribute("data-value"), null);
      await page.locator("#signal-filter").fill("green_b");
      await page.waitForFunction(() => document.querySelectorAll("#live-signals .fl-live-signals__row[data-network='red_a']").length === 0
        && document.querySelector("#live-signals .fl-live-signals__row[data-network='green_b']"));

      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("ошибка открывает место в тексте, черновик возвращается со страницы событий", { timeout: 60_000 }, async () => {
  const broken = await openConfigure(1280, "/factorio-ide/");
  try {
    await broken.page.locator("#step").click();
    await broken.page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await broken.page.locator("#document").fill(await broken.page.locator("#document").inputValue().then((text) => text.replace("constant: 60", "constant: 1.5")));
    await broken.page.waitForFunction(() => document.querySelector("#status-list") && !document.querySelector("#status-list").hidden);
    await broken.page.locator("#status-list").click();
    await broken.page.locator("#status-jump").focus();
    await broken.page.keyboard.press("Enter");
    const jumped = await broken.page.evaluate(() => {
      const area = document.querySelector("#document");
      return {
        selected: area.value.slice(area.selectionStart, area.selectionEnd),
        focus: document.activeElement === area,
        codeShown: document.querySelector("#code-panel")?.hidden === false,
      };
    });
    assert.match(jumped.selected, /1\.5/);
    assert.equal(jumped.codeShown, true);
    assert.equal(jumped.focus, true);
    assert.equal(await broken.page.locator("#play").isDisabled(), true);
    assert.deepEqual(broken.errors, []);
  } finally {
    await broken.context.close();
  }

  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = track(page);
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/`);
    await page.waitForSelector("#document");
    await page.locator("#document").fill("Arithmetic({ left_operand: { red: true, green: false, signal: Signal.Signals.signal_Z } })");
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await page.waitForSelector("#open-editor");
    await page.locator("#open-editor").click();
    await page.waitForFunction(() => (document.querySelector("#document")?.value ?? "").includes("signal_Z"));
    assert.match(page.url(), /\/factorio-ide\/(?:index\.html)?\?draft=1$/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("набор в незаконченном тексте принимает подсказку у каретки", { timeout: 90_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  const area = page.locator("#document");
  const menu = page.locator("[data-suggest='caret']");
  try {
    await area.fill("");
    await area.pressSequentially("Arith", { delay: 15 });
    await menu.waitFor({ state: "visible" });
    const opened = await menu.boundingBox();
    const viewport = page.viewportSize();
    assert.ok(opened.x >= -1 && opened.y >= -1);
    assert.ok(opened.x + opened.width <= viewport.width + 1);
    assert.ok(opened.y + opened.height <= viewport.height + 1);
    await page.keyboard.press("Enter");
    assert.equal(await area.inputValue(), "Arithmetic(\n\t\n)");
    assert.equal(await area.evaluate((node) => node.selectionStart), "Arithmetic(\n\t".length);
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-value='red_input']"));
    await page.keyboard.press("Escape");

    await area.fill("");
    await area.pressSequentially("Arithmetic({ red_input: red_", { delay: 10 });
    await page.waitForFunction(() => {
      const active = document.querySelector("[data-suggest='caret'] [data-active='true']");
      return active?.dataset.value === "red_new";
    });
    await page.keyboard.press("Enter");
    assert.match(await area.inputValue(), /red_input: red_\d+/);
    assert.equal((await area.inputValue()).includes("red_new"), false);

    await area.fill("");
    await area.pressSequentially("return: Signal.Logistic.wood", { delay: 10 });
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-active='true']")?.textContent?.includes("wooden_chest"));
    await page.keyboard.press("Enter");
    assert.match(await area.inputValue(), /return: Signal\.Logistic\.wooden_chest$/);

    await area.fill("");
    await area.pressSequentially("operation: Arithmetic.Operation.", { delay: 10 });
    await page.waitForFunction(() => {
      const active = document.querySelector("[data-suggest='caret'] [data-active='true']");
      const sign = active?.querySelector(".fl-muted")?.textContent ?? "";
      const value = active?.dataset.value ?? "";
      return value.startsWith("Arithmetic.Operation.")
        && sign !== ""
        && sign !== "Operation"
        && !active.textContent.startsWith("Arithmetic.");
    });
    const beforeUndo = await area.inputValue();
    await page.keyboard.press("Enter");
    assert.match(await area.inputValue(), /operation: Arithmetic\.Operation\.[A-Z0-9_]+$/);
    assert.equal((await area.inputValue()).includes("Decider.Operation"), false);
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), beforeUndo);

    await area.fill("Arithmetic({ return: Signal.Logistic.woo, green_output: green_1 })");
    await area.evaluate((node) => {
      const caret = node.value.indexOf("woo") + 3;
      node.focus();
      node.setSelectionRange(caret, caret);
    });
    await page.keyboard.type("d");
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-active='true']")?.textContent?.includes("wooden_chest"));
    await menu.locator("[role='option']", { hasText: "wooden_chest" }).click();
    const completed = await area.inputValue();
    assert.equal(completed.includes("return: Signal.Logistic.wooden_chest, green_output: green_1 }"), true);
    assert.equal(completed.split("green_output").length, 2);
    const caret = await area.evaluate((node) => node.selectionStart);
    assert.equal(completed.slice(caret), ", green_output: green_1 })");

    await area.fill(`${"// row\n".repeat(40)}Arit`);
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
      node.scrollTop = node.scrollHeight;
    });
    await page.keyboard.type("h");
    await menu.waitFor({ state: "visible" });
    const edge = await menu.boundingBox();
    const size = page.viewportSize();
    assert.ok(edge.y >= -1 && edge.y + edge.height <= size.height + 1);
    await area.evaluate((node) => {
      node.scrollTop = 0;
    });
    await page.waitForFunction(caretSuggestClosed);
    await area.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret']").matches(":popover-open"));

    await area.fill("Arith");
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
    await page.keyboard.press("Control+Space");
    await menu.waitFor({ state: "visible" });
    await area.evaluate((node) => node.setSelectionRange(0, 0));
    await page.waitForFunction(caretSuggestClosed);
    await page.keyboard.press("Enter");
    assert.equal((await area.inputValue()).includes("Arithmetic"), false);

    await area.fill("red_input: red_");
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
    await page.keyboard.press("Control+Space");
    await menu.waitFor({ state: "visible" });
    await page.evaluate(() => {
      const node = document.querySelector("#document");
      node.value = "green_input: g";
      node.setSelectionRange(node.value.length, node.value.length);
    });
    await page.keyboard.press("Enter");
    const stale = await area.inputValue();
    assert.equal(stale.includes("red_new"), false);
    assert.equal(stale.includes("green_new"), false);
    assert.equal(stale.includes("Arithmetic"), false);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("каретка обновляет путь и знаки при вводе и удалении", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  const area = page.locator("#document");
  const menu = page.locator("[data-suggest='caret']");
  try {
    await area.fill("");
    await area.pressSequentially("return: Signal.", { delay: 10 });
    await menu.waitFor({ state: "visible" });
    const group = menu.locator("[data-value='Signal.Logistic']");
    assert.equal(await group.textContent(), "Logistic");
    const captions = await menu.locator("[role='option']").evaluateAll((nodes) => nodes.map((node) => ({
      value: node.dataset.value,
      text: node.textContent,
    })));
    assert.equal(captions.every((item) => item.text !== item.value && !item.text.startsWith("Signal.")), true);
    await group.click();
    assert.equal(await area.inputValue(), "return: Signal.Logistic.");
    await page.keyboard.type("wood");
    const chest = menu.locator("[data-value='Signal.Logistic.wooden_chest']");
    await chest.waitFor({ state: "visible" });
    assert.equal(await chest.textContent(), "wooden_chest");
    await page.keyboard.press("Escape");
    assert.equal(await menu.evaluate((node) => node.matches(":popover-open")), false);

    await area.fill("return: Signal.Logistic");
    await area.evaluate((node) => {
      const token = "Logistic";
      const start = node.value.lastIndexOf(token);
      node.focus();
      node.setSelectionRange(start, start + token.length);
    });
    await page.keyboard.press("Backspace");
    assert.equal(await area.inputValue(), "return: Signal.");
    await menu.waitFor({ state: "visible" });
    assert.equal(await menu.locator("[data-value='Signal.Logistic']").textContent(), "Logistic");

    await area.fill("return: Signal.L");
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length - 1, node.value.length - 1);
    });
    await page.keyboard.press("Delete");
    assert.equal(await area.inputValue(), "return: Signal.");
    await menu.waitFor({ state: "visible" });
    assert.equal(await menu.locator("[data-value='Signal.Logistic']").textContent(), "Logistic");

    await area.fill("");
    await area.pressSequentially("Arithmetic({ operation:", { delay: 5 });
    await menu.waitFor({ state: "visible" });
    const sum = menu.locator("[data-value='Arithmetic.Operation.SUM']");
    assert.equal(await sum.textContent(), "SUM +");
    assert.equal(await sum.locator(".fl-muted").textContent(), "+");
    const signs = await menu.locator(".fl-muted").allTextContents();
    assert.equal(signs.includes("Operation"), false);

    await area.fill("");
    await area.pressSequentially("// Signal.", { delay: 5 });
    assert.equal(await menu.evaluate((node) => node.matches(":popover-open")), false);
    await area.fill("");
    await area.pressSequentially("\"Signal.", { delay: 5 });
    assert.equal(await menu.evaluate((node) => node.matches(":popover-open")), false);

    await area.fill("Arith");
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
    await page.keyboard.press("Control+Space");
    await menu.waitFor({ state: "visible" });
    await area.evaluate((node) => {
      node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    });
    await page.waitForFunction(caretSuggestClosed);
    await area.evaluate((node) => {
      node.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        inputType: "insertCompositionText",
        data: "я",
        isComposing: true,
      }));
    });
    assert.equal(await menu.evaluate((node) => node.matches(":popover-open")), false);
    assert.equal(await area.inputValue(), "Arith");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("сетевое имя завершается по Esc, Tab и клику без чужой подсказки", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  const area = page.locator("#document");
  const menu = page.locator("[data-suggest='caret']");
  const caretAt = (token) => area.evaluate((node, name) => {
    const start = node.value.lastIndexOf(name);
    node.focus();
    node.setSelectionRange(start + name.length, start + name.length);
  }, token);
  try {
    await area.fill(`${"\n".repeat(30)}Arithmetic({ red_input: `);
    await caretAt("red_input: ");
    await area.pressSequentially("red_", { delay: 15 });
    await menu.waitFor({ state: "visible" });
    await area.evaluate((node) => {
      node.scrollTop = 0;
    });
    await page.waitForFunction(() => {
      const node = document.querySelector("[data-suggest='caret']");
      return node?.dataset.closeReason === "scroll" && !node.matches(":popover-open");
    });
    assert.match(await area.inputValue(), /red_input: red_$/);
    assert.equal((await area.inputValue()).includes("red_new"), false);

    await area.evaluate((node) => node.setSelectionRange(0, 0));
    await area.fill("Arithmetic({ red_input: red_zz");
    await caretAt("red_zz");
    assert.equal(await menu.evaluate((node) => node.matches(":popover-open")), false);
    await page.keyboard.press("Escape");
    assert.equal(await menu.evaluate((node) => node.dataset.closeReason), "escape");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+Space");
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-value='red_zz']"));
    assert.equal(await menu.locator("[data-value='red_new']").count(), 0);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("[data-suggest='caret']")?.matches(":popover-open"));
    await area.evaluate((node) => node.setSelectionRange(0, 0));
    await page.locator("#undo").click();
    await caretAt("red_zz");
    await page.keyboard.press("Control+Space");
    await page.waitForFunction(() => {
      const node = document.querySelector("[data-suggest='caret']");
      const values = [...(node?.querySelectorAll("[role='option']") ?? [])].map((item) => item.dataset.value);
      return !node?.matches(":popover-open") || !values.includes("red_zz");
    });

    await area.evaluate((node) => node.setSelectionRange(0, 0));
    await area.fill("Arithmetic({ red_input: red_limi");
    await caretAt("red_limi");
    await page.keyboard.press("Tab");
    assert.match(await area.inputValue(), /red_limi\t$/);
    assert.equal((await area.inputValue()).includes("red_new"), false);
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), "Arithmetic({ red_input: red_limi");

    await caretAt("red_limi");
    const box = await area.boundingBox();
    await page.mouse.click(box.x + 12, box.y + 12);
    await page.mouse.click(box.x + 18, box.y + 16);
    await caretAt("red_limi");
    await page.keyboard.press("Control+Space");
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-value='red_limi']"));
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("[data-suggest='caret']")?.matches(":popover-open"));
    await area.evaluate((node) => node.setSelectionRange(0, 0));
    await page.locator("#undo").click();
    await caretAt("red_limi");
    await page.keyboard.press("Control+Space");
    await page.waitForFunction(() => {
      const node = document.querySelector("[data-suggest='caret']");
      const values = [...(node?.querySelectorAll("[role='option']") ?? [])].map((item) => item.dataset.value);
      return !node?.matches(":popover-open") || !values.includes("red_limi");
    });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("структурная вставка ведёт от класса к полю, значению и вложенности", { timeout: 90_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  const area = page.locator("#document");
  const menu = page.locator("[data-suggest='caret']");
  const caretOf = () => area.evaluate((node) => node.selectionStart);
  const valuesOf = () => menu.locator("[role='option']").evaluateAll((nodes) => nodes.map((node) => node.dataset.value));
  try {
    for (const name of ["Arithmetic", "Constant", "Decider", "Selector"]) {
      await area.fill("");
      await area.pressSequentially(name.slice(0, 4), { delay: 10 });
      await menu.waitFor({ state: "visible" });
      await page.keyboard.press("Enter");
      assert.equal(await area.inputValue(), `${name}(\n\t\n)`);
      assert.equal(await caretOf(), `${name}(\n\t`.length);
      await page.waitForFunction((field) => {
        const node = document.querySelector("[data-suggest='caret']");
        return node?.matches(":popover-open") && node.querySelector(`[data-value='${field}']`);
      }, name === "Constant" ? "enabled" : "red_input");
      await page.keyboard.press("Escape");
    }

    await area.fill("Arit");
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
    await page.keyboard.press("Control+Space");
    await menu.waitFor({ state: "visible" });
    await page.keyboard.press("Tab");
    assert.equal(await area.inputValue(), "Arit\t");

    await area.fill("");
    await area.pressSequentially("Arit", { delay: 10 });
    await menu.waitFor({ state: "visible" });
    await page.keyboard.press("Enter");
    const scaffold = "Arithmetic(\n\t\n)";
    const atFields = await caretOf();
    assert.equal(await area.inputValue(), scaffold);
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), "Arit");
    assert.equal(await caretOf(), 4);
    await page.locator("#redo").click();
    assert.equal(await area.inputValue(), scaffold);
    assert.equal(await caretOf(), atFields);
    await area.focus();
    await page.keyboard.press("Control+Space");
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-value='red_input']"));

    await menu.locator("[data-value='red_input']").click();
    assert.equal(await area.inputValue(), "Arithmetic(\n\tred_input: ,\n)");
    const slot = await caretOf();
    assert.equal((await area.inputValue())[slot], ",");
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-value='red_new']"));
    await menu.locator("[data-value='null']").click();
    assert.equal(await area.inputValue(), "Arithmetic(\n\tred_input: null,\n\t\n)");
    const fields = await valuesOf();
    assert.equal(fields.includes("red_input"), false);
    assert.equal(fields.includes("return"), true);

    await menu.locator("[data-value='return']").click();
    assert.match(await area.inputValue(), /return: ,/);
    await page.keyboard.type("Signal.");
    await menu.locator("[data-value='Signal.Logistic']").click();
    const dotted = await area.inputValue();
    assert.match(dotted, /return: Signal\.Logistic\.,/);
    assert.equal(dotted.includes("wooden_chest"), false);
    await page.keyboard.type("wood");
    const beforeLeaf = await area.inputValue();
    const beforeCaret = await caretOf();
    await menu.locator("[data-value='Signal.Logistic.wooden_chest']").click();
    const leafText = await area.inputValue();
    const leafCaret = await caretOf();
    assert.match(leafText, /return: Signal\.Logistic\.wooden_chest,/);
    assert.equal(leafText.includes("return: Signal.Logistic.wooden_chest,\n\t"), true);
    const afterLeaf = await valuesOf();
    assert.equal(afterLeaf.includes("return"), false);
    assert.equal(afterLeaf.includes("red_input"), false);
    assert.equal(afterLeaf.includes("left_operand"), true);
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), beforeLeaf);
    assert.equal(await caretOf(), beforeCaret);
    await page.locator("#redo").click();
    assert.equal(await area.inputValue(), leafText);
    assert.equal(await caretOf(), leafCaret);

    await area.focus();
    await page.keyboard.press("Control+Space");
    await menu.locator("[data-value='left_operand']").waitFor({ state: "visible" });
    await menu.locator("[data-value='left_operand']").click();
    assert.match(await area.inputValue(), /left_operand: \{\},/);
    assert.equal(await area.evaluate((node) => node.value[node.selectionStart - 1]), "{");
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-value='red']"));
    await menu.locator("[data-value='red']").click();
    assert.match(await area.inputValue(), /red: ,/);
    await menu.locator("[data-value='true']").click();
    const inside = await area.inputValue();
    assert.match(inside, /red: true,/);
    assert.match(inside, /left_operand: \{/);
    const inner = await valuesOf();
    assert.equal(inner.includes("green"), true);
    assert.equal(inner.includes("signal"), true);
    assert.equal(inner.includes("red"), false);
    assert.equal(inner.includes("red_input"), false);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("форматирование, Tab и история действуют только в документе", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  const area = page.locator("#document");
  const menu = page.locator("[data-suggest='caret']");
  const source = `${"// row\n".repeat(40)}Arithmetic({ return: Signal.Logistic.wooden_chest, red_input: red_1, green_output: green_1, left_operand: { red: true, green: true, signal: Signal.Logistic.wooden_chest }, right_operand: { constant: 2 }, operation: Arithmetic.Operation.SUM })`;
  try {
    assert.equal(await page.locator("#document-hint").count(), 0);
    const untouched = await area.inputValue();
    await page.locator("#signal-filter").focus();
    await page.keyboard.press("Control+Alt+l");
    assert.equal(await area.inputValue(), untouched);

    await area.fill(source);
    await area.evaluate((node) => {
      const at = node.value.indexOf("return");
      node.focus();
      node.setSelectionRange(at, at + 6);
    });
    await area.press("Meta+Alt+l");
    assert.equal(await area.inputValue(), source);
    const before = await area.evaluate((node) => {
      node.scrollTop = 80;
      const at = node.selectionStart;
      return {
        scroll: node.scrollTop,
        line: node.value.slice(0, at).split("\n").length,
        height: Number.parseFloat(getComputedStyle(node).lineHeight) || 22,
      };
    });
    await area.press("Control+Alt+l");
    const formatted = await area.inputValue();
    assert.match(formatted, /\tred_input: red_1,\n\t/);
    assert.equal(formatted.indexOf("red_input") < formatted.indexOf("return"), true);
    assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "return");
    const after = await area.evaluate((node) => ({
      scroll: node.scrollTop,
      line: node.value.slice(0, node.selectionStart).split("\n").length,
      max: Math.max(0, node.scrollHeight - node.clientHeight),
    }));
    assert.ok(before.scroll > 0);
    const expected = Math.min(after.max, Math.max(0, before.scroll + (after.line - before.line) * before.height));
    assert.ok(Math.abs(after.scroll - expected) < 1);
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), source);
    assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "return");
    await page.locator("#redo").click();
    assert.equal(await area.inputValue(), formatted);

    await area.fill("Constant({ enabled: true })");
    await area.evaluate((node) => {
      const at = node.value.indexOf("true");
      node.focus();
      node.setSelectionRange(at, at + 4);
    });
    await page.keyboard.press("Tab");
    assert.equal(await area.inputValue(), "Constant({ enabled: \t })");
    assert.equal((await page.locator("#gutter").innerText()).includes("02"), false);
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), "Constant({ enabled: true })");
    assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "true");

    await area.fill("Arithmetic({\n\t");
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
    await page.keyboard.press("Control+Space");
    await menu.waitFor({ state: "visible" });
    await page.keyboard.press("Tab");
    assert.equal(await area.inputValue(), "Arithmetic({\n\t\t");
    assert.equal((await area.inputValue()).includes("red_input"), false);
    await area.press("Shift+Tab");
    assert.equal(await area.evaluate((node) => node === document.activeElement), false);
    assert.equal(await area.inputValue(), "Arithmetic({\n\t\t");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("компактное форматирование, каретка и маркер на обоих адресах", { timeout: 90_000 }, async () => {
  const source = "Constant({ enabled: true, signals: [{ signal: Signal.Signals.signal_B, constant: 2 }, { signal: Signal.Signals.signal_A, constant: 1 }] })";
  const expected = `Constant({
	enabled: true,
	signals: [
		{ signal: Signal.Signals.signal_B, constant: 2 },
		{ signal: Signal.Signals.signal_A, constant: 1 }
	]
})
`;
  const typo = "Decider({ when_true: [{ constant: 1, signal: SSignal.Signals.signal_A }], red_input: red_1 })";
  for (const pathname of ["/factorio-ide/", "/factorio-ide/pages/configure/"]) {
    const opened = await openConfigure(1280, pathname);
    const area = opened.page.locator("#document");
    try {
      await area.fill(source);
      await waitEditorAnalysis(opened.page, "ok");
      await area.evaluate((node) => {
        const at = node.value.indexOf("signal_B");
        node.focus();
        node.setSelectionRange(at, at + "signal_B".length);
      });
      await area.press("Control+Alt+l");
      assert.equal(await area.inputValue(), expected, pathname);
      assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "signal_B");
      await opened.page.locator("#undo").click();
      assert.equal(await area.inputValue(), source);
      assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "signal_B");
      await opened.page.locator("#redo").click();
      assert.equal(await area.inputValue(), expected);

      await area.fill(typo);
      await opened.page.waitForFunction(() => [...document.querySelectorAll(".fl-editor__paint .err")].some((node) => node.textContent === "SSignal"));
      await area.press("Control+Alt+l");
      await opened.page.waitForFunction(() => {
        const text = document.querySelector("#document")?.value ?? "";
        return text.includes("when_true: [{ signal: SSignal.Signals.signal_A, constant: 1 }]")
          && [...document.querySelectorAll(".fl-editor__paint .err")].some((node) => node.textContent === "SSignal");
      });
      const metrics = await markMetrics(opened.page, "SSignal");
      assert.ok(metrics.dx <= 2, `${pathname}: dx ${metrics.dx}`);
      assert.ok(metrics.dy <= 2, `${pathname}: dy ${metrics.dy}`);
      assert.deepEqual(opened.errors, []);
    } finally {
      await opened.context.close();
    }
  }
});

async function assertHistoryChrome(page, labels) {
  for (const [id, label, tip] of [
    ["undo", "Отменить правку", labels.undo],
    ["redo", "Повторить правку", labels.redo],
  ]) {
    const button = page.locator(`#${id}`);
    assert.equal(await button.getAttribute("aria-label"), label);
    assert.equal((await button.innerText()).trim(), "");
    assert.equal(await button.locator("svg").getAttribute("aria-hidden"), "true");
    assert.equal(await button.evaluate((node) => node.classList.contains("fl-button--icon")), true);
    assert.equal(await button.getAttribute("aria-describedby"), `${id}-tip`);
    const described = page.locator(`#${id}-tip`);
    assert.equal(await described.getAttribute("role"), "tooltip");
    assert.equal((await described.textContent()).trim(), tip);
    assert.equal(await button.isDisabled(), true);
  }
  const order = await page.locator("#toolbar .fl-toolbar__actions button").evaluateAll((nodes) => nodes.map((node) => node.id));
  assert.equal(order.includes("undo"), false);
  assert.equal(order.includes("redo"), false);
  assert.deepEqual(order, ["back", "play", "step"]);
  const tail = await page.locator("#toolbar .fl-compact-toolbar__tail").evaluate((node) => [...node.children]
    .filter((child) => !child.classList.contains("fl-sr"))
    .map((child) => child.id));
  assert.deepEqual(tail, ["speed", "reset", "tick-value"]);
  const format = page.locator("#format");
  assert.equal(await format.getAttribute("aria-label"), "Форматировать код");
  assert.equal((await format.innerText()).trim(), "");
  assert.equal(await format.locator("svg").getAttribute("aria-hidden"), "true");
  assert.equal(await format.evaluate((node) => node.classList.contains("fl-button--icon")), true);
  assert.equal(await format.getAttribute("aria-describedby"), "format-tip");
  assert.equal(await page.locator("#format-tip").getAttribute("role"), "tooltip");
  assert.equal((await page.locator("#format-tip").textContent()).trim(), labels.format);
  assert.equal(await format.isDisabled(), false);
  const head = await page.locator(".fl-work-edit button").evaluateAll((nodes) => nodes.map((node) => node.id || node.getAttribute("aria-label")));
  assert.deepEqual(head, ["Дерево", "format", "undo", "redo"]);
  const formatBox = await format.boundingBox();
  const undoBox = await page.locator("#undo").boundingBox();
  assert.ok(formatBox.x < undoBox.x);
  assert.equal(Math.round(formatBox.width), 32);
  assert.equal(Math.round(formatBox.height), 32);
  const playBox = await page.locator("#play").boundingBox();
  assert.equal(Math.round(undoBox.width), 32);
  assert.equal(Math.round(undoBox.height), 32);
  assert.ok(undoBox.width < playBox.width - 1);
}

test("иконки отмены и повтора, tooltip и область хоткеев", { timeout: 90_000 }, async () => {
  for (const pathname of ["/", "/factorio-ide/pages/configure/"]) {
    const opened = await openConfigure(1280, pathname, "", { topology: pathname.includes("/pages/configure/") });
    try {
      await assertHistoryChrome(opened.page, {
        format: "Форматировать код · Ctrl+Alt+L",
        undo: "Отменить правку · Ctrl+Z",
        redo: "Повторить правку · Ctrl+Y",
      });
      assert.deepEqual(opened.errors, []);
    } finally {
      await opened.context.close();
    }
  }

  const { page, context, errors } = await openConfigure();
  const area = page.locator("#document");
  try {
    const toolbarBefore = await page.locator("#toolbar").boundingBox();
    const headBefore = await page.locator("#code-panel > .fl-panel__head").boundingBox();
    await page.locator("#redo").locator("xpath=ancestor::*[@data-tooltip][1]").hover();
    await page.waitForFunction(() => document.querySelector("#redo-tip")?.dataset.open === "true");
    assert.match(await page.locator("#redo-tip").innerText(), /Повторить правку · Ctrl\+Y/);
    const toolbarAfter = await page.locator("#toolbar").boundingBox();
    const headAfter = await page.locator("#code-panel > .fl-panel__head").boundingBox();
    assert.equal(toolbarAfter.height, toolbarBefore.height);
    assert.equal(toolbarAfter.width, toolbarBefore.width);
    assert.equal(headAfter.height, headBefore.height);
    assert.equal(headAfter.width, headBefore.width);

    await area.focus();
    await area.evaluate((node) => node.setSelectionRange(node.value.length, node.value.length));
    const original = await area.inputValue();
    await page.keyboard.type("A");
    const mid = `${original}A`;
    assert.equal(await area.inputValue(), mid);
    await page.keyboard.type("B");
    assert.equal(await page.locator("#undo").isDisabled(), false);
    assert.equal(await page.locator("#redo").isDisabled(), true);
    await page.keyboard.press("Control+Alt+z");
    await page.keyboard.press("Control+Meta+z");
    await page.keyboard.press("Control+Shift+y");
    await area.evaluate((node) => {
      node.dispatchEvent(new KeyboardEvent("keydown", {
        key: "z",
        code: "KeyZ",
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
        isComposing: true,
      }));
    });
    assert.equal(await area.inputValue(), `${original}AB`);

    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), mid);
    assert.deepEqual(await area.evaluate((node) => [node.selectionStart, node.selectionEnd]), [mid.length, mid.length]);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), original);
    assert.equal(await page.locator("#undo").isDisabled(), true);
    assert.equal(await page.locator("#redo").isDisabled(), false);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), original);
    await page.keyboard.press("Control+y");
    assert.equal(await area.inputValue(), mid);
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+Shift+z");
    assert.equal(await area.inputValue(), mid);
    await page.keyboard.type("C");
    assert.equal(await area.inputValue(), `${mid}C`);
    assert.equal(await page.locator("#redo").isDisabled(), true);
    await page.keyboard.press("Control+y");
    assert.equal(await area.inputValue(), `${mid}C`);
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), mid);
    const editorPanel = page.locator("#scheme-view .fl-editor");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "document");
    assert.equal(await editorPanel.evaluate((node) => getComputedStyle(node).outlineStyle), "none");
    await page.locator("#redo").click();
    assert.equal(await area.inputValue(), `${mid}C`);
    assert.equal(await editorPanel.evaluate((node) => getComputedStyle(node).outlineStyle), "none");

    await page.locator("#undo").focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "undo");
    assert.equal(await page.locator("#undo").evaluate((node) => node.matches(":focus-visible")), true);
    assert.equal(await page.locator("#undo-tip").getAttribute("data-open"), "true");
    const tipBox = await page.locator("#undo-tip").boundingBox();
    const viewport = page.viewportSize();
    assert.ok(tipBox.x >= 0 && tipBox.y >= 0);
    assert.ok(tipBox.x + tipBox.width <= viewport.width + 1);
    assert.ok(tipBox.y + tipBox.height <= viewport.height + 1);
    const toolbarOpen = await page.locator("#toolbar").boundingBox();
    assert.equal(toolbarOpen.height, toolbarBefore.height);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#undo-tip").getAttribute("data-open"), null);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "undo");

    const kept = await area.inputValue();
    const filter = page.locator("#signal-filter");
    await filter.click();
    await page.keyboard.type("zz");
    assert.equal(await filter.inputValue(), "zz");
    await page.keyboard.press("Control+z");
    assert.notEqual(await filter.inputValue(), "zz");
    assert.equal(await area.inputValue(), kept);

    await page.locator("#toolbar").click();
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), mid);

    const valid = "Constant({ enabled: true, signals: [{ signal: Signal.Logistic.wooden_chest, constant: 1 }] })";
    await area.fill(valid);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await area.fill(valid.replace("constant: 1", "constant: 1.5"));
    await page.waitForFunction(() => /^1 ошибка\. Строка \d+:/.test(document.querySelector("#status-list")?.getAttribute("aria-label") ?? ""));
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), valid);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await page.keyboard.press("Control+y");
    assert.match(await area.inputValue(), /constant: 1\.5/);
    assert.match(await page.locator("#status-list").getAttribute("aria-label"), /^1 ошибка\. Строка \d+:/);

    const source = "Arithmetic({ return: Signal.Logistic.wooden_chest, red_input: red_1 })";
    await area.fill(source);
    await area.evaluate((node) => {
      const at = node.value.indexOf("return");
      node.focus();
      node.setSelectionRange(at, at + "return".length);
    });
    await area.press("Control+Alt+l");
    const formatted = await area.inputValue();
    assert.notEqual(formatted, source);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), source);
    assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "return");
    await page.locator("#redo").click();
    assert.equal(await area.inputValue(), formatted);

    await area.fill("Arithmetic({ red_input: red_limi");
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
    await page.keyboard.press("Tab");
    assert.match(await area.inputValue(), /red_limi\t/);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), "Arithmetic({ red_input: red_limi");
    await page.keyboard.press("Control+Shift+z");
    assert.match(await area.inputValue(), /red_limi\t/);

    await area.fill("Arithmetic({\n\t");
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
    await page.keyboard.press("Control+Space");
    await page.locator("[data-suggest='caret'] [data-value='red_input']").click();
    const inserted = await area.inputValue();
    assert.match(inserted, /red_input: ,/);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), "Arithmetic({\n\t");
    await page.keyboard.press("Control+y");
    assert.equal(await area.inputValue(), inserted);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }

  const mac = await openConfigure(1280, "/factorio-ide/pages/configure/", "mac");
  try {
    await assertHistoryChrome(mac.page, {
      format: "Форматировать код · ⌥⌘L",
      undo: "Отменить правку · ⌘Z",
      redo: "Повторить правку · ⇧⌘Z",
    });
    const macArea = mac.page.locator("#document");
    await macArea.focus();
    await macArea.evaluate((node) => node.setSelectionRange(node.value.length, node.value.length));
    const macOriginal = await macArea.inputValue();
    await mac.page.keyboard.type("Q");
    await mac.page.keyboard.press("Control+z");
    await mac.page.keyboard.press("Control+y");
    await mac.page.keyboard.press("Control+Shift+z");
    assert.equal(await macArea.inputValue(), `${macOriginal}Q`);
    await mac.page.keyboard.press("Meta+z");
    assert.equal(await macArea.inputValue(), macOriginal);
    await mac.page.keyboard.press("Shift+Meta+z");
    assert.equal(await macArea.inputValue(), `${macOriginal}Q`);
    assert.deepEqual(mac.errors, []);
  } finally {
    await mac.context.close();
  }

  const windows = await openConfigure(1280, "/factorio-ide/pages/configure/", "windows");
  try {
    await assertHistoryChrome(windows.page, {
      format: "Форматировать код · Ctrl+Alt+L",
      undo: "Отменить правку · Ctrl+Z",
      redo: "Повторить правку · Ctrl+Y",
    });
    assert.deepEqual(windows.errors, []);
  } finally {
    await windows.context.close();
  }
});

const SIGNAL_TYPO = `${"\n".repeat(24)}Constant({
	enabled: true,
	red_output: red_1,
	signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})
Decider({
	red_input: red_1,
	red_output: red_1,
	conditions: [{
		left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
		right_operand: { constant: 59 },
		operation: Decider.Operation.LTE
	}],
	when_true: [{ signal: ${"\t".repeat(36)}SSignal.Signals.signal_A, constant: 1 }]
})`;

async function markMetrics(page, token) {
  return page.evaluate((token) => {
    const area = document.querySelector("#document");
    const mark = [...document.querySelectorAll(".fl-editor__paint .err")].find((node) => node.textContent === token);
    const start = area.value.indexOf(token);
    area.scrollTop = 220;
    area.scrollLeft = 48;
    area.dispatchEvent(new Event("scroll"));
    const host = document.createElement("div");
    const style = getComputedStyle(area);
    const box = area.getBoundingClientRect();
    host.style.position = "fixed";
    host.style.left = `${box.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft)}px`;
    host.style.top = `${box.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop)}px`;
    host.style.visibility = "hidden";
    host.style.whiteSpace = "pre";
    host.style.font = style.font;
    host.style.lineHeight = style.lineHeight;
    host.style.letterSpacing = style.letterSpacing;
    host.style.fontVariantLigatures = style.fontVariantLigatures;
    host.style.fontFeatureSettings = style.fontFeatureSettings;
    host.style.tabSize = style.tabSize;
    const probe = document.createElement("span");
    probe.textContent = token;
    host.append(document.createTextNode(area.value.slice(0, start)), probe);
    document.body.append(host);
    const expected = probe.getBoundingClientRect();
    const actual = mark.getBoundingClientRect();
    const paint = document.querySelector(".fl-editor__paint");
    const paintStyle = getComputedStyle(paint);
    host.remove();
    return {
      dx: Math.abs(actual.left - (expected.left - area.scrollLeft)),
      dy: Math.abs(actual.top - (expected.top - area.scrollTop)),
      transform: paint.style.transform,
      scrollTop: area.scrollTop,
      scrollLeft: area.scrollLeft,
      tab: style.tabSize,
      paintTab: paintStyle.tabSize,
      pointer: paintStyle.pointerEvents,
      decoration: getComputedStyle(mark).textDecorationStyle,
      color: getComputedStyle(mark).textDecorationColor,
    };
  }, token);
}

test("ошибка запуска подчёркивается и уходит после исправления", { timeout: 90_000 }, async () => {
  for (const pathname of ["/factorio-ide/", "/factorio-ide/pages/configure/"]) {
    const opened = await openConfigure(1440, pathname);
    try {
      await opened.context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await opened.context.addInitScript((text) => {
        sessionStorage.setItem("f-logic.editor-draft.v1", text);
      }, SIGNAL_TYPO);
      await opened.page.reload();
      await opened.page.waitForFunction(() => document.querySelector("#document")?.value.includes("SSignal.Signals.signal_A"));
      await waitEditorAnalysis(opened.page, "invalid");
      await opened.page.waitForFunction(() => document.querySelector("#status-list")?.hidden === false);
      assert.match(await opened.page.locator("#status-list").getAttribute("aria-label"), /Неизвестный путь/);
      assert.match(await opened.page.locator("#status-list").getAttribute("aria-label"), /SSignal\.Signals\.signal_A/);
      assert.match(await opened.page.locator("#status-list").getAttribute("aria-label"), /Похоже на Signal/);
      assert.match(await opened.page.locator("#status-list").getAttribute("aria-label"), /сама не выполняется/);
      assert.equal(await opened.page.locator("#play").isDisabled(), true);
      await opened.page.locator("#status-list").click();
      const jump = opened.page.locator("#status-jump");
      await jump.focus();
      await opened.page.keyboard.press("Enter");
      const selected = await opened.page.locator("#document").evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd));
      assert.equal(selected, "SSignal.Signals.signal_A");
      assert.equal(await opened.page.evaluate(() => document.activeElement?.id), "document");

      await opened.page.setViewportSize({ width: 390, height: 800 });
      const narrow = await opened.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(narrow <= 1, `${pathname}: документ ${narrow}`);
      await opened.page.locator("#status-list").click();
      await jump.waitFor({ state: "visible" });
      await jump.focus();
      await opened.page.keyboard.press("Enter");
      await opened.page.waitForFunction(() => [...document.querySelectorAll(".fl-editor__paint .err")]
        .some((node) => node.textContent.includes("SSignal")), { timeout: 60_000 });
      assert.equal(await opened.page.locator(".fl-editor__paint .err").filter({ hasText: "SSignal" }).count(), 1);
      await opened.page.setViewportSize({ width: 1440, height: 900 });

      const metrics = await markMetrics(opened.page, "SSignal");
      assert.ok(metrics.dx <= 2, `${pathname}: dx ${metrics.dx}`);
      assert.ok(metrics.dy <= 2, `${pathname}: dy ${metrics.dy}`);
      assert.equal(metrics.tab, "2");
      assert.equal(metrics.paintTab, "2");
      assert.equal(metrics.pointer, "none");
      assert.equal(metrics.decoration, "wavy");
      assert.equal(metrics.transform, `translate(${-metrics.scrollLeft}px, ${-metrics.scrollTop}px)`);
      assert.deepEqual(opened.errors, []);
    } finally {
      await opened.context.close();
    }
  }

  const { page, context, errors } = await openConfigure(1280, "/factorio-ide/");
  try {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await context.addInitScript((text) => {
      sessionStorage.setItem("f-logic.editor-draft.v1", text);
    }, SIGNAL_TYPO);
    await page.reload();
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("SSignal"));
    const fixed = SIGNAL_TYPO.replaceAll("SSignal", "Signal");
    await page.locator("#document").fill(fixed);
    await waitEditorAnalysis(page, "ok");
    await page.waitForFunction(() => document.querySelector("#play") && !document.querySelector("#play").disabled, { timeout: 120_000 });
    await page.locator("#undo").click();
    await page.waitForFunction(() => document.querySelector("#play")?.disabled
      && document.querySelector("#status-list")?.hidden === false);
    await page.locator("#status-list").click();
    await page.locator("#status-jump").click();
    await page.waitForFunction(() => [...document.querySelectorAll(".fl-editor__paint .err")].some((node) => node.textContent === "SSignal"));
    await page.locator("#redo").click();
    await page.waitForFunction(() => document.querySelector("#play") && !document.querySelector("#play").disabled);

    const many = `Arithmetic({
  red_input: blue_1,
  left_operand: { red: true, signal: Signal.Signals.signal_A },
  right_operand: { constant: "5" },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})
`;
    await page.locator("#document").evaluate((node, text) => {
      node.focus();
      node.setRangeText(text, 0, node.value.length, "end");
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: text }));
    }, many);
    await page.waitForFunction(() => {
      const marks = [...document.querySelectorAll(".fl-editor__paint .err")].map((node) => node.textContent);
      return marks.includes("blue_1") && marks.includes("\"5\"")
        && document.querySelector(".fl-editor__paint .err-point")
        && !marks.includes("red");
    });
    assert.equal(await page.locator("#play").isDisabled(), true);
    await page.locator("#document").fill("Arithmetic({ red_input:");
    await page.locator("#document").press("Control+Alt+l");
    await page.waitForFunction(() => document.querySelector(".fl-editor__paint .err-point")
      && ![...document.querySelectorAll(".fl-editor__paint .err")].some((node) => node.textContent === "blue_1"));
    assert.equal(await page.locator("#document").inputValue(), "Arithmetic({ red_input:");
    await page.locator("#status-list").focus();
    await page.keyboard.press("Enter");
    await page.locator("#diagnostics [data-jump='true']").first().focus();
    await page.keyboard.press("Enter");
    const caret = await page.locator("#document").evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
      length: node.value.length,
      active: document.activeElement?.id,
    }));
    assert.equal(caret.start, caret.length);
    assert.equal(caret.end, caret.length);
    assert.equal(caret.active, "document");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

const SCROLL_SOURCE = [
  ...Array.from({ length: 36 }, (_, index) => `// row ${index + 1}`),
  `// ${"x".repeat(240)} WIDE`,
  ...Array.from({ length: 36 }, (_, index) => `// tail ${index + 1}`),
  "Constant({ enabled: true, signals: [{ signal: SSignal.Signals.signal_A, constant: 1 }] })",
].join("\n");

async function editorScroll(page, line) {
  return page.evaluate((line) => {
    const area = document.querySelector("#document");
    const gutter = document.querySelector("#gutter");
    const paint = document.querySelector(".fl-editor__paint");
    const topOf = (root) => {
      const text = root?.textContent ?? "";
      let offset = 0;
      for (let index = 1; index < line; index += 1) {
        const next = text.indexOf("\n", offset);
        if (next < 0) return null;
        offset = next + 1;
      }
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let consumed = 0;
      let node = walker.nextNode();
      while (node) {
        const end = consumed + node.textContent.length;
        if (offset >= consumed && offset < end) {
          const range = document.createRange();
          const local = offset - consumed;
          range.setStart(node, local);
          range.setEnd(node, Math.min(node.textContent.length, local + 1));
          const box = range.getBoundingClientRect();
          return { top: box.top, left: box.left };
        }
        consumed = end;
        node = walker.nextNode();
      }
      return null;
    };
    const gutterStyle = getComputedStyle(gutter);
    const areaStyle = getComputedStyle(area);
    const gutterLine = topOf(gutter);
    const paintLine = topOf(paint);
    return {
      overflow: gutterStyle.overflowY,
      gutterLineHeight: gutterStyle.lineHeight,
      areaLineHeight: areaStyle.lineHeight,
      gutterPad: gutterStyle.paddingTop,
      areaPad: areaStyle.paddingTop,
      scrollTop: area.scrollTop,
      gutterTop: gutter.scrollTop,
      scrollLeft: area.scrollLeft,
      gutterLeft: gutter.scrollLeft,
      transform: paint?.style.transform ?? "",
      dy: gutterLine && paintLine ? Math.abs(gutterLine.top - paintLine.top) : null,
      gutterX: gutterLine?.left ?? null,
      documentOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  }, line);
}

function assertEditorScroll(state, label) {
  assert.equal(state.overflow, "hidden", label);
  assert.equal(state.gutterLineHeight, state.areaLineHeight, label);
  assert.equal(state.gutterPad, state.areaPad, label);
  assert.ok(Math.abs(state.scrollTop - state.gutterTop) < 1, `${label}: scroll ${state.scrollTop}/${state.gutterTop}`);
  assert.equal(state.gutterLeft, 0, label);
  assert.equal(state.transform, `translate(${-state.scrollLeft}px, ${-state.scrollTop}px)`, label);
  assert.ok(state.dy !== null && state.dy <= 2, `${label}: dy ${state.dy}`);
  assert.ok(state.documentOverflow <= 1, `${label}: document ${state.documentOverflow}`);
}

test("номера строк прокручиваются вместе с кодом", { timeout: 120_000 }, async () => {
  for (const pathname of ["/factorio-ide/", "/factorio-ide/pages/configure/"]) {
    for (const width of [1440, 390]) {
      const opened = await openConfigure(width, pathname);
      const { page } = opened;
      try {
        const area = page.locator("#document");
        const gutter = page.locator("#gutter");
        await area.fill(SCROLL_SOURCE);
        await page.waitForFunction(() => /^1 ошибка\. Строка \d+:/.test(document.querySelector("#status-list")?.getAttribute("aria-label") ?? ""));
        await area.evaluate((node) => {
          node.scrollTop = 0;
          node.scrollLeft = 0;
        });
        await page.waitForFunction(() => {
          const field = document.querySelector("#document");
          const numbers = document.querySelector("#gutter");
          return field.scrollTop < 1 && Math.abs(field.scrollTop - numbers.scrollTop) < 1;
        });
        const initial = await editorScroll(page, 8);
        assert.equal(initial.scrollTop, 0);
        assertEditorScroll(initial, `${pathname} ${width} start`);

        const box = await gutter.boundingBox();
        assert.ok(box, pathname);
        const point = { x: box.x + box.width / 2, y: box.y + Math.min(36, box.height / 2) };
        assert.equal(await page.evaluate((hit) => document.elementFromPoint(hit.x, hit.y)?.id, point), "gutter");
        await page.mouse.move(point.x, point.y);
        await page.mouse.wheel(0, 160);
        await page.waitForFunction((previous) => {
          const field = document.querySelector("#document");
          const numbers = document.querySelector("#gutter");
          return field.scrollTop > previous + 1 && Math.abs(field.scrollTop - numbers.scrollTop) < 1;
        }, initial.scrollTop);
        const wheeled = await editorScroll(page, 8);
        assertEditorScroll(wheeled, `${pathname} ${width} wheel`);

        const gutterX = wheeled.gutterX;
        await page.mouse.wheel(140, 0);
        await page.waitForFunction((previous) => {
          const field = document.querySelector("#document");
          const numbers = document.querySelector("#gutter");
          return field.scrollLeft > previous + 1 && numbers.scrollLeft === 0
            && Math.abs(field.scrollTop - numbers.scrollTop) < 1;
        }, wheeled.scrollLeft);
        const wide = await editorScroll(page, 8);
        assert.ok(wide.scrollLeft > wheeled.scrollLeft);
        assert.ok(Math.abs(wide.gutterX - gutterX) <= 1, `${pathname} gutter x ${wide.gutterX}`);
        assertEditorScroll(wide, `${pathname} ${width} x`);

        await gutter.dispatchEvent("pointerdown", {
          pointerType: "touch", pointerId: 1, button: 0, clientX: point.x, clientY: point.y, bubbles: true,
        });
        await gutter.dispatchEvent("pointermove", {
          pointerType: "touch", pointerId: 1, button: 0, clientX: point.x, clientY: point.y + 80, bubbles: true,
        });
        await gutter.dispatchEvent("pointerup", {
          pointerType: "touch", pointerId: 1, button: 0, clientX: point.x, clientY: point.y + 80, bubbles: true,
        });
        const touched = await editorScroll(page, 8);
        assert.ok(touched.scrollTop < wide.scrollTop - 1, `${pathname} touch ${touched.scrollTop}`);
        assertEditorScroll(touched, `${pathname} ${width} touch`);

        const areaBox = await area.boundingBox();
        await area.click({ position: { x: 20, y: 24 } });
        const beforeKey = (await editorScroll(page, 8)).scrollTop;
        await page.keyboard.press("PageDown");
        await page.waitForFunction((previous) => {
          const field = document.querySelector("#document");
          const numbers = document.querySelector("#gutter");
          return field.scrollTop > previous && Math.abs(field.scrollTop - numbers.scrollTop) < 1;
        }, beforeKey);
        const keyed = await editorScroll(page, 8);
        assert.ok(keyed.scrollTop > beforeKey, `${pathname} key ${beforeKey}->${keyed.scrollTop} box ${areaBox?.y}`);
        assert.equal(await page.evaluate(() => document.activeElement?.id), "document");
        assertEditorScroll(keyed, `${pathname} ${width} key`);

        await area.evaluate((node) => {
          const extra = `\n${"// pasted line\n".repeat(24)}`;
          node.focus();
          node.setRangeText(extra, node.value.length, node.value.length, "end");
          node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
        });
        await page.waitForFunction(() => {
          const gutter = document.querySelector("#gutter");
          const count = Number(gutter?.dataset.lineCount ?? 0);
          return count >= 90 || gutter?.textContent?.includes("\n90");
        });
        assertEditorScroll(await editorScroll(page, 8), `${pathname} ${width} paste`);
        await page.locator("#undo").click();
        await page.waitForFunction(() => {
          const gutter = document.querySelector("#gutter");
          const count = Number(gutter?.dataset.lineCount ?? 0);
          return document.querySelector("#document")?.value.includes("SSignal")
            && count < 90
            && !gutter?.textContent?.includes("\n90");
        });
        assertEditorScroll(await editorScroll(page, 8), `${pathname} ${width} undo`);

        if (width === 1440) {
          const beforeResize = (await gutter.boundingBox()).width;
          assert.ok(beforeResize < 40, `${pathname} gutter ${beforeResize}`);
          await page.setViewportSize({ width: 390, height: 640 });
          await page.evaluate(() => new Promise((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(resolve));
          }));
          assertEditorScroll(await editorScroll(page, 8), `${pathname} resize`);
          const afterResize = (await gutter.boundingBox()).width;
          assert.ok(Math.abs(afterResize - beforeResize) < 1, `${pathname} gutter ${beforeResize}->${afterResize}`);
          await page.setViewportSize({ width: 1440, height: 900 });
        }

        await page.locator("#status-list").click();
        await page.locator("#status-jump").click();
        await page.waitForFunction(() => {
          const field = document.querySelector("#document");
          const numbers = document.querySelector("#gutter");
          const paint = document.querySelector(".fl-editor__paint");
          return field.value.slice(field.selectionStart, field.selectionEnd).includes("SSignal")
            && Math.abs(field.scrollTop - numbers.scrollTop) < 1
            && numbers.scrollLeft === 0
            && paint.style.transform === `translate(${-field.scrollLeft}px, ${-field.scrollTop}px)`;
        });
        const jumped = await editorScroll(page, 8);
        assert.ok(jumped.scrollTop > 0, pathname);
        assert.equal(await page.evaluate(() => document.activeElement?.id), "document");
        assertEditorScroll(jumped, `${pathname} ${width} jump`);
        assert.deepEqual(opened.errors, []);
      } finally {
        await opened.context.close();
      }
    }
  }
});

test("ширина gutter зависит от числа цифр и не от stage", { timeout: 120_000 }, async () => {
  const measure = (page, selector) => page.evaluate((selector) => {
    const gutter = document.querySelector(selector);
    const editor = gutter.closest(".fl-editor");
    const area = editor.querySelector("textarea");
    const node = gutter.firstChild;
    const parts = gutter.textContent.split("\n");
    const range = document.createRange();
    const box = gutter.getBoundingClientRect();
    let cursor = 0;
    let extra = 0;
    let clipped = 0;
    if (node?.nodeType === Node.TEXT_NODE) {
      for (const line of parts) {
        if (line) {
          range.setStart(node, cursor);
          range.setEnd(node, cursor + line.length);
          const rects = [...range.getClientRects()].filter((item) => item.width > 0.5);
          if (rects.length > 1) extra += 1;
          for (const item of rects) {
            if (item.right > box.right + 1 || item.left < box.left - 1) clipped += 1;
          }
        }
        cursor += line.length + 1;
      }
    }
    return {
      gutter: box.width,
      editor: editor.getBoundingClientRect().width,
      area: area.getBoundingClientRect().width,
      extra,
      clipped,
      scroll: gutter.scrollWidth,
      client: gutter.clientWidth,
      lines: (() => {
        const counted = Number(gutter.dataset.lineCount ?? 0);
        return counted > 0 ? counted : parts.length;
      })(),
    };
  }, selector);

  async function writeLines(page, selector, count) {
    await page.evaluate(({ selector, count }) => {
      const area = document.querySelector(selector);
      area.focus();
      area.value = Array.from({ length: count }, (_, index) => `const line${index + 1} = ${index + 1};`).join("\n");
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
    }, { selector, count });
    await page.waitForFunction(({ selector, count }) => {
      const area = document.querySelector(selector);
      const gutter = area.closest(".fl-editor")?.querySelector(".fl-editor__gutter");
      if (!gutter) return false;
      const fromData = Number(gutter.dataset.lineCount ?? 0);
      if (fromData === count) return true;
      return gutter.textContent.split("\n").length === count;
    }, { selector, count });
  }

  for (const pathname of ["/factorio-ide/", "/factorio-ide/pages/configure/"]) {
    const opened = await openConfigure(1440, pathname);
    opened.page.on("dialog", (dialog) => dialog.accept());
    const { page } = opened;
    try {
      const widths = {};
      for (const width of [901, 1440, 1920, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        await writeLines(page, "#document", 40);
        const shape = await measure(page, "#gutter");
        assert.equal(shape.lines, 40, pathname);
        assert.equal(shape.extra, 0, `${pathname} ${width} ${JSON.stringify(shape)}`);
        assert.equal(shape.clipped, 0, `${pathname} ${width} ${JSON.stringify(shape)}`);
        assert.ok(shape.scroll <= shape.client + 1, `${pathname} ${width} ${JSON.stringify(shape)}`);
        assert.ok(shape.gutter < 40 && shape.gutter * 4 < shape.editor, `${pathname} ${width} ${JSON.stringify(shape)}`);
        assert.ok(shape.area > 160, `${pathname} ${width} ${JSON.stringify(shape)}`);
        widths[width] = shape.gutter;
      }
      assert.ok(Math.abs(widths[901] - widths[1440]) < 1, JSON.stringify(widths));
      assert.ok(Math.abs(widths[1440] - widths[1920]) < 1, JSON.stringify(widths));
      await page.setViewportSize({ width: 1920, height: 900 });
      await writeLines(page, "#document", 100);
      const hundred = await measure(page, "#gutter");
      await writeLines(page, "#document", 1000);
      const thousand = await measure(page, "#gutter");
      assert.ok(hundred.gutter > widths[1920] + 1, JSON.stringify({ widths, hundred }));
      assert.ok(thousand.gutter > hundred.gutter + 1, JSON.stringify({ hundred, thousand }));
      assert.equal(hundred.extra, 0);
      assert.equal(thousand.extra, 0);
      assert.equal(hundred.clipped, 0);
      assert.equal(thousand.clipped, 0);
      assert.ok(thousand.scroll <= thousand.client + 1, JSON.stringify(thousand));
      await page.locator('[data-work-view="events"]').click();
      await writeLines(page, "#event-source", 40);
      const events = await measure(page, "#event-gutter");
      assert.ok(Math.abs(events.gutter - widths[1920]) < 1, JSON.stringify({ events, widths }));
      assert.equal(events.extra, 0);
      assert.equal(events.clipped, 0);
      await page.locator("#event-source").evaluate((node) => { node.scrollTop = 180; node.scrollLeft = 40; });
      await page.waitForFunction(() => {
        const field = document.querySelector("#event-source");
        const numbers = document.querySelector("#event-gutter");
        const paint = field.closest(".fl-editor").querySelector(".fl-editor__paint");
        return Math.abs(field.scrollTop - numbers.scrollTop) < 1
          && numbers.scrollLeft === 0
          && paint.style.transform === `translate(${-field.scrollLeft}px, ${-field.scrollTop}px)`;
      });
      assert.deepEqual(opened.errors, []);
    } finally {
      await opened.context.close();
    }
  }
});

test("подсказка форматирования живёт в руководстве, не в статусе", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure(1280, "/factorio-ide/");
  try {
    assert.equal(await page.locator("#document-hint").count(), 0);
    assert.equal(await page.locator("#document-state").textContent(), "Код проверен");
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/docs/index.html#editor-keys`);
    await page.locator("#editor-keys").waitFor();
    const guide = await page.locator("[data-doc-article='editor']").innerText();
    assert.match(guide, /Tab — отступ/);
    assert.match(guide, /Enter — выбрать подсказку/);
    assert.match(guide, /⌥⌘L/);
    assert.match(guide, /Ctrl\+Alt\+L/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("статус собирает проверку, список и остановку", { timeout: 90_000 }, async () => {
  const syntax = "group plates";
  const network = "Constant({ enabled: true, red_output: blue_1, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] })";
  const fraction = "Arithmetic({ left_operand: { constant: 1 }, right_operand: { constant: 1.5 }, operation: Arithmetic.Operation.SUM, return: Signal.Signals.signal_A })";
  const many = `Arithmetic({
  red_input: blue_1,
  left_operand: { red: true, signal: Signal.Signals.signal_A },
  right_operand: { constant: "5" },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`;
  const division = `Arithmetic({
  left_operand: { constant: 8 },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.DIV,
  return: Signal.Signals.signal_A
})`;
  for (const pathname of ["/factorio-ide/", "/factorio-ide/pages/configure/"]) {
    const opened = await openConfigure(1440, pathname);
    const { page } = opened;
    try {
      const before = await page.locator("#editor-status").getAttribute("data-revision");
      await page.evaluate((text) => {
        const area = document.querySelector("#document");
        area.focus();
        area.value = text;
        area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: text }));
      }, syntax);
      await page.waitForFunction(() => document.querySelector("#status-count")?.textContent?.trim() === "1"
        && /^1 ошибка\. Строка \d+:/.test(document.querySelector("#status-list")?.getAttribute("aria-label") ?? ""));
      const typed = await page.evaluate(() => ({
        live: document.querySelector("#document-live").textContent,
        label: document.querySelector("#status-list")?.getAttribute("aria-label") ?? "",
        visible: document.querySelector("[data-status-line]")?.textContent ?? "",
        count: document.querySelector("#status-count")?.textContent ?? "",
        active: document.activeElement?.id,
      }));
      assert.equal(typed.active, "document");
      assert.equal(typed.visible, "");
      assert.equal(typed.count.trim(), "1");
      assert.match(typed.label, /^1 ошибка\. Строка \d+:/);
      assert.notEqual(typed.live, typed.label);
      await page.waitForFunction(() => document.querySelector("#play")?.disabled === true
        && /Ожидался|Исправьте синтаксис/.test(document.querySelector("#status-list")?.getAttribute("aria-label") ?? ""), { timeout: 120_000 });
      const syntaxStatus = await page.locator("#status-list").getAttribute("aria-label");
      assert.match(syntaxStatus, /Ожидался/);
      assert.match(syntaxStatus, /Исправьте синтаксис/);
      await page.waitForFunction(() => {
        const live = document.querySelector("#document-live")?.textContent ?? "";
        const label = document.querySelector("#status-list")?.getAttribute("aria-label") ?? "";
        return live.startsWith("Строка") && label.endsWith(live);
      });

      await page.locator("#document").fill(network);
      await page.waitForFunction(() => (document.querySelector("#status-list")?.getAttribute("aria-label") ?? "").includes("blue_1")
        && (document.querySelector("[data-status-line]")?.textContent ?? "") === "");
      const networkStatus = await page.locator("#status-list").getAttribute("aria-label");
      assert.match(networkStatus, /1 ошибка/);
      assert.match(networkStatus, /не является сетью/);
      assert.match(networkStatus, /red_\*|green_\*/);
      assert.equal(await page.locator("#play").isDisabled(), true);
      assert.equal(await page.locator("#status-list").isHidden(), false);
      assert.equal((await page.locator("#status-count").textContent()).trim(), "1");
      await page.setViewportSize({ width: 390, height: 700 });
      await page.locator("#status-list").click();
      await page.locator("#status-jump").focus();
      await page.keyboard.press("Enter");
      const revealed = await page.evaluate(() => {
        const area = document.querySelector("#document");
        return {
          code: document.querySelector("#code-panel")?.hidden === false,
          selected: area.value.slice(area.selectionStart, area.selectionEnd),
          active: document.activeElement?.id,
        };
      });
      assert.equal(revealed.code, true, pathname);
      assert.equal(revealed.selected, "blue_1", pathname);
      assert.equal(revealed.active, "document", pathname);

      await page.setViewportSize({ width: 320, height: 640 });
      await page.locator("#document").fill(fraction);
      await page.waitForFunction(() => (document.querySelector("#status-list")?.getAttribute("aria-label") ?? "").includes("целым числом")
        && (document.querySelector("[data-status-line]")?.textContent ?? "") === "");
      if (await page.locator("#document-diagnostic").getAttribute("data-open") !== "true") {
        await page.locator("#status-list").click();
      }
      await page.waitForFunction(() => document.querySelector("#document-diagnostic")?.dataset.open === "true");
      const fit = await page.evaluate(() => {
        const status = document.querySelector("#editor-status");
        const badge = document.querySelector(".fl-diagnostic__badge");
        const notice = document.querySelector("#diagnostics [data-notice]");
        const statusBox = status.getBoundingClientRect();
        const badgeBox = badge.getBoundingClientRect();
        const noticeBox = notice.getBoundingClientRect();
        return {
          document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          statusRight: statusBox.right,
          badgeRight: badgeBox.right,
          noticeRight: noticeBox.right,
          noticeHeight: noticeBox.height,
          width: window.innerWidth,
        };
      });
      assert.ok(fit.document <= 1, `${pathname} document ${fit.document}`);
      assert.ok(fit.statusRight <= fit.width + 1, `${pathname} status ${fit.statusRight}`);
      assert.ok(fit.badgeRight <= fit.statusRight + 1, `${pathname} badge ${fit.badgeRight}`);
      assert.ok(fit.noticeRight <= fit.width + 1, `${pathname} notice ${fit.noticeRight}`);
      assert.ok(fit.noticeHeight > 16, `${pathname} wrap ${fit.noticeHeight}`);

      await page.locator("#status-list").click();
      await page.waitForFunction(() => document.querySelector("#diagnostics")?.hidden === true);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.locator("#document").fill(many);
      await page.waitForFunction(() => document.querySelector("#status-list") && !document.querySelector("#status-list").hidden
        && document.querySelectorAll(".fl-editor__paint .err").length >= 2
        && document.querySelector("#play")?.disabled === true);
      assert.match(await page.locator("#status-list").getAttribute("aria-label"), /\d+ ошибк/);
      assert.equal((await page.locator("[data-status-line]").textContent()).trim(), "");
      assert.doesNotMatch(await page.locator("#status-list").innerText(), /ошибк/);
      assert.equal(await page.locator("#status-jump").isHidden(), true);
      await page.locator("#status-list").focus();
      await page.keyboard.press("Enter");
      const listed = await page.locator("#diagnostics [data-code]").count();
      const marks = await page.locator(".fl-editor__paint .err").count();
      assert.ok(listed >= 2 && marks >= 2, `${pathname}: список ${listed}, метки ${marks}`);
      await page.locator("#diagnostics [data-jump='true']").first().focus();
      await page.keyboard.press("Enter");
      assert.equal(await page.evaluate(() => document.activeElement?.id), "document");

      const brokenRevision = await page.locator("#editor-status").getAttribute("data-revision");
      await page.locator("#document").fill("Constant({ enabled: true, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] })");
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
        && document.querySelector("#play")?.disabled === false
        && document.querySelectorAll(".fl-editor__paint .err, .fl-editor__paint .err-point").length === 0);
      assert.equal((await page.locator("#document-state").textContent()).includes("blue_1"), false);
      assert.notEqual(await page.locator("#editor-status").getAttribute("data-revision"), brokenRevision);
      assert.notEqual(await page.locator("#editor-status").getAttribute("data-revision"), before);

      await page.locator("#document").fill(division);
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
        && document.querySelector("#document-state")?.textContent === "Код проверен");
      await page.locator("#step").click();
      await page.waitForFunction(() => (document.querySelector("#document-state")?.textContent ?? "").includes("Остановлено"));
      const stopped = await page.locator("#document-state").textContent();
      assert.match(stopped, /Деление на ноль/);
      assert.match(stopped, /Остановлено/);
      assert.match(stopped, /Запустите снова после исправления/);
      assert.equal(stopped.includes("Строка"), false);
      assert.equal(await page.locator(".fl-editor__paint .err, .fl-editor__paint .err-point").count(), 0);
      assert.equal(await page.locator("#diagnostics [data-code]").count(), 0);
      assert.equal(await page.locator("#diagnostics [data-jump]").count(), 0);
      assert.equal(await page.locator("#status-list").isHidden(), true);
      assert.equal(await page.locator("#play").isDisabled(), false);

      await page.locator("#reset").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—");
      await page.locator("#play").click();
      await page.waitForFunction(() => document.querySelector("#editor-status")?.dataset.kind === "stopped");
      const autoStopped = await page.locator("#document-state").textContent();
      assert.match(autoStopped, /Деление на ноль/);
      assert.match(autoStopped, /Запустите снова после исправления/);
      assert.equal(await page.locator("#tick-value").textContent(), "0");
      assert.deepEqual(opened.errors, []);
    } finally {
      await opened.context.close();
    }
  }
});

test("кнопка форматирования и меню диагностики", { timeout: 90_000 }, async () => {
  const source = "Arithmetic({ return: Signal.Logistic.wooden_chest, red_input: red_1 })";
  const broken = "Arithmetic({ red_input:";
  const network = "Constant({ enabled: true, red_output: blue_1, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] })";
  const many = `Arithmetic({
  red_input: blue_1,
  left_operand: { red: true, signal: Signal.Signals.signal_A },
  right_operand: { constant: "5" },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`;
  const valid = "Constant({ enabled: true, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] })";
  const { page, context, errors } = await openConfigure(1280, "/factorio-ide/");
  const area = page.locator("#document");
  try {
    assert.equal(await page.locator("#status-list").isHidden(), true);
    assert.equal(await page.locator("#document-diagnostic").getAttribute("data-count"), "0");
    assert.doesNotMatch(await page.locator("#editor-status").innerText(), /Tab|Enter/);

    const original = await area.inputValue();
    await area.fill(source);
    await area.evaluate((node) => {
      const at = node.value.indexOf("return");
      node.focus();
      node.setSelectionRange(at, at + "return".length);
    });
    await page.locator("#format").click();
    const formatted = await area.inputValue();
    assert.notEqual(formatted, source);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), source);
    assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "return");
    await page.locator("#redo").click();
    assert.equal(await area.inputValue(), formatted);
    await area.fill(source);
    await area.press("Control+Alt+l");
    assert.equal(await area.inputValue(), formatted);

    await area.fill(broken);
    await page.locator("#format").click();
    assert.equal(await area.inputValue(), broken);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), formatted);

    await page.locator("[data-work-view='events']").click();
    const script = await page.locator("#event-source").inputValue();
    assert.equal(await page.locator("#format").isDisabled(), false);
    await page.locator("#event-source").focus();
    await page.keyboard.press("Control+Alt+l");
    const formattedScript = await page.locator("#event-source").inputValue();
    await page.keyboard.press("Control+Alt+l");
    assert.equal(await page.locator("#event-source").inputValue(), formattedScript);
    assert.equal(script.includes("Block"), true);
    assert.equal(await area.inputValue(), formatted);
    await page.locator("[data-work-view='code']").click();
    assert.equal(await page.locator("#format").isDisabled(), false);

    await area.fill(network);
    await page.waitForFunction(() => document.querySelector("#status-list") && !document.querySelector("#status-list").hidden
      && document.querySelector("#status-count")?.textContent === "1");
    assert.match(await page.locator("#status-list").getAttribute("aria-label"), /1 ошибка/);
    assert.match(await page.locator("#status-list").getAttribute("aria-label"), /blue_1/);
    assert.equal((await page.locator("[data-status-line]").textContent()).trim(), "");
    await page.setViewportSize({ width: 320, height: 640 });
    const fit = await page.evaluate(() => {
      const status = document.querySelector("#editor-status");
      const badge = document.querySelector(".fl-diagnostic__badge");
      const statusBox = status.getBoundingClientRect();
      const badgeBox = badge.getBoundingClientRect();
      return {
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        statusRight: statusBox.right,
        badgeRight: badgeBox.right,
        badgeLeft: badgeBox.left,
        width: window.innerWidth,
      };
    });
    assert.ok(fit.page <= 1, `документ ${fit.page}`);
    assert.ok(fit.statusRight <= fit.width + 1, `статус ${fit.statusRight}`);
    assert.ok(fit.badgeRight <= fit.statusRight + 1, `значок ${fit.badgeRight}`);
    assert.ok(fit.badgeLeft >= 0);
    await page.locator("#status-list").click();
    await page.waitForFunction(() => document.querySelector("#document-diagnostic")?.dataset.open === "true");
    const wrapped = await page.locator("#diagnostics [data-notice]").evaluate((node) => node.getBoundingClientRect().height);
    assert.ok(wrapped > 32, `перенос ${wrapped}`);
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.locator("#document-diagnostic .fl-diagnostic__badge").click();
    await page.waitForFunction(() => document.querySelector("#document-diagnostic")?.dataset.open === "true"
      && document.querySelector("#status-list")?.getAttribute("aria-expanded") === "true");
    const duration = await page.locator("#diagnostics").evaluate((node) => getComputedStyle(node).transitionDuration);
    assert.match(duration, /0\.18s/);
    await page.locator("#status-jump").focus();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("#status-list")?.getAttribute("aria-expanded") === "false"
      && document.activeElement?.id === "status-list");
    await page.locator("#status-list").click();
    await page.locator("#status-jump").focus();
    await page.keyboard.press("Enter");
    assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "blue_1");

    await page.locator("#status-list").click();
    const refused = await page.evaluate(() => {
      const field = document.querySelector("#document");
      field.value = `x${field.value}`;
      const start = field.selectionStart;
      const end = field.selectionEnd;
      document.querySelector("#status-jump").click();
      return {
        same: field.selectionStart === start && field.selectionEnd === end,
        selected: field.value.slice(field.selectionStart, field.selectionEnd),
      };
    });
    assert.equal(refused.same, true);
    await area.fill(valid);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
      && document.querySelector("#status-list")?.hidden === true);
    assert.equal(await page.locator("#diagnostics [data-jump]").count(), 0);

    await area.fill(many);
    await page.waitForFunction(() => Number(document.querySelector("#status-count")?.textContent) >= 2
      && /\d+ ошибк/.test(document.querySelector("#status-list")?.getAttribute("aria-label") ?? "")
      && (document.querySelector("[data-status-line]")?.textContent ?? "") === "");
    await page.locator(".fl-diagnostic__badge").click();
    assert.ok(await page.locator("#diagnostics [data-code]").count() >= 2);
    await page.locator("#status-list").focus();
    await page.keyboard.press("Escape");
    await page.locator("#status-list").click();
    assert.equal(await page.locator("#status-list").getAttribute("aria-expanded"), "true");
    assert.equal(original.length > 0, true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("превью вложенной конфигурации без фигурных скобок не меняет вставку", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure(320, "/factorio-ide/");
  const area = page.locator("#document");
  const source = `Arithmetic({
  red_input: red_1,
  green_output: green_1,
  left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
  right_operand: { red: false, green: true, signal: Signal.Signals.signal_B },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`;
  try {
    await area.fill(source);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await area.evaluate((node) => {
      const at = node.value.indexOf("Arithmetic.Operation.");
      node.focus();
      node.setSelectionRange(at + "Arithmetic.Operation.".length, at + "Arithmetic.Operation.".length);
    });
    await page.keyboard.press("Control+Space");
    const preview = page.locator("[data-suggest='caret'] .fl-suggest__preview");
    await preview.waitFor({ state: "visible" });
    const shown = await preview.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        text: node.textContent,
        whiteSpace: style.whiteSpace,
        overflowWrap: style.overflowWrap,
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      };
    });
    assert.equal(shown.whiteSpace, "pre-wrap");
    assert.equal(shown.overflowWrap, "anywhere");
    assert.ok(shown.scrollWidth <= shown.clientWidth + 1);
    assert.equal(shown.text.includes("{"), false);
    assert.equal(shown.text.includes("}"), false);
    const left = shown.text.indexOf("left_operand:");
    const right = shown.text.indexOf("right_operand:");
    assert.ok(left >= 0 && left < right);
    assert.ok(shown.text.indexOf("red: true", left) > left && shown.text.indexOf("red: true", left) < right);
    assert.ok(shown.text.indexOf("green: false", left) < right);
    assert.ok(shown.text.includes("signal: Signal.Signals.signal_A"));
    assert.ok(shown.text.indexOf("red: false", right) > right);
    assert.ok(shown.text.indexOf("green: true", right) > right);
    assert.equal(await area.inputValue(), source);
    const menu = page.locator("[data-suggest='caret']");
    const box = await menu.boundingBox();
    const viewport = page.viewportSize();
    assert.ok(box.x >= -1 && box.x + box.width <= viewport.width + 1);
    await page.keyboard.press("Enter");
    const after = await area.inputValue();
    assert.match(after, /left_operand: \{ red: true, green: false, signal: Signal\.Signals\.signal_A \}/);
    assert.match(after, /right_operand: \{ red: false, green: true, signal: Signal\.Signals\.signal_B \}/);
    assert.equal(after.includes(shown.text), false);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("подчёркивание остаётся на значении и снимается со старой revision", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  const area = page.locator("#document");
  const broken = "Arithmetic({ right_operand: { constant: \"5\" }, left_operand: { constant: 1 }, operation: Arithmetic.Operation.SUM, return: Signal.Signals.signal_A })";
  try {
    await area.fill(broken);
    await page.waitForFunction(() => document.querySelector("#diagnostics [data-code='invalid-constant']"));
    const marked = await page.locator(".fl-editor__paint span.err").allTextContents();
    assert.ok(marked.some((text) => text.includes("\"5\"")));
    assert.equal(marked.some((text) => text.startsWith("Arithmetic")), false);
    const revision = await page.locator("#editor-status").getAttribute("data-revision");
    assert.ok(revision);
    await area.fill(broken.replace("\"5\"", "1"));
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    assert.equal(await page.locator(".fl-editor__paint span.err").count(), 0);
    const next = await page.locator("#editor-status").getAttribute("data-revision");
    assert.notEqual(next, revision);
    assert.equal(await page.locator("#diagnostics [data-jump]").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("каноническое форматирование, один undo и узкая ширина", { timeout: 90_000 }, async () => {
  const signal = "Signal.Signals.signal_A";
  const source = `Decider({ when_true: [{}, { signal: ${signal}, green: false, red: true, }, {}], red_input: red_1, })\nConstant({ enabled: true`;
  const { page, context, errors } = await openConfigure(1280, "/factorio-ide/");
  const area = page.locator("#document");
  try {
    await area.fill(source);
    await area.evaluate((node) => {
      const offset = node.value.lastIndexOf("enabled");
      node.focus();
      node.setSelectionRange(offset, offset + "enabled".length);
    });
    assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "enabled");
    await area.press("Control+Alt+l");
    const formatted = await area.inputValue();
    assert.match(formatted, /when_true: \[\{ red: true, green: false, signal: Signal\.Signals\.signal_A \}\]/);
    assert.equal(formatted.includes("{}"), false);
    assert.equal(formatted.includes(", }"), false);
    assert.equal(formatted.endsWith("Constant({ enabled: true"), true);
    assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "enabled");
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), source);
    assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "enabled");
    await page.locator("#redo").click();
    assert.equal(await area.inputValue(), formatted);
    await area.press("Control+Alt+l");
    assert.equal(await area.inputValue(), formatted);
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), source);

    await area.fill(source);
    await area.evaluate((node) => {
      const offset = node.value.lastIndexOf("enabled");
      node.focus();
      node.setSelectionRange(offset, offset + "enabled".length);
    });
    await page.locator("#format").click();
    assert.equal(await area.inputValue(), formatted);
    await page.locator("#undo").click();
    assert.equal(await area.inputValue(), source);
    assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), "enabled");
    await page.setViewportSize({ width: 320, height: 640 });
    assert.equal(await area.inputValue(), source);
    await page.setViewportSize({ width: 1280, height: 900 });
    await area.fill(formatted);
    await page.setViewportSize({ width: 390, height: 800 });
    assert.equal(await area.inputValue(), formatted);
    await page.setViewportSize({ width: 320, height: 640 });
    await area.fill(source);
    await area.press("Control+Alt+l");
    assert.equal(await area.inputValue(), formatted);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("структурный ввод схемы: скобки, Enter, вставка и сценарий", { timeout: 90_000 }, async () => {
  const { page, context, errors } = await openConfigure(390);
  const area = page.locator("#document");
  try {
    await area.fill("Arithmetic({\n\tred_input: null\n})");
    await area.evaluate((node) => {
      const at = node.value.indexOf("null") + 4;
      node.focus();
      node.setSelectionRange(at, at);
    });
    await page.keyboard.press("Enter");
    const continued = await area.inputValue();
    assert.match(continued, /red_input: null,\n\t\n\}/);
    const afterEnter = await area.evaluate((node) => node.selectionStart);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), "Arithmetic({\n\tred_input: null\n})");
    await page.keyboard.press("Control+y");
    assert.equal(await area.inputValue(), continued);
    assert.equal(await area.evaluate((node) => node.selectionStart), afterEnter);

    await area.fill("Arithmetic({\n\t");
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
    await page.keyboard.type("{");
    assert.equal(await area.inputValue(), "Arithmetic({\n\t{}");
    assert.equal(await area.evaluate((node) => node.value[node.selectionStart]), "}");
    await page.keyboard.press("Backspace");
    assert.equal(await area.inputValue(), "Arithmetic({\n\t");
    await page.keyboard.type("{");
    await page.keyboard.type("}");
    assert.equal(await area.inputValue(), "Arithmetic({\n\t{}");
    assert.equal(await area.evaluate((node) => node.selectionStart), "Arithmetic({\n\t{}".length);

    await area.fill("Decider({\n\twhen_true: [{ signal: Signal.Signals.signal_A, constant: 1 }]\n})");
    await area.evaluate((node) => {
      const at = node.value.indexOf("}]") + 1;
      node.focus();
      node.setSelectionRange(at, at);
    });
    await page.keyboard.press("Enter");
    assert.match(await area.inputValue(), /when_true: \[\n\t\t\{ signal: Signal\.Signals\.signal_A, constant: 1 \},\n\t\t\{\}\n\t\]/);

    await area.fill("left");
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
      const pasted = new InputEvent("beforeinput", {
        inputType: "insertFromPaste",
        data: "{",
        bubbles: true,
        cancelable: true,
      });
      node.dispatchEvent(pasted);
      if (!pasted.defaultPrevented) node.setRangeText("{", node.selectionStart, node.selectionEnd, "end");
      node.dispatchEvent(new InputEvent("input", { inputType: "insertFromPaste", data: "{", bubbles: true }));
    });
    assert.equal(await area.inputValue(), "left{");

    await area.fill("wire");
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
      node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
      const typing = new InputEvent("beforeinput", {
        inputType: "insertCompositionText",
        data: "{",
        bubbles: true,
        cancelable: true,
        isComposing: true,
      });
      node.dispatchEvent(typing);
      if (!typing.defaultPrevented) node.setRangeText("{", node.selectionStart, node.selectionEnd, "end");
      node.dispatchEvent(new CompositionEvent("compositionend", { data: "{", bubbles: true }));
      node.dispatchEvent(new InputEvent("input", { inputType: "insertCompositionText", data: "{", bubbles: true }));
    });
    assert.equal(await area.inputValue(), "wire{");

    await area.fill("call");
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
      const typing = new InputEvent("beforeinput", {
        inputType: "insertText",
        data: "(",
        bubbles: true,
        cancelable: true,
      });
      node.dispatchEvent(typing);
    });
    assert.equal(await area.inputValue(), "call()");
    assert.equal(await area.evaluate((node) => node.value[node.selectionStart]), ")");

    await page.locator("[data-work-view='events']").click();
    const script = page.locator("#event-source");
    const before = await script.inputValue();
    await script.focus();
    await script.evaluate((node) => node.setSelectionRange(node.value.length, node.value.length));
    await page.keyboard.type("{");
    assert.equal(await script.inputValue(), `${before}{`);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("продолжение поля открывает подсказки, последнее поле и ошибка блока видны", { timeout: 90_000 }, async () => {
  const arithmetic = `Arithmetic({
  red_input: red_1,
  red_output: red_1,
  left_operand: { constant: 20 }
})`;
  const addresses = ["/factorio-ide/", "/factorio-ide/pages/configure/"];
  for (const pathname of addresses) {
    for (const width of [1440, 390]) {
      const { page, context, errors } = await openConfigure(width, pathname, "", { topology: pathname.includes("/pages/configure/") });
      try {
        const area = page.locator("#document");
        await area.fill(arithmetic);
        await page.waitForFunction(() => {
          const kind = document.querySelector("#editor-status")?.dataset.kind ?? "";
          return kind !== "checking" && kind !== "dirty";
        }, undefined, { timeout: 15_000 });
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => document.querySelector("#document")?.getAttribute("aria-expanded") !== "true", undefined, { timeout: 5_000 });
        await area.evaluate((node) => {
          const caret = node.value.indexOf("{ constant: 20 }") + "{ constant: 20 }".length;
          node.focus();
          node.setSelectionRange(caret, caret);
          node.scrollTop = node.scrollHeight;
        });
        await area.press("Enter");
        await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-value='right_operand']"), undefined, { timeout: 15_000 });
        const continued = await area.inputValue();
        assert.equal(continued.includes("right_operand"), false);
        assert.equal(continued.includes("\n\n"), false);
        assert.match(continued, /constant: 20 \},\n/);
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => document.querySelector("#document")?.getAttribute("aria-expanded") === "false", undefined, { timeout: 10_000 });
        await area.evaluate((node) => node.dispatchEvent(new Event("scroll")));
        assert.equal(await area.getAttribute("aria-expanded"), "false");
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    }
  }

  const { page, context, errors } = await openConfigure(390, "/factorio-ide/pages/configure/");
  try {
    await waitEditorAnalysis(page, "ok");
    const area = page.locator("#document");
    await area.fill(arithmetic);
    await page.waitForFunction(() => {
      const kind = document.querySelector("#editor-status")?.dataset.kind ?? "";
      return kind !== "checking" && kind !== "dirty";
    }, undefined, { timeout: 15_000 });
    await page.waitForFunction(() => document.querySelector("#diagnostics [data-field$='right_operand']")?.dataset.code === "missing-field", undefined, { timeout: 30_000 });
    const messages = await page.locator("#diagnostics [data-notice]").allTextContents();
    assert.equal(messages.some((item) => item.includes("Нет поля right_operand")), true);
    assert.equal(messages.some((item) => item.includes("Нужны left_operand")), false);
    await area.fill("Decider({ conditions: [] })");
    await page.waitForFunction(() => document.querySelector("#diagnostics [data-binding='block']")?.textContent?.includes("К блоку"), undefined, { timeout: 30_000 });
    assert.equal(await page.locator("#gutter .fl-gutter-mark").count(), 1);
    await page.waitForFunction(() => [...document.querySelectorAll(".fl-editor__paint span")].some((node) => node.textContent === "Decider" && node.className.includes("err-related")), undefined, { timeout: 30_000 });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("запятая после wooden_chest открывает constant без дубля", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure(390, "/factorio-ide/pages/configure/");
  try {
    const signals = "Constant({ enabled: false, signals: [{signal: Signal.Logistic.wooden_chest,}] })";
    const area = page.locator("#document");
    await area.fill(signals);
    await page.waitForFunction(() => {
      const kind = document.querySelector("#editor-status")?.dataset.kind ?? "";
      return kind !== "checking" && kind !== "dirty";
    }, undefined, { timeout: 15_000 });
    await area.evaluate((node) => {
      const caret = node.value.indexOf("wooden_chest,") + "wooden_chest,".length;
      node.focus();
      node.setSelectionRange(caret, caret);
      node.scrollTop = node.scrollHeight;
    });
    const beforeComma = await area.inputValue();
    await area.press(",");
    assert.equal(await area.inputValue(), beforeComma);
    await page.waitForFunction(() => document.querySelector("#document")?.getAttribute("aria-expanded") === "true"
      && document.querySelector("[data-suggest='caret'] [data-value='constant']"), undefined, { timeout: 15_000 });
    await area.press("Enter");
    const completed = await area.inputValue();
    assert.match(completed, /wooden_chest, constant: \}/);
    assert.equal(completed.includes("constant: ,"), false);
    assert.equal(completed.includes(",,"), false);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("счётчик, скобка пропуска и курсор без выделения блока", { timeout: 90_000 }, async () => {
  const one = "Constant({ enabled: true, red_output: blue_1, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] })";
  const missing = "arithmetic adder = new Arithmetic({ left_operand: { constant: 20 } })";
  const three = `Arithmetic({
  red_input: blue_1,
  left_operand: { constant: 1 }
})`;
  const valid = "Constant({ enabled: true, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] })";
  for (const width of [1440, 390]) {
    const opened = await openConfigure(width, "/factorio-ide/pages/configure/");
    const { page } = opened;
    const area = page.locator("#document");
    try {
      assert.equal(await page.locator("#document-diagnostic").getAttribute("data-count"), "0");
      assert.equal(await page.locator("#status-list").isHidden(), true);
      assert.equal(await page.locator("#document-state").textContent(), "Код проверен");

      await area.fill(one);
      await page.waitForFunction(() => document.querySelector("#status-count")?.textContent?.trim() === "1"
        && (document.querySelector("[data-status-line]")?.textContent ?? "") === "");
      assert.match(await page.locator("#status-list").getAttribute("aria-label"), /1 ошибка/);
      assert.equal(await page.locator("#status-list").getAttribute("aria-expanded"), "false");
      await page.locator("#status-list").click();
      await page.waitForFunction(() => document.querySelector("#status-list")?.getAttribute("aria-expanded") === "true");
      assert.equal(await page.locator("#diagnostics [data-notice]").count(), 1);

      await area.fill(missing);
      await page.waitForFunction(() => document.querySelectorAll("#diagnostics [data-code='missing-field']").length >= 2);
      const anchor = await page.evaluate(() => [...document.querySelectorAll("#diagnostics [data-code='missing-field']")].map((item) => item.dataset.field));
      assert.ok(anchor.some((field) => field.endsWith("operation")));
      assert.ok(anchor.some((field) => field.endsWith("right_operand")));
      if (await page.locator("#document-diagnostic").getAttribute("data-open") !== "true") {
        await page.locator("#status-list").click();
      }
      await page.locator("#diagnostics [data-code='missing-field'] [data-jump]").first().click();
      const caret = await area.evaluate((node) => ({
        same: node.selectionStart === node.selectionEnd,
        char: node.value[node.selectionStart] ?? "",
        active: document.activeElement?.id,
      }));
      assert.equal(caret.same, true, String(width));
      assert.equal(caret.char, ")", String(width));
      assert.equal(caret.active, "document");
      const underlined = await page.locator(".fl-editor__paint .err").allTextContents();
      assert.equal(underlined.join(""), ")");

      await area.fill("Decider({ conditions: [] })");
      await page.waitForFunction(() => document.querySelector("#diagnostics [data-binding='block']"));
      if (await page.locator("#document-diagnostic").getAttribute("data-open") !== "true") {
        await page.locator("#status-list").click();
      }
      await page.locator("#diagnostics [data-binding='block'] [data-jump]").click();
      const blockCaret = await area.evaluate((node) => node.selectionStart === node.selectionEnd
        && node.value.slice(node.selectionStart, node.selectionEnd) === "");
      assert.equal(blockCaret, true, String(width));

      await area.fill(three);
      await page.waitForFunction(() => document.querySelector("#status-count")?.textContent?.trim() === "3");
      assert.match(await page.locator("#status-list").getAttribute("aria-label"), /3 ошибки/);
      assert.doesNotMatch(await page.locator("#status-list").innerText(), /ошибк/);
      assert.equal((await page.locator("[data-status-line]").textContent()).trim(), "");
      if (await page.locator("#document-diagnostic").getAttribute("data-open") !== "true") {
        await page.locator("#status-list").click();
      }
      await page.waitForFunction(() => document.querySelector("#document-diagnostic")?.dataset.open === "true");
      const card = await page.locator("#diagnostics .fl-notice--selected").evaluate((node) => {
        node.focus();
        const selected = getComputedStyle(node);
        const red = getComputedStyle(document.querySelector(".fl-diagnostic__badge")).color;
        return { outlineColor: selected.outlineColor, red };
      });
      assert.notEqual(card.outlineColor, card.red, String(width));
      const box = await page.locator("#editor-status").boundingBox();
      assert.ok(box.x >= -1 && box.x + box.width <= width + 1, String(width));

      const revision = await page.locator("#editor-status").getAttribute("data-revision");
      await area.fill(valid);
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
        && document.querySelector("#status-list")?.hidden === true
        && document.querySelectorAll(".fl-editor__paint .err, .fl-editor__paint .err-point").length === 0);
      assert.notEqual(await page.locator("#editor-status").getAttribute("data-revision"), revision);
      assert.deepEqual(opened.errors, []);
    } finally {
      await opened.context.close();
    }
  }
});

test("одноимённые crude-oil различимы в таблице, фильтре и шаге назад", { timeout: 60_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    const text = `Constant({
  enabled: true,
  red_output: red_1,
  signals: [
    { signal: Signal.Environment.crude_oil, constant: 2 },
    { signal: Signal.Fluids.crude_oil, constant: 7 }
  ]
})
Arithmetic({
  red_input: red_1,
  red_output: red_1,
  left_operand: { red: true, green: false, signal: Signal.Fluids.crude_oil },
  right_operand: { constant: -1 },
  operation: Arithmetic.Operation.MUL,
  return: Signal.Fluids.crude_oil
})`;
    await page.locator("#document").fill(text);
    await waitEditorAnalysis(page, "ok");
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
      && document.querySelector("#live-signals .fl-live-signals__row[data-type='entity'][data-channel='crude-oil']")?.dataset.value === "2"
      && document.querySelector("#live-signals .fl-live-signals__row[data-type='fluid'][data-channel='crude-oil']")?.dataset.value === "7");
    const entity = page.locator("#live-signals .fl-live-signals__row[data-type='entity'][data-channel='crude-oil']");
    const fluid = page.locator("#live-signals .fl-live-signals__row[data-type='fluid'][data-channel='crude-oil']");
    assert.notEqual(await entity.getAttribute("data-signal"), await fluid.getAttribute("data-signal"));
    assert.match(await entity.getAttribute("data-signal") ?? "", /entity/i);
    assert.match(await fluid.getAttribute("data-signal") ?? "", /fluid/i);
    await page.locator("#signal-filter").fill("entity");
    await page.waitForFunction(() => document.querySelectorAll("#live-signals .fl-live-signals__row[data-channel='crude-oil']").length === 1
      && document.querySelector("#live-signals .fl-live-signals__row[data-type='entity']"));
    assert.equal(await page.evaluate(() => document.activeElement?.id), "signal-filter");
    await page.locator("#signal-filter").fill("");
    await page.locator("#step").click();
    await page.waitForFunction(() => {
      const fluid = document.querySelector("#live-signals .fl-live-signals__row[data-type='fluid'][data-channel='crude-oil']");
      const entity = document.querySelector("#live-signals .fl-live-signals__row[data-type='entity'][data-channel='crude-oil']");
      const detail = fluid?.querySelector(".fl-live-signals__sources")?.textContent ?? "";
      return document.querySelector("#tick-value")?.textContent === "1"
        && entity?.dataset.value === "2"
        && fluid?.dataset.value === "0"
        && detail.includes("\u22127")
        && detail.includes("+7");
    }, { timeout: 60_000 });
    await page.locator("#back").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
      && document.querySelector("#live-signals .fl-live-signals__row[data-type='fluid'][data-channel='crude-oil']")?.dataset.value === "7"
      && document.querySelector("#live-signals .fl-live-signals__row[data-type='entity'][data-channel='crude-oil']")?.dataset.value === "2");
    await page.setViewportSize({ width: 390, height: 700 });
    await page.waitForFunction(() => window.matchMedia("(max-width: 900px)").matches
      && document.querySelector("#networks-column")?.hidden === true);
    await page.locator('[data-work-view="networks"]').click();
    await page.locator("#signal-filter").focus();
    const metrics = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      tableOverflow: getComputedStyle(document.querySelector("#signal-scroll")).overflow,
      filter: document.activeElement?.id,
    }));
    assert.equal(metrics.filter, "signal-filter");
    assert.ok(metrics.overflow <= 1);
    assert.match(metrics.tableOverflow, /auto/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("подготовка прогона прерывается паузой, документация и Back не продолжают шаги", { timeout: 90_000 }, async () => {
  const { page, context, errors } = await openConfigure();
  try {
    await waitEditorAnalysis(page, "ok");
    await page.evaluate(() => {
      window.confirm = () => true;
    });
    await chooseSelect(page, "speed", "10");
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent !== "—", undefined, { timeout: 60_000 });
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
    });
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused"
      && document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false"
      && document.querySelector("#play")?.getAttribute("aria-label") === "Запустить"
      && document.querySelector("#tick-value")?.textContent !== "—", undefined, { timeout: 60_000 });
    const tick = await page.locator("#tick-value").textContent();
    await page.waitForTimeout(500);
    assert.equal(await page.locator("#tick-value").textContent(), tick);
    assert.equal(await page.locator("#speed").getAttribute("data-value"), "10");
    await page.evaluate(() => {
      delete document.hidden;
      delete document.visibilityState;
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new FocusEvent("focus"));
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    await page.waitForTimeout(500);
    assert.equal(await page.locator("#tick-value").textContent(), tick);
    assert.equal(await page.locator("#toolbar").getAttribute("data-playback"), "paused");

    await page.evaluate(() => {
      document.querySelector('a[href*="docs"]').addEventListener("click", (event) => {
        event.preventDefault();
      });
    });
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "running");
    await page.getByRole("button", { name: "Меню" }).click();
    await page.getByRole("link", { name: "Документация" }).click();
    await page.waitForTimeout(400);
    assert.match(page.url(), /\/pages\/configure\/?$/);
    assert.equal(await page.locator("#toolbar").getAttribute("data-playback"), "running");
    await page.keyboard.press("Escape");
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused");

    await page.evaluate(() => {
      document.querySelector('a[href*="docs"]').addEventListener("click", (event) => {
        event.stopImmediatePropagation();
      }, true);
    });
    await page.getByRole("button", { name: "Меню" }).click();
    await Promise.all([
      page.waitForURL(/\/pages\/docs\//),
      page.getByRole("link", { name: "Документация" }).click(),
    ]);
    await page.goBack();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused"
      && document.querySelector("#play")?.getAttribute("aria-label") === "Запустить");
    await page.waitForTimeout(500);
    assert.equal(await page.locator("#toolbar").getAttribute("data-playback"), "paused");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

