/** Создание сети из сценария видно в обоих редакторах и переживает перезагрузку и файл. */

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { confirmAppDialog } from "./app-dialog-helpers.mjs";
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

async function openEditor(context, pathname = "/pages/configure/") {
  await context.addInitScript(() => {
    window.__configAnalysisNoWorker = true;
    window.__topologyDebounceMs = 0;
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.goto(url(pathname));
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
  return { page, errors };
}

async function typeAtEnd(page, selector, text) {
  const field = page.locator(selector);
  await field.evaluate((node) => {
    node.focus();
    const end = node.value.length;
    node.setSelectionRange(end, end);
  });
  await page.keyboard.type(text);
}

test("создание сети видно в схеме и сценарии, файл и перезагрузка сохраняют её", { timeout: 180_000 }, async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "f-logic-networks-"));
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const { page, errors } = await openEditor(context);
  try {
    await page.locator("[data-work-view='code']").click();
    await page.locator("#document").fill(`Constant({
  enabled: true,
  red_output: red_1,
  signals: []
})
event net = new EventCombinator({
  state: {}
})`);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен", undefined, { timeout: 60_000 });
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").waitFor();
    await typeAtEnd(page, "#event-source", "Network.");
    const menu = page.locator("[data-suggest='event-caret']");
    await menu.waitFor({ state: "visible", timeout: 60_000 });
    const labels = await menu.locator("[role='option']").allTextContents();
    assert.equal(labels.some((text) => text.includes("red_1")), true);
    assert.equal(labels.filter((text) => text.includes("Создать сеть")).length >= 1, true);
    await menu.locator("[data-value='green_1']").click();
    await page.waitForFunction(() => document.querySelector("#event-source")?.value.includes("Network.green_1"));

    await page.keyboard.press("Escape");
    await page.locator("[data-work-view='code']").click();
    await typeAtEnd(page, "#document", "\nConstant({ green_output: ");
    const scheme = page.locator("[data-suggest='caret']");
    await scheme.waitFor();
    const schemeLabels = await scheme.locator("[role='option']").allTextContents();
    assert.equal(schemeLabels.some((text) => text.includes("green_1")), true);
    assert.equal(schemeLabels.some((text) => text.includes("red_1")), false);
    await page.keyboard.press("Escape");

    await page.locator("[data-work-view='events']").click();
    await typeAtEnd(page, "#event-source", "\nconst missing = Network.green_9;");
    await page.locator("#event-source").evaluate((node) => node.blur());
    await page.waitForFunction(() => {
      const notices = [...document.querySelectorAll("#diagnostics [data-code='unknown-network']"),
        ...document.querySelectorAll("[data-code='unknown-network']")];
      return notices.some((notice) => notice.textContent.includes("green_9"));
    }, undefined, { timeout: 60_000 });

    const storageKey = draftStorageKey("/pages/configure/");
    await page.waitForFunction((key) => {
      const raw = localStorage.getItem(key) ?? "";
      return raw.includes("Network.green_1");
    }, storageKey, { timeout: 15_000 });

    await page.reload();
    await page.locator("#event-source").waitFor();
    await page.locator("[data-work-view='events']").click();
    assert.match(await page.locator("#event-source").inputValue(), /Network\.green_1/);
    await typeAtEnd(page, "#event-source", "\nNetwork.");
    await menu.waitFor();
    const restored = await menu.locator("[role='option']").allTextContents();
    assert.equal(restored.some((text) => text.includes("green_1") && !text.includes("Создать сеть")), true);
    await page.keyboard.press("Escape");

    await page.locator("[data-topbar-menu] summary").click();
    const downloadPromise = page.waitForEvent("download");
    await page.locator("[data-draft-export]").click();
    const download = await downloadPromise;
    const filePath = path.join(directory, "f-logic-draft.json");
    await download.saveAs(filePath);
    const exported = JSON.parse(readFileSync(filePath, "utf8"));
    assert.equal(exported.format, "f-logic-draft");
    assert.match(exported.scenario.source, /Network\.green_1/);
    assert.equal(exported.tree.some((node) => node.networks?.some((item) => item.name === "green_1" && item.color === "green")), true);

    const fresh = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await fresh.addInitScript(() => {
      window.__configAnalysisNoWorker = true;
      window.__topologyDebounceMs = 0;
    });
    const imported = await fresh.newPage();
    const importedErrors = [];
    imported.on("pageerror", (error) => importedErrors.push(error.message));
    await imported.goto(url("/pages/configure/"));
    await imported.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    await imported.locator("[data-draft-file]").setInputFiles(filePath);
    await confirmAppDialog(imported);
    await imported.locator("[data-work-view='events']").click();
    await imported.waitForFunction(() => document.querySelector("#event-source")?.value.includes("Network.green_1"));
    await imported.waitForFunction(() => {
      const notice = document.querySelector("#diagnostics [data-code='unknown-network']")
        ?? document.querySelector("[data-code='unknown-network']");
      return notice?.textContent?.includes("green_9") === true;
    }, undefined, { timeout: 60_000 });
    const field = imported.locator("#event-source");
    await field.evaluate((node) => {
      node.focus();
      const end = node.value.length;
      node.setSelectionRange(end, end);
    });
    await imported.keyboard.type("\nNetwork.");
    const again = imported.locator("[data-suggest='event-caret']");
    await again.waitFor();
    const importedLabels = await again.locator("[role='option']").allTextContents();
    assert.equal(importedLabels.some((text) => text.includes("green_1")), true);
    assert.equal(importedLabels.some((text) => text.includes("Создать сеть")), true);
    assert.deepEqual(importedErrors, []);
    await fresh.close();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
