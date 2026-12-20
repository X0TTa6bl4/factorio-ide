/** Заголовки `Имя { … }` во вкладке «События». Грамматика схемы комбинаторов сюда не входит. */

import { cloneConfigJson } from "./json-value.js";

const PASCAL = /^[A-Z][A-Za-z0-9]*$/;
const REGEX_KEYWORDS = new Set([
  "return", "throw", "case", "delete", "void", "typeof", "instanceof",
  "in", "of", "new", "yield", "await", "else", "do",
]);
const IMPORT_MESSAGE = "Импорт добавляет страница: в сценарии доступны EventCombinator и Signal";

function diagnostic(code, message, range, block) {
  return {
    code,
    message,
    range,
    binding: range ? "value" : "document",
    block: block ?? null,
  };
}

function lineAt(source, index) {
  let line = 1;
  const end = Math.max(0, Math.min(index, source.length));
  for (let cursor = 0; cursor < end; cursor += 1) {
    if (source[cursor] === "\n") line += 1;
  }
  return line;
}

function identStart(char) {
  return /[A-Za-z_$]/u.test(char ?? "") || /\p{L}/u.test(char ?? "");
}

function identChar(char) {
  return /[A-Za-z0-9_$]/u.test(char ?? "") || /\p{L}/u.test(char ?? "") || /\p{N}/u.test(char ?? "");
}

function readIdent(source, index) {
  if (!identStart(source[index])) return null;
  let cursor = index + 1;
  while (cursor < source.length && identChar(source[cursor])) cursor += 1;
  return { text: source.slice(index, cursor), start: index, end: cursor };
}

function skipLineComment(source, index) {
  let cursor = index;
  while (cursor < source.length && source[cursor] !== "\n") cursor += 1;
  return cursor;
}

function skipBlockComment(source, index) {
  const end = source.indexOf("*/", index + 2);
  return end === -1 ? source.length : end + 2;
}

export function skipEventTrivia(source, index) {
  let cursor = index;
  while (cursor < source.length) {
    const char = source[cursor];
    if (char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f" || char === "\v") {
      cursor += 1;
      continue;
    }
    if (source.startsWith("//", cursor)) {
      cursor = skipLineComment(source, cursor);
      continue;
    }
    if (source.startsWith("/*", cursor)) {
      cursor = skipBlockComment(source, cursor);
      continue;
    }
    break;
  }
  return cursor;
}

function readQuoted(source, index) {
  const quote = source[index];
  let cursor = index + 1;
  while (cursor < source.length) {
    if (source[cursor] === "\\") {
      cursor += cursor + 1 < source.length ? 2 : 1;
      continue;
    }
    if (quote !== "`" && source[cursor] === "\n") break;
    if (source[cursor] === quote) return cursor + 1;
    cursor += 1;
  }
  return cursor;
}

function readRegex(source, index, completeOnly = false) {
  let cursor = index + 1;
  let inClass = false;
  while (cursor < source.length) {
    const char = source[cursor];
    if (char === "\\") {
      cursor += cursor + 1 < source.length ? 2 : 1;
      continue;
    }
    if (char === "\n") return completeOnly ? null : cursor;
    if (char === "[" && !inClass) inClass = true;
    else if (char === "]" && inClass) inClass = false;
    else if (char === "/" && !inClass) {
      cursor += 1;
      while (cursor < source.length && /[a-z]/i.test(source[cursor])) cursor += 1;
      return cursor;
    }
    cursor += 1;
  }
  return completeOnly ? null : cursor;
}

function isDeclarationAt(source, index) {
  const ident = readIdent(source, index);
  if (!ident || ident.text === "import") return false;
  return source[skipEventTrivia(source, ident.end)] === "{";
}

function finishDeclaration(source, ident, open, close) {
  const header = { start: ident.start, end: ident.end };
  const end = close == null ? source.length : close + 1;
  const startLine = lineAt(source, ident.start);
  return {
    name: ident.text,
    header,
    open: { start: open, end: open + 1 },
    close: close == null ? null : { start: close, end: close + 1 },
    range: { start: ident.start, end },
    startLine,
    lineCount: lineAt(source, Math.max(ident.start, end - 1)) - startLine + 1,
  };
}

function scanBraces(source, openIndex, imports) {
  let depth = 1;
  let cursor = openIndex + 1;
  let regexpOk = true;
  while (cursor < source.length) {
    cursor = skipEventTrivia(source, cursor);
    if (cursor >= source.length) return null;
    const char = source[cursor];
    if (char === "'" || char === "\"") {
      cursor = readQuoted(source, cursor);
      regexpOk = false;
      continue;
    }
    if (char === "`") {
      const template = readTemplate(source, cursor, imports);
      cursor = template.end;
      regexpOk = false;
      if (template.unclosed) return null;
      continue;
    }
    if (char === "/" && source[cursor + 1] !== "/" && source[cursor + 1] !== "*") {
      if (regexpOk) {
        cursor = readRegex(source, cursor);
        regexpOk = false;
        continue;
      }
      cursor += source[cursor + 1] === "=" ? 2 : 1;
      regexpOk = true;
      continue;
    }
    if (char === "{") {
      depth += 1;
      regexpOk = true;
      cursor += 1;
      continue;
    }
    if (char === "}") {
      depth -= 1;
      cursor += 1;
      if (depth === 0) return cursor - 1;
      regexpOk = false;
      continue;
    }
    if (char === "(" || char === "[" || char === "," || char === ";" || char === "?" || char === ":"
      || char === "=" || char === "+" || char === "-" || char === "*" || char === "%"
      || char === "!" || char === "~" || char === "&" || char === "|" || char === "^"
      || char === "<" || char === ">") {
      regexpOk = true;
      cursor += 1;
      continue;
    }
    if (identStart(char)) {
      const ident = readIdent(source, cursor);
      if (ident.text === "import") imports.push({ start: ident.start, end: ident.end });
      cursor = ident.end;
      regexpOk = REGEX_KEYWORDS.has(ident.text);
      continue;
    }
    if (/[0-9]/u.test(char) || (char === "." && /[0-9]/u.test(source[cursor + 1] ?? ""))) {
      cursor += 1;
      while (cursor < source.length && /[0-9a-zA-Z._]/u.test(source[cursor])) cursor += 1;
      regexpOk = false;
      continue;
    }
    regexpOk = false;
    cursor += 1;
  }
  return null;
}

function readTemplate(source, index, imports) {
  let cursor = index + 1;
  while (cursor < source.length) {
    if (source[cursor] === "\\") {
      cursor += cursor + 1 < source.length ? 2 : 1;
      continue;
    }
    if (source[cursor] === "$" && source[cursor + 1] === "{") {
      const close = scanBraces(source, cursor + 1, imports);
      if (close == null) return { end: source.length, unclosed: true };
      cursor = close + 1;
      continue;
    }
    if (source[cursor] === "`") return { end: cursor + 1, unclosed: false };
    cursor += 1;
  }
  return { end: source.length, unclosed: true };
}

function findNextDeclaration(source, from, imports) {
  let cursor = from;
  let depth = 0;
  let atStatement = true;
  let regexpOk = true;
  while (cursor < source.length) {
    const trivia = skipEventTrivia(source, cursor);
    cursor = trivia;
    if (cursor >= source.length) return null;
    if (depth === 0 && atStatement && cursor !== from && isDeclarationAt(source, cursor)) return cursor;
    const char = source[cursor];
    if (char === "'" || char === "\"") {
      cursor = readQuoted(source, cursor);
      regexpOk = false;
      atStatement = false;
      continue;
    }
    if (char === "`") {
      const template = readTemplate(source, cursor, imports);
      cursor = template.end;
      if (template.unclosed) return null;
      regexpOk = false;
      atStatement = false;
      continue;
    }
    if (char === "/" && source[cursor + 1] !== "/" && source[cursor + 1] !== "*") {
      if (regexpOk) cursor = readRegex(source, cursor);
      else cursor += source[cursor + 1] === "=" ? 2 : 1;
      regexpOk = !regexpOk;
      atStatement = false;
      continue;
    }
    if (char === "{") {
      depth += 1;
      regexpOk = true;
      atStatement = true;
      cursor += 1;
      continue;
    }
    if (char === "}") {
      if (depth > 0) depth -= 1;
      cursor += 1;
      regexpOk = false;
      atStatement = depth === 0;
      continue;
    }
    if (char === ";") {
      cursor += 1;
      regexpOk = true;
      if (depth === 0) atStatement = true;
      continue;
    }
    if (char === "(" || char === "[" || char === "," || char === "?" || char === ":"
      || char === "=" || char === "+" || char === "-" || char === "*" || char === "%"
      || char === "!" || char === "~" || char === "&" || char === "|" || char === "^"
      || char === "<" || char === ">") {
      regexpOk = true;
      atStatement = false;
      cursor += 1;
      continue;
    }
    if (identStart(char)) {
      const ident = readIdent(source, cursor);
      if (ident.text === "import") imports.push({ start: ident.start, end: ident.end });
      cursor = ident.end;
      regexpOk = REGEX_KEYWORDS.has(ident.text);
      atStatement = false;
      continue;
    }
    if (/[0-9]/u.test(char) || (char === "." && /[0-9]/u.test(source[cursor + 1] ?? ""))) {
      cursor += 1;
      while (cursor < source.length && /[0-9a-zA-Z._]/u.test(source[cursor])) cursor += 1;
      regexpOk = false;
      atStatement = false;
      continue;
    }
    cursor += 1;
    regexpOk = false;
    atStatement = false;
  }
  return null;
}

function trimTail(source, start, end) {
  let cursor = end;
  while (cursor > start && /\s/u.test(source[cursor - 1])) cursor -= 1;
  return cursor;
}

const VALUE_MESSAGE = "Значение поля должно быть JSON-деревом без циклов";

function blankKeptNewlines(text) {
  return text.replace(/[^\n]/gu, " ");
}

function readJsonString(source, index, limit) {
  const quote = source[index];
  let cursor = index + 1;
  let value = "";
  while (cursor < limit) {
    const char = source[cursor];
    if (char === "\\") {
      const next = source[cursor + 1];
      if (next == null || cursor + 1 >= limit) return { ok: false, end: limit };
      const simple = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "\\": "\\", "/": "/", "\"": "\"", "'": "'" };
      if (Object.hasOwn(simple, next)) {
        value += simple[next];
        cursor += 2;
        continue;
      }
      if (next === "u") {
        const hex = source.slice(cursor + 2, cursor + 6);
        if (!/^[0-9a-fA-F]{4}$/u.test(hex) || cursor + 6 > limit) return { ok: false, end: Math.min(limit, cursor + 6) };
        value += String.fromCharCode(Number.parseInt(hex, 16));
        cursor += 6;
        continue;
      }
      return { ok: false, end: cursor + 2 };
    }
    if (char === "\n") return { ok: false, end: cursor };
    if (char === quote) return { ok: true, value, end: cursor + 1 };
    value += char;
    cursor += 1;
  }
  return { ok: false, end: limit };
}

function readJsonNumber(source, index, limit) {
  const match = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/u.exec(source.slice(index, limit));
  if (!match) return { ok: false, end: Math.min(limit, index + 1) };
  const end = index + match[0].length;
  if (end < limit && /[0-9A-Za-z_$]/u.test(source[end])) return { ok: false, end: end + 1 };
  const value = Number(match[0]);
  if (!Number.isFinite(value)) return { ok: false, end };
  return { ok: true, value, end };
}

function readJsonLiteral(source, index, limit) {
  if (index >= limit) return { ok: false, end: index };
  const word = readIdent(source, index);
  if (word && word.end <= limit) {
    if (word.text === "null") return { ok: true, value: null, end: word.end };
    if (word.text === "true") return { ok: true, value: true, end: word.end };
    if (word.text === "false") return { ok: true, value: false, end: word.end };
    return { ok: false, end: word.end };
  }
  const char = source[index];
  if (char === "-" || /[0-9]/u.test(char)) return readJsonNumber(source, index, limit);
  if (char === "\"" || char === "'") return readJsonString(source, index, limit);
  if (char === "[") return readJsonArray(source, index, limit);
  if (char === "{") return readJsonObject(source, index, limit);
  return { ok: false, end: Math.min(limit, index + 1) };
}

function readJsonArray(source, index, limit) {
  const items = [];
  let cursor = skipEventTrivia(source, index + 1);
  if (cursor < limit && source[cursor] === "]") return { ok: true, value: items, end: cursor + 1 };
  while (cursor < limit) {
    const item = readJsonLiteral(source, cursor, limit);
    if (!item.ok) return { ok: false, end: item.end };
    items.push(item.value);
    cursor = skipEventTrivia(source, item.end);
    if (cursor < limit && source[cursor] === ",") {
      cursor = skipEventTrivia(source, cursor + 1);
      if (cursor < limit && source[cursor] === "]") return { ok: false, end: cursor + 1 };
      continue;
    }
    if (cursor < limit && source[cursor] === "]") return { ok: true, value: items, end: cursor + 1 };
    return { ok: false, end: Math.min(limit, cursor + 1) };
  }
  return { ok: false, end: limit };
}

function readJsonKey(source, index, limit) {
  const word = readIdent(source, index);
  if (word && word.end <= limit) return { ok: true, value: word.text, end: word.end };
  if (source[index] === "\"" || source[index] === "'") return readJsonString(source, index, limit);
  return { ok: false, end: Math.min(limit, index + 1) };
}

function readJsonObject(source, index, limit) {
  const value = {};
  const seen = new Set();
  let cursor = skipEventTrivia(source, index + 1);
  if (cursor < limit && source[cursor] === "}") return { ok: true, value, end: cursor + 1 };
  while (cursor < limit) {
    const key = readJsonKey(source, cursor, limit);
    if (!key.ok || typeof key.value !== "string") return { ok: false, end: key.end };
    if (seen.has(key.value)) return { ok: false, end: key.end };
    seen.add(key.value);
    cursor = skipEventTrivia(source, key.end);
    if (cursor >= limit || source[cursor] !== ":") return { ok: false, end: Math.min(limit, cursor + 1) };
    cursor = skipEventTrivia(source, cursor + 1);
    const item = readJsonLiteral(source, cursor, limit);
    if (!item.ok) return item;
    value[key.value] = item.value;
    cursor = skipEventTrivia(source, item.end);
    if (cursor < limit && source[cursor] === ",") {
      cursor = skipEventTrivia(source, cursor + 1);
      if (cursor < limit && source[cursor] === "}") return { ok: false, end: cursor + 1 };
      continue;
    }
    if (cursor < limit && source[cursor] === "}") return { ok: true, value, end: cursor + 1 };
    return { ok: false, end: Math.min(limit, cursor + 1) };
  }
  return { ok: false, end: limit };
}

function recoverStatement(source, index, limit) {
  let cursor = index;
  let depth = 0;
  while (cursor < limit) {
    const trivia = skipEventTrivia(source, cursor);
    if (trivia >= limit) return limit;
    if (trivia > cursor && depth === 0 && source.slice(cursor, trivia).includes("\n")) return trivia;
    cursor = trivia;
    const char = source[cursor];
    if (depth === 0 && (char === ";" || char === "\n")) return char === ";" ? cursor + 1 : cursor;
    if (char === "'" || char === "\"") {
      cursor = readQuoted(source, cursor);
      continue;
    }
    if (char === "`") {
      cursor = readTemplate(source, cursor, []).end;
      continue;
    }
    if (char === "{" || char === "[" || char === "(") {
      depth += 1;
      cursor += 1;
      continue;
    }
    if (char === "}" || char === "]" || char === ")") {
      if (depth === 0) return cursor;
      depth -= 1;
      cursor += 1;
      continue;
    }
    cursor += 1;
  }
  return limit;
}

function readField(source, index, limit) {
  const first = readIdent(source, index);
  if (!first || first.end > limit) return null;
  let isPublic = false;
  let name = first;
  if (first.text === "public") {
    const nameAt = skipEventTrivia(source, first.end);
    if (nameAt >= limit) return null;
    const next = readIdent(source, nameAt);
    if (!next || next.end > limit) return null;
    name = next;
    isPublic = true;
  }
  const eq = skipEventTrivia(source, name.end);
  if (eq >= limit || source[eq] !== "=" || source[eq + 1] === "=" || source[eq + 1] === ">") return null;
  const valueAt = skipEventTrivia(source, eq + 1);
  const literal = readJsonLiteral(source, valueAt, limit);
  if (!literal.ok) {
    const end = recoverStatement(source, valueAt, limit);
    return {
      ok: false,
      public: isPublic,
      name: name.text,
      nameRange: { start: name.start, end: name.end },
      valueRange: { start: valueAt, end: Math.max(valueAt, literal.end ?? end) },
      range: { start: first.start, end },
      end,
    };
  }
  let stored;
  try {
    stored = cloneConfigJson(literal.value);
  } catch {
    const end = recoverStatement(source, valueAt, limit);
    return {
      ok: false,
      public: isPublic,
      name: name.text,
      nameRange: { start: name.start, end: name.end },
      valueRange: { start: valueAt, end: literal.end },
      range: { start: first.start, end },
      end,
    };
  }
  let end = literal.end;
  const after = skipEventTrivia(source, end);
  if (after < limit && source[after] === ";") end = after + 1;
  return {
    ok: true,
    public: isPublic,
    name: name.text,
    value: stored,
    nameRange: { start: name.start, end: name.end },
    valueRange: { start: valueAt, end: literal.end },
    range: { start: first.start, end },
    end,
  };
}

function stepBodyToken(source, cursor, limit, regexpOk) {
  const char = source[cursor];
  if (char === "'" || char === "\"") return { cursor: Math.min(limit, readQuoted(source, cursor)), regexpOk: false, atStatement: false, depthDelta: 0 };
  if (char === "`") {
    const template = readTemplate(source, cursor, []);
    return { cursor: Math.min(limit, template.end), regexpOk: false, atStatement: false, depthDelta: 0, stop: template.unclosed };
  }
  if (char === "/" && source[cursor + 1] !== "/" && source[cursor + 1] !== "*") {
    if (regexpOk) return { cursor: Math.min(limit, readRegex(source, cursor)), regexpOk: false, atStatement: false, depthDelta: 0 };
    return { cursor: Math.min(limit, cursor + (source[cursor + 1] === "=" ? 2 : 1)), regexpOk: true, atStatement: false, depthDelta: 0 };
  }
  if (char === "{") return { cursor: cursor + 1, regexpOk: true, atStatement: true, depthDelta: 1 };
  if (char === "}") return { cursor: cursor + 1, regexpOk: false, atStatement: false, depthDelta: -1 };
  if (char === ";") return { cursor: cursor + 1, regexpOk: true, atStatement: true, depthDelta: 0, statement: true };
  if (char === "(" || char === "[" || char === "," || char === "?" || char === ":"
    || char === "=" || char === "+" || char === "-" || char === "*" || char === "%"
    || char === "!" || char === "~" || char === "&" || char === "|" || char === "^"
    || char === "<" || char === ">") {
    return { cursor: cursor + 1, regexpOk: true, atStatement: false, depthDelta: 0 };
  }
  if (identStart(char)) {
    const ident = readIdent(source, cursor);
    return {
      cursor: Math.min(limit, ident.end),
      regexpOk: REGEX_KEYWORDS.has(ident.text),
      atStatement: false,
      depthDelta: 0,
      importToken: ident.text === "import" ? ident : null,
    };
  }
  if (/[0-9]/u.test(char) || (char === "." && /[0-9]/u.test(source[cursor + 1] ?? ""))) {
    let next = cursor + 1;
    while (next < limit && /[0-9a-zA-Z._]/u.test(source[next])) next += 1;
    return { cursor: next, regexpOk: false, atStatement: false, depthDelta: 0 };
  }
  return { cursor: cursor + 1, regexpOk: false, atStatement: false, depthDelta: 0 };
}

/** Выражения внутри `${}` шаблонной строки. Индексы относятся к `text`. */
export function eventTemplateExpressions(text) {
  const holes = [];
  if (typeof text !== "string" || !text.startsWith("`")) return holes;
  let cursor = 1;
  while (cursor < text.length) {
    if (text[cursor] === "\\") {
      cursor += cursor + 1 < text.length ? 2 : 1;
      continue;
    }
    if (text[cursor] === "$" && text[cursor + 1] === "{") {
      const close = scanBraces(text, cursor + 1, []);
      if (close == null) break;
      holes.push({ start: cursor + 2, end: close });
      cursor = close + 1;
      continue;
    }
    if (text[cursor] === "`") break;
    cursor += 1;
  }
  return holes;
}

/** Лексемы для операций редактора, с непрозрачными литералами и комментариями. */
export function eventSourceTokens(source) {
  const tokens = [];
  const parens = [];
  let previous = "";
  let regexpOk = true;
  let cursor = 0;
  while (cursor < source.length) {
    const start = cursor;
    const char = source[cursor];
    if (/\s/u.test(char)) {
      cursor += 1;
      continue;
    }
    let kind = "code";
    if (source.startsWith("//", cursor) || source.startsWith("/*", cursor)) {
      kind = "comment";
      cursor = source[cursor + 1] === "/" ? skipLineComment(source, cursor) : skipBlockComment(source, cursor);
    } else {
      const mayStartRegex = regexpOk || (char === "/" && previous === "}" && readRegex(source, cursor, true) !== null);
      const step = stepBodyToken(source, cursor, source.length, mayStartRegex);
      if (char === "'" || char === '"' || char === "`" || (char === "/" && mayStartRegex)) kind = "literal";
      if (char === "(") parens.push(/^(if|while|for|with|switch|catch)$/u.test(previous));
      regexpOk = char === ")" ? parens.pop() === true : step.regexpOk;
      cursor = step.cursor;
      previous = source.slice(start, cursor);
    }
    tokens.push({ start, end: cursor, text: source.slice(start, cursor), kind });
  }
  return tokens;
}

function parseBlockFields(source, openIndex, closeIndex, block) {
  const fields = [];
  const diagnostics = [];
  const seen = new Map();
  let cursor = openIndex + 1;
  let depth = 0;
  let atStatement = true;
  let regexpOk = true;
  while (cursor < closeIndex) {
    cursor = skipEventTrivia(source, cursor);
    if (cursor >= closeIndex) break;
    if (depth === 0 && atStatement) {
      const field = readField(source, cursor, closeIndex);
      if (field) {
        if (seen.has(field.name)) {
          diagnostics.push(diagnostic("duplicate-field", `Поле ${field.name} уже объявлено.`, field.nameRange, block));
          field.ok = false;
        } else if (!field.ok) {
          diagnostics.push(diagnostic("invalid-field", `Поле ${field.name}: ${VALUE_MESSAGE}`, field.valueRange, block));
        } else {
          seen.set(field.name, field);
        }
        fields.push(field);
        cursor = field.end;
        atStatement = true;
        regexpOk = true;
        continue;
      }
    }
    const step = stepBodyToken(source, cursor, closeIndex, regexpOk);
    if (step.stop) break;
    if (step.depthDelta < 0 && depth === 0) break;
    const nextDepth = depth + step.depthDelta;
    const returned = depth > 0 && nextDepth === 0;
    depth = nextDepth;
    regexpOk = step.regexpOk;
    atStatement = depth === 0 && (returned || step.statement === true);
    cursor = step.cursor;
  }
  const state = {};
  const fieldNames = [];
  const publicFields = [];
  for (const field of fields) {
    if (!field.ok) continue;
    state[field.name] = field.value;
    fieldNames.push(field.name);
    if (field.public) publicFields.push(field.name);
  }
  return { fields, diagnostics, state, fieldNames, publicFields };
}

function strayDiagnostic(source, start, end) {
  const text = source.slice(start, end);
  const imported = /^\s*import\b/u.test(text) || /\bimport\s*\(/u.test(text);
  return diagnostic(
    imported ? "invalid-script" : "stray-text",
    imported ? IMPORT_MESSAGE : "Между объявлениями допустимы только пробелы и комментарии.",
    { start, end },
    null,
  );
}

export function parseEventDeclarations(source) {
  if (typeof source !== "string") {
    return {
      ok: false,
      kind: "plain",
      declarations: [],
      diagnostics: [diagnostic("invalid-script", "Текст сценария должен быть строкой", null, null)],
    };
  }
  if (source.trim() === "") return { ok: true, kind: "empty", declarations: [], diagnostics: [] };
  const declarations = [];
  const diagnostics = [];
  const imports = [];
  const seen = new Map();
  let cursor = 0;
  while (cursor < source.length) {
    cursor = skipEventTrivia(source, cursor);
    if (cursor >= source.length) break;
    if (isDeclarationAt(source, cursor)) {
      const ident = readIdent(source, cursor);
      const open = skipEventTrivia(source, ident.end);
      const close = scanBraces(source, open, imports);
      const header = { start: ident.start, end: ident.end };
      const declaration = finishDeclaration(source, ident, open, close);
      const body = parseBlockFields(source, open, close ?? source.length, ident.text);
      declaration.fields = body.fields;
      declaration.state = body.state;
      declaration.fieldNames = body.fieldNames;
      declaration.publicFields = body.publicFields;
      declarations.push(declaration);
      diagnostics.push(...body.diagnostics);
      if (close == null) {
        diagnostics.push(diagnostic("unclosed-block", `Блок ${ident.text} не закрыт.`, header, ident.text));
        break;
      }
      if (!PASCAL.test(ident.text)) {
        diagnostics.push(diagnostic(
          "invalid-block-name",
          "Напишите имя латиницей в PascalCase, например Arrivals.",
          header,
          ident.text,
        ));
      } else if (seen.has(ident.text)) {
        diagnostics.push(diagnostic("duplicate-name", `Блок ${ident.text} уже есть в этом разделе.`, header, ident.text));
      } else {
        seen.set(ident.text, header);
      }
      cursor = close + 1;
      continue;
    }
    const next = findNextDeclaration(source, cursor, imports);
    const end = trimTail(source, cursor, next ?? source.length);
    if (end > cursor) diagnostics.push(strayDiagnostic(source, cursor, end));
    if (next == null) break;
    cursor = next;
  }
  if (declarations.length === 0) return { ok: true, kind: "plain", declarations: [], diagnostics: [] };
  if (imports.length > 0 && !diagnostics.some((item) => item.code === "invalid-script")) {
    diagnostics.push(diagnostic("invalid-script", IMPORT_MESSAGE, imports[0], null));
  }
  return {
    ok: diagnostics.length === 0,
    kind: "declarations",
    declarations,
    diagnostics,
  };
}

export function declaredFieldBindings(declarations) {
  return (declarations ?? []).map((item) => (
    `bindDeclaredFields(${item.name}, ${JSON.stringify(item.fieldNames ?? [])});`
  )).join("\n");
}

export function rewriteDeclarationHeaders(source, declarations) {
  const spans = [];
  for (const declaration of declarations) {
    spans.push({
      start: declaration.header.start,
      end: declaration.header.end,
      text: `class ${declaration.name} extends EventCombinator`,
    });
    for (const field of declaration.fields ?? []) {
      if (!field?.range) continue;
      spans.push({ start: field.range.start, end: field.range.end, text: null });
    }
  }
  spans.sort((left, right) => right.start - left.start || right.end - left.end);
  let text = source;
  for (const span of spans) {
    const replacement = span.text ?? blankKeptNewlines(text.slice(span.start, span.end));
    text = `${text.slice(0, span.start)}${replacement}${text.slice(span.end)}`;
  }
  return text;
}

function classShell(source, block) {
  return /\b(?:class|extends)\s*$/u.test(source.slice(0, block.header.start));
}

function methodBrace(source, index, end) {
  let cursor = skipEventTrivia(source, index);
  if (cursor >= end || source[cursor] !== "(") return null;
  let depth = 0;
  while (cursor < end) {
    const char = source[cursor];
    if (char === "'" || char === "\"" || char === "`") {
      cursor = char === "`" ? readTemplate(source, cursor, []).end : readQuoted(source, cursor);
      continue;
    }
    if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        cursor += 1;
        break;
      }
    }
    cursor += 1;
  }
  cursor = skipEventTrivia(source, cursor);
  if (cursor >= end || source[cursor] !== "{") return null;
  return cursor + 1;
}

function caretPlace(source, block, caret) {
  let cursor = block.open.end;
  let depth = 0;
  let method = null;
  const limit = Math.min(caret, block.close ? block.close.start : source.length);
  while (cursor < limit) {
    cursor = skipEventTrivia(source, cursor);
    if (cursor >= limit) break;
    const char = source[cursor];
    if (char === "'" || char === "\"" || char === "`") {
      const next = char === "`" ? readTemplate(source, cursor, []).end : readQuoted(source, cursor);
      cursor = Math.max(cursor + 1, next);
      continue;
    }
    if (char === "{") {
      depth += 1;
      cursor += 1;
      continue;
    }
    if (char === "}") {
      if (depth > 0) depth -= 1;
      if (depth === 0) method = null;
      cursor += 1;
      continue;
    }
    if (depth === 0 && identStart(char)) {
      const ident = readIdent(source, cursor);
      const bound = block.close ? block.close.start : source.length;
      const entered = ident ? methodBrace(source, ident.end, bound) : null;
      if (entered != null && entered <= limit) {
        method = ident.text;
        depth = 1;
        cursor = entered;
        continue;
      }
      cursor = ident ? ident.end : cursor + 1;
      continue;
    }
    cursor += 1;
  }
  if (method && depth > 0) return { kind: "method", method };
  if (depth > 0) return { kind: "nested", method: null };
  return { kind: "declaration", method: null };
}

function caretFields(block) {
  const seen = new Set();
  const fields = [];
  for (const field of block.fields ?? []) {
    if (!field?.name || seen.has(field.name)) continue;
    seen.add(field.name);
    fields.push({ name: field.name, public: field.public === true });
  }
  return fields;
}

function blockMethodNames(source, block) {
  const names = [];
  const seen = new Set();
  const end = block.close ? block.close.start : source.length;
  let cursor = block.open.end;
  let depth = 0;
  while (cursor < end) {
    cursor = skipEventTrivia(source, cursor);
    if (cursor >= end) break;
    const char = source[cursor];
    if (char === "'" || char === "\"" || char === "`") {
      const next = char === "`" ? readTemplate(source, cursor, []).end : readQuoted(source, cursor);
      cursor = Math.max(cursor + 1, next);
      continue;
    }
    if (char === "{") {
      depth += 1;
      cursor += 1;
      continue;
    }
    if (char === "}") {
      if (depth > 0) depth -= 1;
      cursor += 1;
      continue;
    }
    if (depth === 0 && identStart(char)) {
      const ident = readIdent(source, cursor);
      if (ident && methodBrace(source, ident.end, end) != null && !seen.has(ident.text)) {
        seen.add(ident.text);
        names.push(ident.text);
      }
      cursor = ident ? ident.end : cursor + 1;
      continue;
    }
    cursor += 1;
  }
  return names;
}

/** Место каретки: именованный блок, метод фазы или прежний класс. */
export function eventCaretContext(source, offset) {
  const text = typeof source === "string" ? source : "";
  const caret = Math.max(0, Math.min(Number.isFinite(offset) ? offset : 0, text.length));
  const parsed = parseEventDeclarations(text);
  if (parsed.kind !== "declarations") return { kind: "script", format: "script", block: null, method: null, fields: [], methods: [] };
  const named = parsed.declarations.filter((item) => !classShell(text, item));
  if (named.length === 0) return { kind: "script", format: "script", block: null, method: null, fields: [], methods: [] };
  const block = named.find((item) => caret >= item.range.start && caret <= item.range.end);
  if (!block) return { kind: "gap", format: "declarations", block: null, method: null, fields: [], methods: [] };
  const methods = blockMethodNames(text, block);
  if (caret < block.open.start) {
    return { kind: "header", format: "declarations", block: block.name, method: null, fields: caretFields(block), methods };
  }
  const place = caretPlace(text, block, caret);
  return {
    kind: place.kind,
    format: "declarations",
    block: block.name,
    method: place.method,
    fields: caretFields(block),
    methods,
  };
}
