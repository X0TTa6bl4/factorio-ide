/** Отступы и безопасные правки пробелов в редакторе сценариев. */

import { requiredEventArguments } from "./event-complete.js";
import { eventSourceTokens, eventTemplateExpressions, parseEventDeclarations, rewriteDeclarationHeaders } from "./event-declarations.js";
import { prepareScenarioClass } from "./event-script.js";
import { Signal } from "./signal-profile.js";
import { isSignalToken } from "./signal-token.js";

const CLOSERS = { "{": "}", "(": ")", "[": "]" };
const CONTROL = /^(if|for|while|switch|catch|with)$/u;

function track(stack, token) {
  if (token.kind !== "code") return;
  if (Object.hasOwn(CLOSERS, token.text)) stack.push(CLOSERS[token.text]);
  else if (token.text === stack.at(-1)) stack.pop();
}

export function eventLineBreak(text, start, end) {
  const lineStart = start === 0 ? 0 : text.lastIndexOf("\n", start - 1) + 1;
  const line = text.slice(lineStart, start);
  const indent = /^[ \t]*/u.exec(line)[0];
  const stack = [];
  for (const token of eventSourceTokens(text.slice(0, start))) {
    if (token.start < lineStart) continue;
    track(stack, token);
  }
  const close = stack.at(-1);
  const deeper = close ? `${indent}\t` : indent;
  const after = text.slice(end);
  const paired = Boolean(close) && after.trimStart()[0] === close && /^[ \t]*[^\s]/u.test(after);
  const value = `\n${deeper}${paired ? `\n${indent}` : ""}`;
  return {
    value,
    end: end + (paired ? /^[ \t]*/u.exec(after)[0].length : 0),
    cursor: 1 + deeper.length,
  };
}

export function formatEventSource(text, selection) {
  const stack = [];
  const edits = [];
  let previous = null;
  function trimTrailing(start, end, final = false) {
    const gap = text.slice(start, end);
    const trailing = final ? /[ \t]+(?=\r?\n|$)/gu : /[ \t]+(?=\r?\n)/gu;
    for (const match of gap.matchAll(trailing)) {
      const at = start + match.index;
      edits.push({ start: at, end: at + match[0].length, value: "" });
    }
  }
  for (const token of eventSourceTokens(text)) {
    const line = token.start === 0 ? 0 : text.lastIndexOf("\n", token.start - 1) + 1;
    const prefix = text.slice(line, token.start);
    const from = previous?.end ?? 0;
    trimTrailing(from, token.start);
    if (/^[ \t]*$/u.test(prefix)) {
      const closes = token.kind === "code" && token.text === stack.at(-1);
      const level = Math.max(0, stack.length - Number(closes));
      const indent = "\t".repeat(level);
      if (prefix !== indent) edits.push({ start: line, end: token.start, value: indent });
    } else if (previous?.kind === "code" && token.kind === "code") {
      const gap = text.slice(from, token.start);
      const blockHead = previous.text === ")" || /^[A-Za-z_$][\w$]*$/u.test(previous.text);
      const space = (token.text === "(" && CONTROL.test(previous.text)) || (token.text === "{" && blockHead);
      if (space && gap !== " " && /^[ \t]*$/u.test(gap)) {
        edits.push({ start: from, end: token.start, value: " " });
      }
    }
    track(stack, token);
    previous = token;
  }
  trimTrailing(previous?.end ?? 0, text.length, true);
  let value = "";
  let offset = 0;
  for (const edit of edits) {
    value += text.slice(offset, edit.start) + edit.value;
    offset = edit.end;
  }
  value += text.slice(offset);
  function map(position) {
    let delta = 0;
    for (const edit of edits) {
      if (edit.start > position) break;
      const difference = edit.value.length - (edit.end - edit.start);
      if (position < edit.end) return edit.start + delta + Math.min(position - edit.start, edit.value.length);
      delta += difference;
    }
    return position + delta;
  }
  return { text: value, start: map(selection.start), end: map(selection.end) };
}

function eventDelimiterIssue(tokens) {
  const stack = [];
  for (const token of tokens) {
    if (token.kind !== "code") continue;
    if (Object.hasOwn(CLOSERS, token.text)) {
      stack.push(token);
    } else if (Object.values(CLOSERS).includes(token.text)) {
      if (CLOSERS[stack.at(-1)?.text] !== token.text) return token;
      stack.pop();
    }
  }
  return stack.at(-1) ?? null;
}

function signalIssues(tokens) {
  const issues = [];
  for (let index = 0; index < tokens.length; index += 1) {
    if (tokens[index].text !== "Signal" || tokens[index - 1]?.text === ".") continue;
    let scope = Signal;
    let name = "Signal";
    while (tokens[index + 1]?.text === "." && /^[A-Za-z_$][\w$]*$/u.test(tokens[index + 2]?.text ?? "")) {
      index += 2;
      const member = tokens[index];
      name += `.${member.text}`;
      if (scope == null || !Object.hasOwn(scope, member.text)) {
        const expected = scope && Object.keys(scope).find((key) => key.toLowerCase() === member.text.toLowerCase())
          || (name === "Signal.Signal" ? "Signals" : "");
        issues.push({
          code: "unknown-signal-path",
          message: expected ? `В пути ${name} замените ${member.text} на ${expected}.` : `Неизвестный путь ${name}.`,
          range: { start: member.start, end: member.end },
        });
        break;
      }
      scope = scope[member.text];
      if (isSignalToken(scope)) break;
    }
  }
  return issues;
}

function syntaxNotice(raw, token) {
  if (token && raw.startsWith("Unexpected token")) return `Неожиданный символ «${token}».`;
  if (token && raw.startsWith("Unexpected identifier")) return `Неожиданное имя «${token}».`;
  if (/Unexpected end of input/u.test(raw)) return "Текст обрывается до закрывающей скобки.";
  return "Синтаксическая ошибка.";
}

function owningBlock(declarations, offset) {
  if (!Number.isInteger(offset)) return null;
  const found = declarations.find((item) => offset >= item.range.start && offset < item.range.end);
  return found?.name ?? null;
}

export function inspectEventSource(source) {
  if (!source.trim()) return [];
  const parsed = parseEventDeclarations(source);
  if (!parsed.ok) return parsed.diagnostics;
  let body;
  if (parsed.kind === "declarations") {
    body = rewriteDeclarationHeaders(source, parsed.declarations);
  } else {
    const prepared = prepareScenarioClass(source);
    if (!prepared.ok) return [{ code: prepared.code, message: prepared.message, range: null }];
    body = prepared.body;
  }
  const tokens = eventSourceTokens(source).filter((token) => token.kind !== "comment");
  const blockOf = (offset) => (parsed.kind === "declarations" ? owningBlock(parsed.declarations, offset) : null);
  try {
    // Компиляция синтаксиса. Сценарий выполняет только Worker при запуске.
    new Function(`"use strict";\n${body}\n`);
  } catch (error) {
    const raw = error instanceof Error ? error.message : "Синтаксическая ошибка";
    const unexpected = /^Unexpected (?:token|identifier) ['"](.*)['"]$/u.exec(raw)?.[1];
    const candidates = unexpected ? tokens.filter((token) => token.text === unexpected && token.kind === "code") : [];
    const at = eventDelimiterIssue(tokens) ?? (candidates.length === 1 ? candidates[0] : null);
    const range = at ? { start: at.start, end: at.end } : null;
    return [{
      code: "invalid-script",
      message: syntaxNotice(raw, unexpected),
      range,
      block: blockOf(range?.start),
    }];
  }
  return [...signalIssues(tokens), ...missingArgumentIssues(source)].map((issue) => ({
    ...issue,
    block: blockOf(issue.range?.start),
  }));
}

function missingArgumentIssues(source) {
  const found = [];
  collectMissingArguments(source, 0, found);
  return found;
}

function collectMissingArguments(source, base, found) {
  const tokens = eventSourceTokens(source);
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.kind === "literal" && token.text.startsWith("`")) {
      for (const hole of eventTemplateExpressions(token.text)) {
        collectMissingArguments(token.text.slice(hole.start, hole.end), base + token.start + hole.start, found);
      }
    }
    if (token.kind !== "code" || token.text !== "(") continue;
    const callee = readCallee(tokens, index);
    const signature = callee ? requiredEventArguments(callee.names) : null;
    if (!signature || signature.required.length === 0) continue;
    const call = readCallArguments(tokens, index);
    if (!call) continue;
    const supplied = suppliedArguments(call.args);
    const missing = [];
    for (let slot = 0; slot < signature.required.length; slot += 1) {
      if (slot < supplied.definite) continue;
      if (supplied.open) break;
      missing.push(signature.required[slot]);
    }
    if (missing.length === 0) continue;
    found.push({
      code: "missing-argument",
      message: missingArgumentMessage(signature.method, missing),
      range: { start: base + callee.start, end: base + call.end },
    });
  }
}

function missingArgumentMessage(method, names) {
  if (names.length === 1) return `У ${method} не хватает аргумента ${names[0]}.`;
  const head = names.slice(0, -1).join(", ");
  return `У ${method} не хватает аргументов ${head} и ${names.at(-1)}.`;
}

function codeBefore(tokens, index) {
  for (let cursor = index; cursor >= 0; cursor -= 1) {
    if (tokens[cursor].kind === "code") return cursor;
  }
  return -1;
}

function identToken(token) {
  return token?.kind === "code"
    && /^(?:[A-Za-z_$]|\p{L})(?:[A-Za-z0-9_$]|\p{L}|\p{N})*$/u.test(token.text);
}

function readCallee(tokens, parenIndex) {
  let cursor = codeBefore(tokens, parenIndex - 1);
  if (cursor < 0) return null;
  if (tokens[cursor].text === ".") {
    const mark = codeBefore(tokens, cursor - 1);
    if (mark < 0 || tokens[mark].text !== "?") return null;
    cursor = codeBefore(tokens, mark - 1);
  }
  if (!identToken(tokens[cursor])) return null;
  const names = [tokens[cursor].text];
  let start = tokens[cursor].start;
  while (true) {
    const dot = codeBefore(tokens, cursor - 1);
    if (dot < 0 || tokens[dot].text !== ".") break;
    const mark = codeBefore(tokens, dot - 1);
    const owner = mark >= 0 && tokens[mark].text === "?" ? codeBefore(tokens, mark - 1) : mark;
    if (!identToken(tokens[owner])) break;
    names.unshift(tokens[owner].text);
    start = tokens[owner].start;
    cursor = owner;
  }
  const before = codeBefore(tokens, cursor - 1);
  if (before >= 0 && (tokens[before].text === "." || tokens[before].text === "?")) return null;
  return { names, start };
}

function readCallArguments(tokens, openIndex) {
  let depth = 0;
  const args = [];
  let current = [];
  for (let index = openIndex; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.kind !== "code") {
      if (depth >= 1) current.push(token);
      continue;
    }
    const text = token.text;
    if (text === "(" || text === "[" || text === "{") {
      depth += 1;
      if (depth > 1) current.push(token);
      continue;
    }
    if (text === ")" || text === "]" || text === "}") {
      if (depth === 1 && text === ")") {
        if (current.some((item) => item.kind === "code" || item.kind === "literal")) args.push(current);
        return { end: token.end, args };
      }
      depth -= 1;
      if (depth >= 1) current.push(token);
      continue;
    }
    if (depth === 1 && text === ",") {
      args.push(current);
      current = [];
      continue;
    }
    if (depth >= 1) current.push(token);
  }
  return null;
}

function codeOnly(tokens) {
  return tokens.filter((token) => token.kind === "code");
}

function isSpread(code) {
  return code[0]?.text === "." && code[1]?.text === "." && code[2]?.text === ".";
}

function suppliedArguments(args) {
  let definite = 0;
  let open = false;
  for (const arg of args) {
    const shape = argumentShape(arg);
    if (shape.kind === "empty" || open) continue;
    definite += shape.definite;
    open = shape.open;
  }
  return { definite, open };
}

function argumentShape(tokens) {
  const code = codeOnly(tokens);
  if (code.length === 0) {
    return tokens.some((token) => token.kind === "literal")
      ? { kind: "value", definite: 1, open: false }
      : { kind: "empty", definite: 0, open: false };
  }
  if (!isSpread(code)) return { kind: "value", definite: 1, open: false };
  const size = spreadSize(code.slice(3));
  return { kind: "spread", definite: size.definite, open: size.open };
}

function spreadSize(code) {
  if (code[0]?.text !== "[") return { definite: 0, open: true };
  const parsed = parseCodeList(code, "[", "]");
  if (!parsed || parsed.end !== code.length - 1) return { definite: 0, open: true };
  let definite = 0;
  let open = false;
  for (const element of parsed.items) {
    if (open) break;
    const inner = codeOnly(element);
    if (inner.length === 0) return { definite: 0, open: true };
    if (isSpread(inner)) {
      const nested = spreadSize(inner.slice(3));
      definite += nested.definite;
      open = nested.open;
    } else {
      definite += 1;
    }
  }
  return { definite, open };
}

function parseCodeList(code, openText, closeText) {
  if (code[0]?.text !== openText) return null;
  let depth = 0;
  const items = [];
  let current = [];
  for (let index = 0; index < code.length; index += 1) {
    const text = code[index].text;
    if (text === "(" || text === "[" || text === "{") {
      depth += 1;
      if (depth > 1) current.push(code[index]);
      continue;
    }
    if (text === ")" || text === "]" || text === "}") {
      depth -= 1;
      if (depth === 0) {
        if (text !== closeText) return null;
        if (current.length > 0) items.push(current);
        return { items, end: index };
      }
      current.push(code[index]);
      continue;
    }
    if (depth === 1 && text === ",") {
      items.push(current);
      current = [];
      continue;
    }
    if (depth >= 1) current.push(code[index]);
  }
  return null;
}
