/** Структурный ввод конфигурации. Не исполняет текст и не зависит от DOM. */

import { analyzeBlocks, visitBlocks } from "./config-blocks.js";
import { formatConfiguration } from "./config-format.js";
import { tokenize } from "./config-grammar.js";
import { OBJECT_TYPES, fieldSlot as schemaFieldSlot, remainingFields, selectorFieldList, selectorOperation } from "./config-schema.js";

const OPEN_CLOSER = { "(": ")", "[": "]", "{": "}" };
const CLOSER_OPEN = { ")": "(", "]": "[", "}": "{" };

/** Заготовка значения известного поля. Скаляр пару скобок не получает. */
export function fieldScaffold(descriptor) {
  if (!descriptor || descriptor.value !== "object") return null;
  if (descriptor.array) {
    const types = descriptor.types ?? [];
    const objects = types.length > 0 && types.every((name) => Object.hasOwn(OBJECT_TYPES, name));
    if (objects) return { text: "[{}]", caret: 2, pairs: [{ open: 0, close: 3 }, { open: 1, close: 2 }] };
    return { text: "[]", caret: 1, pairs: [{ open: 0, close: 1 }] };
  }
  return { text: "{}", caret: 1, pairs: [{ open: 0, close: 1 }] };
}

/** Пустой слот поля: скаляр `имя: ,`, объект и массив — со скобками и запятой снаружи. */
export function emptyFieldText(name, descriptor) {
  const scaffold = fieldScaffold(descriptor);
  if (!scaffold) {
    return { scaffold: false, text: `${name}: ,`, caret: name.length + 2, pairs: [] };
  }
  const prefix = `${name}: `;
  return {
    scaffold: true,
    text: `${prefix}${scaffold.text},`,
    caret: prefix.length + scaffold.caret,
    pairs: scaffold.pairs.map((pair) => ({
      open: prefix.length + pair.open,
      close: prefix.length + pair.close,
    })),
  };
}

/**
 * Правка по beforeinput. `null` — оставить ввод браузеру.
 * Пары — автоматически созданные скобки; close указывает на закрывающую.
 */
export function planStructuralInput(text, action, pairs = []) {
  const source = typeof text === "string" ? text : "";
  const start = clamp(source, action?.start);
  const end = clamp(source, action?.end);
  const type = action?.inputType ?? "";
  const data = typeof action?.data === "string" ? action.data : "";
  if (action?.composing) return null;
  if (type === "deleteContentBackward" && start === end) return planBackspace(source, start, pairs);
  if ((type === "insertLineBreak" || type === "insertParagraph") && start === end) {
    const planned = planEnter(source, start);
    if (!planned) return null;
    return finishPlan(source, planned, pairs);
  }
  if (type !== "insertText" || data.length !== 1 || start !== end) return null;
  if (opaqueAt(source, start)) return null;
  if (Object.hasOwn(OPEN_CLOSER, data)) return planOpener(source, start, data, pairs);
  if (Object.hasOwn(CLOSER_OPEN, data)) return planCloser(source, start, data, pairs);
  if (data === ":") return planColon(source, start, pairs);
  return null;
}

/** Сдвиг пар после чужой правки. Пара, объявшая замену, сохраняет закрывающую. */
export function rebasePairs(pairs, start, oldEnd, oldText, newText) {
  const removed = oldEnd - start;
  const inserted = newText.length - (oldText.length - removed);
  const delta = inserted - removed;
  const next = [];
  for (const pair of pairs ?? []) {
    if (pair.close < start) next.push({ open: pair.open, close: pair.close });
    else if (pair.open >= oldEnd) next.push({ open: pair.open + delta, close: pair.close + delta });
    else if (pair.open < start && pair.close >= oldEnd) next.push({ open: pair.open, close: pair.close + delta });
  }
  return next;
}

/** Перенос пар на новый текст и добавление только что созданных. */
export function adoptPairs(pairs, oldText, newText, created = []) {
  if (oldText === newText) return [...(pairs ?? []).map(copyPair), ...created.map(copyPair)];
  let start = 0;
  const limit = Math.min(oldText.length, newText.length);
  while (start < limit && oldText[start] === newText[start]) start += 1;
  let suffix = 0;
  while (
    suffix < oldText.length - start
    && suffix < newText.length - start
    && oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]
  ) suffix += 1;
  return rebasePairs(pairs, start, oldText.length - suffix, oldText, newText).concat(created.map(copyPair));
}

/** Как продолжить объект после принятого значения. */
export function continueAfterValue(text, range, name) {
  const analysis = analyzeBlocks(text);
  const walk = analysis.contextAt(range.start);
  const frame = [...walk.frames].reverse().find((item) => item.kind === "object");
  if (!frame) return multilineValue(text, range, name);
  const block = blockByOpen(analysis, frame.start);
  const mode = continuationMode(text, frame);
  if (mode === "close" && block?.close && block.close.start >= range.end) {
    const delta = name.length - (range.end - range.start);
    return { text: name, caret: block.close.end + delta, reopen: false };
  }
  if (mode === "stay") {
    const comma = text.slice(range.start, range.end).includes(",") ? "," : "";
    const body = `${name}${comma}`;
    return { text: body, caret: range.start + body.length, reopen: false };
  }
  if (block?.close && !text.slice(block.open.start, block.close.end).includes("\n")) {
    const body = `${name}, `;
    return { text: body, caret: range.start + body.length, reopen: true };
  }
  return multilineValue(text, range, name);
}

export function descriptorAt(text, caret, name) {
  const walk = analyzeBlocks(text).contextAt(caret);
  const frame = [...walk.frames].reverse().find((item) => item.kind === "object");
  return frame?.schema?.descriptors?.find((item) => item.name === name) ?? null;
}

function planOpener(text, caret, opener, pairs) {
  const closer = OPEN_CLOSER[opener];
  if (text[caret] === closer) return null;
  const next = text.slice(0, caret) + opener + closer + text.slice(caret);
  return {
    text: next,
    caret: caret + 1,
    pairs: rebasePairs(pairs, caret, caret, text, next).concat([{ open: caret, close: caret + 1 }]),
  };
}

function planCloser(text, caret, closer, pairs) {
  const match = (pairs ?? []).find((pair) => pair.close === caret && text[caret] === closer);
  if (!match) return null;
  return {
    text,
    caret: caret + 1,
    pairs: pairs.filter((pair) => pair !== match).map(copyPair),
  };
}

function planBackspace(text, caret, pairs) {
  const match = (pairs ?? []).find((pair) => pair.close === caret && pair.open === caret - 1);
  if (!match) return null;
  if (CLOSER_OPEN[text[match.close]] !== text[match.open]) return null;
  const next = text.slice(0, match.open) + text.slice(match.close + 1);
  const kept = pairs.filter((pair) => pair !== match);
  return {
    text: next,
    caret: match.open,
    pairs: rebasePairs(kept, match.open, match.close + 1, text, next),
  };
}

function planColon(text, caret, pairs) {
  const tokens = tokenize(text);
  const nameToken = tokens.find((token) => token.type === "ident" && token.end === caret);
  if (!nameToken) return null;
  const walk = analyzeBlocks(text).contextAt(caret);
  if (walk.mode !== "key") return null;
  const name = text.slice(nameToken.start, nameToken.end);
  const descriptor = walk.frames.at(-1)?.schema?.descriptors?.find((item) => item.name === name);
  const built = emptyFieldText(name, descriptor);
  if (!built.scaffold) return null;
  let index = caret;
  while (text[index] === " " || text[index] === "\t") index += 1;
  if (text[index] === "{" || text[index] === "[") return null;
  const end = text[index] === "," ? index + 1 : caret;
  const next = text.slice(0, nameToken.start) + built.text + text.slice(end);
  const origin = nameToken.start;
  return {
    text: next,
    caret: origin + built.caret,
    pairs: rebasePairs(pairs, origin, end, text, next).concat(built.pairs.map((pair) => ({
      open: origin + pair.open,
      close: origin + pair.close,
    }))),
  };
}

function planEnter(text, caret) {
  if (opaqueAt(text, caret) || midToken(text, caret)) return null;
  const analysis = analyzeBlocks(text);
  const block = blockAtCaret(analysis, caret);
  if (!block || (block.kind !== "object" && block.kind !== "array" && block.kind !== "paren")) return null;
  if (!block.close) return null;
  if (block.kind === "array") {
    const gap = arrayGap(text, block, caret);
    if (gap.kind === "inside") return null;
    const objects = objectElementArray(block);
    const objectTail = gap.kind === "empty" || gap.kind === "object" || (gap.kind === "comma" && gap.prior === "}");
    if (objects && objectTail) return continueObjectArray(text, caret);
    if (gap.kind === "empty") return breakLine(text, block, caret, { comma: false });
    if (gap.kind === "inside") return null;
    const comma = gap.kind !== "comma" && gap.kind !== "empty";
    return breakLine(text, block, caret, { comma });
  }
  return breakObject(text, block, caret);
}

function breakObject(text, block, caret) {
  const place = tokenSituation(text, block, caret);
  if (place.kind === "inside") return null;
  const next = nextNonSpace(text, caret);
  const beforeCloser = next.index === block.close.start;
  if (place.kind === "incomplete" || place.kind === "empty") {
    if (!beforeCloser) return null;
    return breakLine(text, block, caret, { comma: false });
  }
  const comma = place.kind === "complete" && next.char !== ",";
  return breakLine(text, block, caret, { comma });
}

function breakLine(text, block, caret, { comma }) {
  const base = lineIndent(text, block.open.start);
  const sameLine = lineStart(text, caret) === lineStart(text, block.close.start);
  const indent = sameLine ? `${base}\t` : lineIndent(text, caret);
  let body = `${comma ? "," : ""}\n${indent}`;
  let end = caret;
  if (sameLine) {
    body += `\n${base}${text[block.close.start]}`;
    end = block.close.end;
  }
  const next = text.slice(0, caret) + body + text.slice(end);
  const placed = caret + (comma ? 1 : 0) + 1 + indent.length;
  return { text: next, caret: placed, range: { start: caret, end } };
}

function continueObjectArray(text, caret) {
  const formatted = formatConfiguration(text, { start: caret, end: caret });
  const source = formatted.text;
  const at = formatted.caret?.start ?? caret;
  const analysis = analyzeBlocks(source);
  const block = blockAtCaret(analysis, at);
  if (!block || block.kind !== "array" || !block.close || !objectElementArray(block)) {
    return null;
  }
  const indent = lineIndent(source, block.open.start);
  const inner = `${indent}\t`;
  const body = source.slice(block.open.end, block.close.start);
  const rel = Math.max(0, Math.min(body.length, at - block.open.end));
  let before = body.slice(0, rel).trim();
  let after = body.slice(rel).trim();
  if (before.endsWith(",")) before = before.slice(0, -1).trimEnd();
  if (after.startsWith(",")) after = after.slice(1).trimStart();
  if (body.includes("\n")) {
    if (after !== "") return insertObjectAtCaret(source, at, inner);
    return insertIntoMultilineArray(source, block, at, indent, inner);
  }
  const rows = [];
  if (before) rows.push(before);
  const objectRow = rows.length;
  rows.push("{}");
  if (after) rows.push(after);
  const lines = rows.map((row, index) => `${inner}${row}${index < rows.length - 1 ? "," : ""}`);
  const nextBody = `\n${lines.join("\n")}\n${indent}`;
  const start = block.open.start;
  const end = block.close.end;
  const next = source.slice(0, start) + `[${nextBody}]` + source.slice(end);
  let caretAt = start + 2;
  for (let index = 0; index < objectRow; index += 1) caretAt += lines[index].length + 1;
  caretAt += inner.length + 1;
  return {
    text: next,
    caret: caretAt,
    range: { start, end },
    extraPairs: [{ open: caretAt - 1, close: caretAt }],
  };
}

function insertObjectAtCaret(text, caret, inner) {
  let index = caret - 1;
  while (index >= 0 && (text[index] === " " || text[index] === "\t" || text[index] === "\n" || text[index] === "\r")) index -= 1;
  const needsComma = text[index] !== ",";
  const body = `${needsComma ? "," : ""}\n${inner}{}\n${inner}`;
  const next = text.slice(0, caret) + body + text.slice(caret);
  const placed = caret + (needsComma ? 1 : 0) + 1 + inner.length + 1;
  return {
    text: next,
    caret: placed,
    range: { start: caret, end: caret },
    extraPairs: [{ open: placed - 1, close: placed }],
  };
}

function insertIntoMultilineArray(text, block, caret, indent, inner) {
  let index = caret - 1;
  while (index >= block.open.end && (text[index] === " " || text[index] === "\t" || text[index] === "\n" || text[index] === "\r")) {
    index -= 1;
  }
  const needsComma = text[index] !== ",";
  const body = `${needsComma ? "," : ""}\n${inner}{}\n${indent}`;
  const next = text.slice(0, caret) + body + text.slice(block.close.start);
  const placed = caret + (needsComma ? 1 : 0) + 1 + inner.length + 1;
  return {
    text: next,
    caret: placed,
    range: { start: caret, end: block.close.start },
    extraPairs: [{ open: placed - 1, close: placed }],
  };
}

function finishPlan(text, planned, pairs) {
  const start = planned.range?.start ?? 0;
  const end = planned.range?.end ?? start;
  const kept = rebasePairs(pairs, start, end, text, planned.text);
  return {
    text: planned.text,
    caret: planned.caret,
    pairs: kept.concat(planned.extraPairs ?? []),
  };
}

function continuationMode(text, frame) {
  if (!frame?.schema || frame.schema.kind === "unknown" || !frame.schema.descriptors?.length) return "continue";
  let left = remainingFields(frame.schema, frame.seen);
  if (frame.owner === "Selector" && frame.key == null) {
    const end = objectEnd(text, frame.start);
    const allowed = new Set(selectorFieldList(selectorOperation(text.slice(frame.start, end))));
    left = left.filter((name) => allowed.has(name));
  }
  if (left.length === 0) return "close";
  const required = left.filter((name) => {
    const spec = frame.schema.descriptors.find((item) => item.name === name);
    return !spec || spec.required !== false;
  });
  return required.length === 0 ? "stay" : "continue";
}

function multilineValue(text, range, name) {
  const indent = lineIndent(text, range.start);
  const line = `${name},\n${indent}`;
  const next = text[range.end];
  const crowded = next !== undefined && next !== "\n" && next !== "\r" && next !== "}" && next !== "]" && next !== ")";
  const body = crowded ? `${line}\n${indent}` : line;
  return { text: body, caret: range.start + line.length, reopen: true };
}

function objectElementArray(block) {
  const slot = schemaFieldSlot(block.owner, block.key);
  if (!slot?.array || !slot.types?.length) return false;
  return slot.types.every((name) => Object.hasOwn(OBJECT_TYPES, name));
}

function arrayGap(text, block, caret) {
  const tokens = tokenize(text);
  const prior = [];
  for (const token of tokens) {
    if (token.end <= block.open.end) continue;
    if (token.start >= block.close.start) break;
    if (token.end > caret) break;
    if (token.type === "comment") continue;
    prior.push(token);
  }
  const last = prior.at(-1);
  const from = last ? last.end : block.open.end;
  if (text.slice(from, caret).trim() !== "") return { kind: "inside" };
  if (!last) return { kind: "empty" };
  if (last.type === "}") return { kind: "object" };
  if (last.type === ",") return { kind: "comma", prior: prior.at(-2)?.type ?? "" };
  return { kind: "value" };
}

function tokenSituation(text, block, caret) {
  const tokens = tokenize(text);
  const prior = [];
  for (const token of tokens) {
    if (token.end <= block.open.end) continue;
    if (block.close && token.start >= block.close.start) break;
    if (token.end > caret) break;
    if (token.type === "comment") continue;
    prior.push(token);
  }
  const last = prior.at(-1);
  const from = last ? last.end : block.open.end;
  if (text.slice(from, caret).trim() !== "") return { kind: "inside" };
  if (!last) return { kind: "empty" };
  if (last.type === ",") return { kind: "after-comma" };
  if (last.type === ":" || last.type === "{" || last.type === "[" || last.type === "(" || last.type === "." || last.type === ",") {
    return { kind: "incomplete" };
  }
  if (last.type === "ident" || last.type === "number" || last.type === "string" || last.type === "}" || last.type === "]" || last.type === ")") {
    return { kind: "complete" };
  }
  return { kind: "incomplete" };
}

function blockAtCaret(analysis, caret) {
  let found = null;
  visitBlocks(analysis.blocks, (block) => {
    if (caret < block.range.start || caret > block.range.end) return;
    if (block.close && caret === block.close.end) return;
    found = block;
  });
  return found;
}

function blockByOpen(analysis, start) {
  let found = null;
  visitBlocks(analysis.blocks, (block) => {
    if (block.open?.start === start) found = block;
  });
  return found;
}

function opaqueAt(text, caret) {
  return tokenize(text).some((token) => {
    if (token.type === "string") {
      if (caret <= token.start || caret > token.end) return false;
      return token.closed === false || caret < token.end;
    }
    if (token.type !== "comment") return false;
    if (caret <= token.start || caret > token.end) return false;
    if (token.unclosed || text.startsWith("//", token.start)) return true;
    return caret < token.end;
  });
}

function midToken(text, caret) {
  return tokenize(text).some((token) => token.type !== "comment" && token.start < caret && caret < token.end);
}

function nextNonSpace(text, caret) {
  let index = caret;
  while (text[index] === " " || text[index] === "\t") index += 1;
  return { char: text[index], index };
}

function objectEnd(text, start) {
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    if (text[index] === "{") depth += 1;
    else if (text[index] === "}") {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  return text.length;
}

function lineStart(text, offset) {
  return offset <= 0 ? 0 : text.lastIndexOf("\n", offset - 1) + 1;
}

function lineIndent(text, offset) {
  const start = lineStart(text, Math.max(0, offset));
  return /^[ \t]*/u.exec(text.slice(start))[0];
}

function copyPair(pair) {
  return { open: pair.open, close: pair.close };
}

function clamp(text, offset) {
  if (!Number.isFinite(offset)) return 0;
  return Math.min(text.length, Math.max(0, offset));
}
