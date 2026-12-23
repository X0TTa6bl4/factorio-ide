/** Состояние подключения Google Диска: токен и привязка в localStorage. Токен живёт до срока Google. */

import { bindingConfigured, normalizeDriveBinding } from "./drive-binding.js";

export const GOOGLE_DRIVE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/drive.readonly",
];

export function scopesString(scopes = GOOGLE_DRIVE_SCOPES) {
  return [...scopes].join(" ");
}

const DRIVE_TOKEN_VERSION = 1;
const DRIVE_TOKEN_SKEW_MS = 60_000;
const DRIVE_TOKEN_DEFAULT_EXPIRES_IN = 3600;

export function driveTokenStorageKey(deploymentPath) {
  return `f-logic.drive-token.v1:${deploymentPath}`;
}

export function readStoredDriveToken(storage, key, now = Date.now()) {
  if (!storage || !key) return null;
  let parsed;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (parsed?.version !== DRIVE_TOKEN_VERSION) return null;
  if (typeof parsed.accessToken !== "string" || !parsed.accessToken) return null;
  if (typeof parsed.accountSub !== "string" || !parsed.accountSub) return null;
  if (typeof parsed.expiresAt !== "number" || parsed.expiresAt <= now + DRIVE_TOKEN_SKEW_MS) {
    try {
      storage.removeItem(key);
    } catch {
      /* просроченная запись просто не используется */
    }
    return null;
  }
  return {
    accessToken: parsed.accessToken,
    accountSub: parsed.accountSub,
    expiresAt: parsed.expiresAt,
  };
}

function writeStoredDriveToken(storage, key, record) {
  if (!storage || !key) return;
  try {
    storage.setItem(key, JSON.stringify({ version: DRIVE_TOKEN_VERSION, ...record }));
  } catch {
    /* до закрытия вкладки токен остаётся в памяти соединения */
  }
}

function clearStoredDriveToken(storage, key) {
  if (!storage || !key) return;
  try {
    storage.removeItem(key);
  } catch {
    /* локальный сброс соединения важнее записи */
  }
}

export function connectionPhase({ binding, tokenActive }) {
  const normalized = normalizeDriveBinding(binding);
  if (!bindingConfigured(normalized)) return "unconfigured";
  if (!normalized.enabled) return "disconnected";
  if (tokenActive) return "active";
  return "needs-auth";
}

/**
 * @typedef {object} GoogleAuthResult
 * @property {boolean} ok
 * @property {string} [accessToken]
 * @property {"cancelled"|"error"|"misconfigured"} [reason]
 * @property {string} [message]
 */

/**
 * @typedef {object} GoogleAccountProfile
 * @property {string} email
 * @property {string} sub
 */

/**
 * @typedef {object} GoogleFolderPick
 * @property {string} id
 * @property {string} label
 */

export function createGoogleDriveConnection(options) {
  const bindingSession = options.bindingSession;
  const auth = options.auth;
  const picker = options.picker;
  const profile = options.profile;
  const folderAccess = options.folderAccess ?? null;
  const tokenStorage = options.tokenStorage ?? null;
  const tokenKey = options.tokenKey ?? "";
  const now = options.now ?? (() => Date.now());
  const listeners = new Set();

  let accessToken = "";
  let tokenAccountSub = "";

  function snapshot() {
    const loaded = bindingSession.load();
    return {
      binding: loaded.binding,
      notice: loaded.notice,
      status: loaded.status,
      phase: connectionPhase({ binding: loaded.binding, tokenActive: Boolean(accessToken) }),
      tokenActive: Boolean(accessToken),
    };
  }

  function emit() {
    const state = snapshot();
    for (const listener of listeners) listener(state);
    return state;
  }

  function clearToken() {
    accessToken = "";
    tokenAccountSub = "";
    clearStoredDriveToken(tokenStorage, tokenKey);
  }

  function setToken(token, accountSub, expiresIn) {
    accessToken = String(token ?? "");
    tokenAccountSub = String(accountSub ?? "");
    const seconds = Number(expiresIn) > 0 ? Number(expiresIn) : DRIVE_TOKEN_DEFAULT_EXPIRES_IN;
    writeStoredDriveToken(tokenStorage, tokenKey, {
      accessToken,
      accountSub: tokenAccountSub,
      expiresAt: now() + seconds * 1000,
    });
  }

  function restoreToken() {
    const record = readStoredDriveToken(tokenStorage, tokenKey, now());
    if (!record) return;
    const binding = normalizeDriveBinding(bindingSession.load().binding);
    if (bindingConfigured(binding) && binding.accountSub && binding.accountSub !== record.accountSub) {
      clearStoredDriveToken(tokenStorage, tokenKey);
      return;
    }
    accessToken = record.accessToken;
    tokenAccountSub = record.accountSub;
  }

  restoreToken();

  function getAccessToken() {
    return accessToken || null;
  }

  function cloudRequestsAllowed() {
    const { binding } = bindingSession.load();
    return Boolean(accessToken && normalizeDriveBinding(binding).enabled);
  }

  async function revokeActiveToken() {
    if (!accessToken) return;
    const token = accessToken;
    clearToken();
    try {
      await auth.revokeToken?.(token);
    } catch {
      /* отзыв необязателен для локального сброса */
    }
    emit();
  }

  /**
   * Первичное подключение: согласие Google и выбор папки.
   * Отмена не меняет сохранённую привязку.
   */
  async function connectCloud() {
    const before = bindingSession.load().binding;
    const tokenResult = await auth.requestToken({ prompt: "consent" });
    if (!tokenResult.ok) {
      clearToken();
      emit();
      return tokenResult;
    }
    const account = await profile.fetchAccount(tokenResult.accessToken);
    if (!account?.sub) {
      clearToken();
      emit();
      return { ok: false, reason: "error", message: "Не удалось определить аккаунт Google." };
    }

    const picked = await picker.pickFolder(tokenResult.accessToken);
    if (!picked?.id) {
      clearToken();
      emit();
      return { ok: false, reason: "cancelled" };
    }

    bindingSession.replace({
      version: before.version,
      enabled: true,
      accountEmail: account.email ?? "",
      accountSub: account.sub,
      folderId: picked.id,
      folderLabel: picked.label ?? "",
    });
    setToken(tokenResult.accessToken, account.sub, tokenResult.expiresIn);
    emit();
    return { ok: true };
  }

  /**
   * Восстановление токена для сохранённого аккаунта.
   */
  async function reconnect() {
    const { binding } = bindingSession.load();
    if (!bindingConfigured(binding)) {
      return { ok: false, reason: "error", message: "Папка Google Диска ещё не выбрана." };
    }
    const tokenResult = await auth.requestToken({ prompt: "" });
    if (!tokenResult.ok) {
      clearToken();
      emit();
      return tokenResult;
    }
    const account = await profile.fetchAccount(tokenResult.accessToken);
    if (!account?.sub || account.sub !== binding.accountSub) {
      clearToken();
      emit();
      return {
        ok: false,
        reason: "error",
        message: "Вход выполнен другим аккаунтом. Прежняя привязка папки сохранена.",
      };
    }
    bindingSession.update({ enabled: true });
    setToken(tokenResult.accessToken, account.sub, tokenResult.expiresIn);
    emit();
    return { ok: true };
  }

  async function disconnect() {
    await revokeActiveToken();
    const { binding } = bindingSession.load();
    if (bindingConfigured(binding)) {
      bindingSession.update({ enabled: false });
    }
    emit();
    return { ok: true };
  }

  async function ensureBoundAccountToken(binding) {
    if (accessToken && tokenAccountSub === binding.accountSub) {
      return { ok: true, accessToken };
    }
    const tokenResult = await auth.requestToken({ prompt: "" });
    if (!tokenResult.ok) {
      clearToken();
      emit();
      return tokenResult;
    }
    const account = await profile.fetchAccount(tokenResult.accessToken);
    if (!account?.sub) {
      clearToken();
      emit();
      return { ok: false, reason: "error", message: "Не удалось определить аккаунт Google." };
    }
    if (account.sub !== binding.accountSub) {
      clearToken();
      emit();
      return {
        ok: false,
        reason: "error",
        message: "Вход выполнен другим аккаунтом. Прежняя привязка папки сохранена.",
      };
    }
    setToken(tokenResult.accessToken, account.sub, tokenResult.expiresIn);
    return { ok: true, accessToken: tokenResult.accessToken };
  }

  /**
   * Смена папки для сохранённого аккаунта. Отмена и ошибка доступа не меняют привязку.
   */
  async function changeCloudFolder() {
    const before = normalizeDriveBinding(bindingSession.load().binding);
    if (!bindingConfigured(before)) {
      return { ok: false, reason: "error", message: "Папка Google Диска ещё не выбрана." };
    }

    const tokenResult = await ensureBoundAccountToken(before);
    if (!tokenResult.ok) return tokenResult;
    const token = tokenResult.accessToken;

    const picked = await picker.pickFolder(token);
    if (!picked?.id) {
      return { ok: false, reason: "cancelled" };
    }
    if (picked.id === before.folderId) {
      bindingSession.update({ enabled: true });
      emit();
      return { ok: true, changed: false };
    }

    if (folderAccess?.verify) {
      const verified = await folderAccess.verify(token, picked.id);
      if (!verified?.ok) {
        return {
          ok: false,
          reason: "error",
          kind: verified.kind ?? "folder",
          message: verified.message ?? "Выбранная папка недоступна. Прежнее место сохранено.",
        };
      }
    }

    bindingSession.replace({
      version: before.version,
      enabled: true,
      accountEmail: before.accountEmail,
      accountSub: before.accountSub,
      folderId: picked.id,
      folderLabel: picked.label ?? "",
    });
    setToken(token, before.accountSub, tokenResult.expiresIn);
    emit();
    return { ok: true, changed: true, folderId: picked.id };
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  bindingSession.subscribe(() => emit());

  return {
    connectCloud,
    reconnect,
    disconnect,
    changeCloudFolder,
    getAccessToken,
    cloudRequestsAllowed,
    subscribe,
    snapshot,
    clearToken,
  };
}
