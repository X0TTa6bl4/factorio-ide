/** Подсветка редакторов. Текст остаётся в textarea; слой только показывает цвета. */

import { tokenize } from "../src/config-grammar.js";
import { DISPLAY_PREFERENCES_EVENT } from "../src/preferences.js";
import {
  cumulativeLineHeight,
  lineStartOffsets,
  unionMeasureSpan,
  visibleLogicalLines,
} from "../ui/scripts/editor-line-viewport.js";

const CONFIG_WORDS = new Set([
  "group", "peers", "arithmetic", "decider", "constant", "selector",
  "event", "lamp", "storage", "station", "train", "new", "const", "true", "false", "null",
]);

const JS_WORDS = new Set([
  "export", "class", "extends", "function", "return", "if", "else", "for", "while",
  "do", "const", "let", "var", "new", "this", "true", "false", "null", "undefined",
  "break", "continue", "switch", "case", "default", "throw", "try", "catch", "finally",
  "import", "from", "public", "of", "in", "instanceof", "typeof", "void", "async", "await", "static",
]);

function markSignature(marks) {
  if (!Array.isArray(marks) || marks.length === 0) return "";
  return marks.map((item) => {
    const range = item?.range;
    const links = (item?.links ?? []).map((link) => (
      `${link?.role ?? ""}@${link?.start ?? ""}:${link?.end ?? ""}`
    )).join(",");
    const selected = item?.selected === true ? "s" : "";
    const precise = item?.precise === false ? "u" : "";
    return `${item?.code ?? ""}:${item?.binding ?? ""}:${selected}${precise}:${range?.start ?? ""}:${range?.end ?? ""}:${links}`;
  }).join("|");
}

function pushPart(parts, text, className) {
  if (!text) return;
  const last = parts.at(-1);
  if (last && last.className === className) last.text += text;
  else parts.push({ text, className });
}

export function paintConfiguration(text, diagnostics = [], options = {}) {
  const globalNames = options.globalNames instanceof Set
    ? options.globalNames
    : new Set(options.globalNames ?? []);
  const tokens = tokenize(text);
  const parts = [];
  let cursor = 0;
  tokens.forEach((token, index) => {
    pushPart(parts, text.slice(cursor, token.start), "");
    pushPart(parts, text.slice(token.start, token.end), configurationClass(tokens, index, globalNames));
    cursor = token.end;
  });
  pushPart(parts, text.slice(cursor), "");
  return placeIndexMarks(markDiagnostics(parts, diagnostics, text.length), options.indexes, text.length);
}

export function lineCharRange(text, fromLine, toLine) {
  if (!Number.isInteger(fromLine) || !Number.isInteger(toLine) || fromLine > toLine) return null;
  const lines = typeof text === "string" ? text.split("\n") : [];
  if (lines.length === 0) return { start: 0, end: 0, fromLine: 0, toLine: 0 };
  if (fromLine >= lines.length) return null;
  const to = Math.min(toLine, lines.length - 1);
  let start = 0;
  for (let index = 0; index < fromLine; index += 1) start += lines[index].length + 1;
  let end = start;
  for (let index = fromLine; index <= to; index += 1) {
    end += lines[index].length;
    if (index < lines.length - 1) end += 1;
  }
  return { start, end, fromLine, toLine: to };
}

function diagnosticOverlaps(item, start, end) {
  const spans = [];
  if (item?.range && Number.isInteger(item.range.start)) spans.push(item.range);
  for (const link of item?.links ?? []) {
    if (link && Number.isInteger(link.start)) spans.push(link);
  }
  return spans.some((range) => {
    const a = range.start;
    const b = range.end ?? range.start;
    return b > start && a < end;
  });
}

function shiftDiagnostic(item, offset, clipStart, clipEnd) {
  if (!diagnosticOverlaps(item, clipStart, clipEnd)) return null;
  const shiftRange = (range) => {
    if (!range || !Number.isInteger(range.start)) return range;
    return {
      ...range,
      start: range.start - offset,
      end: (range.end ?? range.start) - offset,
    };
  };
  return {
    ...item,
    range: shiftRange(item.range),
    links: (item.links ?? []).map((link) => ({ ...link, ...shiftRange(link) })),
  };
}

function splitPartsIntoLines(parts, text) {
  const lineCount = Math.max(1, text.split("\n").length);
  const buckets = Array.from({ length: lineCount }, () => []);
  let line = 0;
  for (const part of parts) {
    if (!part?.text) {
      if (line < lineCount) buckets[line].push(part);
      continue;
    }
    let local = 0;
    while (local < part.text.length && line < lineCount) {
      const next = part.text.indexOf("\n", local);
      if (next === -1) {
        buckets[line].push({ ...part, text: part.text.slice(local) });
        break;
      }
      buckets[line].push({ ...part, text: part.text.slice(local, next + 1) });
      line += 1;
      local = next + 1;
    }
  }
  return buckets.length === lineCount ? buckets : null;
}

function paintConfigurationLine(lineText, withNewline, diagnostics, lineStart, options) {
  const chunk = withNewline ? `${lineText}\n` : lineText;
  const end = lineStart + chunk.length;
  const clipDiags = (diagnostics ?? [])
    .map((item) => shiftDiagnostic(item, lineStart, lineStart, end))
    .filter(Boolean);
  const indexes = (options.indexes ?? [])
    .filter((item) => item.anchor >= lineStart && item.anchor < end)
    .map((item) => ({ ...item, anchor: item.anchor - lineStart }));
  const painted = paintConfiguration(chunk, clipDiags, { ...options, indexes });
  if (!withNewline && painted.length > 0) {
    const last = painted.at(-1);
    if (last?.text?.endsWith("\n")) {
      last.text = last.text.slice(0, -1);
      if (!last.text) painted.pop();
    }
  }
  return painted;
}

function oldLineIndexFor(newIndex, span) {
  const delta = span.lineDelta ?? 0;
  if (delta === 0) return newIndex;
  if (newIndex < span.from) return newIndex;
  return newIndex - delta;
}

/** Расширяет `to: -1` и другие «удаление с from» до последней строки. */
export function normalizePaintSpan(span, lineEnd) {
  if (!span || !Number.isInteger(span.from)) return null;
  const end = Number.isInteger(lineEnd) ? lineEnd : 0;
  if (span.from > end) return null;
  let to = span.to;
  if (!Number.isInteger(to) || to < span.from) to = end;
  else to = Math.min(to, end);
  const lineDelta = span.lineDelta ?? 0;
  const coreTo = Number.isInteger(span.to) && span.to >= span.from ? Math.min(span.to, end) : end;
  if (lineDelta === 0 && span.from <= 0 && coreTo >= end) return null;
  return { from: span.from, to, lineDelta };
}

function appendCopiedLineBuckets(out, lines, oldLines, oldBuckets, span, from, to) {
  for (let index = from; index <= to; index += 1) {
    const oldIndex = oldLineIndexFor(index, span);
    if (oldIndex < 0
      || oldIndex >= oldLines.length
      || oldLines[oldIndex] !== lines[index]
      || !oldBuckets[oldIndex]) return false;
    out.push(...oldBuckets[oldIndex]);
  }
  return true;
}

/** Перекраска затронутых строк без tokenize всего документа. */
export function paintConfigurationSpan(text, diagnostics, span, priorParts, priorText, options = {}, priorBuckets = null) {
  if (!Array.isArray(priorParts) || priorParts.length === 0) return null;
  if (typeof priorText !== "string" || typeof text !== "string") return null;
  const lines = text.split("\n");
  const lineCount = Math.max(1, lines.length);
  const lineEnd = lineCount - 1;
  const normalized = normalizePaintSpan(span, lineEnd);
  if (!normalized) return null;
  const expand = 1;
  const from = Math.max(0, normalized.from - expand);
  const to = Math.min(lineEnd, normalized.to + expand + Math.max(0, normalized.lineDelta));
  const oldLines = priorText.split("\n");
  const oldBuckets = priorBuckets ?? splitPartsIntoLines(priorParts, priorText);
  if (!oldBuckets) return null;
  const out = [];
  if (from > 0 && !appendCopiedLineBuckets(out, lines, oldLines, oldBuckets, normalized, 0, from - 1)) return null;
  for (let index = from; index <= to; index += 1) {
    const range = lineCharRange(text, index, index);
    if (!range) return null;
    out.push(...paintConfigurationLine(
      lines[index],
      index < lineEnd,
      diagnostics,
      range.start,
      options,
    ));
  }
  if (to < lineEnd && !appendCopiedLineBuckets(out, lines, oldLines, oldBuckets, normalized, to + 1, lineEnd)) return null;
  return out;
}

function stripDiagnosticClasses(className) {
  if (!className) return "";
  return String(className)
    .split(/\s+/u)
    .filter((name) => name && !name.startsWith("err"))
    .join(" ");
}

function repaintDiagnosticsOnParts(parts, diagnostics, length, options = {}) {
  const syntax = parts.map((part) => {
    if (indexMark(part)) return part;
    return { ...part, className: stripDiagnosticClasses(part.className) };
  });
  return placeIndexMarks(
    markDiagnostics(syntax, diagnostics, length),
    options.indexes,
    length,
  );
}

function markDiagnostics(parts, diagnostics, length) {
  const intervals = [];
  const points = [];
  const addSpan = (range, selected, role) => {
    if (!range || !Number.isInteger(range.start)) return;
    const start = clampOffset(range.start, length);
    const end = clampOffset(range.end ?? start, length);
    if (end > start) intervals.push({ start: Math.min(start, end), end: Math.max(start, end), selected, role });
    else points.push({ at: start, selected });
  };
  for (const item of diagnostics) {
    const selected = item?.selected === true;
    if (item?.precise !== false) addSpan(item?.range, selected, "primary");
    for (const link of item?.links ?? []) addSpan(link, selected, "related");
  }
  if (intervals.length === 0 && points.length === 0) return parts;
  const hidden = new Set();
  for (const point of points) {
    if (intervals.some((span) => point.at > span.start && point.at < span.end)) hidden.add(point);
  }
  const visiblePoints = points.filter((point) => !hidden.has(point));
  const out = [];
  let offset = 0;
  const emitPoint = (at) => {
    const found = visiblePoints.filter((point) => point.at === at);
    if (found.length === 0) return;
    const selected = found.some((point) => point.selected);
    pushMarked(out, "", selected ? "err-point err-selected" : "err-point");
    for (let index = visiblePoints.length - 1; index >= 0; index -= 1) {
      if (visiblePoints[index].at === at) visiblePoints.splice(index, 1);
    }
  };
  const classAt = (abs) => {
    const names = [];
    const covering = (role) => intervals.filter((span) => span.role === role && abs >= span.start && abs < span.end);
    const chosen = (role) => {
      const found = covering(role);
      return found.find((span) => span.selected) ?? found[0];
    };
    const primary = chosen("primary");
    const related = chosen("related");
    if (primary) names.push("err", primary.selected ? "err-selected" : "");
    if (related) names.push("err-related", related.selected ? "err-selected" : "");
    return names.filter(Boolean);
  };
  for (const part of parts) {
    emitPoint(offset);
    if (!part.text) continue;
    const cuts = new Set([0, part.text.length]);
    for (const span of intervals) {
      if (span.start > offset && span.start < offset + part.text.length) cuts.add(span.start - offset);
      if (span.end > offset && span.end < offset + part.text.length) cuts.add(span.end - offset);
    }
    for (const point of visiblePoints) {
      if (point.at > offset && point.at < offset + part.text.length) cuts.add(point.at - offset);
    }
    let previous = 0;
    for (const cut of [...cuts].sort((left, right) => left - right)) {
      if (cut <= previous) continue;
      emitPoint(offset + previous);
      const className = [part.className, ...classAt(offset + previous)].filter(Boolean).join(" ");
      pushMarked(out, part.text.slice(previous, cut), className);
      previous = cut;
    }
    offset += part.text.length;
  }
  emitPoint(offset);
  for (const point of [...visiblePoints].sort((left, right) => left.at - right.at)) emitPoint(point.at);
  return out;
}

function indexMark(part) {
  return part.text.length === 0 && String(part.className).split(/\s+/u).includes("fl-index-anchor");
}

function placeIndexMarks(parts, indexes, length) {
  const marks = [];
  for (const item of indexes ?? []) {
    if (!item || !Number.isInteger(item.anchor) || typeof item.label !== "string" || item.label === "") continue;
    marks.push({
      anchor: Math.max(0, Math.min(length, item.anchor)),
      label: item.label,
    });
  }
  if (marks.length === 0) return parts;
  marks.sort((left, right) => left.anchor - right.anchor || (left.label < right.label ? -1 : left.label > right.label ? 1 : 0));
  const out = [];
  let offset = 0;
  let cursor = 0;
  const emit = (at) => {
    while (cursor < marks.length && marks[cursor].anchor === at) {
      out.push({ text: "", className: "fl-index-anchor", label: marks[cursor].label });
      cursor += 1;
    }
  };
  emit(0);
  for (const part of parts) {
    if (!part.text) {
      emit(offset);
      out.push(part);
      continue;
    }
    let local = 0;
    while (local < part.text.length) {
      emit(offset + local);
      const rest = part.text.length - local;
      const distance = cursor < marks.length ? marks[cursor].anchor - (offset + local) : rest;
      const take = Math.min(rest, distance);
      if (take <= 0) {
        out.push({ text: part.text.slice(local), className: part.className });
        local = part.text.length;
        break;
      }
      out.push({ text: part.text.slice(local, local + take), className: part.className });
      local += take;
    }
    offset += part.text.length;
  }
  emit(offset);
  return out;
}

function clampOffset(value, length) {
  const number = Number.isInteger(value) ? value : 0;
  return Math.max(0, Math.min(length, number));
}

function pushMarked(parts, text, className) {
  const point = String(className).split(" ").includes("err-point");
  if (!text && !point) return;
  const last = parts.at(-1);
  if (text && last && last.className === className) {
    last.text += text;
    return;
  }
  parts.push({ text, className });
}

function configurationClass(tokens, index, globalNames = new Set()) {
  const token = tokens[index];
  if (token.type === "comment") return "cmt";
  if (token.type === "string") return "str";
  if (token.type === "number") return "num";
  if (token.type !== "ident") return "";
  if (tokens[index + 1]?.type === ":") return "prop";
  if (tokens[index - 1]?.type === ".") return "path";
  if (CONFIG_WORDS.has(token.value)) return "kw";
  if (/^[A-Z]/u.test(token.value)) return "type";
  if (globalNames.has(token.value)) return "net-global";
  return "";
}

export function paintJavaScript(text, diagnostics = []) {
  const parts = [];
  let index = 0;
  while (index < text.length) {
    const rest = text.slice(index);
    if (rest.startsWith("//")) {
      const end = text.indexOf("\n", index);
      const stop = end === -1 ? text.length : end;
      pushPart(parts, text.slice(index, stop), "cmt");
      index = stop;
      continue;
    }
    if (rest.startsWith("/*")) {
      const end = text.indexOf("*/", index + 2);
      const stop = end === -1 ? text.length : end + 2;
      pushPart(parts, text.slice(index, stop), "cmt");
      index = stop;
      continue;
    }
    const quote = text[index];
    if (quote === "\"" || quote === "'" || quote === "`") {
      let cursor = index + 1;
      while (cursor < text.length) {
        if (text[cursor] === "\\") {
          cursor += 2;
          continue;
        }
        if (text[cursor] === quote) {
          cursor += 1;
          break;
        }
        if (quote !== "`" && text[cursor] === "\n") break;
        cursor += 1;
      }
      pushPart(parts, text.slice(index, cursor), "str");
      index = cursor;
      continue;
    }
    if (/\s/u.test(text[index])) {
      let cursor = index + 1;
      while (cursor < text.length && /\s/u.test(text[cursor])) cursor += 1;
      pushPart(parts, text.slice(index, cursor), "");
      index = cursor;
      continue;
    }
    if (/\d/u.test(text[index])) {
      const number = /^\d+(?:\.\d+)?/u.exec(rest);
      pushPart(parts, number[0], "num");
      index += number[0].length;
      continue;
    }
    const ident = /^[A-Za-z_$][A-Za-z0-9_$]*/u.exec(rest);
    if (ident) {
      const word = ident[0];
      let className = "";
      if (JS_WORDS.has(word)) className = "kw";
      else if (/^\s*:/u.test(text.slice(index + word.length))) className = "prop";
      else if (/^\s*\(/u.test(text.slice(index + word.length))) className = "method";
      else if (text[index - 1] === ".") className = "path";
      else if (/^[A-Z]/u.test(word)) className = "type";
      pushPart(parts, word, className);
      index += word.length;
      continue;
    }
    pushPart(parts, text[index], "");
    index += 1;
  }
  return markDiagnostics(parts, diagnostics, text.length);
}

export function blockMarkLines(text, diagnostics = []) {
  const source = typeof text === "string" ? text : "";
  const lines = [];
  for (const item of diagnostics ?? []) {
    if (item?.binding !== "block") continue;
    const link = (item.links ?? []).find((entry) => entry?.role === "block" && Number.isInteger(entry.start));
    const at = link ? link.start : (Number.isInteger(item.range?.start) ? item.range.start : null);
    if (at == null) continue;
    const line = source.slice(0, Math.max(0, Math.min(source.length, at))).split("\n").length;
    if (!lines.includes(line)) lines.push(line);
  }
  return lines;
}

function cssPx(value) {
  return `${Math.round(value * 1000) / 1000}px`;
}

/** Ниже порога отрисовывается весь документ, как раньше. */
export const VIRTUAL_MIN_LINES = 64;

function shouldVirtualize(lineCount, literal) {
  return !literal && lineCount >= VIRTUAL_MIN_LINES;
}

function viewportPad(className, height) {
  if (!(height > 0)) return null;
  const pad = document.createElement("span");
  pad.className = className;
  pad.style.display = "block";
  pad.style.height = cssPx(height);
  pad.style.pointerEvents = "none";
  pad.setAttribute?.("aria-hidden", "true");
  return pad;
}

function lineUnit(style) {
  const line = Number.parseFloat(style.lineHeight);
  if (Number.isFinite(line) && line > 0) return line;
  const fontSize = Number.parseFloat(style.fontSize);
  if (Number.isFinite(fontSize) && fontSize > 0) return fontSize * 1.9;
  return 22.8;
}

function boxEdge(style, edge) {
  const value = Number.parseFloat(style[edge]);
  return Number.isFinite(value) ? value : 0;
}

export function gutterNumberWidth(lineCount) {
  return Math.max(2, String(Math.max(1, lineCount)).length);
}

export function applyGutterLineWidth(gutter, lineCount) {
  if (!gutter) return;
  const count = Math.max(1, lineCount);
  const digits = gutterNumberWidth(count);
  gutter.dataset.lineCount = String(count);
  const ch = `${Math.max(2.5, digits + 0.5)}ch`;
  gutter.style.setProperty("--fl-gutter-ch", ch);
}

function paintGutter(gutter, text, diagnostics, heights = null, unit = 0, viewport = null) {
  const source = typeof text === "string" ? text : "";
  const marked = new Set(blockMarkLines(source, diagnostics));
  const count = Math.max(1, source.split("\n").length);
  applyGutterLineWidth(gutter, count);
  const pad = gutterNumberWidth(count);
  const wrapping = Array.isArray(heights);
  const from = viewport ? Math.max(0, viewport.from) : 0;
  const to = viewport ? Math.min(count - 1, viewport.to) : count - 1;
  gutter.replaceChildren();
  if (viewport?.topPad > 0) {
    const top = viewportPad("fl-editor__pad-top", viewport.topPad);
    if (top) gutter.append(top);
  }
  for (let index = from; index <= to; index += 1) {
    const row = document.createElement("span");
    if (marked.has(index + 1)) row.className = "fl-gutter-mark";
    row.textContent = String(index + 1).padStart(pad, "0");
    if (wrapping) {
      const lines = unit > 0 ? Math.max(1, Math.round((heights[index] ?? unit) / unit)) : 1;
      row.style.flex = "none";
      row.style.height = cssPx(lines * unit);
      row.style.lineHeight = cssPx(unit);
    }
    gutter.append(row);
    if (index < count - 1) {
      if (wrapping) {
        const hidden = document.createElement("span");
        hidden.className = "fl-editor__break";
        hidden.textContent = "\n";
        gutter.append(hidden);
      } else gutter.append("\n");
    }
  }
  if (viewport?.bottomPad > 0) {
    const bottom = viewportPad("fl-editor__pad-bottom", viewport.bottomPad);
    if (bottom) gutter.append(bottom);
  }
}

function indexNode(part) {
  const anchor = document.createElement("span");
  anchor.className = part.className;
  const badge = document.createElement("span");
  badge.className = "fl-combinator-index";
  badge.textContent = part.label ?? "";
  anchor.append(badge);
  return anchor;
}

export function fillPaint(layer, parts) {
  layer.replaceChildren(...parts.map((part) => {
    if (indexMark(part)) return indexNode(part);
    if (!part.className) return document.createTextNode(part.text);
    const span = document.createElement("span");
    span.className = part.className;
    span.textContent = part.text;
    return span;
  }));
}

function fillFlatViewport(layer, parts, viewport, fieldLines, priorDom, reuse = {}) {
  const text = parts.map((part) => part.text).join("");
  const starts = lineStartOffsets(text);
  const lineCount = Math.max(1, starts.length);
  const from = Math.max(0, viewport.from);
  const to = Math.min(lineCount - 1, viewport.to);
  const windowStart = starts[from] ?? 0;
  const windowEnd = to + 1 < starts.length ? starts[to + 1] : text.length;
  const atoms = atomsForWindow(atomsOf(parts), windowStart, windowEnd);
  const nextDom = priorDom?.slice() ?? new Array(lineCount).fill(null);
  const fragment = document.createDocumentFragment();
  const top = viewportPad("fl-editor__pad-top", viewport.topPad);
  if (top) fragment.append(top);
  for (let lineIndex = from; lineIndex <= to; lineIndex += 1) {
    const start = starts[lineIndex] ?? 0;
    const end = lineIndex + 1 < starts.length ? starts[lineIndex + 1] : text.length;
    const atEnd = lineIndex === lineCount - 1;
    const first = lineIndex === 0;
    const lineText = fieldLines[lineIndex] ?? "";
    const key = flatLineKey(lineText);
    const prior = findFlatLineEntry(priorDom, lineIndex, lineText, reuse.lineDelta ?? 0);
    if (prior?.root) {
      fragment.append(prior.root);
      nextDom[lineIndex] = prior;
      continue;
    }
    const row = document.createElement("span");
    row.className = "fl-editor__flat-line";
    row.dataset.line = String(lineIndex + 1);
    for (const node of nodesForRange(atoms, start, end, text.length, atEnd, first)) {
      row.append(node);
    }
    const entry = { key, root: row };
    nextDom[lineIndex] = entry;
    fragment.append(row);
  }
  const bottom = viewportPad("fl-editor__pad-bottom", viewport.bottomPad);
  if (bottom) fragment.append(bottom);
  layer.replaceChildren(fragment);
  const live = to >= from ? to - from + 1 : 0;
  return { liveRows: live, paintLines: live, dom: nextDom };
}

function pointSpan(className) {
  const span = document.createElement("span");
  span.className = className;
  return span;
}

function atomsForWindow(atoms, start, end) {
  return atoms.filter((atom) => {
    if (atom.kind === "text") return atom.at < end && atom.end > start;
    return atom.at >= start && atom.at <= end;
  });
}

function flatLineKey(lineText) {
  return lineText;
}

function findFlatLineEntry(priorDom, lineIndex, lineText, lineDelta) {
  const key = flatLineKey(lineText);
  const at = (index) => {
    const entry = priorDom?.[index];
    return entry?.key === key && entry.root ? entry : null;
  };
  return at(lineIndex) ?? (lineDelta ? at(lineIndex - lineDelta) : null);
}

function atomsOf(parts) {
  const atoms = [];
  let offset = 0;
  for (const part of parts) {
    if (indexMark(part)) {
      atoms.push({ kind: "index", className: part.className, label: part.label, at: offset });
      continue;
    }
    const point = part.text.length === 0 && String(part.className).split(/\s+/u).includes("err-point");
    if (point) {
      atoms.push({ kind: "point", className: part.className, at: offset });
      continue;
    }
    if (!part.text) continue;
    atoms.push({
      kind: "text",
      text: part.text,
      className: part.className,
      at: offset,
      end: offset + part.text.length,
    });
    offset += part.text.length;
  }
  return atoms;
}

function nodesForRange(atoms, start, end, length, atEnd, first = false) {
  const nodes = [];
  for (const atom of atoms) {
    if (atom.kind === "index") {
      const show = atom.at === end
        || (atom.at > start && atom.at < end)
        || (first && atom.at === start && atom.at !== end);
      if (show) nodes.push(indexNode(atom));
      continue;
    }
    if (atom.kind === "point") {
      const inside = start === end
        ? atom.at === start
        : (atom.at >= start && atom.at < end) || (atEnd && atom.at === end && end === length);
      if (inside) nodes.push(pointSpan(atom.className));
      continue;
    }
    if (atom.end <= start || atom.at >= end) continue;
    const from = Math.max(0, start - atom.at);
    const to = Math.min(atom.text.length, end - atom.at);
    const text = atom.text.slice(from, to);
    if (!text) continue;
    if (!atom.className) nodes.push(document.createTextNode(text));
    else {
      const span = document.createElement("span");
      span.className = atom.className;
      span.textContent = text;
      nodes.push(span);
    }
  }
  return nodes;
}

function lineTop(node, index) {
  const range = document.createRange();
  range.setStart(node, index);
  range.setEnd(node, index + 1);
  return range.getBoundingClientRect().top;
}

function sameVisualLine(left, right) {
  return Math.abs(left - right) <= 1;
}

function lineBreaks(line, probe) {
  if (line.length === 0) return [0];
  probe.textContent = line;
  const node = probe.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) return [line.length];
  const first = lineTop(node, 0);
  if (sameVisualLine(first, lineTop(node, line.length - 1))) return [line.length];
  const ends = [];
  let start = 0;
  let guard = 0;
  while (start < line.length && guard <= line.length) {
    guard += 1;
    const top = lineTop(node, start);
    if (sameVisualLine(top, lineTop(node, line.length - 1))) {
      ends.push(line.length);
      break;
    }
    let low = start;
    let high = line.length - 1;
    let best = start;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (sameVisualLine(lineTop(node, mid), top)) {
        best = mid;
        low = mid + 1;
      } else high = mid - 1;
    }
    const end = Math.min(line.length, best + 1);
    ends.push(end);
    start = end > start ? end : start + 1;
  }
  return ends.length ? ends : [line.length];
}

function rowFromLine(line, ends, offset, index, lineCount, unit) {
  let local = 0;
  const segments = ends.map((end) => {
    const segment = { start: offset + local, end: offset + end };
    local = end;
    return segment;
  });
  if (segments.length === 0) segments.push({ start: offset, end: offset });
  return {
    segments,
    height: segments.length * unit,
    newline: index < lineCount - 1,
  };
}

export function changedLineSpan(prev, next) {
  if (typeof prev !== "string" || typeof next !== "string") return { from: 0, to: Number.MAX_SAFE_INTEGER };
  if (prev === next) return null;
  const prevLines = prev.split("\n");
  const nextLines = next.split("\n");
  let start = 0;
  const minLen = Math.min(prevLines.length, nextLines.length);
  while (start < minLen && prevLines[start] === nextLines[start]) start += 1;
  let prevEnd = prevLines.length - 1;
  let nextEnd = nextLines.length - 1;
  while (prevEnd >= start && nextEnd >= start && prevLines[prevEnd] === nextLines[nextEnd]) {
    prevEnd -= 1;
    nextEnd -= 1;
  }
  const lineDelta = nextLines.length - prevLines.length;
  if (prevLines.length !== nextLines.length) {
    if (start > nextEnd) return { from: 0, to: -1, lineDelta };
    return { from: start, to: nextEnd, lineDelta };
  }
  if (start > nextEnd) return null;
  return { from: start, to: nextEnd, lineDelta: 0 };
}

function lineCacheEntry(store, priorLines, index, line, lineDelta) {
  if (!store) return null;
  const direct = store[index];
  if (direct && direct.text === line) return direct;
  if (!lineDelta || !priorLines) return null;
  const shifted = index - lineDelta;
  if (shifted >= 0 && shifted < priorLines.length) {
    const entry = priorLines[shifted];
    if (entry && entry.text === line) return entry;
  }
  return null;
}

function spanMustMeasure(span, index, lineEnd = null) {
  if (span == null) return true;
  const end = Number.isInteger(lineEnd) ? lineEnd : null;
  const normalized = end == null ? span : (normalizePaintSpan(span, end) ?? span);
  const to = normalized.to;
  return index >= normalized.from && index <= to;
}

/** Максимум текстов строк вне актуального документа при той же геометрии переноса. */
export const WRAP_TEXT_HISTORY_MAX = 8192;
/**
 * Предел суммарного веса архива `textHistory` в условных единицах:
 * длина строки (кодовые единицы) + число элементов `ends` + {@link WRAP_TEXT_HISTORY_ENTRY_OVERHEAD} на запись.
 * Не оценка размера JS-кучи; позиционный кэш и `textEnds` учитываются отдельно.
 */
export const WRAP_TEXT_HISTORY_WEIGHT_MAX = 2_000_000;
/** Фиксированная добавка к весу каждой записи архива. */
export const WRAP_TEXT_HISTORY_ENTRY_OVERHEAD = 1;

export function textHistoryEntryWeight(line, ends) {
  const endsLen = Array.isArray(ends) ? ends.length : 0;
  return line.length + endsLen + WRAP_TEXT_HISTORY_ENTRY_OVERHEAD;
}

/** Записи архива и суммарный вес — один объект, разделяемый зеркалированными кэшами. */
export function createWrapTextHistoryState() {
  return { entries: new Map(), weight: 0 };
}

function dropOldestTextHistory(history, weightRef) {
  const oldest = history.keys().next().value;
  if (oldest === undefined) return;
  weightRef.total -= textHistoryEntryWeight(oldest, history.get(oldest));
  history.delete(oldest);
}

function rememberTextHistory(cache, line, ends, skip) {
  const archive = cache?.textHistory;
  const history = archive?.entries;
  if (!history || skip?.has(line)) return;
  const entryWeight = textHistoryEntryWeight(line, ends);
  if (entryWeight > WRAP_TEXT_HISTORY_WEIGHT_MAX) return;
  const weightRef = { total: archive.weight ?? 0 };
  if (history.has(line)) {
    weightRef.total -= textHistoryEntryWeight(line, history.get(line));
    history.delete(line);
  }
  history.set(line, ends);
  weightRef.total += entryWeight;
  while (history.size > WRAP_TEXT_HISTORY_MAX || weightRef.total > WRAP_TEXT_HISTORY_WEIGHT_MAX) {
    dropOldestTextHistory(history, weightRef);
  }
  archive.weight = weightRef.total;
}

function archivePriorTextEnds(cache, prior, next) {
  const history = cache?.textHistory?.entries;
  if (!history || !prior) return;
  for (const [line, ends] of prior) {
    rememberTextHistory(cache, line, ends, next);
  }
}

export function clearWrapTextHistory(cache) {
  if (!cache) return;
  cache.textEnds?.clear();
  const archive = cache?.textHistory;
  if (!archive) return;
  archive.entries?.clear();
  archive.weight = 0;
}

function measureSource(text, probe, unit, cache = null, span = null) {
  const lineDelta = span?.lineDelta ?? 0;
  const lineTexts = text.split("\n");
  let offset = 0;
  let measureCalls = 0;
  const store = cache?.lines;
  const priorTextEnds = cache?.textEnds;
  const textHistory = cache?.textHistory?.entries;
  const nextTextEnds = priorTextEnds ? new Map() : null;
  const priorLines = lineDelta && store?.length ? store.slice() : null;
  const rebuilt = priorLines ? new Array(lineTexts.length) : null;
  const rememberTextEnds = (line, ends) => {
    if (nextTextEnds && !nextTextEnds.has(line)) nextTextEnds.set(line, ends);
  };
  const measured = lineTexts.map((line, index) => {
    const mustMeasure = spanMustMeasure(span, index, lineTexts.length - 1);
    const cached = lineCacheEntry(store, priorLines, index, line, lineDelta);
    let ends;
    if (!mustMeasure && cached) {
      ends = cached.ends;
    } else if (cached) {
      ends = cached.ends;
    } else {
      const remembered = nextTextEnds?.get(line)
        ?? priorTextEnds?.get(line)
        ?? textHistory?.get(line);
      if (remembered) ends = remembered;
      else {
        ends = lineBreaks(line, probe);
        measureCalls += 1;
      }
    }
    rememberTextEnds(line, ends);
    const entry = { text: line, ends };
    if (rebuilt) rebuilt[index] = entry;
    else if (store) store[index] = entry;
    const row = rowFromLine(line, ends, offset, index, lineTexts.length, unit);
    offset += line.length + 1;
    return row;
  });
  if (store) {
    if (rebuilt) {
      store.length = rebuilt.length;
      for (let index = 0; index < rebuilt.length; index += 1) {
        store[index] = rebuilt[index];
      }
    } else {
      store.length = lineTexts.length;
    }
  }
  probe.textContent = "";
  if (cache) {
    if (nextTextEnds) archivePriorTextEnds(cache, priorTextEnds, nextTextEnds);
    cache.text = text;
    cache.lastMeasureCalls = measureCalls;
    if (nextTextEnds) cache.textEnds = nextTextEnds;
  }
  return measured;
}

function mirrorWrapLineCache(target, source) {
  target.geomKey = source.geomKey;
  target.text = source.text;
  target.lastMeasureCalls = source.lastMeasureCalls;
  target.textEnds = source.textEnds;
  target.textHistory = source.textHistory;
  target.lines = source.lines;
}

function lineGeometryEqual(left, right) {
  if (!left || !right) return false;
  if (left.newline !== right.newline) return false;
  if (left.segments.length !== right.segments.length) return false;
  for (let index = 0; index < left.segments.length; index += 1) {
    const a = left.segments[index];
    const b = right.segments[index];
    if (a.start !== b.start || a.end !== b.end) return false;
  }
  return true;
}

function fillWrappedRow(row, atoms, segment, length, atEnd, first) {
  const fragment = document.createDocumentFragment();
  for (const node of nodesForRange(atoms, segment.start, segment.end, length, atEnd, first)) {
    fragment.append(node);
  }
  row.replaceChildren(fragment);
}

function createWrappedRow(segment, lineIndex, lineCount, segmentIndex, segmentCount, atoms, length, unit) {
  const row = document.createElement("span");
  row.className = "fl-editor__row";
  row.style.height = cssPx(unit);
  row.style.lineHeight = cssPx(unit);
  const atEnd = lineIndex === lineCount - 1 && segmentIndex === segmentCount - 1;
  const first = lineIndex === 0 && segmentIndex === 0;
  fillWrappedRow(row, atoms, segment, length, atEnd, first);
  return row;
}

function createWrappedBreak() {
  const hidden = document.createElement("span");
  hidden.className = "fl-editor__break";
  hidden.textContent = "\n";
  return hidden;
}

function renderWrapped(layer, parts, lines, unit, previousLines = null, previousDom = null, viewport = null) {
  const length = parts.reduce((sum, part) => sum + part.text.length, 0);
  const text = parts.map((part) => part.text).join("");
  const starts = lineStartOffsets(text);
  const lineCount = lines.length;
  const from = viewport ? Math.max(0, viewport.from) : 0;
  const to = viewport ? Math.min(lineCount - 1, viewport.to) : lineCount - 1;
  const windowStart = starts[from] ?? 0;
  const windowEnd = to + 1 < starts.length ? starts[to + 1] : length;
  const atoms = viewport
    ? atomsForWindow(atomsOf(parts), windowStart, windowEnd)
    : atomsOf(parts);
  const nextDom = viewport
    ? (previousDom?.slice() ?? new Array(lineCount).fill(null))
    : [];
  const fragment = document.createDocumentFragment();
  if (viewport?.topPad > 0) {
    const top = viewportPad("fl-editor__pad-top", viewport.topPad);
    if (top) fragment.append(top);
  }
  let liveRows = 0;
  for (let lineIndex = from; lineIndex <= to; lineIndex += 1) {
    const line = lines[lineIndex];
    const prior = previousLines?.[lineIndex];
    const priorDom = previousDom?.[lineIndex];
    const reuseDom = prior && priorDom && lineGeometryEqual(prior, line) && priorDom.rows.length === line.segments.length;
    if (reuseDom) {
      line.segments.forEach((segment, index) => {
        const row = priorDom.rows[index];
        const atEnd = lineIndex === lineCount - 1 && index === line.segments.length - 1;
        const first = lineIndex === 0 && index === 0;
        fillWrappedRow(row, atoms, segment, length, atEnd, first);
        fragment.append(row);
        liveRows += 1;
      });
      let breakNode = priorDom.break;
      if (line.newline) {
        if (!breakNode) breakNode = createWrappedBreak();
        fragment.append(breakNode);
      }
      const entry = { rows: priorDom.rows, break: line.newline ? breakNode : null };
      if (viewport) nextDom[lineIndex] = entry;
      else nextDom.push(entry);
      continue;
    }
    const rows = [];
    line.segments.forEach((segment, index) => {
      const row = createWrappedRow(segment, lineIndex, lineCount, index, line.segments.length, atoms, length, unit);
      rows.push(row);
      fragment.append(row);
      liveRows += 1;
    });
    let breakNode = null;
    if (line.newline) {
      breakNode = createWrappedBreak();
      fragment.append(breakNode);
    }
    if (viewport) nextDom[lineIndex] = { rows, break: breakNode };
    else nextDom.push({ rows, break: breakNode });
  }
  if (viewport?.bottomPad > 0) {
    const bottom = viewportPad("fl-editor__pad-bottom", viewport.bottomPad);
    if (bottom) fragment.append(bottom);
  }
  layer.replaceChildren(fragment);
  return viewport ? { dom: nextDom, liveRows: liveRows, paintLines: to - from + 1 } : nextDom;
}

function contentWidthOf(textarea, style = getComputedStyle(textarea)) {
  const pad = boxEdge(style, "paddingLeft") + boxEdge(style, "paddingRight");
  return Math.max(0, textarea.clientWidth - pad);
}

export function applyCodeWrap(area, wrapping) {
  const next = wrapping ? "soft" : "off";
  if (!area || area.wrap === next) return;
  const start = area.selectionStart;
  const end = area.selectionEnd;
  const direction = area.selectionDirection;
  const top = area.scrollTop;
  area.wrap = next;
  if (Number.isInteger(start) && Number.isInteger(end)) {
    area.setSelectionRange(start, end, direction);
  }
  if (area.scrollTop !== top) area.scrollTop = top;
}

function syncProbe(probe, textarea, style) {
  probe.style.boxSizing = "border-box";
  probe.style.width = cssPx(textarea.clientWidth);
  probe.style.height = "auto";
  probe.style.overflow = "visible";
  probe.style.font = style.font;
  probe.style.lineHeight = style.lineHeight;
  probe.style.letterSpacing = style.letterSpacing;
  probe.style.fontVariantLigatures = style.fontVariantLigatures;
  probe.style.tabSize = style.tabSize || "2";
  probe.style.paddingTop = style.paddingTop;
  probe.style.paddingRight = style.paddingRight;
  probe.style.paddingBottom = style.paddingBottom;
  probe.style.paddingLeft = style.paddingLeft;
  probe.style.whiteSpace = style.whiteSpace;
  probe.style.overflowWrap = style.overflowWrap;
  probe.style.wordBreak = style.wordBreak;
}

export function mountCodePaint(textarea, paint, gutter, options = {}) {
  const literal = options.literal === true;
  const editor = textarea.closest(".fl-editor");
  const sheet = document.createElement("div");
  sheet.className = "fl-editor__sheet";
  const layer = document.createElement("pre");
  layer.className = "fl-editor__paint";
  layer.setAttribute("aria-hidden", "true");
  editor.classList.add("fl-editor--paint");
  textarea.before(sheet);
  sheet.append(layer, textarea);
  if (!literal) {
    sheet.addEventListener("mousedown", (event) => {
      if (event.button !== 0 || event.target === textarea) return;
      event.preventDefault();
      textarea.focus({ preventScroll: true });
    });
  }

  const probe = document.createElement("div");
  probe.className = "fl-editor__probe";
  probe.setAttribute("aria-hidden", "true");
  document.body.append(probe);

  let marks = [];
  let parts = [];
  let signature = null;
  let builds = 0;
  let documentText = null;
  let paintedRows = [];
  let valueRows = [];
  const wrapCache = {
    geomKey: "", lines: [], text: "", lastMeasureCalls: 0,
    textEnds: new Map(), textHistory: createWrapTextHistoryState(),
  };
  const valueWrapCache = {
    geomKey: "", lines: [], text: "", lastMeasureCalls: 0,
    textEnds: new Map(), textHistory: createWrapTextHistoryState(),
  };
  let wrappedLineDom = null;
  let flatLineDom = null;
  let materializedFrom = 0;
  let materializedTo = -1;
  let scrollTicket = 0;
  let partLineBuckets = null;
  let partLineBucketsKey = "";
  const resolvePaintOptions = () => (typeof options.paintOptions === "function" ? options.paintOptions() : null);

  const lineBucketsFor = (sourceParts, text) => {
    if (!text || partLineBucketsKey === text && partLineBuckets) return partLineBuckets;
    partLineBuckets = splitPartsIntoLines(sourceParts, text);
    partLineBucketsKey = text;
    return partLineBuckets;
  };
  const invalidateLineBuckets = () => {
    partLineBuckets = null;
    partLineBucketsKey = "";
  };

  const shownText = () => parts.map((part) => part.text).join("");

  const resolvedLineMeasures = (measures, paintOnly) => {
    const stored = Number.parseInt(layer.dataset.lineMeasures ?? "", 10);
    const keepStored = Number.isInteger(stored) && stored > 0;
    if (paintOnly && keepStored) return stored;
    if (keepStored && measures === 0) return stored;
    return measures;
  };

  const recordPaintStats = ({
    liveRows, paintLines, lineMeasures, tokenLines, viewportFrom, viewportTo, paintOnly = false,
  } = {}) => {
    if (Number.isInteger(liveRows)) layer.dataset.liveRows = String(liveRows);
    if (Number.isInteger(paintLines)) layer.dataset.paintLines = String(paintLines);
    const measures = resolvedLineMeasures(lineMeasures, paintOnly);
    if (Number.isInteger(measures)) layer.dataset.lineMeasures = String(measures);
    if (Number.isInteger(tokenLines)) layer.dataset.tokenLines = String(tokenLines);
    if (Number.isInteger(viewportFrom)) layer.dataset.viewportFrom = String(viewportFrom);
    if (Number.isInteger(viewportTo)) layer.dataset.viewportTo = String(viewportTo);
  };

  const indexAnchorLines = (lineCount) => {
    const paintOpts = resolvePaintOptions();
    const indexes = paintOpts?.indexes ?? [];
    if (!indexes.length) return null;
    const starts = lineStartOffsets(textarea.value);
    const lines = new Set();
    for (const item of indexes) {
      if (!Number.isInteger(item?.anchor)) continue;
      let line = 0;
      for (let index = 0; index < starts.length; index += 1) {
        if (starts[index] <= item.anchor) line = index;
        else break;
      }
      lines.add(Math.max(0, Math.min(lineCount - 1, line)));
    }
    return lines.size > 0 ? lines : null;
  };

  const expandViewportForIndexes = (frame, lineCount, rows, unit) => {
    const anchors = indexAnchorLines(lineCount);
    if (!anchors) return frame;
    const paintOpts = resolvePaintOptions();
    const expandMode = paintOpts?.expandIndexViewport ?? "near";
    let from = frame.from;
    let to = frame.to;
    if (expandMode === "full") {
      for (const line of anchors) {
        from = Math.min(from, line);
        to = Math.max(to, line);
      }
    } else {
      const slack = 6;
      for (const line of anchors) {
        if (line + slack < frame.from || line - slack > frame.to) continue;
        from = Math.min(from, Math.max(0, line - slack));
        to = Math.max(to, Math.min(lineCount - 1, line + slack));
      }
    }
    if (from === frame.from && to === frame.to) return frame;
    return {
      ...frame,
      from,
      to,
      topPad: cumulativeLineHeight(rows, unit, 0, from),
      bottomPad: cumulativeLineHeight(rows, unit, to + 1, lineCount),
    };
  };

  const lineViewport = (lineCount, rows, unit) => {
    if (!shouldVirtualize(lineCount, literal)) {
      return { from: 0, to: Math.max(0, lineCount - 1), topPad: 0, bottomPad: 0, virtual: false };
    }
    const frame = expandViewportForIndexes(visibleLogicalLines({
      scrollTop: textarea.scrollTop,
      clientHeight: textarea.clientHeight,
      lineCount,
      rows,
      unit,
    }), lineCount, rows, unit);
    return { ...frame, virtual: true };
  };

  const paintFlat = (layoutOpts = {}) => {
    layer.style.width = "";
    layer.style.boxSizing = "";
    layer.style.minWidth = "";
    const style = getComputedStyle(textarea);
    const unit = lineUnit(style);
    const shown = shownText();
    const lineCount = Math.max(1, shown.split("\n").length);
    const viewport = lineViewport(lineCount, null, unit);
    let stats;
    if (viewport.virtual) {
      const fieldLines = textarea.value.split("\n");
      const reuse = { lineDelta: layoutOpts.span?.lineDelta ?? 0 };
      const out = fillFlatViewport(layer, parts, viewport, fieldLines, flatLineDom, reuse);
      flatLineDom = out.dom;
      stats = out;
      if (!literal && gutter) paintGutter(gutter, textarea.value, marks, null, unit, viewport);
    } else {
      flatLineDom = null;
      fillPaint(layer, parts);
      stats = { liveRows: lineCount, paintLines: lineCount };
      if (!literal && gutter) paintGutter(gutter, textarea.value, marks);
    }
    recordPaintStats({
      ...stats,
      viewportFrom: viewport.from,
      viewportTo: viewport.to,
      paintOnly: layoutOpts.paintOnly === true,
    });
    materializedFrom = viewport.from;
    materializedTo = viewport.to;
  };

  const clearWrapCache = (cache) => {
    cache.geomKey = "";
    cache.lines.length = 0;
    cache.text = "";
    cache.lastMeasureCalls = 0;
    clearWrapTextHistory(cache);
  };

  const layout = (depth = 0, options = {}) => {
    const wrapping = document.documentElement.dataset.codeWrap === "on";
    applyCodeWrap(textarea, wrapping);
    if (!wrapping) {
      if (wrapCache.geomKey !== "off") {
        clearWrapCache(wrapCache);
        clearWrapCache(valueWrapCache);
        wrapCache.geomKey = "off";
        valueWrapCache.geomKey = "off";
        paintedRows = [];
        valueRows = [];
        wrappedLineDom = null;
        flatLineDom = null;
      }
      probe.textContent = "";
      paintFlat(options);
      return;
    }
    const style = getComputedStyle(textarea);
    const width = contentWidthOf(textarea, style);
    if (width < 1) {
      clearWrapCache(wrapCache);
      clearWrapCache(valueWrapCache);
      paintedRows = [];
      valueRows = [];
      wrappedLineDom = null;
      flatLineDom = null;
      paintFlat(options);
      return;
    }
    const unit = lineUnit(style);
    const pad = boxEdge(style, "paddingTop") + boxEdge(style, "paddingBottom");
    syncProbe(probe, textarea, style);
    const shown = shownText();
    const geomKey = `${cssPx(textarea.clientWidth)}\u0000${cssPx(unit)}\u0000${style.font}\u0000${style.fontSize}\u0000${style.tabSize}\u0000${cssPx(pad)}\u0000${style.whiteSpace}\u0000${style.overflowWrap}\u0000${style.wordBreak}`;
    if (wrapCache.geomKey !== geomKey) {
      clearWrapCache(wrapCache);
      clearWrapCache(valueWrapCache);
      wrapCache.geomKey = geomKey;
      valueWrapCache.geomKey = geomKey;
      wrappedLineDom = null;
    }
    const paintOnly = options.paintOnly === true;
    layer.style.width = `${textarea.clientWidth}px`;
    layer.style.boxSizing = "border-box";
    layer.style.minWidth = "0";
    let painted = paintedRows;
    const priorPainted = paintedRows;
    const priorDom = wrappedLineDom;
    const fieldValue = textarea.value;
    const span = options.span;
    const lineCount = shown.split("\n").length;
    const canReuseGeometry = wrapCache.text === shown && paintedRows.length === lineCount;
    const visForMeasure = lineViewport(lineCount, canReuseGeometry ? paintedRows : null, unit);
    if (!paintOnly || painted.length === 0 || !canReuseGeometry) {
      if (span === undefined && canReuseGeometry) {
        painted = paintedRows;
      } else {
        let measureSpan = span ?? { from: 0, to: Math.max(0, lineCount - 1) };
        const lineEnd = Math.max(0, lineCount - 1);
        const normalizedMeasure = normalizePaintSpan(measureSpan, lineEnd);
        if (normalizedMeasure) measureSpan = normalizedMeasure;
        if (visForMeasure.virtual) measureSpan = unionMeasureSpan(measureSpan, visForMeasure);
        painted = measureSource(shown, probe, unit, wrapCache, measureSpan);
        paintedRows = painted;
      }
    }
    const viewport = lineViewport(lineCount, painted, unit);
    const renderOut = renderWrapped(
      layer,
      parts,
      painted,
      unit,
      priorPainted,
      priorDom,
      viewport.virtual ? viewport : null,
    );
    if (viewport.virtual) {
      wrappedLineDom = renderOut.dom;
      recordPaintStats({
        liveRows: renderOut.liveRows,
        paintLines: renderOut.paintLines,
        lineMeasures: wrapCache.lastMeasureCalls,
        viewportFrom: viewport.from,
        viewportTo: viewport.to,
        paintOnly: options.paintOnly === true,
      });
    } else {
      wrappedLineDom = renderOut;
      recordPaintStats({
        liveRows: lineCount,
        paintLines: lineCount,
        lineMeasures: wrapCache.lastMeasureCalls,
        viewportFrom: 0,
        viewportTo: lineCount - 1,
        paintOnly: options.paintOnly === true,
      });
    }
    materializedFrom = viewport.from;
    materializedTo = viewport.to;
    if (!literal && gutter) {
      let source = painted;
      if (shown !== fieldValue) {
        const valueLines = fieldValue.split("\n").length;
        const reuseValue = valueWrapCache.text === fieldValue && valueRows.length === valueLines;
        if (reuseValue && span === undefined) source = valueRows;
        else {
          let valueSpan = span ?? { from: 0, to: Math.max(0, valueLines - 1) };
          const valueVis = lineViewport(valueLines, reuseValue ? valueRows : null, unit);
          if (valueVis.virtual) valueSpan = unionMeasureSpan(valueSpan, valueVis);
          source = measureSource(fieldValue, probe, unit, valueWrapCache, valueSpan);
          valueRows = source;
        }
      } else {
        valueRows = painted;
        mirrorWrapLineCache(valueWrapCache, wrapCache);
      }
      paintGutter(
        gutter,
        fieldValue,
        marks,
        source.map((line) => line.height),
        unit,
        viewport.virtual ? viewport : null,
      );
    }
    probe.textContent = "";
    const again = contentWidthOf(textarea);
    if (depth < 2 && again > 0 && cssPx(again) !== cssPx(width)) {
      clearWrapCache(wrapCache);
      clearWrapCache(valueWrapCache);
      wrapCache.geomKey = "";
      wrappedLineDom = null;
      layout(depth + 1, options);
    }
  };

  const noteOf = () => (typeof options.signature === "function" ? options.signature() : "");
  const refresh = (diagnostics) => {
    if (!literal && Array.isArray(diagnostics)) marks = diagnostics;
    const fieldValue = textarea.value;
    const chromeNote = noteOf();
    const paintOptsEarly = resolvePaintOptions();
    const indexGap = (paintOptsEarly?.indexes?.length ?? 0) > 0
      && !parts.some((part) => indexMark(part));
    const next = `${fieldValue}\u0000${literal ? "literal" : markSignature(marks)}\u0000${chromeNote}`;
    if (next === signature && !indexGap) {
      documentText = fieldValue;
      return;
    }
    const previous = signature;
    const priorText = typeof documentText === "string"
      ? documentText
      : (parts.length > 0 ? shownText() : "");
    signature = next;
    builds += 1;
    layer.dataset.builds = String(builds);
    const lineEnd = Math.max(0, fieldValue.split("\n").length - 1);
    const prevChunks = previous === null ? [] : previous.split("\u0000");
    const textUnchanged = priorText === fieldValue;
    const chromeUnchanged = previous !== null && prevChunks[2] === chromeNote;
    let span = null;
    let editSpan = null;
    if (!textUnchanged) {
      const raw = priorText === null
        ? { from: 0, to: lineEnd }
        : (changedLineSpan(priorText, fieldValue) ?? { from: 0, to: lineEnd });
      span = normalizePaintSpan(raw, lineEnd) ?? { from: 0, to: lineEnd };
      editSpan = span;
    }
    const storedTokenLines = Number.parseInt(layer.dataset.tokenLines ?? "", 10);
    let tokenLines = textUnchanged && Number.isInteger(storedTokenLines) && storedTokenLines > 0
      ? storedTokenLines
      : lineEnd + 1;
    let tokenLinesDirty = !textUnchanged;
    const paintOpts = resolvePaintOptions();
    const indexMarks = paintOpts?.indexes ?? [];
    const partsHaveIndexes = parts.some((part) => indexMark(part));
    const needsIndexPaint = indexMarks.length > 0 && !partsHaveIndexes;
    const needsIndexClear = indexMarks.length === 0 && partsHaveIndexes;
    if (needsIndexPaint || indexGap) {
      flatLineDom = null;
      wrappedLineDom = null;
    }
    if (!literal) {
    if (textUnchanged && !needsIndexPaint && !needsIndexClear) {
        parts = repaintDiagnosticsOnParts(parts, marks, fieldValue.length, paintOpts ?? {});
        if (fieldValue.endsWith("\n") && parts.at(-1)?.text !== "\n") parts.push({ text: "\n", className: "" });
    } else if (textUnchanged || needsIndexPaint || needsIndexClear) {
        parts = paint(fieldValue, marks);
        if (fieldValue.endsWith("\n")) parts.push({ text: "\n", className: "" });
        invalidateLineBuckets();
        tokenLinesDirty = true;
      } else {
        const incremental = span
          && priorText !== null
          && parts.length > 0
          && shouldVirtualize(lineEnd + 1, literal)
          && paintOpts;
        const priorBuckets = incremental ? lineBucketsFor(parts, priorText) : null;
        const painted = incremental
          ? paintConfigurationSpan(fieldValue, marks, span, parts, priorText, paintOpts, priorBuckets)
          : null;
        if (painted) {
          parts = painted;
          invalidateLineBuckets();
          const expand = 1;
          const from = Math.max(0, span.from - expand);
          const to = Math.min(lineEnd, span.to + expand + Math.max(0, span.lineDelta ?? 0));
          tokenLines = Math.max(0, to - from + 1);
        } else {
          parts = paint(fieldValue, marks);
          if (fieldValue.endsWith("\n")) parts.push({ text: "\n", className: "" });
          invalidateLineBuckets();
          if (span) {
            const expand = 1;
            const from = Math.max(0, span.from - expand);
            const to = Math.min(lineEnd, span.to + expand + Math.max(0, span.lineDelta ?? 0));
            tokenLines = Math.max(0, to - from + 1);
          }
        }
      }
    } else {
      parts = paint(fieldValue, []);
      invalidateLineBuckets();
    }
    documentText = fieldValue;
    if (editSpan) {
      const normalized = normalizePaintSpan(editSpan, lineEnd) ?? editSpan;
      const expand = 1;
      const from = Math.max(0, normalized.from - expand);
      const to = Math.min(lineEnd, normalized.to + expand + Math.max(0, normalized.lineDelta ?? 0));
      tokenLines = Math.max(0, to - from + 1);
      tokenLinesDirty = true;
    }
    const paintOnlyRefresh = textUnchanged && !needsIndexPaint;
    const storedMeasures = Number.parseInt(layer.dataset.lineMeasures ?? "", 10);
    const statsPayload = tokenLinesDirty || textUnchanged ? { tokenLines } : {};
    if (paintOnlyRefresh && Number.isInteger(storedMeasures) && storedMeasures > 0) {
      statsPayload.lineMeasures = storedMeasures;
      statsPayload.paintOnly = true;
    }
    recordPaintStats(statsPayload);
    layout(0, paintOnlyRefresh ? { paintOnly: true } : { span });
    align();
  };
  // Слой и номера пишет только refresh. input обновляет текст; повтор того же текста и отметок не пересоздаёт DOM.
  // Координаты задаёт textarea. Жесты над номерами переводит в неё mountEditor.
  const align = () => {
    layer.style.transform = `translate(${-textarea.scrollLeft}px, ${-textarea.scrollTop}px)`;
    if (!gutter) return;
    gutter.scrollTop = textarea.scrollTop;
    gutter.scrollLeft = 0;
  };

  if (!literal) {
    textarea.addEventListener("input", () => {
      options.syncPaintOptions?.();
      refresh();
    });
  }
  const onScroll = () => {
    align();
    const lineCount = Math.max(1, textarea.value.split("\n").length);
    if (!shouldVirtualize(lineCount, literal)) return;
    const view = textarea.ownerDocument?.defaultView;
    if (!view) return;
    if (scrollTicket) return;
    scrollTicket = view.requestAnimationFrame(() => {
      scrollTicket = 0;
      const wrapping = document.documentElement.dataset.codeWrap === "on";
      const unit = lineUnit(getComputedStyle(textarea));
      const rows = wrapping && paintedRows.length ? paintedRows : null;
      const next = expandViewportForIndexes(visibleLogicalLines({
        scrollTop: textarea.scrollTop,
        clientHeight: textarea.clientHeight,
        lineCount,
        rows,
        unit,
      }), lineCount, rows, unit);
      if (next.from === materializedFrom && next.to === materializedTo) return;
      layout(0, { paintOnly: true });
    });
  };
  textarea.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener(DISPLAY_PREFERENCES_EVENT, () => {
    clearWrapCache(wrapCache);
    clearWrapCache(valueWrapCache);
    wrapCache.geomKey = "";
    if (document.documentElement.dataset.codeWrap === "on") textarea.scrollLeft = 0;
    layout();
    align();
  });
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(() => {
      layout();
      align();
    });
    observer.observe(textarea);
  }
  refresh();
  return refresh;
}

export const codePaintWrapLayer = { renderWrapped, measureSource, mirrorWrapLineCache };
