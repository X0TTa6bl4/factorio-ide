/** Имя проекта, стабильный ID и переносимый снимок workbench. Не хранит токен и не вызывает Drive. */

import {
  DRAFT_FILE_FORMAT,
  decodeDraftFile,
  deploymentId,
  packWorkbench,
} from "./draft-store.js";
import { ConfigError } from "./errors.js";
import { findTreeNode } from "./project-sections.js";

export const IDENTITY_VERSION = 1;
export const WORKBENCH_PROJECT_FORMAT = "f-logic-workbench-project";
export const WORKBENCH_PROJECT_VERSION = 1;
export const DEFAULT_PROJECT_NAME = "Локальный проект";

export const PROJECT_IDENTITY_NOTICE = Object.freeze({
  quota: "Сведения о проекте не записаны: локальное хранилище переполнено.",
  unavailable: "Сведения о проекте не записаны: локальное хранилище недоступно.",
  corrupt: "Запись сведений о проекте повреждена. Прежние данные не изменены.",
  "unknown-version": "Запись сведений о проекте неизвестной версии. Прежние данные не изменены.",
});

const IDENTITY_OWN = new Set(["version", "projectId", "name", "syncEnabled", "driveFileId"]);
const PROJECT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let idCounter = 0;

function fail(code, message) {
  throw new ConfigError(code, message);
}

function storageCode(error) {
  const name = String(error?.name ?? "");
  if (name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" || error?.code === 22 || error?.code === 1014) {
    return "quota";
  }
  return "unavailable";
}

export function projectIdentityStorageKey(pathname) {
  return `f-logic.project-identity.v1:${deploymentId(pathname)}`;
}

export function createProjectId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  idCounter += 1;
  const hex = (n) => n.toString(16).padStart(8, "0");
  const stamp = hex((Date.now() & 0xffffffff) ^ idCounter);
  return `${stamp.slice(0, 8)}-0000-4000-8000-${stamp}${hex(idCounter)}`.slice(0, 36);
}

export function readProjectName(value) {
  if (typeof value !== "string" || value.length < 1 || value.length > 120 || /[\u0000-\u001f]/.test(value)) {
    fail("invalid-name", "Имя проекта — строка от 1 до 120 символов без управящих знаков");
  }
  return value;
}

export function defaultProjectIdentity() {
  return {
    version: IDENTITY_VERSION,
    projectId: createProjectId(),
    name: DEFAULT_PROJECT_NAME,
    syncEnabled: false,
    driveFileId: "",
  };
}

export function normalizeProjectIdentity(input) {
  const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const next = defaultProjectIdentity();
  if (typeof source.projectId === "string" && PROJECT_ID_RE.test(source.projectId)) {
    next.projectId = source.projectId;
  }
  if (typeof source.name === "string") {
    try {
      next.name = readProjectName(source.name.trim());
    } catch {
      /* оставить имя по умолчанию */
    }
  }
  if (typeof source.syncEnabled === "boolean") next.syncEnabled = source.syncEnabled;
  if (typeof source.driveFileId === "string") next.driveFileId = source.driveFileId.trim();
  for (const [key, value] of Object.entries(source)) {
    if (IDENTITY_OWN.has(key)) continue;
    if (typeof value === "string" || typeof value === "boolean" || typeof value === "number") {
      next[key] = value;
    }
  }
  return next;
}

function copyIdentity(identity) {
  return normalizeProjectIdentity(identity);
}

function classifyIdentityRaw(raw) {
  if (raw == null) return { status: "empty", identity: null };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "corrupt", identity: null };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { status: "corrupt", identity: null };
  }
  if (parsed.version !== IDENTITY_VERSION) return { status: "unknown-version", identity: null };
  if (typeof parsed.projectId !== "string" || !PROJECT_ID_RE.test(parsed.projectId)) {
    return { status: "corrupt", identity: null };
  }
  return { status: "ok", identity: normalizeProjectIdentity(parsed) };
}

export function deriveProjectName(snapshot) {
  const node = findTreeNode(snapshot?.tree, snapshot?.active);
  if (node && typeof node.name === "string" && node.name.length > 0) {
    try {
      return readProjectName(node.name);
    } catch {
      /* см. имя по умолчанию */
    }
  }
  return DEFAULT_PROJECT_NAME;
}

/** Первичная запись для черновика без сохранённой идентичности. */
export function identityFromDraft(snapshot, options = {}) {
  const name = Object.hasOwn(options, "name") ? options.name : deriveProjectName(snapshot);
  return normalizeProjectIdentity({
    projectId: createProjectId(),
    name,
    syncEnabled: false,
    driveFileId: "",
  });
}

/** Новая независимая копия: новый ID, без привязки к файлу Drive, синхронизация выключена. */
export function forkProjectIdentity(identity) {
  const base = normalizeProjectIdentity(identity);
  return normalizeProjectIdentity({
    ...base,
    projectId: createProjectId(),
    driveFileId: "",
    syncEnabled: false,
  });
}

const FILE_NAME_BAD = /[<>:"/\\|?*\u0000-\u001f]/g;

export function projectFileBaseName(displayName) {
  const trimmed = String(displayName ?? "").trim().replace(FILE_NAME_BAD, "").replace(/\.+$/g, "");
  if (trimmed.length > 0) return trimmed.slice(0, 120);
  return "project";
}

/** Уникальное имя файла рядом с уже занятыми; отображаемое имя проекта не меняется. */
export function suggestProjectFileName(displayName, taken) {
  const names = new Set((taken ?? []).map((item) => String(item)));
  const base = projectFileBaseName(displayName);
  const first = `${base}.json`;
  if (!names.has(first)) return first;
  let index = 2;
  while (names.has(`${base} (${index}).json`)) index += 1;
  return `${base} (${index}).json`;
}

function workbenchBodyFromPacked(packed) {
  const body = {
    active: packed.active,
    tree: packed.tree,
    scheme: packed.scheme,
    scenario: packed.scenario,
  };
  if (packed.book) body.book = packed.book;
  return body;
}

export function encodeWorkbenchProject(identity, snapshot) {
  const packed = packWorkbench(snapshot);
  if (!packed) fail("invalid-project", "Снимок workbench неполный");
  const id = normalizeProjectIdentity(identity);
  const payload = {
    format: WORKBENCH_PROJECT_FORMAT,
    version: WORKBENCH_PROJECT_VERSION,
    identity: {
      projectId: id.projectId,
      name: id.name,
      syncEnabled: id.syncEnabled,
    },
    workbench: workbenchBodyFromPacked(packed),
  };
  if (id.driveFileId) payload.identity.driveFileId = id.driveFileId;
  return JSON.stringify(payload, null, 2);
}

export function decodeWorkbenchProject(text) {
  if (typeof text !== "string") return { ok: false, code: "invalid" };
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, code: "invalid" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, code: "invalid" };
  }
  if (parsed.format === DRAFT_FILE_FORMAT) {
    const draft = decodeDraftFile(text);
    if (!draft.ok) return draft;
    return {
      ok: true,
      legacy: "draft",
      identity: identityFromDraft(draft.snapshot),
      snapshot: draft.snapshot,
    };
  }
  if (parsed.format !== WORKBENCH_PROJECT_FORMAT) {
    return { ok: false, code: parsed.format ? "foreign-format" : "invalid" };
  }
  if (parsed.version !== WORKBENCH_PROJECT_VERSION) {
    return { ok: false, code: "unsupported-version" };
  }
  if (!parsed.identity || typeof parsed.identity !== "object" || Array.isArray(parsed.identity)) {
    return { ok: false, code: "invalid" };
  }
  let identity;
  try {
    identity = normalizeProjectIdentity({
      projectId: parsed.identity.projectId,
      name: parsed.identity.name,
      syncEnabled: parsed.identity.syncEnabled,
      driveFileId: parsed.identity.driveFileId ?? "",
    });
  } catch {
    return { ok: false, code: "invalid" };
  }
  if (identity.projectId !== parsed.identity.projectId) return { ok: false, code: "invalid" };
  const packed = packWorkbench({
    ...parsed.workbench,
    scheme: parsed.workbench?.scheme,
    scenario: parsed.workbench?.scenario,
    active: parsed.workbench?.active,
    tree: parsed.workbench?.tree,
    book: parsed.workbench?.book,
  });
  if (!packed) return { ok: false, code: "invalid" };
  return { ok: true, identity, snapshot: packed };
}

export function createProjectIdentitySession(options) {
  const local = options.local;
  const localError = options.localError ?? null;
  const key = projectIdentityStorageKey(options.pathname);
  const listeners = new Set();
  let current = defaultProjectIdentity();
  let notice = "";
  let loaded = false;

  function emit() {
    const state = { identity: copyIdentity(current), notice, key };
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
      current = defaultProjectIdentity();
      notice = PROJECT_IDENTITY_NOTICE[raw.code] ?? PROJECT_IDENTITY_NOTICE.unavailable;
      loaded = true;
      return { status: raw.code, identity: copyIdentity(current), notice, key };
    }
    const classified = classifyIdentityRaw(raw.value);
    if (classified.status === "empty") {
      loaded = true;
      return { status: "empty", identity: null, notice: "", key };
    }
    if (classified.status === "ok") {
      current = classified.identity;
      notice = "";
      loaded = true;
      return { status: "ok", identity: copyIdentity(current), notice, key };
    }
    notice = PROJECT_IDENTITY_NOTICE[classified.status] ?? "";
    loaded = true;
    return { status: classified.status, identity: null, notice, key };
  }

  function replace(identity) {
    current = normalizeProjectIdentity(identity);
    const written = writeRaw(JSON.stringify(current));
    notice = written.ok ? "" : (PROJECT_IDENTITY_NOTICE[written.code] ?? PROJECT_IDENTITY_NOTICE.unavailable);
    loaded = true;
    return { ok: written.ok, code: written.ok ? null : written.code, ...emit() };
  }

  function update(patch) {
    return replace({ ...current, ...(patch ?? {}) });
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function snapshot() {
    if (!loaded) load();
    return { identity: copyIdentity(current), notice, key };
  }

  return {
    load,
    replace,
    update,
    subscribe,
    snapshot,
    key,
    ensureFromDraft(snapshot) {
      const state = load();
      if (state.status === "ok" && state.identity) return { ok: true, identity: state.identity, created: false };
      if (state.status === "corrupt" || state.status === "unknown-version") {
        return { ok: false, code: state.status, identity: null, created: false };
      }
      const created = identityFromDraft(snapshot);
      const saved = replace(created);
      return { ok: saved.ok, code: saved.code, identity: copyIdentity(current), created: true };
    },
  };
}