import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { eventWorkerAllowlist, mediatorRuntimeCore } from "./runtime-allowlist.mjs";

const root = path.resolve(fileURLToPath(new URL("../../../", import.meta.url)));

function importSpecifiers(source) {
  return Array.from(source.matchAll(/\b(?:from\s+|import\s+|import\(\s*)['"]([^'"]+)['"]/g),
    ([, specifier]) => specifier);
}

function resolveRelative(fromRepo, specifier) {
  const absolute = path.resolve(path.dirname(path.join(root, fromRepo)), specifier);
  if (absolute !== root && !absolute.startsWith(root + path.sep)) return null;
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
    for (const specifier of importSpecifiers(source)) {
      if (!specifier.startsWith("./") && !specifier.startsWith("../")) continue;
      const next = resolveRelative(repo, specifier);
      if (!next) continue;
      if (next.startsWith("test/fixtures/") || next.startsWith("src/") || next.startsWith("data/")) {
        queue.push(next);
      }
    }
  }
  return files;
}

const TURNS_APP_STATIC = [
  "/test/fixtures/engine-events/event-turns-app.html",
  "/data/signal-catalog/2.1.24/base.json",
  "/data/signal-catalog/2.1.24/base-qualities.json",
  "/data/signal-catalog/2.1.24/space-age.json",
  "/data/signal-catalog/2.1.24/space-age-qualities.json",
  "/src/application/simulation-worker.js",
  "/src/application/event-port.js",
];

/** Только модули, загружаемые в браузере (без Node-only цепочек). */
const TURNS_BROWSER_WALK_SEEDS = [
  "test/fixtures/engine-events/event-turns-client.mjs",
  "test/fixtures/engine-events/faults-port.mjs",
  "test/fixtures/engine-events/event-turns-runner.mjs",
  "test/fixtures/engine-events/event-turns-host.mjs",
  "test/fixtures/engine-events/event-turns-analysis-role.mjs",
  "test/fixtures/engine-events/event-turns-worker-control.mjs",
  "src/application/simulation-worker.js",
];

export function turnsAppAllowlist() {
  const walked = new Set();
  for (const seed of TURNS_BROWSER_WALK_SEEDS) {
    for (const file of walkPublicEntry(seed)) walked.add(file);
  }
  for (const file of walkPublicEntry("src/catalog/index.js")) walked.add(file);
  for (const file of walkPublicEntry("src/engine/index.js")) walked.add(file);
  for (const file of walkPublicEntry("src/application/event-port.js")) walked.add(file);
  return [...new Set([...TURNS_APP_STATIC, ...walked])];
}

export function turnsMediatorAllowlist() {
  return mediatorRuntimeCore();
}

function auditOriginImports(membership, allowed, peer, originLabel, missing) {
  for (const repoPath of membership) {
    if (!/\.m?js$/.test(repoPath)) continue;
    const fromRepo = repoPath.slice(1);
    const absolute = path.join(root, fromRepo);
    if (!existsSync(absolute)) {
      if (repoPath === "/src/application/event-worker.js") continue;
      missing.push(originLabel + " нет файла " + repoPath);
      continue;
    }
    const source = readFileSync(absolute, "utf8");
    for (const specifier of importSpecifiers(source)) {
      if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
        missing.push(fromRepo + " -> " + specifier + " (недопустимый импорт " + originLabel + ")");
        continue;
      }
      const next = resolveRelative(fromRepo, specifier);
      if (!next) {
        missing.push(fromRepo + " -> " + specifier + " (вне корня)");
        continue;
      }
      const nextPath = "/" + next;
      if (allowed.has(nextPath)) continue;
      if (peer.has(nextPath)) {
        missing.push(fromRepo + " -> " + nextPath + " (только " +
          (originLabel === "app" ? "mediator" : "app") + ", не " + originLabel + ")");
      } else {
        missing.push(fromRepo + " -> " + nextPath + " (вне allowlist " + originLabel + ")");
      }
    }
  }
}

export function assertTurnsAllowlistClosure() {
  const app = new Set(turnsAppAllowlist());
  const med = new Set(turnsMediatorAllowlist());
  const missing = [];
  auditOriginImports(app, app, med, "app", missing);
  auditOriginImports(med, med, app, "mediator", missing);
  if (missing.length) throw new Error("TURNS_STAND_BROKEN:allowlist — " + missing.join("; "));
}

export function mediatorEventWorkerFiles() {
  return eventWorkerAllowlist();
}
