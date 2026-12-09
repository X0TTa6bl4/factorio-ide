/** Формат документа конфигурации. Текст не исполняется: только токены и дерево разбора. */

import { analyzeBlocks, visitBlocks } from "./config-blocks.js";
import { parseConfiguration, tokenize } from "./config-grammar.js";
import { OBJECT_TYPES, fieldList, fieldSlot, formattingPreviewDocument, selectorOperation } from "./config-schema.js";
import { normalizeFormats } from "./preferences.js";

/** Компактная запись объекта, без отступа строки и без ширины окна. */
export const COMPACT_OBJECT_LIMIT = 80;

export function formatTypePreview(typeName, formats) {
  const profile = normalizeFormats(formats)[typeName];
  const source = formattingPreviewDocument(typeName, profile?.breaks ?? []);
  if (!source) return "";
  return formatConfiguration(source, { start: 0, end: 0 }, { formats }).text.replace(/\n$/, "");
}

export function formatConfiguration(text, caret = { start: 0, end: 0 }, options = {}) {
  const source = typeof text === "string" ? text : "";
  const place = clampCaret(source, caret);
  if (typeof text !== "string") {
    return { text: source, changed: false, reason: "syntax", caret: place };
  }
  const tokens = Array.isArray(options?.tokens) ? options.tokens : tokenize(source);
  const parsed = parseConfiguration(source, { tokens });
  const forbidden = parsed.diagnostics.find((item) => item.code === "forbidden-effect");
  if (forbidden) {
    return { text: source, changed: false, reason: "forbidden-effect", caret: place };
  }
  if (parsed.diagnostics.some((item) => item.code === "removed-wire")) {
    return { text: source, changed: false, reason: "removed-wire", caret: place };
  }
  const structure = options?.structure ?? analyzeBlocks(source, { tokens });
  const syntax = parsed.diagnostics.some((item) => item.code === "syntax");
  const partial = syntax || !structure.reliable;
  const names = new Map();
  visitBlocks(structure.blocks, (block) => {
    for (const field of block.fields ?? []) {
      if (field.reliable && field.nameRange) names.set(field.nameRange.start, field);
    }
  });
  const printer = new Printer();
  printer.fieldNames = names;
  printer.formats = normalizeFormats(options?.formats);
  if (partial) printPartial(printer, source, tokens, parsed.statements, structure.blocks);
  else printDocument(printer, source, tokens, parsed.statements);
  const next = printer.out;
  if (next === source) {
    return { text: source, changed: false, reason: partial ? "syntax" : "unchanged", caret: place };
  }
  const mappedStart = mapOffset(printer.segments, place.start, source.length, next.length);
  const mappedEnd = mapOffset(printer.segments, place.end, source.length, next.length);
  return {
    text: next,
    changed: true,
    reason: null,
    caret: {
      start: Math.min(mappedStart, mappedEnd),
      end: Math.max(mappedStart, mappedEnd),
    },
  };
}

function printPartial(printer, text, tokens, statements, blocks) {
  const usable = statements.filter((statement) => statementFormattable(statement, text, blocks));
  let cursor = 0;
  for (const statement of usable) {
    if (statement.range.start < cursor) continue;
    printer.emit(text.slice(cursor, statement.range.start), cursor, statement.range.start);
    printStatement(printer, text, tokens, statement);
    cursor = statement.range.end;
  }
  if (cursor < text.length || cursor === 0) printer.emit(text.slice(cursor), cursor, text.length);
}

function statementFormattable(statement, text, blocks) {
  const start = statement?.range?.start;
  const end = statement?.range?.end;
  if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start || end > text.length) return false;
  if (statement.type === "const") {
    return statement.value?.range && Number.isInteger(statement.value.range.end) && statement.value.range.end <= end;
  }
  const tail = text[end - 1];
  const closed = statement.type === "peers" ? tail === "}" : tail === ")";
  if (!closed) return false;
  let saw = false;
  let ok = true;
  visitBlocks(blocks, (block) => {
    if (block.range.end <= start || block.range.start >= end) return;
    saw = true;
    if (block.range.start < start || block.range.end > end) ok = false;
    if (block.boundary !== "exact" || block.reliable === false) ok = false;
  });
  return saw && ok;
}

function printDocument(printer, text, tokens, statements) {
  if (statements.length === 0) {
    const comments = tokens.filter((token) => token.type === "comment");
    comments.forEach((comment, index) => {
      if (index > 0) printer.write("\n");
      emitSlice(printer, text, comment.start, comment.end);
    });
    if (printer.out) printer.write("\n");
    return;
  }
  const { items, endComments } = bindPieces(text, tokens, 0, text.length, statements);
  items.forEach((item, index) => {
    if (index > 0) printer.write("\n");
    writeComments(printer, text, item.leading, 0, false);
    printStatement(printer, text, tokens, item.piece);
    writeComments(printer, text, item.trailing, 0, true);
    printer.write("\n");
  });
  writeComments(printer, text, endComments, 0, false);
}

function printStatement(printer, text, tokens, statement) {
  if (statement.type === "const") {
    printer.write("const ");
    const name = identBetween(tokens, statement.name, statement.range.start, statement.value.range.start);
    if (name) emitSlice(printer, text, name.start, name.end);
    else printer.write(statement.name);
    printer.write(" = ");
    printValue(printer, text, tokens, statement.value, 0, null, null, false, false);
    return;
  }
  if (statement.type === "peers") {
    printer.write("peers ");
    const name = identBetween(tokens, statement.name, statement.range.start, statement.range.end);
    if (name) emitSlice(printer, text, name.start, name.end);
    else printer.write(statement.name);
    printer.write(" ");
    const node = braced(text, statement);
    printObject(printer, text, tokens, node, 1, "peers", null, false, commentsBetween(tokens, name?.end ?? statement.range.start, node.range.start));
    return;
  }
  if (statement.type === "group") {
    printer.write("group ");
    const name = identBetween(tokens, statement.name, statement.range.start, statement.object.range.start);
    if (name) emitSlice(printer, text, name.start, name.end);
    else printer.write(statement.name);
    printer.write(" = new Constant.Group(");
    printCallBody(printer, text, tokens, statement, "Constant.Group");
    return;
  }
  if (statement.type === "device" && statement.form === "legacy") {
    emitSlice(printer, text, statement.range.start, statement.range.start + statement.kind.length);
    printer.write(" ");
    const name = identBetween(tokens, statement.name, statement.range.start, statement.object.range.start);
    if (name) emitSlice(printer, text, name.start, name.end);
    else printer.write(statement.name);
    printer.write(` = new ${statement.className}(`);
    printCallBody(printer, text, tokens, statement, statement.className);
    return;
  }
  if (statement.type === "device") {
    emitSlice(printer, text, statement.range.start, statement.range.start + statement.className.length);
    if (statement.name) {
      printer.write(" ");
      const name = identBetween(tokens, statement.name, statement.range.start, statement.object.range.start);
      if (name) emitSlice(printer, text, name.start, name.end);
      else printer.write(statement.name);
    }
    if (statement.form === "fields") {
      const node = statement.object;
      const prelude = commentsBetween(tokens, statement.range.start, node.range.start);
      printObject(printer, text, tokens, node, 1, statement.className, null, false, prelude);
    } else {
      printer.write("(");
      printCallBody(printer, text, tokens, statement, statement.className);
    }
  }
}

function printCallBody(printer, text, tokens, statement, owner) {
  const node = statement.object;
  const prelude = commentsBetween(tokens, statement.range.start, node.range.start);
  printObject(printer, text, tokens, node, 1, owner, null, false, prelude);
  const tail = commentsBetween(tokens, node.range.end, statement.range.end);
  printer.write(")");
  writeComments(printer, text, tail, 0, true);
}

function printObject(printer, text, tokens, node, level, owner, key, element, prelude = [], typed = true) {
  const open = node.range.start;
  const close = node.range.end - 1;
  const operation = !key && owner === "Selector" ? selectorOperation(text, node.fields) : null;
  const present = node.fields.map((field) => field.name);
  const names = fieldList(owner, key, { element, operation, present });
  const { items, endComments } = bindPieces(text, tokens, open + 1, close, node.fields);
  for (const item of items) absorbKeyComments(text, tokens, item);
  const ordered = orderFields(items, names);
  const hasBody = ordered.length > 0 || endComments.length > 0 || prelude.length > 0;
  const typeName = typed ? resolveFormatType(owner, key, ordered.map((item) => item.piece.name)) : null;
  const profile = typeName ? printer.formats?.[typeName] : null;
  const mode = profile?.mode ?? "default";
  const flat = key != null && flatFields(ordered) && !hasComment(prelude, ordered, endComments);
  const compact = mode === "default" && flat && compactLength(text, ordered) <= COMPACT_OBJECT_LIMIT;
  printer.emit(text[open], open, open + 1);
  if (!hasBody) {
    printer.emit(text[close], close, close + 1);
    return;
  }
  if (mode === "line" || mode === "custom") {
    printFlexible(printer, text, tokens, ordered, level, owner, prelude, endComments, close, mode, profile.breaks ?? [], typed);
    return;
  }
  if (compact) {
    printer.write(" ");
    ordered.forEach((item, index) => {
      if (index > 0) printer.write(", ");
      printField(printer, text, tokens, item, level, owner, typed);
    });
    printer.write(" ");
    printer.emit("}", close, close + 1);
    return;
  }
  printer.write("\n");
  writeComments(printer, text, prelude, level, false);
  ordered.forEach((item, index) => {
    writeComments(printer, text, item.leading, level, false);
    printer.write("\t".repeat(level));
    printField(printer, text, tokens, item, level, owner, typed);
    if (index < ordered.length - 1) printer.write(",");
    writeComments(printer, text, item.trailing, level, true);
    printer.write("\n");
  });
  writeComments(printer, text, endComments, level, false);
  printer.write("\t".repeat(Math.max(0, level - 1)));
  printer.emit(text[close], close, close + 1);
}

function printFlexible(printer, text, tokens, ordered, level, owner, prelude, endComments, close, mode, breaks, typed) {
  const breakSet = new Set(mode === "custom" ? breaks : []);
  const indent = "\t".repeat(level);
  const parent = "\t".repeat(Math.max(0, level - 1));
  let multiline = prelude.length > 0;
  if (prelude.length > 0) {
    printer.write("\n");
    writeComments(printer, text, prelude, level, false);
  }
  let prevLineComment = false;
  let prevBroke = false;
  ordered.forEach((item, index) => {
    const prev = index > 0 ? ordered[index - 1] : null;
    const mustBreak = breakSet.has(item.piece.name)
      || item.leading.length > 0
      || prevLineComment
      || prevBroke
      || (prev ? unsafeValue(text, prev.piece.value) : false);
    if (item.leading.length > 0) {
      printer.write("\n");
      multiline = true;
      writeComments(printer, text, item.leading, level, false);
      printer.write(indent);
    } else if (mustBreak || (index === 0 && prelude.length > 0)) {
      if (!(index === 0 && prelude.length > 0)) {
        printer.write("\n");
        multiline = true;
      }
      printer.write(indent);
      multiline = true;
    } else {
      printer.write(" ");
    }
    const mark = printer.out.length;
    printField(printer, text, tokens, item, level, owner, typed);
    if (index < ordered.length - 1) printer.write(",");
    if (item.trailing.length > 0) writeComments(printer, text, item.trailing, level, true);
    const printed = printer.out.slice(mark);
    prevBroke = printed.includes("\n");
    prevLineComment = hasLineComment(text, item);
    if (prevBroke || prevLineComment) multiline = true;
  });
  if (endComments.length > 0) {
    printer.write("\n");
    writeComments(printer, text, endComments, level, false);
    multiline = true;
    printer.write(parent);
  } else if (multiline) {
    printer.write("\n");
    printer.write(parent);
  } else {
    printer.write(" ");
  }
  printer.emit("}", close, close + 1);
}

function resolveFormatType(owner, key, present) {
  if (owner === "EventCombinator" && key === "state") return null;
  if (key == null) {
    if (owner === "peers") return matchTypes(["Peers"], present);
    if (owner === "Constant.Group") return matchTypes(["ConstantGroup"], present);
    return null;
  }
  const slot = fieldSlot(owner, key);
  if (!slot) return null;
  return matchTypes(slot.types, present);
}

function matchTypes(typeNames, present) {
  const keys = present.filter((name) => typeof name === "string");
  if (keys.length === 0) return null;
  const fits = typeNames.filter((name) => Object.hasOwn(OBJECT_TYPES, name) && typeFits(OBJECT_TYPES[name], keys));
  return fits.length === 1 ? fits[0] : null;
}

function typeFits(type, present) {
  const variants = type.union
    ? type.union.map((variant) => variant.fields)
    : [type.fields.map((field) => field.name)];
  return variants.some((fields) => {
    const allowed = new Set(fields);
    return present.every((name) => allowed.has(name));
  });
}

function unsafeValue(text, node) {
  if (!node?.range) return false;
  const slice = text.slice(node.range.start, node.range.end);
  return slice.includes("\n") || slice.includes("\r") || slice.includes("//");
}

function hasLineComment(text, item) {
  return item.trailing.some((comment) => text.startsWith("//", comment.start));
}

function printArray(printer, text, tokens, node, level, owner, key, typed = true) {
  const open = node.range.start;
  const close = node.range.end - 1;
  const bound = bindPieces(text, tokens, open + 1, close, node.items);
  const cleaned = configObjectArray(owner, key)
    ? dropBlankObjects(text, tokens, bound.items)
    : { items: bound.items, endComments: [] };
  const items = cleaned.items;
  const endComments = [...cleaned.endComments, ...bound.endComments];
  printer.emit("[", open, open + 1);
  if (items.length === 0 && endComments.length === 0) {
    printer.emit("]", close, close + 1);
    return;
  }
  // Один элемент без комментария остаётся на строке скобки. Многострочное тело получает отступ массива, `]` дописывается сразу за ним.
  if (items.length === 1 && !hasComment([], items, endComments)) {
    printValue(printer, text, tokens, items[0].piece, level, owner, key, true, typed);
    printer.emit("]", close, close + 1);
    return;
  }
  printer.write("\n");
  items.forEach((item, index) => {
    writeComments(printer, text, item.leading, level, false);
    printer.write("\t".repeat(level));
    printValue(printer, text, tokens, item.piece, level + 1, owner, key, true, typed);
    if (index < items.length - 1) printer.write(",");
    writeComments(printer, text, item.trailing, level, true);
    printer.write("\n");
  });
  writeComments(printer, text, endComments, level, false);
  printer.write("\t".repeat(Math.max(0, level - 1)));
  printer.emit("]", close, close + 1);
}

function printField(printer, text, tokens, item, level, owner, typed = true) {
  const known = printer.fieldNames?.get(item.piece.range.start);
  const structural = known && text.slice(known.nameRange.start, known.nameRange.end) === item.piece.name
    ? known.nameRange
    : null;
  const nameStart = structural?.start ?? item.piece.range.start;
  const nameEnd = structural?.end ?? nameStart + item.piece.name.length;
  printer.emit(text.slice(nameStart, nameEnd), nameStart, nameEnd);
  printer.write(": ");
  printValue(printer, text, tokens, item.piece.value, level + 1, owner, item.piece.name, false, typed);
}

function configObjectArray(owner, key) {
  const slot = fieldSlot(owner, key);
  if (!slot?.array || slot.types.length === 0) return false;
  return slot.types.every((name) => Object.hasOwn(OBJECT_TYPES, name));
}

function dropBlankObjects(text, tokens, items) {
  const kept = [];
  const pending = [];
  for (const item of items) {
    if (isBlankObject(text, tokens, item.piece)) {
      pending.push(...item.leading, ...item.trailing);
      continue;
    }
    if (pending.length > 0) {
      item.leading = [...pending, ...item.leading];
      pending.length = 0;
    }
    kept.push(item);
  }
  return { items: kept, endComments: pending };
}

function isBlankObject(text, tokens, node) {
  if (!node || node.type !== "object" || node.fields.length > 0) return false;
  if (text[node.range.end - 1] !== "}") return false;
  return commentsBetween(tokens, node.range.start + 1, node.range.end - 1).length === 0;
}

function compactLength(text, items) {
  let length = 2;
  items.forEach((item, index) => {
    if (index > 0) length += 2;
    length += item.piece.name.length + 2 + valueLength(text, item.piece.value);
  });
  return length + 2;
}

function valueLength(text, node) {
  if (!node) return 0;
  if (node.type === "path") {
    let printed = node.parts.join(".");
    if (node.quality?.name) printed += `.withQuality(Quality.${node.quality.name})`;
    return printed.length;
  }
  return Math.max(0, node.range.end - node.range.start);
}

function flatFields(items) {
  return items.length > 0 && items.every((item) => {
    const value = item.piece.value;
    return value && value.type !== "object" && value.type !== "array";
  });
}

function hasComment(prelude, items, endComments) {
  if (prelude.length > 0 || endComments.length > 0) return true;
  return items.some((item) => item.leading.length > 0 || item.trailing.length > 0);
}

function printValue(printer, text, tokens, node, level, owner, key, element, typed = true) {
  if (!node) return;
  const next = typed && !(owner === "EventCombinator" && key === "state");
  if (node.type === "object") {
    printObject(printer, text, tokens, node, level, owner, key, element, [], next);
    return;
  }
  if (node.type === "array") {
    printArray(printer, text, tokens, node, level, owner, key, next);
    return;
  }
  printAtomic(printer, text, tokens, node);
}

function printAtomic(printer, text, tokens, node) {
  const commented = commentsBetween(tokens, node.range.start, node.range.end).length > 0;
  if (commented || node.type === "invalid" || node.type !== "path") {
    emitSlice(printer, text, node.range.start, node.range.end);
    return;
  }
  let printed = node.parts.join(".");
  if (node.quality?.name) printed += `.withQuality(Quality.${node.quality.name})`;
  printer.emit(printed, node.range.start, node.range.end);
}

function writeComments(printer, text, comments, level, trailing) {
  if (!comments?.length) return;
  if (trailing) {
    printer.write(" ");
    comments.forEach((comment, index) => {
      if (index > 0) printer.write(" ");
      emitSlice(printer, text, comment.start, comment.end);
    });
    return;
  }
  const pad = "\t".repeat(level);
  for (const comment of comments) {
    printer.write(pad);
    emitSlice(printer, text, comment.start, comment.end);
    printer.write("\n");
  }
}

function bindPieces(text, tokens, from, to, pieces) {
  const items = [...pieces]
    .sort((left, right) => left.range.start - right.range.start)
    .map((piece) => ({ piece, leading: [], trailing: [] }));
  const endComments = [];
  let cursor = from;
  items.forEach((item, index) => {
    const before = commentsBetween(tokens, cursor, item.piece.range.start);
    if (index === 0) item.leading.push(...before);
    else {
      const split = splitTrailing(text, before, items[index - 1].piece.range.end);
      items[index - 1].trailing.push(...split.trailing);
      item.leading.push(...split.rest);
    }
    cursor = item.piece.range.end;
  });
  const after = commentsBetween(tokens, cursor, to);
  if (items.length === 0) endComments.push(...after);
  else {
    const split = splitTrailing(text, after, items.at(-1).piece.range.end);
    items.at(-1).trailing.push(...split.trailing);
    endComments.push(...split.rest);
  }
  return { items, endComments };
}

function absorbKeyComments(text, tokens, item) {
  const field = item.piece;
  if (!field?.value || typeof field.name !== "string") return;
  const nameEnd = field.range.start + field.name.length;
  const inner = commentsBetween(tokens, nameEnd, field.value.range.start);
  const split = splitTrailing(text, inner, nameEnd);
  item.trailing.push(...split.trailing);
  item.leading.push(...split.rest);
}

function splitTrailing(text, comments, ownerEnd) {
  if (comments.length === 0) return { trailing: [], rest: [] };
  const anchor = ownerEnd > 0 ? ownerEnd - 1 : 0;
  const trailing = [];
  const rest = [];
  for (const comment of comments) {
    if (text.startsWith("//", comment.start) && sameLineSegment(text, anchor, comment.start)) trailing.push(comment);
    else rest.push(comment);
  }
  return { trailing, rest };
}

function sameLineSegment(text, left, right) {
  const from = Math.min(left, right);
  const to = Math.max(left, right);
  for (let index = from + 1; index <= to; index += 1) if (text[index] === "\n") return false;
  return true;
}

function orderFields(items, names) {
  const rank = new Map(names.map((name, index) => [name, index]));
  return items
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      const leftRank = rank.has(left.item.piece.name) ? rank.get(left.item.piece.name) : Number.POSITIVE_INFINITY;
      const rightRank = rank.has(right.item.piece.name) ? rank.get(right.item.piece.name) : Number.POSITIVE_INFINITY;
      if (leftRank !== rightRank) return leftRank - rightRank;
      return left.index - right.index;
    })
    .map((entry) => entry.item);
}

function firstTokenAt(tokens, offset) {
  let low = 0;
  let high = tokens.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (tokens[mid].start < offset) low = mid + 1;
    else high = mid;
  }
  return low;
}

function commentsBetween(tokens, from, to) {
  if (!(to > from)) return [];
  const found = [];
  for (let index = firstTokenAt(tokens, from); index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.start >= to) break;
    if (token.type === "comment") found.push(token);
  }
  return found;
}

function identBetween(tokens, value, from, to) {
  for (let index = firstTokenAt(tokens, from); index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.start >= to) break;
    if (token.type === "ident" && token.value === value) return token;
  }
  return null;
}

function braced(text, statement) {
  const open = text.indexOf("{", statement.range.start);
  return {
    type: "object",
    fields: statement.fields ?? [],
    range: { start: open, end: statement.range.end },
  };
}

function emitSlice(printer, text, start, end) {
  printer.emit(text.slice(start, end), start, end);
}

function clampCaret(text, caret) {
  const start = clampOffset(text, caret?.start);
  const end = clampOffset(text, caret?.end ?? caret?.start);
  return { start: Math.min(start, end), end: Math.max(start, end) };
}

function clampOffset(text, offset) {
  if (!Number.isInteger(offset)) return 0;
  return Math.min(text.length, Math.max(0, offset));
}

function mapOffset(segments, offset, oldLength, newLength) {
  if (!Number.isInteger(offset) || offset <= 0) return 0;
  if (offset >= oldLength) return newLength;
  let container = null;
  for (const segment of segments) {
    if (offset < segment.oldStart || offset > segment.oldEnd) continue;
    if (!container || segment.oldEnd - segment.oldStart < container.oldEnd - container.oldStart) container = segment;
  }
  if (container) {
    const oldSpan = container.oldEnd - container.oldStart;
    const newSpan = container.newEnd - container.newStart;
    if (oldSpan <= 0) return container.newStart;
    const pos = container.newStart + Math.round(((offset - container.oldStart) / oldSpan) * newSpan);
    return Math.min(container.newEnd, Math.max(container.newStart, pos));
  }
  let next = null;
  for (const segment of segments) {
    if (segment.oldStart >= offset && (!next || segment.oldStart < next.oldStart)) next = segment;
  }
  return next ? next.newStart : newLength;
}

class Printer {
  constructor() {
    this.out = "";
    this.segments = [];
  }

  write(chunk) {
    this.out += chunk;
  }

  emit(chunk, oldStart, oldEnd) {
    const newStart = this.out.length;
    this.out += chunk;
    if (Number.isInteger(oldStart) && Number.isInteger(oldEnd) && oldEnd >= oldStart) {
      this.segments.push({ oldStart, oldEnd, newStart, newEnd: this.out.length });
    }
  }
}
