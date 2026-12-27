import { ConfigurationError, parse } from "./syntax.js";
import { lex, parseEvents } from "./event-syntax.js";
import { messages, prepareSection } from "./configuration.js";
import { forms } from "./devices.js";

const keywords = new Set([
  "const", "let", "abstract", "static", "public", "extends", "constructor", "this", "super",
  "if", "else", "switch", "case", "default", "break", "continue", "for", "of", "while", "do",
  "return", "true", "false", "undefined", "null",
]);

function classify({ value, comment }) {
  if (comment) return "comment";
  if (/^["']/.test(value)) return "string";
  if (/^(?:\d|\.\d)/.test(value)) return "number";
  if (keywords.has(value)) return "keyword";
  if (forms.has(value)) return "device";
  return /^[a-zA-Z_$]/.test(value) ? "identifier" : "punctuation";
}

export function highlightRange(text, { from, to }) {
  const rows = [];
  if (from === to) return rows;
  for (const token of lex(text, to)) {
    if (token.to <= from) continue;
    const range = { from: Math.max(from, token.from), to: Math.min(to, token.to) };
    rows.push({ range, token: classify(token) });
  }
  return rows;
}

// Только статические проверки открытого документа. Межраздельные ссылки
// и общая регистрация сетей требуют подтверждённого проекта.
export function validateDocument({ text, section, doc }, catalog) {
  const diagnostics = [];
  function report(code, source, level = "error") {
    diagnostics.push({ level, code, source, message: messages[code] ?? code });
  }
  try {
    if (doc.kind === "configuration") {
      const warnings = [];
      prepareSection({ ...section, configuration: text }, doc, parse(text), catalog, {
        symbols: [], rows: [], locations: new Map(), report, warnings,
      });
      for (const warn of warnings) warn();
    } else {
      const names = new Set();
      for (const cls of parseEvents(text)) {
        const members = new Set();
        for (const [set, id] of [[names, cls.id], ...cls.members.map((m) => [members, m.key])]) {
          const name = id.value.toLowerCase();
          if (set.has(name)) report("duplicate-name", { ...doc, from: id.from, to: id.to });
          set.add(name);
        }
      }
    }
  } catch (error) {
    if (!(error instanceof ConfigurationError)) throw error;
    const { from, to } = error.token;
    report(error.message, { ...doc, from, to });
  }
  return diagnostics.sort((a, b) => a.source.from - b.source.from || a.source.to - b.source.to);
}
