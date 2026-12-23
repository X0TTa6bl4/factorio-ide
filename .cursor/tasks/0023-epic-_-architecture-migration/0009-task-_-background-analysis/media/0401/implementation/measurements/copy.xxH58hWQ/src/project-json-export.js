/** Скачивание JSON проекта с одним суффиксом .json в имени файла. */

import { encodeDraftFile } from "./draft-store.js";
import { encodeWorkbenchProject, projectFileBaseName } from "./project-identity.js";

export function projectDownloadFileName(displayName) {
  const base = projectFileBaseName(displayName);
  return base.endsWith(".json") ? base : `${base}.json`;
}

export function encodeProjectDownload(identity, snapshot, { draftOnly = false } = {}) {
  if (draftOnly || !identity?.projectId) {
    return encodeDraftFile(snapshot);
  }
  return encodeWorkbenchProject(identity, snapshot);
}

export function triggerBrowserDownload(doc, fileName, text) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = doc.createElement("a");
  link.href = url;
  link.download = fileName;
  doc.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}