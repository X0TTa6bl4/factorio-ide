/** Запись раскладки: версия, пустые папки, редакция диагностики и отказ хранилища. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseView,
  diagnosticMatches,
  editionOf,
  emptyLayout,
  layoutStorageKey,
  parseLayout,
  readLayout,
  writeLayout,
} from "../../../pages/configure/panel-state.js";

test("ключи двух адресов редактора совпадают, префикс — нет", () => {
  assert.equal(layoutStorageKey("/"), layoutStorageKey("/pages/configure/"));
  assert.equal(layoutStorageKey("/index.html"), "f-logic.layout.v1:/");
  assert.equal(layoutStorageKey("/factorio-ide/"), layoutStorageKey("/factorio-ide/pages/configure/"));
  assert.notEqual(layoutStorageKey("/"), layoutStorageKey("/factorio-ide/"));
});

test("старый формат и порча открывают пустую раскладку", () => {
  assert.equal(parseLayout("{"), null);
  assert.equal(parseLayout("[]"), null);
  assert.equal(parseLayout(JSON.stringify({ version: 2, primary: "events" })), null);
  assert.equal(parseLayout(JSON.stringify({ primary: "events" })), null);
  const mixed = parseLayout(JSON.stringify({
    version: 1,
    primary: "events",
    folders: ["ok", 1],
    signals: { global: false },
  }));
  assert.equal(mixed.primary, "events");
  assert.equal(mixed.folders, null);
  assert.equal(mixed.signals.global, false);
  assert.equal(mixed.signals.local, true);
  assert.equal(mixed.networks, true);
});

test("пустой список папок отличается от отсутствия записи", () => {
  const blank = emptyLayout();
  assert.equal(blank.folders, null);
  const saved = parseLayout(JSON.stringify({ version: 1, folders: [], networks: false, narrow: "networks" }));
  assert.deepEqual(saved.folders, []);
  assert.equal(saved.networks, false);
  assert.equal(saved.narrow, "networks");
  assert.equal(saved.primary, null);
});

test("устаревший обзор и неизвестное имя уступают доступной панели", () => {
  assert.deepEqual(chooseView({ primary: "overview", narrow: "overview" }), {
    primary: "code",
    narrow: "code",
  });
  assert.deepEqual(chooseView({ primary: "overview", narrow: "networks" }), {
    primary: "code",
    narrow: "networks",
  });
  assert.deepEqual(chooseView({ primary: "events", narrow: null }), {
    primary: "events",
    narrow: "events",
  });
  assert.equal(chooseView({ primary: null, narrow: null }).primary, "code");
});

test("parseLayout отбрасывает устаревший primary overview", () => {
  const saved = parseLayout(JSON.stringify({ version: 1, primary: "overview", narrow: "overview", networks: false }));
  assert.equal(saved.primary, null);
  assert.equal(saved.narrow, null);
  assert.equal(saved.networks, false);
});

test("диагностика возвращается только для той же редакции и ошибок", () => {
  const text = "Arithmetic({\n";
  const saved = {
    open: true,
    section: "main",
    edition: editionOf(text),
    revision: 1,
  };
  assert.equal(diagnosticMatches(saved, {
    section: "main",
    text,
    revision: 1,
    hasErrors: true,
  }), true);
  assert.equal(diagnosticMatches(saved, {
    section: "main",
    text,
    revision: 2,
    hasErrors: true,
  }), false);
  assert.equal(diagnosticMatches(saved, {
    section: "main",
    text,
    revision: 1,
    hasErrors: false,
  }), false);
  assert.equal(diagnosticMatches(saved, {
    section: "other",
    text,
    revision: 1,
    hasErrors: true,
  }), false);
  assert.equal(diagnosticMatches(saved, {
    section: "main",
    text: `${text} `,
    revision: 1,
    hasErrors: true,
  }), false);
});

test("ошибка чтения и записи не выходит наружу", () => {
  const broken = {
    getItem() {
      throw new Error("blocked");
    },
    setItem() {
      throw new Error("blocked");
    },
  };
  assert.deepEqual(readLayout(broken, "/"), emptyLayout());
  assert.equal(writeLayout(broken, "/", emptyLayout()), false);
  assert.equal(readLayout(null, "/factorio-ide/").primary, null);
  const memory = new Map();
  const storage = {
    getItem(key) {
      return memory.has(key) ? memory.get(key) : null;
    },
    setItem(key, value) {
      memory.set(key, value);
    },
  };
  const layout = emptyLayout();
  layout.primary = "events";
  layout.networks = false;
  layout.folders = [];
  layout.signals.global = false;
  assert.equal(writeLayout(storage, "/pages/configure/", layout), true);
  const loaded = readLayout(storage, "/");
  assert.equal(loaded.primary, "events");
  assert.equal(loaded.networks, false);
  assert.deepEqual(loaded.folders, []);
  assert.equal(loaded.signals.global, false);
  assert.equal(memory.has(layoutStorageKey("/factorio-ide/")), false);
});
