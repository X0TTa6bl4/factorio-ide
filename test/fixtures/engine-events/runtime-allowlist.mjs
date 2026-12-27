import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));

const ENGINE_PUBLIC = "src/engine/index.js";
const WORKERS_PUBLIC = "src/workers/index.js";

function parseRelativeImports(source) {
  const specifiers = [];
  for (const match of source.matchAll(/\bfrom\s+['"](\.\.?\/[^'"]+)['"]/g)) specifiers.push(match[1]);
  for (const match of source.matchAll(/\bimport\s+['"](\.\.?\/[^'"]+)['"]/g)) specifiers.push(match[1]);
  return specifiers;
}

function resolveRelative(fromRepo, specifier) {
  const absolute = path.resolve(path.dirname(path.join(root, fromRepo)), specifier);
  if (!absolute.startsWith(root)) return null;
  return path.relative(root, absolute).split(path.sep).join("/");
}

function walkPublicEntry(entryRepo) {
  const queue = [entryRepo];
  const seen = new Set();
  const files = [];
  while (queue.length) {
    const repo = queue.shift();
    if (seen.has(repo)) continue;
    seen.add(repo);
    const absolute = path.join(root, repo);
    if (!existsSync(absolute)) continue;
    files.push("/" + repo);
    const source = readFileSync(absolute, "utf8");
    for (const specifier of parseRelativeImports(source)) {
      const next = resolveRelative(repo, specifier);
      if (!next) continue;
      if (next.startsWith("test/fixtures/") || next.startsWith("src/")) queue.push(next);
    }
  }
  return files;
}

function walkFixtureSeeds(seeds) {
  const out = new Set();
  for (const seed of seeds) {
    for (const repoPath of walkPublicEntry(seed)) out.add(repoPath);
  }
  return [...out];
}

export const EVENT_WORKER_SCRIPT = "/src/application/event-worker.js";

export function eventWorkerAllowlist() {
  const out = new Set([
    EVENT_WORKER_SCRIPT,
    ...walkPublicEntry(ENGINE_PUBLIC).filter((path) => path.startsWith("/src/engine/")),
    ...walkPublicEntry(WORKERS_PUBLIC).filter((path) => path.startsWith("/src/workers/")),
  ]);
  if (existsSync(path.join(root, "src/application/event-worker.js"))) out.add(EVENT_WORKER_SCRIPT);
  return [...out];
}

const APP_STATIC = [
  "/data/signal-catalog/2.1.24/base.json",
  "/data/signal-catalog/2.1.24/base-qualities.json",
  "/ew-control.mjs",
  "/test/fixtures/engine-events/event-runtime-app.html",
  "/src/application/event-port.js",
];

const APP_WALK_SEEDS = [
  "test/fixtures/engine-events/event-runtime-client.mjs",
  "test/fixtures/engine-events/event-runtime-runner.mjs",
  "test/fixtures/engine-events/event-runtime-page.mjs",
  "test/fixtures/engine-events/event-runtime-scenarios.mjs",
  "test/fixtures/workers/event-port-port-log.mjs",
];

const MEDIATOR_STATIC = [
  "/test/fixtures/engine-events/event-runtime-mediator.html",
];

export function mediatorRuntimeCore() {
  return [
    ...MEDIATOR_STATIC,
    "/test/fixtures/engine-events/event-runtime-mediator.mjs",
    ...eventWorkerAllowlist(),
  ];
}

export function appRuntimeCore() {
  return [
    ...APP_STATIC,
    ...walkFixtureSeeds(APP_WALK_SEEDS),
    ...walkPublicEntry(WORKERS_PUBLIC),
    ...walkPublicEntry("src/application/event-port.js"),
  ];
}

/** Node: транзитивное замыкание allowlist (дефекты стенда до прогона в браузере). */
export function assertAllowlistImportClosure() {
  const mediator = new Set(mediatorRuntimeCore());
  const allow = new Set([...appRuntimeCore(), ...mediator]);
  const missing = [];
  for (const repoPath of allow) {
    if (!/\.m?js$/.test(repoPath) || repoPath === "/ew-control.mjs") continue;
    const fromRepo = repoPath.slice(1);
    const absolute = path.join(root, fromRepo);
    if (!existsSync(absolute)) {
      if (repoPath === EVENT_WORKER_SCRIPT) continue;
      missing.push("нет файла " + repoPath);
      continue;
    }
    const source = readFileSync(absolute, "utf8");
    for (const specifier of parseRelativeImports(source)) {
      const next = resolveRelative(fromRepo, specifier);
      if (!next) continue;
      const nextPath = "/" + next;
      if (!allow.has(nextPath) || (mediator.has(repoPath) && !mediator.has(nextPath))) missing.push(fromRepo + " -> " + nextPath);
    }
  }
  if (missing.length > 0) {
    throw new Error("RUNTIME_STAND_BROKEN:allowlist — " + missing.join("; "));
  }
}