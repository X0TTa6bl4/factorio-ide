/** Отступы и безопасные правки пробелов в редакторе сценариев. */

import { requiredEventArguments } from "./event-complete.js";
import { eventSourceTokens, eventTemplateExpressions, parseEventDeclarations, rewriteDeclarationHeaders } from "./event-declarations.js";
import { prepareScenarioClass } from "./event-script.js";
import { Signal } from "./signal-profile.js";
import { isSignalToken } from "./signal-token.js";

const CLOSERS = { "{": "}", "(": ")", "[": "]" };
const CONTROL = /^(if|for|while|switch|catch|with)$/u;
const BLOCK_KEYWORD = /^(else|try|finally|do)$/u;
const DECL_BEFORE_BRACE = /^(?:const|let|var)$/u;
const EXPRESSION_BEFORE_BRACE = /^(?:return|throw|new|typeof|void|delete|case|in|of|instanceof|await|yield|import|export)$/u;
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

function codeTokenIndexBefore(tokens, index) {
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    if (tokens[cursor].kind === "code") return cursor;
  }
  return -1;
}

function codeTokenBefore(tokens, index) {
  const at = codeTokenIndexBefore(tokens, index);
  return at >= 0 ? tokens[at] : null;
}

function codeTokenIndexAfter(tokens, index) {
  for (let cursor = index + 1; cursor < tokens.length; cursor += 1) {
    if (tokens[cursor].kind === "code") return cursor;
  }
  return -1;
}

const CONTINUATION_AFTER_CLOSE = /^(?:else|catch|finally|while)$/u;

function isArrowBeforeBrace(tokens, openIndex) {
  const gt = codeTokenIndexBefore(tokens, openIndex);
  if (gt < 0 || tokens[gt].text !== ">") return false;
  const eq = codeTokenIndexBefore(tokens, gt);
  return eq >= 0 && tokens[eq].text === "=";
}

function blockHeaderKind(tokens, openIndex) {
  if (isArrowBeforeBrace(tokens, openIndex)) return "arrow";
  const previous = codeTokenBefore(tokens, openIndex);
  if (!previous) return "block";
  const previousIndex = codeTokenIndexBefore(tokens, openIndex);
  if (CONTROL.test(previous.text)
    || (previous.kind === "code" && isBlockKeywordUse(tokens, previousIndex))) return previous.text;
  if (previous.text === ")") return "group";
  return "block";
}

function collectOpaqueSpans(tokens) {
  const spans = [];
  for (const token of tokens) {
    if (token.kind === "literal" || token.kind === "comment") {
      spans.push({ start: token.start, end: token.end });
    }
  }
  return spans;
}

function opaqueSpanIndexAtOrAfter(spans, offset) {
  let low = 0;
  let high = spans.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (spans[mid].start < offset) low = mid + 1;
    else high = mid;
  }
  return low;
}

function offsetInsideOpaqueSpan(spans, offset) {
  const index = opaqueSpanIndexAtOrAfter(spans, offset + 1) - 1;
  if (index < 0) return false;
  const span = spans[index];
  return span.start <= offset && offset < span.end;
}

function gapHasOpaqueSpan(spans, start, end) {
  for (let index = opaqueSpanIndexAtOrAfter(spans, start);
    index < spans.length && spans[index].start < end;
    index += 1) {
    if (spans[index].end > start) return true;
  }
  return false;
}

function innerHasSignificantLineBreak(text, opaqueSpans, openEnd, close) {
  const inner = text.slice(openEnd, close);
  if (!/\r?\n/u.test(inner)) return false;
  for (const match of inner.matchAll(/\r?\n/g)) {
    const at = openEnd + match.index;
    if (!offsetInsideOpaqueSpan(opaqueSpans, at)) return true;
  }
  return false;
}

function tokenIndexAt(tokens, offset) {
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.start === offset) return index;
  }
  return -1;
}

function matchingOpenParenIndex(tokens, closeIndex) {
  let depth = 0;
  for (let cursor = closeIndex; cursor >= 0; cursor -= 1) {
    const token = tokens[cursor];
    if (token.kind !== "code") continue;
    if (token.text === ")") depth += 1;
    else if (token.text === "(") {
      depth -= 1;
      if (depth === 0) return cursor;
    }
  }
  return -1;
}

function isMemberAccessName(tokens, nameIndex) {
  const before = codeTokenBefore(tokens, nameIndex);
  return before?.text === "." || before?.text === "?.";
}

function isBlockKeywordUse(tokens, index) {
  const token = tokens[index];
  if (token?.kind !== "code" || !BLOCK_KEYWORD.test(token.text)) return false;
  return !isMemberAccessName(tokens, index);
}

function openBraceDepthBefore(tokens, beforeIndex) {
  let depth = 0;
  for (let index = 0; index < beforeIndex; index += 1) {
    const token = tokens[index];
    if (token.kind !== "code") continue;
    if (token.text === "{") depth += 1;
    else if (token.text === "}") depth -= 1;
  }
  return depth;
}

function classMemberMethodBraceJoin(_text, tokens, openBraceIndex) {
  const closeParen = codeTokenBefore(tokens, openBraceIndex);
  if (!closeParen || closeParen.text !== ")") return false;
  const closeIndex = codeTokenIndexBefore(tokens, openBraceIndex);
  const openIndex = matchingOpenParenIndex(tokens, closeIndex);
  if (openIndex < 0) return false;
  const opener = codeTokenBefore(tokens, openIndex);
  if (!opener || !/^[A-Za-z_$][\w$]*$/u.test(opener.text)) return false;
  if (codeTokenBefore(tokens, openIndex)?.text === "function") return true;
  if (isMemberAccessName(tokens, openIndex)) return false;
  return openBraceDepthBefore(tokens, openIndex) === 1;
}

function parenGroupJoinsOpeningBrace(text, tokens, openBraceIndex) {
  const closeParen = codeTokenBefore(tokens, openBraceIndex);
  if (!closeParen || closeParen.text !== ")") return false;
  const closeIndex = codeTokenIndexBefore(tokens, openBraceIndex);
  const openIndex = matchingOpenParenIndex(tokens, closeIndex);
  if (openIndex < 0) return false;
  const opener = codeTokenBefore(tokens, openIndex);
  if (!opener) return false;
  const openerIndex = codeTokenIndexBefore(tokens, openIndex);
  if (CONTROL.test(opener.text)
    || (opener.kind === "code" && isBlockKeywordUse(tokens, openerIndex))) return true;
  if (/^[A-Za-z_$][\w$]*$/u.test(opener.text)) {
    const beforeOpener = codeTokenBefore(tokens, openerIndex);
    if (beforeOpener?.text === "function") return true;
    if (beforeOpener && (DECL_BEFORE_BRACE.test(beforeOpener.text) || beforeOpener.text === "."
      || beforeOpener.text === "?." || beforeOpener.text === "new")) return false;
    if (isMemberAccessName(tokens, openIndex)) return false;
    return classMemberMethodBraceJoin(text, tokens, openBraceIndex);
  }
  return false;
}

function identifierJoinsOpeningBrace(tokens, openBraceIndex) {
  const name = codeTokenBefore(tokens, openBraceIndex);
  if (!name || !/^[A-Za-z_$][\w$]*$/u.test(name.text)) return false;
  const nameIndex = codeTokenIndexBefore(tokens, openBraceIndex);
  const before = codeTokenBefore(tokens, nameIndex);
  if (!before) return true;
  if (DECL_BEFORE_BRACE.test(before.text)) return false;
  if (before.text === "function" || before.text === "class" || before.text === "extends") return true;
  if (isMemberAccessName(tokens, nameIndex)) return false;
  return false;
}

function openingBraceJoinsHeader(text, tokens, openBraceIndex) {
  if (openBraceIndex < 0) return false;
  if (isArrowBeforeBrace(tokens, openBraceIndex)) return true;
  const previous = codeTokenBefore(tokens, openBraceIndex);
  if (!previous) return false;
  const previousIndex = codeTokenIndexBefore(tokens, openBraceIndex);
  if (CONTROL.test(previous.text)
    || (previous.kind === "code" && isBlockKeywordUse(tokens, previousIndex))) return true;
  if (previous.text === ")") return parenGroupJoinsOpeningBrace(text, tokens, openBraceIndex);
  if (/^[A-Za-z_$][\w$]*$/u.test(previous.text)) {
    return identifierJoinsOpeningBrace(tokens, openBraceIndex);
  }
  return false;
}

function sameLineBraceJoinsHeader(text, tokens, openBraceIndex) {
  if (openingBraceJoinsHeader(text, tokens, openBraceIndex)) return true;
  const previous = codeTokenBefore(tokens, openBraceIndex);
  if (!previous) return false;
  if (previous.text === ")") {
    const closeIndex = codeTokenIndexBefore(tokens, openBraceIndex);
    const openIndex = matchingOpenParenIndex(tokens, closeIndex);
    if (openIndex < 0) return false;
    const opener = codeTokenBefore(tokens, openIndex);
    if (!opener) return false;
    const openerIndex = codeTokenIndexBefore(tokens, openIndex);
    if (CONTROL.test(opener.text)
      || (opener.kind === "code" && isBlockKeywordUse(tokens, openerIndex))) return true;
    if (DECL_BEFORE_BRACE.test(opener.text) || isMemberAccessName(tokens, openIndex)) return false;
    return classMemberMethodBraceJoin(text, tokens, openBraceIndex);
  }
  if (/^[A-Za-z_$][\w$]*$/u.test(previous.text)) {
    return identifierJoinsOpeningBrace(tokens, openBraceIndex);
  }
  return false;
}

function joinLineBeforeBrace(text, tokens, opaqueSpans, openStart) {
  const openLine = lineStartAt(text, openStart);
  if (text.slice(openLine, openStart).trim() !== "") return null;
  if (gapHasOpaqueSpan(opaqueSpans, openLine, openStart)) return null;
  const headerStart = openLine > 0 ? lineStartAt(text, openLine - 1) : 0;
  const headerSlice = text.slice(headerStart, openLine);
  if (/\/\/[^\n\r]*/u.test(headerSlice)) return null;
  let boundary = openLine;
  if (boundary > 0 && text[boundary - 1] === "\n") boundary -= 1;
  if (boundary > 0 && text[boundary - 1] === "\r") boundary -= 1;
  const headerLine = lineStartAt(text, boundary);
  const headerTail = text.slice(headerLine, boundary);
  if (headerTail.trim() === "") return null;
  const openIndex = tokenIndexAt(tokens, openStart);
  if (!openingBraceJoinsHeader(text, tokens, openIndex)) return null;
  return { start: boundary, end: openStart, value: " " };
}

function isSwitchBodyBrace(tokens, openIndex) {
  if (blockHeaderKind(tokens, openIndex) === "switch") return true;
  const previous = codeTokenBefore(tokens, openIndex);
  if (previous?.text !== ")") return false;
  const closeIndex = codeTokenIndexBefore(tokens, openIndex);
  const parenOpen = matchingOpenParenIndex(tokens, closeIndex);
  return codeTokenBefore(tokens, parenOpen)?.text === "switch";
}

function buildSwitchStatementIndent(tokens) {
  const extra = new Array(tokens.length).fill(0);
  const stack = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.kind !== "code") continue;
    if (token.text === "{") {
      stack.push({ switchBody: isSwitchBodyBrace(tokens, index), caseBody: false });
      continue;
    }
    if (token.text === "}") {
      stack.pop();
      continue;
    }
    const frame = stack.at(-1);
    if (!frame?.switchBody) continue;
    if (token.text === "case" || token.text === "default") {
      frame.caseBody = false;
      continue;
    }
    if (token.text === ":") {
      for (let cursor = codeTokenIndexBefore(tokens, index); cursor >= 0; cursor = codeTokenIndexBefore(tokens, cursor)) {
        const label = tokens[cursor];
        if (label.text === "case" || label.text === "default") {
          frame.caseBody = true;
          break;
        }
        if (label.kind === "code" && !/^(?:\d+|[A-Za-z_$][\w$]*)$/u.test(label.text)) break;
      }
      continue;
    }
    if (frame.caseBody) extra[index] = 1;
  }
  return extra;
}

function joinContinuationAfterClose(text, tokens, opaqueSpans, closeIndex, headerKind) {
  const nextIndex = codeTokenIndexAfter(tokens, closeIndex);
  if (nextIndex < 0) return null;
  const next = tokens[nextIndex];
  if (!CONTINUATION_AFTER_CLOSE.test(next.text)) return null;
  if (next.text === "while" && headerKind !== "do") return null;
  const close = tokens[closeIndex];
  const gap = text.slice(close.end, next.start);
  if (!/\r?\n/u.test(gap)) return null;
  if (gapHasOpaqueSpan(opaqueSpans, close.end, next.start)) return null;
  return { start: close.end, end: next.start, value: " " };
}

function lineStartAt(text, offset) {
  return offset === 0 ? 0 : text.lastIndexOf("\n", offset - 1) + 1;
}

function lineEndAt(text, offset) {
  const next = text.indexOf("\n", offset);
  return next === -1 ? text.length : next;
}

function isBlockBraceOpen(tokens, openIndex) {
  const previous = codeTokenBefore(tokens, openIndex);
  if (!previous) return true;
  if (isArrowBeforeBrace(tokens, openIndex)) return true;
  if (previous.text === ")" || previous.text === "=>") return true;
  if (DECL_BEFORE_BRACE.test(previous.text) || EXPRESSION_BEFORE_BRACE.test(previous.text)) return false;
  const previousIndex = codeTokenIndexBefore(tokens, openIndex);
  if (CONTROL.test(previous.text)
    || (previous.kind === "code" && isBlockKeywordUse(tokens, previousIndex))) return true;
  if (/^[A-Za-z_$][\w$]*$/u.test(previous.text)) {
    return !isMemberAccessName(tokens, previousIndex);
  }
  return false;
}

function stackIndentDepth(stack) {
  const blocks = stack.filter((close) => close === "}").length;
  const parens = stack.filter((close) => close === ")").length;
  const brackets = stack.filter((close) => close === "]").length;
  return { blocks, parens, brackets };
}

function collectBraceLayoutEdits(text, tokens, opaqueSpans) {
  const edits = [];
  const joinedBraceOpens = new Set();
  const joinedContinuations = new Set();
  const skipIndentAt = new Set();
  const stack = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.kind !== "code") continue;
    if (token.text === "{") {
      const block = isBlockBraceOpen(tokens, index);
      stack.push({
        open: token.start,
        openEnd: token.end,
        openIndex: index,
        block,
        headerKind: block ? blockHeaderKind(tokens, index) : null,
        depth: stack.filter((frame) => frame.block).length,
      });
      continue;
    }
    if (token.text !== "}" || stack.length === 0) continue;
    const frame = stack.pop();
    if (!frame?.block) continue;
    const close = token.start;
    const inner = text.slice(frame.openEnd, close);
    if (!inner.trim()) continue;
    if (!innerHasSignificantLineBreak(text, opaqueSpans, frame.openEnd, close)) continue;
    const headerIndent = "\t".repeat(frame.depth);
    const bodyIndent = "\t".repeat(frame.depth + 1);
    const headerJoin = joinLineBeforeBrace(text, tokens, opaqueSpans, frame.open);
    if (headerJoin) {
      edits.push(headerJoin);
      joinedBraceOpens.add(frame.open);
      skipIndentAt.add(frame.open);
    }
    const openLineEnd = lineEndAt(text, frame.open);
    const openTail = text.slice(frame.openEnd, openLineEnd);
    const openTailBody = openTail.replace(/^[ \t]*/, "");
    if (openTailBody !== ""
      && !openTailBody.startsWith("//")
      && !openTailBody.startsWith("/*")) {
      const trimEnd = frame.openEnd + (openTail.match(/^[ \t]*/u)?.[0].length ?? 0);
      edits.push({ start: frame.openEnd, end: trimEnd, value: `\n${bodyIndent}` });
    }
    const closeLine = lineStartAt(text, close);
    const beforeClose = text.slice(closeLine, close);
    const closePrefix = beforeClose.trimEnd();
    if (closePrefix !== "" && closePrefix !== "}") {
      const boundary = closeLine + beforeClose.trimEnd().length;
      edits.push({ start: boundary, end: close, value: `\n${headerIndent}` });
    }
    const continuation = joinContinuationAfterClose(text, tokens, opaqueSpans, index, frame.headerKind);
    if (continuation) {
      const closeLineEnd = lineEndAt(text, close);
      const tail = text.slice(close + 1, closeLineEnd);
      if (/^[ \t]+$/u.test(tail)) {
        edits.push({ start: close + 1, end: continuation.end, value: continuation.value });
      } else {
        edits.push(continuation);
      }
      const nextIndex = codeTokenIndexAfter(tokens, index);
      if (nextIndex >= 0) {
        joinedContinuations.add(tokens[nextIndex].start);
        skipIndentAt.add(tokens[nextIndex].start);
      }
    }
  }
  return { edits, joinedBraceOpens, joinedContinuations, skipIndentAt };
}

export function formatEventSource(text, selection) {
  const tokens = eventSourceTokens(text);
  const opaqueSpans = collectOpaqueSpans(tokens);
  const stack = [];
  const layout = collectBraceLayoutEdits(text, tokens, opaqueSpans);
  const switchIndent = buildSwitchStatementIndent(tokens);
  const edits = [...layout.edits];
  let previous = null;
  function trimTrailing(start, end, final = false) {
    const gap = text.slice(start, end);
    const trailing = final ? /[ \t]+(?=\r?\n|$)/gu : /[ \t]+(?=\r?\n)/gu;
    for (const match of gap.matchAll(trailing)) {
      const at = start + match.index;
      edits.push({ start: at, end: at + match[0].length, value: "" });
    }
  }
  for (let tokenIndex = 0; tokenIndex < tokens.length; tokenIndex += 1) {
    const token = tokens[tokenIndex];
    const line = token.start === 0 ? 0 : text.lastIndexOf("\n", token.start - 1) + 1;
    const prefix = text.slice(line, token.start);
    const from = previous?.end ?? 0;
    const continuationJoin = previous?.kind === "code" && previous.text === "}"
      && token.kind === "code" && CONTINUATION_AFTER_CLOSE.test(token.text)
      && layout.joinedContinuations.has(token.start);
    if (!continuationJoin) trimTrailing(from, token.start);
    if (/^[ \t]*$/u.test(prefix) && !layout.skipIndentAt.has(token.start)) {
      const closes = token.kind === "code" && token.text === stack.at(-1);
      const { blocks, parens, brackets } = stackIndentDepth(stack);
      let level = blocks;
      if (closes) {
        if (token.text === "}") level = Math.max(0, blocks - 1);
        else if (token.text === "]") level = blocks + parens;
        else if (token.text === ")") level = blocks + Math.max(0, parens - 1);
        else level = Math.max(0, stack.length - 1);
      } else {
        const top = stack.at(-1);
        level = blocks;
        if (top === ")") level += parens;
        else if (top === "]") level += parens + brackets;
      }
      if (token.text !== "}") level += switchIndent[tokenIndex] ?? 0;
      const indent = "\t".repeat(level);
      if (prefix !== indent) edits.push({ start: line, end: token.start, value: indent });
    } else if (previous?.kind === "code" && token.kind === "code") {
      const gap = text.slice(from, token.start);
      const afterClose = previous.text === "}" && CONTINUATION_AFTER_CLOSE.test(token.text);
      const braceOnSameLine = token.text === "{" && !/\r?\n/u.test(gap);
      const headerJoinsBrace = token.text === "{" && (
        openingBraceJoinsHeader(text, tokens, tokenIndex)
        || (braceOnSameLine && sameLineBraceJoinsHeader(text, tokens, tokenIndex))
      );
      const space = afterClose
        || (token.text === "(" && CONTROL.test(previous.text))
        || headerJoinsBrace;
      const joinedGap = (token.text === "{" && layout.joinedBraceOpens.has(token.start))
        || (CONTINUATION_AFTER_CLOSE.test(token.text) && layout.joinedContinuations.has(token.start));
      if (space && !joinedGap && gap !== " " && /^[ \t]*$/u.test(gap)) {
        edits.push({ start: from, end: token.start, value: " " });
      }
    }
    track(stack, token);
    previous = token;
  }
  trimTrailing(previous?.end ?? 0, text.length, true);
  edits.sort((left, right) => left.start - right.start || left.end - right.end);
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
