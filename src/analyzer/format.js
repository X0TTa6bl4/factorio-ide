import { list, record } from "./snapshot.js";
import { parse } from "./syntax.js";
import { lex, parseEvents } from "./event-syntax.js";
import { deviceFields, forms } from "./devices.js";
import { types } from "./values.js";

export function validSettings(settings) {
  if (!record(settings, ["formats"])) return false;
  const { formats } = settings;
  if (!formats || typeof formats !== "object" || !record(formats, Object.keys(formats))) return false;
  for (const [type, rule] of Object.entries(formats)) {
    const form = forms.get(type);
    if (!form) return false;
    if (record(rule, ["mode"]) && ["fields", "line"].includes(rule.mode)) continue;
    if (!record(rule, ["mode", "breaks"]) || rule.mode !== "custom" || !list(rule.breaks)) return false;
    const allowed = deviceFields(form, new Set());
    for (const field of rule.breaks) if (!allowed.delete(field)) return false;
  }
  return true;
}

// Привязываем переносы и канонические замены к узлам разбора. Прочие токены,
// в том числе исходное написание строк и комментариев, копируются как есть.
function configuration(text, settings, catalog) {
  const lines = new Map();
  const replacements = new Map();
  const omitted = new Map();

  function visit(node, field) {
    if (node.kind === "record") {
      for (const { key, value } of node.items) visit(value, key.value);
    } else if (node.kind === "array") {
      if (field === "source" && node.items.length === 2) {
        const [a, b] = node.items;
        if (a.kind === "identifier" && b.kind === "identifier" && a.value === "g" && b.value === "r") {
          replacements.set(a.from, "r");
          replacements.set(b.from, "g");
        }
      }
      for (const item of node.items) visit(item);
    } else if (node.kind === "path" && node.parts.length === 3 && node.parts[2].value === "normal") {
      const [prefix, key] = node.parts;
      const type = types.get(prefix.value);
      const entry = type && catalog.getByKey(type, key.value).value;
      if (entry && catalog.validateSignal({ type, name: entry.name, quality: "normal" }).ok
        && !text.slice(key.to, node.to).includes("/")) omitted.set(key.to, node.to);
    }
  }

  for (const { type, value } of parse(text)) {
    lines.set(type.from, 0);
    visit(value);
    if (type.value === "const") continue;
    const rule = settings.formats[type.value] ?? { mode: "fields" };
    for (const { key } of value.items) {
      if (rule.mode === "fields" || rule.breaks?.includes(key.value)) lines.set(key.from, 1);
    }
    if (rule.mode === "fields" && value.items.length) lines.set(value.to - 1, 0);
  }

  let output = "";
  let prev = "";
  let skip = 0;
  for (const token of lex(text)) {
    if (token.from < skip) continue;
    const word = replacements.get(token.from) ?? token.value;
    skip = omitted.get(token.to) ?? 0;
    const indent = lines.get(token.from);
    if (output) {
      if (indent !== undefined || prev.startsWith("//") || token.comment && token.newline) {
        output += "\n" + "\t".repeat(indent ?? 0);
      } else if (!["(", ")", "]", ",", ".", ":"].includes(word)
        && !["(", "[", ".", "-"].includes(prev) && !(word === "}" && prev === "{")) output += " ";
    }
    output += word;
    prev = word;
  }
  return output;
}

function events(text) {
  parseEvents(text);
  let output = "";
  let depth = 0;
  let prev = "";
  let parentheses = 0;
  for (const token of lex(text)) {
    const word = token.value;
    if (word === "}") depth--;
    if (word === ")") parentheses--;
    if (output) {
      // Не склеиваем строки JS, в частности return и следующее выражение.
      const newline = token.newline || prev.startsWith("//") || prev === "{" && word !== "}"
        || word === "}" && prev !== "{" || prev === ";" && !parentheses && !token.comment
        || prev === "}" && !["else", "while", ";", ",", ")", "]", "."].includes(word) && !token.comment;
      if (newline) output += "\n" + "\t".repeat(depth);
      else if (![".", ")", "]", ",", ";", ":"].includes(word)
        && ![".", "(", "[", "!", "~"].includes(prev)
        && !(word === "}" && prev === "{")
        && !(word === "(" && /^[\w$]+$/.test(prev) && !["if", "switch", "while", "for", "return"].includes(prev))
        && !(["++", "--", "["].includes(word) && /^[\w$]+$/.test(prev))) output += " ";
    }
    output += word;
    if (word === "{") depth++;
    if (word === "(") parentheses++;
    prev = word;
  }
  return output;
}

export function formatDocument(text, kind, settings, catalog) {
  const insert = kind === "events" ? events(text) : configuration(text, settings, catalog);
  return text === insert ? [] : [{ from: 0, to: text.length, insert }];
}
