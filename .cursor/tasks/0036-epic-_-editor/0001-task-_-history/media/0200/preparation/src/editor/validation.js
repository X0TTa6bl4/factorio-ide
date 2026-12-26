import { isValidUtf16Position, utf16Length } from "./utf16.js";

const VIEW_KEYS = ["anchor", "head", "scrollTop", "scrollLeft"];

const ORIGINS = new Set([
  "typing",
  "paste",
  "ime",
  "completion",
  "format",
  "undo",
  "redo",
]);

/**
 * @param {unknown} view
 * @param {string} text
 */
export function validateView(view, text) {
  if (view === null || typeof view !== "object" || Array.isArray(view)) {
    return false;
  }
  const keys = Object.keys(view);
  if (keys.length !== VIEW_KEYS.length) {
    return false;
  }
  for (const key of VIEW_KEYS) {
    if (!keys.includes(key)) {
      return false;
    }
    const value = view[key];
    if (!Number.isInteger(value) || value < 0) {
      return false;
    }
  }
  const len = utf16Length(text);
  if (!isValidUtf16Position(view.anchor, text) || !isValidUtf16Position(view.head, text)) {
    return false;
  }
  if (view.anchor > len || view.head > len) {
    return false;
  }
  return true;
}

/**
 * @param {unknown} edit
 * @param {string} text
 */
function validateSingleEdit(edit, text) {
  if (edit === null || typeof edit !== "object") {
    return false;
  }
  const { from, to, insert } = edit;
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    typeof insert !== "string"
  ) {
    return false;
  }
  const len = utf16Length(text);
  if (from < 0 || to < 0 || from > to || to > len) {
    return false;
  }
  if (!isValidUtf16Position(from, text) || !isValidUtf16Position(to, text)) {
    return false;
  }
  return true;
}

/**
 * @param {unknown} edits
 * @param {string} text
 */
export function validateEditList(edits, text) {
  if (!Array.isArray(edits) || edits.length === 0) {
    return false;
  }
  for (const edit of edits) {
    if (!validateSingleEdit(edit, text)) {
      return false;
    }
  }
  const sorted = [...edits].sort((a, b) => a.from - b.from || a.to - b.to);
  for (let i = 0; i < edits.length; i += 1) {
    if (edits[i].from !== sorted[i].from || edits[i].to !== sorted[i].to) {
      return false;
    }
  }
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].from < sorted[i - 1].to) {
      return false;
    }
    if (sorted[i].from === sorted[i - 1].from) {
      return false;
    }
  }
  return true;
}

/**
 * @param {unknown} span
 * @param {string} text
 */
export function validateSpan(span, text) {
  if (span === null || typeof span !== "object") {
    return false;
  }
  const { from, to } = span;
  if (!Number.isInteger(from) || !Number.isInteger(to)) {
    return false;
  }
  const len = utf16Length(text);
  if (from < 0 || to < 0 || from > to || to > len) {
    return false;
  }
  if (!isValidUtf16Position(from, text) || !isValidUtf16Position(to, text)) {
    return false;
  }
  return true;
}

/**
 * @param {unknown} origin
 */
export function validateOrigin(origin) {
  return typeof origin === "string" && ORIGINS.has(origin);
}

/**
 * @param {unknown} d
 */
export function pickD(d) {
  if (d === null || typeof d !== "object") {
    return null;
  }
  const { sectionId, kind, documentRevision } = d;
  if (
    typeof sectionId !== "string" ||
    typeof kind !== "string" ||
    !Number.isInteger(documentRevision)
  ) {
    return null;
  }
  return { sectionId, kind, documentRevision };
}

export function dEqual(a, b) {
  return (
    a.sectionId === b.sectionId &&
    a.kind === b.kind &&
    a.documentRevision === b.documentRevision
  );
}

/**
 * @param {unknown} scope
 */
export function validateScope(scope) {
  if (scope === null || typeof scope !== "object") {
    return false;
  }
  const keys = Object.keys(scope);
  if (keys.length !== 2 || !keys.includes("projectId") || !keys.includes("sessionId")) {
    return false;
  }
  return typeof scope.projectId === "string" && typeof scope.sessionId === "string";
}

/**
 * @param {unknown} limit
 */
export function validateHistoryLimit(limit) {
  return Number.isInteger(limit) && limit > 0;
}