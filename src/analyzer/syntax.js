export class ConfigurationError extends Error {
  constructor(code, token) {
    super(code);
    this.token = token;
  }
}

export function invalid(token, code = "invalid-input") {
  throw new ConfigurationError(code, token);
}

// Индексы RegExp и String.slice совпадают с координатами UTF-16 в Project.
function scanner(text) {
  const token = /\s+|\/\/[^\r\n]*|\/\*|[A-Za-z_][A-Za-z0-9_]*|-?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?|"(?:[^"\\\r\n]|\\.)*"|./suy;
  let offset = 0;
  return function next() {
    while (offset < text.length) {
      const from = offset;
      token.lastIndex = from;
      const [value] = token.exec(text);
      offset = token.lastIndex;
      if (/^\s|^\/\//.test(value)) continue;
      if (value === "/*") {
        const end = text.indexOf("*/", offset);
        if (end < 0) invalid({ from, to: offset }, "invalid-syntax");
        offset = end + 2;
        continue;
      }
      let kind = value;
      if (/^[A-Za-z_]/.test(value)) kind = "identifier";
      else if (/^-?[0-9]/.test(value)) kind = "number";
      else if (value.startsWith('"') && value.length > 1) kind = "string";
      return { kind, value, from, to: offset };
    }
    return { kind: "end", from: offset, to: offset };
  };
}

export function parse(text) {
  const next = scanner(text);
  let current = next();

  function take(kind) {
    if (current.kind !== kind) invalid(current, "invalid-syntax");
    const result = current;
    current = next();
    return result;
  }

  function sequence(open, close, read) {
    const { from } = take(open);
    const items = [];
    while (current.kind !== close) {
      items.push(read());
      if (current.kind !== close) take(",");
    }
    return { from, to: take(close).to, items };
  }

  function fields(open, close, depth) {
    const names = new Set();
    const body = sequence(open, close, () => {
      const key = take("identifier");
      if (names.has(key.value)) invalid(key);
      names.add(key.value);
      take(":");
      return { key, value: expression(depth + 1) };
    });
    return { kind: "record", ...body };
  }

  function expression(depth) {
    // Даже самая глубокая форма Device ограничена вложенными записями и списками.
    if (depth > 32) invalid(current);
    if (current.kind === "{") return fields("{", "}", depth);
    if (current.kind === "[") return { kind: "array", ...sequence("[", "]", () => expression(depth + 1)) };
    if (current.kind === "number") return take("number");
    if (current.kind === "string") {
      const literal = take("string");
      try {
        literal.value = JSON.parse(literal.value);
      } catch {
        invalid(literal, "invalid-syntax");
      }
      return literal;
    }
    const head = take("identifier");
    if (current.kind !== ".") return head;
    const parts = [head];
    while (current.kind === ".") {
      take(".");
      parts.push(take("identifier"));
    }
    return { kind: "path", parts, from: head.from, to: parts.at(-1).to };
  }

  const declarations = [];
  const names = new Set();
  while (current.kind !== "end") {
    const type = take("identifier");
    const constant = type.value === "const";
    const name = constant || current.kind === "identifier" ? take("identifier") : null;
    if (name) {
      const folded = name.value.toLowerCase();
      if (names.has(folded)) invalid(name, "duplicate-name");
      names.add(folded);
    }
    if (constant) take("=");
    declarations.push({ type, name, value: constant ? expression(0) : fields("(", ")", 0) });
  }
  return declarations;
}
