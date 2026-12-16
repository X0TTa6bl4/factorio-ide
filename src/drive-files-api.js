/** Операции Drive API v3 для файлов проекта. Без токена и storage. */

export const DRIVE_PROJECT_MIME = "application/json";

const FILES = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

/**
 * @typedef {"network"|"auth"|"folder"|"quota"|"deleted"|"http"} DriveApiErrorKind
 */

/**
 * @param {Response|null} response
 * @param {unknown} cause
 * @returns {{ ok: false, kind: DriveApiErrorKind, status?: number, message?: string }}
 */
export function classifyDriveFailure(response, cause) {
  if (!response) {
    const name = String(cause?.name ?? "");
    if (name === "AbortError") return { ok: false, kind: "network", message: "Запрос прерван." };
    return { ok: false, kind: "network", message: "Сеть недоступна." };
  }
  const status = response.status;
  if (status === 401 || status === 403) {
    return { ok: false, kind: "auth", status, message: "Нет доступа к Google Диску." };
  }
  if (status === 404) {
    return { ok: false, kind: "deleted", status, message: "Файл или папка не найдены на Диске." };
  }
  if (status === 429) {
    return { ok: false, kind: "quota", status, message: "Превышен лимит запросов Google Диска." };
  }
  if (status === 400 && cause?.folderInvalid) {
    return { ok: false, kind: "folder", status, message: "Выбранная папка недоступна." };
  }
  return { ok: false, kind: "http", status, message: `Ошибка Google Диска (${status}).` };
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function multipartBody(name, mimeType, content) {
  const boundary = "fl_drive_boundary";
  const meta = JSON.stringify({ name, mimeType, parents: undefined });
  const body = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    meta.replace('"parents":undefined', "").replace(/,\s*$/, ""),
    `--${boundary}`,
    `Content-Type: ${mimeType}`,
    "",
    content,
    `--${boundary}--`,
  ].join("\r\n");
  return { boundary, body };
}

export function isDriveListableProjectCandidate(file) {
  const mime = String(file?.mimeType ?? "");
  if (mime === "application/vnd.google-apps.folder") return false;
  const name = String(file?.name ?? "");
  if (name.toLowerCase().endsWith(".json")) return true;
  if (mime === "application/json" || mime === "text/plain") return true;
  return false;
}

export function driveFileSyncWritable(file) {
  if (!file || typeof file !== "object") return false;
  if (file.capabilities && typeof file.capabilities === "object") {
    return file.capabilities.canEdit === true;
  }
  return file.canEdit === true;
}

function normalizeListedFile(item) {
  return {
    id: String(item.id ?? ""),
    name: String(item.name ?? ""),
    mimeType: String(item.mimeType ?? ""),
    modifiedTime: String(item.modifiedTime ?? ""),
    capabilities: item.capabilities && typeof item.capabilities === "object"
      ? { canEdit: item.capabilities.canEdit === true }
      : undefined,
  };
}

/**
 * @param {{ fetch: typeof fetch, accessToken: string, folderId: string, signal?: AbortSignal }} options
 */
/**
 * @param {{ fetch: typeof fetch, accessToken: string, folderId: string, signal?: AbortSignal }} options
 */
export async function verifyDriveFolderAccess(options) {
  const { fetch: http, accessToken, folderId, signal } = options;
  const fields = encodeURIComponent("id,mimeType,trashed,capabilities/canAddChildren");
  const url = `${FILES}/${encodeURIComponent(folderId)}?fields=${fields}&supportsAllDrives=true`;
  let response;
  try {
    response = await http(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    });
  } catch (error) {
    return classifyDriveFailure(null, error);
  }
  if (!response.ok) {
    const fail = classifyDriveFailure(response, response.status === 404 ? { folderInvalid: true } : null);
    if (response.status === 404) return { ...fail, kind: "folder" };
    return fail;
  }
  const body = await readJson(response);
  if (body?.mimeType !== "application/vnd.google-apps.folder") {
    return { ok: false, kind: "folder", message: "Выбранная папка недоступна." };
  }
  if (body.trashed === true) {
    return { ok: false, kind: "folder", message: "Папка находится в корзине Google Диска." };
  }
  if (body.capabilities && body.capabilities.canAddChildren === false) {
    return { ok: false, kind: "folder", message: "В выбранную папку нельзя сохранять файлы." };
  }
  return { ok: true };
}

export async function listChildFileNames(options) {
  const { fetch: http, accessToken, folderId, signal } = options;
  const q = encodeURIComponent(
    `'${folderId}' in parents and trashed=false and mimeType!='application/vnd.google-apps.folder'`,
  );
  const fields = encodeURIComponent("files(id,name,mimeType,modifiedTime,capabilities/canEdit),nextPageToken");
  const collected = [];
  let pageToken = "";
  do {
    const pagePart = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "";
    const url = `${FILES}?q=${q}&fields=${fields}&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${pagePart}`;
    let response;
    try {
      response = await http(url, {
        method: "GET",
        headers: { Authorization: `Bearer ${accessToken}` },
        signal,
      });
    } catch (error) {
      return classifyDriveFailure(null, error);
    }
    if (!response.ok) return classifyDriveFailure(response, null);
    const body = await readJson(response);
    const page = Array.isArray(body?.files) ? body.files : [];
    for (const item of page) {
      if (isDriveListableProjectCandidate(item)) collected.push(normalizeListedFile(item));
    }
    pageToken = typeof body?.nextPageToken === "string" ? body.nextPageToken : "";
  } while (pageToken);
  return {
    ok: true,
    names: collected.map((item) => item.name),
    files: collected.map((item) => ({ id: item.id, name: item.name })),
    entries: collected,
  };
}

/**
 * @param {{ fetch: typeof fetch, accessToken: string, fileId: string, signal?: AbortSignal }} options
 */
export async function getFileMetadata(options) {
  const { fetch: http, accessToken, fileId, signal } = options;
  const fields = encodeURIComponent("id,name,md5Checksum,modifiedTime,trashed,mimeType,capabilities/canEdit");
  const url = `${FILES}/${encodeURIComponent(fileId)}?fields=${fields}&supportsAllDrives=true`;
  let response;
  try {
    response = await http(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    });
  } catch (error) {
    return classifyDriveFailure(null, error);
  }
  if (!response.ok) return classifyDriveFailure(response, null);
  const body = await readJson(response);
  if (!body?.id) return classifyDriveFailure(response, null);
  return { ok: true, metadata: body };
}

/**
 * @param {{ fetch: typeof fetch, accessToken: string, fileId: string, signal?: AbortSignal }} options
 */
export async function downloadFileText(options) {
  const { fetch: http, accessToken, fileId, signal } = options;
  const url = `${FILES}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
  let response;
  try {
    response = await http(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    });
  } catch (error) {
    return classifyDriveFailure(null, error);
  }
  if (!response.ok) return classifyDriveFailure(response, null);
  try {
    const text = await response.text();
    return { ok: true, text };
  } catch (error) {
    return classifyDriveFailure(null, error);
  }
}

/**
 * @param {{ fetch: typeof fetch, accessToken: string, folderId: string, name: string, content: string, signal?: AbortSignal }} options
 */
export async function createProjectFile(options) {
  const { fetch: http, accessToken, folderId, name, content, signal } = options;
  const boundary = "fl_drive_boundary";
  const meta = JSON.stringify({
    name,
    mimeType: DRIVE_PROJECT_MIME,
    parents: [folderId],
  });
  const body = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    meta,
    `--${boundary}`,
    `Content-Type: ${DRIVE_PROJECT_MIME}`,
    "",
    content,
    `--${boundary}--`,
  ].join("\r\n");
  const url = `${UPLOAD}?uploadType=multipart&fields=id,name,md5Checksum,modifiedTime&supportsAllDrives=true`;
  let response;
  try {
    response = await http(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body,
      signal,
    });
  } catch (error) {
    return classifyDriveFailure(null, error);
  }
  if (!response.ok) {
    const fail = classifyDriveFailure(response, response.status === 404 ? { folderInvalid: true } : null);
    if (response.status === 404) return { ...fail, kind: "folder" };
    return fail;
  }
  const file = await readJson(response);
  if (!file?.id) return classifyDriveFailure(response, null);
  return { ok: true, file };
}

/**
 * @param {{ fetch: typeof fetch, accessToken: string, fileId: string, name?: string, content: string, signal?: AbortSignal }} options
 */
export async function updateProjectFile(options) {
  const { fetch: http, accessToken, fileId, name, content, signal } = options;
  const boundary = "fl_drive_boundary";
  const meta = JSON.stringify({ name, mimeType: DRIVE_PROJECT_MIME });
  const body = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    meta,
    `--${boundary}`,
    `Content-Type: ${DRIVE_PROJECT_MIME}`,
    "",
    content,
    `--${boundary}--`,
  ].join("\r\n");
  const url = `${UPLOAD}/${encodeURIComponent(fileId)}?uploadType=multipart&fields=id,name,md5Checksum,modifiedTime&supportsAllDrives=true`;
  let response;
  try {
    response = await http(url, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body,
      signal,
    });
  } catch (error) {
    return classifyDriveFailure(null, error);
  }
  if (!response.ok) {
    if (response.status === 404) return { ...classifyDriveFailure(response, null), kind: "deleted" };
    return classifyDriveFailure(response, null);
  }
  const file = await readJson(response);
  if (!file?.id) return classifyDriveFailure(response, null);
  return { ok: true, file };
}

/**
 * @param {{ fetch: typeof fetch, accessToken: string, fileId: string, name: string, signal?: AbortSignal }} options
 */
export async function renameDriveFile(options) {
  const { fetch: http, accessToken, fileId, name, signal } = options;
  const url = `${FILES}/${encodeURIComponent(fileId)}?fields=id,name&supportsAllDrives=true`;
  let response;
  try {
    response = await http(url, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name }),
      signal,
    });
  } catch (error) {
    return classifyDriveFailure(null, error);
  }
  if (!response.ok) {
    if (response.status === 404) return { ...classifyDriveFailure(response, null), kind: "deleted" };
    return classifyDriveFailure(response, null);
  }
  const file = await readJson(response);
  if (!file?.id) return classifyDriveFailure(response, null);
  return { ok: true, file };
}

/**
 * @param {{ fetch: typeof fetch, accessToken: string, fileId: string, signal?: AbortSignal }} options
 */
export async function trashDriveFile(options) {
  const { fetch: http, accessToken, fileId, signal } = options;
  const url = `${FILES}/${encodeURIComponent(fileId)}?supportsAllDrives=true`;
  let response;
  try {
    response = await http(url, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ trashed: true }),
      signal,
    });
  } catch (error) {
    return classifyDriveFailure(null, error);
  }
  if (!response.ok) {
    if (response.status === 404) return { ...classifyDriveFailure(response, null), kind: "deleted" };
    return classifyDriveFailure(response, null);
  }
  return { ok: true };
}
