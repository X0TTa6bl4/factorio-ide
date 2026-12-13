/** Меню шапки: документация, очистка черновика, клавиатура и узкая ширина. */

import assert from "node:assert/strict";
import test from "node:test";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { CONFIGURATION_EXAMPLE } from "../../src/config-editor.js";
import { draftStorageKey } from "../../src/draft-store.js";
import { cancelAppDialog, confirmAppDialog, followEditorLink, waitAppDialog } from "./app-dialog-helpers.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const SHOTS = ".cursor/tasks/_archive/0004-epic-_-ui-minimization-round/0012-task-_-topbar-overflow-menu/media";
const PAGES = [
  ["/", "/pages/docs/index.html"],
  ["/pages/configure/", "/pages/docs/index.html"],
  ["/pages/event/", "/pages/docs/index.html"],
  ["/pages/debugger/", "/pages/docs/index.html"],
  ["/pages/circuit/", "/pages/docs/index.html"],
  ["/pages/networks/", "/pages/docs/index.html"],
  ["/pages/project/", "/pages/docs/index.html"],
  ["/pages/examples/", "/pages/docs/index.html"],
  ["/pages/docs/", "/pages/docs/index.html"],
];

let server;
let browser;
let port;

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  await mkdir(SHOTS, { recursive: true });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

function origin(prefix) {
  return `http://127.0.0.1:${port}${prefix}`;
}

async function openPage(prefix, pathname, viewport = { width: 1280, height: 800 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin(prefix)}${pathname}`);
  await page.locator("[data-topbar-menu]").waitFor();
  return { context, page, errors };
}

async function openMenu(page) {
  const menu = page.locator("[data-topbar-menu] summary");
  await menu.click();
  await page.waitForFunction(() => {
    const root = document.querySelector("[data-topbar-menu]");
    const panel = root?.querySelector(".fl-menu__drawer");
    if (!root?.open || !panel) return false;
    const box = panel.getBoundingClientRect();
    return box.width > 0 && box.x >= -1 && box.right <= window.innerWidth + 1;
  });
  return menu;
}

test("на девяти адресах одно меню и относительная ссылка", { timeout: 180_000 }, async () => {
  for (const prefix of ["", "/factorio-ide"]) {
    for (const [pathname, docsPath] of PAGES) {
      const { context, page, errors } = await openPage(prefix, pathname);
      try {
        assert.equal(await page.locator(".fl-topbar__docs").count(), 0, pathname);
        assert.equal(await page.locator("#new-draft").count(), 0, pathname);
        assert.equal(await page.getByRole("button", { name: "Новый черновик" }).count(), 0, pathname);
        assert.equal(await page.getByRole("button", { name: "Меню" }).count(), 1, pathname);
        assert.equal(await page.locator("[data-topbar-menu] [data-select]").count(), 0, pathname);
        const resolved = await page.locator("[data-topbar-menu] a").evaluate((node) => new URL(node.getAttribute("href"), location.href).pathname);
        const docsPage = pathname === "/pages/docs/";
        assert.equal(resolved, docsPage ? `${prefix}/index.html` : `${prefix}${docsPath}`, pathname);
        await openMenu(page);
        if (docsPage) {
          assert.equal(await page.locator("[data-topbar-menu]").getByRole("link", { name: "В редактор" }).count(), 1, pathname);
          assert.equal(await page.locator("[data-topbar-menu]").getByRole("link", { name: "Документация" }).count(), 0, pathname);
          assert.equal(await page.getByRole("button", { name: "Очистить проект" }).count(), 0, pathname);
        } else {
          const menuRoot = page.locator("[data-topbar-menu]");
          assert.equal(await page.getByRole("link", { name: "Документация" }).count(), 1, pathname);
          assert.equal(await menuRoot.getByRole("button", { name: "Сохранить" }).count(), 1, pathname);
          assert.equal(await menuRoot.getByRole("button", { name: "Загрузить" }).count(), 1, pathname);
          assert.equal(await menuRoot.getByRole("button", { name: "Очистить проект" }).count(), 1, pathname);
        }
        const iconHidden = await page.locator("[data-topbar-menu] summary svg").getAttribute("aria-hidden");
        assert.equal(iconHidden, "true", pathname);
        assert.equal(errors.length, 0, errors.join("\n"));
      } finally {
        await context.close();
      }
    }
  }
});

test("клавиатура, клик снаружи, resize и меню на узкой ширине", { timeout: 120_000 }, async () => {
  const { context, page, errors } = await openPage("", "/", { width: 1440, height: 900 });
  try {
    await page.waitForFunction(() => document.querySelector("#document"));
    const summary = page.locator("[data-topbar-menu] summary");
    await summary.focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => {
      const menu = document.querySelector("[data-topbar-menu]");
      return menu?.open === true && document.activeElement?.classList.contains("fl-menu__drawer");
    });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("[data-topbar-menu]")?.open !== true);
    assert.equal(await summary.evaluate((node) => document.activeElement === node), true);

    await openMenu(page);
    await page.mouse.click(24, 220);
    await page.waitForFunction(() => document.querySelector("[data-topbar-menu]")?.open !== true);

    await summary.focus();
    await page.setViewportSize({ width: 390, height: 700 });
    assert.equal(await summary.evaluate((node) => document.activeElement === node), true);
    const summaryBox = await summary.boundingBox();
    assert.ok(summaryBox.width >= 24 && summaryBox.height >= 24);
    assert.ok(summaryBox.x >= -1 && summaryBox.x + summaryBox.width <= 391);

    for (const [width, height, name] of [[320, 700, "menu-320.png"], [390, 800, "menu-390.png"], [1440, 900, "menu-1440.png"]]) {
      await page.setViewportSize({ width, height });
      await openMenu(page);
      const box = await page.locator("[data-topbar-menu] .fl-menu__items").boundingBox();
      assert.ok(box.x >= -1, name);
      assert.ok(box.y >= -1, name);
      assert.ok(box.x + box.width <= width + 1, name);
      assert.ok(box.y + box.height <= height + 1, name);
      await page.screenshot({ path: `${SHOTS}/${name}`, fullPage: false });
      await page.keyboard.press("Escape");
    }
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("касание открывает и закрывает меню", { timeout: 60_000 }, async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 800 },
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`${origin("")}/pages/docs/`);
    await page.locator("#start").waitFor();
    await page.locator("[data-topbar-menu] summary").tap();
    await page.waitForFunction(() => document.querySelector("[data-topbar-menu]")?.open === true);
    await page.touchscreen.tap(24, 640);
    await page.locator("#start").waitFor();
    await page.waitForFunction(() => document.querySelector("[data-topbar-menu]")?.open !== true);
    const editorLink = page.locator("[data-topbar-menu] a");
    assert.equal((await editorLink.textContent()).trim(), "В редактор");
    assert.equal(await editorLink.getAttribute("aria-current"), null);
    assert.equal(await page.locator("[data-clear-project]").count(), 0);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("отмена сохраняет черновик, настройки, историю и прогон", { timeout: 120_000 }, async () => {
  const { context, page, errors } = await openPage("", "/");
  try {
    await page.waitForFunction(() => document.querySelector("#play") && !document.querySelector("#play").disabled);
    await page.locator("#play").click();
    await page.waitForFunction(() => Number(document.querySelector("#tick-value")?.textContent) >= 1);
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector("#play")?.getAttribute("aria-pressed") === "false");
    const tick = await page.locator("#tick-value").textContent();
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-settings").evaluate((node) => {
      node.open = true;
    });
    await page.locator("#event-state-json").fill('{"kept":1}');
    await page.locator("#event-settings").evaluate((node) => node.close());
    await openMenu(page);
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await cancelAppDialog(page);
    assert.equal(await page.locator("#event-state-json").inputValue(), '{"kept":1}');
    assert.equal(await page.locator("#tick-value").textContent(), tick);
    await page.locator("[data-work-view='code']").click();
    await page.locator("#document").fill("alpha draft");
    await page.waitForFunction(() => document.querySelector("#undo") && !document.querySelector("#undo").disabled);
    await openMenu(page);
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await cancelAppDialog(page);
    assert.equal(await page.locator("#document").inputValue(), "alpha draft");
    await page.locator("#undo").click();
    await page.waitForFunction(() => document.querySelector("#document").value.includes("signal_clock"));
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("подтверждение очищает оба режима, останавливает прогон и не возвращает текст", { timeout: 180_000 }, async () => {
  for (const pathname of ["/", "/pages/configure/", "/factorio-ide/pages/configure/"]) {
    const { context, page, errors } = await openPage("", pathname.startsWith("/factorio-ide") ? "/factorio-ide/pages/configure/" : pathname);
    try {
      await page.waitForFunction(() => document.querySelector("#play") && !document.querySelector("#play").disabled);
      await page.evaluate(() => localStorage.setItem("f-logic.projects.v1", "{\"kept\":1}"));
      await page.locator("[data-work-view='events']").click();
      await page.locator("#step").click();
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
      await page.locator("#event-source").fill("export class Arrival extends EventCombinator {\n  main() { this.state.replaced = true; }\n}\n");
      await page.locator("#event-settings").evaluate((node) => {
        node.open = true;
      });
      await page.locator("#event-settings").evaluate((node) => node.close());
      await page.locator("[data-work-view='code']").click();
      await page.locator("#document").fill("temporary draft");
      await page.waitForFunction(() => document.querySelector("#document").value === "temporary draft");
      await openMenu(page);
      await page.getByRole("button", { name: "Очистить проект" }).click();
      await confirmAppDialog(page);
      await page.waitForFunction(() => document.querySelector("#document").value.includes("signal_clock"));
      assert.equal(await page.locator("#document").inputValue(), CONFIGURATION_EXAMPLE);
      await page.locator("[data-work-view='events']").click();
      assert.match(await page.locator("#event-source").inputValue(), /^Block \{\n  main\(\) \{\n  \}\n\}\n/);
      assert.equal(await page.locator("#event-state-json").inputValue(), "{}");
      assert.equal(await page.locator("#tick-value").textContent(), "—");
      assert.equal(await page.locator("#undo").isDisabled(), true);
      assert.equal(await page.evaluate(() => localStorage.getItem("f-logic.projects.v1")), "{\"kept\":1}");
      assert.equal(await page.evaluate(() => sessionStorage.getItem("f-logic.editor-draft.v1")), null);
      assert.match(await page.evaluate((key) => localStorage.getItem(key), draftStorageKey(pathname)), /signal_clock/);
      await openMenu(page);
      await followEditorLink(page, page.getByRole("link", { name: "Документация" }));
      await page.waitForSelector("h1");
      assert.match(await page.evaluate((key) => localStorage.getItem(key), draftStorageKey(pathname)), /signal_clock/);
      await page.goBack({ waitUntil: "domcontentloaded" });
      await page.waitForSelector("#document", { state: "attached" });
      await page.reload();
      await page.waitForFunction(() => document.querySelector("#document")?.value.includes("signal_clock"));
      assert.equal(await page.locator("#document").inputValue(), CONFIGURATION_EXAMPLE);
      assert.doesNotMatch(await page.locator("#document").inputValue(), /temporary draft/);
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }
});

test("вторичная страница очищает черновик редактора и не свой стенд", { timeout: 120_000 }, async () => {
  const eventPage = await openPage("", "/pages/event/");
  try {
    await eventPage.page.locator("#script-source").fill("local-stand-marker");
    await eventPage.page.evaluate((key) => {
      sessionStorage.setItem("f-logic.editor-draft.v1", "custom-draft-text");
      localStorage.setItem(key, JSON.stringify({
        version: 1,
        revision: 1,
        scheme: "custom-draft-text",
        scenario: {
          source: "workbench-scenario",
          everyTick: true,
          inputChanged: false,
          stateText: "{}",
          timeoutMs: "1000",
        },
      }));
    }, draftStorageKey("/pages/event/"));
    await openMenu(eventPage.page);
    await eventPage.page.getByRole("button", { name: "Очистить проект" }).click();
    await cancelAppDialog(eventPage.page);
    assert.equal(await eventPage.page.evaluate(() => sessionStorage.getItem("f-logic.editor-draft.v1")), "custom-draft-text");
    assert.match(await eventPage.page.evaluate((key) => localStorage.getItem(key), draftStorageKey("/pages/event/")), /custom-draft-text/);
    assert.equal(await eventPage.page.locator("#script-source").inputValue(), "local-stand-marker");
    await openMenu(eventPage.page);
    await eventPage.page.getByRole("button", { name: "Очистить проект" }).click();
    await confirmAppDialog(eventPage.page);
    await eventPage.page.waitForFunction(() => sessionStorage.getItem("f-logic.editor-draft.v1") === null);
    assert.equal(eventPage.page.url().includes("/pages/event/"), true);
    assert.equal(await eventPage.page.locator("#script-source").inputValue(), "local-stand-marker");
    assert.equal(await eventPage.page.evaluate(() => sessionStorage.getItem("f-logic.editor-draft.v1")), null);
    assert.match(await eventPage.page.evaluate((key) => localStorage.getItem(key), draftStorageKey("/pages/event/")), /signal_clock/);
    assert.equal(eventPage.errors.length, 0, eventPage.errors.join("\n"));
  } finally {
    await eventPage.context.close();
  }

  const project = await openPage("", "/pages/project/");
  try {
    await project.page.evaluate(() => {
      localStorage.setItem("f-logic.projects.v1", "{\"named\":1}");
      sessionStorage.setItem("f-logic.editor-draft.v1", "custom-draft-text");
    });
    await openMenu(project.page);
    await project.page.getByRole("button", { name: "Очистить проект" }).click();
    await confirmAppDialog(project.page);
    await project.page.waitForFunction(() => sessionStorage.getItem("f-logic.editor-draft.v1") === null);
    assert.equal(project.page.url().includes("/pages/project/"), true);
    assert.equal(await project.page.evaluate(() => localStorage.getItem("f-logic.projects.v1")), "{\"named\":1}");
    assert.equal(await project.page.evaluate(() => sessionStorage.getItem("f-logic.editor-draft.v1")), null);
    assert.match(await project.page.evaluate((key) => localStorage.getItem(key), draftStorageKey("/pages/project/")), /signal_clock/);
    assert.equal(project.errors.length, 0, project.errors.join("\n"));
  } finally {
    await project.context.close();
  }

  const networks = await openPage("", "/pages/networks/");
  try {
    await networks.page.locator("#document").fill("network-local-text");
    await networks.page.evaluate(() => sessionStorage.setItem("f-logic.editor-draft.v1", "custom-draft-text"));
    await openMenu(networks.page);
    await networks.page.getByRole("button", { name: "Очистить проект" }).click();
    await confirmAppDialog(networks.page);
    await networks.page.waitForFunction(() => sessionStorage.getItem("f-logic.editor-draft.v1") === null);
    assert.equal(await networks.page.locator("#document").inputValue(), "network-local-text");
    assert.equal(await networks.page.evaluate(() => sessionStorage.getItem("f-logic.editor-draft.v1")), null);
    assert.match(await networks.page.evaluate((key) => localStorage.getItem(key), draftStorageKey("/pages/networks/")), /signal_clock/);
    assert.equal(networks.errors.length, 0, networks.errors.join("\n"));
  } finally {
    await networks.context.close();
  }

  const editor = await openPage("", "/");
  try {
    await editor.page.waitForSelector("#document");
    assert.equal(await editor.page.locator("#document").inputValue(), CONFIGURATION_EXAMPLE);
    await editor.page.reload();
    await editor.page.waitForFunction(() => document.querySelector("#document")?.value.includes("signal_clock"));
    assert.doesNotMatch(await editor.page.locator("#document").inputValue(), /custom-draft-text/);
    assert.equal(editor.errors.length, 0, editor.errors.join("\n"));
  } finally {
    await editor.context.close();
  }
});

test("боковая панель не сдвигает кнопку и зависит от экрана", { timeout: 180_000 }, async () => {
  const { context, page, errors } = await openPage("", "/", { width: 1440, height: 900 });
  try {
    await page.waitForSelector("#document");
    const summary = page.locator("[data-topbar-menu] summary");
    assert.equal(await summary.evaluate((node) => Boolean(node.closest(".fl-topbar"))), true);
    assert.notEqual(await page.locator("body > .fl-topbar .fl-brand").evaluate((node) => getComputedStyle(node).display), "none");

    const scheme = await page.locator("#document").inputValue();
    const history = await page.evaluate(() => history.length);
    const href = page.url();
    const before = await summary.boundingBox();
    const toolbar = await page.locator("#toolbar").boundingBox();
    const main = await page.locator("#main").boundingBox();
    await openMenu(page);
    const after = await summary.boundingBox();
    const toolbarAfter = await page.locator("#toolbar").boundingBox();
    const mainAfter = await page.locator("#main").boundingBox();
    for (const [left, right, name] of [[before, after, "кнопка"], [toolbar, toolbarAfter, "пульт"], [main, mainAfter, "содержимое"]]) {
      assert.ok(Math.abs(left.x - right.x) < 1 && Math.abs(left.y - right.y) < 1, name);
      assert.ok(Math.abs(left.width - right.width) < 1 && Math.abs(left.height - right.height) < 1, name);
    }
    assert.equal(await page.locator("#document").inputValue(), scheme);
    assert.equal(await page.evaluate(() => history.length), history);
    assert.equal(page.url(), href);
    assert.equal(await page.locator(".fl-menu__drawer").evaluate((node) => node.tagName), "DIV");
    assert.equal(await page.locator("dialog[open]").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Меню", exact: true }).count(), 1);
    assert.equal(await summary.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    }), true);
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("fl-menu__drawer")), true);
    assert.equal(await page.locator("[data-drawer-close]").count(), 0);
    await page.keyboard.press("Tab");
    const firstItem = page.locator(".fl-menu__drawer .fl-menu__items a, .fl-menu__drawer .fl-menu__items button").first();
    assert.equal(await firstItem.evaluate((node) => document.activeElement === node), true);
    await page.keyboard.press("Shift+Tab");
    assert.equal(await summary.evaluate((node) => document.activeElement === node), true);
    await summary.click();
    await page.waitForFunction(() => document.querySelector("[data-topbar-menu]")?.open !== true);
    assert.equal(await summary.evaluate((node) => document.activeElement === node), true);

    await openMenu(page);
    await page.mouse.click(24, 220);
    await page.waitForFunction(() => {
      const menu = document.querySelector("[data-topbar-menu]");
      return menu?.open !== true && document.activeElement === menu?.querySelector("summary");
    });

    await openMenu(page);
    await page.getByRole("button", { name: "Настройки" }).click();
    await page.waitForFunction(() => document.querySelector("[data-settings-screen]")?.hidden === false);
    assert.equal(await page.locator("[data-topbar-menu]").evaluate((node) => node.open), false);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("[data-settings-screen]")?.hidden !== false && document.activeElement === document.querySelector("[data-topbar-menu] summary"));

    for (const [width, height] of [[390, 800], [844, 390], [932, 430]]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => document.querySelector("[data-topbar-menu] summary")?.closest(".fl-compact-toolbar"));
      const place = await page.evaluate(() => {
        const button = document.querySelector("[data-topbar-menu] summary");
        const header = document.querySelector("body > .fl-topbar");
        const heading = document.querySelector("h1");
        const toolbarBox = document.querySelector("#toolbar").getBoundingClientRect();
        return {
          inToolbar: Boolean(button.closest(".fl-compact-toolbar")),
          inTail: Boolean(button.closest(".fl-compact-toolbar__tail")),
          last: button.closest(".fl-compact-toolbar__tail")?.lastElementChild === button.closest(".fl-compact-toolbar__menu"),
          rightGap: document.querySelector("#toolbar").getBoundingClientRect().right - button.getBoundingClientRect().right,
          side: button.closest("[data-topbar-menu]")?.dataset.drawerSide,
          collapsed: header.classList.contains("fl-topbar--collapsed"),
          brand: getComputedStyle(header.querySelector(".fl-brand")).display,
          heading: heading.textContent,
          headingDisplay: getComputedStyle(heading).display,
          headingHidden: Boolean(heading.closest("[aria-hidden='true']")),
          toolbarTop: toolbarBox.top,
        };
      });
      assert.equal(place.inToolbar, true, `${width}x${height}`);
      assert.equal(place.inTail, true, `${width}x${height}`);
      assert.equal(place.last, true, `${width}x${height}`);
      assert.equal(place.side, "right", `${width}x${height}`);
      assert.ok(place.rightGap >= 0 && place.rightGap <= 12, `${width}x${height} ${place.rightGap}`);
      assert.equal(place.collapsed, true, `${width}x${height}`);
      assert.equal(place.brand, "none", `${width}x${height}`);
      assert.equal(place.heading, "Редактор", `${width}x${height}`);
      assert.notEqual(place.headingDisplay, "none", `${width}x${height}`);
      assert.equal(place.headingHidden, false, `${width}x${height}`);
      assert.ok(place.toolbarTop < 30, `${width}x${height} ${place.toolbarTop}`);
      const parked = await summary.boundingBox();
      await openMenu(page);
      const moved = await summary.boundingBox();
      assert.ok(Math.abs(parked.x - moved.x) < 1 && Math.abs(parked.y - moved.y) < 1, `${width}x${height}`);
      assert.equal(await page.locator("#document").inputValue(), scheme);
      await page.keyboard.press("Escape");
    }

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 800 });
    await openMenu(page);
    assert.equal(await page.locator(".fl-menu__drawer").evaluate((node) => getComputedStyle(node).transitionDuration), "0s");
    await page.keyboard.press("Escape");
    await page.emulateMedia({ reducedMotion: "no-preference" });

    await page.locator("#document").focus();
    await page.setViewportSize({ width: 390, height: 420 });
    const keyboardBox = await summary.boundingBox();
    assert.ok(keyboardBox.y + keyboardBox.height <= 421);
    await openMenu(page);
    const keyboardOpen = await summary.boundingBox();
    assert.ok(Math.abs(keyboardOpen.x - keyboardBox.x) < 1 && Math.abs(keyboardOpen.y - keyboardBox.y) < 1);
    const panel = await page.locator(".fl-menu__drawer").boundingBox();
    assert.ok(panel.y >= -1 && panel.y + panel.height <= 421);
    await page.keyboard.press("Escape");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }

  for (const [pathname, heading] of [["/pages/docs/", ""], ["/pages/examples/", "Примеры"], ["/pages/project/", "Схема"]]) {
    const opened = await openPage("", pathname, { width: 390, height: 800 });
    try {
      const place = await opened.page.evaluate(() => {
        const button = document.querySelector("[data-topbar-menu] summary");
        const brand = document.querySelector("body .fl-topbar .fl-brand");
        return {
          inHeader: Boolean(button.closest(".fl-topbar")),
          inToolbar: Boolean(button.closest(".fl-compact-toolbar")),
          brand: getComputedStyle(brand).display,
        };
      });
      assert.equal(place.inHeader, true, pathname);
      assert.equal(place.inToolbar, false, pathname);
      assert.notEqual(place.brand, "none", pathname);
      if (heading) assert.equal(await opened.page.getByRole("heading", { name: heading }).count(), 1);
      assert.equal(opened.errors.length, 0, opened.errors.join("\n"));
    } finally {
      await opened.context.close();
    }
  }

  const event = await openPage("", "/pages/event/", { width: 390, height: 800 });
  try {
    await event.page.locator("#open-editor").waitFor();
    const place = await event.page.evaluate(() => {
      const button = document.querySelector("[data-topbar-menu] summary");
      const heading = document.querySelector("h1");
      return {
        inToolbar: Boolean(button.closest(".fl-compact-toolbar")),
        brand: getComputedStyle(document.querySelector(".fl-brand")).display,
        heading: heading.textContent,
        headingBox: heading.getBoundingClientRect().height,
        link: document.querySelector("#open-editor").getBoundingClientRect().height,
      };
    });
    assert.equal(place.inToolbar, true);
    assert.equal(place.brand, "none");
    assert.equal(place.heading, "Сценарий");
    assert.ok(place.headingBox > 8);
    assert.ok(place.link > 8);
    assert.equal(event.errors.length, 0, event.errors.join("\n"));
  } finally {
    await event.context.close();
  }

  const prefixed = await openPage("/factorio-ide", "/", { width: 390, height: 800 });
  try {
    assert.equal(await prefixed.page.locator("[data-topbar-menu] summary").evaluate((node) => Boolean(node.closest(".fl-compact-toolbar"))), true);
    assert.equal(prefixed.errors.length, 0, prefixed.errors.join("\n"));
  } finally {
    await prefixed.context.close();
  }
});

test("сбой записи хранилища не показывает успешную очистку", { timeout: 60_000 }, async () => {
  const { context, page, errors } = await openPage("", "/pages/configure/");
  try {
    await page.waitForSelector("#document");
    await page.locator("#document").fill("temporary draft");
    await page.waitForFunction((key) => localStorage.getItem(key)?.includes("temporary draft"), draftStorageKey("/pages/configure/"));
    await page.evaluate(() => {
      localStorage.setItem = () => {
        throw new DOMException("quota", "QuotaExceededError");
      };
    });
    await openMenu(page);
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await waitAppDialog(page);
    assert.match(await page.locator("#app-confirm-text").textContent(), /Очистить рабочий черновик/);
    await confirmAppDialog(page);
    await page.locator("[data-draft-note]").waitFor({ state: "visible" });
    assert.match(await page.locator("[data-draft-note]").textContent(), /Не удалось записать черновик|Сведения о проекте не записаны/);
    assert.equal(await page.locator("#document").inputValue(), "temporary draft");
    assert.match(await page.evaluate((key) => localStorage.getItem(key), draftStorageKey("/pages/configure/")), /temporary draft/);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

const DRAWER_HEADERS = [
  ["/", "редактор"],
  ["/pages/docs/", "документация"],
  ["/pages/event/", "стенд"],
  ["/ui/compact.html", "компактный образец"],
  ["/ui/docs.html", "образец документации"],
];

async function readyMenu(page) {
  await page.waitForFunction(() => document.querySelector("[data-topbar-menu]")?.dataset.menuReady === "true");
}

async function drawerMetrics(page) {
  return page.evaluate(() => {
    const drawer = document.querySelector(".fl-menu__drawer");
    const title = drawer.querySelector(".fl-menu__drawer-head strong");
    const head = drawer.querySelector(".fl-menu__drawer-head");
    const items = [...drawer.querySelectorAll(".fl-menu__items a[href], .fl-menu__items button:not([disabled])")];
    const last = items.at(-1);
    last.focus();
    const lastBox = last.getBoundingClientRect();
    const drawerBox = drawer.getBoundingClientRect();
    const drawerStyle = getComputedStyle(drawer);
    return {
      close: document.querySelectorAll("[data-drawer-close]").length,
      title: title.textContent,
      lineHeight: getComputedStyle(title).lineHeight,
      marginBottom: getComputedStyle(head).marginBottom,
      paddingTop: drawerStyle.paddingTop,
      reserve: Math.max(parseFloat(drawerStyle.paddingLeft), parseFloat(drawerStyle.paddingRight)),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      lastInside: lastBox.top >= drawerBox.top - 1
        && lastBox.bottom <= drawerBox.bottom + 1
        && lastBox.right <= window.innerWidth + 1,
    };
  });
}

test("меню без крестика закрывается с каждой шапки", { timeout: 180_000 }, async () => {
  for (const [pathname, name] of DRAWER_HEADERS) {
    const opened = await openPage("", pathname, { width: 1440, height: 900 });
    try {
      await readyMenu(opened.page);
      for (const [width, height] of [[1440, 900], [320, 700]]) {
        await opened.page.setViewportSize({ width, height });
        await openMenu(opened.page);
        const metrics = await drawerMetrics(opened.page);
        assert.equal(metrics.close, 0, `${name} ${width}`);
        assert.equal(metrics.title, "Меню", name);
        assert.equal(metrics.lineHeight, "20px", name);
        assert.equal(metrics.marginBottom, "8px", name);
        assert.equal(metrics.paddingTop, "12px", name);
        assert.equal(metrics.reserve, 64, `${name} ${width}`);
        assert.equal(metrics.overflow, false, `${name} ${width}`);
        assert.equal(metrics.lastInside, true, `${name} ${width}`);
        await opened.page.keyboard.press("Escape");
        await opened.page.waitForFunction(() => {
          const menu = document.querySelector("[data-topbar-menu]");
          return menu?.open !== true && document.activeElement === menu.querySelector("summary");
        });
      }
      assert.equal(opened.errors.length, 0, opened.errors.join("\n"));
    } finally {
      await opened.context.close();
    }
  }

  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    for (const [pathname, name] of DRAWER_HEADERS) {
      await page.goto(`${origin("")}${pathname}`);
      await readyMenu(page);
      const summary = page.locator("[data-topbar-menu] summary");
      await summary.tap();
      await page.waitForFunction(() => document.querySelector("[data-topbar-menu]")?.open === true);
      assert.equal(await page.locator("[data-drawer-close]").count(), 0, name);
      await summary.tap();
      await page.waitForFunction(() => {
        const menu = document.querySelector("[data-topbar-menu]");
        return menu?.open !== true && document.activeElement === menu.querySelector("summary");
      });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      assert.equal(overflow, false, name);
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
