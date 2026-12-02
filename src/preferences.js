/** Настройки размещения. Не хранит черновик, файл схемы и состояние прогона. */

import { deploymentId } from "./draft-store.js";
import { formattingTypes } from "./config-schema.js";

export const PREFERENCES_VERSION = 1;
export const DISPLAY_PREFERENCES_EVENT = "fl-display-preferences";
export const DISPLAY_FONT_SIZES = Object.freeze([10, 12, 14, 16, 18, 20, 24]);
export const DISPLAY_DEFAULTS = Object.freeze({ fontSize: 12, wrap: false });
export const FORMAT_MODES = Object.freeze(["line", "fields", "custom"]);

export const PREFERENCES_NOTICE = Object.freeze({
  quota: "Настройки не записаны: локальное хранилище переполнено. Выбранный вид остаётся на экране.",
  unavailable: "Настройки не записаны: локальное хранилище недоступно. Выбранный вид остаётся на экране.",
  corrupt: "Запись настроек повреждена. Показан обычный вид, прежняя запись не изменена.",
  "unknown-version": "Запись настроек неизвестной версии. Показан обычный вид, прежняя запись не изменена.",
});

const OWN = new Set(["version", "fontSize", "wrap", "formats"]);

export function preferencesStorageKey(pathname) {
  return `f-logic.preferences.v1:${deploymentId(pathname)}`;
}

export function defaultPreferences() {
  return {
    version: PREFERENCES_VERSION,
    fontSize: DISPLAY_DEFAULTS.fontSize,
    wrap: DISPLAY_DEFAULTS.wrap,
    formats: {},
  };
}

export function normalizeFormats(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const known = new Map(formattingTypes().map((type) => [type.name, type.fields]));
  const next = {};
  for (const [name, value] of Object.entries(input)) {
    const fields = known.get(name);
    if (!fields || !value || typeof value !== "object" || Array.isArray(value)) continue;
    if (!FORMAT_MODES.includes(value.mode)) continue;
    if (value.mode !== "custom") {
      next[name] = { mode: value.mode };
      continue;
    }
    const picked = new Set(Array.isArray(value.breaks) ? value.breaks.filter((item) => typeof item === "string") : []);
    next[name] = { mode: "custom", breaks: fields.filter((field) => picked.has(field)) };
  }
  return next;
}

function storageCode(error) {
  const name = String(error?.name ?? "");
  if (name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" || error?.code === 22 || error?.code === 1014) {
    return "quota";
  }
  return "unavailable";
}

function jsonValue(value) {
  if (value === undefined) return undefined;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return undefined;
  }
}

export function normalizePreferences(input) {
  const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const next = defaultPreferences();
  if (DISPLAY_FONT_SIZES.includes(source.fontSize)) next.fontSize = source.fontSize;
  if (typeof source.wrap === "boolean") next.wrap = source.wrap;
  next.formats = normalizeFormats(source.formats);
  for (const [key, value] of Object.entries(source)) {
    if (OWN.has(key)) continue;
    const copy = jsonValue(value);
    if (copy !== undefined) next[key] = copy;
  }
  return next;
}

function classify(raw) {
  if (raw == null) return { status: "empty", preferences: defaultPreferences() };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "corrupt", preferences: defaultPreferences() };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { status: "corrupt", preferences: defaultPreferences() };
  }
  if (parsed.version !== PREFERENCES_VERSION) return { status: "unknown-version", preferences: defaultPreferences() };
  return { status: "ok", preferences: normalizePreferences(parsed) };
}

function copyPreferences(preferences) {
  return normalizePreferences(preferences);
}

export function createPreferencesSession(options) {
  const local = options.local;
  const localError = options.localError ?? null;
  const key = preferencesStorageKey(options.pathname);
  const listeners = new Set();
  let current = defaultPreferences();
  let notice = "";

  function emit() {
    const state = { preferences: copyPreferences(current), notice, key };
    for (const listener of listeners) listener(state);
    return state;
  }

  function readRaw() {
    if (localError) return { ok: false, code: storageCode(localError) };
    if (!local) return { ok: false, code: "unavailable" };
    try {
      return { ok: true, value: local.getItem(key) };
    } catch (error) {
      return { ok: false, code: storageCode(error) };
    }
  }

  function writeRaw(value) {
    if (localError) return { ok: false, code: storageCode(localError) };
    if (!local) return { ok: false, code: "unavailable" };
    try {
      local.setItem(key, value);
      return { ok: true };
    } catch (error) {
      return { ok: false, code: storageCode(error) };
    }
  }

  function load() {
    const raw = readRaw();
    if (!raw.ok) {
      current = defaultPreferences();
      notice = PREFERENCES_NOTICE[raw.code] ?? PREFERENCES_NOTICE.unavailable;
      return { status: raw.code, preferences: copyPreferences(current), notice, key };
    }
    const classified = classify(raw.value);
    current = classified.preferences;
    const kept = classified.status === "corrupt" || classified.status === "unknown-version";
    notice = kept ? (PREFERENCES_NOTICE[classified.status] ?? "") : "";
    return { status: classified.status, preferences: copyPreferences(current), notice, key };
  }

  function update(patch) {
    current = normalizePreferences({ ...current, ...(patch ?? {}) });
    const written = writeRaw(JSON.stringify(current));
    notice = written.ok ? "" : (PREFERENCES_NOTICE[written.code] ?? PREFERENCES_NOTICE.unavailable);
    return { ok: written.ok, code: written.ok ? null : written.code, ...emit() };
  }

  function resetDisplay() {
    return update({ fontSize: DISPLAY_DEFAULTS.fontSize, wrap: DISPLAY_DEFAULTS.wrap });
  }

  function resetFormats() {
    return update({ formats: {} });
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return { load, update, resetDisplay, resetFormats, subscribe, key };
}
