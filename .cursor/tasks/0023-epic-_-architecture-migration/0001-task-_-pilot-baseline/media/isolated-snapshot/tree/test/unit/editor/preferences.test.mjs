/** Настройки размещения: проверка значений, обычный вид и отказ хранилища. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DISPLAY_DEFAULTS,
  DISPLAY_FONT_SIZES,
  PREFERENCES_NOTICE,
  PREFERENCES_VERSION,
  createPreferencesSession,
  normalizeFormats,
  normalizePreferences,
  preferencesStorageKey,
} from "../../../src/preferences.js";

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    data,
    writes: [],
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      this.writes.push(key);
      data.set(key, String(value));
    },
  };
}

function sessionFor(local, pathname = "/pages/configure/") {
  return createPreferencesSession({ local, pathname });
}

test("обычный вид и отдельный ключ размещения", () => {
  assert.equal(DISPLAY_DEFAULTS.fontSize, 12);
  assert.equal(DISPLAY_DEFAULTS.wrap, false);
  assert.ok(DISPLAY_FONT_SIZES.includes(12));
  assert.equal(preferencesStorageKey("/pages/configure/"), preferencesStorageKey("/"));
  assert.notEqual(preferencesStorageKey("/factorio-ide/pages/docs/"), preferencesStorageKey("/"));
  assert.equal(normalizePreferences(null).fontSize, 12);
  assert.equal(normalizePreferences({ fontSize: 99, wrap: "yes" }).wrap, false);
  assert.equal(normalizePreferences({ fontSize: 18, wrap: true }).fontSize, 18);
});

test("запись сохраняет будущие поля и сброс не трогает их", () => {
  const local = memoryStorage({
    "f-logic.draft.v1:/:workbench": "{\"scheme\":\"keep\"}",
    [preferencesStorageKey("/")]: JSON.stringify({
      version: PREFERENCES_VERSION,
      fontSize: 14,
      wrap: true,
      formats: {
        Operand: { mode: "fields" },
        arithmetic: "fields",
        Ghost: { mode: "line" },
        SignalCount: { mode: "custom", breaks: ["nope", "constant", 4] },
      },
      extraNote: true,
    }),
  });
  const session = sessionFor(local, "/");
  const loaded = session.load();
  assert.equal(loaded.status, "ok");
  assert.equal(loaded.preferences.fontSize, 14);
  assert.equal(loaded.preferences.formats.Operand.mode, "fields");
  assert.equal(loaded.preferences.formats.arithmetic, undefined);
  assert.equal(loaded.preferences.formats.Ghost, undefined);
  assert.deepEqual(loaded.preferences.formats.SignalCount, { mode: "custom", breaks: ["constant"] });
  assert.equal(loaded.preferences.extraNote, true);
  assert.equal(local.writes.length, 0);
  const updated = session.update({ fontSize: 20 });
  assert.equal(updated.ok, true);
  assert.equal(updated.preferences.wrap, true);
  assert.equal(updated.preferences.formats.Operand.mode, "fields");
  const writes = local.writes.length;
  const reset = session.reset();
  assert.equal(local.writes.length, writes + 1);
  assert.equal(reset.preferences.fontSize, 12);
  assert.equal(reset.preferences.wrap, false);
  assert.deepEqual(reset.preferences.formats, {});
  assert.equal(reset.preferences.extraNote, true);
  assert.equal(local.data.get("f-logic.draft.v1:/:workbench"), "{\"scheme\":\"keep\"}");
  const stored = JSON.parse(local.data.get(preferencesStorageKey("/")));
  assert.deepEqual(stored.formats, {});
  assert.equal(stored.extraNote, true);
  assert.equal(stored.fontSize, 12);
});

test("повреждённый профиль не затирает размер", () => {
  assert.deepEqual(normalizeFormats(null), {});
  assert.deepEqual(normalizeFormats({ Operand: { mode: "sideways" } }), {});
  assert.equal(normalizePreferences({ fontSize: 16, formats: "bad" }).fontSize, 16);
  assert.deepEqual(normalizePreferences({ formats: [] }).formats, {});
});

test("повреждение и неизвестная версия не переписываются при чтении", () => {
  const key = preferencesStorageKey("/");
  const local = memoryStorage({ [key]: "{", "other": "1" });
  const broken = sessionFor(local, "/").load();
  assert.equal(broken.status, "corrupt");
  assert.equal(broken.preferences.fontSize, 12);
  assert.equal(broken.notice, PREFERENCES_NOTICE.corrupt);
  assert.equal(local.data.get(key), "{");
  assert.equal(local.writes.length, 0);

  local.data.set(key, JSON.stringify({ version: 9, fontSize: 24, wrap: true }));
  const future = sessionFor(local, "/").load();
  assert.equal(future.status, "unknown-version");
  assert.equal(future.preferences.wrap, false);
  assert.equal(future.notice, PREFERENCES_NOTICE["unknown-version"]);
  assert.equal(local.writes.length, 0);
  assert.equal(JSON.parse(local.data.get(key)).version, 9);
});

test("отказ хранилища оставляет выбранный вид в памяти", () => {
  const local = {
    getItem() {
      return null;
    },
    setItem() {
      const error = new Error("full");
      error.name = "QuotaExceededError";
      throw error;
    },
  };
  const session = sessionFor(local, "/");
  const updated = session.update({ fontSize: 16, wrap: true });
  assert.equal(updated.ok, false);
  assert.equal(updated.code, "quota");
  assert.equal(updated.preferences.fontSize, 16);
  assert.equal(updated.preferences.wrap, true);
  assert.equal(updated.notice, PREFERENCES_NOTICE.quota);

  const denied = {
    getItem() {
      const error = new Error("denied");
      error.name = "SecurityError";
      throw error;
    },
    setItem() {
      throw new Error("denied");
    },
  };
  const loaded = sessionFor(denied, "/").load();
  assert.equal(loaded.status, "unavailable");
  assert.equal(loaded.preferences.fontSize, 12);
  assert.equal(loaded.notice, PREFERENCES_NOTICE.unavailable);

  const blocked = createPreferencesSession({
    local: null,
    localError: Object.assign(new Error("blocked"), { name: "SecurityError" }),
    pathname: "/",
  });
  const opened = blocked.load();
  assert.equal(opened.status, "unavailable");
  assert.equal(opened.notice, PREFERENCES_NOTICE.unavailable);
  const chosen = blocked.update({ fontSize: 18, wrap: true });
  assert.equal(chosen.ok, false);
  assert.equal(chosen.code, "unavailable");
  assert.notEqual(chosen.code, "quota");
  assert.equal(chosen.preferences.fontSize, 18);
  assert.equal(chosen.preferences.wrap, true);
  assert.match(chosen.notice, /недоступно/);
  assert.doesNotMatch(chosen.notice, /переполнено/);
  const deniedReset = blocked.reset();
  assert.equal(deniedReset.ok, false);
  assert.equal(deniedReset.preferences.fontSize, 12);
  assert.equal(deniedReset.preferences.wrap, false);
  assert.deepEqual(deniedReset.preferences.formats, {});
  assert.match(deniedReset.notice, /недоступно/);
});
