/** Раскладка редактора в sessionStorage размещения. Черновик и прогон сюда не входят. */

import { deploymentId } from "../../src/draft-store.js";

const EDITORS = new Set(["code", "events"]);
const PHONES = new Set(["code", "events", "networks"]);
const LEGACY_PRIMARY = new Set(["overview"]);

export function layoutStorageKey(pathname) {
  return `f-logic.layout.v1:${deploymentId(pathname)}`;
}

export function emptyLayout() {
  return {
    version: 1,
    primary: null,
    networks: true,
    narrow: null,
    folders: null,
    signals: { global: true, local: true },
    diagnostic: null,
  };
}

export function editionOf(text) {
  const value = typeof text === "string" ? text : "";
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export function parseLayout(raw) {
  if (typeof raw !== "string" || raw === "") return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || parsed.version !== 1) return null;
  const layout = emptyLayout();
  if (EDITORS.has(parsed.primary)) layout.primary = parsed.primary;
  else if (LEGACY_PRIMARY.has(parsed.primary)) layout.primary = null;
  if (typeof parsed.networks === "boolean") layout.networks = parsed.networks;
  if (PHONES.has(parsed.narrow)) layout.narrow = parsed.narrow;
  else if (parsed.narrow === "overview") layout.narrow = null;
  if (Array.isArray(parsed.folders) && parsed.folders.every((id) => typeof id === "string")) {
    layout.folders = parsed.folders.slice();
  }
  if (parsed.signals && typeof parsed.signals === "object" && !Array.isArray(parsed.signals)) {
    if (typeof parsed.signals.global === "boolean") layout.signals.global = parsed.signals.global;
    if (typeof parsed.signals.local === "boolean") layout.signals.local = parsed.signals.local;
  }
  const diagnostic = parsed.diagnostic;
  if (diagnostic && typeof diagnostic === "object" && !Array.isArray(diagnostic)
    && diagnostic.open === true
    && typeof diagnostic.section === "string" && diagnostic.section !== ""
    && typeof diagnostic.edition === "string" && diagnostic.edition !== ""
    && Number.isInteger(diagnostic.revision) && diagnostic.revision >= 1) {
    layout.diagnostic = {
      open: true,
      section: diagnostic.section,
      edition: diagnostic.edition,
      revision: diagnostic.revision,
    };
  }
  return layout;
}

export function readLayout(storage, pathname) {
  if (!storage || typeof storage.getItem !== "function") return emptyLayout();
  try {
    const raw = storage.getItem(layoutStorageKey(pathname));
    if (raw === null || raw === "") return emptyLayout();
    return parseLayout(raw) ?? emptyLayout();
  } catch {
    return emptyLayout();
  }
}

export function serializeLayout(layout) {
  const body = {
    version: 1,
    networks: layout?.networks !== false,
    signals: {
      global: layout?.signals?.global !== false,
      local: layout?.signals?.local !== false,
    },
  };
  if (EDITORS.has(layout?.primary)) body.primary = layout.primary;
  if (PHONES.has(layout?.narrow)) body.narrow = layout.narrow;
  if (Array.isArray(layout?.folders)) body.folders = layout.folders.filter((id) => typeof id === "string");
  if (layout?.diagnostic?.open === true) {
    body.diagnostic = {
      open: true,
      section: layout.diagnostic.section,
      edition: layout.diagnostic.edition,
      revision: layout.diagnostic.revision,
    };
  }
  return body;
}

export function writeLayout(storage, pathname, layout) {
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    storage.setItem(layoutStorageKey(pathname), JSON.stringify(serializeLayout(layout)));
    return true;
  } catch {
    return false;
  }
}

export function chooseView({ primary, narrow, global, editors }) {
  const known = editors ?? EDITORS;
  let next = EDITORS.has(primary) ? primary : null;
  if (LEGACY_PRIMARY.has(primary) || (next && !known.has(next))) next = null;
  if (!next) next = known.has("code") ? "code" : "events";
  if (!known.has(next)) next = "code";
  let phone = PHONES.has(narrow) ? narrow : null;
  if (narrow === "overview" || (phone && phone !== "networks" && !known.has(phone))) phone = null;
  if (!phone) phone = next;
  return { primary: next, narrow: phone };
}

export function diagnosticMatches(saved, current) {
  if (!saved || saved.open !== true || current?.hasErrors !== true) return false;
  if (typeof current.section !== "string" || saved.section !== current.section) return false;
  if (typeof current.text !== "string" || saved.edition !== editionOf(current.text)) return false;
  if (!Number.isInteger(current.revision) || saved.revision !== current.revision) return false;
  return true;
}