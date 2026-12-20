/** Отказ геттера Storage не оставляет страницу пустой. getItem и setItem проверяются отдельно. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { cancelAppDialog } from "./app-dialog-helpers.mjs";
import { draftStorageKey, migrationStorageKey } from "../../src/draft-store.js";
import { layoutStorageKey } from "../../pages/configure/panel-state.js";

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

function track(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

async function open(context, pathname, ready) {
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(url(pathname));
  await page.locator(ready).waitFor();
  return { page, errors };
}

async function blockGetters(context, names) {
  await context.addInitScript((blocked) => {
    const fail = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    for (const name of blocked) {
      Object.defineProperty(window, name, { configurable: true, get: fail });
    }
  }, names);
}

test("SecurityError геттеров оставляет редактор, шаг, отмену и копию", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
  });
  try {
    await blockGetters(context, ["localStorage", "sessionStorage"]);
    const root = await open(context, "/", "#document");
    assert.match(await root.page.locator("#document").inputValue(), /signal_clock/);
    assert.match(await root.page.locator("[data-draft-note]").innerText(), /Локальное хранилище недоступно/);
    assert.doesNotMatch(await root.page.locator("[data-draft-note]").innerText(), /сохран/);
    await root.page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
      && document.querySelector("#play")?.disabled === false);
    await root.page.locator("#step").click();
    await root.page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    await root.page.locator("#step").click();
    await root.page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");

    const original = await root.page.locator("#document").inputValue();
    const typed = `${original}\n// memory-only`;
    await root.page.locator("#document").fill(typed);
    await root.page.waitForFunction(() => document.querySelector("#undo")?.disabled === false);
    await root.page.locator("#undo").click();
    assert.equal(await root.page.locator("#document").inputValue(), original);
    await root.page.locator("#redo").click();
    assert.equal(await root.page.locator("#document").inputValue(), typed);
    assert.match(await root.page.locator("[data-draft-note]").innerText(), /не записан/);
    assert.doesNotMatch(await root.page.locator("[data-draft-note]").innerText(), /переполнено/);

    await root.page.locator("[data-topbar-menu] summary").click();
    const [download] = await Promise.all([
      root.page.waitForEvent("download"),
      root.page.getByRole("button", { name: "Сохранить" }).click(),
    ]);
    const file = JSON.parse(readFileSync(await download.path(), "utf8"));
    assert.equal(file.scheme, typed);
    assert.equal(file.format, "f-logic-draft");
    assert.match(await root.page.locator("[data-draft-note]").innerText(), /недоступно/);

    await root.page.locator("[data-topbar-menu] summary").click();
    await root.page.getByRole("button", { name: "Настройки" }).click();
    await root.page.locator("[data-settings-screen]").waitFor();
    await root.page.locator("input[name='code-font'][value='16']").check();
    await root.page.waitForFunction(() => document.querySelector("[data-settings-notice]")?.textContent?.includes("недоступно"));
    assert.equal(await root.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--fl-code-size").trim()), "16px");
    assert.match(await root.page.locator("[data-draft-note]").innerText(), /не записан/);
    await root.page.locator("[data-settings-back]").click();
    await root.page.waitForFunction(() => document.querySelector("[data-settings-screen]")?.hidden !== false);

    await root.page.locator("[data-topbar-menu] summary").click();
    const docsLeave = cancelAppDialog(root.page);
    await root.page.getByRole("link", { name: "Документация" }).click({ noWaitAfter: true });
    await docsLeave;
    assert.match(root.page.url(), /\/$/);
    assert.equal(await root.page.locator("#document").inputValue(), typed);

    const unload = new Promise((resolve) => {
      root.page.once("dialog", async (dialog) => {
        const info = { type: dialog.type(), message: dialog.message() };
        await dialog.dismiss();
        resolve(info);
      });
    });
    const reloaded = root.page.reload({ timeout: 4000 }).then(() => "left", () => "stayed");
    const seen = await unload;
    assert.equal(seen.type, "beforeunload");
    assert.equal(await reloaded, "stayed");
    assert.equal(await root.page.locator("#document").inputValue(), typed);
    assert.equal(root.errors.length, 0, root.errors.join("\n"));

    const eventWhileEditorOpen = await open(context, "/pages/event/", "#script-source");
    assert.match(await eventWhileEditorOpen.page.locator("[data-draft-note]").innerText(), /недоступно/);
    await eventWhileEditorOpen.page.locator("#check").click();
    await eventWhileEditorOpen.page.waitForFunction(() => document.querySelector("#run-status")?.dataset.status === "ready"
      && document.querySelector("#step")?.disabled === false);
    await eventWhileEditorOpen.page.locator("#step").click();
    await eventWhileEditorOpen.page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    assert.equal(eventWhileEditorOpen.errors.length, 0, eventWhileEditorOpen.errors.join("\n"));
    await eventWhileEditorOpen.page.close();

    const nested = await open(context, "/factorio-ide/", "#document");
    assert.match(await nested.page.locator("#document").inputValue(), /signal_clock/);
    assert.match(await nested.page.locator("[data-draft-note]").innerText(), /недоступно/);
    assert.equal(nested.errors.length, 0, nested.errors.join("\n"));
    await nested.page.close();
    await root.page.close();

    const eventPage = await open(context, "/pages/event/", "#script-source");
    assert.match(await eventPage.page.locator("[data-draft-note]").innerText(), /недоступно/);
    await eventPage.page.locator("#check").click();
    await eventPage.page.waitForFunction(() => document.querySelector("#run-status")?.dataset.status === "ready"
      && document.querySelector("#step")?.disabled === false);
    await eventPage.page.locator("#step").click();
    await eventPage.page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
    const stand = await eventPage.page.locator("#script-source").inputValue();
    await eventPage.page.locator("#script-source").fill(`${stand}\n// stand-memory`);
    await eventPage.page.waitForFunction(() => document.querySelector("#script-source")?.value.includes("stand-memory"));
    assert.deepEqual(eventPage.errors, [], eventPage.errors.join("\n"));
    await eventPage.page.locator("#open-editor").click({ noWaitAfter: true });
    if (await eventPage.page.locator("dialog[data-app-dialog][open]").count() > 0) {
      await cancelAppDialog(eventPage.page);
    }
    await eventPage.page.waitForFunction(() => location.pathname.includes("/pages/event/"));
    assert.match(eventPage.page.url(), /\/pages\/event\//);
    assert.match(await eventPage.page.locator("#script-source").inputValue(), /stand-memory/);
    assert.equal(eventPage.errors.length, 0, eventPage.errors.join("\n"));

    const eventPrefixed = await open(context, "/factorio-ide/pages/event/", "#script-source");
    assert.match(await eventPrefixed.page.locator("[data-draft-note]").innerText(), /недоступно/);
    assert.equal(eventPrefixed.errors.length, 0, eventPrefixed.errors.join("\n"));

    const project = await open(context, "/pages/project/", "#project-name");
    assert.equal(await project.page.locator("#project-error").getAttribute("data-code"), "storage-unavailable");
    assert.match(await project.page.locator("#project-error").innerText(), /остаётся в памяти/);
    await project.page.locator("#save-project").click();
    assert.equal(await project.page.locator("#project-status").isHidden(), true);
    assert.doesNotMatch(await project.page.locator("#project-error").innerText(), /записана/);
    assert.equal(project.errors.length, 0, project.errors.join("\n"));

    const networks = await open(context, "/pages/networks/", "[data-topbar-menu] summary");
    await networks.page.locator("[data-topbar-menu] summary").click();
    assert.equal(await networks.page.getByRole("button", { name: "Сохранить" }).count(), 1);
    assert.equal(networks.errors.length, 0, networks.errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("отказ local не стирает session, отказ session не блокирует local", { timeout: 120_000 }, async () => {
  const localBlocked = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  try {
    await localBlocked.addInitScript(() => {
      sessionStorage.setItem("f-logic.editor-draft.v1", "from-session");
      const fail = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Object.defineProperty(window, "localStorage", { configurable: true, get: fail });
    });
    const page = await localBlocked.newPage();
    const errors = track(page);
    await page.goto(url("/"));
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), "from-session");
    assert.match(await page.locator("[data-draft-note]").innerText(), /Локальное хранилище недоступно/);
    assert.equal(await page.evaluate(() => sessionStorage.getItem("f-logic.editor-draft.v1")), "from-session");
    await page.reload();
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), "from-session");
    assert.equal(await page.evaluate(() => sessionStorage.getItem("f-logic.editor-draft.v1")), "from-session");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await localBlocked.close();
  }

  const sessionBlocked = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  try {
    await sessionBlocked.addInitScript(() => {
      const fail = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Object.defineProperty(window, "sessionStorage", { configurable: true, get: fail });
    });
    const page = await sessionBlocked.newPage();
    const errors = track(page);
    await page.goto(url("/factorio-ide/"));
    await page.locator("#document").waitFor();
    assert.match(await page.locator("[data-draft-note]").innerText(), /сессии/);
    assert.doesNotMatch(await page.locator("[data-draft-note]").innerText(), /Локальное хранилище недоступно/);
    await page.locator("#document").fill("kept-in-local");
    await page.waitForFunction((key) => localStorage.getItem(key)?.includes("kept-in-local"), draftStorageKey("/factorio-ide/"));
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), migrationStorageKey("/factorio-ide/")), null);
    await page.reload();
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), "kept-in-local");
    assert.equal(await page.locator("[data-draft-note]").isHidden(), true);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), migrationStorageKey("/factorio-ide/")), "1");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await sessionBlocked.close();
  }
});

test("getItem, quota и повреждённая запись остаются разными состояниями", { timeout: 120_000 }, async () => {
  const denied = await browser.newContext();
  try {
    await denied.addInitScript(() => {
      const original = Storage.prototype.getItem;
      Storage.prototype.getItem = function getItem(key) {
        if (String(key).includes("f-logic.draft") || String(key).includes("f-logic.editor-draft")) {
          throw new DOMException("denied", "SecurityError");
        }
        return original.call(this, key);
      };
    });
    const page = await denied.newPage();
    const errors = track(page);
    await page.goto(url("/pages/configure/"));
    await page.locator("#document").waitFor();
    assert.match(await page.locator("#document").inputValue(), /signal_clock/);
    assert.match(await page.locator("[data-draft-note]").innerText(), /Локальное хранилище недоступно/);
    assert.doesNotMatch(await page.locator("[data-draft-note]").innerText(), /переполнено|повреждена/);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await denied.close();
  }

  const full = await browser.newContext();
  try {
    await full.addInitScript(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function setItem(key, value) {
        if (String(key).includes("f-logic.draft.v1")) {
          throw new DOMException("quota", "QuotaExceededError");
        }
        return original.call(this, key, value);
      };
    });
    const page = await full.newPage();
    const errors = track(page);
    await page.goto(url("/"));
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("[data-draft-note]").isHidden(), true);
    await page.locator("#document").fill("quota-text");
    await page.waitForFunction(() => document.querySelector("[data-draft-note]")?.textContent?.includes("переполнено"));
    assert.doesNotMatch(await page.locator("[data-draft-note]").innerText(), /недоступно|повреждена/);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), draftStorageKey("/")), null);
    assert.equal(await page.locator("#document").inputValue(), "quota-text");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await full.close();
  }

  const broken = await browser.newContext();
  try {
    await broken.addInitScript((key) => {
      localStorage.setItem(key, "{");
    }, draftStorageKey("/pages/configure/"));
    const page = await broken.newPage();
    const errors = track(page);
    await page.goto(url("/pages/configure/"));
    await page.locator("#document").waitFor();
    assert.match(await page.locator("#document").inputValue(), /signal_clock/);
    assert.match(await page.locator("[data-draft-note]").innerText(), /повреждена/);
    assert.doesNotMatch(await page.locator("[data-draft-note]").innerText(), /недоступно|переполнено/);
    await page.locator("#document").fill("kept-in-memory");
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), draftStorageKey("/pages/configure/")), "{");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await broken.close();
  }
});

test("недоступная и старая раскладка открывают панель и не запускают прогон", { timeout: 180_000 }, async () => {
  const blocked = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    await blocked.addInitScript(() => {
      const fail = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Object.defineProperty(window, "sessionStorage", { configurable: true, get: fail });
    });
    const page = await blocked.newPage();
    const errors = track(page);
    await page.goto(url("/"));
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("[data-work-view='code']").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("[data-signal-group='global']").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("[data-signal-group='local']").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    await page.locator("[data-work-view='events']").click();
    await page.locator("[data-signal-group='global']").click();
    assert.equal(await page.locator("#events-view").isVisible(), true);
    assert.equal(await page.locator("#toolbar").getAttribute("data-playback"), "paused");
    await page.reload();
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("[data-work-view='code']").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("[data-signal-group='global']").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await blocked.close();
  }

  const stale = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    await stale.addInitScript((payload) => {
      sessionStorage.setItem(payload.layout, JSON.stringify({ version: 2, primary: "events", networks: false }));
      sessionStorage.setItem(payload.legacy, JSON.stringify({ version: 1, global: false, local: false }));
      sessionStorage.setItem(`${payload.layout}:missing`, JSON.stringify({
        version: 1,
        primary: "overview",
        networks: false,
        folders: ["gone"],
      }));
    }, {
      layout: layoutStorageKey("/"),
      legacy: `f-logic.signal-groups.v1:/`,
    });
    const page = await stale.newPage();
    const errors = track(page);
    await page.goto(url("/pages/configure/"));
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("[data-work-view='code']").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("[data-work-view='overview']").count(), 0);
    assert.equal(await page.locator("[data-signal-group='global']").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("[data-signal-group='local']").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("[data-work-view='networks']").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await stale.close();
  }

  const missing = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await missing.addInitScript((key) => {
      sessionStorage.setItem(key, JSON.stringify({
        version: 1,
        primary: "overview",
        networks: false,
        narrow: "overview",
        folders: ["gone"],
      }));
    }, layoutStorageKey("/factorio-ide/"));
    const page = await missing.newPage();
    const errors = track(page);
    await page.goto(url("/factorio-ide/"));
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("[data-work-view='overview']").count(), 0);
    assert.equal(await page.locator("[data-work-view='code']").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("[data-work-view='networks']").getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    assert.equal(await page.locator("#toolbar").getAttribute("data-playback"), "paused");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await missing.close();
  }
});
