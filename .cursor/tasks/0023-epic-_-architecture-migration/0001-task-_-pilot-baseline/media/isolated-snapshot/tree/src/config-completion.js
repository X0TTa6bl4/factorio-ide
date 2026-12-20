/** Контекст автодополнения по курсору. Неполный текст допустим; разбор не исполняет документ. */

import { analyzeBlocks } from "./config-blocks.js";
import { equalsFold, startsFold } from "./compare.js";
import { tokenize } from "./config-grammar.js";
import { continueAfterValue, descriptorAt, editSite, emptyFieldText, frameRemainder, slotPlan } from "./config-structure.js";

const CALL_TYPES = new Set(["Arithmetic", "Constant", "Decider", "Selector"]);
const PORTS = new Map([
  ["red_input", "red"],
  ["red_output", "red"],
  ["green_input", "green"],
  ["green_output", "green"],
]);
const BOOLEAN_KEYS = new Set([
  "enabled", "red", "green", "every_tick", "input_changed", "active", "use_colors", "highest",
]);
export function completionContext(text, start, end = start, reading = null) {
  const source = typeof text === "string" ? text : "";
  const from = clamp(source, Math.min(start, end));
  const to = clamp(source, Math.max(start, end));
  const held = reading && reading.text === source && Array.isArray(reading.tokens) && reading.structure
    ? reading
    : null;
  const tokens = held?.tokens ?? tokenize(source);
  if (insideOpaque(source, tokens, to)) return none(source, from, to);
  const span = pathAround(source, tokens, to);
  const structure = held?.structure ?? analyzeBlocks(source, { tokens });
  const walk = structure.contextAt(to, span);
  const context = decide(source, to, span, walk);
  const merged = {
    ...context,
    ...splitPathQuery(context.query),
    selectionStart: from,
    selectionEnd: to,
  };
  const ready = { text: source, tokens, structure };
  return { ...merged, suggest: wantsMenu(source, to, merged, ready) };
}

/** Уже введённый путь и текущий неполный сегмент. Точка на конце оставляет сегмент пустым. */
export function splitPathQuery(query) {
  const text = query ?? "";
  const boundary = text.endsWith(".");
  const parts = text ? text.split(".") : [];
  if (boundary) parts.pop();
  const pathSegment = boundary ? "" : (parts.pop() ?? "");
  const pathPrefix = parts.length ? `${parts.join(".")}.` : "";
  return { pathPrefix, pathSegment };
}

/** Следующий сегмент каждого пути. Подпись — этот сегмент, name — путь до него включительно. */
export function pathChildren(paths, query) {
  const { pathPrefix, pathSegment } = splitPathQuery(query);
  const prefix = pathPrefix ? pathPrefix.slice(0, -1).split(".") : [];
  const seen = new Map();
  for (const path of paths) {
    const segs = path.split(".");
    if (segs.length <= prefix.length) continue;
    if (prefix.some((part, index) => !equalsFold(segs[index], part))) continue;
    const next = segs[prefix.length];
    if (!startsFold(next, pathSegment)) continue;
    const leaf = segs.length === prefix.length + 1;
    const name = segs.slice(0, prefix.length + 1).join(".");
    const current = seen.get(next);
    if (!current) {
      seen.set(next, { name, label: next, leaf });
    } else if (current.leaf && !leaf) {
      current.leaf = false;
      current.name = name;
    }
  }
  return [...seen.values()];
}

function none(text, from, to) {
  return {
    kind: "none",
    query: "",
    ...splitPathQuery(""),
    range: { start: to, end: to },
    caret: to,
    selectionStart: from,
    selectionEnd: to,
    color: null,
    owner: null,
    group: null,
    role: null,
    field: null,
    keys: null,
    mode: null,
    container: "none",
    options: null,
    nullable: false,
    signalContext: null,
    slice: "",
    suggest: false,
  };
}

function decide(text, caret, span, walk) {
  const query = span.query;
  const range = { start: span.start, end: span.end };
  const base = {
    query,
    range,
    caret,
    color: null,
    owner: walk.owner,
    group: null,
    role: null,
    field: walk.valueKey,
    keys: null,
    mode: walk.mode,
    options: null,
    nullable: false,
    signalContext: null,
    slice: text.slice(range.start, range.end),
    container: containerOf(walk),
  };
  if (walk.callee === "withQuality") {
    return { ...base, kind: "quality", field: "quality" };
  }
  if (walk.mode === "key" && !query.includes(".")) {
    const keys = keyList(text, walk).filter((name) => startsFold(name, query));
    return { ...base, kind: "key", keys, owner: walk.owner };
  }
  if (walk.mode === "value" && walk.valueKey) {
    const value = valueKind(text, walk, query, range);
    if (value) return { ...base, ...value };
  }
  const operation = operationFromQuery(query);
  if (operation && walk.mode !== "call-name" && walk.mode !== "legacy-name") {
    return { ...base, kind: "operation", owner: operation.owner, group: operation.group };
  }
  if (headQuery(query, "Quality") && walk.mode !== "call-name") {
    return { ...base, kind: "quality", field: "quality" };
  }
  if (headQuery(query, "Signal") && walk.mode !== "call-name") {
    const role = walk.owner ? signalRole(walk.owner, walk.frames, walk.valueKey) : "channel";
    return {
      ...base,
      kind: "signal",
      role,
      field: walk.valueKey ?? "signal",
      signalContext: signalContext(text, walk, role, range),
    };
  }
  if (walk.mode === "statement" || walk.mode === "after-new") {
    return { ...base, kind: "type", mode: walk.mode === "after-new" ? "new" : "call", owner: null };
  }
  return { ...base, kind: "none" };
}

function valueKind(text, walk, query, range) {
  const field = walk.valueKey;
  const owner = walk.owner;
  const spec = fieldSpec(walk, field);
  if (spec) {
    const fromSpec = kindFromSpec(text, walk, spec, query, range);
    if (fromSpec) return fromSpec;
    if (spec.value === "int32" || spec.value === "uint32" || spec.value === "int32-or-null" || spec.value === "string" || spec.value === "json" || spec.value === "number") {
      return null;
    }
  }
  if (PORTS.has(field)) return { kind: "network", color: PORTS.get(field), field };
  if (field === "operation") {
    const fromPath = operationFromQuery(query);
    return { kind: "operation", owner: classOwner(owner) ?? fromPath?.owner ?? null, group: "Operation", field };
  }
  if (field === "logic") return { kind: "operation", owner: "Decider", group: "Logic", field };
  if (field === "sort") return { kind: "operation", owner: "Selector", group: "Sort", field };
  if (field === "compare") return { kind: "operation", owner: "Selector", group: "Compare", field };
  if (field === "quality") return { kind: "quality", field };
  if (field === "signal" || field === "return" || field === "destination") {
    const role = signalRole(owner, walk.frames, field);
    return { kind: "signal", role, field, signalContext: signalContext(text, walk, role, range) };
  }
  if (field === "source") return { kind: "source", field };
  if (field === "game_tick" || field === "day_tick") {
    return { kind: "signal", role: "channel", field, nullable: true, signalContext: null };
  }
  if (field === "receiver") return { kind: "peer", field };
  if (field === "group") return { kind: "group", field };
  if (BOOLEAN_KEYS.has(field)) return { kind: "boolean", field };
  if (field === "color_mode") return { kind: "literal", field, options: ["\"mapping\"", "\"components\"", "\"packed\""] };
  if (field === "mode") return { kind: "literal", field, options: ["\"read\""] };
  if (field === "left_operand" || field === "right_operand") return { kind: "literal", field, options: ["null"] };
  return null;
}

function keyList(text, walk) {
  const frame = [...walk.frames].reverse().find((item) => item.kind === "object");
  if (!frame) return [];
  return frameRemainder(text, frame).remaining;
}

function fieldSpec(walk, field) {
  const frame = [...walk.frames].reverse().find((item) => item.kind === "object");
  return frame?.schema?.descriptors?.find((item) => item.name === field) ?? null;
}

function kindFromSpec(text, walk, spec, query, range) {
  const field = spec.name;
  if (spec.value === "boolean") return { kind: "boolean", field };
  if (spec.value === "literal") return { kind: "literal", field, options: spec.options };
  if (spec.value === "network") return { kind: "network", color: spec.color, field };
  if (spec.value === "operation") {
    const fromPath = operationFromQuery(query);
    return {
      kind: "operation",
      owner: spec.owner ?? classOwner(walk.owner) ?? fromPath?.owner ?? null,
      group: spec.group,
      field,
    };
  }
  if (spec.value === "signal") {
    const role = spec.role ?? signalRole(walk.owner, walk.frames, field);
    return {
      kind: "signal",
      role,
      field,
      nullable: spec.nullable === true,
      signalContext: signalContext(text, walk, role, range),
    };
  }
  if (spec.value === "quality") return { kind: "quality", field };
  if (spec.value === "source") return { kind: "source", field };
  if (spec.value === "peer") return { kind: "peer", field };
  if (spec.value === "group") return { kind: "group", field };
  if (spec.value === "object" && !spec.array && spec.nullable) return { kind: "literal", field, options: ["null"] };
  return null;
}

function signalRole(owner, frames, field) {
  const keys = frames.map((frame) => frame.key).filter(Boolean);
  if (field) keys.push(field);
  if (owner === "Arithmetic") return keys.includes("return") ? "arithmetic-return" : "arithmetic-operand";
  if (owner === "Decider" || owner === "Lamp") {
    if (keys.includes("when_true") || keys.includes("when_false")) return "decider-output";
    if (keys.includes("right_operand")) return "decider-right";
    if (owner === "Lamp") return "channel";
    return "decider-left";
  }
  return "channel";
}

function signalContext(text, walk, role, range) {
  if (role !== "arithmetic-return") return null;
  const frame = [...walk.frames].reverse().find((item) => item.schema?.kind === "device");
  const from = frame?.start ?? 0;
  const to = frame ? objectExtent(text, frame.start) : text.length;
  return { eachOperands: countEach(text, from, to, range.start, range.end) };
}

function containerOf(walk) {
  const top = walk.frames.at(-1);
  if (top?.kind === "object" || top?.kind === "array" || top?.kind === "paren") return top.kind;
  return "none";
}

/** Текст структурной вставки, диапазон, каретка и нужно ли сразу открыть следующее меню. */
export function structuralInsertion(text, context, choice, reading = null) {
  const name = choice?.name ?? "";
  const kind = choice?.kind;
  if (!context?.range || typeof name !== "string" || !name) return null;
  if (!within(text, context.range)) return null;
  if (kind === "type" && context.kind === "type") return classScaffold(text, context, name);
  if (kind === "key" && context.kind === "key") return fieldSlot(text, context, name, reading);
  if (choice.leaf === false && pathKind(kind) && pathContext(kind, context)) return continuePath(text, context, name);
  if (choice.leaf !== false && valueContext(kind, context)) return advanceValue(text, context, name, reading);
  return null;
}

function classScaffold(text, context, name) {
  if (/^[ \t]*\(/u.test(text.slice(context.range.end))) return null;
  const indent = lineIndent(text, context.range.start);
  const block = context.mode !== "new" && CALL_TYPES.has(name);
  const head = block || context.mode === "new" ? name : `new ${name}`;
  const prefix = `${head}${block ? "(" : "({"}\n${indent}\t`;
  return {
    text: `${prefix}\n${indent}${block ? ")" : "})"}`,
    range: context.range,
    caret: context.range.start + prefix.length,
    reopen: true,
  };
}

function fieldSlot(text, context, name, reading = null) {
  const tail = fieldTail(text, context.range.end);
  if (!tail.empty) {
    return {
      text: name,
      range: context.range,
      caret: context.range.start + name.length,
      reopen: false,
      pairs: [],
    };
  }
  const at = context.caret ?? context.range.end;
  const planned = slotPlan(text, at, name, reading);
  const trail = tail.beforeField ? "gap" : planned.trail;
  const built = emptyFieldText(name, descriptorAt(text, at, name, reading), {
    lead: leadAt(text, context.range.start, planned.lead),
    trail,
  });
  const origin = context.range.start;
  return {
    text: built.text,
    range: { start: origin, end: tail.end },
    caret: origin + built.caret,
    reopen: true,
    pairs: built.pairs.map((pair) => ({ open: origin + pair.open, close: origin + pair.close })),
  };
}

function leadAt(text, origin, lead) {
  if (lead !== " ") return lead;
  const before = text[origin - 1];
  if (before === " " || before === "\t") return "";
  return " ";
}

function wantsMenu(text, caret, context, reading = null) {
  if (!context || context.kind === "none") return false;
  if (context.query) return true;
  const at = context.range?.start ?? caret;
  if (/[.:][ \t]*$/u.test(String(text).slice(0, at))) return true;
  const site = editSite(text, caret, { reading });
  if (site.slot === "field" && context.kind === "key") return true;
  if (site.slot === "value" && context.kind !== "type") return true;
  return false;
}

function continuePath(text, context, name) {
  const dot = text[context.range.end] === "." || name.endsWith(".") ? "" : ".";
  const body = `${name}${dot}`;
  return {
    text: body,
    range: context.range,
    caret: context.range.start + body.length,
    reopen: true,
  };
}

function advanceValue(text, context, name, reading = null) {
  if (context.container !== "object" && context.container !== "array") return null;
  const start = context.range.start;
  const end = valueTail(text, context.range.end);
  if (context.container === "array") {
    const indent = lineIndent(text, start);
    const line = `${name},\n${indent}`;
    const next = text[end];
    const crowded = next !== undefined && next !== "\n" && next !== "\r" && next !== "}" && next !== "]" && next !== ")";
    return {
      text: crowded ? `${line}\n${indent}` : line,
      range: { start, end },
      caret: start + line.length,
      reopen: true,
      pairs: [],
    };
  }
  const continued = continueAfterValue(text, { start, end }, name, reading);
  return {
    text: continued.text,
    range: { start, end },
    caret: continued.caret,
    reopen: continued.reopen === true,
    pairs: [],
  };
}

function fieldTail(text, end) {
  let index = end;
  while (text[index] === " " || text[index] === "\t") index += 1;
  if (text[index] === ":") {
    index += 1;
    while (text[index] === " " || text[index] === "\t") index += 1;
    if (text[index] === ",") return { empty: true, end: index + 1 };
    if (boundary(text[index])) return { empty: true, end: index };
    return { empty: false, end };
  }
  if (text[index] === ",") return { empty: true, end: index + 1 };
  if (boundary(text[index])) return { empty: true, end: index };
  if (/[A-Za-z_$]/u.test(text[index] ?? "")) return { empty: true, end: index, beforeField: true };
  return { empty: false, end };
}

function valueTail(text, end) {
  let index = end;
  while (text[index] === " " || text[index] === "\t") index += 1;
  if (text[index] === ",") {
    index += 1;
    while (text[index] === " " || text[index] === "\t") index += 1;
  }
  return index;
}

function boundary(char) {
  return char === undefined || char === "\n" || char === "\r" || char === "}" || char === "]" || char === ")";
}

function lineIndent(text, offset) {
  const before = Math.max(0, offset);
  const lineStart = before === 0 ? 0 : text.lastIndexOf("\n", before - 1) + 1;
  return /^[ \t]*/u.exec(text.slice(lineStart, before))[0];
}

function pathKind(kind) {
  return kind === "signal" || kind === "operation" || kind === "quality" || kind === "source";
}

function pathContext(kind, context) {
  return valueContext(kind, context);
}

function valueContext(kind, context) {
  if (context.kind === kind) return true;
  return context.kind === "source" && (kind === "signal" || kind === "quality");
}

function within(text, range) {
  return range.start >= 0 && range.end <= text.length && range.start <= range.end;
}

function classOwner(owner) {
  if (owner === "Constant.Group") return null;
  return owner;
}

const PATH_OWNERS = ["Arithmetic", "Decider", "Selector", "Lamp"];
const PATH_GROUPS = ["Operation", "Logic", "Sort", "Compare"];

function operationFromQuery(query) {
  const match = /^(Arithmetic|Decider|Selector|Lamp)(?:\.(Operation|Logic|Sort|Compare))?/i.exec(query);
  if (!match) return null;
  const owner = foldName(PATH_OWNERS, match[1]);
  const group = match[2] ? foldName(PATH_GROUPS, match[2]) : null;
  if (!query.includes(".") && match[1] !== owner) return null;
  return { owner, group };
}

function foldName(names, typed) {
  const folded = typed.toLowerCase();
  return names.find((name) => name.toLowerCase() === folded) ?? typed;
}

function headQuery(query, head) {
  return equalsFold(query, head) || startsFold(query, `${head}.`);
}

function pathAround(text, tokens, caret) {
  let index = -1;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if ((token.type === "ident" || token.type === ".") && token.start < caret && caret <= token.end) index = i;
  }
  if (index < 0) return { start: caret, end: caret, query: "" };
  let startIndex = index;
  while (startIndex > 0) {
    const prev = tokens[startIndex - 1];
    const cur = tokens[startIndex];
    if (prev.end !== cur.start) break;
    const pair = `${prev.type}${cur.type}`;
    if (pair !== "ident." && pair !== ".ident") break;
    startIndex -= 1;
  }
  const start = tokens[startIndex].start;
  const end = tokens[index].end;
  return { start, end, query: text.slice(start, caret) };
}

function insideOpaque(text, tokens, caret) {
  return tokens.some((token) => {
    if (token.type === "string") {
      if (caret <= token.start || caret > token.end) return false;
      return token.closed === false || caret < token.end;
    }
    if (token.type !== "comment") return false;
    if (caret <= token.start || caret > token.end) return false;
    if (token.unclosed || text.startsWith("//", token.start)) return true;
    return caret < token.end;
  });
}

function countEach(text, from, to, skipStart, skipEnd) {
  const re = /Signal\.Meta\.signal_each/g;
  const slice = text.slice(from, to);
  let count = 0;
  for (const match of slice.matchAll(re)) {
    const abs = from + match.index;
    if (abs < skipEnd && abs + match[0].length > skipStart) continue;
    count += 1;
  }
  return count;
}

function objectExtent(text, start) {
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  return text.length;
}

function clamp(text, offset) {
  if (!Number.isFinite(offset)) return 0;
  return Math.min(text.length, Math.max(0, offset));
}
