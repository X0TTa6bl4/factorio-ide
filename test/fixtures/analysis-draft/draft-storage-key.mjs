/** Ключ localStorage черновика (дубликат контракта без зависимости от src/). */

export function deploymentId(pathname) {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const nested = path.match(/^(.*?)\/(?:pages|ui|dev)(?:\/|$)/);
  if (nested) return nested[1] === "" ? "/" : nested[1];
  const trimmed = path.replace(/\/index\.html$/, "").replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function draftStorageKey(pathname, slot = "workbench") {
  return `f-logic.draft.v1:${deploymentId(pathname)}:${slot}`;
}

export function draftRecoveryStorageKey(pathname, slot = "workbench") {
  return `${draftStorageKey(pathname, slot)}:recovery`;
}