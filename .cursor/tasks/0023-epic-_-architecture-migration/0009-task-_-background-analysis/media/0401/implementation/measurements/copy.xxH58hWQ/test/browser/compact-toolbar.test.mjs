/** Компактный пульт: иконки, фиксированный play/pause, число скорости и тик. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { chooseSelect } from "./choose-select.mjs";
import { PAGE_HEADING } from "./settings-screen-helpers.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const ICON = 36;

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

async function open(pathname, width = 1280, height = 800) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}/factorio-ide${pathname}`);
  return { page, errors };
}

async function controlBox(page, selector) {
  return page.locator(selector).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      label: element.getAttribute("aria-label"),
      pressed: element.getAttribute("aria-pressed"),
      disabled: element.disabled,
      path: element.querySelector("path")?.getAttribute("d") ?? "",
    };
  });
}

async function clipped(page, selector) {
  const box = await page.locator(selector).boundingBox();
  return Boolean(box && box.width <= 1 && box.height <= 1);
}

async function narrowFit(page, selectors) {
  await page.setViewportSize({ width: 320, height: 700 });
  return page.evaluate((items) => {
    const tools = document.querySelector(".fl-screen__tools");
    return {
      pageWide: document.documentElement.scrollWidth > window.innerWidth + 1,
      toolsWide: tools.scrollWidth > tools.clientWidth + 1,
      buttons: items.map((selector) => {
        const element = document.querySelector(selector);
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.left >= -1 && rect.right <= window.innerWidth + 1;
      }),
    };
  }, selectors);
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

test("редактор держит размер play/pause и не показывает подписи пульта", { timeout: 90_000 }, async () => {
  for (const pathname of ["/", "/pages/configure/"]) {
    const { page, errors } = await open(pathname);
    try {
      await page.waitForFunction(() => document.querySelector("#play") && !document.querySelector("#play").disabled);
      assert.equal((await page.locator(PAGE_HEADING).textContent()).trim(), "Редактор");
      assert.equal(await page.locator(PAGE_HEADING).evaluate((element) => element.classList.contains("fl-sr")), true);
      assert.equal(await page.locator(".fl-screen-name").count(), 0);
      assert.equal(await page.locator("#new-draft").count(), 0);
      assert.equal(await page.getByRole("button", { name: "Меню" }).count(), 1);
      const back = await controlBox(page, "#back");
      assert.equal(back.disabled, true);
      assert.equal(back.label, "Шаг назад");
      assert.equal(back.width, ICON);
      assert.equal((await controlBox(page, "#step")).label, "Шаг");
      assert.equal((await controlBox(page, "#reset")).label, "Сброс");
      assert.equal(await clipped(page, "#tick-name"), true);
      assert.equal(await clipped(page, "#speed-label"), true);
      assert.equal(await page.locator("#tick-value").getAttribute("aria-labelledby"), "tick-name tick-value");
      const before = await controlBox(page, "#play");
      assert.equal(before.width, ICON);
      assert.equal(before.height, ICON);
      assert.equal(before.label, "Запустить");
      assert.equal(before.pressed, "false");
      await page.locator("#play").focus();
      await page.keyboard.press("Tab");
      assert.equal(await page.evaluate(() => document.activeElement?.id), "step");
      await page.locator("#play").click();
      await page.waitForFunction(() => document.querySelector("#play")?.getAttribute("aria-pressed") === "true");
      const running = await controlBox(page, "#play");
      assert.equal(running.width, ICON);
      assert.equal(running.height, ICON);
      assert.equal(running.label, "Приостановить");
      assert.notEqual(running.path, before.path);
      assert.equal(await page.locator("#playback-status").textContent(), "Запущено");
      await page.waitForFunction(() => Number(document.querySelector("#tick-value")?.textContent) >= 1);
      await page.locator("#play").click();
      await page.waitForFunction(() => document.querySelector("#play")?.getAttribute("aria-label") === "Запустить"
        && document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false");
      const paused = await controlBox(page, "#play");
      assert.equal(paused.width, before.width);
      assert.equal(paused.height, before.height);
      assert.equal(paused.path, before.path);
      assert.equal(await page.locator("#back").isDisabled(), false);
      const fit = await narrowFit(page, ["#play", "#step", "#back", "#reset", "#speed"]);
      assert.equal(fit.pageWide, false, pathname);
      assert.equal(fit.toolsWide, false, pathname);
      assert.deepEqual(fit.buttons, [true, true, true, true, true]);
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }
});

test("отладчик, контур и сети оставляют только поддержанные действия", { timeout: 90_000 }, async () => {
  const debuggerPage = await open("/pages/debugger/");
  try {
    await debuggerPage.page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    assert.equal(await debuggerPage.page.locator("h1.fl-screen-name").textContent(), "Отладчик");
    assert.ok((await debuggerPage.page.locator(PAGE_HEADING).boundingBox()).height > 8);
    const play = await controlBox(debuggerPage.page, "#play");
    assert.equal(play.width, ICON);
    assert.equal(play.height, ICON);
    assert.equal(play.label, "Запустить");
    assert.equal((await controlBox(debuggerPage.page, "#back")).disabled, true);
    assert.equal(await debuggerPage.page.locator("#speed .fl-selectbox__value").textContent(), "1");
    assert.equal(await debuggerPage.page.locator("#run-status-text").isVisible(), true);
    await debuggerPage.page.locator("#play").click();
    await debuggerPage.page.waitForFunction(() => document.querySelector("#play")?.getAttribute("aria-pressed") === "true");
    const running = await controlBox(debuggerPage.page, "#play");
    assert.equal(running.width, ICON);
    assert.equal(running.height, ICON);
    assert.equal(running.label, "Приостановить");
    await debuggerPage.page.locator("#play").click();
    await debuggerPage.page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused");
    const fit = await narrowFit(debuggerPage.page, ["#play", "#step", "#back", "#reset", "#speed"]);
    assert.equal(fit.pageWide, false);
    assert.equal(fit.toolsWide, false);
    assert.deepEqual(fit.buttons, [true, true, true, true, true]);
    assert.deepEqual(debuggerPage.errors, []);
  } finally {
    await debuggerPage.page.close();
  }

  const circuit = await open("/pages/circuit/");
  try {
    await circuit.page.waitForFunction(() => document.querySelector("#run-status")?.dataset.status === "ready");
    assert.equal(await circuit.page.locator(PAGE_HEADING).textContent(), "Контур");
    assert.equal(await circuit.page.locator("#back").count(), 0);
    const run = await controlBox(circuit.page, "#run");
    assert.equal(run.disabled, true);
    assert.equal(run.label, "Запустить");
    assert.equal(run.width, ICON);
    assert.equal((await controlBox(circuit.page, "#step")).label, "Шаг");
    assert.equal((await controlBox(circuit.page, "#reset")).label, "Сброс");
    assert.equal(await circuit.page.locator("#speed .fl-selectbox__control").isDisabled(), true);
    assert.equal(await circuit.page.locator("#speed .fl-selectbox__value").textContent(), "1");
    assert.equal(await circuit.page.locator("#run-status-text").textContent(), "Готово");
    const fit = await narrowFit(circuit.page, ["#run", "#step", "#reset", "#speed"]);
    assert.equal(fit.pageWide, false);
    assert.equal(fit.toolsWide, false);
    assert.deepEqual(fit.buttons, [true, true, true, true]);
    assert.deepEqual(circuit.errors, []);
  } finally {
    await circuit.page.close();
  }

  const networks = await open("/pages/networks/");
  try {
    await networks.page.waitForFunction(() => document.querySelector("#revision")?.textContent === "1");
    assert.equal(await networks.page.locator(PAGE_HEADING).textContent(), "Сети");
    assert.equal(await networks.page.locator("#back").count(), 0);
    assert.equal(await networks.page.locator("#speed").count(), 0);
    const play = await controlBox(networks.page, "#play");
    assert.equal(play.label, "Просмотр");
    assert.equal(play.width, ICON);
    assert.equal(await networks.page.locator("#launch").textContent(), "Запустить");
    assert.equal(await clipped(networks.page, "#tick-name"), true);
    const fit = await narrowFit(networks.page, ["#play", "#step", "#reset"]);
    assert.equal(fit.pageWide, false);
    assert.equal(fit.toolsWide, false);
    assert.deepEqual(fit.buttons, [true, true, true]);
    assert.deepEqual(networks.errors, []);
  } finally {
    await networks.page.close();
  }
});

const layouts = [
  { path: "/", ready: () => document.querySelector("#play") && !document.querySelector("#play").disabled, actions: ["back", "play", "step"], tail: ["speed", "reset", "tick-value"] },
  { path: "/pages/configure/", ready: () => document.querySelector("#play") && !document.querySelector("#play").disabled, actions: ["back", "play", "step"], tail: ["speed", "reset", "tick-value"] },
  { path: "/pages/debugger/", ready: () => document.querySelector("#tick-value")?.textContent === "0", actions: ["back", "play", "step"], tail: ["speed", "reset", "tick-value"] },
  { path: "/pages/circuit/", ready: () => document.querySelector("#run-status")?.dataset.status === "ready", actions: ["run", "step", "ui-ping"], tail: ["speed", "reset", "tick-value"] },
  { path: "/pages/networks/", ready: () => document.querySelector("#revision")?.textContent === "1", actions: ["launch", "play", "step", "undo", "redo"], tail: ["reset", "tick-value"] },
  { path: "/pages/event/", ready: () => document.querySelector("#toolbar #reset") && document.querySelector("#tick-value"), actions: ["check", "step", "stop"], tail: ["reset", "tick-value"] },
];

function readingOrder(items) {
  for (let index = 1; index < items.length; index += 1) {
    const previous = items[index - 1];
    const item = items[index];
    const sameRow = Math.abs((previous.y + previous.h / 2) - (item.y + item.h / 2)) < 8;
    if (sameRow && item.x < previous.x + previous.w - 1) return false;
    if (!sameRow && item.y + 1 < previous.y) return false;
  }
  return true;
}

async function toolbarLayout(page, text = null) {
  return page.locator("#toolbar").evaluate((root, value) => {
    if (value != null) root.querySelector("#tick-value").textContent = value;
    const take = (node) => {
      const rect = node.getBoundingClientRect();
      return { id: node.id, x: rect.x, y: rect.y, w: rect.width, h: rect.height, r: rect.right, b: rect.bottom };
    };
    const shown = (item) => item.w > 1 && item.h > 1;
    const actions = [...root.querySelectorAll(":scope > .fl-toolbar__actions > button")].map(take).filter(shown);
    const tail = [...root.querySelectorAll(":scope > .fl-compact-toolbar__tail > .fl-selectbox, :scope > .fl-compact-toolbar__tail > button, :scope > .fl-compact-toolbar__tail > output")].map(take).filter(shown);
    const controls = [...actions, ...tail];
    let overlap = false;
    for (let left = 0; left < controls.length; left += 1) {
      for (let right = left + 1; right < controls.length; right += 1) {
        const a = controls[left];
        const b = controls[right];
        if (a.x < b.r - 1 && a.r > b.x + 1 && a.y < b.b - 1 && a.b > b.y + 1) overlap = true;
      }
    }
    const tick = root.querySelector("#tick-value");
    const tickRect = tick.getBoundingClientRect();
    const rootRect = root.getBoundingClientRect();
    const reset = root.querySelector("#reset").getBoundingClientRect();
    const speed = root.querySelector("#speed")?.getBoundingClientRect() ?? null;
    const tailCenters = tail.map((item) => item.y + item.h / 2);
    return {
      actions,
      tail,
      overlap,
      tailRow: tailCenters.length === 0 || Math.max(...tailCenters) - Math.min(...tailCenters) < 8,
      tick: { sw: tick.scrollWidth, cw: tick.clientWidth, w: tickRect.width, r: tickRect.right },
      resetX: reset.x,
      speedX: speed?.x ?? null,
      rootR: rootRect.right,
      inside: controls.every((item) => item.x >= rootRect.left - 1 && item.r <= rootRect.right + 1),
    };
  }, text);
}

test("порядок пульта, клавиатура, сброс и рост тика", { timeout: 120_000 }, async () => {
  const widths = [320, 327, 390, 768, 1440, 1920];
  for (const layout of layouts) {
    const { page, errors } = await open(layout.path, 1280, 800);
    try {
      await page.waitForFunction(layout.ready);
      const dom = await page.locator("#toolbar").evaluate((root) => ({
        actions: [...root.querySelectorAll(":scope > .fl-toolbar__actions > button")].map((node) => node.id),
        tail: [...root.querySelectorAll(":scope > .fl-compact-toolbar__tail > .fl-selectbox, :scope > .fl-compact-toolbar__tail > button, :scope > .fl-compact-toolbar__tail > output")].map((node) => node.id),
      }));
      assert.deepEqual(dom.actions, layout.actions, layout.path);
      assert.deepEqual(dom.tail, layout.tail, layout.path);
      assert.equal(await page.locator("#reset").getAttribute("aria-label"), "Сброс");
      assert.equal(await page.locator("#reset").getAttribute("title"), "Сброс");

      if (layout.path === "/" || layout.path === "/pages/configure/") {
        const before = await controlBox(page, "#play");
        await page.locator("#play").focus();
        await page.keyboard.press("Tab");
        assert.equal(await page.evaluate(() => document.activeElement?.id), "step");
        await page.keyboard.press("Tab");
        assert.equal(await page.evaluate(() => document.activeElement?.closest("#speed")?.id), "speed");
        await page.keyboard.press("Tab");
        assert.equal(await page.evaluate(() => document.activeElement?.id), "reset");
        await page.locator("#play").click();
        await page.waitForFunction(() => document.querySelector("#play")?.getAttribute("aria-pressed") === "true"
          && Number(document.querySelector("#tick-value")?.textContent) >= 1);
        const running = await controlBox(page, "#play");
        assert.equal(running.width, before.width);
        assert.equal(running.height, before.height);
        await page.locator("#play").click();
        await page.waitForFunction(() => document.querySelector("#play")?.getAttribute("aria-pressed") === "false"
          && document.querySelector("#back")?.disabled === false);
        const paused = await controlBox(page, "#play");
        assert.equal(paused.width, before.width);
        assert.equal(paused.height, before.height);
        await page.locator("#back").focus();
        for (const id of ["play", "step"]) {
          await page.keyboard.press("Tab");
          assert.equal(await page.evaluate(() => document.activeElement?.id), id);
        }
        await page.keyboard.press("Tab");
        assert.equal(await page.evaluate(() => document.activeElement?.closest("#speed")?.id), "speed");
        await page.keyboard.press("Tab");
        assert.equal(await page.evaluate(() => document.activeElement?.id), "reset");
        await page.locator("#reset").click();
        await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—");
        assert.equal((await controlBox(page, "#reset")).width, ICON);
      }

      const tickPaint = await page.locator("#tick-value").evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          background: style.backgroundColor,
          padding: parseFloat(style.paddingLeft),
          numeric: style.fontVariantNumeric,
          ellipsis: style.textOverflow === "ellipsis",
        };
      });
      assert.notEqual(tickPaint.background, "rgba(0, 0, 0, 0)", layout.path);
      assert.ok(tickPaint.padding > 0, layout.path);
      assert.match(tickPaint.numeric, /tabular-nums/, layout.path);
      assert.equal(tickPaint.ellipsis, false, layout.path);
      const bar = await page.locator("#toolbar").boundingBox();
      const playBox = await page.locator("#toolbar .fl-button--icon").first().boundingBox();
      if (layout.path === "/" || layout.path === "/pages/configure/") {
        assert.ok(bar.height < 52, `${layout.path} toolbar ${bar.height}`);
      }
      assert.ok(playBox.height <= ICON + 0.5 && playBox.height >= 32, `${layout.path} icon ${playBox.height}`);
      if (await page.locator("#speed .fl-selectbox__control").count()) {
        const speedBox = await page.locator("#speed .fl-selectbox__control").boundingBox();
        const tickBox = await page.locator("#tick-value").boundingBox();
        assert.ok(Math.abs(speedBox.height - playBox.height) <= 1, `${layout.path} speed height ${speedBox.height}`);
        assert.ok(Math.abs(tickBox.height - playBox.height) <= 1, `${layout.path} tick height ${tickBox.height}`);
        assert.ok(speedBox.width < 72, `${layout.path} speed width ${speedBox.width}`);
        const choices = await page.locator("#speed [role='option']").evaluateAll((nodes) => nodes.map((node) => node.dataset.value));
        if (choices.includes("10")) {
          const speedWidths = [];
          const resetBefore = await page.locator("#reset").boundingBox();
          for (const value of ["1", "10", "2", "4", "1"]) {
            await chooseSelect(page, "speed", value);
            const box = await page.locator("#speed .fl-selectbox__control").boundingBox();
            const arrow = await page.locator("#speed .fl-selectbox__control svg").boundingBox();
            const reset = await page.locator("#reset").boundingBox();
            speedWidths.push(box.width);
            assert.ok(arrow && arrow.width > 4 && arrow.x + arrow.width <= box.x + box.width + 1, `${layout.path} arrow ${value}`);
            assert.ok(Math.abs(reset.x - resetBefore.x) <= 1, `${layout.path} reset shift ${value}`);
          }
          const speedSpread = Math.max(...speedWidths) - Math.min(...speedWidths);
          assert.ok(speedSpread <= 1, `${layout.path} speed width spread ${speedSpread}`);
        }
      }

      for (const width of widths) {
        await page.setViewportSize({ width, height: 800 });
        const samples = {};
        for (const text of ["—", "0", "9", "999", "1000", "100000000"]) {
          samples[text] = await toolbarLayout(page, text);
          assert.equal(samples[text].overlap, false, `${layout.path} ${width} ${text}`);
          assert.equal(samples[text].tailRow, true, `${layout.path} ${width} ${text}`);
          assert.equal(samples[text].inside, true, `${layout.path} ${width} ${text}`);
          assert.equal(readingOrder(samples[text].actions), true, `${layout.path} ${width} actions`);
          assert.equal(readingOrder(samples[text].tail), true, `${layout.path} ${width} tail`);
          assert.ok(samples[text].tick.sw <= samples[text].tick.cw + 1, `${layout.path} ${width} ${text} clip`);
          assert.ok(samples[text].tick.r <= samples[text].rootR + 1, `${layout.path} ${width} ${text} edge`);
        }
        const reserved = samples["999"];
        const grown = samples["1000"];
        const longer = samples["100000000"];
        for (const text of ["—", "0", "9"]) {
          assert.ok(Math.abs(samples[text].tick.w - reserved.tick.w) < 1.5, `${layout.path} ${width} ${text}`);
        }
        assert.ok(grown.tick.w > reserved.tick.w + 0.5, `${layout.path} ${width} grow`);
        assert.ok(longer.tick.w > grown.tick.w + 0.5, `${layout.path} ${width} long`);
        assert.ok(grown.resetX < reserved.resetX - 0.5, `${layout.path} ${width} shift reset`);
        if (reserved.speedX != null) assert.ok(grown.speedX < reserved.speedX - 0.5, `${layout.path} ${width} shift speed`);
        assert.ok(Math.abs(grown.tick.r - reserved.tick.r) < 1.5, `${layout.path} ${width} right edge`);
      }
      await page.setViewportSize({ width: 320, height: 800 });
      const huge = await toolbarLayout(page, "1234567890123456789012345678901234567890");
      const scrolled = await page.evaluate(() => {
        const tools = document.querySelector(".fl-screen__tools");
        const tick = document.querySelector("#tick-value");
        const style = getComputedStyle(tick);
        return {
          toolsScroll: tools.scrollWidth > tools.clientWidth + 1,
          pageScroll: document.documentElement.scrollWidth > window.innerWidth + 1,
          ellipsis: style.textOverflow === "ellipsis",
          text: tick.textContent,
        };
      });
      assert.equal(huge.overlap, false, `${layout.path} huge`);
      assert.ok(huge.tick.sw <= huge.tick.cw + 1, `${layout.path} huge clip`);
      assert.equal(scrolled.ellipsis, false, layout.path);
      assert.equal(scrolled.text, "1234567890123456789012345678901234567890", layout.path);
      assert.equal(scrolled.toolsScroll, true, `${layout.path} tools`);
      assert.equal(scrolled.pageScroll, false, `${layout.path} page`);

      await page.addStyleTag({ content: "html { font-size: 200%; } body { font-size: 28px; }" });
      for (const width of widths) {
        await page.setViewportSize({ width, height: 800 });
        const zoomed = await toolbarLayout(page, "10000");
        assert.equal(zoomed.overlap, false, `${layout.path} ${width} 200%`);
        assert.equal(zoomed.inside, true, `${layout.path} ${width} 200%`);
        assert.ok(zoomed.tick.sw <= zoomed.tick.cw + 1, `${layout.path} ${width} 200% clip`);
      }
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }
});

test("грубый указатель оставляет кнопки пульта удобными", { timeout: 60_000 }, async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 800 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const errors = track(page);
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/`);
    await page.waitForFunction(() => document.querySelector("#play") && !document.querySelector("#play").disabled);
    assert.equal(await page.evaluate(() => window.matchMedia("(pointer: coarse)").matches), true);
    const play = await controlBox(page, "#play");
    assert.equal(play.width, 26);
    assert.equal(play.height, 26);
    const speed = await page.locator("#speed .fl-selectbox__control").boundingBox();
    const tick = await page.locator("#tick-value").boundingBox();
    const menu = await page.locator("[data-topbar-menu] summary").boundingBox();
    const code = await page.locator("[data-work-view='code']").boundingBox();
    assert.ok(Math.abs(speed.height - play.height) <= 1, `speed ${speed.height}`);
    assert.ok(Math.abs(tick.height - play.height) <= 1, `tick ${tick.height}`);
    assert.ok(Math.abs(menu.height - play.height) <= 1, `menu ${menu.height}`);
    assert.ok(Math.abs(code.height - play.height) <= 1, `code ${code.height}`);
    assert.ok(speed.width < 72, `speed ${speed.width}`);
    const toolbar = await page.locator("#toolbar").boundingBox();
    const head = await page.locator("#code-panel > .fl-panel__head").boundingBox();
    assert.ok(toolbar.height < 44, `toolbar ${toolbar.height}`);
    assert.ok(head.height >= 32 && head.height <= 36, `head ${head.height}`);
    const background = await page.locator("#tick-value").evaluate((node) => getComputedStyle(node).backgroundColor);
    assert.notEqual(background, "rgba(0, 0, 0, 0)");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("компактный образец повторяет квадратные значки и отступ шапки", { timeout: 60_000 }, async () => {
  const { page, errors } = await open("/ui/compact.html", 1440, 900);
  try {
    await page.waitForSelector("[data-compact-workbench] [data-work-view='code'] svg");
    for (const [width, size] of [[1440, 36], [390, 26]]) {
      await page.setViewportSize({ width, height: 900 });
      const metrics = await page.evaluate(() => {
        const head = document.querySelector(".fl-compact-code-panel > .fl-panel__head");
        const button = head.querySelector("[data-work-view='code']");
        const closed = head.querySelector("[data-work-view='events']");
        const field = document.querySelector(".fl-compact-editor");
        const buttonBox = button.getBoundingClientRect();
        const headBox = head.getBoundingClientRect();
        const fieldBox = field.getBoundingClientRect();
        const next = head.querySelector("[data-work-view='networks']").getBoundingClientRect();
        const row = [...head.querySelectorAll("button")]
          .map((node) => node.getBoundingClientRect())
          .filter((box) => box.width > 0 && box.height > 0);
        const buttonStyle = getComputedStyle(button);
        const closedStyle = getComputedStyle(closed);
        return {
          width: Math.round(buttonBox.width),
          height: Math.round(buttonBox.height),
          padding: buttonStyle.padding,
          gap: Math.round(next.left - buttonBox.right),
          below: Math.round(fieldBox.top - Math.max(...row.map((box) => box.bottom))),
          side: Math.round(Math.min(...row.map((box) => box.left)) - headBox.left),
          openColor: buttonStyle.color,
          openBackground: buttonStyle.backgroundColor,
          closedColor: closedStyle.color,
          closedBackground: closedStyle.backgroundColor,
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        };
      });
      assert.equal(metrics.width, size, String(width));
      assert.equal(metrics.height, size, String(width));
      assert.equal(metrics.padding, "4px", String(width));
      assert.equal(metrics.gap, 4, String(width));
      assert.equal(metrics.below, 8, String(width));
      assert.equal(metrics.side, 6, String(width));
      assert.equal(metrics.openColor, "rgb(231, 182, 108)", String(width));
      assert.equal(metrics.openBackground, "rgb(41, 46, 40)", String(width));
      assert.equal(metrics.closedColor, "rgb(168, 177, 159)", String(width));
      assert.equal(metrics.closedBackground, "rgba(0, 0, 0, 0)", String(width));
      assert.equal(metrics.overflow, false, String(width));
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("[data-work-view='events']").hover();
    await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-work-view='events']")).backgroundColor === "rgb(50, 56, 47)");
    assert.equal(await page.locator("[data-work-view='events']").evaluate((node) => getComputedStyle(node).backgroundColor), "rgb(50, 56, 47)");
    await page.mouse.move(2, 2);
    await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-work-view='events']")).backgroundColor === "rgba(0, 0, 0, 0)");
    assert.equal(await page.locator("[data-work-view='events']").evaluate((node) => getComputedStyle(node).backgroundColor), "rgba(0, 0, 0, 0)");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }

  const editor = await open("/", 1440, 900);
  try {
    await editor.page.waitForSelector("#code-panel > .fl-panel__head [data-work-view='code']");
    for (const [width, size] of [[1440, 36], [390, 26]]) {
      await editor.page.setViewportSize({ width, height: 900 });
      const metrics = await editor.page.evaluate(() => {
        const head = document.querySelector("#code-panel > .fl-panel__head");
        const button = head.querySelector("[data-work-view='code']");
        const field = document.querySelector("#scheme-view .fl-editor");
        const buttonBox = button.getBoundingClientRect();
        const headBox = head.getBoundingClientRect();
        const fieldBox = field.getBoundingClientRect();
        const row = [...head.querySelectorAll("button")]
          .map((node) => node.getBoundingClientRect())
          .filter((box) => box.width > 0 && box.height > 0);
        return {
          width: Math.round(buttonBox.width),
          height: Math.round(buttonBox.height),
          below: Math.round(fieldBox.top - Math.max(...row.map((box) => box.bottom))),
          side: Math.round(Math.min(...row.map((box) => box.left)) - headBox.left),
        };
      });
      assert.equal(metrics.width, size, `editor ${width}`);
      assert.equal(metrics.height, size, `editor ${width}`);
      assert.equal(metrics.below, 8, `editor ${width}`);
      assert.equal(metrics.side, 6, `editor ${width}`);
    }
    assert.deepEqual(editor.errors, []);
  } finally {
    await editor.page.close();
  }
});
