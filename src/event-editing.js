/** Отступы и безопасные правки пробелов в редакторе сценариев. */

import { eventSourceTokens, parseEventDeclarations, rewriteDeclarationHeaders } from "./event-declarations.js";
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
  return signalIssues(tokens).map((issue) => ({
    ...issue,
    block: blockOf(issue.range?.start),
  }));
}
