/** Имена разделов: формат, конфликт в другой папке, перенос без смены адреса. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

import { startServer } from "../../dev/server.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

let server;
let browser;
let port;

const HINT = "Английское имя в PascalCase. Оно должно быть уникальным во всём проекте.";
const FORMAT = "Напишите имя латиницей в PascalCase, например NorthStation.";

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

function nodeOf(page, name) {
  return page.getByRole("button", { name, exact: true }).locator("xpath=ancestor::li[@data-tree-node][1]");
}

test("создание, конфликт в соседней папке и перенос сохраняют имя", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(url("/"));
    await page.locator("[data-section-name]").waitFor();
    assert.equal(await page.locator("[data-section-name]").innerText(), "Main");

    await page.locator("[data-tree-root='section']").click();
    const dialog = page.locator("#tree-name-dialog");
    await dialog.waitFor({ state: "visible" });
    assert.equal(await dialog.locator("#tree-name-hint").innerText(), HINT);
    assert.equal(await dialog.locator("#tree-name-input").inputValue(), "Section");
    assert.equal(await dialog.locator("#tree-name-input").getAttribute("aria-describedby"), "tree-name-hint");
    await dialog.locator("#tree-name-input").fill("NorthStation");
    await dialog.locator("button[value='ok']").click();
    await dialog.waitFor({ state: "hidden" });
    await page.locator(".fl-tree-node__name", { hasText: "NorthStation" }).click();
    assert.equal(await page.locator("[data-section-name]").innerText(), "NorthStation");

    await nodeOf(page, "NorthStation").locator("[data-tree-menu]").click();
    await page.locator("#tree-row-menu [data-tree-action='rename']").click();
    await dialog.waitFor({ state: "visible" });
    assert.equal(await dialog.locator("#tree-name-hint").isVisible(), true);
    await dialog.locator("#tree-name-input").fill("north station");
    await dialog.locator("#tree-name-submit").click();
    assert.equal(await dialog.isVisible(), true);
    assert.equal(await dialog.locator("#tree-name-input").inputValue(), "north station");
    assert.equal(await dialog.locator("#tree-name-error").innerText(), FORMAT);
    const invalid = await dialog.locator("#tree-name-input").evaluate((node) => ({
      invalid: node.getAttribute("aria-invalid"),
      described: node.getAttribute("aria-describedby"),
      focused: document.activeElement === node,
    }));
    assert.equal(invalid.invalid, "true");
    assert.match(invalid.described, /tree-name-hint/);
    assert.match(invalid.described, /tree-name-error/);
    assert.equal(invalid.focused, true);
    await dialog.locator("#tree-name-submit").click();
    assert.equal(await dialog.locator("#tree-name-input").evaluate((node) => document.activeElement === node), true);
    assert.equal(await page.locator("[data-section-name]").innerText(), "NorthStation");
    await dialog.locator("button[value='cancel']").click();
    await dialog.waitFor({ state: "hidden" });

    await page.locator("[data-tree-root='folder']").click();
    await dialog.waitFor({ state: "visible" });
    assert.equal(await dialog.locator("#tree-name-hint").isVisible(), false);
    await dialog.locator("#tree-name-input").fill("Соседняя папка");
    await dialog.locator("button[value='ok']").click();
    await dialog.waitFor({ state: "hidden" });
    await nodeOf(page, "Соседняя папка").locator("[data-tree-menu]").click();
    await page.locator("#tree-row-menu [data-tree-action='section']").click();
    await dialog.waitFor({ state: "visible" });
    await dialog.locator("#tree-name-input").fill("NorthStation");
    await dialog.locator("#tree-name-submit").click();
    assert.equal(await dialog.locator("#tree-name-error").innerText(), "Раздел NorthStation уже есть в проекте.");
    assert.equal(await dialog.locator("#tree-name-input").inputValue(), "NorthStation");
    await dialog.locator("#tree-name-input").fill("South");
    await dialog.locator("#tree-name-submit").click();
    await dialog.waitFor({ state: "hidden" });

    const before = await nodeOf(page, "South").locator("[data-tree-section]").getAttribute("title");
    await nodeOf(page, "South").locator("[data-tree-menu]").click();
    await page.locator("#tree-row-menu [data-tree-action='move']").click();
    await page.locator("#tree-move-dialog").getByRole("button", { name: "Корень проекта", exact: true }).click();
    await page.waitForFunction(() => {
      const row = [...document.querySelectorAll(".fl-tree-node__name")].find((node) => node.textContent === "South");
      return row?.closest("[data-tree-section]")?.getAttribute("title") === "South";
    });
    const rooted = await nodeOf(page, "South").locator("[data-tree-section]").getAttribute("title");
    assert.equal(rooted, "South");
    assert.notEqual(before, rooted);
    await nodeOf(page, "South").locator("[data-tree-menu]").click();
    await page.locator("#tree-row-menu [data-tree-action='move']").click();
    await page.locator("#tree-move-dialog").getByRole("button", { name: "Соседняя папка", exact: true }).click();
    await page.waitForFunction(() => {
      const row = [...document.querySelectorAll(".fl-tree-node__name")].find((node) => node.textContent === "South");
      const title = row?.closest("[data-tree-section]")?.getAttribute("title") ?? "";
      return title.includes("Соседняя папка") && title.includes("South");
    });
    const returned = await nodeOf(page, "South").locator("[data-tree-section]").getAttribute("title");
    assert.match(returned, /Соседняя папка/);
    assert.match(returned, /South/);
    assert.equal(await nodeOf(page, "South").locator(".fl-tree-node__name").innerText(), "South");

    await page.locator(".fl-tree-node__name", { hasText: "Main" }).click();
    assert.equal(await page.locator("[data-section-name]").innerText(), "Main");
    await page.locator(".fl-tree-node__name", { hasText: "South" }).click();
    assert.equal(await page.locator("[data-section-name]").innerText(), "South");
    assert.equal(await nodeOf(page, "South").locator(".fl-tree-node__name").innerText(), "South");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});
