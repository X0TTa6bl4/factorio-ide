import { invalid } from "./syntax.js";

const precedence = new Map([
  ["= += -= *= /= %= &= |= ^= <<= >>= >>>= **= &&= ||= ??=", 1],
  ["?? ||", 3], ["&&", 4], ["|", 5], ["^", 6], ["&", 7],
  ["== != === !==", 8], ["< > <= >=", 9], ["<< >> >>>", 10],
  ["+ -", 11], ["* / %", 12], ["**", 13],
].flatMap(([group, rank]) => group.split(" ").map((op) => [op, rank])));

const banned = new Set([
  "async", "await", "yield", "function", "class", "new", "import", "export", "eval", "Function",
  "Promise", "Date", "globalThis", "window", "document", "self", "navigator", "location", "fetch",
  "Worker", "postMessage", "setTimeout", "setInterval", "performance", "crypto", "try", "throw",
  "delete", "with", "debugger", "arguments", "var",
]);
const reserved = new Set([
  "return", "switch", "if", "else", "case", "default", "break", "continue", "do", "while", "for",
  "const", "let", "true", "false", "null", "this", "super", "undefined", "typeof", "void", "in",
]);

function fail(token) {
  invalid(token, "invalid-syntax");
}

export function forbid(token) {
  invalid(token, "forbidden-operation");
}

// В токене хранится наличие перевода строки перед ним, в том числе внутри комментария.
export function* lex(text, limit = text.length, tolerant = true) {
  const pattern = /\s+|\/\/[^\r\n\u2028\u2029]*|\/\*|[a-zA-Z_$][\w$]*|0[xX][a-fA-F0-9]+|0[bB][01]+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?|"(?:[^"\\\r\n]|\\.)*"|'(?:[^'\\\r\n]|\\.)*'|>>>=|>>>|===|!==|=>|(?:\*\*|&&|\|\||\?\?|<<|>>)=?|\+\+|--|[!+\-*/%=<>&|^]=|./suy;
  let previous = 0;
  while (pattern.lastIndex < limit) {
    const from = pattern.lastIndex;
    let [value] = pattern.exec(text);
    if (value === "/*") {
      const end = text.indexOf("*/", from + 2);
      if (end < 0 && !tolerant) fail({ from, to: from + 2 });
      pattern.lastIndex = end < 0 ? text.length : end + 2;
      value = text.slice(from, pattern.lastIndex);
    }
    if (/^\s/u.test(value)) continue;
    const to = pattern.lastIndex;
    const newline = /[\r\n\u2028\u2029]/.test(text.slice(previous, from));
    const comment = value.startsWith("//") || value.startsWith("/*");
    yield { from, to, newline, value, comment };
    if (comment && !tolerant) continue;
    previous = to;
  }
}

function scan(text) {
  const tokens = [];
  for (const token of lex(text, text.length, false)) if (!token.comment) tokens.push(token);
  tokens.push({ from: text.length, to: text.length, value: "", newline: true });
  return tokens;
}

function string(token) {
  const inner = token.value.slice(1, -1);
  if (token.value.length < 2) fail(token);
  const escapes = { n: "\n", t: "\t", b: "\b", r: "\r", f: "\f", v: "\v", "\\": "\\", "'": "'", '"': '"' };
  return inner.replace(/\\(u[\da-fA-F]{4}|x[\da-fA-F]{2}|.)/gs, (_, code) => {
    if (code.length > 1) return String.fromCharCode(parseInt(code.slice(1), 16));
    if (!Object.hasOwn(escapes, code)) fail(token);
    return escapes[code];
  });
}

export function parseEvents(text) {
  const tokens = scan(text);
  let i = 0;
  const current = () => tokens[i];
  const at = (word) => current().value === word;
  const eat = (word) => at(word) && tokens[i++];
  const take = (word) => eat(word) || fail(current());
  const node = (start, kind, data = {}) => ({ kind, ...data, from: start.from, to: tokens[i - 1].to });
  const isName = (t) => /^[A-Za-z_$][\w$]*$/.test(t.value);

  function name(binding = false) {
    const t = current();
    if (!isName(t)) fail(t);
    if (binding && (banned.has(t.value) || reserved.has(t.value))) forbid(t);
    i++;
    return { kind: "name", value: t.value, from: t.from, to: t.to };
  }

  function end() {
    if (!eat(";") && !at("}") && !current().newline) fail(current());
  }

  function list(open, close, item) {
    take(open);
    const items = [];
    while (!at(close)) {
      items.push(item());
      if (!at(close)) take(",");
    }
    i++;
    return items;
  }

  function property(pattern) {
    const start = current();
    const key = /^['"]/.test(start.value) ? (i++, { ...start, value: string(start) }) : name();
    const value = eat(":") ? (pattern ? binding() : expression()) : key;
    if (key === value && !isName(start)) fail(start);
    return { key, value };
  }

  function binding() {
    const start = current();
    if (at("[")) return node(start, "array", { items: list("[", "]", binding) });
    if (at("{")) return node(start, "object", { items: list("{", "}", () => property(true)) });
    return name(true);
  }

  function arrow(params, start) {
    if (current().newline) fail(current());
    const op = take("=>");
    const body = at("{") ? block() : expression();
    return node(start, "arrow", { op, params, body });
  }

  function primary() {
    const start = current();
    const word = start.value;
    if (banned.has(word) || word === "context" || word === "ctx") forbid(start);
    if (at("(")) {
      let j = i + 1;
      while (isName(tokens[j]) || tokens[j].value === ",") j++;
      if (tokens[j].value === ")" && tokens[j + 1].value === "=>") {
        return arrow(list("(", ")", () => name(true)), start);
      }
      i++;
      const inner = expression();
      take(")");
      return node(start, "group", { inner });
    }
    if (at("[")) return node(start, "array", { items: list("[", "]", expression) });
    if (at("{")) return node(start, "object", { items: list("{", "}", () => property(false)) });
    if (/^['"]/.test(word)) {
      i++;
      return node(start, "literal", { value: string(start) });
    }
    if (/^(?:\d|\.\d)/.test(word)) {
      if (!Number.isFinite(Number(word)) || /^0\d/.test(word)) fail(start);
      i++;
      return node(start, "literal", { value: Number(word) });
    }
    if (["true", "false", "null", "undefined"].includes(word)) {
      i++;
      return node(start, "primitive", { value: word });
    }
    if (["!", "~", "-", "+", "++", "--", "typeof", "void"].includes(word)) {
      i++;
      return node(start, "prefix", { op: word, arg: expression(14) });
    }
    const id = name();
    return at("=>") ? arrow([id], start) : id;
  }

  function expression(min = 1) {
    const start = current();
    let left = primary();
    while (true) {
      const op = current();
      if (eat(".")) {
        left = node(start, "member", { object: left, key: name() });
      } else if (eat("[")) {
        const key = expression();
        take("]");
        left = node(start, "index", { object: left, key });
      } else if (at("(")) {
        left = node(start, "call", { callee: left, args: list("(", ")", expression) });
      } else if (!op.newline && (eat("++") || eat("--"))) {
        left = node(start, "postfix", { op: op.value, arg: left });
      } else if (min <= 2 && eat("?")) {
        const yes = expression();
        take(":");
        left = node(start, "conditional", { test: left, yes, no: expression() });
      } else {
        const rank = precedence.get(op.value);
        if (!rank || rank < min) break;
        i++;
        const right = expression(rank === 1 || rank === 13 ? rank : rank + 1);
        left = node(start, rank === 1 ? "assign" : "binary", { left, op: op.value, right });
      }
    }
    return left;
  }

  function block() {
    const start = take("{");
    const items = [];
    while (!eat("}")) items.push(statement());
    return node(start, "block", { items });
  }

  function variable(loop = false) {
    const start = current();
    i++;
    const items = [];
    do {
      const target = binding();
      const value = eat("=") ? expression() : null;
      if (!value && !(loop && at("of")) && (start.value === "const" || target.kind !== "name")) fail(target);
      items.push({ target, value });
    } while (eat(","));
    return node(start, "variable", { mode: start.value, items });
  }

  function condition() {
    take("(");
    const test = expression();
    take(")");
    return test;
  }

  function controlled() {
    if (at("let") || at("const")) fail(current());
    return statement();
  }

  function statement() {
    const start = current();
    if (at("{")) return block();
    if (eat(";")) return node(start, "empty");
    if (eat("if")) {
      const test = condition();
      const yes = controlled();
      return node(start, "if", { test, yes, no: eat("else") ? controlled() : null });
    }
    if (eat("while")) return node(start, "while", { test: condition(), body: controlled() });
    if (eat("do")) {
      const body = controlled();
      take("while");
      const test = condition();
      eat(";");
      return node(start, "do", { test, body });
    }
    if (eat("for")) {
      take("(");
      const init = at("let") || at("const") ? variable(true) : at(";") ? null : expression();
      if (eat("of")) {
        if (init?.kind !== "variable" || init.items.length !== 1 || init.items[0].value) fail(start);
        const collection = expression();
        take(")");
        return node(start, "each", { init, collection, body: controlled() });
      }
      take(";");
      const test = at(";") ? null : expression();
      take(";");
      const step = at(")") ? null : expression();
      take(")");
      return node(start, "for", { init, test, step, body: controlled() });
    }
    if (eat("switch")) {
      const test = condition();
      take("{");
      const branches = [];
      let fallback = false;
      while (!eat("}")) {
        const value = eat("case") ? expression() : null;
        if (!value) {
          if (fallback) fail(current());
          take("default");
          fallback = true;
        }
        take(":");
        const items = [];
        while (!at("case") && !at("default") && !at("}")) items.push(statement());
        branches.push({ value, items });
      }
      return node(start, "switch", { test, branches });
    }
    if (eat("break") || eat("continue") || eat("return")) {
      const value = start.value === "return" && !current().newline && !at(";") && !at("}") ? expression() : null;
      end();
      return node(start, start.value, { value });
    }
    const result = at("let") || at("const") ? variable() : node(start, "expression", { value: expression() });
    end();
    return result;
  }

  const classes = [];
  while (!at("")) {
    const start = current();
    const abstract = !!eat("abstract");
    const id = name(true);
    let parent = null;
    if (eat("extends")) {
      const first = name();
      parent = eat(".") ? node(first, "member", { object: first, key: name() }) : first;
    }
    take("{");
    const members = [];
    while (!eat("}")) {
      if (eat(";")) continue;
      const member = current();
      const exposed = !!eat("public");
      const shared = !!eat("static");
      if (at("async")) forbid(current());
      const key = name();
      if (at("(")) {
        if (exposed) forbid(member);
        const params = list("(", ")", binding);
        members.push(node(member, "method", { key, shared, params, body: block() }));
      } else {
        if (shared) forbid(member);
        const value = eat("=") ? expression() : null;
        end();
        members.push(node(member, "field", { key, exposed, value }));
      }
    }
    classes.push(node(start, "class", { abstract, id, parent, members }));
  }
  return classes;
}
