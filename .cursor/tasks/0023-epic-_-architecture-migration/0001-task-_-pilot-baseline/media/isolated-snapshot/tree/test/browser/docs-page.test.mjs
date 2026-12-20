/** Руководство: переход со страниц, якоря, история, мобильная панель, копирование и черновик. */

import assert from "node:assert/strict";
import test from "node:test";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { cancelAppDialog, confirmAppDialog, followEditorLink } from "./app-dialog-helpers.mjs";
import { closeSettings, openSettings, waitSettingsClosed } from "./settings-screen-helpers.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { DOC_SAMPLES, docArticles } from "../../pages/docs/content.js";
import { ARRIVAL_SOURCE, PHASE_SOURCE, STATION_SOURCE, TRAIN_SOURCE } from "../../pages/docs/event-entities.js";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const SHOTS = ".cursor/tasks/_archive/0004-epic-_-ui-minimization-round/0018-task-_-docs-compact-navigation/media";
const SCREENS = [
  ["/", "#play"],
  ["/pages/configure/", "#play"],
  ["/pages/event/", "#check"],
  ["/pages/project/", "#save-project"],
  ["/pages/circuit/", "#step"],
  ["/pages/debugger/", "#play"],
  ["/pages/networks/", "#launch"],
  ["/pages/examples/", "#demos-title"],
];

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

function origin(prefix) {
  return `http://127.0.0.1:${port}${prefix}`;
}

async function openPage(prefix, pathname) {
  const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin(prefix)}${pathname}`);
  return { context, page, errors };
}

test("с каждого рабочего экрана открывается руководство", { timeout: 180_000 }, async () => {
  for (const prefix of ["", "/factorio-ide"]) {
    for (const [pathname, ready] of SCREENS) {
      const { context, page, errors } = await openPage(prefix, pathname);
      try {
        await page.waitForSelector(ready);
        assert.equal(await page.locator(".fl-more").count(), 0, pathname);
        assert.equal(await page.getByRole("button", { name: "Совместимость" }).count(), 0, pathname);
        const menu = page.getByRole("button", { name: "Меню" });
        assert.equal(await menu.count(), 1, pathname);
        await menu.click();
        const docs = page.getByRole("link", { name: "Документация" });
        assert.equal(await docs.count(), 1, pathname);
        await followEditorLink(page, docs);
        await page.waitForSelector("h1");
        assert.match(page.url(), /\/pages\/docs\/index\.html$/);
        if (prefix) assert.match(page.url(), /\/factorio-ide\/pages\/docs\//);
        assert.equal(await page.locator("h1").first().textContent(), "Что делает f logic");
        assert.equal(await page.locator("a[aria-current='page']").first().textContent(), "Что делает f logic");
        assert.equal(errors.length, 0, errors.join("\n"));
      } finally {
        await context.close();
      }
    }
  }
});

test("прямой #settings не ломает статью руководства", { timeout: 60_000 }, async () => {
  for (const [pathname, hash] of [
    ["/pages/docs/index.html#settings", "start"],
    ["/pages/docs/index.html#settings/cloud", "start"],
  ]) {
    const { context, page, errors } = await openPage("", pathname);
    try {
      await page.locator("[data-settings-screen]:not([hidden])").waitFor();
      await page.locator(`[data-doc-article='${hash}']:not([hidden])`).waitFor();
      assert.equal(await page.locator("[data-doc-missing]:not([hidden])").count(), 0);
      assert.equal(await page.locator(`[data-doc-article='${hash}'] h1`).textContent(), "Что делает f logic");
      await closeSettings(page, { via: "back" });
      await waitSettingsClosed(page, false);
      assert.equal(await page.locator("[data-doc-missing]:not([hidden])").count(), 0);
      assert.equal(await page.locator(`[data-doc-article='${hash}']:not([hidden])`).count(), 1);
      assert.equal(new URL(page.url()).hash, "");
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }
});

test("закрытие настроек сохраняет прокрутку статьи", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openPage("", "/pages/docs/index.html#editor");
  try {
    await page.locator("[data-doc-article='editor']:not([hidden])").waitFor();
    const midY = await page.evaluate(() => {
      const target = Math.floor(document.documentElement.scrollHeight / 2);
      window.scrollTo(0, target);
      return window.scrollY;
    });
    await page.waitForFunction((y) => window.scrollY >= y - 4, midY);
    await openSettings(page);
    await closeSettings(page, { via: "back" });
    await waitSettingsClosed(page);
    await page.waitForFunction((y) => Math.abs(window.scrollY - y) <= 24, midY);
    assert.equal(await page.locator("[data-doc-article='editor']:not([hidden])").count(), 1);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("якорь, перезагрузка, история и неизвестный адрес", { timeout: 120_000 }, async () => {
  for (const prefix of ["", "/factorio-ide"]) {
    const { context, page, errors } = await openPage(prefix, "/pages/docs/index.html#networks-reading");
    try {
      const heading = page.locator("#networks-reading");
      await heading.waitFor();
      assert.equal(await heading.textContent(), "Суммирование и чтение");
      assert.equal(await page.locator("a[data-doc-target='networks'][aria-current='page']").count(), 1);
      assert.equal(await page.locator("[data-doc-toc] a[aria-current='location']").getAttribute("data-doc-target"), "networks-reading");
      await page.reload();
      await heading.waitFor();
      assert.equal(page.url().includes("#networks-reading"), true);
      await page.locator("a[data-doc-target='editor']").first().click();
      await page.waitForFunction(() => location.hash === "#editor");
      await page.goBack();
      await page.waitForFunction(() => location.hash === "#networks-reading");
      await heading.waitFor();
      await page.goForward();
      await page.waitForFunction(() => location.hash === "#editor");
      await page.goto(`${origin(prefix)}/pages/docs/index.html#net-razdela`);
      await page.getByRole("heading", { name: "Раздел не найден" }).waitFor();
      const home = page.locator("[data-doc-missing] a[data-doc-target='start']");
      await home.click();
      await page.waitForFunction(() => location.hash === "#start");
      assert.equal(await page.locator("h1").first().textContent(), "Что делает f logic");
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }
});

test("мобильная панель, копирование, черновик и ширина", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openPage("", "/pages/docs/index.html#quick-start");
  try {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.locator("#quick-start").waitFor();
    const menu = page.locator("[data-doc-menu]");
    await menu.click();
    const dialog = page.locator("[data-doc-dialog]");
    await page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open === true);
    const focused = await page.evaluate(() => document.querySelector("[data-doc-dialog]")?.contains(document.activeElement));
    assert.equal(focused, true);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open !== true);
    assert.equal(await menu.evaluate((node) => document.activeElement === node), true);
    await menu.click();
    await dialog.locator("a[data-doc-target='decider']").click();
    await page.waitForFunction(() => location.hash === "#decider" && document.querySelector("[data-doc-dialog]")?.open !== true);
    assert.equal(await page.locator("#decider").evaluate((node) => document.activeElement === node), true);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${origin("")}/pages/docs/index.html#quick-start`);
    await page.locator("[data-doc-code]").first().waitFor();
    await page.locator("[data-doc-copy]").first().click();
    await page.waitForFunction(() => document.querySelector("[data-doc-copy-status]")?.textContent === "Код скопирован");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(copied, /Constant\(\{/);
    assert.match(copied, /red_output: red_1/);
    assert.doesNotMatch(copied, /wire /);
    assert.doesNotMatch(copied, /Копировать/);

    await page.evaluate(() => sessionStorage.setItem("f-logic.editor-draft.v1", "keep-draft"));
    await page.locator("a[data-doc-target='signals']").first().click();
    assert.equal(await page.evaluate(() => sessionStorage.getItem("f-logic.editor-draft.v1")), "keep-draft");

    const shots = [
      [1440, 900, "guide-desktop.png"],
      [768, 900, "guide-tablet.png"],
      [1024, 900, "guide-medium.png"],
    ];
    for (const [width, height, name] of shots) {
      await page.setViewportSize({ width, height });
      const fit = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      assert.equal(fit, true, String(width));
      await page.screenshot({
        path: ".cursor/tasks/_archive/0004-epic-_-ui-minimization-round/0001-task-_-user-documentation/media/" + name,
        fullPage: false,
      });
    }
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({
      path: ".cursor/tasks/_archive/0004-epic-_-ui-minimization-round/0001-task-_-user-documentation/media/guide-mobile.png",
      fullPage: false,
    });
    await menu.click();
    await page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open === true);
    await page.screenshot({
      path: ".cursor/tasks/_archive/0004-epic-_-ui-minimization-round/0001-task-_-user-documentation/media/guide-mobile-nav.png",
      fullPage: false,
    });
    await page.keyboard.press("Escape");

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    const zoomed = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    assert.equal(zoomed, true);
    const columns = await page.evaluate(() => getComputedStyle(document.querySelector(".fl-docs__layout")).gridTemplateColumns);
    assert.match(columns, /240px/);

    const hrefs = await page.$$eval("a[href]", (nodes) => [...new Set(nodes.map((node) => node.getAttribute("href")).filter((href) => href && !href.startsWith("#") && !href.startsWith("http")))]);
    for (const href of hrefs) {
      const response = await page.request.get(new URL(href, page.url()).href);
      assert.equal(response.status(), 200, href);
    }
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

async function headerRow(page) {
  return page.locator("[data-doc-header]").evaluate((header) => {
    const boxes = [...header.children].map((node) => node.getBoundingClientRect()).filter((rect) => rect.width > 0 && rect.height > 0);
    const centers = boxes.map((rect) => (rect.top + rect.bottom) / 2);
    let overlap = false;
    for (let left = 0; left < boxes.length; left += 1) {
      for (let right = left + 1; right < boxes.length; right += 1) {
        const a = boxes[left];
        const b = boxes[right];
        if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) overlap = true;
      }
    }
    const headerBox = header.getBoundingClientRect();
    return {
      h: headerBox.height,
      spread: Math.max(...centers) - Math.min(...centers),
      overlap,
      right: Math.max(...boxes.map((rect) => rect.right)),
      view: window.innerWidth,
    };
  });
}

test("каталог ui сохраняет компактную раскладку документации", { timeout: 120_000 }, async () => {
  const { context, page, errors } = await openPage("", "/ui/#documentation");
  try {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.waitForFunction(() => document.documentElement.dataset.uiReady === "true");
    await page.locator("#documentation").scrollIntoViewIfNeeded();
    await page.locator(".fl-docs--catalog [data-doc-menu]").waitFor({ state: "visible" });
    for (const width of [390, 831]) {
      await page.setViewportSize({ width, height: 900 });
      await page.locator(".fl-docs--catalog [data-doc-menu]").waitFor({ state: "visible" });
      const metrics = await page.evaluate(() => {
        const layout = document.querySelector(".fl-docs--catalog .fl-docs__layout");
        const toc = document.querySelector(".fl-docs--catalog .fl-docs__toc");
        const content = document.querySelector(".fl-docs--catalog .fl-docs__content");
        const menu = document.querySelector(".fl-docs--catalog [data-doc-menu]");
        const tocBox = toc.getBoundingClientRect();
        const contentBox = content.getBoundingClientRect();
        const menuBox = menu.getBoundingClientRect();
        const layoutStyle = getComputedStyle(layout);
        return {
          columns: layoutStyle.gridTemplateColumns,
          tocColumn: getComputedStyle(toc).gridColumn,
          contentColumn: getComputedStyle(content).gridColumn,
          navRow: getComputedStyle(document.querySelector(".fl-docs--catalog .fl-docs__nav")).gridRow,
          tocWidth: tocBox.width,
          contentWidth: contentBox.width,
          menu: { width: menuBox.width, height: menuBox.height },
        };
      });
      assert.match(metrics.columns, /^(?!.*200px).*/, String(width));
      assert.equal(metrics.tocColumn, "1", String(width));
      assert.equal(metrics.contentColumn, "1", String(width));
      assert.equal(metrics.navRow, "1 / -1", String(width));
      assert.ok(metrics.tocWidth >= width * 0.5, `${width} toc ${metrics.tocWidth}`);
      assert.ok(metrics.contentWidth >= width * 0.5, `${width} content ${metrics.contentWidth}`);
      assert.ok(metrics.menu.width >= 39 && metrics.menu.width <= 41, `${width} menu w ${metrics.menu.width}`);
      assert.ok(metrics.menu.height >= 39 && metrics.menu.height <= 41, `${width} menu h ${metrics.menu.height}`);
    }
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("иконка разделов закрепляется без пустой полосы", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openPage("", "/pages/docs/index.html#event");
  try {
    await page.locator("#event").waitFor();
    for (const width of [390, 831]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.locator("#event").waitFor();
      const top = await page.evaluate(() => {
        const menu = document.querySelector("[data-doc-menu]");
        const toc = document.querySelector("[data-doc-outline]");
        const gap = document.querySelector(".fl-docs__menu-gap");
        const menuBox = menu.getBoundingClientRect();
        const tocBox = toc.getBoundingClientRect();
        const gapBox = gap.getBoundingClientRect();
        return {
          sticky: getComputedStyle(menu).position === "sticky",
          label: menu.getAttribute("aria-label"),
          text: menu.textContent.trim(),
          icon: Boolean(menu.querySelector("svg")),
          menuBottom: menuBox.bottom,
          tocTop: tocBox.top,
          gapHeight: gapBox.height,
        };
      });
      assert.equal(top.sticky, true, String(width));
      assert.equal(top.label, "Разделы", String(width));
      assert.equal(top.text, "Разделы", String(width));
      assert.equal(top.icon, true, String(width));
      assert.ok(top.gapHeight >= 39 && top.gapHeight <= 41, `${width} ${top.gapHeight}`);
      assert.ok(top.menuBottom <= top.tocTop + 2, `${width} ${top.menuBottom} ${top.tocTop}`);

      const midY = await page.evaluate(() => {
        const target = Math.floor(document.documentElement.scrollHeight / 2);
        window.scrollTo(0, target);
        return window.scrollY;
      });
      await page.waitForFunction((y) => window.scrollY >= y - 4, midY);
      const mid = await page.evaluate(() => {
        const menu = document.querySelector("[data-doc-menu]");
        const header = document.querySelector("[data-doc-header]");
        const nav = document.querySelector(".fl-docs__nav");
        const gap = document.querySelector(".fl-docs__menu-gap");
        const menuBox = menu.getBoundingClientRect();
        const headerBox = header.getBoundingClientRect();
        const navBox = nav.getBoundingClientRect();
        const gapBox = gap.getBoundingClientRect();
        const expectTop = headerBox.bottom + 12;
        return {
          menuTop: menuBox.top,
          expectTop,
          gapVisible: gapBox.bottom > 0,
          navHeight: navBox.height,
          menuHeight: menuBox.height,
        };
      });
      assert.ok(Math.abs(mid.menuTop - mid.expectTop) <= 3, `${width} ${mid.menuTop} ${mid.expectTop}`);
      assert.equal(mid.gapVisible, false, String(width));
      assert.ok(mid.navHeight > mid.menuHeight + 200, `${width} ${mid.navHeight}`);

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForFunction(() => Math.abs(window.scrollY + window.innerHeight - document.documentElement.scrollHeight) <= 4);
      const end = await page.evaluate(() => {
        const menu = document.querySelector("[data-doc-menu]");
        const header = document.querySelector("[data-doc-header]");
        const menuBox = menu.getBoundingClientRect();
        const headerBox = header.getBoundingClientRect();
        const expectTop = headerBox.bottom + 12;
        return { menuTop: menuBox.top, expectTop, visible: menuBox.bottom > headerBox.bottom && menuBox.top < window.innerHeight };
      });
      assert.equal(end.visible, true, String(width));
      assert.ok(Math.abs(end.menuTop - end.expectTop) <= 3, `${width} ${end.menuTop} ${end.expectTop}`);

      await page.goto(`${origin("")}/pages/docs/index.html#event-phases`);
      await page.locator("#event-phases").waitFor();
      const anchor = await page.evaluate(() => {
        const heading = document.querySelector("#event-phases");
        const menu = document.querySelector("[data-doc-menu]");
        const header = document.querySelector("[data-doc-header]");
        const headingBox = heading.getBoundingClientRect();
        const menuBox = menu.getBoundingClientRect();
        return {
          hash: location.hash,
          headingTop: headingBox.top,
          menuBottom: menuBox.bottom,
          headerBottom: header.getBoundingClientRect().bottom,
        };
      });
      assert.equal(anchor.hash, "#event-phases");
      assert.ok(anchor.headingTop >= anchor.menuBottom - 2, `${width} ${anchor.headingTop} ${anchor.menuBottom}`);
    }

    await page.setViewportSize({ width: 390, height: 900 });
    const menu = page.getByRole("button", { name: "Разделы" });
    await menu.click();
    await page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open === true);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open !== true);
    assert.equal(await menu.evaluate((node) => document.activeElement === node), true);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("шапка в одну строку, меню редактора и крестик разделов", { timeout: 180_000 }, async () => {
  await mkdir(SHOTS, { recursive: true });
  for (const prefix of ["", "/factorio-ide"]) {
    const { context, page, errors } = await openPage(prefix, "/pages/docs/index.html#start");
    try {
      await page.locator("#start").waitFor();
      await page.evaluate(() => sessionStorage.setItem("f-logic.editor-draft.v1", "keep-draft"));
      assert.equal(await page.locator("[data-doc-header] > a.fl-button").count(), 0, prefix);
      const item = page.locator("[data-topbar-menu] a");
      assert.equal(await item.count(), 1, prefix);
      assert.equal((await item.textContent()).trim(), "В редактор");
      assert.equal(await item.getAttribute("href"), "../../index.html");
      const resolved = await item.evaluate((node) => new URL(node.getAttribute("href"), location.href).pathname);
      assert.equal(resolved, `${prefix}/index.html`, prefix);
      assert.equal(await page.locator("[data-topbar-menu]").getByRole("link", { name: "Документация" }).count(), 0);
      assert.equal(await page.locator("[data-clear-project]").count(), 0);

      for (const width of [320, 327, 390]) {
        await page.setViewportSize({ width, height: 800 });
        const row = await headerRow(page);
        assert.ok(row.h <= 72, `${prefix} ${width} ${row.h}`);
        assert.ok(row.spread < 4, `${prefix} ${width} ${row.spread}`);
        assert.equal(row.overlap, false, `${prefix} ${width}`);
        assert.ok(row.right <= row.view + 1, `${prefix} ${width} ${row.right}`);
      }
      if (prefix === "") {
        await page.setViewportSize({ width: 327, height: 800 });
        await page.screenshot({ path: `${SHOTS}/docs-header-327.png`, fullPage: false });
      }

      await page.setViewportSize({ width: 390, height: 800 });
      const sections = page.locator("[data-doc-menu]");
      const close = page.locator("[data-doc-close]");
      await sections.click();
      await page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open === true);
      assert.equal(await close.getAttribute("aria-label"), "Закрыть разделы");
      assert.equal((await close.innerText()).trim(), "");
      assert.equal(await close.locator("svg").getAttribute("aria-hidden"), "true");
      const box = await close.boundingBox();
      assert.ok(box.width >= 40 && box.height >= 40, `${box.width}x${box.height}`);
      if (prefix === "") await page.screenshot({ path: `${SHOTS}/docs-dialog-390.png`, fullPage: false });
      await close.click();
      await page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open !== true);
      assert.equal(await sections.evaluate((node) => document.activeElement === node), true);

      await sections.click();
      await close.focus();
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open !== true);
      assert.equal(await sections.evaluate((node) => document.activeElement === node), true);

      await sections.click();
      await close.focus();
      await page.keyboard.press("Space");
      await page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open !== true);
      assert.equal(await sections.evaluate((node) => document.activeElement === node), true);

      await page.locator("[data-doc-article='start'] a[data-doc-target='editor']").click();
      await page.waitForFunction(() => location.hash === "#editor");
      await page.getByRole("button", { name: "Меню" }).click();
      await page.getByRole("link", { name: "В редактор" }).click();
      await page.waitForFunction(() => document.querySelector("#document")?.value === "keep-draft");
      assert.equal(await page.evaluate(() => sessionStorage.getItem("f-logic.editor-draft.v1")), "keep-draft");
      assert.equal(new URL(page.url()).pathname, `${prefix}/index.html`);
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }

  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`${origin("")}/pages/docs/index.html#start`);
    await page.locator("#start").waitFor();
    const sections = page.locator("[data-doc-menu]");
    await sections.tap();
    await page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open === true);
    const close = page.locator("[data-doc-close]");
    const box = await close.boundingBox();
    assert.ok(box.width >= 40 && box.height >= 40);
    await close.tap();
    await page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open !== true);
    assert.equal(await sections.evaluate((node) => document.activeElement === node), true);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("очистка проекта в меню шапки спрашивает подтверждение", { timeout: 120_000 }, async () => {
  for (const pathname of ["/", "/factorio-ide/pages/configure/"]) {
    const { context, page, errors } = await openPage("", pathname.startsWith("/factorio-ide") ? "/factorio-ide/pages/configure/" : "/");
    try {
      await page.waitForSelector("#document");
      assert.equal(await page.locator("#new-draft").count(), 0);
      assert.equal(await page.getByRole("button", { name: "Новый черновик" }).count(), 0);
      await page.locator("#document").fill("temporary draft");
      await page.waitForFunction(() => document.querySelector("#document").value === "temporary draft");
      await page.getByRole("button", { name: "Меню" }).click();
      await page.getByRole("button", { name: "Очистить проект" }).click();
      await cancelAppDialog(page);
      assert.equal(await page.locator("#document").inputValue(), "temporary draft");
      await page.getByRole("button", { name: "Меню" }).click();
      await page.getByRole("button", { name: "Очистить проект" }).click();
      await confirmAppDialog(page);
      await page.waitForFunction(() => document.querySelector("#document").value.includes("signal_clock"));
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }
});

test("примеры руководства подсвечены и только читаются", { timeout: 180_000 }, async () => {
  const stops = ["types-operand", "decider", "constant-example", "arithmetic-example", "event-example", "selector", "storage", "event-entity-station", "event-entity-train"];
  for (const prefix of ["", "/factorio-ide"]) {
    const { context, page, errors } = await openPage(prefix, "/pages/docs/index.html#quick-start");
    try {
      await page.locator("#quick-start").waitFor();
      const blocks = await page.evaluate(() => [...document.querySelectorAll("[data-doc-code]")].map((block) => {
        const code = block.querySelector("pre > code");
        return {
          lang: block.dataset.docLang || "",
          value: code?.textContent ?? "",
          editable: code?.isContentEditable || Boolean(block.querySelector("textarea")),
          buttons: [...block.querySelectorAll("button")].map((button) => button.textContent),
          extra: Boolean(block.querySelector(".err, .fl-editor__status, .fl-toolbar")),
          overflow: getComputedStyle(code.parentElement).overflow,
        };
      }));
      assert.ok(blocks.length > 10, String(blocks.length));
      assert.ok(blocks.some((block) => block.lang === "configuration"));
      assert.ok(blocks.some((block) => block.lang === "javascript"));
      for (const block of blocks) {
        assert.equal(block.editable, false);
        assert.deepEqual(block.buttons, ["Копировать"]);
        assert.equal(block.extra, false);
        assert.equal(block.overflow, "visible");
      }
      const values = blocks.filter((block) => block.lang === "configuration").map((block) => block.value);
      for (const sample of Object.values(DOC_SAMPLES)) assert.ok(values.includes(sample.text));
      assert.equal(blocks.find((block) => block.lang === "javascript").value, ARRIVAL_SOURCE);
      const marks = await page.evaluate(() => ({
        config: document.querySelector("[data-doc-lang='configuration'] pre code .kw")?.textContent ?? "",
        script: document.querySelector("[data-doc-lang='javascript'] pre code .kw")?.textContent ?? "",
        configColor: getComputedStyle(document.querySelector("[data-doc-lang='configuration'] pre code .kw")).color,
        baseColor: getComputedStyle(document.querySelector("[data-doc-lang='configuration'] pre code")).color,
      }));
      assert.equal(marks.config, "true");
      assert.equal(marks.script, "public");
      assert.notEqual(marks.configColor, marks.baseColor);
      assert.equal(page.workers().length, 0);

      const typeSection = page.locator("section").filter({ has: page.locator("#types-operand") });
      const snippet = await typeSection.locator("code.fl-docs__token").first().evaluate((node) => ({
        text: node.textContent,
        prop: node.querySelector(".prop")?.textContent ?? "",
        type: node.querySelector(".type")?.textContent ?? "",
      }));
      assert.equal(snippet.text, "{ red: true, green: false, signal: Signal.Signals.signal_A }");
      assert.equal(snippet.prop, "red");
      assert.equal(snippet.type, "Signal");
      const plain = page.locator("section").filter({ has: page.locator("#types-overview") }).locator("code", { hasText: "SignalCount" }).first();
      assert.equal(await plain.locator("span").count(), 0);
      assert.equal(await plain.evaluate((node) => node.textContent), "SignalCount");

      const area = page.locator("[data-doc-article='quick-start'] pre code").first();
      const before = await area.textContent();
      assert.match(before, /\n {2}enabled: true/);
      const selected = await area.evaluate((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        return getSelection().toString();
      });
      assert.equal(selected, before);
      await page.locator("[data-doc-article='quick-start'] [data-doc-copy]").first().click();
      await page.waitForFunction(() => document.querySelector("[data-doc-article='quick-start'] [data-doc-copy-status]")?.textContent === "Код скопирован");
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), before);

      await page.setViewportSize({ width: 390, height: 800 });
      const pre = area.locator("..");
      await pre.scrollIntoViewIfNeeded();
      await pre.hover();
      const y = await page.evaluate(() => window.scrollY);
      await page.mouse.wheel(0, 240);
      await page.waitForFunction((before) => window.scrollY > before, y);
      const scroll = await pre.evaluate((node) => ({
        horizontal: node.scrollWidth - node.clientWidth,
        vertical: node.scrollHeight - node.clientHeight,
      }));
      assert.ok(scroll.horizontal <= 1 && scroll.vertical <= 1, JSON.stringify(scroll));
      const fit = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      assert.equal(fit, true, prefix);

      for (const id of stops) {
        await page.goto(`${origin(prefix)}/pages/docs/index.html#${id}`);
        await page.locator(`#${id}`).waitFor();
        assert.equal(await page.locator(`#${id}`).isVisible(), true, `${prefix} ${id}`);
        assert.equal(new URL(page.url()).hash, `#${id}`);
      }
      const eventHrefs = await page.locator("[data-doc-article='event'] a[href$='event/index.html']").evaluateAll((nodes) => [...new Set(nodes.map((node) => node.getAttribute("href")))]);
      assert.ok(eventHrefs.length >= 1, prefix);
      for (const href of eventHrefs) {
        const response = await page.request.get(new URL(href, page.url()).href);
        assert.equal(response.ok(), true, `${prefix} ${href}`);
      }
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }
});

test("макеты руководства реагируют локально и не трогают редактор", { timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const editor = await context.newPage();
  const docs = await context.newPage();
  const errors = [];
  docs.on("pageerror", (error) => errors.push(error.message));
  const storageSnapshot = () => editor.evaluate(() => JSON.stringify(
    Object.keys(localStorage).filter((key) => key.startsWith("f-logic")).sort().map((key) => [key, localStorage.getItem(key)]),
  ));
  try {
    await editor.goto(`${origin("")}/`);
    await editor.waitForSelector("#document");
    await editor.locator("#document").fill("docs-must-not-touch");
    await editor.waitForFunction((key) => localStorage.getItem(key)?.includes("docs-must-not-touch"), draftStorageKey("/"));
    const draft = await editor.locator("#document").inputValue();
    const pressed = await editor.locator("#play").getAttribute("aria-pressed");
    const stored = await storageSnapshot();

    await docs.goto(`${origin("")}/pages/docs/index.html#simulation-controls`);
    await docs.locator("[data-doc-example='toolbar']").waitFor();
    const duplicateIds = await docs.evaluate(() => {
      const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
      return ids.filter((id, index) => ids.indexOf(id) !== index);
    });
    assert.deepEqual(duplicateIds, []);
    assert.equal(docs.workers().length, 0);

    const speed = docs.locator("#docs-demo-speed");
    await speed.locator(".fl-selectbox__control").focus();
    await docs.keyboard.press("ArrowDown");
    await docs.waitForFunction(() => document.querySelector("#docs-demo-speed")?.dataset.open === "true");
    await docs.keyboard.press("Enter");
    await docs.waitForFunction(() => document.querySelector("#docs-demo-speed")?.dataset.value === "2");
    assert.equal(await speed.locator(".fl-selectbox__value").textContent(), "2");
    assert.match(await speed.locator("[role='option'][aria-selected='true']").textContent(), /2 тик\/с/);
    await speed.locator(".fl-selectbox__control").click();
    await docs.waitForFunction(() => document.querySelector("#docs-demo-speed")?.dataset.open === "true");
    await docs.keyboard.press("Escape");
    await docs.waitForFunction(() => document.querySelector("#docs-demo-speed")?.dataset.open !== "true");
    await speed.locator(".fl-selectbox__control").click();
    await docs.locator("[data-doc-example='toolbar'] figcaption").click();
    await docs.waitForFunction(() => document.querySelector("#docs-demo-speed")?.dataset.open !== "true");

    const play = docs.locator("#docs-demo-play");
    await play.click();
    assert.equal(await play.getAttribute("aria-pressed"), "true");
    assert.equal(await play.getAttribute("aria-label"), "Приостановить");
    await docs.locator("#docs-demo-step").click();
    assert.equal(await docs.locator("[data-demo-tick]").textContent(), "1");
    assert.equal(await docs.locator("#docs-demo-back").isDisabled(), false);
    await docs.locator("#docs-demo-back").click();
    assert.equal(await docs.locator("[data-demo-tick]").textContent(), "0");
    assert.equal(await docs.locator("#docs-demo-back").isDisabled(), true);
    await docs.locator("#docs-demo-reset").click();
    assert.equal(await play.getAttribute("aria-pressed"), "false");
    assert.equal(docs.workers().length, 0);

    await speed.locator(".fl-selectbox__control").click();
    await docs.waitForFunction(() => document.querySelector("#docs-demo-speed")?.dataset.open === "true");
    await docs.locator("a[data-doc-target='editor']").first().click();
    await docs.locator("#editor").waitFor();
    assert.notEqual(await docs.locator("#docs-demo-speed").getAttribute("data-open"), "true");
    assert.equal(await docs.evaluate(() => document.querySelector("#docs-demo-speed .fl-selectbox__popover")?.matches(":popover-open") === true), false);
    await docs.locator("a[data-doc-target='simulation']").first().click();
    await docs.locator("#simulation-controls").waitFor();
    await play.click();
    assert.equal(await play.getAttribute("aria-pressed"), "true", "повторный переход не должен вешать второй обработчик");

    await docs.locator("a[data-doc-target='editor']").first().click();
    await docs.locator("[data-doc-toc] a[data-doc-target='editor-format']").click();
    await docs.locator("[data-doc-example='edit']").waitFor();
    const format = docs.locator("#docs-demo-format");
    const sources = await docs.evaluate(() => [...document.querySelectorAll("[data-doc-code] pre code")].map((node) => node.textContent).join("\n"));
    await docs.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })));
    await format.focus();
    await docs.waitForFunction(() => document.querySelector("#docs-demo-format-tip")?.dataset.open === "true");
    assert.match(await docs.locator("#docs-demo-format-tip").textContent(), /Форматировать код · (⌥⌘L|Ctrl\+Alt\+L)/);
    const tipBox = await docs.locator("#docs-demo-format-tip").boundingBox();
    const view = docs.viewportSize();
    assert.ok(tipBox.x >= 0 && tipBox.y >= 0);
    assert.ok(tipBox.x + tipBox.width <= view.width + 1);
    assert.ok(tipBox.y + tipBox.height <= view.height + 1);
    await docs.keyboard.press("Escape");
    await docs.waitForFunction(() => document.querySelector("#docs-demo-format-tip")?.dataset.open !== "true");
    await docs.locator("[data-doc-example='edit'] .fl-tip").filter({ has: docs.locator("#docs-demo-undo") }).hover();
    await docs.waitForFunction(() => document.querySelector("#docs-demo-undo-tip")?.dataset.open === "true");
    assert.equal(await docs.locator("#docs-demo-undo").isDisabled(), true);
    assert.equal(await docs.locator("#docs-demo-redo").isDisabled(), true);
    assert.equal(await docs.locator("#docs-demo-format-events").isDisabled(), false);
    await format.click();
    assert.equal(await docs.evaluate(() => [...document.querySelectorAll("[data-doc-code] pre code")].map((node) => node.textContent).join("\n")), sources);

    await docs.locator("[data-doc-toc] a[data-doc-target='editor-errors']").click();
    const diagnostic = docs.locator("[data-doc-example='diagnostic'] [data-diagnostic]");
    await diagnostic.waitFor();
    await docs.emulateMedia({ reducedMotion: "reduce" });
    await diagnostic.locator(".fl-diagnostic__trigger").click();
    await docs.waitForFunction(() => {
      const host = document.querySelector("[data-doc-example='diagnostic'] [data-diagnostic]");
      const panel = host?.querySelector(".fl-diagnostic__panel");
      return host?.dataset.open === "true" && panel?.hidden === false;
    });
    await docs.keyboard.press("Escape");
    await docs.waitForFunction(() => document.querySelector("[data-doc-example='diagnostic'] [data-diagnostic]")?.dataset.open !== "true");
    await diagnostic.locator(".fl-diagnostic__trigger").click();
    await diagnostic.getByRole("button", { name: "К месту" }).click();
    assert.equal(await diagnostic.locator("[data-doc-example-note]").textContent(), "Пример не открывает редактор.");
    assert.equal(new URL(docs.url()).hash, "#editor-errors");

    await docs.setViewportSize({ width: 390, height: 800 });
    await docs.goto(`${origin("")}/pages/docs/index.html#simulation-controls`);
    await docs.locator("#docs-demo-speed .fl-selectbox__control").click();
    await docs.waitForFunction(() => document.querySelector("#docs-demo-speed")?.dataset.open === "true");
    const menu = await docs.locator("#docs-demo-speed .fl-selectbox__popover").boundingBox();
    assert.ok(menu.x >= -1 && menu.y >= -1);
    assert.ok(menu.x + menu.width <= 391);
    assert.ok(menu.y + menu.height <= 801);
    const fit = await docs.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    assert.equal(fit, true);
    const playBox = await docs.locator("#docs-demo-play").boundingBox();
    assert.ok(playBox.height >= 36 && playBox.width >= 36);

    assert.equal(await editor.locator("#document").inputValue(), draft);
    assert.equal(await editor.locator("#play").getAttribute("aria-pressed"), pressed);
    assert.equal(await storageSnapshot(), stored);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("руководство называет пункты меню Сохранить и Загрузить", () => {
  const text = JSON.stringify(docArticles());
  assert.doesNotMatch(text, /Скачать копию/);
  assert.doesNotMatch(text, /Загрузить копию/);
  assert.match(text, /«Сохранить»/);
  assert.match(text, /«Загрузить»/);
});

test("все статьи открываются на широком и узком окне", { timeout: 120_000 }, async () => {
  const articles = docArticles();
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`${origin("")}/pages/docs/index.html`);
    await page.locator("#start").waitFor();
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 800 });
      for (const article of articles) {
        await page.evaluate((slug) => { location.hash = `#${slug}`; }, article.slug);
        await page.locator(`[data-doc-article="${article.slug}"]:not([hidden])`).waitFor();
        assert.equal(await page.locator(`[data-doc-article="${article.slug}"] h1`).textContent(), article.title, article.slug);
        const fit = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
        assert.equal(fit, true, `${article.slug} @ ${width}`);
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => { location.hash = "#simulation"; });
    await page.locator("#simulation-controls").waitFor();
    const toc = await page.locator("[data-doc-toc] a").allTextContents();
    assert.equal(toc.includes("Начальное состояние"), false);
    assert.equal(toc.includes("Запуск, пауза, шаг, назад и сброс"), true);
    await page.evaluate(() => { location.hash = "#simulation-initial"; });
    await page.locator("[data-doc-missing]:not([hidden]) h1").waitFor();
    assert.equal(await page.locator("[data-doc-missing] h1").textContent(), "Раздел не найден");
    assert.equal(await page.locator("h2", { hasText: "Начальное состояние" }).count(), 0);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("пример станции виден сразу по ссылке и после перехода", { timeout: 60_000 }, async () => {
  async function sampleHeight(page) {
    const area = page.locator("[data-doc-article='event-entity-station'] pre code");
    await area.waitFor();
    return area.evaluate((node) => {
      const lines = node.textContent.split("\n").length;
      return { height: node.getBoundingClientRect().height, lines, scroll: node.scrollHeight };
    });
  }
  const direct = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await direct.newPage();
  try {
    await page.goto(`${origin("")}/pages/docs/#event-entity-station`);
    await page.locator("[data-doc-article='event-entity-station']:not([hidden])").waitFor();
    const first = await sampleHeight(page);
    assert.ok(first.lines > 8, String(first.lines));
    assert.ok(first.height > 120, `прямая ссылка ${first.height}`);
    await page.evaluate(() => { location.hash = "#quick-start"; });
    await page.locator("[data-doc-article='quick-start']:not([hidden])").waitFor();
    await page.evaluate(() => { location.hash = "#event-entity-station"; });
    await page.locator("[data-doc-article='event-entity-station']:not([hidden])").waitFor();
    const linked = await sampleHeight(page);
    assert.ok(Math.abs(linked.height - first.height) <= 2, `переход ${linked.height} ${first.height}`);
    await page.goBack();
    await page.locator("[data-doc-article='quick-start']:not([hidden])").waitFor();
    const quick = await page.locator("[data-doc-article='quick-start'] pre code").first().evaluate((node) => node.getBoundingClientRect().height);
    assert.ok(quick > 80, `быстрый старт ${quick}`);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => { location.hash = "#event-entity-station"; });
    await page.locator("[data-doc-article='event-entity-station']:not([hidden])").waitFor();
    const wide = await sampleHeight(page);
    assert.ok(wide.height > 120, `широкий ${wide.height}`);
    const source = await page.locator("[data-doc-article='event-entity-station'] pre code").textContent();
    const copy = page.locator("#event-entity-station").locator("xpath=following::*[@data-doc-copy][1]");
    await copy.click();
    await page.waitForFunction(() => {
      const button = document.querySelector("#event-entity-station")?.parentElement?.querySelector("[data-doc-copy]");
      return button?.closest("[data-doc-code]")?.querySelector("[data-doc-copy-status]")?.textContent === "Код скопирован";
    });
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), source);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Разделы" }).click();
    const body = page.locator("[data-doc-dialog-body]");
    await body.evaluate((node) => { node.scrollTop = node.scrollHeight; });
    const close = await page.locator("[data-doc-close]").boundingBox();
    assert.ok(close.y >= 0 && close.y + close.height <= 844);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open !== true);
    assert.equal(await page.evaluate(() => document.activeElement === document.querySelector("[data-doc-menu]")), true);
  } finally {
    await direct.close();
  }
});

test("оглавление и старые адреса станции открывают событийный сценарий", { timeout: 60_000 }, async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${origin("")}/pages/docs/index.html#start`);
    await page.locator("#start").waitFor();
    const titles = await page.locator("[data-doc-tree] a").allTextContents();
    assert.deepEqual(titles.filter((title) => /станц|поезд/i.test(title)), ["Станция", "Поезд"]);
    assert.ok(titles.includes("Лампа") && titles.includes("Хранилище"));
    for (const [from, to] of [
      ["trains", "event-entity-station"],
      ["trains-example", "event-entity-station"],
      ["trains-limits", "event-entity-limits"],
      ["lamp-condition", "event-entity-lamp"],
      ["storage-example", "event-entity-storage"],
    ]) {
      await page.goto(`${origin("")}/pages/docs/index.html#${from}`);
      await page.locator(`#${to}`).waitFor();
      await page.waitForFunction((hash) => location.hash === hash, `#${to}`);
    }

    for (const [id, source] of [["event-entity-station", STATION_SOURCE], ["event-entity-train", TRAIN_SOURCE]]) {
      await page.goto(`${origin("")}/pages/docs/index.html#${id}`);
      const article = page.locator(`[data-doc-article="${id}"]:not([hidden])`);
      await article.waitFor();
      assert.equal(await article.locator("pre code").textContent(), source);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
      await article.locator("[data-doc-copy]").click();
      await article.locator("[data-doc-copy-status]", { hasText: "Код скопирован" }).waitFor();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), source);
    }
    const published = await page.evaluate(() => `${document.body.innerText}\n${[...document.querySelectorAll("[data-doc-code] pre code")].map((node) => node.textContent).join("\n")}`);
    assert.equal(published.includes("new Station("), false);
    assert.equal(published.includes("new Train("), false);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

async function openMenuLink(page, name) {
  await page.waitForFunction(() => document.querySelector("[data-topbar-menu]")?.dataset.menuReady === "true");
  await page.locator("[data-topbar-menu] summary").click();
  await page.waitForFunction(() => document.querySelector("[data-topbar-menu]")?.open === true);
  const link = page.locator("[data-topbar-menu]").getByRole("link", { name });
  if (name === "Документация") {
    await followEditorLink(page, link);
    return;
  }
  await link.click();
}

test("возврат из редактора открывает то же место, перезагрузка его сбрасывает", { timeout: 120_000 }, async () => {
  const { context, page, errors } = await openPage("", "/pages/docs/index.html#decider-fixed");
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const heading = page.locator("#decider-fixed");
    await heading.waitFor();
    await page.waitForFunction(() => {
      const area = document.querySelector("[data-doc-article='decider'] pre code");
      return area && area.getBoundingClientRect().height > 40;
    });
    const marks = await page.evaluate(() => {
      document.querySelector("#decider-fixed").scrollIntoView({ block: "start" });
      const atHeading = window.scrollY;
      window.scrollBy(0, 420);
      return {
        atHeading,
        y: window.scrollY,
        top: document.querySelector("#decider-fixed").getBoundingClientRect().top,
      };
    });
    assert.ok(marks.y > marks.atHeading + 200, `${marks.y} после ${marks.atHeading}`);

    await openMenuLink(page, "В редактор");
    await page.locator("#play").waitFor();
    await openMenuLink(page, "Документация");
    await page.locator("[data-doc-article='decider']:not([hidden])").waitFor();
    await page.waitForFunction((y) => Math.abs(window.scrollY - y) <= 16, marks.y);
    await page.evaluate(() => new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    }));
    const back = await page.evaluate(() => ({
      hash: location.hash,
      y: window.scrollY,
      top: document.querySelector("#decider-fixed").getBoundingClientRect().top,
    }));
    assert.equal(back.hash, "#decider-fixed");
    assert.ok(Math.abs(back.y - marks.y) <= 16, `возврат ${back.y}, было ${marks.y}`);
    assert.ok(Math.abs(back.top - marks.top) <= 16, `заголовок ${back.top}, было ${marks.top}`);

    await page.reload();
    await heading.waitFor();
    await page.evaluate(() => new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    }));
    const reloaded = await page.evaluate(() => ({
      hash: location.hash,
      y: window.scrollY,
      top: document.querySelector("#decider-fixed").getBoundingClientRect().top,
    }));
    assert.equal(reloaded.hash, "#decider-fixed");
    assert.ok(Math.abs(reloaded.y - marks.atHeading) <= 32, `перезагрузка ${reloaded.y}, якорь ${marks.atHeading}`);
    assert.ok(reloaded.y < marks.y - 100, `перезагрузка сохранила смещение ${reloaded.y}`);

    await openMenuLink(page, "В редактор");
    await page.locator("#play").waitFor();
    await page.reload();
    await page.locator("#play").waitFor();
    await openMenuLink(page, "Документация");
    await page.locator("#start").waitFor();
    assert.equal(new URL(page.url()).hash, "");
    assert.equal(await page.locator("h1").first().textContent(), "Что делает f logic");
    assert.equal(await page.locator("[data-doc-article='decider']:not([hidden])").count(), 0);
    const top = await page.evaluate(() => window.scrollY);
    assert.ok(top < 40, `после перезагрузки редактора ${top}`);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("длинный листинг прокручивается со статьёй и выделяется до конца строки", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    hasTouch: true,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const phase = () => page.locator("[data-doc-code]", { hasText: "фазы тика 10" }).locator("pre");
  const stations = () => page.locator("[data-doc-code]", { hasText: "выбор станции" }).locator("pre");

  async function listingBox(locator) {
    return locator.evaluate((node) => ({
      overflow: getComputedStyle(node).overflow,
      parent: getComputedStyle(node.parentElement).overflow,
      horizontal: node.scrollWidth - node.clientWidth,
      vertical: node.scrollHeight - node.clientHeight,
      top: node.scrollTop,
      left: node.scrollLeft,
      parentTop: node.parentElement.scrollTop,
    }));
  }

  try {
    await page.goto(`${origin("")}/pages/docs/index.html#event`);
    await page.locator("#event").waitFor();
    const groups = await page.locator("[data-doc-tree] summary").allTextContents();
    assert.equal(groups.filter((title) => title === "Устройства, события и готовые сущности").length, 1);
    for (const slug of ["event-entity-station", "event-entity-train", "storage", "lamp"]) {
      await page.locator(`[data-doc-tree] a[data-doc-target="${slug}"]`).click();
      await page.locator(`[data-doc-article="${slug}"]:not([hidden]) h1`).waitFor();
    }
    await page.locator("[data-doc-tree] a[data-doc-target='event']").click();
    await page.locator("#event-phases").waitFor();

    const pre = phase();
    await pre.waitFor();
    const button = page.locator("[data-doc-code]", { hasText: "фазы тика 10" }).locator("[data-doc-copy]");
    await button.focus();
    await page.keyboard.press("Tab");
    assert.equal(await pre.evaluate((node) => document.activeElement === node), true);
    const reading = await pre.evaluate((node) => {
      const code = node.querySelector("code");
      const source = code.dataset.docSource;
      const place = (index) => {
        const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
        let cursor = 0;
        while (walker.nextNode()) {
          const value = walker.currentNode.nodeValue;
          if (cursor + value.length > index) return { node: walker.currentNode, offset: index - cursor };
          cursor += value.length;
        }
        return null;
      };
      const line = source.split("\n").find((item) => item.includes("signal_A"));
      const start = source.indexOf(line);
      const end = start + line.length;
      const from = place(start);
      const to = place(end);
      const range = document.createRange();
      range.setStart(from.node, from.offset);
      range.setEnd(to.node, to.offset);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      const selectedLine = selection.toString();
      const glyphRange = document.createRange();
      const glyphAt = place(end - 1);
      glyphRange.setStart(glyphAt.node, glyphAt.offset);
      glyphRange.setEnd(to.node, to.offset);
      const glyph = glyphRange.getBoundingClientRect();
      const boxes = [...selection.getRangeAt(0).getClientRects()];
      const last = boxes.at(-1);
      const host = node.getBoundingClientRect();
      const hit = document.elementFromPoint(glyph.left + Math.min(2, glyph.width / 2), glyph.top + glyph.height / 2);
      const blockStart = source.indexOf("main()");
      const marker = "signal_C, 7);";
      const blockEnd = source.indexOf(marker) + marker.length;
      const blockFrom = place(blockStart);
      const blockTo = place(blockEnd);
      const block = document.createRange();
      block.setStart(blockFrom.node, blockFrom.offset);
      block.setEnd(blockTo.node, blockTo.offset);
      selection.removeAllRanges();
      selection.addRange(block);
      const multiline = selection.toString();
      const caption = node.parentElement.querySelector("figcaption span");
      const edge = document.createRange();
      edge.setStart(caption.firstChild, 0);
      const head = place(4);
      edge.setEnd(head.node, head.offset);
      selection.removeAllRanges();
      selection.addRange(edge);
      return {
        source,
        text: code.textContent,
        line,
        selectedLine,
        glyph: { left: glyph.left, right: glyph.right, top: glyph.top, bottom: glyph.bottom, width: glyph.width },
        last: { left: last.left, right: last.right, top: last.top, bottom: last.bottom },
        host: { left: host.left, right: host.right, top: host.top, bottom: host.bottom },
        hitInside: node.contains(hit),
        multiline,
        edge: selection.toString(),
        caption: caption.textContent,
      };
    });
    assert.equal(reading.text, PHASE_SOURCE);
    assert.equal(reading.source, PHASE_SOURCE);
    assert.equal(reading.selectedLine, reading.line);
    assert.match(reading.line, /Network\.green_1\.set\(Signal\.Signals\.signal_A, 1\);$/);
    assert.ok(reading.glyph.width > 0, JSON.stringify(reading.glyph));
    assert.ok(reading.glyph.left >= reading.host.left - 1 && reading.glyph.right <= reading.host.right + 1, JSON.stringify(reading));
    assert.ok(Math.abs(reading.last.right - reading.glyph.right) <= 2, JSON.stringify(reading));
    assert.ok(Math.abs(reading.last.top - reading.glyph.top) <= 2, JSON.stringify(reading));
    assert.equal(reading.hitInside, true);
    assert.match(reading.multiline, /main\(\) \{\n\t\tthis\.b = Network\.green_1\.get\(Signal\.Signals\.signal_B\);/);
    assert.match(reading.multiline, /signal_C, 7\);$/);
    assert.ok(reading.edge.startsWith(reading.caption), reading.edge);
    assert.ok(reading.edge.includes("Feed"), reading.edge);
    await button.click();
    await page.locator("[data-doc-code]", { hasText: "фазы тика 10" }).locator("[data-doc-copy-status]", { hasText: "Код скопирован" }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), PHASE_SOURCE);

    async function wheelOver(locator) {
      await locator.scrollIntoViewIfNeeded();
      const box = await locator.boundingBox();
      await page.mouse.move(box.x + 24, box.y + Math.min(36, box.height / 2));
      const before = await page.evaluate(() => window.scrollY);
      await page.mouse.wheel(0, 320);
      await page.waitForFunction((y) => window.scrollY > y + 40, before);
      const metrics = await listingBox(locator);
      assert.equal(metrics.overflow, "visible");
      assert.equal(metrics.parent, "visible");
      assert.ok(metrics.horizontal <= 1 && metrics.vertical <= 1, JSON.stringify(metrics));
      assert.equal(metrics.top, 0);
      assert.equal(metrics.left, 0);
      assert.equal(metrics.parentTop, 0);
    }
    await wheelOver(pre);
    await wheelOver(stations());

    await stations().scrollIntoViewIfNeeded();
    const touchBox = await stations().boundingBox();
    const touchY = await page.evaluate(() => window.scrollY);
    const client = await page.context().newCDPSession(page);
    const x = Math.round(touchBox.x + 30);
    const y = Math.round(touchBox.y + Math.min(48, touchBox.height / 2));
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
    for (const step of [40, 90, 150]) {
      await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - step, id: 1 }] });
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await client.detach();
    await page.waitForFunction((y) => window.scrollY > y + 20, touchY);
    const touched = await listingBox(stations());
    assert.equal(touched.top, 0);
    assert.equal(touched.parentTop, 0);

    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 800 });
      await page.evaluate(() => document.documentElement.style.setProperty("--fl-code-size", "18px"));
      await page.evaluate(() => { location.hash = "#event-two-stations"; });
      await page.locator("#event-two-stations").waitFor();
      const narrow = await listingBox(stations());
      assert.equal(narrow.overflow, "visible", String(width));
      assert.ok(narrow.horizontal <= 1 && narrow.vertical <= 1, `${width} ${JSON.stringify(narrow)}`);
      const fit = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      assert.equal(fit, true, String(width));
      const font = await stations().locator("code").evaluate((node) => getComputedStyle(node).fontSize);
      assert.equal(font, "18px", String(width));
    }
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});
