/** Инкрементальные правки разбора: сдвиг диапазонов и кэш разделов. */

import { analyzeBlocks, visitBlocks } from "./config-blocks.js";
import { checkConfiguration } from "./config-check.js";

function cloneRange(range) {
  if (!range || !Number.isInteger(range.start)) return null;
  return { start: range.start, end: Number.isInteger(range.end) ? range.end : range.start };
}

function shiftRange(range, delta, at) {
  if (!range || delta === 0) return cloneRange(range);
  const start = range.start;
  const end = Number.isInteger(range.end) ? range.end : start;
  if (end < at) return cloneRange(range);
  const nextStart = start >= at ? start + delta : start;
  const nextEnd = end >= at ? end + delta : end;
  if (nextEnd < nextStart) return { start: nextStart, end: nextStart };
  return { start: nextStart, end: nextEnd };
}

function shiftTokenLike(value, delta, at) {
  if (!value || typeof value !== "object" || !Number.isInteger(value.start)) return value;
  return {
    ...value,
    start: value.start >= at ? value.start + delta : value.start,
    end: (value.end ?? value.start) >= at ? (value.end ?? value.start) + delta : (value.end ?? value.start),
  };
}

function shiftNode(node, delta, at) {
  if (!node || typeof node !== "object") return node;
  if (node.kind && node.range && !node.type) {
    const copy = { ...node };
    copy.range = shiftRange(copy.range, delta, at);
    return copy;
  }
  const copy = { ...node };
  if (copy.range) copy.range = shiftRange(copy.range, delta, at);
  if (Array.isArray(copy.fields)) {
    copy.fields = copy.fields.map((field) => shiftNode(field, delta, at));
  }
  if (copy.object) copy.object = shiftNode(copy.object, delta, at);
  if (copy.value && typeof copy.value === "object") copy.value = shiftNode(copy.value, delta, at);
  return copy;
}

function shiftTokens(tokens, delta, at) {
  if (!Array.isArray(tokens)) return tokens;
  return tokens.map((token) => shiftTokenLike(token, delta, at));
}

/** Правка не затрагивает внутренность лексем (только границы между токенами). */
export function editBetweenTokens(tokens, at, removedLength = 0) {
  if (!Array.isArray(tokens)) return false;
  const remEnd = at + Math.max(0, removedLength);
  for (const token of tokens) {
    if (!token || !Number.isInteger(token.start)) continue;
    const start = token.start;
    const end = token.end ?? start;
    if (removedLength === 0 && at >= start && at < end) return false;
    if (removedLength > 0) {
      if (remEnd > start && remEnd < end) return false;
      if (at > start && at < end) return false;
      const overlapStart = Math.max(at, start);
      const overlapEnd = Math.min(remEnd, end);
      if (overlapStart < overlapEnd && (overlapStart > start || overlapEnd < end)) return false;
    }
  }
  return true;
}

/** Чистая вставка или удаление текста в одной точке без замены середины. */
export function pureTextDelta(oldText, newText) {
  if (typeof oldText !== "string" || typeof newText !== "string") return null;
  if (oldText === newText) return { at: 0, delta: 0, inserted: "", removed: "" };
  let prefix = 0;
  const maxPrefix = Math.min(oldText.length, newText.length);
  while (prefix < maxPrefix && oldText[prefix] === newText[prefix]) prefix += 1;
  let oldTail = oldText.length;
  let newTail = newText.length;
  while (oldTail > prefix && newTail > prefix && oldText[oldTail - 1] === newText[newTail - 1]) {
    oldTail -= 1;
    newTail -= 1;
  }
  const removed = oldText.slice(prefix, oldTail);
  const inserted = newText.slice(prefix, newTail);
  if (removed.length > 0 && inserted.length > 0) return null;
  return { at: prefix, delta: inserted.length - removed.length, inserted, removed };
}

function shiftStructure(structure, newText, shiftedTokens, delta) {
  if (delta === 0 && structure) return structure;
  return analyzeBlocks(newText, { tokens: shiftedTokens, revision: structure?.revision ?? null });
}

export function shiftCheckedRanges(checked, newText, delta, at) {
  if (!checked || delta === 0) return checked;
  const tokens = shiftTokens(checked.tokens, delta, at);
  return {
    ...checked,
    diagnostics: (checked.diagnostics ?? []).map((item) => ({
      ...item,
      range: item.range ? shiftRange(item.range, delta, at) : null,
    })),
    statements: (checked.statements ?? []).map((statement) => shiftNode(statement, delta, at)),
    tokens,
    structure: shiftStructure(checked.structure, newText, tokens, delta),
  };
}

function whitespaceOnly(text) {
  return text === "" || /^\s*$/u.test(text);
}

export function adoptCheckedTextEdit(previous, oldText, newText, profileName = "base") {
  if (!previous || previous.profile !== profileName || previous.text !== oldText) return null;
  const delta = pureTextDelta(oldText, newText);
  if (!delta || !whitespaceOnly(delta.inserted) || !whitespaceOnly(delta.removed)) return null;
  const removedLength = delta.removed?.length ?? 0;
  if (!editBetweenTokens(previous.result?.tokens, delta.at, removedLength)) return null;
  const shifted = shiftCheckedRanges(previous.result, newText, delta.delta, delta.at);
  return {
    ...shifted,
    profile: profileName,
    adopted: true,
    delta,
  };
}

/** Сравнение разбора для тестов эквивалентности. */
export function checkedShape(checked) {
  const blocks = [];
  visitBlocks(checked?.structure?.blocks ?? [], (block) => {
    blocks.push({
      kind: block.kind,
      range: block.range ? { ...block.range } : null,
      type: block.type ?? null,
    });
  });
  const diagnostics = (checked?.diagnostics ?? []).map((item) => ({
    code: item.code,
    message: item.message,
    range: item.range ? { ...item.range } : null,
    field: item.field ?? null,
  })).sort((left, right) => (
    (left.range?.start ?? 0) - (right.range?.start ?? 0)
    || String(left.code).localeCompare(String(right.code))
  ));
  return { blocks, diagnostics };
}

export function createSectionBundleCache() {
  const byKey = new Map();
  return {
    get(cacheKey) {
      return byKey.get(cacheKey) ?? null;
    },
    set(cacheKey, entry) {
      byKey.set(cacheKey, entry);
    },
    clear() {
      byKey.clear();
    },
  };
}

/** Разбор одного раздела; результат без глобальной нумерации устройств. */
export function inspectSectionBundle(section, path, profile, annotate, bindingUses, portUses) {
  const checked = checkConfiguration(section.scheme, profile);
  const own = checked.diagnostics.map((item) => annotate(section, path, item, section.scheme));
  if (own.length > 0) {
    return {
      bundle: { section, path, checked, valid: false, uses: [], scripts: [], devices: [] },
      diagnostics: own,
    };
  }
  const events = checked.prepared.filter((item) => item.kind === "event" && item.name);
  const bindings = bindingUses(section, path, checked, events);
  if (bindings.diagnostics.length > 0) {
    return {
      bundle: { section, path, checked, valid: false, uses: [], scripts: [], devices: [] },
      diagnostics: bindings.diagnostics,
    };
  }
  const uses = [...portUses(checked), ...bindings.uses];
  return {
    bundle: {
      section,
      path,
      checked,
      valid: true,
      uses,
      scripts: bindings.scripts,
      devices: checked.prepared,
    },
    diagnostics: [],
  };
}