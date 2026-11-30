/** Превью конфигурации для подсказок. Исходный текст, вставка и файл схемы не меняются. */

import { tokenize } from "./config-grammar.js";

/** Плоский показ вложенных записей: поля и значения сохраняются, фигурные скобки записей не печатаются. */
export function previewConfiguration(text) {
  if (typeof text !== "string" || text === "") return "";
  const tokens = tokenize(text);
  const nodes = readNodes(text, tokens, 0, tokens.length);
  return printNodes(nodes, 0, false).join("\n").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n");
}

/** Превью вызова или объекта вокруг каретки. Пусто, если вложенных полей нет. */
export function previewAround(text, caret) {
  if (typeof text !== "string" || text === "") return "";
  const slice = sliceAround(text, caret);
  if (!slice || !/[{}]/u.test(slice)) return "";
  const display = previewConfiguration(slice);
  if (!display.includes(":")) return "";
  return display;
}

function sliceAround(text, caret) {
  const tokens = tokenize(text);
  const at = clamp(text, caret);
  const stack = [];
  const closed = [];
  tokens.forEach((token, index) => {
    if (token.type === "(") stack.push(index);
    else if (token.type === ")" && stack.length) closed.push([stack.pop(), index]);
  });
  const containing = closed.filter(([open, close]) => tokens[open].start <= at && at <= tokens[close].end);
  let chosen = containing.sort((left, right) => left[0] - right[0])[0] ?? null;
  if (!chosen) {
    const open = stack.find((index) => tokens[index].start <= at);
    if (open !== undefined) chosen = [open, null];
  }
  if (!chosen) return "";
  const [open, close] = chosen;
  const start = headStart(tokens, open);
  const end = close === null ? text.length : tokens[close].end;
  return text.slice(start, end);
}

function headStart(tokens, parenIndex) {
  let index = parenIndex;
  let start = tokens[parenIndex].start;
  while (index > 0) {
    const prev = tokens[index - 1];
    if (prev.type !== "ident" && prev.type !== ".") break;
    start = prev.start;
    index -= 1;
  }
  return start;
}

function readNodes(text, tokens, start, end) {
  const nodes = [];
  let index = start;
  let comments = [];
  while (index < end) {
    const token = tokens[index];
    if (!token) break;
    if (token.type === "comment") {
      comments.push(text.slice(token.start, token.end));
      index += 1;
      continue;
    }
    if (token.type === ",") {
      const last = nodes.at(-1);
      if (last) last.comma = true;
      index += 1;
      continue;
    }
    if (token.type === "}" || token.type === "]" || token.type === ")") break;
    const produced = readPiece(text, tokens, index, end);
    if (!produced || produced.next <= index) {
      index += 1;
      continue;
    }
    produced.node.comments = [...comments, ...(produced.node.comments ?? [])];
    comments = [];
    nodes.push(produced.node);
    index = produced.next;
  }
  if (comments.length) {
    nodes.push({ kind: "comment", text: comments.join("\n"), comma: false, comments: [] });
  }
  return nodes;
}

function readPiece(text, tokens, index, end) {
  const token = tokens[index];
  if (token.type === "ident" && tokens[index + 1]?.type === ":") {
    const value = readValue(text, tokens, index + 2, end);
    return {
      node: { kind: "field", key: token.value, value: value.node, comma: false, comments: [] },
      next: value.next,
    };
  }
  if (token.type === "{") return readGroup(text, tokens, index, end, "{", "}", "object");
  if (token.type === "[") return readGroup(text, tokens, index, end, "[", "]", "array");
  if (startsCall(tokens, index, end)) return readCall(text, tokens, index, end);
  return readAtom(text, tokens, index);
}

function readValue(text, tokens, index, end) {
  const comments = [];
  while (index < end && tokens[index]?.type === "comment") {
    comments.push(text.slice(tokens[index].start, tokens[index].end));
    index += 1;
  }
  if (index >= end) return { node: null, next: index };
  const token = tokens[index];
  if (token.type === "," || token.type === "}" || token.type === "]" || token.type === ")") {
    return { node: null, next: index };
  }
  const produced = readPiece(text, tokens, index, end);
  if (produced?.node && comments.length) {
    produced.node.comments = [...comments, ...(produced.node.comments ?? [])];
  }
  return produced ?? { node: null, next: index + 1 };
}

function readGroup(text, tokens, index, end, open, close, kind) {
  const bracket = readBracket(tokens, index, end, open, close);
  const inner = readNodes(text, tokens, bracket.from, bracket.to);
  const node = kind === "array"
    ? { kind: "array", items: inner, comma: false, comments: [] }
    : { kind: "object", fields: inner, comma: false, comments: [] };
  return { node, next: bracket.next };
}

function readCall(text, tokens, index, end) {
  const from = tokens[index].start;
  let cursor = index;
  if (tokens[cursor].value === "new") cursor += 1;
  while (cursor < end && (tokens[cursor].type === "ident" || tokens[cursor].type === ".")) cursor += 1;
  const head = text.slice(from, tokens[cursor].start).replace(/\s+/g, " ").trim();
  const bracket = readBracket(tokens, cursor, end, "(", ")");
  return {
    node: { kind: "call", head, body: readNodes(text, tokens, bracket.from, bracket.to), comma: false, comments: [] },
    next: bracket.next,
  };
}

function readAtom(text, tokens, index) {
  const first = tokens[index];
  let last = index;
  if (first.type === "ident") {
    let cursor = index + 1;
    while (tokens[cursor]?.type === "." && tokens[cursor + 1]?.type === "ident") {
      last = cursor + 1;
      cursor += 2;
    }
  }
  return {
    node: { kind: "atom", text: text.slice(first.start, tokens[last].end), comma: false, comments: [] },
    next: last + 1,
  };
}

function startsCall(tokens, index, end) {
  let cursor = index;
  if (tokens[cursor]?.type === "ident" && tokens[cursor].value === "new") cursor += 1;
  if (tokens[cursor]?.type !== "ident") return false;
  while (cursor < end && (tokens[cursor].type === "ident" || tokens[cursor].type === ".")) cursor += 1;
  return tokens[cursor]?.type === "(";
}

function readBracket(tokens, index, end, open, close) {
  let depth = 1;
  let cursor = index + 1;
  while (cursor < end) {
    if (tokens[cursor].type === open) depth += 1;
    else if (tokens[cursor].type === close) {
      depth -= 1;
      if (depth === 0) return { from: index + 1, to: cursor, next: cursor + 1 };
    }
    cursor += 1;
  }
  return { from: index + 1, to: end, next: end };
}

function printNodes(nodes, indent, inArray) {
  const pad = "  ".repeat(indent);
  const lines = [];
  let index = 0;
  let previousObject = false;
  while (index < nodes.length) {
    const node = nodes[index];
    if (node.kind === "comment") {
      lines.push(...noteLines(node.text, pad));
      index += 1;
      previousObject = false;
      continue;
    }
    if (node.kind === "atom") {
      const words = [];
      const notes = [];
      while (index < nodes.length && nodes[index].kind === "atom") {
        notes.push(...(nodes[index].comments ?? []));
        words.push(`${nodes[index].text}${nodes[index].comma ? "," : ""}`);
        index += 1;
      }
      lines.push(...noteLines(notes.join("\n"), pad));
      if (index < nodes.length && nodes[index].kind === "call") {
        const call = printCall(nodes[index], indent);
        call[0] = `${pad}${words.join(" ")} ${call[0].trimStart()}`;
        lines.push(...call);
        index += 1;
      } else lines.push(`${pad}${words.join(" ")}`);
      previousObject = false;
      continue;
    }
    lines.push(...noteLines((node.comments ?? []).join("\n"), pad));
    if (node.kind === "field") {
      lines.push(...printField(node, indent));
      previousObject = false;
    } else if (node.kind === "call") {
      lines.push(...printCall(node, indent));
      previousObject = false;
    } else if (node.kind === "array") {
      lines.push(...withComma(printArray(node, indent), node.comma));
      previousObject = false;
    } else if (node.kind === "object") {
      const inner = printNodes(node.fields, indent, false);
      if (inner.length) {
        if (inArray && previousObject) lines.push("");
        lines.push(...withComma(inner, node.comma));
        previousObject = true;
      }
    }
    index += 1;
  }
  return lines;
}

function printField(node, indent) {
  const pad = "  ".repeat(indent);
  const notes = noteLines((node.value?.comments ?? []).join("\n"), pad);
  const value = node.value;
  if (!value || value.kind === "object" && value.fields.length === 0) {
    return [...notes, `${pad}${node.key}:${node.comma ? "," : ""}`];
  }
  if (value.kind === "object") {
    const inner = printNodes(value.fields, indent + 1, false);
    if (!inner.length) return [...notes, `${pad}${node.key}:${node.comma ? "," : ""}`];
    return [...notes, `${pad}${node.key}:`, ...withComma(inner, node.comma)];
  }
  if (value.kind === "array") {
    const lines = printArray(value, indent);
    lines[0] = `${pad}${node.key}: ${lines[0].trimStart()}`;
    return [...notes, ...withComma(lines, node.comma)];
  }
  if (value.kind === "call") {
    const lines = printCall(value, indent);
    lines[0] = `${pad}${node.key}: ${lines[0].trimStart()}`;
    return [...notes, ...withComma(lines, node.comma)];
  }
  return [...notes, `${pad}${node.key}: ${value.text ?? ""}${node.comma ? "," : ""}`];
}

function printCall(node, indent) {
  const pad = "  ".repeat(indent);
  const inner = printNodes(node.body, indent + 1, false);
  if (!inner.length) return [`${pad}${node.head}()${node.comma ? "," : ""}`];
  return [`${pad}${node.head}(`, ...inner, `${pad})${node.comma ? "," : ""}`];
}

function printArray(node, indent) {
  const pad = "  ".repeat(indent);
  const inner = printNodes(node.items, indent + 1, true);
  if (!inner.length) return [`${pad}[]`];
  return [`${pad}[`, ...inner, `${pad}]`];
}

function withComma(lines, comma) {
  if (!comma || lines.length === 0) return lines;
  const copy = lines.slice();
  if (!copy.at(-1).endsWith(",")) copy[copy.length - 1] += ",";
  return copy;
}

function noteLines(text, pad) {
  if (!text) return [];
  return text.split("\n").filter((line) => line !== "").map((line) => pad + line);
}

function clamp(text, caret) {
  const offset = Number.isInteger(caret) ? caret : text.length;
  return Math.min(text.length, Math.max(0, offset));
}
