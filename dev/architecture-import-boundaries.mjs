/**
 * Исполняемая проверка графа импортов пилота (0023/0003/0100).
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const PILOT_JS_ENTRIES = [
  "pages/configure/page.js",
  "pages/configure/network-panel.js",
  "pages/configure/editor-markup.js",
  "pages/configure/project-tree.js",
];

const POLICY = {
  publicEntries: [
    "pages/configure/page.js",
    "pages/configure/network-panel.js",
    "pages/configure/editor-markup.js",
    "pages/configure/project-tree.js",
    "index.html",
    "pages/configure/index.html",
  ],
  legacyExceptions: [
    {
      from: "ui/scripts/docs.js",
      to: "pages/settings-screen.js",
      owner: "docs-settings-bridge",
      removal:
        "после выноса parseSettingsHash в общий контракт без импорта UI из pages (второй потребитель или отдельный пакет настроек)",
    },
  ],
  computedDynamicImports: [
    {
      file: "pages/configure/page.js",
      note: "динамический доступ к движку через new URL и import() вне статического литерала",
    },
  ],
};

export function loadPilotImportPolicy() {
  return {
    publicEntries: [...POLICY.publicEntries],
    legacyExceptions: POLICY.legacyExceptions.map((item) => ({ ...item })),
    computedDynamicImports: POLICY.computedDynamicImports.map((item) => ({ ...item })),
  };
}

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
    /\bexport\s+(?:\*|\{[^}]*\})\s+from\s+['"]([^'"]+)['"]/g,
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

function isLegacyEdge(from, to, legacyExceptions) {
  return legacyExceptions.some((item) => item.from === from && item.to === to);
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

function collectPilotFiles(root, overlayFiles) {
  const files = new Set();
  for (const entry of PILOT_JS_ENTRIES) files.add(entry);
  files.add("ui/scripts/docs.js");

  const queue = [...files];
  while (queue.length > 0) {
    const from = queue.pop();
    const source = readModuleSource(root, from, overlayFiles);
    const { static: staticSpecifiers } = parseSpecifiers(source);
    for (const specifier of staticSpecifiers) {
      const target = resolveSpecifier(from, specifier, root);
      if (!target || !target.endsWith(".js") && !target.endsWith(".mjs")) continue;
      if (!existsSync(path.join(root, target)) && overlayFiles?.[target] === undefined) continue;
      if (files.has(target)) continue;
      if (target.startsWith("pages/configure/") || target.startsWith("src/") || target.startsWith("pages/") || target.startsWith("ui/")) {
        files.add(target);
        queue.push(target);
      }
    }
  }
  return [...files];
}

function analyzePilotGraph(root, overlayFiles) {
  const legacyExceptions = POLICY.legacyExceptions;
  const filePaths = collectPilotFiles(root, overlayFiles);
  const adjacency = buildAdjacency(root, filePaths, overlayFiles);
  const violations = [];
  const legacyApplied = [];

  for (const from of filePaths) {
    for (const edge of adjacency.get(from) ?? []) {
      const to = edge.target;
      if (isLegacyEdge(from, to, legacyExceptions)) {
        legacyApplied.push({ from, to });
        continue;
      }
      if (from.startsWith("ui/scripts/") && to.startsWith("pages/configure/")) {
        violations.push({
          rule: "ui-script-no-configure-page",
          edge: { from, to },
          chain: [from, to],
        });
      }
    }
  }

  return {
    ok: violations.length === 0,
    violations,
    cycles: [],
    legacyApplied,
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
    return analyzePilotGraph(root, overlayFiles);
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

  return {
    ok: false,
    status: "FAIL",
    reason: "продуктовый граф появился, но политика V2 ещё не подключена",
    violations: [],
    cycles: [],
    legacyApplied: [],
  };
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