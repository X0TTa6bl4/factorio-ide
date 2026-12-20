/** Очистка проекта с принудительной записью на Google Диск. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { CONFIGURATION_EXAMPLE } from "../../src/config-editor.js";
import { driveBindingStorageKey } from "../../src/drive-binding.js";
import { encodeWorkbenchProject, projectIdentityStorageKey } from "../../src/project-identity.js";
import { cancelAppDialog, confirmAppDialog } from "./app-dialog-helpers.mjs";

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

function projectPayload(marker) {
  return encodeWorkbenchProject({
    version: 1,
    projectId: "00000000-0000-4000-8000-00000000c100",
    name: "Clear test",
    syncEnabled: true,
    driveFileId: "file-clear-1",
  }, {
    scheme: marker,
    scenario: {
      source: `// ${marker}`,
      everyTick: true,
      inputChanged: false,
      stateText: "{}",
      timeoutMs: "1000",
    },
    active: "s1",
    tree: [{
      id: "s1",
      type: "section",
      name: "Main",
      scheme: marker,
      scenario: {
        source: `// ${marker}`,
        everyTick: true,
        inputChanged: false,
        stateText: "{}",
        timeoutMs: "1000",
      },
    }],
  });
}

async function installDriveUploadStub(context) {
  await context.addInitScript(() => {
    window.__FL_GOOGLE_DRIVE_STUB__ = {
      auth: {
        async requestToken() {
          return { ok: true, accessToken: "test-token" };
        },
        async revokeToken() {},
      },
      picker: {
        async pickFolder() {
          return { id: "folder-99", label: "f logic projects" };
        },
      },
      profile: {
        async fetchAccount() {
          return { email: "stub@test.example", sub: "stub-sub" };
        },
      },
    };

    const files = new Map();
    files.set("file-clear-1", {
      id: "file-clear-1",
      name: "Clear test.json",
      folderId: "folder-99",
      content: "",
      md5: "md5-seed",
      modifiedTime: "2026-01-01T00:00:00.000Z",
    });

    async function readMultipartBody(body) {
      const raw = typeof body === "string"
        ? body
        : new TextDecoder().decode(body instanceof Blob ? await body.arrayBuffer() : body);
      const parts = raw.split("\r\n\r\n");
      return parts.at(-1)?.replace(/\r\n--.*$/, "") ?? "";
    }

    const originalFetch = window.fetch.bind(window);
    window.fetch = async (url, init) => {
      const href = String(url);
      if (!href.includes("googleapis.com/drive/v3/files") && !href.includes("googleapis.com/upload/drive/v3/files")) {
        return originalFetch(url, init);
      }
      if (href.includes("?alt=media")) {
        const id = decodeURIComponent(href.match(/files\/([^?]+)/)?.[1] ?? "");
        const file = files.get(id);
        if (!file) return new Response(null, { status: 404 });
        return new Response(file.content, { status: 200 });
      }
      if (href.includes("uploadType=multipart") && init?.method === "PATCH") {
        const fileId = decodeURIComponent(href.match(/files\/([^?]+)/)?.[1] ?? "");
        const file = files.get(fileId);
        if (!file) return new Response(null, { status: 404 });
        const content = await readMultipartBody(init?.body);
        file.content = content;
        file.md5 = `md5-${content.length}`;
        return new Response(JSON.stringify({
          id: fileId,
          name: file.name,
          md5Checksum: file.md5,
          modifiedTime: new Date().toISOString(),
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (href.includes("/files?")) {
        const list = [...files.values()].map((file) => ({
          id: file.id,
          name: file.name,
          mimeType: "application/json",
          modifiedTime: file.modifiedTime,
        }));
        return new Response(JSON.stringify({ files: list }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      const metaId = decodeURIComponent(href.match(/files\/([^?]+)/)?.[1] ?? "");
      const meta = files.get(metaId);
      if (!meta) return new Response(null, { status: 404 });
      return new Response(JSON.stringify({
        id: meta.id,
        name: meta.name,
        md5Checksum: meta.md5,
        modifiedTime: meta.modifiedTime,
        trashed: false,
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };

    window.__FL_DRIVE_FILE_STORE__ = files;
  });
}

async function seedCloudProject(page, marker) {
  const bindingKey = driveBindingStorageKey("/");
  const identityKey = projectIdentityStorageKey("/");
  const syncKey = "f-logic.drive-sync-state.v1:/:00000000-0000-4000-8000-00000000c100";
  const content = projectPayload(marker);
  await page.evaluate(({ bindingKey, identityKey, syncKey, content }) => {
    localStorage.setItem(bindingKey, JSON.stringify({
      version: 1,
      enabled: true,
      accountEmail: "stub@test.example",
      accountSub: "stub-sub",
      folderId: "folder-99",
      folderLabel: "f logic projects",
    }));
    localStorage.setItem(identityKey, JSON.stringify({
      version: 1,
      projectId: "00000000-0000-4000-8000-00000000c100",
      name: "Clear test",
      syncEnabled: true,
      driveFileId: "file-clear-1",
    }));
    localStorage.setItem(syncKey, JSON.stringify({
      version: 1,
      md5Checksum: "",
      savedAt: 0,
    }));
    const store = window.__FL_DRIVE_FILE_STORE__;
    const file = store?.get("file-clear-1");
    if (file) file.content = content;
  }, { bindingKey, identityKey, syncKey, content });
}

async function openMenu(page) {
  await page.locator("[data-topbar-menu] summary").click();
}

test("очистка с синхронизацией сохраняет на Диск и сбрасывает привязку", { timeout: 60_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await installDriveUploadStub(context);
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator("[data-topbar-menu]").waitFor();
  await seedCloudProject(page, "seed-before-clear");
  await page.reload();
  await page.locator("#document").waitFor();
  await page.evaluate(async () => {
    await document.flGoogleDriveConnection?.reconnect?.();
  });
  await page.waitForFunction(() => Boolean(document.flGoogleDriveConnection?.getAccessToken()));
  await page.locator("#document").fill("marker-before-cloud-clear\n");
  await page.waitForTimeout(500);
  await openMenu(page);
  await page.getByRole("button", { name: "Очистить проект" }).click();
  await page.waitForFunction(() => !document.querySelector("dialog[data-app-dialog='drive-clear-wait'][open]"));
  await page.waitForFunction(() => document.querySelector("#document").value.includes("signal_clock"));
  const cloudContent = await page.evaluate(() => {
    const file = window.__FL_DRIVE_FILE_STORE__?.get("file-clear-1");
    return file?.content ?? "";
  });
  assert.match(cloudContent, /marker-before-cloud-clear/);
  const identityRaw = await page.evaluate((key) => localStorage.getItem(key), projectIdentityStorageKey("/"));
  assert.doesNotMatch(identityRaw, /file-clear-1/);
  assert.match(identityRaw, /"syncEnabled":false/);
  assert.equal(await page.locator("#document").inputValue(), CONFIGURATION_EXAMPLE);
  await context.close();
});

test("отказ записи сохраняет текст до явной очистки без сохранения", { timeout: 60_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await context.addInitScript(() => {
    window.__FL_GOOGLE_DRIVE_STUB__ = {
      auth: {
        async requestToken() {
          return { ok: true, accessToken: "test-token" };
        },
        async revokeToken() {},
      },
      picker: {
        async pickFolder() {
          return { id: "folder-99", label: "f logic projects" };
        },
      },
      profile: {
        async fetchAccount() {
          return { email: "stub@test.example", sub: "stub-sub" };
        },
      },
    };
    const files = new Map();
    files.set("file-clear-1", {
      id: "file-clear-1",
      name: "Clear test.json",
      folderId: "folder-99",
      content: "",
      md5: "md5-seed",
      modifiedTime: "2026-01-01T00:00:00.000Z",
    });
    window.__FL_DRIVE_FILE_STORE__ = files;
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (url, init) => {
      const href = String(url);
      if (href.includes("googleapis.com/upload/drive/v3/files") && init?.method === "PATCH") {
        throw new Error("offline");
      }
      if (!href.includes("googleapis.com/drive/v3/files") && !href.includes("googleapis.com/upload/drive/v3/files")) {
        return originalFetch(url, init);
      }
      const metaId = decodeURIComponent(href.match(/files\/([^?]+)/)?.[1] ?? "");
      const meta = files.get(metaId);
      if (!meta) return new Response(null, { status: 404 });
      return new Response(JSON.stringify({
        id: meta.id,
        name: meta.name,
        md5Checksum: meta.md5,
        modifiedTime: meta.modifiedTime,
        trashed: false,
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
  });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator("[data-topbar-menu]").waitFor();
  await seedCloudProject(page, "seed-network-fail");
  await page.reload();
  await page.locator("#document").waitFor();
  await page.evaluate(async () => {
    await document.flGoogleDriveConnection?.reconnect?.();
  });
  await page.locator("#document").fill("keep-on-network-fail\n");
  await openMenu(page);
  await page.getByRole("button", { name: "Очистить проект" }).click();
  await page.waitForSelector("dialog[data-app-dialog='confirm'][open]");
  await cancelAppDialog(page);
  assert.equal(await page.locator("#document").inputValue(), "keep-on-network-fail\n");
  await openMenu(page);
  await page.getByRole("button", { name: "Очистить проект" }).click();
  await page.waitForSelector("dialog[data-app-dialog='confirm'][open]");
  await confirmAppDialog(page);
  await page.waitForFunction(() => document.querySelector("#document").value.includes("signal_clock"));
  await context.close();
});