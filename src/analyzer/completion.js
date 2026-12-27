import { Engine } from "../engine/index.js";
import { record, natural } from "./snapshot.js";
import { boundary } from "./change.js";
import { lex, parseEvents } from "./event-syntax.js";
import { messageReads, networkOps } from "./event-expression.js";
import { deviceFields, forms, nestedFields } from "./devices.js";
import { types } from "./values.js";

const matches = (word, query) => word.toLowerCase().startsWith(query.toLowerCase());
const symbols = new Set(["network", "device", "const", "event", "field"]);
const identifier = (value) => typeof value === "string" && value.length > 0;
const prefixes = new Map([...types.keys()].map((key) => [key.toLowerCase(), key]));

// Символы сами не содержат цвета и признака public. Читаем их только в
// соответствующей подтверждённой D, не в незавершённом видимом тексте.
export function buildIndex(rows, documents) {
  const networks = [];
  const events = new Map();
  const classes = new Map();
  const fields = new Set();
  for (const row of rows) {
    if (!record(row, ["id", "kind", "name", "sectionId", "source"]) || !symbols.has(row.kind)
      || !identifier(row.id) || !identifier(row.name)) return;
    const s = row.source;
    if (!record(s, ["sectionId", "kind", "documentRevision", "from", "to"])
      || !identifier(s.sectionId) || !["configuration", "events"].includes(s.kind)
      || !natural(s.documentRevision) || !natural(s.from) || !natural(s.to) || s.from >= s.to) return;
    const state = documents.get(s.sectionId + "/" + s.kind);
    if (!state || s.documentRevision !== state.doc.documentRevision) return;
    const { section } = state;
    const text = section[s.kind];
    if (!boundary(text, s.from) || !boundary(text, s.to)) return;
    if (row.kind === "network") {
      const color = text[s.from];
      if (s.kind !== "configuration" || !["r", "g"].includes(color)
        || row.sectionId !== null && row.sectionId !== section.id) return;
      networks.push({ sectionId: row.sectionId, color, name: row.name });
      continue;
    }
    if (row.sectionId !== section.id || text.slice(s.from, s.to) !== row.name) return;
    if ((row.kind === "event" || row.kind === "field") !== (s.kind === "events")) return;
    if (row.kind === "field") fields.add(section.id + "/" + s.from);
    if (row.kind !== "event") continue;
    if (s.kind !== "events") return;
    if (!classes.has(section.id)) {
      const declarations = parseEvents(text);
      classes.set(section.id, new Map(declarations.map((cls) => [cls.id.from, cls])));
    }
    const cls = classes.get(section.id).get(s.from);
    if (!cls) return;
    const parent = cls.parent;
    const base = parent && (parent.kind === "name" ? section.name + "." + parent.value
      : parent.object.value + "." + parent.key.value);
    events.set(section.name + "." + row.name, { cls, base, sectionId: section.id });
  }
  const members = new Map();
  for (const [path, event] of events) {
    if (event.cls.abstract || !event.cls.parent && event.cls.members.every((m) => m.shared)) continue;
    const publicNames = new Map();
    const visited = new Set();
    for (let current = event; current && !visited.has(current); current = events.get(current.base)) {
      visited.add(current);
      for (const member of current.cls.members) {
        if (member.kind !== "field" || publicNames.has(member.key.value)) continue;
        publicNames.set(member.key.value, member.exposed && fields.has(current.sectionId + "/" + member.key.from));
      }
    }
    members.set(path, [...publicNames.keys()].filter((name) => publicNames.get(name)));
  }
  return { networks, members };
}

function proposal(key, from, to, insert = key, caret = insert.length, label = key, category = []) {
  return { key, label, category, replace: { from, to, insert }, caret: from + caret };
}

function names(words, query, from, to) {
  return [...new Set(words)].filter((word) => matches(word, query)).map((word) => proposal(word, from, to));
}

function catalogMenu(catalog, prefix, tail, from, to, allowEach) {
  const type = types.get(prefix);
  const dot = tail.indexOf(".");
  if (dot !== -1) {
    const item = catalog.getByKey(type, tail.slice(0, dot)).value;
    if (!item || !catalog.validateSignal({ type, name: item.name, quality: "normal" }).ok) return [];
    const grades = catalog.getQualities().value.map((g) => g.name);
    return names(grades, tail.slice(dot + 1), from + prefix.length + dot + 2, to);
  }
  const rows = [];
  if (allowEach && prefix === "Signal" && matches("each", tail)) {
    rows.push(proposal("Signal.each", from, to));
  }
  const page = catalog.search({ type, query: tail, offset: 0, limit: 100 });
  for (const entry of page.value.items) {
    const key = prefix + "." + entry.key;
    const label = catalog.getLabel(entry.id).value.text;
    const category = [entry.group, entry.subgroup].filter(Boolean);
    rows.push(proposal(key, from, to, key, key.length, label, category));
  }
  return rows;
}

function networkMenu(state, tokens, index, color, query, from, to) {
  const used = new Set();
  for (const net of index?.networks ?? []) {
    if (net.color === color && (net.sectionId === null ||
      state.section.scope === "local" && net.sectionId === state.section.id)) used.add(net.name);
  }
  // Учитываем и незавершённый документ. События сеть не регистрируют.
  for (let i = 0; i < tokens.length; i++) {
    if (!["input", "output"].includes(tokens[i].value) || tokens[i + 1]?.value !== ":"
      || tokens[i + 2]?.value !== "[") continue;
    for (i += 3; i < tokens.length && tokens[i].value !== "]"; i++) {
      const name = tokens[i + 2];
      if (tokens[i].value === color && tokens[i].from !== from && tokens[i + 1]?.value === "."
        && name && /^[a-zA-Z_]/.test(name.value)) used.add(name.value);
    }
  }
  const folded = new Set([...used].map((n) => n.toLowerCase()));
  let next = 1;
  while (folded.has("n" + next)) next++;
  const keys = ["n" + next, ...used].map((n) => color + "." + n);
  return names(keys, color + "." + query, from, to);
}

function ownMembers(tokens, position) {
  const found = new Set(["tick", "messages", "random", "randomInt", "send"]);
  let depth = 0;
  for (const [i, token] of tokens.entries()) {
    if (token.value === "{") {
      if (!depth && token.from > position) break;
      depth++;
    } else if (token.value === "}") {
      depth--;
      if (!depth) {
        if (token.to >= position) break;
        found.clear();
        for (const name of ["tick", "messages", "random", "randomInt", "send"]) found.add(name);
      }
    } else if (depth === 1 && /^[a-zA-Z_$]/.test(token.value) && token.value !== "constructor"
      && tokens[i - 1]?.value !== "static" && ["(", "="].includes(tokens[i + 1]?.value)) {
      found.add(token.value);
    } else if (depth > 1 && tokens[i - 2]?.value === "this" && tokens[i - 1].value === "."
      && ["=", "++", "--"].includes(tokens[i + 1]?.value) && /^[a-zA-Z_$]/.test(token.value)) {
      found.add(token.value);
    }
  }
  return found;
}

function eventMenu(state, tokens, prefix, position, to, index, catalog) {
  const path = /([a-zA-Z_$][\w$]*(?:\.[a-zA-Z_$][\w$]*)*)\.([\w$]*)$/.exec(prefix);
  if (!path) return [];
  const [, address, query] = path;
  const from = position - query.length;
  if (address === "this") return names(ownMembers(tokens, position), query, from, to);
  if (address === "this.messages") return names(messageReads, query, from, to);
  if (prefixes.has(address.toLowerCase())) {
    return catalogMenu(catalog, prefixes.get(address.toLowerCase()), query, path.index, to, false);
  }
  if (!index) return [];
  if (/^[rg]\./.test(address)) {
    const registered = index.networks.some((n) => (n.sectionId === null || n.sectionId === state.section.id)
      && n.color + "." + n.name === address);
    return registered ? names(networkOps.keys(), query, from, to) : [];
  }
  const local = state.section.name + "." + address;
  const members = index.members.get(address) ?? index.members.get(local);
  if (members) return names(members, query, from, to);
  const candidates = [...index.members.keys()].filter((name) => name.startsWith(address + "."));
  return names(candidates.map((name) => name.slice(address.length + 1)), query, from, to);
}

// Стек только открытых контейнеров. Для подсказки не требуется закрывать
// недописанный порт или подставлять фиктивное значение в синтаксическое дерево.
function contexts(tokens, position) {
  const stack = [];
  for (const [i, token] of tokens.entries()) {
    if (token.to > position) break;
    const { value } = token;
    const parent = stack.at(-1);
    if (value === "(") {
      const prev = tokens[i - 1]?.value;
      const type = forms.has(prev) ? prev : tokens[i - 2]?.value;
      stack.push({ open: i, type, name: type });
    } else if (value === "[" || value === "{") {
      stack.push({ open: i, name: parent?.field ?? parent?.name });
    } else if ([")", "]", "}"].includes(value)) stack.pop();
    else if (parent && value === ":") parent.field = tokens[i - 1]?.value;
    else if (parent && value === ",") parent.field = undefined;
  }
  return stack;
}

function existing(tokens, open) {
  const fields = new Map();
  let depth = 0;
  for (let i = open + 1; i < tokens.length; ++i) {
    const word = tokens[i].value;
    if (["(", "{", "["].includes(word)) depth++;
    if ([")", "}", "]"].includes(word) && --depth < 0) break;
    if (!depth && word === ":") fields.set(tokens[i - 1].value, tokens[i + 1]?.value);
  }
  return fields;
}

function fieldMenu(text, tokens, frame, form, query, from, to) {
  const fields = existing(tokens, frame.open);
  const allowed = frame.type ? deviceFields(form, fields, fields.get("operation"))
    : nestedFields(frame.name, fields.has("constant")) ?? [];
  const before = tokens.findLast((t) => t.to <= from);
  const separator = before?.value === "," ? " " : ["(", "{"].includes(before?.value) ? "" : ", ";
  const start = before && /^[ \t]*$/.test(text.slice(before.to, from)) ? before.to : from;
  const result = [];
  for (const name of allowed) {
    if (fields.has(name) || !matches(name, query)) continue;
    const array = name === "filters" || form.variants.some(({ fields }) => fields.some((field) =>
      field.name === name && (field.kind.endsWith("[]") || field.kind.endsWith("+"))));
    const insert = separator + name + ": " + (array ? "[]" : "");
    result.push(proposal(name, start, to, insert, insert.length - Number(array)));
  }
  return result;
}

export function completeAt(state, position, catalog, index) {
  const { text, doc } = state;
  const tokens = [];
  for (const token of lex(text)) {
    if (token.from < position && position < token.to && (token.comment || /^["']/.test(token.value))) return [];
    if (!token.comment) tokens.push(token);
  }
  const prefix = text.slice(0, position);
  const to = position + /^\w*/.exec(text.slice(position))[0].length;
  if (doc.kind === "events") return eventMenu(state, tokens, prefix, position, to, index, catalog);
  const query = /\w*$/.exec(prefix)[0];
  const from = position - query.length;
  const stack = contexts(tokens, position);
  const frame = stack.at(-1);
  const form = forms.get(stack[0]?.type);
  const path = /([a-zA-Z_]\w*)\.([\p{L}\d_. -]*)$/u.exec(prefix);
  if (!frame) {
    if (path && /\bconst\s+\w+\s*=\s*$/.test(prefix.slice(0, path.index))) {
      const type = prefixes.get(path[1].toLowerCase());
      return type ? catalogMenu(catalog, type, path[2], path.index, to, false) : [];
    }
    return names([...forms.keys(), "const"], query, from, to);
  }
  if (!form) return [];
  if (path) {
    const [, first, tail] = path;
    if (["input", "output"].includes(frame.name) && /^[rg]$/i.test(first)) {
      return networkMenu(state, tokens, index, first.toLowerCase(), tail, path.index, to);
    }
    const type = prefixes.get(first.toLowerCase());
    if (type && ["signal", "outputSignal"].includes(frame.field)) {
      const each = ["leftOperand", "rightOperand", "whenTrue", "whenFalse"].includes(frame.name)
        || frame.field === "outputSignal";
      return catalogMenu(catalog, type, tail, path.index, to, each);
    }
  }
  if (frame.field === "operation" || frame.field === "compare") {
    const operations = frame.field === "compare" ? Engine.getOperations("decider").value : form.operations;
    return names(operations, query, from, to);
  }
  const previous = tokens.findLast((t) => t.to <= from);
  if (frame.field && !["]", "}"].includes(previous?.value)) {
    if (["signal", "outputSignal"].includes(frame.field)) return names(types.keys(), query, from, to);
    return [];
  }
  if (tokens[frame.open].value === "[") return [];
  return fieldMenu(text, tokens, frame, form, query, from, to);
}
