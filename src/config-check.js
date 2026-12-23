/** Общая проверка конфигурации для виджета, подсказок и запуска. Конструкторы остаются вторым проходом. */

import { Arithmetic } from "./arithmetic.js";
import { compareText } from "./compare.js";
import { Constant } from "./constant.js";
import { analyzeBlocks } from "./config-blocks.js";
import { parseConfiguration, tokenize } from "./config-grammar.js";
import { absentRequired, elementSchema, objectType, schemaFor, selectorOperation } from "./config-schema.js";
import { Decider } from "./decider.js";
import { Lamp } from "./lamp.js";
import { Station, Train } from "./train.js";
import { Storage } from "./storage.js";
import { ConfigError } from "./errors.js";
import { EventCombinator } from "./event.js";
import { isInt32 } from "./int32.js";
import { parseNetworkName } from "./network-document.js";
import { Selector } from "./selector.js";
import { openProfile, Quality } from "./signal-profile.js";
import {
  isMetaToken,
  isOperationToken,
  isQualitySelectorToken,
  isQualityToken,
  isSignalToken,
} from "./signal-token.js";

const KIND_CLASS = {
  arithmetic: "Arithmetic",
  decider: "Decider",
  constant: "Constant",
  selector: "Selector",
  event: "EventCombinator",
  lamp: "Lamp",
  storage: "Storage",
  station: "Station",
  train: "Train",
};

const PORTS = {
  red_input: "red",
  green_input: "green",
  red_output: "red",
  green_output: "green",
};

const OPERATION_TABLES = {
  Arithmetic: { Operation: () => Arithmetic.Operation },
  Decider: { Operation: () => Decider.Operation, Logic: () => Decider.Logic },
  Selector: {
    Operation: () => Selector.Operation,
    Sort: () => Selector.Sort,
    Compare: () => Selector.Compare,
  },
  Lamp: { Operation: () => Lamp.Operation },
};

const CLASSES = {
  Arithmetic,
  Decider,
  Constant,
  Selector,
  EventCombinator,
  Lamp,
  Station,
  Train,
  Storage,
};

export function listSignalPaths(profile) {
  const found = [];
  const seen = new Set();
  function walk(node) {
    if (!node || typeof node !== "object" || seen.has(node)) return;
    seen.add(node);
    if (isSignalToken(node) || isMetaToken(node) || isQualitySelectorToken(node)) {
      found.push({
        path: node.metadata.publicPath,
        kind: node.kind,
        meta: isMetaToken(node) ? node.name : null,
      });
    }
    for (const key of Object.keys(node)) walk(node[key]);
  }
  walk(profile.tree);
  return found.filter((entry) => entry.path);
}

export function operationCatalog() {
  const items = [];
  for (const [owner, groups] of Object.entries(OPERATION_TABLES)) {
    for (const [group, read] of Object.entries(groups)) {
      for (const name of Object.keys(read())) {
        items.push({ owner, group, name, path: `${owner}.${group}.${name}` });
      }
    }
  }
  return items;
}

export function qualityCatalog(profile) {
  const sample = profile.tree.Logistic?.wooden_chest;
  const items = [];
  if (!sample) return items;
  for (const [name, token] of Object.entries(Quality)) {
    try {
      sample.withQuality(token);
      items.push({ name, path: `Quality.${name}` });
    } catch (error) {
      if (!(error instanceof ConfigError) || error.code !== "unavailable-quality") throw error;
    }
  }
  return items;
}

export function signalAllowed(entry, role, context = {}) {
  if (!entry || entry.kind === "quality-selector") return false;
  if (entry.kind === "meta") {
    if (role === "arithmetic-operand") return entry.meta === "each";
    if (role === "arithmetic-return") return entry.meta === "each" && context.eachOperands === 1;
    if (role === "decider-left" || role === "decider-output") return true;
    return false;
  }
  return role !== "meta-only";
}

let spanIndex = null;
let nameSpans = null;
let spanSource = "";

const KNOWN_HEADS = ["Signal", "Quality", "Arithmetic", "Decider", "Selector", "Lamp", "Constant"];
const STRUCTURAL = new Set(["syntax", "unclosed", "mismatch", "ambiguous", "missing-value"]);

function noteSpan(field, range) {
  if (!spanIndex || typeof field !== "string" || !range) return;
  if (!Number.isInteger(range.start) || !Number.isInteger(range.end) || range.end <= range.start) return;
  if (!spanIndex.has(field)) spanIndex.set(field, { start: range.start, end: range.end });
}

function noteName(field, range) {
  if (!nameSpans || typeof field !== "string" || !covers(range)) return;
  if (!nameSpans.has(field)) nameSpans.set(field, { start: range.start, end: range.end });
}

function exactSpan(field) {
  if (!spanIndex || typeof field !== "string") return null;
  const found = spanIndex.get(field);
  return found ? { start: found.start, end: found.end } : null;
}

function parentSpan(field) {
  if (!spanIndex || typeof field !== "string") return null;
  let cursor = field;
  const dot = cursor.lastIndexOf(".");
  if (dot < 0) return null;
  cursor = cursor.slice(0, dot);
  while (cursor) {
    const found = spanIndex.get(cursor);
    if (found) return { start: found.start, end: found.end };
    const next = cursor.lastIndexOf(".");
    if (next < 0) return null;
    cursor = cursor.slice(0, next);
  }
  return null;
}

function covers(range) {
  return Boolean(range) && Number.isInteger(range.start) && Number.isInteger(range.end) && range.end > range.start;
}

function point(range) {
  return Boolean(range) && Number.isInteger(range.start) && Number.isInteger(range.end) && range.end === range.start;
}

function copyRange(range) {
  return { start: range.start, end: range.end };
}

function insertionAt(span) {
  if (span.end > span.start) {
    const last = spanSource[span.end - 1];
    if (last === "}" || last === "]" || last === ")") return span.end - 1;
  }
  return span.end;
}

function blockOf(field) {
  if (typeof field !== "string" || field === "") return null;
  const head = field.split(".")[0];
  return head || null;
}

function place(field, range, extra) {
  const asked = extra.binding;
  if (asked === "document") return { range: null, binding: "document", precise: false };
  if (asked === "block") {
    const span = covers(range) ? range : (exactSpan(field) ?? parentSpan(field));
    return { range: span ? copyRange(span) : null, binding: "block", precise: false };
  }
  if (covers(range)) {
    return { range: copyRange(range), binding: asked || "value", precise: extra.precise !== false };
  }
  if (point(range)) return { range: copyRange(range), binding: asked || "insert", precise: true };
  const exact = exactSpan(field);
  if (exact && asked !== "insert" && extra.received !== "отсутствует") {
    return { range: exact, binding: asked || "value", precise: true };
  }
  const parent = parentSpan(field);
  if (asked === "insert" || extra.received === "отсутствует") {
    if (parent) {
      const at = insertionAt(parent);
      return { range: { start: at, end: at }, binding: "insert", precise: true };
    }
    if (exact) {
      const at = insertionAt(exact);
      return { range: { start: at, end: at }, binding: "insert", precise: true };
    }
    return { range: null, binding: "document", precise: false };
  }
  if (parent) return { range: parent, binding: "block", precise: false };
  if (exact) return { range: exact, binding: "block", precise: false };
  return { range: null, binding: "document", precise: false };
}

function diagnostic(code, message, field, expected, range, extra = {}) {
  const placed = place(field, range, extra);
  const links = (extra.links ?? []).filter((link) => covers(link) || point(link)).map((link) => ({
    start: link.start,
    end: link.end,
    role: link.role ?? "related",
  }));
  return {
    code,
    message,
    field,
    expected,
    received: extra.received ?? null,
    related: extra.related ?? [],
    links,
    range: placed.range,
    binding: placed.binding,
    precise: placed.precise,
    block: extra.block ?? blockOf(field),
    view: extra.view ?? "code",
    phase: extra.phase ?? null,
  };
}

function editDistance(left, right) {
  if (Math.abs(left.length - right.length) > 1) return 2;
  const rows = left.length + 1;
  const cols = right.length + 1;
  const table = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (let row = 0; row < rows; row += 1) table[row][0] = row;
  for (let col = 0; col < cols; col += 1) table[0][col] = col;
  for (let row = 1; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      const cost = left[row - 1] === right[col - 1] ? 0 : 1;
      table[row][col] = Math.min(table[row - 1][col] + 1, table[row][col - 1] + 1, table[row - 1][col - 1] + cost);
    }
  }
  return table[left.length][right.length];
}

function typoHead(head) {
  const hits = KNOWN_HEADS.filter((name) => name !== head && editDistance(name, head) === 1);
  return hits.length === 1 ? hits[0] : null;
}

function nameRange(entry) {
  if (!entry?.range || typeof entry.name !== "string" || entry.name === "") return null;
  const end = entry.range.start + entry.name.length;
  if (spanSource.slice(entry.range.start, end) !== entry.name) return null;
  return { start: entry.range.start, end };
}

function fieldPath(base, name) {
  return base ? `${base}.${name}` : name;
}

export function diagnoseOperand(value, { field = "operand", device = "arithmetic", side = "left" } = {}) {
  const operandType = objectType("Operand");
  const constType = objectType("OperandConst");
  const found = [];
  if (value === null) return found;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    found.push(diagnostic(
      "invalid-operand",
      `${field} должен быть ${operandType.name}, ${constType.name} или null`,
      field,
      `${operandType.name} | ${constType.name} | null`,
      null,
      { received: value === undefined ? "undefined" : typeof value },
    ));
    return found;
  }
  const operandFields = operandType.fields;
  const operandNames = operandFields.map((spec) => spec.name);
  const constNames = constType.fields.map((spec) => spec.name);
  const keys = Object.keys(value);
  const hasConstant = constNames.some((name) => Object.hasOwn(value, name));
  const hasSignal = operandNames.some((name) => Object.hasOwn(value, name));
  if (hasConstant && hasSignal) {
    found.push(diagnostic(
      "mixed-operand",
      `${field} не смешивает constant с полями сигнала`,
      field,
      `${operandType.name} | ${constType.name}`,
      null,
      { related: [fieldPath(field, "constant"), fieldPath(field, "signal")] },
    ));
    return found;
  }
  if (hasConstant) {
    if (keys.length !== constNames.length || constNames.some((name) => !Object.hasOwn(value, name))) {
      found.push(diagnostic(
        "invalid-operand",
        `${field} с constant не содержит других полей`,
        field,
        constType.name,
        null,
      ));
    }
    found.push(...diagnoseInt(value.constant, fieldPath(field, "constant"), null));
    if (device === "decider" && side === "left") {
      found.push(diagnostic(
        "invalid-operand",
        "Левый операнд сравнивающего — сигнал или null",
        field,
        `${operandType.name} | null`,
        null,
      ));
    }
    return found;
  }
  for (const spec of operandFields) {
    if (!Object.hasOwn(value, spec.name)) {
      found.push(diagnostic(
        "invalid-operand",
        `Поле ${spec.name} отсутствует. Операнд содержит red, green и signal.`,
        fieldPath(field, spec.name),
        spec.value === "signal" ? "сигнал" : spec.value,
        null,
        { received: "отсутствует", binding: "insert" },
      ));
    }
  }
  for (const key of keys) {
    if (operandNames.includes(key)) continue;
    const named = nameSpans?.get(fieldPath(field, key)) ?? null;
    found.push(diagnostic(
      "invalid-operand",
      `Поле ${key} не входит в операнд. Допустимы red, green и signal.`,
      fieldPath(field, key),
      operandType.name,
      named,
      { binding: named ? "name" : "block" },
    ));
  }
  for (const spec of operandFields) {
    if (spec.value !== "boolean" || !Object.hasOwn(value, spec.name) || typeof value[spec.name] === "boolean") continue;
    found.push(diagnostic("invalid-mask", `${spec.name} операнда должен быть boolean`, fieldPath(field, spec.name), spec.value, null, {
      received: typeof value[spec.name],
    }));
  }
  const signalField = operandFields.find((spec) => spec.value === "signal");
  if (signalField && Object.hasOwn(value, signalField.name) && value[signalField.name] !== undefined) {
    diagnoseSignalUse(value[signalField.name], fieldPath(field, signalField.name), device, side, found);
  }
  return found;
}

function diagnoseInt(value, field, range) {
  if (value && typeof value === "object" && value.__mark === "fractional") {
    return [diagnostic("invalid-constant", "Количество должно быть целым int32", field, "int32", range ?? value.range, {
      received: "дробное число",
    })];
  }
  if (typeof value === "string") {
    return [diagnostic(
      "invalid-constant",
      "Количество должно быть целым int32; строка не преобразуется в число",
      field,
      "int32",
      range,
      { received: "string" },
    )];
  }
  if (typeof value === "number" && !Number.isInteger(value)) {
    return [diagnostic("invalid-constant", "Количество должно быть целым int32", field, "int32", range, {
      received: "дробное число",
    })];
  }
  if (!isInt32(value)) {
    return [diagnostic("invalid-constant", "Количество должно быть целым int32", field, "int32", range, {
      received: typeof value === "number" ? "вне int32" : typeof value,
    })];
  }
  return [];
}

function walkNumbers(value, field, diagnostics, seen = new Set()) {
  if (!value || typeof value !== "object" || isToken(value) || seen.has(value)) return;
  if (value.__mark) return;
  seen.add(value);
  for (const [key, item] of Object.entries(value)) {
    if (key === "range") continue;
    const next = fieldPath(field, key);
    if (key === "signal" && item && typeof item === "object" && item.__mark === "ref") {
      diagnostics.push(diagnostic(
        "unknown-configuration-value",
        `Неизвестная переменная ${item.name}`,
        next,
        "сигнал или объявление const",
        item.range,
      ));
    }
    if (key === "signal" && isMetaToken(item) && String(field).includes("signals")) {
      diagnostics.push(diagnostic(
        "invalid-signal",
        "Метасигнал не записывается как количество канала",
        next,
        "обычный сигнал",
        null,
      ));
    }
    if (["constant", "min", "max", "interval", "multiplier"].includes(key) && item !== null && item !== undefined) {
      diagnostics.push(...diagnoseInt(item, next, item?.range ?? null));
    } else {
      walkNumbers(item, next, diagnostics, seen);
    }
  }
}

function diagnoseSignalUse(signal, field, device, side, found) {
  if (isMetaToken(signal)) {
    if (device === "arithmetic" && signal.name !== "each") {
      found.push(diagnostic("unsupported-mode", `${field} не принимает Anything и Everything`, field, "обычный сигнал или Each", null));
    }
    if (device === "decider" && side === "right") {
      found.push(diagnostic("invalid-operand", "Метасигнал допустим только в левом операнде", field, "обычный сигнал", null));
    }
    if (device === "constant" || device === "channel") {
      found.push(diagnostic("invalid-signal", "Метасигнал не записывается как количество канала", field, "обычный сигнал", null));
    }
    return;
  }
  if (!isSignalToken(signal)) {
    found.push(diagnostic("invalid-signal", "Ожидается сигнал каталога", field, "сигнал", null, {
      received: signal === null ? "null" : typeof signal,
    }));
  }
}

function summarize(node) {
  if (!node || node.type === "invalid") return undefined;
  if (node.type === "literal") return node.value;
  if (node.type === "number") return node.integer ? node.value : node.raw;
  if (node.type === "string") return node.value;
  if (node.type === "ref") return { ref: node.name };
  if (node.type === "path") {
    const path = node.parts.join(".");
    return node.quality ? `${path}.withQuality(Quality.${node.quality.name})` : path;
  }
  if (node.type === "array") return node.items.map((item) => summarize(item));
  if (node.type === "object") {
    const object = {};
    for (const field of node.fields) object[field.name] = summarize(field.value);
    return object;
  }
  return undefined;
}

function otherProfile(name) {
  return name === "base" ? "space-age" : "base";
}

function lookupSignal(parts, profile) {
  let node = profile.tree;
  for (const part of parts.slice(1)) {
    if (!node || typeof node !== "object" || !Object.hasOwn(node, part)) return null;
    node = node[part];
  }
  if (isSignalToken(node) || isMetaToken(node) || isQualitySelectorToken(node)) return node;
  return null;
}

function resolvePath(node, profile, field) {
  const head = node.parts[0];
  if (head === "Signal") {
    const token = lookupSignal(node.parts, profile);
    if (!token) {
      const alternate = lookupSignal(node.parts, openProfile(otherProfile(profile.name)));
      return {
        error: diagnostic(
          alternate ? "unavailable-signal" : "unknown-signal",
          alternate
            ? `Сигнал ${node.parts.join(".")} недоступен в профиле ${profile.name}`
            : `Неизвестный сигнал ${node.parts.join(".")}`,
          field,
          "сигнал профиля",
          node.range,
        ),
      };
    }
    if (!node.quality) return { value: token, use: `signal:${node.parts.join(".")}` };
    const quality = Quality[node.quality.name];
    if (!isQualityToken(quality)) {
      return {
        error: diagnostic("unknown-quality", `Неизвестное качество ${node.quality.name}`, field, "Quality", node.quality.range),
      };
    }
    try {
      const derived = token.withQuality(quality);
      return { value: derived, use: `signal:${node.parts.join(".")}#${quality.name}` };
    } catch (error) {
      if (!(error instanceof ConfigError)) throw error;
      return {
        error: diagnostic(error.code, error.message, field, "качество профиля", node.range),
      };
    }
  }
  if (head === "Quality") {
    const token = Quality[node.parts[1]];
    if (!isQualityToken(token)) {
      return { error: diagnostic("unknown-quality", `Неизвестное качество ${node.parts[1] ?? ""}`, field, "Quality", node.range) };
    }
    const allowed = qualityCatalog(profile).some((item) => item.name === node.parts[1]);
    if (!allowed) {
      return {
        error: diagnostic(
          "unavailable-quality",
          `Качество ${node.parts[1]} недоступно в профиле ${profile.name}`,
          field,
          "качество профиля",
          node.range,
        ),
      };
    }
    return { value: token, use: `quality:${node.parts[1]}` };
  }
  if (!Object.hasOwn(OPERATION_TABLES, head)) {
    const path = node.parts.join(".");
    const hint = typoHead(head);
    return {
      error: diagnostic(
        "unknown-path",
        hint
          ? `Неизвестный путь ${path}. Похоже на ${hint}; замена сама не выполняется.`
          : `Неизвестный путь ${path}. Допустимы Signal, Quality или константа операции.`,
        field,
        "Signal, Quality или константа операции",
        node.range,
        { binding: "value" },
      ),
    };
  }
  const group = OPERATION_TABLES[head];
  const table = group?.[node.parts[1]]?.();
  const token = table?.[node.parts[2]];
  if (!isOperationToken(token)) {
    return {
      error: diagnostic(
        "invalid-operation",
        `Неизвестная операция ${node.parts.join(".")}`,
        field,
        "константа операции",
        node.range,
      ),
    };
  }
  return { value: token, use: `operation:${node.parts.join(".")}` };
}

function createConfigurationValueContext(statements, profile, diagnostics, uses) {
  const asts = new Map();
  for (const statement of statements) {
    if (statement.type !== "const") continue;
    if (asts.has(statement.name)) {
      diagnostics.push(diagnostic(
        "duplicate-configuration-value",
        `Переменная ${statement.name} объявлена повторно`,
        `const.${statement.name}`,
        "уникальное имя",
        statement.range,
      ));
      continue;
    }
    asts.set(statement.name, statement);
  }
  return { asts, bindings: new Map(), stack: new Set(), profile, diagnostics, uses };
}

function resolveConfigurationValue(name, ctx, field) {
  if (ctx.bindings.has(name)) return ctx.bindings.get(name);
  const statement = ctx.asts.get(name);
  if (!statement) return null;
  if (ctx.stack.has(name)) {
    ctx.diagnostics.push(diagnostic(
      "configuration-value-cycle",
      `Циклическая ссылка переменных: ${[...ctx.stack, name].join(" → ")}`,
      field,
      "значение без цикла",
      statement.range,
    ));
    ctx.bindings.set(name, undefined);
    return undefined;
  }
  ctx.stack.add(name);
  const nestedUses = [];
  const value = plainFrom(statement.value, ctx.profile, field, "value", ctx.diagnostics, nestedUses, ctx);
  ctx.stack.delete(name);
  ctx.uses.push(...nestedUses);
  if (value !== undefined && value !== null && typeof value === "object" && value.__mark === "ref") {
    ctx.diagnostics.push(diagnostic(
      "unknown-configuration-value",
      `Неизвестная переменная ${value.name}`,
      field,
      "объявление const",
      value.range,
    ));
    ctx.bindings.set(name, undefined);
    return undefined;
  }
  ctx.bindings.set(name, value);
  return value;
}

function plainFrom(node, profile, field, device, diagnostics, uses, valueCtx = null) {
  if (node?.range) noteSpan(field, node.range);
  if (!node || node.type === "invalid") return undefined;
  if (node.type === "literal") return node.value;
  if (node.type === "number") {
    if (!node.integer) return { __mark: "fractional", raw: node.raw, range: node.range };
    return node.value;
  }
  if (node.type === "string") return node.value;
  if (node.type === "ref") {
    if (valueCtx?.asts?.has(node.name)) {
      const resolved = resolveConfigurationValue(node.name, valueCtx, field);
      if (resolved === undefined) return undefined;
      return resolved;
    }
    return { __mark: "ref", name: node.name, range: node.range };
  }
  if (node.type === "path") {
    const resolved = resolvePath(node, profile, field);
    if (resolved.error) {
      diagnostics.push(resolved.error);
      return undefined;
    }
    if (resolved.use) uses.push(resolved.use);
    return resolved.value;
  }
  if (node.type === "array") {
    return node.items.map((item, index) => plainFrom(item, profile, `${field}.${index}`, device, diagnostics, uses, valueCtx));
  }
  const object = {};
  const seen = new Map();
  for (const entry of node.fields) {
    const next = fieldPath(field, entry.name);
    const named = nameRange(entry);
    if (named) noteName(next, named);
    if (seen.has(entry.name)) {
      const first = seen.get(entry.name);
      diagnostics.push(diagnostic(
        "duplicate-field",
        `Поле ${entry.name} повторяется. Оставьте его один раз; первое объявление отмечено вместе с повтором.`,
        next,
        "уникальное поле",
        named ?? entry.range,
        {
          binding: named ? "duplicate" : "value",
          links: first ? [{ ...first, role: "first" }] : [],
          related: [next],
        },
      ));
      continue;
    }
    seen.set(entry.name, named);
    object[entry.name] = plainFrom(entry.value, profile, next, device, diagnostics, uses, valueCtx);
  }
  return object;
}

export function listConfigurationValueNames(statements) {
  if (!Array.isArray(statements)) return [];
  return statements.filter((item) => item.type === "const" && typeof item.name === "string").map((item) => item.name);
}

function operandRole(device, field, side) {
  if (device === "arithmetic" && field === "return") return "arithmetic-return";
  if (device === "arithmetic") return "arithmetic-operand";
  if (device === "decider" && side === "left") return "decider-left";
  if (device === "decider") return "decider-right";
  return "channel";
}

function eachCount(config) {
  const marks = ["left_operand", "right_operand"].filter((name) => {
    const value = config[name];
    return value && isMetaToken(value.signal) && value.signal.name === "each";
  });
  return marks.length;
}

function checkOperandField(config, name, device, side, fieldBase, diagnostics) {
  if (!Object.hasOwn(config, name)) return;
  const value = config[name];
  if (value === undefined) return;
  const field = fieldPath(fieldBase, name);
  if (value && typeof value === "object" && value.__mark === "ref") {
    diagnostics.push(diagnostic("invalid-operand", "Операнд не может быть ссылкой на имя", field, "Operand | OperandConst | null", null));
    return;
  }
  const copy = value && typeof value === "object" && !Array.isArray(value) ? { ...value } : value;
  diagnostics.push(...diagnoseOperand(copy, { field, device, side }));
}

function resolvePorts(config, fieldBase, diagnostics, uses) {
  const resolved = { ...config };
  for (const [name, color] of Object.entries(PORTS)) {
    if (!Object.hasOwn(config, name) || config[name] === null || config[name] === undefined) continue;
    const value = config[name];
    const field = fieldPath(fieldBase, name);
    if (isOperationToken(value) || isSignalToken(value) || isMetaToken(value) || isQualityToken(value)) {
      diagnostics.push(diagnostic(
        "invalid-port",
        isOperationToken(value) ? "Операция не является сетью" : "Сигнал не является сетью",
        field,
        "сеть или null",
        null,
      ));
      continue;
    }
    if (typeof value === "string") {
      diagnostics.push(diagnostic("invalid-port", "Требуется ссылка на сеть или null, получена строка", field, "сеть или null", null, {
        received: "string",
      }));
      continue;
    }
    if (!value || typeof value !== "object" || value.__mark !== "ref") {
      diagnostics.push(diagnostic("invalid-port", "Требуется ссылка на сеть или null", field, "сеть или null", null));
      continue;
    }
    const parsed = parseNetworkName(value.name);
    if (!parsed) {
      diagnostics.push(diagnostic("invalid-name", `Имя ${value.name} не является сетью`, field, "red_* или green_*", value.range));
      continue;
    }
    if (parsed.color !== color) {
      const tone = parsed.color === "green" ? "зелёная" : "красная";
      const need = color === "red" ? "красная сеть или null" : "зелёная сеть или null";
      const port = nameSpans?.get(field) ?? null;
      diagnostics.push(diagnostic("wrong-color", `Сеть ${value.name} ${tone}. Здесь нужна ${need}.`, field, color, value.range, {
        binding: "conflict",
        related: [field],
        links: port ? [{ ...port, role: "setting" }] : [],
      }));
      continue;
    }
    resolved[name] = { __mark: "network", name: value.name };
    uses.push(`network:${value.name}`);
  }
  return resolved;
}

function linkTrain(config, field, kinds, diagnostics) {
  if (!Array.isArray(config.route)) return config;
  const copy = { ...config };
  copy.route = config.route.map((item, index) => {
    const path = `${field}.route.${index}`;
    if (!item || item.__mark !== "ref") {
      diagnostics.push(diagnostic(
        "unknown-station",
        "Элемент маршрута должен быть ссылкой на станцию",
        path,
        "Station",
        item?.range ?? null,
      ));
      return item;
    }
    if (kinds.get(item.name) !== "station") {
      diagnostics.push(diagnostic(
        "unknown-station",
        `Станция ${item.name} не объявлена`,
        path,
        "Station",
        item.range,
      ));
      return item;
    }
    return { __mark: "device", name: item.name, range: item.range };
  });
  return copy;
}

function deviceFields(statements) {
  const counts = new Map();
  const fields = new Map();
  for (const statement of statements) {
    if (statement.type !== "device") continue;
    if (statement.name) {
      fields.set(statement, statement.name);
      continue;
    }
    const count = (counts.get(statement.kind) ?? 0) + 1;
    counts.set(statement.kind, count);
    fields.set(statement, `${statement.kind}#${count}`);
  }
  return fields;
}

function networkStubs(names) {
  return new Map([...names].map((name) => [name, { name, color: parseNetworkName(name).color }]));
}

function referencedNames(uses) {
  const names = new Set();
  for (const use of uses) {
    if (use.startsWith("network:")) names.add(use.slice(8));
  }
  return names;
}

function materialize(kind, config, networks, groups, devices = new Map()) {
  return new CLASSES[KIND_CLASS[kind]](swap(config, networks, groups, devices));
}

function swap(value, networks, groups, devices = new Map()) {
  if (Array.isArray(value)) return value.map((item) => swap(item, networks, groups, devices));
  if (!value || typeof value !== "object") return value;
  if (value.__mark === "network") return networks.get(value.name) ?? null;
  if (value.__mark === "group") return groups.get(value.name) ?? null;
  if (value.__mark === "device") {
    const found = devices.get(value.name);
    return found === undefined ? null : found;
  }
  if (value.__mark === "ref") return value.name;
  if (value.__mark === "fractional") return value;
  if (isToken(value)) return value;
  const copy = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === "range") continue;
    copy[key] = swap(item, networks, groups, devices);
  }
  return copy;
}

function statementFor(statements, item) {
  if (!item?.name) return null;
  return statements.find((statement) => statement.type === "device" && statement.name === item.name) ?? null;
}

function classHeader(text, statement) {
  const name = statement?.className;
  if (!name || !statement.range) return null;
  const slice = text.slice(statement.range.start, statement.range.end);
  const at = slice.lastIndexOf(name);
  if (at < 0) return null;
  const start = statement.range.start + at;
  return { start, end: start + name.length, role: "block" };
}

function retargetField(error, gap) {
  return {
    ...error,
    message: gap.message,
    field: gap.field,
    expected: gap.expected,
    received: "отсутствует",
    related: gap.related ?? [],
    links: [],
    range: gap.range,
    binding: "insert",
    precise: true,
    block: gap.block ?? error.block,
  };
}

function withHeader(text, statement, item) {
  if (!item || !statement) return item;
  const header = classHeader(text, statement);
  if (!header) return item;
  const links = [...(item.links ?? [])];
  if (!links.some((link) => link.role === "block" && link.start === header.start)) links.push(header);
  return { ...item, links };
}

function closingCallParen(block, parent) {
  let current = parent.get(block) ?? null;
  while (current) {
    if (current.kind === "paren") {
      const close = current.close;
      if (
        current.boundary === "exact"
        && current.reliable !== false
        && close?.exact === true
        && Number.isInteger(close.start)
        && Number.isInteger(close.end)
        && close.end > close.start
      ) {
        return { start: close.start, end: close.end };
      }
      return null;
    }
    current = parent.get(current) ?? null;
  }
  return null;
}

function absentAnchor(text, block, parent) {
  const closer = closingCallParen(block, parent);
  if (closer && text.slice(closer.start, closer.end) === ")") return closer;
  const at = Number.isInteger(block.close?.start) ? block.close.start : block.range?.end;
  if (!Number.isInteger(at)) return null;
  return { start: at, end: at };
}

function reportAbsent(text, parent, blocks, statement, field, diagnostics) {
  if (!statement?.range || statement.range.end <= statement.range.start) return;
  for (const block of blocks) {
    if (block.kind !== "object" || block.boundary !== "exact" || block.reliable === false) continue;
    if (block.range.start < statement.range.start || block.range.end > statement.range.end) continue;
    const schema = block.element ? elementSchema(block.owner, block.key) : schemaFor(block.owner, block.key);
    if (!schema || schema.kind === "unknown" || schema.kind === "union" || !schema.descriptors?.length) continue;
    const seen = new Set((block.fields ?? []).filter((item) => item.name).map((item) => item.name));
    const selector = block.owner === "Selector" && !block.key && !block.element;
    const operation = selector ? selectorOperation(text, block.fields) : null;
    const gaps = absentRequired(schema, seen, { selector, operation });
    if (gaps.missing.length === 0 && !gaps.anyOf) continue;
    const path = objectPath(block, parent, field);
    const anchor = absentAnchor(text, block, parent);
    if (!anchor) continue;
    for (const name of gaps.missing) {
      const spec = schema.descriptors.find((item) => item.name === name);
      diagnostics.push(diagnostic(
        "missing-field",
        `Нет поля ${name}`,
        fieldPath(path, name),
        spec?.value ?? name,
        anchor,
        { received: "отсутствует", binding: "insert" },
      ));
    }
    if (gaps.anyOf) {
      diagnostics.push(diagnostic(
        "missing-output",
        "Нужен хотя бы один канал time",
        path,
        gaps.anyOf.join(" | "),
        anchor,
        { received: "отсутствует", binding: "insert" },
      ));
    }
  }
}

let documentIndexes = 0;

/** Сколько раз построен общий индекс блоков. Один раз на проверку, не на statement. */
export function documentIndexCount() {
  return documentIndexes;
}

function indexBlocks(blocks) {
  documentIndexes += 1;
  const parent = new Map();
  const list = [];
  const walk = (nodes, owner) => {
    for (const block of nodes ?? []) {
      parent.set(block, owner ?? null);
      list.push(block);
      walk(block.children, block);
    }
  };
  walk(blocks, null);
  return { parent, list };
}

function blocksByStatement(statements, list) {
  const owners = [];
  for (const statement of statements) {
    if (statement?.type !== "device" || !statement.range) continue;
    if (!Number.isInteger(statement.range.start) || !Number.isInteger(statement.range.end)) continue;
    if (statement.range.end <= statement.range.start) continue;
    owners.push(statement);
  }
  owners.sort((left, right) => left.range.start - right.range.start || left.range.end - right.range.end);
  const buckets = new Map();
  for (const statement of owners) buckets.set(statement, []);
  let cursor = 0;
  for (const block of list) {
    const start = block?.range?.start;
    const end = block?.range?.end;
    if (!Number.isInteger(start) || !Number.isInteger(end)) continue;
    while (cursor < owners.length && start >= owners[cursor].range.end) cursor += 1;
    const statement = owners[cursor];
    if (!statement || start < statement.range.start || end > statement.range.end) continue;
    buckets.get(statement).push(block);
  }
  return buckets;
}

function objectPath(block, parent, root) {
  const parts = [];
  let current = block;
  while (current) {
    const above = parent.get(current);
    if (current.element && above?.kind === "array") {
      const objects = (above.children ?? []).filter((child) => child.kind === "object");
      parts.unshift(String(Math.max(0, objects.indexOf(current))));
      if (above.key) parts.unshift(above.key);
      current = parent.get(above);
      continue;
    }
    if (current.key) parts.unshift(current.key);
    current = above;
  }
  return [root, ...parts].filter((part) => part !== "").join(".");
}

function catchConstruct(kind, config, networks, groups, field, devices = new Map()) {
  try {
    return { device: materialize(kind, config, networks, groups, devices) };
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    const related = error.code === "invalid-each"
      ? kind === "arithmetic"
        ? [fieldPath(field, "left_operand.signal"), fieldPath(field, "right_operand.signal"), fieldPath(field, "return")]
        : [fieldPath(field, "conditions"), fieldPath(field, "when_true"), fieldPath(field, "when_false")]
      : [];
    return {
      error: diagnostic(error.code, error.message, field, "допустимая конфигурация", null, {
        related,
        binding: "block",
        block: blockOf(field),
      }),
    };
  }
}

function isToken(value) {
  return isSignalToken(value) || isMetaToken(value) || isOperationToken(value) || isQualityToken(value) || isQualitySelectorToken(value);
}

function linkGroups(config, groups, field, diagnostics) {
  if (!config || typeof config !== "object" || isToken(config)) return config;
  if (Array.isArray(config)) return config.map((item, index) => linkGroups(item, groups, `${field}.${index}`, diagnostics));
  if (config.__mark) return config;
  const copy = { ...config };
  if (Object.hasOwn(copy, "group")) {
    const value = copy.group;
    if (typeof value === "string") {
      diagnostics.push(diagnostic(
        "unsupported-case",
        "Идентичность группы — объект Constant.Group",
        fieldPath(field, "group"),
        "Constant.Group | null",
        null,
        { received: "string" },
      ));
    } else if (value && value.__mark === "ref") {
      if (!groups.has(value.name)) {
        diagnostics.push(diagnostic("unknown-group", `Группа ${value.name} не объявлена`, fieldPath(field, "group"), "Constant.Group", value.range));
      } else {
        copy.group = { __mark: "group", name: value.name };
      }
    }
  }
  for (const [key, item] of Object.entries(copy)) {
    if (item && typeof item === "object" && !isToken(item)) {
      copy[key] = linkGroups(item, groups, fieldPath(field, key), diagnostics);
    }
  }
  return copy;
}

function adoptParsed(item) {
  const range = item?.range && Number.isInteger(item.range.start) && Number.isInteger(item.range.end)
    ? { start: item.range.start, end: item.range.end }
    : null;
  const phantom = range && range.start === 0 && range.end === 0 && spanSource.length > 0;
  const binding = phantom ? "document" : (item.binding ?? (range ? (range.start === range.end ? "insert" : "value") : "document"));
  const precise = binding === "document" || binding === "block" ? false : item.precise !== false && range != null;
  return {
    code: item.code,
    message: item.message,
    field: item.field ?? null,
    expected: item.expected ?? null,
    received: item.received ?? null,
    related: [...(item.related ?? [])],
    links: [...(item.links ?? [])],
    range: binding === "document" ? null : range,
    binding,
    precise,
    block: item.block ?? null,
    view: item.view ?? "code",
    phase: item.phase ?? null,
  };
}

function rangesOverlap(left, right) {
  if (!left || !right) return false;
  const leftEnd = Math.max(left.end, left.start);
  const rightEnd = Math.max(right.end, right.start);
  return left.start <= rightEnd && right.start <= leftEnd;
}

function absorbStructure(diagnostics, structure) {
  for (const issue of structure?.issues ?? []) {
    if (!issue?.code) continue;
    const range = issue.range && Number.isInteger(issue.range.start) ? issue.range : null;
    const covered = diagnostics.some((item) => STRUCTURAL.has(item.code) && rangesOverlap(item.range, range));
    if (covered) continue;
    const precise = issue.precise !== false && covers(range);
    diagnostics.push({
      code: issue.code,
      message: issue.message,
      field: null,
      expected: null,
      received: null,
      related: [],
      links: [],
      range: precise ? { start: range.start, end: range.end } : null,
      binding: precise ? (range.start === range.end ? "insert" : "value") : "document",
      precise,
      block: null,
      view: "code",
      phase: null,
    });
  }
}

function statementOwner(statements, at) {
  let found = null;
  for (const statement of statements) {
    if (!statement?.range || statement.range.start > at) continue;
    if (!found || statement.range.start >= found.range.start) found = statement;
  }
  return found;
}

function collapseStructural(diagnostics) {
  const seen = new Set();
  const located = diagnostics.some((item) => STRUCTURAL.has(item.code) && item.range);
  return diagnostics.filter((item) => {
    if (!STRUCTURAL.has(item.code)) return true;
    if (!item.range) return !located;
    const key = String(item.range.start);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function suppressCascade(diagnostics, statements) {
  const folded = collapseStructural(diagnostics);
  const tainted = new Set();
  for (const item of folded) {
    if (!STRUCTURAL.has(item.code) || !item.range) continue;
    const owner = statementOwner(statements, item.range.start);
    if (owner) tainted.add(owner);
  }
  if (tainted.size === 0) return folded;
  return folded.filter((item) => {
    if (STRUCTURAL.has(item.code) || item.code === "forbidden-effect" || item.code === "extra-separator") return true;
    const owner = item.range
      ? statementOwner(statements, item.range.start)
      : statements.find((statement) => statement.name && (statement.name === item.block || statement.name === item.field));
    return !owner || !tainted.has(owner);
  });
}

let configurationChecks = 0;

/** Сколько раз реально вызвана полная проверка текста. Наблюдение границы, не флаг редактора. */
export function configurationCheckCount() {
  return configurationChecks;
}

export function resetConfigurationCheckCount() {
  configurationChecks = 0;
}

export function checkConfiguration(text, profileName = "base") {
  configurationChecks += 1;
  const previousIndex = spanIndex;
  const previousNames = nameSpans;
  const previousSource = spanSource;
  spanIndex = new Map();
  nameSpans = new Map();
  spanSource = typeof text === "string" ? text : "";
  try {
    return checkConfigurationNow(text, profileName);
  } finally {
    spanIndex = previousIndex;
    nameSpans = previousNames;
    spanSource = previousSource;
  }
}

function checkConfigurationNow(text, profileName = "base") {
  const profile = openProfile(profileName);
  const source = typeof text === "string" ? text : "";
  const tokens = tokenize(source);
  const parsed = typeof text === "string" ? parseConfiguration(text, { tokens }) : parseConfiguration(text);
  const structure = analyzeBlocks(source, { tokens });
  const indexed = indexBlocks(structure?.blocks);
  const ownedBlocks = blocksByStatement(parsed.statements, indexed.list);
  const diagnostics = parsed.diagnostics.map((item) => adoptParsed(item));
  absorbStructure(diagnostics, structure);
  const names = new Set();
  const uses = [];
  const summaries = [];
  const prepared = [];
  const deferredTrains = [];
  let deviceSeq = 0;
  const groups = new Map();
  const peers = [];

  for (const statement of parsed.statements) {
    if ((statement.type === "group" || statement.type === "device") && statement.name) {
      if (names.has(statement.name)) {
        diagnostics.push(diagnostic("duplicate-device", `Имя ${statement.name} повторяется`, statement.name, "уникальное имя", statement.range));
      }
      names.add(statement.name);
    }
  }

  const valueCtx = createConfigurationValueContext(parsed.statements, profile, diagnostics, uses);
  for (const statement of parsed.statements) {
    if (statement.type === "const") {
      resolveConfigurationValue(statement.name, valueCtx, `const.${statement.name}`);
    }
  }

  for (const statement of parsed.statements) {
    if (statement.type !== "group") continue;
    const local = [];
    const config = plainFrom(statement.object, profile, statement.name, "constant", local, uses, valueCtx);
    walkNumbers(config, statement.name, local);
    diagnostics.push(...local);
    if (local.length === 0 && config) {
      try {
        groups.set(statement.name, new Constant.Group(swap(config, new Map(), groups)));
        uses.push(`group:${statement.name}`);
      } catch (error) {
        if (!(error instanceof ConfigError)) throw error;
        diagnostics.push(diagnostic(error.code, error.message, statement.name, "Constant.Group", statement.range));
      }
    }
  }

  const declaredKinds = new Map();
  for (const statement of parsed.statements) {
    if (statement.type === "device" && statement.name && !declaredKinds.has(statement.name)) {
      declaredKinds.set(statement.name, statement.kind);
    }
  }
  const fields = deviceFields(parsed.statements);

  for (const statement of parsed.statements) {
    if (statement.type !== "device") continue;
    const field = fields.get(statement);
    const expected = KIND_CLASS[statement.kind];
    if (statement.className !== expected) {
      diagnostics.push(diagnostic(
        "invalid-class",
        `${statement.kind} создаётся как new ${expected}`,
        field,
        expected,
        statement.range,
        { received: statement.className },
      ));
    }
    const local = [];
    let config = plainFrom(statement.object, profile, field, statement.kind, local, uses, valueCtx);
    if (config && typeof config === "object") {
      for (const name of ["left_operand", "right_operand"]) {
        const side = name === "left_operand" ? "left" : "right";
        checkOperandField(config, name, statement.kind, side, field, local);
      }
      if (statement.kind === "decider" && Array.isArray(config.conditions)) {
        config.conditions.forEach((condition, index) => {
          if (!condition || typeof condition !== "object") return;
          const base = `${field}.conditions.${index}`;
          checkOperandField(condition, "left_operand", "decider", "left", base, local);
          checkOperandField(condition, "right_operand", "decider", "right", base, local);
        });
      }
      if (statement.kind === "arithmetic" && isMetaToken(config.return) && config.return.name !== "each") {
        local.push(diagnostic(
          "unsupported-mode",
          "return не принимает Anything и Everything",
          `${field}.return`,
          "обычный сигнал или Each",
          null,
        ));
      }
      if (statement.kind === "arithmetic" && config.left_operand !== undefined && config.right_operand !== undefined) {
        if (eachCount(config) === 2) {
          local.push(diagnostic(
            "invalid-each",
            "Each допускается только в одном операнде",
            fieldPath(field, "left_operand.signal"),
            "Each только в одном операнде",
            null,
            {
              related: [
                fieldPath(field, "left_operand.signal"),
                fieldPath(field, "right_operand.signal"),
              ],
            },
          ));
        }
        if (isMetaToken(config.return) && config.return.name === "each" && eachCount(config) !== 1) {
          local.push(diagnostic(
            "invalid-each",
            "Выход Each требует Each в одном операнде",
            fieldPath(field, "return"),
            "Each в одном операнде",
            null,
            {
              related: [
                fieldPath(field, "return"),
                fieldPath(field, "left_operand.signal"),
                fieldPath(field, "right_operand.signal"),
              ],
            },
          ));
        }
      }
      config = resolvePorts(config, field, local, uses);
      config = linkGroups(config, groups, field, local);
      walkNumbers(config, field, local);
      if (isOperationToken(config.operation) && statement.kind === "arithmetic" && config.operation.owner !== "arithmetic") {
        local.push(diagnostic("foreign-operation", "Операция принадлежит другому комбинатору", `${field}.operation`, "Arithmetic.Operation", null));
      }
      if (isOperationToken(config.operation) && statement.kind === "decider" && config.operation.owner !== "decider") {
        local.push(diagnostic("foreign-operation", "Операция принадлежит другому комбинатору", `${field}.operation`, "Decider.Operation", null));
      }
      if (isOperationToken(config.operation) && statement.kind === "selector" && config.operation.owner !== "selector") {
        local.push(diagnostic("foreign-operation", "Операция принадлежит другому комбинатору", `${field}.operation`, "Selector.Operation", null));
      }
      if (statement.kind === "train") config = linkTrain(config, field, declaredKinds, local);
    }
    const gaps = [];
    reportAbsent(text, indexed.parent, ownedBlocks.get(statement) ?? [], statement, field, gaps);
    diagnostics.push(...local);
    summaries.push({
      name: statement.name,
      kind: statement.kind,
      config: summarize(statement.object),
    });
    const ready = local.length === 0 && config && statement.className === expected;
    if (ready && gaps.length === 1) {
      const stubs = networkStubs(referencedNames(uses));
      const built = catchConstruct(statement.kind, config, stubs, groups, field, new Map());
      diagnostics.push(built.error ? retargetField(built.error, gaps[0]) : gaps[0]);
    } else if (!ready || gaps.length > 0) {
      diagnostics.push(...gaps);
    } else {
      const seq = deviceSeq;
      deviceSeq += 1;
      const key = statement.name ? `name:${statement.name}` : `anon:${field}`;
      if (statement.kind === "train") {
        deferredTrains.push({ name: statement.name, key, kind: statement.kind, config, seq });
      } else {
        const stubs = networkStubs(referencedNames(uses));
        const built = catchConstruct(statement.kind, config, stubs, groups, field);
        if (built.error) diagnostics.push(withHeader(text, statement, built.error));
        else prepared.push({ name: statement.name, key, kind: statement.kind, config, device: built.device, seq });
      }
    }
  }

  if (deferredTrains.length > 0) {
    const byName = new Map(prepared.filter((item) => item.name).map((item) => [item.name, item.device]));
    const stubs = networkStubs(referencedNames(uses));
    for (const item of deferredTrains) {
      const built = catchConstruct(item.kind, item.config, stubs, groups, item.name, byName);
      if (built.error) diagnostics.push(withHeader(text, statementFor(parsed.statements, item), built.error));
        else prepared.push({ name: item.name, key: item.key, kind: item.kind, config: item.config, device: built.device, seq: item.seq });
    }
    prepared.sort((left, right) => left.seq - right.seq);
  }

  for (const statement of parsed.statements) {
    if (statement.type !== "peers") continue;
    const receiver = statement.fields.find((field) => field.name === "receiver");
    const extra = statement.fields.filter((field) => field.name !== "receiver");
    for (const field of extra) {
      diagnostics.push(diagnostic("invalid-peers", "Связи сценария содержат только receiver", `${statement.name}.${field.name}`, "receiver", field.range));
    }
    if (!receiver || receiver.value.type !== "ref") {
      diagnostics.push(diagnostic("invalid-peers", "receiver — ссылка на событийный блок", `${statement.name}.receiver`, "событие", receiver?.range));
      continue;
    }
    const target = prepared.find((item) => item.name === receiver.value.name && item.kind === "event");
    const source = prepared.find((item) => item.name === statement.name && item.kind === "event");
    if (!source || !target) {
      diagnostics.push(diagnostic("invalid-peers", "Получатель должен быть событийным блоком этой схемы", `${statement.name}.receiver`, "событие", receiver.value.range));
      continue;
    }
    peers.push({ source: statement.name, receiver: receiver.value.name });
    uses.push(`peer:${receiver.value.name}`);
  }

  const kept = suppressCascade(diagnostics, parsed.statements);
  const folded = [];
  const seenDiag = new Set();
  for (const item of kept) {
    const key = `${item.code}|${item.field}|${item.message}|${item.range?.start ?? ""}|${item.range?.end ?? ""}`;
    if (seenDiag.has(key)) continue;
    seenDiag.add(key);
    folded.push(item);
  }
  diagnostics.length = 0;
  diagnostics.push(...folded);

  const referenced = new Set(uses.filter((item) => item.startsWith("network:")).map((item) => item.slice(8)));
  const model = diagnostics.length === 0 ? { devices: summaries, wires: [...referenced], peers } : null;
  return {
    diagnostics,
    statements: parsed.statements,
    model,
    referenced,
    uses,
    prepared: diagnostics.length === 0 ? prepared : [],
    peers: diagnostics.length === 0 ? peers : [],
    groups,
    profile,
    structure,
    tokens,
  };
}

export function buildPrepared(prepared, peers, networks, groups) {
  const byName = new Map();
  const built = new Map();
  for (const item of prepared) {
    if (item.kind === "train") continue;
    const device = materialize(item.kind, item.config, networks, groups, byName);
    built.set(item.key, { name: item.name, kind: item.kind, device });
    if (item.name) byName.set(item.name, device);
  }
  for (const item of prepared) {
    if (item.kind !== "train") continue;
    const device = materialize(item.kind, item.config, networks, groups, byName);
    built.set(item.key, { name: item.name, kind: item.kind, device });
    if (item.name) byName.set(item.name, device);
  }
  const devices = prepared.map((item) => built.get(item.key));
  const links = [];
  for (const peer of peers) {
    links.push({ event: byName.get(peer.source), receiver: byName.get(peer.receiver) });
  }
  return { devices, links };
}

export function compareCatalog(left, right) {
  return compareText(left, right);
}
