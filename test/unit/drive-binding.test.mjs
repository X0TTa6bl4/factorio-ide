import assert from "node:assert/strict";
import test from "node:test";
import {
  DRIVE_BINDING_VERSION,
  bindingConfigured,
  createDriveBindingSession,
  driveBindingStorageKey,
  driveFolderUrl,
  normalizeDriveBinding,
} from "../../src/drive-binding.js";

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

test("driveFolderUrl и ключ размещения", () => {
  assert.equal(driveFolderUrl("abc/1"), "https://drive.google.com/drive/folders/abc%2F1");
  assert.equal(driveBindingStorageKey("/"), driveBindingStorageKey("/pages/configure/"));
});

test("нормализация и запись привязки", () => {
  const local = memoryStorage();
  const session = createDriveBindingSession({ local, pathname: "/" });
  assert.equal(session.load().status, "empty");
  assert.equal(bindingConfigured(session.load().binding), false);

  session.replace({
    version: DRIVE_BINDING_VERSION,
    enabled: true,
    accountEmail: "user@example.com",
    accountSub: "sub-1",
    folderId: "folder-1",
    folderLabel: "Проекты",
  });
  const stored = JSON.parse(local.getItem(session.key));
  assert.equal(stored.folderLabel, "Проекты");
  assert.deepEqual(normalizeDriveBinding(stored), session.load().binding);
  assert.equal(bindingConfigured(session.load().binding), true);
});