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

function parseSpecifiers(source) {
  if (!source) return { static: [], dynamicLiteral: [] };
  const staticSpecifiers = [];
  const dynamicLiteral = [];

  const staticPatterns = [
    /\bimport\s+(?:[^'";]+?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bexport\s+(?:\*(?:\s+as\s+(?:[^\s'";]+|"[^"]+"|'[^']+'))?|\{[^}]*\})\s+from\s+['"]([^'"]+)['"]/g,
  ];
  for (const pattern of staticPatterns) {
    for (const match of source.matchAll(pattern)) staticSpecifiers.push(match[1]);
  }

  for (const match of source.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    dynamicLiteral.push(match[1]);
  }

  return { static: staticSpecifiers, dynamicLiteral };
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

function buildAdjacency(root, filePaths, overlayFiles) {
  const adjacency = new Map();
  for (const from of filePaths) {
    const source = readModuleSource(root, from, overlayFiles);
    const { static: staticSpecifiers, dynamicLiteral } = parseSpecifiers(source);
    const edges = [];
    for (const specifier of staticSpecifiers) {
      const target = resolveSpecifier(from, specifier, root);
      if (target) edges.push({ target, kind: "static", specifier });
    }
    for (const specifier of dynamicLiteral) {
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
};

const applicationEntries = new Map([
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
const guestLoader = [
  "async function loadGuest(bytes) {",
  'const blob = new Blob([bytes], { type: "text/javascript" });',
  "const url = URL.createObjectURL(blob);",
  "try { return await import(url); } finally { URL.revokeObjectURL(url); }",
  "}",
].join(" ");

function auditGuestLoader(source, from, violations) {
  const code = source.replace(/\s+/g, " ");
  const start = code.indexOf(guestLoader);
  const local = start >= 0 && !/\bexport\s+(?:default\s+)?$/.test(code.slice(0, start)) &&
    !/\bexport\s*\{[^}]*\bloadGuest\b/.test(code);
  const rest = local ? code.replace(guestLoader, "") : code;
  // Удаляем только один разрешённый блок. Литералы проходят обычную проверку рёбер.
  const opening = /\bimport(?:\s|\/\*.*?\*\/)*\(/g;
  for (const match of rest.matchAll(opening)) {
    if (/^import\s*\(\s*['"][^'"]+['"]\s*\)/.test(rest.slice(match.index))) continue;
    let end = match.index + match[0].length;
    for (let depth = 1; depth && end < rest.length; end++) {
      if (rest[end] === "(") depth++;
      if (rest[end] === ")") depth--;
    }
    violations.push({
      rule: "event-worker-forbidden-dynamic-computed",
      edge: { from, to: rest.slice(match.index, end) },
    });
  }
}

function detectComputedDynamicImports(source, from, fromLib, violations) {
  if (!source || !fromLib) return;
  if (fromLib === "event-worker") return auditGuestLoader(source, from, violations);
  const pattern = /\bimport\s*\(\s*(?!['"])/g;
  if (pattern.test(source)) {
    violations.push({
      rule: `${fromLib}-forbidden-dynamic-computed`,
      edge: { from, to: "import(name)" },
    });
  }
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
  if (fromLib === "project" && !specifier.startsWith("./") && !specifier.startsWith("../")) {
    violations.push({
      rule: "project-forbidden-bare",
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

  if (fromLib === "project" && !target.startsWith("src/")) {
    violations.push({
      rule: "project-forbidden-unknown-root",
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
  if (toLib !== null && toLib !== fromLib) {
    violations.push({
      rule: `${fromLib}-forbidden-cross-${toLib}`,
      edge: { from, to: target },
    });
    return;
  }
  if (toLib === fromLib && !files.includes(target)) {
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

  for (const from of files) {
    const fromLib = applicationEntries.get(from)?.name ?? libraryForRepoPath(from);
    const source = readModuleSource(root, from, overlayFiles);
    const { static: staticSpecifiers, dynamicLiteral } = parseSpecifiers(source);
    detectComputedDynamicImports(source, from, fromLib, violations);
    for (const specifier of [...staticSpecifiers, ...dynamicLiteral]) {
      auditLibraryEdge(from, fromLib, specifier, root, files, violations);
    }
  }

  const adjacency = buildAdjacency(root, files, overlayFiles);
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