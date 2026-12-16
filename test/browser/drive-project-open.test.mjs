/** Открытие проекта из Google Диска в настройках. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { driveBindingStorageKey } from "../../src/drive-binding.js";
import {
  encodeWorkbenchProject,
  projectIdentityStorageKey,
} from "../../src/project-identity.js";
import { openCloudSettings, closeSettings } from "./settings-screen-helpers.mjs";
import { CONFIGURATION_EXAMPLE } from "../../src/config-editor.js";
import { packWorkbench } from "../../src/draft-store.js";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

let server;
let browser;
let port;

function scenario() {
  return {
    source: "// marker-open-test",
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function markerSnapshot(marker) {
  const sc = { ...scenario(), source: `// ${marker}` };
  return packWorkbench({
    scheme: CONFIGURATION_EXAMPLE,
    scenario: sc,
    active: "s1",
    tree: [{
      id: "s1",
      type: "section",
      name: "Main",
      scheme: CONFIGURATION_EXAMPLE,
      scenario: sc,
    }],
  });
}

function projectFile(marker) {
  return encodeWorkbenchProject({
    version: 1,
    projectId: "00000000-0000-4000-8000-00000000a1b1",
    name: marker,
    syncEnabled: true,
    driveFileId: "",
  }, markerSnapshot(marker));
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

async function installDriveFetchStub(context) {
  await context.addInitScript((payload) => {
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

    const files = new Map(payload.files);
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (url, init) => {
      const href = String(url);
      if (!href.includes("googleapis.com/drive/v3/files")) {
        return originalFetch(url, init);
      }
      if (href.includes("/files/folder-99?")) {
        return Response.json({
          id: "folder-99",
          mimeType: "application/vnd.google-apps.folder",
          capabilities: { canAddChildren: true },
        });
      }
      if (href.includes("?alt=media")) {
        const id = decodeURIComponent(href.match(/files\/([^?]+)/)?.[1] ?? "");
        const file = files.get(id);
        if (!file) return new Response(null, { status: 404 });
        return new Response(file.content, { status: 200 });
      }
      if (href.includes("/files?")) {
        const list = [...files.values()].map((file) => ({
          id: file.id,
          name: file.name,
          mimeType: "application/json",
          modifiedTime: file.modifiedTime,
          capabilities: { canEdit: file.canEdit !== false },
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
        mimeType: "application/json",
        capabilities: { canEdit: meta.canEdit !== false },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
  }, {
    files: [
      ["file-a", {
        id: "file-a",
        name: "Twin.json",
        modifiedTime: "2026-01-10T10:00:00.000Z",
        content: projectFile("alpha-branch"),
        md5: "md5-a",
        canEdit: true,
      }],
      ["file-b", {
        id: "file-b",
        name: "Twin.json",
        modifiedTime: "2026-02-10T10:00:00.000Z",
        content: projectFile("beta-branch"),
        md5: "md5-b",
        canEdit: true,
      }],
      ["file-bad", {
        id: "file-bad",
        name: "Broken.json",
        modifiedTime: "2026-03-10T10:00:00.000Z",
        content: "{",
        md5: "md5-bad",
        canEdit: true,
      }],
    ],
  });
}

async function openEditor(context) {
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator("[data-topbar-menu]").waitFor();
  return page;
}

async function openProjects(page) {
  await page.locator("[data-topbar-menu] summary").click();
  await page.locator("[data-open-projects]").click();
  await page.locator("[data-drive-projects]").waitFor();
}

async function dismissProjectSwitchPrompts(page) {
  await page.waitForTimeout(200);
  const discard = page.getByRole("button", { name: "Заменить без сохранения" });
  if (await discard.isVisible().catch(() => false)) {
    await discard.click();
    return;
  }
  const confirm = page.locator("dialog[data-app-dialog='confirm'] #app-confirm-ok");
  if (await confirm.isVisible().catch(() => false)) {
    await confirm.click();
  }
}

async function connectDrive(page) {
  await openCloudSettings(page);
  await page.locator("[data-cloud-connect]").click();
  await page.waitForFunction(() => document.querySelector("[data-cloud-folder-link]:not([hidden])"));
  await closeSettings(page);
}

test("список показывает одноимённые файлы и открывает выбранный", async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await installDriveFetchStub(context);
  const page = await openEditor(context);
  await connectDrive(page);
  await openProjects(page);
  await page.waitForFunction(() => document.querySelector("[data-drive-list] button"));
  const labels = await page.locator(".fl-drive-projects__open").allTextContents();
  assert.equal(labels.length, 3);
  assert.notEqual(labels[0], labels[1]);
  await page.locator(".fl-drive-projects__open[data-file-id='file-b']").click();
  await dismissProjectSwitchPrompts(page);
  await page.waitForFunction(() => {
    const raw = localStorage.getItem("f-logic.draft.v1:/:workbench");
    return raw && raw.includes("beta-branch");
  }, undefined, { timeout: 15_000 });
  const identity = await page.evaluate((key) => localStorage.getItem(key), projectIdentityStorageKey("/"));
  assert.match(identity, /beta-branch/);
  assert.match(identity, /file-b/);
  await context.close();
});

test("невалидный файл не меняет черновик", async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await installDriveFetchStub(context);
  const page = await openEditor(context);
  const draftKey = "f-logic.draft.v1:/:workbench";
  const before = await page.evaluate((key) => localStorage.getItem(key), draftKey);
  await connectDrive(page);
  await openProjects(page);
  await page.locator(".fl-drive-projects__open[data-file-id='file-bad']").click();
  await dismissProjectSwitchPrompts(page);
  await page.waitForFunction(() => document.querySelector("[data-drive-projects-notice]:not([hidden])")?.textContent?.length > 0);
  const after = await page.evaluate((key) => localStorage.getItem(key), draftKey);
  assert.equal(after, before);
  await context.close();
});
