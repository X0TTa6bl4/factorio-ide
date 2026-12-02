/** Четыре адреса редактора: один каркас, тот же черновик размещения, query и hash остаются. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { editorEntryLinks } from "../../pages/configure/editor-markup.js";
import { pristineScenario } from "../../pages/event/defaults.js";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const ADDRESSES = [
  "/",
  "/index.html",
  "/pages/configure/",
  "/pages/configure/index.html",
  "/factorio-ide/",
  "/factorio-ide/index.html",
  "/factorio-ide/pages/configure/",
  "/factorio-ide/pages/configure/index.html",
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

function url(pathname) {
  return `http://127.0.0.1:${port}${pathname}`;
}

function tracked(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

async function openEditor(context, pathname) {
  const page = await context.newPage();
  const errors = tracked(page);
  await page.goto(url(pathname));
  await page.locator("#document").waitFor();
  return { page, errors };
}

test("прямое открытие сохраняет адрес, query, hash и ссылки", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    for (const pathname of ADDRESSES) {
      const target = `${pathname}?entry=1#main`;
      const { page, errors } = await openEditor(context, target);
      try {
        const address = new URL(page.url());
        assert.equal(address.pathname, pathname, pathname);
        assert.equal(address.search, "?entry=1", pathname);
        assert.equal(address.hash, "#main", pathname);
        assert.equal(await page.locator("#play").count(), 1, pathname);
        assert.equal(await page.locator("#document").count(), 1, pathname);
        const links = editorEntryLinks(pathname);
        const brand = await page.locator(".fl-brand").getAttribute("href");
        const docs = await page.locator("[data-topbar-menu] a").getAttribute("href");
        assert.equal(brand, links.home, pathname);
        assert.equal(docs, links.docs, pathname);
        assert.equal(new URL(brand, page.url()).pathname.endsWith("/index.html"), true, pathname);
        assert.equal(new URL(docs, page.url()).pathname.endsWith("/pages/docs/index.html"), true, pathname);
        const styles = await page.locator('link[rel="stylesheet"]').evaluateAll((nodes) => nodes.map((node) => node.href));
        assert.equal(styles.length, 3, pathname);
        assert.equal(errors.length, 0, errors.join("\n"));
      } finally {
        await page.close();
      }
    }
  } finally {
    await context.close();
  }
});

test("черновик размещения общий и не переписывается до показа", { timeout: 120_000 }, async () => {
  const context = await browser.newContext();
  const rootDraft = {
    version: 1,
    revision: 3,
    scheme: "kept-entry",
    scenario: pristineScenario(),
  };
  const nestedDraft = {
    ...rootDraft,
    scheme: "kept-prefix",
  };
  await context.addInitScript((payload) => {
    localStorage.setItem(payload.rootKey, payload.rootRaw);
    localStorage.setItem(payload.nestedKey, payload.nestedRaw);
  }, {
    rootKey: draftStorageKey("/"),
    nestedKey: draftStorageKey("/factorio-ide/"),
    rootRaw: JSON.stringify(rootDraft),
    nestedRaw: JSON.stringify(nestedDraft),
  });
  try {
    const configure = await openEditor(context, "/pages/configure/?entry=1#main");
    assert.equal(await configure.page.locator("#document").inputValue(), "kept-entry");
    await configure.page.waitForTimeout(500);
    const stored = JSON.parse(await configure.page.evaluate((key) => localStorage.getItem(key), draftStorageKey("/pages/configure/")));
    assert.equal(stored.scheme, "kept-entry");
    assert.equal(stored.revision, 3);
    assert.equal(new URL(configure.page.url()).pathname, "/pages/configure/");

    const root = await openEditor(context, "/?entry=1#main");
    assert.equal(await root.page.locator("#document").inputValue(), "kept-entry");
    const prefixed = await openEditor(context, "/factorio-ide/pages/configure/?entry=1#main");
    assert.equal(await prefixed.page.locator("#document").inputValue(), "kept-prefix");
    assert.deepEqual(configure.errors, []);
    assert.deepEqual(root.errors, []);
    assert.deepEqual(prefixed.errors, []);
    await root.page.close();
    await prefixed.page.close();
    await configure.page.close();
  } finally {
    await context.close();
  }
});

test("reload оставляет введённый текст и адрес", { timeout: 60_000 }, async () => {
  const context = await browser.newContext();
  try {
    const { page, errors } = await openEditor(context, "/pages/configure/?entry=1#main");
    await page.locator("#document").fill("reload-entry");
    await page.waitForFunction((key) => localStorage.getItem(key)?.includes("reload-entry"), draftStorageKey("/"));
    await page.reload();
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), "reload-entry");
    assert.equal(new URL(page.url()).pathname, "/pages/configure/");
    assert.equal(new URL(page.url()).search, "?entry=1");
    assert.equal(new URL(page.url()).hash, "#main");
    const again = await openEditor(context, "/?entry=1#main");
    assert.equal(await again.page.locator("#document").inputValue(), "reload-entry");
    assert.deepEqual(errors, []);
    assert.deepEqual(again.errors, []);
    await again.page.close();
    await page.close();
  } finally {
    await context.close();
  }
});

test("руководство открывает оба адреса, назад не зацикливается", { timeout: 120_000 }, async () => {
  for (const prefix of ["", "/factorio-ide"]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = tracked(page);
    try {
      await page.goto(url(`${prefix}/pages/docs/index.html#editor`));
      await page.locator("[data-doc-article='editor'] a[href$='configure/index.html']").click();
      await page.locator("#document").waitFor();
      assert.equal(new URL(page.url()).pathname, `${prefix}/pages/configure/index.html`);
      await page.goBack();
      await page.locator("[data-docs]").waitFor();
      await page.waitForTimeout(400);
      assert.equal(new URL(page.url()).pathname, `${prefix}/pages/docs/index.html`);

      await page.locator("[data-doc-article='editor'] a[href='../../index.html']").click();
      await page.locator("#document").waitFor();
      assert.equal(new URL(page.url()).pathname, `${prefix}/index.html`);
      await page.goBack();
      await page.locator("[data-docs]").waitFor();
      await page.getByRole("button", { name: "Меню" }).click();
      await page.getByRole("link", { name: "В редактор" }).click();
      await page.locator("#document").waitFor();
      assert.equal(new URL(page.url()).pathname, `${prefix}/index.html`);
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }
});

test("Worker сценария грузится по модульному пути с обоих префиксов", { timeout: 120_000 }, async () => {
  for (const pathname of ["/", "/factorio-ide/pages/configure/"]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = tracked(page);
    try {
      await page.goto(url(pathname));
      await page.locator("#document").waitFor();
      const worker = page.waitForResponse((response) => response.url().includes("/src/event-worker.js"));
      await page.locator("#step").click();
      const response = await worker;
      assert.equal(response.status(), 200, pathname);
      assert.equal(new URL(response.url()).pathname, `${pathname.startsWith("/factorio-ide") ? "/factorio-ide" : ""}/src/event-worker.js`);
      await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
      assert.equal(errors.length, 0, errors.join("\n"));
    } finally {
      await context.close();
    }
  }
});
