#!/usr/bin/env node
/** Статический discovery для baseline 0023/0001 (артефакт media/, не входит в test:full). */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.BASELINE_ROOT
  ? path.resolve(process.env.BASELINE_ROOT)
  : path.resolve(here, "../../../../..");
const outDir = process.env.BASELINE_MEDIA_OUT ?? here;

function walkTests(directory) {
  const result = [];
  for (const entry of readdirSync(path.join(root, directory), { withFileTypes: true })) {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...walkTests(relative));
    else if (entry.name.endsWith(".test.mjs")) result.push(relative);
  }
  return result.sort();
}

/** Первый строковый аргумент test( / test.skip( / test.todo( с учётом экранирования и «(» в тексте. */
function parseFirstStringLiteral(source, openParenIndex) {
  let index = openParenIndex + 1;
  while (index < source.length && /\s/.test(source[index])) index += 1;
  const quote = source[index];
  if (quote !== '"' && quote !== "'" && quote !== "`") return null;
  index += 1;
  let title = "";
  if (quote === "`") {
    while (index < source.length) {
      if (source[index] === "\\") {
        title += source[index + 1] ?? "";
        index += 2;
        continue;
      }
      if (source[index] === "`") {
        return { title, parameterized: title.includes("${") || /\$\{/.test(source.slice(openParenIndex, index)) };
      }
      title += source[index];
      index += 1;
    }
    return null;
  }
  while (index < source.length) {
    if (source[index] === "\\") {
      title += source[index + 1] ?? "";
      index += 2;
      continue;
    }
    if (source[index] === quote) return { title, parameterized: false };
    title += source[index];
    index += 1;
  }
  return null;
}

function extractCases(source) {
  const cases = [];
  const parameterizedLoops = /for\s*\([^)]*\)\s*\{[\s\S]*?\btest\s*\(/m.test(source);
  const callPattern = /\btest\.(?:skip|todo)\s*\(|\btest\s*\(/g;
  let match;
  while ((match = callPattern.exec(source)) !== null) {
    const at = match.index;
    const line = source.slice(0, at).split("\n").length;
    const skip = /\btest\.skip\s*\(/.test(match[0]);
    const todo = /\btest\.todo\s*\(/.test(match[0]);
    const openParen = source.indexOf("(", at);
    const parsed = parseFirstStringLiteral(source, openParen);
    if (!parsed?.title) continue;
    const window = source.slice(at, Math.min(source.length, at + 800));
    const timeout = window.match(/timeout:\s*(\d+)/)?.[1] ?? null;
    cases.push({
      title: parsed.title,
      line,
      skip: skip || /\bskip:\s*true\b/.test(window),
      todo: todo || /\btodo:\s*true\b/.test(window),
      parameterized: parsed.parameterized,
      timeoutMs: timeout ? Number(timeout) : null,
    });
  }
  return { cases, parameterizedLoops };
}

function scanFile(relative) {
  const absolute = path.join(root, relative);
  const source = readFileSync(absolute, "utf8");
  const level = relative.startsWith("test/unit/") ? "unit" : "browser";
  const { cases, parameterizedLoops } = extractCases(source);
  const selectors = [...source.matchAll(/#live-signals|__topologyPlanner|data-network|fl-network-block|fl-network-panel/g)].map((m) => m[0]);
  const uniqueSelectors = [...new Set(selectors)].sort();
  const hooks = {
    playwrightPreload: level === "browser" && /playwright-test-setup|fastAnalysisInitScript|withFastAnalysis/.test(source),
    fastAnalysisLocal: /fastAnalysisInitScript/.test(source),
    chromiumLaunch: /chromium\.launch/.test(source),
    startServer: /startServer\(/.test(source),
    topologyPlanner: /__topologyPlanner/.test(source),
  };
  return {
    file: relative,
    level,
    environment: level === "unit" ? "node" : "playwright-chromium",
    cases,
    parameterizedLoops,
    selectorMarkers: uniqueSelectors,
    hooks,
    bytes: source.length,
  };
}

const unitFiles = walkTests("test/unit");
const browserFiles = walkTests("test/browser");
const entries = [...unitFiles, ...browserFiles].map(scanFile);

const performanceStands = [
  "test/browser/performance/editor-timing/run-editor-timing.mjs",
  "test/browser/performance/editor-timing/paired-project-input-timing.mjs",
  "test/browser/performance/editor-timing/topology-debounce-timing.mjs",
  "test/browser/performance/editor-timing/incremental-project-timing.mjs",
  "test/browser/performance/editor-timing/revision-schema-perform.mjs",
  "test/browser/performance/editor-timing/smoke.test.mjs",
].map((file) => ({ file, inTestFull: file.endsWith(".test.mjs"), route: file.includes("run-editor") ? "test:editor-timing" : "manual docker node" }));

const legacyOutsidePilot = [
  { file: "ui/tests/check.mjs", owner: "0008", route: "отдельный Docker каталог", cases: ["каталог: структура, axe, модуль"] },
  { file: "test/browser/display-settings.test.mjs", owner: "0020 UI", route: "test:full", cases: ["discovery в registry"] },
  { file: "test/browser/mobile-keyboard-layout.test.mjs", owner: "0020 UI", route: "test:full", cases: ["discovery в registry"] },
  { file: "test/browser/drive-project-open.test.mjs", owner: "0018 Drive", route: "test:full", cases: ["discovery в registry"] },
  { file: "test/browser/editor-entry.test.mjs", owner: "страницы вне панели", route: "test:full", cases: ["discovery в registry"] },
  { file: "test/browser/event-page.test.mjs", owner: "страницы вне панели", route: "test:full", cases: ["discovery в registry"] },
];

const payload = {
  kind: "file-discovery",
  capturedAt: new Date().toISOString(),
  baselineRoot: root,
  head: process.env.BASELINE_GIT_HEAD
    ?? (() => {
      try {
        return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
      } catch {
        return "unknown";
      }
    })(),
  discovery: {
    unitFiles: unitFiles.length,
    browserFiles: browserFiles.length,
    totalFiles: entries.length,
    totalCases: entries.reduce((sum, entry) => sum + entry.cases.length, 0),
    skippedCases: entries.reduce((sum, entry) => sum + entry.cases.filter((row) => row.skip).length, 0),
    todoCases: entries.reduce((sum, entry) => sum + entry.cases.filter((row) => row.todo).length, 0),
    parameterizedTemplates: entries.reduce((sum, entry) => sum + entry.cases.filter((row) => row.parameterized).length, 0),
    filesWithParameterizingLoops: entries.filter((entry) => entry.parameterizedLoops).map((entry) => entry.file),
  },
  performanceStands,
  legacyOutsidePilot,
  runner: {
    unit: "node --test --test-reporter=spec (dev/commands.mjs test)",
    full: "c8 + node --import=./test/browser/playwright-test-setup.mjs --test --test-concurrency=1",
    targeted: "node --import=./test/browser/playwright-test-setup.mjs --test --test-concurrency=1 + explicit file list",
    preloadFlags: ["__configAnalysisNoWorker=true", "__topologyDebounceMs=0", "viewport 768x1024 default context"],
  },
  files: entries,
};

const outName = process.env.BASELINE_REGISTRY_NAME ?? "discovery-registry.json";
const outPath = path.join(outDir, outName);
writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`);
console.log(`discovery-registry.json: ${entries.length} files, ${payload.discovery.totalCases} cases`);