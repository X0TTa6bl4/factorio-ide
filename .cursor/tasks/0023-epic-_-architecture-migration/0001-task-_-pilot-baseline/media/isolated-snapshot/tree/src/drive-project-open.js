/** Список и загрузка проектов из папки Google Диска. Без DOM и токена в storage. */

import {
  downloadFileText,
  driveFileSyncWritable,
  getFileMetadata,
  listChildFileNames,
} from "./drive-files-api.js";
import { decodeWorkbenchProject } from "./project-identity.js";

export const DRIVE_OPEN_NOTICE = Object.freeze({
  auth: "Список недоступен: нужно переподключить Google Диск.",
  folder: "Папка проектов недоступна.",
  empty: "В выбранной папке нет файлов проекта.",
  invalid: "Файл повреждён или не является проектом f logic.",
  cancelled: "Открытие отменено.",
  network: "Не удалось прочитать проект: сеть недоступна.",
});

export function formatDriveListTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

/**
 * @param {Array<{ id: string, name: string, modifiedTime?: string }>} entries
 * @param {{ id: string, name: string, modifiedTime?: string }} entry
 */
export function projectListDisplayLabel(entries, entry) {
  const name = String(entry.name ?? "");
  const same = (entries ?? []).filter((item) => item.name === name);
  if (same.length <= 1) return name;
  const stamp = formatDriveListTime(entry.modifiedTime);
  const tail = String(entry.id ?? "").slice(-6);
  const parts = [name];
  if (stamp) parts.push(stamp);
  if (tail) parts.push(`…${tail}`);
  return parts.join(" · ");
}

export async function listDriveProjectEntries(options) {
  const listed = await listChildFileNames(options);
  if (!listed.ok) return listed;
  const entries = listed.entries ?? [];
  return {
    ok: true,
    entries: entries.map((entry) => ({
      ...entry,
      label: projectListDisplayLabel(entries, entry),
    })),
  };
}

export async function fetchDriveProjectPayload(options) {
  const { fetch: http, accessToken, fileId, signal } = options;
  const meta = await getFileMetadata({ fetch: http, accessToken, fileId, signal });
  if (!meta.ok) return meta;
  if (meta.metadata.trashed) {
    return { ok: false, kind: "deleted", message: "Файл удалён или недоступен." };
  }
  const body = await downloadFileText({ fetch: http, accessToken, fileId, signal });
  if (!body.ok) return body;
  const decoded = decodeWorkbenchProject(body.text);
  if (!decoded.ok) {
    return { ok: false, kind: "invalid", message: DRIVE_OPEN_NOTICE.invalid, code: decoded.code };
  }
  const writable = driveFileSyncWritable(meta.metadata);
  return {
    ok: true,
    decoded,
    metadata: meta.metadata,
    writable,
    fileId: String(meta.metadata.id ?? fileId),
  };
}

export function createDriveProjectOpen(options) {
  const connection = options.connection;
  const bindingSession = options.bindingSession;
  const http = options.fetch;
  let listController = null;
  let openController = null;

  function abortList() {
    listController?.abort();
    listController = null;
  }

  function abortOpen() {
    openController?.abort();
    openController = null;
  }

  async function ensureToken() {
    if (connection.getAccessToken()) return { ok: true };
    return { ok: false, reason: "auth", message: DRIVE_OPEN_NOTICE.auth };
  }

  async function refreshList() {
    abortList();
    listController = new AbortController();
    const signal = listController.signal;
    const tokenResult = await ensureToken();
    if (!tokenResult.ok) {
      if (tokenResult.reason === "cancelled") {
        return { ok: false, kind: "cancelled", message: DRIVE_OPEN_NOTICE.cancelled };
      }
      return {
        ok: false,
        kind: tokenResult.reason === "misconfigured" ? "auth" : "auth",
        message: tokenResult.message ?? DRIVE_OPEN_NOTICE.auth,
      };
    }
    const binding = bindingSession.load().binding;
    const folderId = binding?.folderId;
    if (!folderId) {
      return { ok: false, kind: "folder", message: DRIVE_OPEN_NOTICE.folder };
    }
    const listed = await listDriveProjectEntries({
      fetch: http,
      accessToken: connection.getAccessToken(),
      folderId,
      signal,
    });
    if (!listed.ok) {
      if (listed.kind === "network" && signal.aborted) {
        return { ok: false, kind: "cancelled", message: DRIVE_OPEN_NOTICE.cancelled };
      }
      return listed;
    }
    if (listed.entries.length === 0) {
      return { ok: true, entries: [], empty: true };
    }
    return { ok: true, entries: listed.entries, empty: false };
  }

  async function loadFile(fileId) {
    abortOpen();
    openController = new AbortController();
    const signal = openController.signal;
    const tokenResult = await ensureToken();
    if (!tokenResult.ok) {
      if (tokenResult.reason === "cancelled") {
        return { ok: false, kind: "cancelled", message: DRIVE_OPEN_NOTICE.cancelled };
      }
      return { ok: false, kind: "auth", message: tokenResult.message ?? DRIVE_OPEN_NOTICE.auth };
    }
    if (signal.aborted) {
      return { ok: false, kind: "cancelled", message: DRIVE_OPEN_NOTICE.cancelled };
    }
    const payload = await fetchDriveProjectPayload({
      fetch: http,
      accessToken: connection.getAccessToken(),
      fileId,
      signal,
    });
    if (!payload.ok && signal.aborted) {
      return { ok: false, kind: "cancelled", message: DRIVE_OPEN_NOTICE.cancelled };
    }
    return payload;
  }

  function cancelAll() {
    abortList();
    abortOpen();
  }

  return {
    refreshList,
    loadFile,
    cancelAll,
  };
}