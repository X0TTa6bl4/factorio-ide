/** Подсказки страницы сценария: API событийного блока и сети `Network.*`. */

import { compareText, startsFold } from "./compare.js";
import { listSignalPaths } from "./config-check.js";
import { pathChildren } from "./config-completion.js";
import { openProfile } from "./signal-profile.js";
import { eventCaretContext } from "./event-declarations.js";
import { suggestLocalWireName } from "./wire-scope.js";

const API = [
  { name: "this.tick", label: "опубликованная граница" },
  { name: "this.nextTick", label: "следующая граница" },
  { name: "this.state", label: "состояние" },
  { name: "this.messages", label: "ящик" },
  { name: "this.messages.getAll", label: "все новые за тик" },
  { name: "this.messages.getLast", label: "последнее за прогон" },
  { name: "this.messages.getNew", label: "последнее новое" },
  { name: "this.readSignal", label: "чтение канала" },
  { name: "this.readSignals", label: "чтение входов" },
  { name: "this.setOutput", label: "удерживаемый выход" },
  { name: "this.clearOutput", label: "очистить выход" },
  { name: "this.pulse", label: "импульс" },
  { name: "this.wakeAt", label: "пробуждение" },
  { name: "this.cancelWake", label: "снять пробуждение" },
  { name: "this.send", label: "сообщение" },
  { name: "this.random", label: "ГСЧ модели" },
  { name: "init", label: "начальная граница" },
  { name: "before", label: "до расчёта комбинаторов" },
  { name: "main", label: "шаг" },
  { name: "after", label: "после расчёта комбинаторов" },
  { name: "EventCombinator", label: "класс сценария" },
];

const DECLARATION = [
  { name: "public", value: "public", label: "публичное поле" },
  { name: "before", value: "before", label: "до расчёта комбинаторов" },
  { name: "after", value: "after", label: "после расчёта комбинаторов" },
];

const NETWORK_METHODS = [
  ["get", "значение сигнала"], ["read", "снимок сети"], ["set", "удержать сигнал"],
  ["pulse", "импульс"], ["clear", "снять вклад блока"],
];
let signalPaths;

const RETIRED = new Set(["init", "main", "EventCombinator", "this.peers", "peers", "receiver", "this.receiver"]);

export function eventCompletion(text, start, end = start, wires = [], catalog = null) {
  const from = clamp(text, Math.min(start, end));
  const to = clamp(text, Math.max(start, end));
  const span = scanScript(text, to);
  if (span.opaque) {
    return {
      items: [],
      context: emptyContext(to, from),
      anchor: emptyAnchor(to, from),
    };
  }
  const place = eventCaretContext(text, to);
  if (/^Signal(?:\.|$)/iu.test(span.query) || (/^Sig/iu.test(span.query) && startsFold("Signal", span.query))) {
    signalPaths ??= listSignalPaths(openProfile("base")).map((item) => item.path);
    const items = pathChildren(signalPaths, span.query).map((child) => ({
      kind: "signal",
      name: child.name,
      value: child.name,
      display: child.label,
      label: child.leaf ? "сигнал" : "каталог сигналов",
      reopen: !child.leaf,
    }));
    return simpleCompletion(text, from, to, span, "signal", items);
  }
  const member = /^Network\.([\w$]+)\.([\w$]*)$/u.exec(span.query);
  if (member && wires.some((wire) => wire.name === member[1])) {
    const items = NETWORK_METHODS.filter(([name]) => startsFold(name, member[2])).map(([name, label]) => ({
      kind: "method",
      name,
      display: name,
      value: name,
      label,
      call: true,
      arguments: name !== "read" && name !== "clear",
    }));
    return simpleCompletion(text, from, to, { ...span, start: to - member[2].length, query: member[2] }, "network-method", items);
  }
  const network = networkQuery(text, span);
  if (network) return networkCompletion(text, from, to, network, wires);
  if (place.kind === "declaration") return keywordCompletion(text, from, to, span);
  if (place.kind === "header" || place.kind === "gap" || place.kind === "nested") {
    return {
      items: [],
      context: emptyContext(to, from),
      anchor: emptyAnchor(to, from),
    };
  }
  const state = place.kind === "method" ? stateQuery(text, span) : null;
  if (state) return stateCompletion(from, to, state, place.fields);
  const address = addressQuery(text, span, catalog);
  if (address) return addressCompletion(from, to, address);
  const sourceApi = place.format === "declarations" ? API.filter((item) => !RETIRED.has(item.name)) : API;
  const items = sourceApi.filter((item) => matches(item.name, span.query)).map((item) => {
    const call = /^this\.(?:readSignal|readSignals|setOutput|clearOutput|pulse|wakeAt|cancelWake|send|random|messages\.get(?:All|Last|New))$/u.test(item.name);
    return call ? { ...item, call, arguments: !/^this\.(?:random|messages\.)/u.test(item.name) } : item;
  });
  if (place.kind === "method") {
    for (const name of place.methods ?? []) {
      const full = `this.${name}`;
      if (items.some((item) => item.name === full) || !matches(full, span.query)) continue;
      items.push({
        kind: "method",
        name: full,
        value: full,
        display: full,
        label: "метод блока",
        call: true,
        arguments: true,
      });
    }
    if (!span.query.includes(".")) {
      const controls = [];
      if (span.query === "" || startsFold("if", span.query)) {
        controls.push({ name: "if", value: "if", display: "if () { … }", label: "условие", snippet: "if" });
      }
      if (span.query === "" || startsFold("for", span.query)) {
        controls.push({ name: "for", value: "for", display: "for (;;) { … }", label: "цикл", snippet: "for" });
      }
      items.unshift(...controls);
    }
  }
  if (!span.query.includes(".") && (span.query === "" || startsFold("Network", span.query))) {
    items.unshift({
      kind: "namespace",
      name: "Network",
      value: "Network",
      display: "Network",
      label: "сети раздела",
      reopen: true,
    });
  }
  if (catalog && !span.query.includes(".")) items.push(...sectionItems(catalog, span.query));
  const range = { start: span.start, end: span.end };
  const context = {
    kind: "api",
    query: span.query,
    range,
    caret: to,
    selectionStart: from,
    selectionEnd: to,
    color: null,
    owner: null,
    field: null,
    role: null,
    slice: text.slice(range.start, range.end),
  };
  return {
    items,
    context,
    anchor: {
      caret: to,
      selectionStart: from,
      selectionEnd: to,
      slice: context.slice,
      kind: "api",
      color: null,
      owner: null,
      field: null,
      role: null,
      range,
    },
  };
}

function keywordCompletion(text, from, to, span) {
  const items = DECLARATION.filter((item) => matches(item.name, span.query)).map((item) => (
    item.name === "public" ? item : { ...item, snippet: "method" }
  ));
  const line = text.slice(text.lastIndexOf("\n", span.start - 1) + 1, span.start);
  const suffix = text.slice(span.end);
  if (items.length === 0 && /^[A-Za-z_$][\w$]*$/u.test(span.query)
      && /^[ \t]*(?:public[ \t]+)?$/u.test(line)
      && /^(?:[ \t]*[}\n]|\s*$)/u.test(suffix)) {
    const name = text.slice(span.start, span.end);
    const publicPrefix = line.trim() === "public";
    if (!publicPrefix) {
      items.push({ name, value: name, label: "метод", snippet: "method" });
      items.push({ name, value: `${name} = null;`, label: "внутреннее поле", snippet: "field" });
    }
    items.push({
      name,
      value: `${publicPrefix ? "" : "public "}${name} = null;`,
      label: "публичное поле",
      snippet: "field",
    });
  }
  return simpleCompletion(text, from, to, span, "declaration", items);
}

function simpleCompletion(text, from, to, span, kind, items) {
  const range = { start: span.start, end: span.end };
  const context = {
    kind,
    query: span.query,
    range,
    caret: to,
    selectionStart: from,
    selectionEnd: to,
    color: null,
    owner: null,
    field: null,
    role: null,
    slice: text.slice(range.start, range.end),
  };
  return {
    items,
    context,
    anchor: {
      caret: to,
      selectionStart: from,
      selectionEnd: to,
      slice: context.slice,
      kind,
      color: null,
      owner: null,
      field: null,
      role: null,
      range,
    },
  };
}

function segmentRange(span, tail) {
  const caret = span.start + span.query.length;
  const end = span.end;
  const start = tail.length === 0 && end > caret ? caret : end - tail.length;
  return { start, end };
}

function stateQuery(text, span) {
  if (!span.query.startsWith("this.state.")) return null;
  const tail = span.query.slice("this.state.".length);
  const range = segmentRange(span, tail);
  return { tail, range, slice: text.slice(range.start, range.end) };
}

function stateCompletion(from, to, state, fields) {
  const items = (fields ?? [])
    .filter((field) => startsFold(field.name, state.tail))
    .sort((left, right) => compareText(left.name, right.name))
    .map((field) => ({
      kind: "field",
      name: field.name,
      value: field.name,
      label: field.public ? "публичное поле" : "внутреннее поле",
    }));
  const range = state.range;
  const context = {
    kind: "state",
    query: state.tail,
    range,
    caret: to,
    selectionStart: from,
    selectionEnd: to,
    color: null,
    owner: "this.state",
    field: null,
    role: null,
    slice: state.slice,
  };
  return {
    items,
    context,
    anchor: {
      caret: to,
      selectionStart: from,
      selectionEnd: to,
      slice: state.slice,
      kind: "state",
      color: null,
      owner: "this.state",
      field: null,
      role: null,
      range,
    },
  };
}

function listedWires(wires) {
  const byName = new Map();
  for (const wire of wires ?? []) {
    if (!wire || typeof wire.name !== "string" || wire.name === "") continue;
    const current = byName.get(wire.name);
    if (!current || wire.scope === "global") byName.set(wire.name, wire);
  }
  return [...byName.values()].sort((left, right) => compareText(left.name, right.name));
}

function networkQuery(text, span) {
  const match = /^Network\.(.*)$/u.exec(span.query);
  if (!match) return null;
  const memberStart = span.start + "Network.".length;
  return {
    prefix: match[1],
    range: { start: memberStart, end: span.end },
    slice: text.slice(memberStart, span.end),
  };
}

function networkCompletion(text, from, to, network, wires) {
  const known = listedWires(wires);
  const blocked = known.map((wire) => wire.name);
  const items = known
    .filter((wire) => startsFold(wire.name, network.prefix))
    .map((wire) => ({
      kind: "network",
      name: wire.name,
      value: wire.name,
      display: wire.name,
      label: wire.scope === "global" ? "Глобальная сеть" : "Сеть",
      color: wire.color,
      scope: wire.scope === "global" ? "global" : "local",
      id: wire.id,
    }));
  for (const color of ["green", "red"]) {
    const suggested = suggestLocalWireName(color, blocked);
    const visible = network.prefix === ""
      || startsFold(suggested, network.prefix)
      || startsFold(color, network.prefix);
    if (!visible) continue;
    items.push({
      kind: "create",
      name: "Создать сеть",
      value: suggested,
      insert: suggested,
      display: "Создать сеть",
      label: suggested,
      color,
      scope: "local",
    });
  }
  const range = network.range;
  const context = {
    kind: "network",
    query: network.prefix,
    range,
    caret: to,
    selectionStart: from,
    selectionEnd: to,
    color: null,
    owner: "Network",
    field: null,
    role: null,
    slice: network.slice,
    suggest: true,
  };
  return {
    items,
    context,
    anchor: {
      caret: to,
      selectionStart: from,
      selectionEnd: to,
      slice: network.slice,
      kind: "network",
      color: null,
      owner: "Network",
      field: null,
      role: null,
      range,
    },
  };
}

function addressQuery(text, span, catalog) {
  if (!catalog || !span.query.includes(".")) return null;
  const dot = span.query.lastIndexOf(".");
  const head = span.query.slice(0, dot);
  const tail = span.query.slice(dot + 1);
  const parts = head.split(".");
  if (parts.length === 0 || parts.length > 2 || parts.some((part) => part === "")) return null;
  const section = resolveSection(catalog, parts[0]);
  if (!section) return null;
  const range = segmentRange(span, tail);
  if (parts.length === 1) {
    return {
      exclusive: true,
      kind: "blocks",
      owner: section.name,
      tail,
      range,
      blocks: section.blocks,
      slice: text.slice(range.start, range.end),
    };
  }
  const block = section.blocks.find((item) => item.name === parts[1]);
  return {
    exclusive: true,
    kind: "fields",
    owner: section.name,
    field: parts[1],
    tail,
    range,
    fields: block?.publicFields ?? [],
    slice: text.slice(range.start, range.end),
  };
}

function resolveSection(catalog, name) {
  if (name === "self") {
    const current = catalog.sections?.find((item) => item.name === catalog.section);
    return current ?? { name: catalog.section ?? "", blocks: [] };
  }
  return catalog.sections?.find((item) => item.name === name) ?? null;
}

function sectionItems(catalog, query) {
  const items = [];
  if (query === "" || startsFold("self", query)) {
    items.push({ kind: "section", name: "self", value: "self", label: "текущий раздел", reopen: true });
  }
  for (const section of catalog.sections ?? []) {
    if (typeof section?.name !== "string") continue;
    if (query !== "" && !startsFold(section.name, query)) continue;
    items.push({ kind: "section", name: section.name, value: section.name, label: "раздел", reopen: true });
  }
  return items;
}

function addressCompletion(from, to, address) {
  const listed = address.kind === "blocks"
    ? (address.blocks ?? []).map((item) => item.name)
    : (address.fields ?? []);
  const items = listed
    .filter((name) => startsFold(name, address.tail))
    .map((name) => ({
      kind: address.kind === "blocks" ? "block" : "field",
      name,
      value: name,
      label: address.kind === "blocks" ? "блок" : "публичное поле",
      reopen: address.kind === "blocks",
    }));
  const range = address.range;
  const context = {
    kind: "address",
    query: address.tail,
    range,
    caret: to,
    selectionStart: from,
    selectionEnd: to,
    color: null,
    owner: address.owner,
    field: address.field ?? null,
    role: null,
    slice: address.slice,
  };
  return {
    items,
    context,
    anchor: {
      caret: to,
      selectionStart: from,
      selectionEnd: to,
      slice: address.slice,
      kind: "address",
      color: null,
      owner: address.owner,
      field: address.field ?? null,
      role: null,
      range,
    },
  };
}

function matches(name, query) {
  if (query === "") return true;
  if (startsFold(name, query)) return true;
  const member = name.startsWith("this.") ? name.slice(5) : name;
  return !startsFold(query, "this") && startsFold(member, query);
}

function emptyContext(caret, from) {
  return {
    kind: "none",
    query: "",
    range: { start: caret, end: caret },
    caret,
    selectionStart: from,
    selectionEnd: caret,
    color: null,
    owner: null,
    field: null,
    role: null,
    slice: "",
  };
}

function emptyAnchor(caret, from) {
  return {
    caret,
    selectionStart: from,
    selectionEnd: caret,
    slice: "",
    kind: "none",
    color: null,
    owner: null,
    field: null,
    role: null,
    range: { start: caret, end: caret },
  };
}

function scanScript(text, caret) {
  let index = 0;
  let state = "code";
  let exprDepth = 0;
  let start = caret;
  let end = caret;
  while (index < caret) {
    if (state === "line") {
      if (text[index] === "\n") state = "code";
      index += 1;
      continue;
    }
    if (state === "block") {
      if (text.startsWith("*/", index)) {
        state = "code";
        index += 2;
        continue;
      }
      index += 1;
      continue;
    }
    if (state === "single" || state === "double" || state === "template") {
      const quote = state === "single" ? "'" : state === "double" ? "\"" : "`";
      if (text[index] === "\\") {
        index += 2;
        continue;
      }
      if (text[index] === quote) state = "code";
      else if (state === "template" && text.startsWith("${", index)) {
        state = "expr";
        exprDepth = 1;
        index += 2;
        continue;
      } else if ((state === "single" || state === "double") && text[index] === "\n") state = "code";
      index += 1;
      continue;
    }
    if (text.startsWith("//", index)) {
      state = "line";
      index += 2;
      continue;
    }
    if (text.startsWith("/*", index)) {
      state = "block";
      index += 2;
      continue;
    }
    if (text[index] === "'") {
      state = "single";
      index += 1;
      continue;
    }
    if (text[index] === "\"") {
      state = "double";
      index += 1;
      continue;
    }
    if (text[index] === "`") {
      state = "template";
      index += 1;
      continue;
    }
    if (state === "expr") {
      if (text[index] === "{") exprDepth += 1;
      if (text[index] === "}") {
        exprDepth -= 1;
        if (exprDepth === 0) {
          state = "template";
          index += 1;
          continue;
        }
      }
    }
    if (isIdentStart(text[index])) {
      const ident = index;
      index += 1;
      while (index < text.length && isIdent(text[index])) index += 1;
      if (index >= caret) {
        start = ident;
        end = index;
        let cursor = ident;
        while (cursor > 0 && text[cursor - 1] === ".") {
          let prev = cursor - 1;
          while (prev > 0 && isIdent(text[prev - 1])) prev -= 1;
          if (prev === cursor - 1 || !isIdentStart(text[prev])) break;
          start = prev;
          cursor = prev;
        }
        break;
      }
      continue;
    }
    index += 1;
  }
  if (state !== "code" && state !== "expr") return { opaque: true, start: caret, end: caret, query: "" };
  if (start === caret && caret > 0 && text[caret - 1] === ".") {
    let cursor = caret;
    let path = caret;
    while (cursor > 0 && text[cursor - 1] === ".") {
      let prev = cursor - 1;
      while (prev > 0 && isIdent(text[prev - 1])) prev -= 1;
      if (prev === cursor - 1 || !isIdentStart(text[prev])) break;
      path = prev;
      cursor = prev;
    }
    if (path < caret) {
      start = path;
      end = caret;
      if (isIdentStart(text[end])) {
        end += 1;
        while (end < text.length && isIdent(text[end])) end += 1;
      }
    }
  }
  return { opaque: false, start, end, query: text.slice(start, caret) };
}

function isIdentStart(char) {
  return /[A-Za-z_$]/u.test(char ?? "");
}

function isIdent(char) {
  return /[A-Za-z0-9_$]/u.test(char ?? "");
}

function clamp(text, offset) {
  if (!Number.isFinite(offset)) return 0;
  return Math.min(text.length, Math.max(0, offset));
}

/** Одна вставка пункта: заготовка, вызов или продолжение пути. Курсор считается от начала вставки. */
export function applyEventCompletion(text, anchor, item) {
  const source = typeof text === "string" ? text : "";
  const start = Number.isInteger(anchor?.range?.start) ? anchor.range.start : 0;
  const end = Number.isInteger(anchor?.range?.end) ? anchor.range.end : start;
  let token = item?.value ?? item?.insert ?? item?.name ?? "";
  let cursor = token.length;
  let selectionEnd = cursor;
  const following = source.slice(end);
  const boundaryDot = item?.reopen === true && following.startsWith(".");
  if (item?.reopen && !boundaryDot) token += ".";
  const lineStart = start <= 0 ? 0 : source.lastIndexOf("\n", start - 1) + 1;
  const indent = /^[ \t]*/u.exec(source.slice(lineStart, start))?.[0] ?? "";
  const hasParen = /^[ \t]*\(/u.test(following);
  const hasBracket = /^[ \t]*[({]/u.test(following);
  if (item?.snippet === "method" && !hasParen) {
    token += `() {\n${indent}\t`;
    cursor = selectionEnd = token.length;
    token += `\n${indent}}`;
  } else if (item?.snippet === "field") {
    const at = token.lastIndexOf("null");
    if (at >= 0) {
      cursor = at;
      selectionEnd = at + 4;
    }
  } else if ((item?.snippet === "if" || item?.snippet === "for") && !hasBracket) {
    const head = item.snippet === "if" ? "if (" : "for (";
    const tail = item.snippet === "if" ? ")" : ";;)";
    token = `${head}${tail} {\n${indent}\t\n${indent}}`;
    cursor = selectionEnd = head.length;
  } else if (item?.call && !hasParen) {
    token += "()";
    cursor = selectionEnd = token.length - Number(item.arguments === true);
  } else {
    cursor = selectionEnd = token.length;
  }
  if (boundaryDot && item?.snippet == null && item?.call !== true) {
    cursor = selectionEnd = token.length + 1;
  }
  return { token, cursor, selectionEnd, reopen: item?.reopen === true };
}
