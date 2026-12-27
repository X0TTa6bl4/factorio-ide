/**
 * Универсальная проверка графа импортов и изолированных контрольных образцов.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

function toRepoPath(root, absolutePath) {
  return path.relative(root, absolutePath).split(path.sep).join("/");
}

function readModuleSource(root, repoPath, overlayFiles) {
  if (overlayFiles?.[repoPath] !== undefined) return overlayFiles[repoPath];
  const absolute = path.join(root, repoPath);
  if (!existsSync(absolute)) return null;
  return readFileSync(absolute, "utf8");
}

// После выражения '/' означает деление. В начале выражения это литерал RegExp.
const expressionPrefixes = new Set([
  "(", "[", "{", "${", ",", ";", ":", "?", "=", "=>", "...",
  "+", "-", "*", "/", "%", "&", "|", "^", "!", "~", "<", ">",
  "return", "throw", "case", "default", "else", "do", "yield", "await",
  "in", "instanceof", "typeof", "delete", "void", "new", "extends",
]);

function canStartRegExp(tokens, pairs, parent) {
  const last = tokens.at(-1);
  if (last === undefined) return true;
  if (last === "of") return tokens[parent - 1] === "for" && tokens.at(-2) !== "(";
  if (last === ")" || last === "}") {
    const open = pairs[tokens.length - 1];
    const before = tokens[open - 1];
    return last === ")"
      ? tokens[open - 2] !== "." && ["if", "for", "while", "with"].includes(before)
      : [undefined, ")", ";", "{", "}", "else", "try", "finally", "do"].includes(before);
  }
  return tokens.at(-2) !== "." && expressionPrefixes.has(last);
}

function literalEnd(source, start, quote) {
  let inClass = false;
  for (let i = start + 1; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "\\") {
      i += source.startsWith("\r\n", i + 1) ? 2 : 1;
      continue;
    }
    if (ch === quote && !inClass) return i + 1;
    if (quote === "`") {
      if (ch === "$" && source[i + 1] === "{") return i + 2;
      continue;
    }
    if (ch === "\r" || ch === "\n") break;
    if (quote === "/") {
      if (ch === "[") inClass = true;
      if (ch === "]") inClass = false;
      if (ch === "\u2028" || ch === "\u2029") break;
    }
  }
  return start + 1;
}

// Комментарии отделяют токены. Скобки в строке, RegExp и тексте шаблона
// не влияют на вложенность, а каждую вставку ${…} читаем как обычный код.
function moduleTokens(source) {
  const trivia = /\s+|\/\/.*|\/\*[\s\S]*?(?:\*\/|$)|^#!.*/y;
  const wordOrSymbol = /(?:[$\u200c\u200d\p{ID_Continue}]|\\u(?:[\da-fA-F]{4}|\{[\da-fA-F]+\}))+|=>|\.\.\.|\+\+|--|[\s\S]/uy;
  const tokens = [];
  const pairs = [];
  const stack = [];
  const keywords = [];
  for (let i = 0; i < source.length;) {
    trivia.lastIndex = i;
    if (trivia.test(source)) {
      i = trivia.lastIndex;
      continue;
    }
    const start = i;
    const ch = source[i];
    let token;
    if (ch === "`" || (ch === "}" && tokens[stack.at(-1)] === "${")) {
      if (ch === "}") stack.pop();
      i = literalEnd(source, start, "`");
      token = source[i - 1] === "{" ? "${" : source.slice(start, i);
    } else if (ch === '"' || ch === "'" || (ch === "/" && canStartRegExp(tokens, pairs, stack.at(-1)))) {
      i = literalEnd(source, start, ch);
      token = source.slice(start, i);
    } else {
      wordOrSymbol.lastIndex = start;
      token = wordOrSymbol.exec(source)[0];
      i = wordOrSymbol.lastIndex;
    }

    if (token === "import" || token === "export") {
      keywords.push({ index: tokens.length, parent: stack.at(-1) });
    } else if (token === "(" || token === "[" || token === "{" || token === "${") {
      stack.push(tokens.length);
    } else if (token === ")" || token === "]" || token === "}") {
      const open = stack.pop();
      pairs[open] = tokens.length;
      pairs[tokens.length] = open;
    }
    tokens.push(token);
  }
  return { tokens, pairs, keywords };
}

function isString(token) {
  return token?.length >= 2 && (token[0] === '"' || token[0] === "'");
}

// Путь берём из строкового значения, не исполняя исходный модуль.
function moduleName(token) {
  const escapes = { n: "\n", r: "\r", f: "\f", t: "\t", v: "\v", b: "\b", 0: "\0" };
  return token.slice(1, -1).replace(
    /\\(u\{[\da-fA-F]+\}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|\r\n|[\s\S])/g,
    (raw, code) => {
      if (/^[\r\n\u2028\u2029]/.test(code)) return "";
      if (code.length === 1) return escapes[code] ?? code;
      const hex = code[1] === "{" ? code.slice(2, -1) : code.slice(1);
      const point = Number.parseInt(hex, 16);
      return point <= 0x10ffff ? String.fromCodePoint(point) : raw;
    },
  );
}

function staticModule(tokens, pairs, index) {
  let i = index + 1;
  if (tokens[index] === "import") {
    if (isString(tokens[i])) return tokens[i];
    if (tokens[i] !== "{" && tokens[i] !== "*") {
      i += 1; // Имя импорта по умолчанию, в том числе from.
      if (tokens[i] === ",") i += 1;
    }
  } else if (tokens[i] !== "{" && tokens[i] !== "*") {
    return;
  }
  if (tokens[i] === "{") {
    i = pairs[i] + 1;
  } else if (tokens[i] === "*") {
    i += tokens[i + 1] === "as" ? 3 : 1;
  }
  if (tokens[i] === "from" && isString(tokens[i + 1])) return tokens[i + 1];
}

function parseSpecifiers(source, from) {
  const result = { static: [], dynamicLiteral: [], dynamicComputed: false };
  if (!source) return result;
  const { tokens, pairs, keywords } = moduleTokens(source);
  const guest = from === "src/application/event-worker.js";
  const allowed = guest ? guestImportIndex(tokens, pairs, keywords) : -1;
  for (const { index: i, parent } of keywords) {
    if (tokens[i - 1] === "." || tokens[i - 1] === "#" || tokens[i + 1] === ".") continue;

    if (tokens[i] === "import" && tokens[i + 1] === "(") {
      const arg = tokens[i + 2];
      if ((isString(arg) || arg?.startsWith("`")) && [")", ","].includes(tokens[i + 3])) {
        result.dynamicLiteral.push(moduleName(arg));
      } else if (tokens[parent] !== "{" || tokens[pairs[i + 1] + 1] !== "{") {
        // Метод с именем import имеет тело сразу за списком параметров.
        if (i !== allowed) {
          result.dynamicComputed = guest ? tokens.slice(i, pairs[i + 1] + 1).join("") : "import(name)";
        }
      }
      continue;
    }

    if (parent !== undefined) continue;
    const token = staticModule(tokens, pairs, i);
    if (token) result.static.push(moduleName(token));
  }
  return result;
}

function resolveSpecifier(fromRepoPath, specifier, root) {
  if (specifier.startsWith("/")) return null;
  if (/^(node:|https?:)/.test(specifier)) return null;
  const baseDir = path.dirname(path.join(root, fromRepoPath));
  const resolved = path.resolve(baseDir, specifier);
  if (!resolved.startsWith(root)) return null;
  return toRepoPath(root, resolved);
}

function layerRole(repoPath) {
  if (repoPath.includes("/widget/")) return "widget";
  if (repoPath.includes("/workspace/")) return "workspace";
  return "other";
}

function walkJsFiles(directory, root, match = () => true) {
  const found = [];
  const absoluteDir = path.isAbsolute(directory) ? directory : path.join(root, directory);
  if (!existsSync(absoluteDir)) return found;
  for (const entry of readdirSync(absoluteDir, { withFileTypes: true })) {
    const absolute = path.join(absoluteDir, entry.name);
    if (entry.isDirectory()) found.push(...walkJsFiles(absolute, root, match));
    else if (entry.isFile() && /\.(mjs|js)$/.test(entry.name)) {
      const repoPath = toRepoPath(root, absolute);
      if (match(repoPath)) found.push(repoPath);
    }
  }
  return found;
}

function buildAdjacency(root, filePaths, overlayFiles, audit) {
  const adjacency = new Map();
  for (const from of filePaths) {
    const source = readModuleSource(root, from, overlayFiles);
    const imports = parseSpecifiers(source, from);
    audit?.(from, imports);
    const edges = [];
    for (const specifier of imports.static) {
      const target = resolveSpecifier(from, specifier, root);
      if (target) edges.push({ target, kind: "static", specifier });
    }
    for (const specifier of imports.dynamicLiteral) {
      const target = resolveSpecifier(from, specifier, root);
      if (target) edges.push({ target, kind: "dynamic-literal", specifier });
    }
    adjacency.set(from, edges);
  }
  return adjacency;
}

function shortestPath(adjacency, start, goal) {
  const queue = [[start]];
  const seen = new Set([start]);
  while (queue.length > 0) {
    const chain = queue.shift();
    const node = chain[chain.length - 1];
    if (node === goal) return chain;
    for (const edge of adjacency.get(node) ?? []) {
      if (seen.has(edge.target)) continue;
      seen.add(edge.target);
      queue.push([...chain, edge.target]);
    }
  }
  return null;
}

const V2_LIBRARY_PREFIXES = {
  catalog: "src/catalog/",
  engine: "src/engine/",
  workers: "src/workers/",
  project: "src/project/",
  analyzer: "src/analyzer/",
};

const analyzerImports = new Set(["src/engine/index.js", "src/catalog/index.js"]);

const applicationEntries = new Map([
  ["src/application/project-worker.js", {
    name: "project-worker",
    imports: new Set(["src/project/index.js", "src/workers/index.js", "src/catalog/index.js"]),
  }],
  ["src/application/simulation-worker.js", {
    name: "simulation",
    imports: new Set([
      "src/workers/index.js", "src/catalog/index.js", "src/engine/index.js", "src/application/event-port.js",
    ]),
    local: "./event-port.js",
  }],
  ["src/application/event-worker.js", {
    name: "event-worker",
    imports: new Set(["src/engine/index.js", "src/workers/index.js"]),
  }],
  ["src/application/event-port.js", {
    name: "event-port",
    imports: new Set(["src/workers/index.js"]),
  }],
]);

function libraryForRepoPath(repoPath) {
  for (const [name, prefix] of Object.entries(V2_LIBRARY_PREFIXES)) {
    if (repoPath.startsWith(prefix)) return name;
  }
  return null;
}

function collectProductFiles(root) {
  const files = [];
  for (const name of ["src", "pages"]) {
    if (existsSync(path.join(root, name))) {
      files.push(...walkJsFiles(name, root));
    }
  }
  return [...new Set(files)].sort((a, b) => a.localeCompare(b, "en"));
}

// У EventWorker единственное исключение — локальная одноразовая загрузка.
// Форма намеренно закрыта. Проверка доверенных байтов остаётся в самом Worker.
const guestLoader = moduleTokens([
  "async function loadGuest(bytes) {",
  'const blob = new Blob([bytes], { type: "text/javascript" });',
  "const url = URL.createObjectURL(blob);",
  "try { return await import(url); } finally { URL.revokeObjectURL(url); }",
  "}",
].join(" ")).tokens;

// Проверяем единичное исключение на тех же токенах, что и остальные импорты.
function guestImportIndex(tokens, pairs, keywords) {
  for (const { index } of keywords) {
    if (tokens[index] !== "export" || tokens[index + 1] !== "{") continue;
    if (tokens.slice(index + 2, pairs[index + 1]).includes("loadGuest")) return -1;
  }
  const start = tokens.findIndex((token, i) => token === guestLoader[0] &&
    !["export", "default"].includes(tokens[i - 1]) &&
    guestLoader.every((expected, offset) => tokens[i + offset] === expected));
  return start < 0 ? -1 : start + guestLoader.indexOf("import");
}

function auditLibraryEdge(from, fromLib, specifier, root, files, violations) {
  const entry = applicationEntries.get(from);
  if (entry) {
    const to = resolveSpecifier(from, specifier, root) ?? specifier;
    if (!(specifier.startsWith("../") || specifier === entry.local) || !entry.imports.has(to)) {
      violations.push({ rule: `${entry.name}-forbidden-import`, edge: { from, to } });
    } else if (!files.includes(to)) {
      violations.push({ rule: `${entry.name}-missing-module`, edge: { from, to } });
    }
    return;
  }
  if (specifier.startsWith("/")) {
    violations.push({
      rule: `${fromLib}-forbidden-absolute`,
      edge: { from, to: specifier },
    });
    return;
  }
  if (/^node:/.test(specifier)) {
    violations.push({
      rule: `${fromLib}-forbidden-node`,
      edge: { from, to: specifier },
    });
    return;
  }
  if (/^https?:/.test(specifier)) {
    violations.push({
      rule: `${fromLib}-forbidden-url`,
      edge: { from, to: specifier },
    });
    return;
  }

  if (fromLib === "workers" && !specifier.startsWith("./") && !specifier.startsWith("../")) {
    violations.push({
      rule: "workers-forbidden-bare",
      edge: { from, to: specifier },
    });
    return;
  }
  const relativeOnly = fromLib === "project" || fromLib === "analyzer";
  if (relativeOnly && !specifier.startsWith("./") && !specifier.startsWith("../")) {
    violations.push({
      rule: `${fromLib}-forbidden-bare`,
      edge: { from, to: specifier },
    });
    return;
  }
  const target = resolveSpecifier(from, specifier, root);
  if (target === null) {
    if (specifier.includes("..")) {
      violations.push({
        rule: `${fromLib}-forbidden-outside-root`,
        edge: { from, to: specifier },
      });
    }
    return;
  }

  if (relativeOnly && !target.startsWith("src/")) {
    violations.push({
      rule: `${fromLib}-forbidden-unknown-root`,
      edge: { from, to: target },
    });
    return;
  }

  const toLib = libraryForRepoPath(target);
  if (toLib === null && (fromLib === "workers" || target.startsWith("src/"))) {
    violations.push({
      rule: `${fromLib}-forbidden-unknown-root`,
      edge: { from, to: target },
    });
    return;
  }
  const publicEntry = fromLib === "analyzer" && analyzerImports.has(target);
  if (toLib !== null && toLib !== fromLib && !publicEntry) {
    violations.push({
      rule: `${fromLib}-forbidden-cross-${toLib}`,
      edge: { from, to: target },
    });
    return;
  }
  if ((toLib === fromLib || publicEntry) && !files.includes(target)) {
    violations.push({
      rule: `${fromLib}-forbidden-missing-module`,
      edge: { from, to: target },
    });
  }
}

function analyzeProductGraph(root, overlayFiles) {
  const files = collectProductFiles(root);
  const violations = [];
  const legacyApplied = [];

  const unknownPolicy = files.filter((file) => !applicationEntries.has(file) && libraryForRepoPath(file) === null);
  if (unknownPolicy.length > 0) {
    return {
      ok: false,
      status: "FAIL",
      reason: `продуктовый граф: политика V2 не определена для модулей ${unknownPolicy.join(", ")}`,
      files,
      violations,
      cycles: [],
      legacyApplied,
    };
  }

  if (files.length === 0) {
    return {
      ok: false,
      status: "FAIL",
      reason: "продуктовый граф: политика V2 не подключена к пустому составу",
      files,
      violations,
      cycles: [],
      legacyApplied,
    };
  }

  const adjacency = buildAdjacency(root, files, overlayFiles, (from, imports) => {
    const fromLib = applicationEntries.get(from)?.name ?? libraryForRepoPath(from);
    if (imports.dynamicComputed) {
      violations.push({
        rule: `${fromLib}-forbidden-dynamic-computed`,
        edge: { from, to: imports.dynamicComputed },
      });
    }
    for (const specifier of [...imports.static, ...imports.dynamicLiteral]) {
      auditLibraryEdge(from, fromLib, specifier, root, files, violations);
    }
  });

  const cycles = [];
  const cycle = findCycle(adjacency, files);
  if (cycle) {
    cycles.push(cycle);
    violations.push({
      rule: "no-import-cycle",
      edge: { from: cycle[0], to: cycle[1] },
      chain: cycle,
    });
  }

  const ok = violations.length === 0;
  return {
    ok,
    status: ok ? "PASS" : "FAIL",
    reason: ok ? undefined : "нарушены границы импорта V2",
    files,
    violations,
    cycles,
    legacyApplied,
  };
}

function findCycle(adjacency, files) {
  const visiting = new Set();
  const visited = new Set();
  const stack = [];

  function dfs(node) {
    visiting.add(node);
    stack.push(node);
    for (const edge of adjacency.get(node) ?? []) {
      const next = edge.target;
      if (!files.includes(next)) continue;
      if (visiting.has(next)) {
        const start = stack.indexOf(next);
        return [...stack.slice(start), next];
      }
      if (!visited.has(next)) {
        const cycle = dfs(next);
        if (cycle) return cycle;
      }
    }
    stack.pop();
    visiting.delete(node);
    visited.add(node);
    return null;
  }

  for (const file of files) {
    const cycle = dfs(file);
    if (cycle) return cycle;
  }
  return null;
}

function analyzeSampleGraph(root, sampleAbsolute, overlayFiles) {
  const files = walkJsFiles(sampleAbsolute, root);
  const adjacency = buildAdjacency(root, files, overlayFiles);
  const violations = [];
  const workspaceFiles = files.filter((file) => layerRole(file) === "workspace");

  for (const from of files) {
    if (layerRole(from) !== "widget") continue;
    for (const workspaceTarget of workspaceFiles) {
      const chain = shortestPath(adjacency, from, workspaceTarget);
      if (!chain) continue;

      const firstHop = (adjacency.get(from) ?? []).find((edge) => edge.target === chain[1]);
      if (firstHop?.kind === "dynamic-literal" && chain.length === 2) {
        violations.push({
          rule: "widget-no-workspace-dynamic",
          edge: { from, specifier: firstHop.specifier },
          chain,
        });
        continue;
      }

      violations.push({
        rule: "widget-no-workspace",
        edge: { from, to: workspaceTarget },
        chain,
      });
    }
  }

  const cycles = [];
  const cycle = findCycle(adjacency, files);
  if (cycle) {
    cycles.push(cycle);
    violations.push({
      rule: "no-import-cycle",
      edge: { from: cycle[0], to: cycle[1] },
      chain: cycle,
    });
  }

  return {
    ok: violations.length === 0,
    violations,
    cycles,
    legacyApplied: [],
  };
}

export function analyzeImportGraph(options = {}) {
  const root = options.root ?? process.cwd();
  const overlayFiles = options.overlayFiles ?? {};

  if (options.sample) {
    const sampleAbsolute = path.isAbsolute(options.sample)
      ? options.sample
      : path.join(root, options.sample);
    return analyzeSampleGraph(root, sampleAbsolute, overlayFiles);
  }

  if (options.scope === "pilot") {
    return {
      ok: false,
      status: "FAIL",
      reason: "режим pilot снят и больше не поддерживается",
      violations: [],
      cycles: [],
      legacyApplied: [],
    };
  }

  const productRoots = ["src", "pages"].filter((name) => existsSync(path.join(root, name)));
  if (productRoots.length === 0) {
    return {
      ok: false,
      status: "NOT_APPLICABLE",
      reason: "продуктовый архитектурный граф отсутствует",
      violations: [],
      cycles: [],
      legacyApplied: [],
    };
  }

  return analyzeProductGraph(root, overlayFiles);
}

export async function verifyIsolatedPublicEntries(options) {
  const root = options.root ?? process.cwd();
  const entries = options.entries ?? [];
  const loaded = [];
  const errors = [];

  for (const entry of entries) {
    try {
      const href = pathToFileURL(path.join(root, entry)).href;
      await import(href);
      loaded.push(entry);
    } catch (error) {
      errors.push(`${entry}: ${error?.message ?? error}`);
    }
  }

  return {
    ok: errors.length === 0,
    loaded,
    errors,
  };
}
