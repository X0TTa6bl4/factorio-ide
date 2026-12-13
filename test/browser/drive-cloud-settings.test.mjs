/** Google Диск в настройках: заглушки OAuth и Picker. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { driveBindingStorageKey } from "../../src/drive-binding.js";
import { driveTokenStorageKey } from "../../src/google-drive-connection.js";
import { projectIdentityStorageKey } from "../../src/project-identity.js";
import { openCloudSettings } from "./settings-screen-helpers.mjs";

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

async function installDriveStub(context, pickerResult, account = { email: "stub@test.example", sub: "stub-sub" }) {
  await context.addInitScript(({ picked, accountProfile }) => {
    window.__FL_GOOGLE_DRIVE_STUB__ = {
      auth: {
        async requestToken() {
          return { ok: true, accessToken: "test-token" };
        },
        async revokeToken() {},
      },
      picker: {
        async pickFolder() {
          return typeof picked === "function" ? picked() : picked;
        },
      },
      profile: {
        async fetchAccount() {
          return accountProfile;
        },
      },
      folderAccess: {
        async verify() {
          return { ok: true };
        },
      },
    };
  }, { picked: pickerResult, accountProfile: account });
}

async function installSuccessStub(context) {
  await installDriveStub(context, { id: "folder-99", label: "f logic projects" });
}

async function installCancelPickerStub(context) {
  await installDriveStub(context, null);
}

async function openEditor(context) {
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator("[data-topbar-menu]").waitFor();
  return page;
}

test("подключение сохраняет папку и показывает ссылку", async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await installSuccessStub(context);
  const page = await openEditor(context);
  await openCloudSettings(page);
  await page.locator("[data-cloud-connect]").click();
  await page.waitForFunction(() => {
    const link = document.querySelector("[data-cloud-folder-link]");
    return link && !link.hidden && link.href.includes("folder-99");
  });
  assert.match(await page.locator("[data-cloud-account]").innerText(), /stub@test\.example/);
  assert.match(await page.locator("[data-cloud-folder]").innerText(), /f logic projects/);
  const key = driveBindingStorageKey(new URL(page.url()).pathname);
  const raw = await page.evaluate((storageKey) => localStorage.getItem(storageKey), key);
  assert.match(raw, /folder-99/);
  assert.match(raw, /stub-sub/);
  await context.close();
});

test("ошибка определения аккаунта остаётся видимой после подключения", async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  try {
    await installDriveStub(context, { id: "folder-99", label: "f logic projects" }, {});
    const page = await openEditor(context);
    await openCloudSettings(page);
    await page.locator("[data-cloud-connect]").click();

    const notice = page.locator("[data-cloud-notice]:visible");
    await notice.waitFor();
    assert.equal(await notice.innerText(), "Не удалось определить аккаунт Google.");
    assert.equal(await page.locator("[data-cloud-folder-link]").isVisible(), false);
  } finally {
    await context.close();
  }
});

test("отмена выбора папки не меняет сохранённую привязку", async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const key = driveBindingStorageKey("/");
  await context.addInitScript((storageKey) => {
    localStorage.setItem(storageKey, JSON.stringify({
      version: 1,
      enabled: false,
      accountEmail: "keep@example.com",
      accountSub: "keep-sub",
      folderId: "keep-folder",
      folderLabel: "Keep",
    }));
  }, key);
  await installCancelPickerStub(context);
  const page = await openEditor(context);
  await openCloudSettings(page);
  await page.locator("[data-cloud-connect]").click();
  await page.waitForFunction(() => document.querySelector("[data-cloud-folder]")?.textContent?.includes("Keep"));
  const raw = await page.evaluate((storageKey) => localStorage.getItem(storageKey), key);
  assert.match(raw, /keep-folder/);
  await context.close();
});

test("открытый проект показывает состояние синхронизации", async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await installSuccessStub(context);
  const page = await openEditor(context);
  await openCloudSettings(page);
  await page.locator("[data-project-local-status]").waitFor();
  assert.match(await page.locator("[data-project-local-status]").innerText(), /Локально/);
  assert.match(await page.locator("[data-project-cloud-status]").innerText(), /Google Диск/);
  await context.close();
});

test("имя проекта и переключатель синхронизации сохраняются локально", async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await installSuccessStub(context);
  const page = await openEditor(context);
  await openCloudSettings(page);
  await page.locator("[data-project-name]").fill("Склад Петли");
  await page.locator("[data-project-name]").dispatchEvent("change");
  await page.locator("[data-project-sync]").check();
  const key = projectIdentityStorageKey("/");
  await page.waitForFunction((storageKey) => {
    const raw = localStorage.getItem(storageKey);
    return raw && raw.includes("Склад Петли") && raw.includes('"syncEnabled":true');
  }, key);
  await page.reload();
  await page.goto(`http://127.0.0.1:${port}/#settings/cloud`);
  await page.locator("[data-project-name]").waitFor();
  assert.equal(await page.locator("[data-project-name]").inputValue(), "Склад Петли");
  assert.equal(await page.locator("[data-project-sync]").isChecked(), true);
  await context.close();
});

test("после перезагрузки токен и папка остаются", async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await installSuccessStub(context);
  const page = await openEditor(context);
  await openCloudSettings(page);
  await page.locator("[data-cloud-connect]").click();
  await page.waitForFunction(() => document.querySelector("[data-cloud-folder-link]:not([hidden])"));
  await page.reload();
  await page.goto(`http://127.0.0.1:${port}/#settings/cloud`);
  await page.locator("[data-cloud-settings]").waitFor();
  const tokenKey = driveTokenStorageKey("/");
  await page.waitForFunction((key) => {
    return document.flGoogleDriveConnection?.getAccessToken() === "test-token"
      && localStorage.getItem(key)?.includes("test-token")
      && sessionStorage.getItem(key) === null;
  }, tokenKey);
  assert.equal(await page.locator("[data-cloud-reconnect]").isHidden(), true);
  assert.match(await page.locator("[data-cloud-folder]").innerText(), /f logic projects/);
  await context.close();
});

test("изменить папку обновляет привязку и ссылку", async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const key = driveBindingStorageKey("/");
  await context.addInitScript((storageKey) => {
    localStorage.setItem(storageKey, JSON.stringify({
      version: 1,
      enabled: true,
      accountEmail: "stub@test.example",
      accountSub: "stub-sub",
      folderId: "folder-old",
      folderLabel: "Old folder",
    }));
  }, key);
  await installDriveStub(context, { id: "folder-new", label: "New folder" });
  const page = await openEditor(context);
  await openCloudSettings(page);
  await page.locator("[data-cloud-change-folder]").click();
  await page.waitForFunction(() => document.querySelector("[data-cloud-folder]")?.textContent?.includes("New folder"));
  const href = await page.locator("[data-cloud-folder-link]").getAttribute("href");
  assert.match(href ?? "", /folder-new/);
  const raw = await page.evaluate((storageKey) => localStorage.getItem(storageKey), key);
  assert.match(raw, /folder-new/);
  assert.doesNotMatch(raw, /folder-old/);
  await context.close();
});

test("отмена смены папки оставляет прежнее место", async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const key = driveBindingStorageKey("/");
  await context.addInitScript((storageKey) => {
    localStorage.setItem(storageKey, JSON.stringify({
      version: 1,
      enabled: true,
      accountEmail: "stub@test.example",
      accountSub: "stub-sub",
      folderId: "folder-old",
      folderLabel: "Old folder",
    }));
  }, key);
  await installCancelPickerStub(context);
  const page = await openEditor(context);
  await openCloudSettings(page);
  await page.locator("[data-cloud-change-folder]").click();
  await page.waitForFunction(() => document.querySelector("[data-cloud-folder]")?.textContent?.includes("Old folder"));
  const raw = await page.evaluate((storageKey) => localStorage.getItem(storageKey), key);
  assert.match(raw, /folder-old/);
  await context.close();
});
