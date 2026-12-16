/** Первая запись черновика в новый файл на Google Диск. */

import { bindingConfigured } from "./drive-binding.js";
import {
  createProjectFile,
  listChildFileNames,
} from "./drive-files-api.js";
import {
  encodeWorkbenchProject,
  projectFileBaseName,
  readProjectName,
} from "./project-identity.js";

export const DRIVE_DRAFT_SAVE_NOTICE = Object.freeze({
  auth: "Нужно переподключить Google Диск.",
  folder: "Папка проектов недоступна.",
  connection: "Подключите Google Диск в настройках.",
  name: "Имя проекта недопустимо.",
  taken: "В папке уже есть файл с таким именем. Выберите другое имя.",
  network: "Не удалось записать на Google Диск.",
});

export function displayNameFileTaken(displayName, takenNames) {
  const fileName = `${projectFileBaseName(displayName)}.json`;
  return (takenNames ?? []).includes(fileName);
}

/**
 * @param {{ connection: object, bindingSession: object, fetch: typeof fetch, identity: object, snapshot: object, fileName?: string }} options
 */
export async function saveDraftAsCloudFile(options) {
  const { connection, bindingSession, fetch: http, identity, snapshot, fileName } = options;
  const binding = bindingSession.load().binding;
  if (!bindingConfigured(binding) || !binding.enabled || !binding.folderId) {
    return { ok: false, kind: "connection", message: DRIVE_DRAFT_SAVE_NOTICE.connection };
  }
  if (!connection.cloudRequestsAllowed()) {
    return { ok: false, kind: "auth", message: DRIVE_DRAFT_SAVE_NOTICE.auth };
  }
  const token = connection.getAccessToken();
  if (!token) return { ok: false, kind: "auth", message: DRIVE_DRAFT_SAVE_NOTICE.auth };
  let displayName;
  try {
    displayName = readProjectName(identity.name);
  } catch {
    return { ok: false, kind: "name", message: DRIVE_DRAFT_SAVE_NOTICE.name };
  }
  const listed = await listChildFileNames({
    fetch: http,
    accessToken: token,
    folderId: binding.folderId,
  });
  if (!listed.ok) {
    return { ok: false, kind: listed.kind ?? "network", message: listed.message ?? DRIVE_DRAFT_SAVE_NOTICE.network };
  }
  const baseFile = `${projectFileBaseName(displayName)}.json`;
  if (!fileName && listed.names.includes(baseFile)) {
    return { ok: false, kind: "taken", message: DRIVE_DRAFT_SAVE_NOTICE.taken };
  }
  const chosenName = fileName ?? baseFile;
  const content = encodeWorkbenchProject({ ...identity, syncEnabled: true }, snapshot);
  const created = await createProjectFile({
    fetch: http,
    accessToken: token,
    folderId: binding.folderId,
    name: chosenName,
    content,
  });
  if (!created.ok) {
    return { ok: false, kind: created.kind ?? "network", message: created.message ?? DRIVE_DRAFT_SAVE_NOTICE.network };
  }
  return {
    ok: true,
    file: created.file,
    fileName: chosenName,
    identity: {
      ...identity,
      name: displayName,
      driveFileId: created.file.id,
      syncEnabled: true,
    },
  };
}
