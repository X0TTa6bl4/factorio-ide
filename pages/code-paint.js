/** Подсветка редакторов. Текст остаётся в textarea; слой только показывает цвета. */

import { tokenize } from "../src/config-grammar.js";

const CONFIG_WORDS = new Set([
  "wire", "group", "peers", "arithmetic", "decider", "constant", "selector",
  "event", "lamp", "storage", "station", "train", "new", "true", "false", "null",
]);

const JS_WORDS = new Set([
  "export", "class", "extends", "function", "return", "if", "else", "for", "while",
  "do", "const", "let", "var", "new", "this", "true", "false", "null", "undefined",
  "break", "continue", "switch", "case", "default", "throw", "try", "catch", "finally",
  "import", "from", "of", "in", "instanceof", "typeof", "void", "async", "await", "static",
]);

function pushPart(parts, text, className) {
  if (!text) return;
  const last = parts.at(-1);
  if (last && last.className === className) last.text += text;
  else parts.push({ text, className });
}

export function paintConfiguration(text, diagnostics = []) {
  const tokens = tokenize(text);
  const parts = [];
  let cursor = 0;
  tokens.forEach((token, index) => {
    pushPart(parts, text.slice(cursor, token.start), "");
    pushPart(parts, text.slice(token.start, token.end), configurationClass(tokens, index));
    cursor = token.end;
  });
  pushPart(parts, text.slice(cursor), "");
  return markDiagnostics(parts, diagnostics, text.length);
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
    const primary = intervals.find((span) => span.role === "primary" && abs >= span.start && abs < span.end);
    const related = intervals.find((span) => span.role === "related" && abs >= span.start && abs < span.end);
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

function configurationClass(tokens, index) {
  const token = tokens[index];
  if (token.type === "comment") return "cmt";
  if (token.type === "string") return "str";
  if (token.type === "number") return "num";
  if (token.type !== "ident") return "";
  if (tokens[index + 1]?.type === ":") return "prop";
  if (tokens[index - 1]?.type === ".") return "path";
  if (CONFIG_WORDS.has(token.value)) return "kw";
  if (/^[A-Z]/u.test(token.value)) return "type";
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

export function mountCodePaint(textarea, paint, gutter) {
  const editor = textarea.closest(".fl-editor");
  const sheet = document.createElement("div");
  sheet.className = "fl-editor__sheet";
  const layer = document.createElement("pre");
  layer.className = "fl-editor__paint";
  layer.setAttribute("aria-hidden", "true");
  editor.classList.add("fl-editor--paint");
  textarea.before(sheet);
  sheet.append(layer, textarea);

  let marks = [];
  const refresh = (diagnostics) => {
    if (Array.isArray(diagnostics)) marks = diagnostics;
    const parts = paint(textarea.value, marks);
    if (textarea.value.endsWith("\n")) parts.push({ text: "\n", className: "" });
    layer.replaceChildren(...parts.map((part) => {
      if (!part.className) return document.createTextNode(part.text);
      const span = document.createElement("span");
      span.className = part.className;
      span.textContent = part.text;
      return span;
    }));
    align();
  };
  // Координаты задаёт textarea. Жесты над номерами переводит в неё mountEditor.
  const align = () => {
    layer.style.transform = `translate(${-textarea.scrollLeft}px, ${-textarea.scrollTop}px)`;
    if (!gutter) return;
    gutter.scrollTop = textarea.scrollTop;
    gutter.scrollLeft = 0;
  };

  textarea.addEventListener("input", () => refresh());
  textarea.addEventListener("scroll", align, { passive: true });
  refresh();
  return refresh;
}
