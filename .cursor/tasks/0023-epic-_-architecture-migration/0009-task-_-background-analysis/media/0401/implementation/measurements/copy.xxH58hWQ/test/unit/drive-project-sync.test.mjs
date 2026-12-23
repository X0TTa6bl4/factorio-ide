import assert from "node:assert/strict";
import test from "node:test";
import { CONFIGURATION_EXAMPLE } from "../../src/config-editor.js";
import { packWorkbench } from "../../src/draft-store.js";
import { createDriveBindingSession } from "../../src/drive-binding.js";
import { createGoogleDriveConnection } from "../../src/google-drive-connection.js";
import {
  createProjectIdentitySession,
  encodeWorkbenchProject,
} from "../../src/project-identity.js";
import { createDriveProjectSync, DRIVE_SYNC_DELAY_MS } from "../../src/drive-project-sync.js";

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
  };
}

function scenario() {
  return {
    source: "",
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function snapshot(name = "Main", scheme = CONFIGURATION_EXAMPLE) {
  return packWorkbench({
    scheme,
    scenario: scenario(),
    active: "s1",
    tree: [{
      id: "s1",
      type: "section",
      name,
      scheme,
      scenario: scenario(),
    }],
  });
}

function makeDriveMock() {
  const files = new Map();
  let nextId = 1;
  function md5(text) {
    return `md5-${text.length}-${text.slice(0, 8)}`;
  }
  const http = async (url, init) => {
    const auth = init?.headers?.Authorization;
    if (!auth?.includes("token-")) {
      return new Response(null, { status: 401 });
    }
    if (url.includes("?alt=media")) {
      const fileId = url.match(/files\/([^?]+)/)?.[1];
      const file = files.get(decodeURIComponent(fileId));
      if (!file) return new Response(null, { status: 404 });
      return new Response(file.content, { status: 200 });
    }
    if (url.includes("uploadType=multipart") && init?.method === "POST") {
      const folderMatch = init.body.match(/"parents"\s*:\s*\[\s*"([^"]+)"/);
      const nameMatch = init.body.match(/"name":\s*"([^"]+)"/);
      const parts = init.body.split("\r\n\r\n");
      const content = parts.at(-1)?.replace(/\r\n--.*$/, "") ?? "";
      const id = `file-${nextId++}`;
      const name = nameMatch?.[1] ?? "project.json";
      const folderId = folderMatch?.[1] ?? "folder-1";
      files.set(id, { id, name, folderId, content, md5: md5(content) });
      return new Response(JSON.stringify({
        id,
        name,
        md5Checksum: md5(content),
        modifiedTime: new Date().toISOString(),
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.includes("uploadType=multipart") && init?.method === "PATCH") {
      const fileId = decodeURIComponent(url.match(/files\/([^?]+)/)?.[1] ?? "");
      const file = files.get(fileId);
      if (!file) return new Response(null, { status: 404 });
      const parts = init.body.split("\r\n\r\n");
      const metadata = JSON.parse(parts[1].split("\r\n--")[0]);
      const content = parts.at(-1)?.replace(/\r\n--.*$/, "") ?? "";
      file.content = content;
      if (metadata.name) file.name = metadata.name;
      file.md5 = md5(content);
      return new Response(JSON.stringify({
        id: fileId,
        name: file.name,
        md5Checksum: file.md5,
        modifiedTime: new Date().toISOString(),
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.includes("/files?")) {
      const decoded = decodeURIComponent(url);
      const folderId = decoded.match(/'([^']+)' in parents/)?.[1] ?? "folder-1";
      const list = [...files.values()].filter((item) => item.folderId === folderId);
      return new Response(JSON.stringify({
        files: list.map((item) => ({ id: item.id, name: item.name })),
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.includes("/files/") && !url.includes("uploadType")) {
      const fileId = decodeURIComponent(url.match(/files\/([^?]+)/)?.[1] ?? "");
      const file = files.get(fileId);
      if (!file && /^folder-/.test(fileId)) {
        return new Response(JSON.stringify({
          id: fileId,
          mimeType: "application/vnd.google-apps.folder",
          trashed: false,
          capabilities: { canAddChildren: true },
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (!file) return new Response(null, { status: 404 });
      return new Response(JSON.stringify({
        id: file.id,
        name: file.name,
        md5Checksum: file.md5,
        modifiedTime: new Date().toISOString(),
        trashed: false,
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response(null, { status: 500 });
  };
  return { http, files, md5 };
}

async function makeStack(overrides = {}) {
  const local = memoryStorage();
  const bindingSession = createDriveBindingSession({ local, pathname: "/" });
  bindingSession.replace({
    version: 1,
    enabled: true,
    accountEmail: "a@b.c",
    accountSub: "sub-1",
    folderId: "folder-1",
    folderLabel: "Projects",
  });
  const identitySession = createProjectIdentitySession({ local, pathname: "/" });
  identitySession.replace({
    version: 1,
    projectId: "00000000-0000-4000-8000-000000000001",
    name: "Alpha",
    syncEnabled: true,
    driveFileId: "",
  });
  const drive = overrides.drive ?? makeDriveMock();
  const timers = [];
  const connection = createGoogleDriveConnection({
    bindingSession,
    auth: {
      async requestToken() {
        return { ok: true, accessToken: "token-1" };
      },
      async revokeToken() {},
    },
    picker: { async pickFolder() { return { id: "folder-1", label: "Projects" }; } },
    profile: { async fetchAccount() { return { email: "a@b.c", sub: "sub-1" }; } },
  });
  connection.clearToken();
  const auth = overrides.auth ?? true;
  if (auth) {
    await connection.reconnect();
  }
  let conflictChoice = overrides.conflictChoice ?? "dismiss";
  const sync = createDriveProjectSync({
    identitySession,
    bindingSession,
    connection,
    local,
    deploymentPath: "/",
    fetch: drive.http,
    delay: overrides.delay ?? 5,
    schedule(fn, ms) {
      const id = setTimeout(fn, ms);
      timers.push(id);
      return id;
    },
    cancel: (id) => clearTimeout(id),
    onConflict: async () => conflictChoice,
    onApplyRemote: overrides.onApplyRemote ?? (async () => {}),
  });
  return {
    sync,
    identitySession,
    bindingSession,
    connection,
    drive,
    timers,
    setConflict(choice) {
      conflictChoice = choice;
    },
  };
}

async function flushTimers(timers) {
  await new Promise((resolve) => setTimeout(resolve, DRIVE_SYNC_DELAY_MS + 30));
}

test("без токена кнопка переподключения видна при включённой синхронизации", async () => {
  const { sync } = await makeStack({ auth: false });
  assert.equal(sync.snapshot().showReconnect, true);
  assert.match(sync.snapshot().cloudDetail, /переподключить/i);
});

test("синхронизация без снимка схемы ничего не создаёт", async () => {
  const { sync, drive } = await makeStack();
  const result = await sync.syncNow();
  assert.equal(result.code, "idle");
  assert.equal(drive.files.size, 0);
});

test("снимок уже открытого проекта уходит на Диск без новой правки", async () => {
  const { sync, identitySession, drive, timers } = await makeStack();
  sync.primeSnapshot(snapshot(), 0);
  assert.equal(sync.snapshot().localPhase, "saved");
  await flushTimers(timers);
  assert.ok(identitySession.snapshot().identity.driveFileId);
  assert.equal(drive.files.size, 1);
  assert.equal(sync.snapshot().cloudPhase, "saved");
});

test("первое сохранение создаёт файл и записывает driveFileId", async () => {
  const { sync, identitySession, drive, timers } = await makeStack();
  const snap = snapshot();
  sync.noteWorkbenchChange(snap, 1);
  await flushTimers(timers);
  const id = identitySession.snapshot().identity;
  assert.ok(id.driveFileId);
  assert.equal(drive.files.size, 1);
  const saved = sync.snapshot();
  assert.equal(saved.cloudPhase, "saved");
  assert.ok(saved.savedAtLabel);
});

test("два проекта с одинаковым именем получают разные файлы", async () => {
  const { sync, identitySession, drive, timers } = await makeStack();
  sync.noteWorkbenchChange(snapshot("Main"), 1);
  await flushTimers(timers);
  const firstFileId = identitySession.snapshot().identity.driveFileId;
  assert.ok(firstFileId);
  identitySession.replace({
    ...identitySession.snapshot().identity,
    projectId: "00000000-0000-4000-8000-000000000002",
    driveFileId: "",
  });
  sync.noteWorkbenchChange(snapshot("Main", "different-scheme-text\n"), 2);
  await flushTimers(timers);
  const secondFileId = identitySession.snapshot().identity.driveFileId;
  const names = [...drive.files.values()].map((file) => file.name).sort();
  assert.deepEqual(names, ["Alpha (2).json", "Alpha.json"]);
  assert.notEqual(firstFileId, secondFileId);
  assert.equal(sync.snapshot().cloudPhase, "saved");
});

test("изменение имени автоматически переименовывает тот же файл на Диске", async () => {
  const { sync, identitySession, drive, timers } = await makeStack();
  sync.primeSnapshot(snapshot(), 0);
  assert.equal((await sync.syncNow()).ok, true);
  const fileId = identitySession.snapshot().identity.driveFileId;
  drive.files.set("another-file", { id: "another-file", folderId: "folder-1", name: "Beta.json" });

  identitySession.update({ name: "Beta" });
  await flushTimers(timers);

  assert.equal(identitySession.snapshot().identity.driveFileId, fileId);
  assert.equal(drive.files.get(fileId).name, "Beta (2).json");
  assert.equal(JSON.parse(drive.files.get(fileId).content).identity.name, "Beta");
  assert.equal(drive.files.size, 2);
});

test("поздний ответ создания файла не привязывает его к очищенному проекту", async () => {
  const drive = makeDriveMock();
  const request = drive.http;
  const created = Promise.withResolvers();
  const allowResponse = Promise.withResolvers();
  drive.http = async (url, init) => {
    const response = await request(url, init);
    if (init?.method === "POST" && drive.files.size === 1) {
      created.resolve();
      await allowResponse.promise;
    }
    return response;
  };
  const { sync, identitySession } = await makeStack({ drive });
  sync.noteWorkbenchChange(snapshot("Main", "before-clear"), 1);
  const pending = sync.syncNow();
  await created.promise;

  identitySession.replace({
    ...identitySession.snapshot().identity,
    projectId: "00000000-0000-4000-8000-000000000002",
    name: "New project",
    syncEnabled: false,
    driveFileId: "",
  });
  sync.afterLocalClear(snapshot(), 2);
  allowResponse.resolve();
  assert.equal((await pending).code, "project-changed");
  assert.equal(identitySession.snapshot().identity.driveFileId, "");
  assert.equal(sync.snapshot().savedAtLabel, "");

  identitySession.update({ syncEnabled: true });
  sync.noteWorkbenchChange(snapshot("Main", "after-clear"), 3);
  assert.equal((await sync.syncNow()).ok, true);
  const fileId = identitySession.snapshot().identity.driveFileId;
  assert.notEqual(fileId, "file-1");
  assert.match(drive.files.get("file-1").content, /before-clear/);
  assert.match(drive.files.get(fileId).content, /after-clear/);
});

test("устаревший ответ не помечает новую ревизию сохранённой", async () => {
  const { sync, drive, timers } = await makeStack();
  const snap1 = snapshot("Main", "scheme-a\n");
  sync.noteWorkbenchChange(snap1, 1);
  const snap2 = snapshot("Main", "scheme-b-longer\n");
  sync.noteWorkbenchChange(snap2, 2);
  await flushTimers(timers);
  const file = [...drive.files.values()][0];
  assert.match(file.content, /scheme-b-longer/);
});

test("сетевой сбой не обновляет время облачной записи", async () => {
  const drive = makeDriveMock();
  const originalPatch = drive.http;
  let fail = true;
  drive.http = async (url, init) => {
    if (fail && init?.method === "PATCH") {
      throw new Error("offline");
    }
    return originalPatch(url, init);
  };
  const { sync, identitySession, timers } = await makeStack({ drive });
  identitySession.update({ driveFileId: "file-99" });
  drive.files.set("file-99", {
    id: "file-99",
    name: "Alpha.json",
    folderId: "folder-1",
    content: encodeWorkbenchProject(identitySession.snapshot().identity, snapshot()),
    md5: "md5-seed",
  });
  sync.noteWorkbenchChange(snapshot("Main", "new-text\n"), 1);
  await flushTimers(timers);
  assert.equal(sync.snapshot().cloudPhase, "error");
  assert.equal(sync.snapshot().savedAtLabel, "");
  fail = false;
  await sync.retry();
  await flushTimers(timers);
  assert.equal(sync.snapshot().cloudPhase, "saved");
  assert.ok(sync.snapshot().savedAtLabel);
});

test("ручная синхронизация не ждёт паузы", async () => {
  const { sync, timers } = await makeStack({ delay: 10_000 });
  sync.noteWorkbenchChange(snapshot(), 1);
  await sync.syncNow();
  assert.equal(sync.snapshot().cloudPhase, "saved");
  assert.equal(timers.length, 1);
});

test("конфликт не перезаписывает файл без выбора копии", async () => {
  const { sync, identitySession, drive, timers, setConflict } = await makeStack();
  const snap = snapshot();
  sync.noteWorkbenchChange(snap, 1);
  await flushTimers(timers);
  const fileId = identitySession.snapshot().identity.driveFileId;
  const remoteContent = encodeWorkbenchProject(identitySession.snapshot().identity, snapshot("Main", "remote-edit\n"));
  drive.files.get(fileId).content = remoteContent;
  drive.files.get(fileId).md5 = drive.md5(remoteContent);
  setConflict("save-copy");
  sync.noteWorkbenchChange(snapshot("Main", "local-edit\n"), 2);
  await flushTimers(timers);
  assert.equal(drive.files.size, 2);
  assert.equal(sync.snapshot().cloudPhase, "saved");
});

test("syncBeforeClear подтверждает запись снимка по ревизии", async () => {
  const { sync, drive, timers } = await makeStack();
  const snap = snapshot("Main", "clear-marker\n");
  sync.noteWorkbenchChange(snap, 3);
  const result = await sync.syncBeforeClear({
    revision: 3,
    projectId: "00000000-0000-4000-8000-000000000001",
  });
  assert.equal(result.ok, true);
  const file = [...drive.files.values()][0];
  assert.match(file.content, /clear-marker/);
});

test("syncBeforeClear не завершается при устаревшей ревизии", async () => {
  const { sync } = await makeStack({ delay: 50 });
  sync.noteWorkbenchChange(snapshot("Main", "v1\n"), 1);
  const pending = sync.syncBeforeClear({
    revision: 1,
    projectId: "00000000-0000-4000-8000-000000000001",
  });
  sync.noteWorkbenchChange(snapshot("Main", "v2-newer\n"), 2);
  const result = await pending;
  assert.equal(result.ok, false);
  assert.equal(result.code, "stale");
});

test("syncBeforeClear блокирует параллельный вызов", async () => {
  const { sync } = await makeStack();
  sync.noteWorkbenchChange(snapshot(), 1);
  const first = sync.syncBeforeClear({
    revision: 1,
    projectId: "00000000-0000-4000-8000-000000000001",
  });
  const second = await sync.syncBeforeClear({
    revision: 1,
    projectId: "00000000-0000-4000-8000-000000000001",
  });
  assert.equal(second.ok, false);
  assert.equal(second.code, "busy");
  const done = await first;
  assert.equal(done.ok, true);
});

test("смена папки создаёт новый файл и оставляет старый на Диске", async () => {
  const { sync, identitySession, bindingSession, drive, timers } = await makeStack();
  sync.noteWorkbenchChange(snapshot(), 1);
  await flushTimers(timers);
  const oldFileId = identitySession.snapshot().identity.driveFileId;
  assert.ok(oldFileId);
  assert.equal(drive.files.get(oldFileId).folderId, "folder-1");

  bindingSession.update({ folderId: "folder-2", folderLabel: "Other" });
  assert.equal(identitySession.snapshot().identity.driveFileId, "");
  assert.ok(drive.files.has(oldFileId));

  sync.noteWorkbenchChange(snapshot("Main", "after-folder-change\n"), 2);
  await flushTimers(timers);
  const newFileId = identitySession.snapshot().identity.driveFileId;
  assert.ok(newFileId);
  assert.notEqual(newFileId, oldFileId);
  assert.equal(drive.files.get(newFileId).folderId, "folder-2");
  assert.equal(drive.files.size, 2);
});

test("отключение синхронизации не удаляет файл на Диске и driveFileId", async () => {
  const { sync, identitySession, drive, timers } = await makeStack();
  sync.noteWorkbenchChange(snapshot(), 1);
  await flushTimers(timers);
  const fileId = identitySession.snapshot().identity.driveFileId;
  assert.ok(fileId);
  assert.equal(drive.files.size, 1);
  identitySession.update({ syncEnabled: false });
  sync.noteWorkbenchChange(snapshot("Main", "after-off\n"), 2);
  await flushTimers(timers);
  assert.equal(drive.files.size, 1);
  assert.equal(identitySession.snapshot().identity.driveFileId, fileId);
  assert.equal(sync.snapshot().cloudPhase, "disabled");
});
