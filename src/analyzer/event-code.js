import { ConfigurationError, invalid } from "./syntax.js";
import { forbid } from "./event-syntax.js";
import { expression, joined, prototypeNames } from "./event-expression.js";

const charge = "ctx.charge();";

function scope(c) {
  return { ...c, locals: new Map(c.locals), declared: new Set() };
}

// В нативный модуль попадают только выделенные здесь имена локальных переменных.
function declare(c, target, constant, type) {
  if (target.kind === "array") {
    return ["[", joined(target.items.map((t) => declare(c, t, constant, type === "inbox" ? "message" : undefined))), "]"];
  }
  if (target.kind === "object") {
    const items = target.items.map(({ key, value }) => {
      if (prototypeNames.has(key.value) || key.value === "prototype") forbid(key);
      return [JSON.stringify(key.value), ":", declare(c, value, constant)];
    });
    return ["{", joined(items), "}"];
  }
  const id = target.value;
  if (["this", "super", "ctx", "r", "g", "Object", "Math"].includes(id)) forbid(target);
  if (c.declared.has(id)) invalid(target, "duplicate-name");
  c.declared.add(id);
  const name = c.nextName();
  c.locals.set(id, { name, constant, type: constant ? type : undefined });
  return name;
}

function variable(c, stmt, itemType) {
  const items = stmt.items.map(({ target, value }) => {
    const init = value && expression(c, value);
    const name = declare(c, target, stmt.mode === "const", init ? init.type : itemType);
    return init ? [name, "=", init] : name;
  });
  return [stmt.mode, " ", joined(items)];
}

function callback(c, expr, type) {
  const child = scope({ ...c, loop: false, branch: false, phase: "callback" });
  const params = expr.params.map((p) => declare(child, p, false));
  if (type && expr.params.length) {
    const local = child.locals.get(expr.params[0].value);
    local.type = type;
    local.constant = true;
  }
  const body = expr.body.kind === "block" ? statements(child, expr.body.items)
    : ["return ", expression(child, expr.body), ";"];
  return { source: c.owner.source(expr), parts: ["(", joined(params), ")=>{", charge, charge, body, "}"] };
}

function statements(c, items) {
  return items.map((s) => statement(c, s));
}

function statement(c, stmt) {
  const read = (expr) => expr ? expression(c, expr) : "";
  const emit = (...parts) => ({ parts, source: c.owner.source(stmt) });
  const loop = (child) => ["{", charge, statement({ ...child, loop: true }, stmt.body), "}"];
  switch (stmt.kind) {
    case "block": return emit("{", statements(scope(c), stmt.items), "}");
    case "empty": return ";";
    case "variable": return emit(variable(c, stmt), ";");
    // Вызов уже имеет карту выражения. Второй идентичный диапазон вокруг
    // оператора скрывал бы потерю привязки самой операции.
    case "expression": return [read(stmt.value), ";"];
    case "break":
      if (!c.branch && !c.loop) invalid(stmt);
      return "break;";
    case "continue":
      if (!c.loop) invalid(stmt);
      return "continue;";
    case "return":
      if (stmt.value && (c.phase === "main" || c.phase === "init")) forbid(stmt);
      return emit("return ", read(stmt.value), ";");
    case "if": return emit("if(", read(stmt.test), "){", statement(c, stmt.yes), "}",
      stmt.no ? ["else{", statement(c, stmt.no), "}"] : "");
    case "while": return emit("while(", read(stmt.test), ")", loop(c));
    case "do": return emit("do", loop(c), "while(", read(stmt.test), ");");
    case "each": {
      const child = scope(c);
      const collection = read(stmt.collection);
      const target = variable(child, stmt.init, collection.type === "inbox" ? "message" : undefined);
      return emit("for(", target, " of ", collection, ")", loop(child));
    }
    case "for": {
      const child = scope(c);
      const init = stmt.init?.kind === "variable" ? variable(child, stmt.init) : read(stmt.init);
      return emit("for(", init, ";", stmt.test ? expression(child, stmt.test) : "", ";",
        stmt.step ? expression(child, stmt.step) : "", ")", loop(child));
    }
    case "switch": {
      const child = scope({ ...c, branch: true });
      return emit("switch(", read(stmt.test), "){", stmt.branches.map(({ value, items }) => [
        value ? ["case ", expression(child, value), ":"] : "default:", statements(child, items),
      ]), "}");
    }
    default: invalid(stmt);
  }
}

function inDocument(owner, build) {
  try {
    return build();
  } catch (error) {
    if (error instanceof ConfigurationError && !error.token.sectionId) {
      invalid(owner.source(error.token), error.message);
    }
    throw error;
  }
}

function constructorBody(c, owner, ctor, parent) {
  const items = ctor?.body.items ?? [];
  let begin = 0;
  const parts = [];
  if (owner.parent) {
    let args = [];
    if (ctor) {
      c.beforeSuper = true;
      for (; begin < items.length; begin++) {
        const stmt = items[begin];
        const call = stmt.kind === "expression" && stmt.value;
        if (call?.kind === "call" && call.callee.kind === "name" && call.callee.value === "super") {
          args = call.args.map((arg) => expression(c, arg));
          break;
        }
        if (stmt.kind === "return") forbid(stmt);
        parts.push(statement(c, stmt));
      }
      if (begin === items.length) forbid(ctor.key);
      begin++;
      c.beforeSuper = false;
    }
    parts.push(parent, "(ctx", args.map((arg) => [",", arg]), ");");
  }
  for (const field of owner.members.values()) {
    if (field.kind !== "field") continue;
    parts.push({ source: owner.source(field), parts: [
      "ctx.self.", field.key.value, "=", field.value ? expression(c, field.value) : "undefined", ";",
    ] });
  }
  parts.push(statements(c, items.slice(begin)));
  return parts;
}

// Отдельное замыкание компилятора на конечный экземпляр. Пользовательский код
// остаётся данными. Ссылки super сохраняют владельца объявленного метода.
export function compileInstance(instance, lookup, catalog, index) {
  const functions = [];
  const accesses = [];
  const active = new Set();
  const compiled = new Map();
  let serial = 0;

  function build(owner, member, name, phase, init, receiver, types, parent) {
    return inDocument(owner, () => {
      const temps = [];
      let counter = 0;
      const c = scope({
        instance, owner, catalog, lookup, accesses, phase, init, shared: !!receiver,
        nextName: () => "v" + counter++,
        temp() {
          const id = "t" + temps.length;
          temps.push(id);
          return id;
        },
        callback(expr, type) { return callback(this, expr, type); },
        method(target, token, cls, args) {
          return compile(target, token, this.init, cls, args);
        },
      });
      const params = (member?.params ?? []).map((param, i) => {
        const binding = declare(c, param, false);
        if (param.kind === "name" && types[i] === "channel") {
          const local = c.locals.get(param.value);
          local.constant = true;
          local.type = "channel";
        }
        return [",", binding];
      });
      const body = phase === "init" ? constructorBody(c, owner, member, parent)
        : statements(c, member.body.items);
      const origin = owner.source(member ?? owner.declaration);
      functions.push(["function ", name, "(ctx", params, "){",
        { source: origin, parts: charge }, temps.length ? ["let ", temps.join(","), ";"] : "",
        body, "}\n"]);
    });
  }

  function compile(member, token, init, receiver, types = []) {
    if (active.has(member)) forbid(token);
    if (!compiled.has(member)) compiled.set(member, new Map());
    const variants = compiled.get(member);
    const key = [init, ...types.map((type) => type === "channel")].join("/");
    if (variants.has(key)) return variants.get(key);
    const name = "method_" + index + "_" + serial++;
    active.add(member);
    build(member.owner, member, name, "method", init, receiver, types);
    active.delete(member);
    variants.set(key, name);
    return name;
  }

  if (!instance.helper) {
    let parent;
    for (const owner of instance.lineage) {
      const ctor = owner.members.get("constructor");
      if (owner === instance && ctor?.params.length) invalid(owner.source(ctor.key));
      const name = owner === instance ? "init_" + index : "parent_" + index + "_" + serial++;
      build(owner, ctor, name, "init", true, null, [], parent);
      parent = name;
    }
    const main = instance.effective.get("main");
    if (main?.kind === "method" && !main.shared) {
      active.add(main);
      build(main.owner, main, "main_" + index, "main", false, null, []);
      active.delete(main);
      if (!compiled.has(main)) compiled.set(main, new Map());
    }
  }

  // Проверяем и неиспользованные методы, в том числе перекрытые определения.
  for (const owner of instance.lineage) {
    for (const member of owner.members.values()) {
      if (member.kind !== "method" || member.key.value === "constructor" || compiled.has(member)) continue;
      compile(member, member.key, false, member.shared ? owner : null);
    }
  }
  return { functions, accesses };
}
