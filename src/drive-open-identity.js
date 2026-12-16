/** Нормализация идентичности после открытия с Google Диска. */

import { forkProjectIdentity } from "./project-identity.js";

export function identityAfterDriveOpen(decoded, fileId, writable) {
  if (!writable) {
    const forked = forkProjectIdentity(decoded.identity);
    return { ...forked, syncEnabled: false, driveFileId: "" };
  }
  const syncEnabled = decoded.identity.syncEnabled === false ? false : true;
  return {
    ...decoded.identity,
    driveFileId: String(fileId ?? decoded.identity.driveFileId ?? ""),
    syncEnabled,
  };
}