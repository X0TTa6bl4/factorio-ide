import assert from "node:assert/strict";
import test from "node:test";
import { DRIVE_BINDING_VERSION, bindingConfigured, createDriveBindingSession } from "../../src/drive-binding.js";
import {
  connectionPhase,
  createGoogleDriveConnection,
  driveTokenStorageKey,
  readStoredDriveToken,
} from "../../src/google-drive-connection.js";

function memoryStorage() {
  const data = new Map();
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

function makeConnection(overrides = {}) {
  const bindingSession = overrides.bindingSession ?? createDriveBindingSession({ local: memoryStorage(), pathname: "/" });
  const tokenStorage = overrides.tokenStorage ?? null;
  const auth = overrides.auth ?? {
    async requestToken() {
      return overrides.cancelToken
        ? { ok: false, reason: "cancelled" }
        : { ok: true, accessToken: overrides.token ?? "tok" };
    },
    async revokeToken() {},
  };
  const picker = overrides.picker ?? {
    async pickFolder() {
      return overrides.cancelPicker ? null : (overrides.folder ?? { id: "f1", label: "Dir" });
    },
  };
  const profile = overrides.profile ?? {
    async fetchAccount() {
      return overrides.account ?? { email: "a@b.c", sub: "sub-1" };
    },
  };
  const connection = createGoogleDriveConnection({
    bindingSession,
    tokenStorage,
    tokenKey: overrides.tokenKey ?? driveTokenStorageKey("/"),
    now: overrides.now,
    auth,
    picker,
    profile,
    folderAccess: overrides.folderAccess ?? {
      async verify() {
        return overrides.failFolderVerify
          ? { ok: false, kind: "folder", message: "Нет доступа." }
          : { ok: true };
      },
    },
  });
  return { bindingSession, connection };
}

test("отмена выбора папки при первом подключении не создаёт привязку", async () => {
  const { bindingSession, connection } = makeConnection({ cancelPicker: true });
  const result = await connection.connectCloud();
  assert.equal(result.ok, false);
  assert.equal(bindingConfigured(bindingSession.load().binding), false);
  assert.equal(connection.getAccessToken(), null);
});

test("отмена согласия не меняет привязку", async () => {
  const { bindingSession, connection } = makeConnection({ cancelToken: true });
  bindingSession.replace({
    version: DRIVE_BINDING_VERSION,
    enabled: true,
    accountEmail: "keep@example.com",
    accountSub: "keep",
    folderId: "keep-folder",
    folderLabel: "Keep",
  });
  const before = bindingSession.load().binding;
  const result = await connection.connectCloud();
  assert.equal(result.ok, false);
  assert.deepEqual(bindingSession.load().binding, before);
  assert.equal(connection.getAccessToken(), null);
});

test("успешное подключение сохраняет папку и токен в памяти", async () => {
  const { bindingSession, connection } = makeConnection();
  const result = await connection.connectCloud();
  assert.equal(result.ok, true);
  const binding = bindingSession.load().binding;
  assert.equal(binding.folderId, "f1");
  assert.equal(binding.accountSub, "sub-1");
  assert.equal(binding.enabled, true);
  assert.equal(connection.getAccessToken(), "tok");
  assert.equal(connection.cloudRequestsAllowed(), true);
});

test("переподключение отклоняет другой аккаунт", async () => {
  const { bindingSession, connection } = makeConnection();
  await connection.connectCloud();
  connection.clearToken();
  const wrongAccount = makeConnection({
    account: { email: "other@example.com", sub: "sub-2" },
    token: "tok-2",
    bindingSession,
  });
  const reconnect = await wrongAccount.connection.reconnect();
  assert.equal(reconnect.ok, false);
  assert.equal(bindingSession.load().binding.accountSub, "sub-1");
  assert.equal(wrongAccount.connection.getAccessToken(), null);
});

test("фазы подключения", () => {
  const { connection, bindingSession } = makeConnection();
  assert.equal(connection.snapshot().phase, "unconfigured");
  bindingSession.replace({
    version: DRIVE_BINDING_VERSION,
    enabled: true,
    accountEmail: "a@b.c",
    accountSub: "sub-1",
    folderId: "f1",
    folderLabel: "Dir",
  });
  assert.equal(connection.snapshot().phase, "needs-auth");
  assert.equal(connectionPhase({ binding: bindingSession.load().binding, tokenActive: false }), "needs-auth");
});

test("смена папки сохраняет аккаунт и обновляет место", async () => {
  let picks = 0;
  const { bindingSession, connection } = makeConnection({
    picker: {
      async pickFolder() {
        picks += 1;
        return picks === 1
          ? { id: "f1", label: "Dir" }
          : { id: "folder-new", label: "New place" };
      },
    },
  });
  await connection.connectCloud();
  const result = await connection.changeCloudFolder();
  assert.equal(result.ok, true);
  assert.equal(result.changed, true);
  const binding = bindingSession.load().binding;
  assert.equal(binding.folderId, "folder-new");
  assert.equal(binding.folderLabel, "New place");
  assert.equal(binding.accountSub, "sub-1");
  assert.equal(binding.enabled, true);
});

test("отмена смены папки не меняет привязку", async () => {
  const { bindingSession, connection } = makeConnection();
  await connection.connectCloud();
  const before = bindingSession.load().binding;
  const cancelled = makeConnection({
    cancelPicker: true,
    bindingSession,
    token: "tok",
  });
  cancelled.connection.clearToken();
  const result = await cancelled.connection.changeCloudFolder();
  assert.equal(result.ok, false);
  assert.equal(result.reason, "cancelled");
  assert.deepEqual(bindingSession.load().binding, before);
});

test("ошибка доступа к новой папке оставляет прежнее место", async () => {
  const { bindingSession, connection } = makeConnection();
  await connection.connectCloud();
  const before = bindingSession.load().binding;
  const failing = makeConnection({
    failFolderVerify: true,
    folder: { id: "folder-bad", label: "Bad" },
    bindingSession,
  });
  failing.connection.clearToken();
  const result = await failing.connection.changeCloudFolder();
  assert.equal(result.ok, false);
  assert.deepEqual(bindingSession.load().binding, before);
});

test("токен переживает новое соединение до срока Google и пропадает после отключения", async () => {
  const tokenStorage = memoryStorage();
  const bindingSession = createDriveBindingSession({ local: memoryStorage(), pathname: "/" });
  const first = makeConnection({ tokenStorage, bindingSession, token: "kept-token" });
  await first.connection.connectCloud();
  const key = driveTokenStorageKey("/");
  assert.equal(readStoredDriveToken(tokenStorage, key)?.accessToken, "kept-token");

  const second = makeConnection({ tokenStorage, bindingSession, token: "other-token" });
  assert.equal(second.connection.getAccessToken(), "kept-token");
  assert.equal(second.connection.cloudRequestsAllowed(), true);

  await first.connection.disconnect();
  const third = makeConnection({ tokenStorage, bindingSession });
  assert.equal(third.connection.getAccessToken(), null);
});

test("просроченный токен не восстанавливается", async () => {
  const tokenStorage = memoryStorage();
  const now = 1_700_000_000_000;
  const bindingSession = createDriveBindingSession({ local: memoryStorage(), pathname: "/" });
  const first = makeConnection({ tokenStorage, bindingSession, now: () => now });
  await first.connection.connectCloud();
  const later = makeConnection({
    tokenStorage,
    bindingSession,
    now: () => now + 3600 * 1000,
  });
  assert.equal(later.connection.getAccessToken(), null);
});

test("отключение прекращает облачные запросы", async () => {
  const { connection } = makeConnection();
  await connection.connectCloud();
  await connection.disconnect();
  assert.equal(connection.cloudRequestsAllowed(), false);
  assert.equal(connection.snapshot().binding.enabled, false);
});