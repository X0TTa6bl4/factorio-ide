import { invalid } from "./syntax.js";
import { forbid } from "./event-syntax.js";
import { signal } from "./values.js";

const channelTypes = new Set(["Signal", "Item", "Entity", "Fluid", "Recipe", "SpaceLocation", "AsteroidChunk", "Quality"]);
const service = new Set(["tick", "messages", "send", "random", "randomInt", "nextTick"]);
const prohibited = new Set(["__proto__", "constructor", "prototype", "caller", "callee", "arguments"]);
export const prototypeNames = new Set([Object, Array, String, Number, Boolean]
  .flatMap((type) => Object.getOwnPropertyNames(type.prototype)).filter((name) => name !== "length"));
const arrays = new Set(["push", "pop", "shift", "unshift", "includes", "indexOf", "find",
  "filter", "map", "some", "every", "sort", "slice"]);
const strings = new Set(["includes", "startsWith", "endsWith", "toLowerCase", "toUpperCase", "slice", "trim"]);
const handlers = new Set(["find", "filter", "map", "some", "every", "sort"]);
const math = new Set(["abs", "min", "max", "floor", "ceil", "round", "trunc", "sqrt", "pow"]);
const objects = new Set(["keys", "values", "entries", "fromEntries"]);
export const messageReads = ["getAll", "getNew", "getLast"];
export const networkOps = new Map([
  ["get", ["in", 1, 1]], ["read", ["in", 0, 0]], ["set", ["out", 1, 2]],
  ["pulse", ["out", 1, 3]], ["clear", ["out", 0, 0]],
]);

export function joined(items) {
  return items.map((item, i) => i ? [",", item] : item);
}

function pathOf(expr) {
  const parts = [];
  while (expr.kind === "member") {
    parts.push(expr.key);
    expr = expr.object;
  }
  if (expr.kind !== "name") return [];
  parts.push(expr);
  return parts.reverse();
}

function count(call, min, max = min) {
  if (call.args.length < min || call.args.length > max) invalid(call);
}

function isNetwork(parts) {
  return parts.length === 2 && ["r", "g"].includes(parts[0].value);
}

function portCall(c, call, parts) {
  const { object, key } = call.callee;
  const op = networkOps.get(key.value);
  if (c.init) forbid(object);
  if (!op) forbid(key);
  const [direction, min, max] = op;
  count(call, min, max);
  const path = parts.map((p) => p.value).join(".");
  c.accesses.push({ source: c.owner.source(object), path, direction });
  const args = call.args.map((arg) => expression(c, arg));
  if (args.length && args[0].type !== "channel") invalid(call.args[0]);
  return { type: key.value === "read" ? "array" : "number",
    parts: ["ctx.network(", JSON.stringify(path), ").", key.value, "(", joined(args), ")"] };
}

function peer(c, token, parts) {
  if (c.init || !parts.length || parts.length > 2) forbid(token);
  const cls = c.lookup(c.instance.section.id, parts.map((p) => p.value));
  if (!cls?.concrete) invalid(token, "unknown-id");
  const path = parts.map((p) => p.value).join(".");
  c.accesses.push({ source: c.owner.source(token), path, peer: cls });
  return { cls, path: JSON.stringify(path) };
}

function address(c, expr) {
  if (expr.kind === "member" && expr.key.value === "from" && expr.object.kind !== "name") {
    const message = expression(c, expr.object);
    if (message.type !== "message") forbid(expr);
    return [message, ".from"];
  }
  if (expr.kind === "index") forbid(expr);
  const path = pathOf(expr);
  if (!path.length) forbid(expr);
  if (c.locals.has(path[0].value) || path[0].value === "this" || path.at(-1).value === "from") {
    if (expr.kind !== "member" || expr.key.value !== "from") forbid(expr);
    const message = expression(c, expr.object);
    if (message.type !== "message") forbid(expr);
    return [message, ".from"];
  }
  return ["ctx.peer(", peer(c, expr, path).path, ")"];
}

function thisAccess(c, token) {
  if (c.shared || c.beforeSuper) forbid(token);
}

function methodCall(c, call, member, receiver) {
  const { callee, args } = call;
  if (!member || member.kind !== "method") invalid(callee, "unknown-id");
  if (member.key.value === "constructor" || member.shared !== !!receiver) forbid(callee);
  const values = args.map((arg) => expression(c, arg));
  const fn = c.method(member, callee, receiver, values.map((v) => v.type));
  return { parts: [fn, "(ctx", values.map((value) => [",", value]), ")"] };
}

// Генерируем только разрешённые обращения. Проверка получателя идёт до
// извлечения метода. Обработчики платят за элемент и вход в своём теле.
function collectionCall(c, call) {
  const { key, object } = call.callee;
  const name = key.value;
  if (!arrays.has(name) && !strings.has(name)) forbid(key);
  const base = expression(c, object);
  const array = arrays.has(name);
  const string = strings.has(name);
  if (base.type && !(array && ["array", "inbox"].includes(base.type) || string && base.type === "string")) forbid(key);
  const guard = [array && "Array.isArray(v)", string && 'typeof v==="string"'].filter(Boolean).join("||");
  const callback = handlers.has(name);
  let args;
  let cost = "";
  if (callback) {
    count(call, 1);
    if (call.args[0].kind !== "arrow") forbid(call.args[0]);
    const handler = call.args[0];
    if (name === "sort" && (handler.body.kind === "literal" && typeof handler.body.value !== "number"
      || handler.body.kind === "primitive"
      || handler.body.kind === "binary" && ["==", "===", "!=", "!==", "<", ">", "<=", ">="].includes(handler.body.op))) {
      forbid(handler.body);
    }
    args = [c.callback(handler, base.type === "inbox" ? "message" : undefined)];
  } else {
    args = call.args.map((arg) => expression(c, arg));
    let length = "v.length";
    if (name === "push") length = String(args.length);
    if (name === "pop") length = "(v.length?1:0)";
    if (name === "unshift") length = "(v.length+" + args.length + ")";
    cost = "for(let i=0;i<" + length + ";i++)ctx.charge();";
  }
  const result = ["map", "filter", "sort"].includes(name) ? "array"
    : name === "slice" ? base.type : ["trim", "toUpperCase", "toLowerCase"].includes(name) ? "string" : undefined;
  return { type: result, parts: [
    "(function(v){if(!(", guard, "))throw 0;", cost, "return v;})(", base, ").", name, "(", joined(args), ")",
  ] };
}

function callExpression(c, call) {
  const { callee, args } = call;
  if (callee.kind !== "member") forbid(callee);
  const { object, key } = callee;
  const method = key.value;
  if (prohibited.has(method)) forbid(key);
  const parts = pathOf(object);
  const root = parts[0]?.value;
  if (c.locals.has(root)) return collectionCall(c, call);
  if (isNetwork(parts)) return portCall(c, call, parts);
  if (object.kind === "index" && ["r", "g"].includes(object.object.value)) forbid(object);
  if (root === "this") {
    thisAccess(c, parts[0]);
    if (parts.length === 2 && parts[1].value === "messages") {
      if (c.init) forbid(object);
      if (!messageReads.includes(method)) forbid(key);
      count(call, 0);
      return { parts: ["ctx.self.messages.", method, "()"], type: method === "getAll" ? "inbox" : "message" };
    }
    if (parts.length === 1) {
      if (method === "send") {
        if (c.init) forbid(callee);
        count(call, 2);
        return { parts: ["ctx.self.send(", address(c, args[0]), ",", expression(c, args[1]), ")"] };
      }
      if (method === "random" || method === "randomInt") {
        count(call, method === "random" ? 0 : 2);
        return { type: "number", parts: ["ctx.self.", method, "(", joined(args.map((a) => expression(c, a))), ")"] };
      }
      return methodCall(c, call, c.instance.effective.get(method));
    }
    if (parts[1].value === "constructor" || prohibited.has(parts[1].value)) forbid(parts[1]);
  }
  if (root === "super" && parts.length === 1) {
    thisAccess(c, parts[0]);
    return methodCall(c, call, c.owner.parent?.effective.get(method));
  }
  if (root === "Math" && parts.length === 1) {
    if (!math.has(method)) forbid(key);
    return { type: "number", parts: ["Math.", method, "(", joined(args.map((arg) => expression(c, arg))), ")"] };
  }
  if (root === "Object" && parts.length === 1) {
    if (!objects.has(method)) forbid(key);
    count(call, 1);
    const from = method === "fromEntries";
    const loop = from ? "for(const item of v)ctx.charge();" : "for(const k in v)ctx.charge();";
    return { type: from ? "object" : "array", parts: [
      "Object.", method, "((function(v){", loop, "return v;})(", expression(c, args[0]), "))",
    ] };
  }
  if (parts.length && root !== "this") {
    const cls = c.lookup(c.instance.section.id, parts.map((p) => p.value));
    if (cls) return methodCall(c, call, cls.effective.get(method), cls);
  }
  return collectionCall(c, call);
}

function memberExpression(c, expr, writing) {
  const { object, key } = expr;
  const parts = pathOf(expr);
  const root = parts[0]?.value;
  if (prohibited.has(key.value)) forbid(key);
  if (root === "this" && parts.length === 2) {
    thisAccess(c, parts[0]);
    if (key.value === "tick" && !writing && !c.init) return { type: "number", parts: "ctx.self.tick" };
    if (service.has(key.value) || c.instance.effective.get(key.value)?.kind === "method") forbid(expr);
    return { parts: ["ctx.self.", key.value] };
  }
  if (root && !c.locals.has(root) && root !== "this") {
    if (root === "r" || root === "g") forbid(expr);
    if (channelTypes.has(root)) {
      if (writing) forbid(expr);
      const value = signal({ ...expr, parts }, c.catalog, (code, token) => invalid(token, code));
      if (typeof value === "string") invalid(expr, "unsupported-signal");
      return { type: "channel", parts: JSON.stringify(value) };
    }
    if (root === "super" || root === "Math" || root === "Object") forbid(expr);
    if (writing) forbid(expr);
    const local = c.lookup(c.instance.section.id, [root]);
    const qualified = c.lookup(c.instance.section.id, [root, parts[1].value]);
    if (parts.length === 2 || parts.length === 3 && (qualified || !local)) {
      const target = peer(c, object, parts.slice(0, -1));
      if (!target.cls.publicFields.includes(key.value)) forbid(expr);
      return { parts: ["ctx.public(", target.path, ",", JSON.stringify(key.value), ")"] };
    }
  }
  const base = expression(c, object, writing ? "object" : false);
  if (writing && ["message", "inbox", "channel"].includes(base.type)) forbid(expr);
  // Имя поля данных (например, values у Object.fromEntries) может совпасть
  // с именем метода другого получателя. Не выдаём сам метод как данные.
  if (prototypeNames.has(key.value)) {
    if (["array", "string", "inbox"].includes(base.type)) forbid(key);
    const temp = c.temp();
    return { parts: ["(", temp, "=", base, ")[ctx.key(", temp, ",", JSON.stringify(key.value), ")]"] };
  }
  return { parts: ["(", base, ").", key.value] };
}

export function expression(c, expr, writing = false) {
  if (writing === true && !["name", "member", "index", "group"].includes(expr.kind)) forbid(expr);
  const read = (value) => expression(c, value);
  const write = (value) => expression(c, value, true);
  const mapped = (parts, type) => ({ source: c.owner.source(expr), parts, type });
  switch (expr.kind) {
    case "name": {
      const local = c.locals.get(expr.value);
      if (!local) {
        if (["this", "super", "r", "g", "Object", "Math"].includes(expr.value)) forbid(expr);
        invalid(expr, "unknown-id");
      }
      if (writing === true && local.constant) forbid(expr);
      return { parts: local.name, type: local.type };
    }
    case "literal": return { parts: JSON.stringify(expr.value), type: typeof expr.value };
    case "primitive": return { parts: expr.value, type: expr.value === "null" ? "null" : "primitive" };
    case "group": {
      const inner = expression(c, expr.inner, writing);
      return { parts: ["(", inner, ")"], type: inner.type };
    }
    case "array": return mapped(["[", joined(expr.items.map(read)), "]"], "array");
    case "object": {
      const items = expr.items.map(({ key, value }) => {
        if (prohibited.has(key.value)) forbid(key);
        return [JSON.stringify(key.value), ":", read(value)];
      });
      return mapped(["({", joined(items), "})"], "object");
    }
    case "member": return { ...memberExpression(c, expr, writing), source: c.owner.source(expr) };
    case "index": {
      const { object, key } = expr;
      if (object.kind === "name" && !c.locals.has(object.value) && object.value !== "this") forbid(expr);
      if (key.kind === "literal" && prohibited.has(key.value)) forbid(key);
      let base;
      if (object.kind === "name" && object.value === "this") {
        thisAccess(c, object);
        base = "ctx.self";
      } else base = expression(c, object, writing ? "object" : false);
      if (writing && ["message", "inbox", "channel"].includes(base.type)) forbid(expr);
      const temp = c.temp();
      return mapped(["(", temp, "=", base, ")[ctx.key(", temp, ",", read(key), ")]"],
        base.type === "inbox" ? "message" : undefined);
    }
    case "call": return { ...callExpression(c, expr), source: c.owner.source(expr) };
    case "prefix": {
      const arg = ["++", "--"].includes(expr.op) ? write(expr.arg) : read(expr.arg);
      return mapped(["(", expr.op, " ", arg, ")"]);
    }
    case "postfix": return mapped(["(", write(expr.arg), expr.op, ")"]);
    case "assign": return mapped(["(", write(expr.left), expr.op, read(expr.right), ")"]);
    case "binary": return mapped(["(", read(expr.left), " ", expr.op, " ", read(expr.right), ")"]);
    case "conditional": return mapped(["(", read(expr.test), "?", read(expr.yes), ":", read(expr.no), ")"]);
    case "arrow": forbid(expr.op); break;
    default: forbid(expr);
  }
}
