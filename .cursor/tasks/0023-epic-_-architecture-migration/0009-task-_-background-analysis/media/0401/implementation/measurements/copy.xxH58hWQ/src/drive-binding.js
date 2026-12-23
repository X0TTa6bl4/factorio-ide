/** Привязка Google Диска: папка и аккаунт в localStorage, без токена. */

import { deploymentId } from "./draft-store.js";

export const DRIVE_BINDING_VERSION = 1;

export const DRIVE_BINDING_NOTICE = Object.freeze({
  quota: "Привязка облака не записана: локальное хранилище переполнено.",
  unavailable: "Привязка облака не записана: локальное хранилище недоступно.",
  corrupt: "Запись привязки облака повреждена. Прежняя привязка не изменена.",
  "unknown-version": "Запись привязки облака неизвестной версии. Прежняя привязка не изменена.",
});

const OWN = new Set(["version", "enabled", "accountEmail", "accountSub", "folderId", "folderLabel"]);

export function driveBindingStorageKey(pathname) {
  return `f-logic.drive-binding.v1:${deploymentId(pathname)}`;
}

export function driveFolderUrl(folderId) {
  const id = String(folderId ?? "").trim();
  if (!id) return "";
  return `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`;
}

export function defaultDriveBinding() {
  return {
    version: DRIVE_BINDING_VERSION,
    enabled: false,
    accountEmail: "",
    accountSub: "",
    folderId: "",
    folderLabel: "",
  };
}

function storageCode(error) {
  const name = String(error?.name ?? "");
  if (name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" || error?.code === 22 || error?.code === 1014) {
    return "quota";
  }
  return "unavailable";
}

export function normalizeDriveBinding(input) {
  const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const next = defaultDriveBinding();
  if (typeof source.enabled === "boolean") next.enabled = source.enabled;
  if (typeof source.accountEmail === "string") next.accountEmail = source.accountEmail.trim();
  if (typeof source.accountSub === "string") next.accountSub = source.accountSub.trim();
  if (typeof source.folderId === "string") next.folderId = source.folderId.trim();
  if (typeof source.folderLabel === "string") next.folderLabel = source.folderLabel.trim();
  for (const [key, value] of Object.entries(source)) {
    if (OWN.has(key)) continue;
    if (typeof value === "string" || typeof value === "boolean" || typeof value === "number") {
      next[key] = value;
    }
  }
  return next;
}

function classify(raw) {
  if (raw == null) return { status: "empty", binding: defaultDriveBinding() };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "corrupt", binding: defaultDriveBinding() };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { status: "corrupt", binding: defaultDriveBinding() };
  }
  if (parsed.version !== DRIVE_BINDING_VERSION) {
    return { status: "unknown-version", binding: defaultDriveBinding() };
  }
  return { status: "ok", binding: normalizeDriveBinding(parsed) };
}

function copyBinding(binding) {
  return normalizeDriveBinding(binding);
}

export function bindingConfigured(binding) {
  const next = normalizeDriveBinding(binding);
  return Boolean(next.folderId && next.accountSub);
}

export function createDriveBindingSession(options) {
  const local = options.local;
  const localError = options.localError ?? null;
  const key = driveBindingStorageKey(options.pathname);
  const listeners = new Set();
  let current = defaultDriveBinding();
  let notice = "";

  function emit() {
    const state = { binding: copyBinding(current), notice, key };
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
      current = defaultDriveBinding();
      notice = DRIVE_BINDING_NOTICE[raw.code] ?? DRIVE_BINDING_NOTICE.unavailable;
      return { status: raw.code, binding: copyBinding(current), notice, key };
    }
    const classified = classify(raw.value);
    current = classified.binding;
    const kept = classified.status === "corrupt" || classified.status === "unknown-version";
    notice = kept ? (DRIVE_BINDING_NOTICE[classified.status] ?? "") : "";
    return { status: classified.status, binding: copyBinding(current), notice, key };
  }

  function replace(binding) {
    current = normalizeDriveBinding(binding);
    const written = writeRaw(JSON.stringify(current));
    notice = written.ok ? "" : (DRIVE_BINDING_NOTICE[written.code] ?? DRIVE_BINDING_NOTICE.unavailable);
    return { ok: written.ok, code: written.ok ? null : written.code, ...emit() };
  }

  function update(patch) {
    return replace({ ...current, ...(patch ?? {}) });
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return { load, replace, update, subscribe, key };
}