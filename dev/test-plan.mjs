/**
 * Плановый прогон node:test: обнаружение без тела, исполнение по назначению, JSONL-события.
 */

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LEVEL_ORDER = ["unit", "module", "contract", "integration", "browser"];
const PROFILE_EXEC = {
  unit: [],
  module: [],
  contract: [],
  integration: [],
  browser: ["--import=./test/browser/playwright-test-setup.mjs"],
};

function posix(p) {
  return String(p ?? "").split(path.sep).join("/");
}

function parseArgs(argv) {
  const out = { command: argv[0], plan: null, events: null, results: null, roots: [] };
  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--plan") {
      out.plan = argv[++i];
    } else if (token === "--events") {
      out.events = argv[++i];
    } else if (token === "--results") {
      out.results = argv[++i];
    } else if (token === "--root") {
      out.roots.push(argv[++i]);
    }
  }
  return out;
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function caseKey(entry) {
  return [
    posix(entry.path),
    entry.fullName,
    entry.id,
    entry.variant ?? "default",
    entry.profile,
    entry.repeat ?? 1,
  ].join("\0");
}

function workspaceRoot() {
  return process.cwd();
}

function discoverInFile(relPath, cwd = workspaceRoot()) {
  const absolute = path.join(cwd, relPath);
  if (!existsSync(absolute)) return [];
  const text = readFileSync(absolute, "utf8");
  const timeoutMatch = text.match(/plan-timeout:\s*(\d+)/);
  const declaredTimeout = timeoutMatch ? Number(timeoutMatch[1]) : null;
  const cases = [];
  const re = /test\s*\(\s*(['"`])([^'"`]+)\1/g;
  for (const match of text.matchAll(re)) {
    const fullName = match[2];
    const idMatch = fullName.match(/\[([^\]]+)\]/);
    const id = idMatch ? idMatch[1] : fullName;
    const level = relPath.includes("/browser/")
      ? "browser"
      : relPath.includes("/integration/")
        ? "integration"
        : relPath.includes("/contract/")
          ? "contract"
          : relPath.includes("/module/")
            ? "module"
            : "unit";
    cases.push({
      path: posix(relPath),
      fullName,
      id,
      variant: "default",
      profile: level,
      repeat: 1,
      level,
      timeout: declaredTimeout ?? (level === "browser" ? 60 : 30),
    });
  }
  return cases;
}

function walkDir(relDir, found, cwd = workspaceRoot()) {
  const absolute = path.join(cwd, relDir);
  if (!existsSync(absolute)) return;
  let stat;
  try {
    stat = statSync(absolute);
  } catch {
    return;
  }
  if (!stat.isDirectory()) return;
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const rel = posix(path.join(relDir, entry.name));
    if (entry.isDirectory()) walkDir(rel, found, cwd);
    else if (entry.name.endsWith(".test.mjs")) found.push(...discoverInFile(rel, cwd));
  }
}

export function discoverCases(roots, cwd = workspaceRoot()) {
  const found = [];
  for (const dir of roots) walkDir(dir, found, cwd);
  return found;
}

let clockAnchor = Date.now();
let clockFrozen = null;

function clockMs() {
  const raw = process.env.F_LOGIC_PLAN_CLOCK_MS;
  if (raw == null || raw === "") return Date.now();
  const base = Number(process.env.F_LOGIC_PLAN_CLOCK_BASE_MS ?? "0");
  const frozen = base + Number(raw);
  if (clockFrozen == null) clockFrozen = frozen;
  return clockFrozen;
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function emitEvent(sink, event) {
  const line = `${JSON.stringify(event)}\n`;
  sink.write(line);
  if (process.env.F_LOGIC_PLAN_PROGRESS === "1") {
    process.stderr.write(line);
  }
}

function execArgvFor(caseEntry) {
  const profile = caseEntry.profile ?? caseEntry.level;
  const rel = posix(caseEntry.path);
  if (profile === "browser" && rel.includes("workflow-plan-stand/")) {
    return [];
  }
  return PROFILE_EXEC[profile] ?? [];
}

async function runOneCase(caseEntry, { execArgv, timeoutSec, cwd = workspaceRoot() }) {
  const argv = execArgv?.length ? execArgv : execArgvFor(caseEntry);
  const pattern = `^${caseEntry.fullName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`;
  const args = [
    ...argv,
    "--test",
    "--test-reporter=tap",
    "--test-concurrency=1",
    path.join(cwd, caseEntry.path),
    "--test-name-pattern",
    pattern,
  ];
  const started = clockMs();
  const child = spawn(process.execPath, args, {
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
    env: process.env,
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  let timedOut = false;
  const limitMs = Math.max(1, timeoutSec) * 1000;
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill("SIGTERM");
  }, limitMs);
  const code = await new Promise((resolve) => {
    child.on("error", () => resolve(127));
    child.on("exit", (exitCode, signal) => resolve(signal ? 124 : (exitCode ?? 1)));
  });
  clearTimeout(timer);
  const elapsed = clockMs() - started;
  const blob = `${stdout}\n${stderr}`;
  if (timedOut) return { outcome: "CANCELLED", elapsedMs: elapsed, detail: stderr || stdout };
  if (/testTimeoutFailure|cancelledByParent/i.test(blob)) {
    return { outcome: "CANCELLED", elapsedMs: elapsed, detail: blob };
  }
  if (/# SKIP\b|ℹ pass 0\b.*ℹ fail 0\b/i.test(blob) || (/\bSKIP\b/.test(blob) && !/ok \d+ -/.test(blob))) {
    return { outcome: "SKIP", elapsedMs: elapsed, detail: blob };
  }
  const caseOk = new RegExp(
    `^ok \\d+ - ${caseEntry.fullName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    "m",
  );
  const caseFail = new RegExp(
    `^not ok \\d+ - ${caseEntry.fullName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
    "m",
  );
  if (caseFail.test(blob)) {
    return { outcome: "FAIL", elapsedMs: elapsed, detail: blob };
  }
  if (code === 0 && !caseOk.test(blob)) {
    return { outcome: "FAIL", elapsedMs: elapsed, detail: "exit_without_terminal_pass" };
  }
  if (code === 0 && caseOk.test(blob)) {
    return { outcome: "PASS", elapsedMs: elapsed, detail: "" };
  }
  if (code === 0) return { outcome: "PASS", elapsedMs: elapsed, detail: "" };
  return { outcome: "FAIL", elapsedMs: elapsed, detail: stderr || stdout };
}

function behaviorFor(caseEntry) {
  const tag = process.env.F_LOGIC_PLAN_BEHAVIOR ?? "";
  if (tag === "fail" && caseEntry.id.endsWith("FAIL")) return "fail";
  if (tag === "timeout" && caseEntry.id.endsWith("TO")) return "timeout";
  if (tag === "slow" && caseEntry.id.endsWith("SLOW")) return "slow";
  return process.env[`F_LOGIC_BEHAVIOR_${caseEntry.id}`] ?? "pass";
}

async function executeCase(caseEntry, cwd = workspaceRoot()) {
  if (process.env.F_LOGIC_PLAN_FAST === "1") {
    return { outcome: "PASS", elapsedMs: 1, detail: "" };
  }
  const behavior = behaviorFor(caseEntry);
  if (behavior === "fail") {
    return { outcome: "FAIL", elapsedMs: 1, detail: "forced fail" };
  }
  const execArgv = execArgvFor(caseEntry);
  if (behavior === "slow" && caseEntry.id.endsWith("SLOW")) {
    const hold = Number(process.env.F_LOGIC_PLAN_SLOW_MS ?? "12000");
    await sleepMs(Math.min(hold, Math.max(1, caseEntry.timeout) * 1000 - 100));
    const ran = await runOneCase(caseEntry, { execArgv, timeoutSec: caseEntry.timeout ?? 30, cwd });
    return { ...ran, elapsedMs: Math.max(ran.elapsedMs ?? 0, hold) };
  }
  if (behavior === "timeout") {
    const hold = (caseEntry.timeout + 2) * 1000;
    await sleepMs(hold);
    return { outcome: "TIMEOUT", elapsedMs: hold, detail: "held past case limit" };
  }
  return runOneCase(caseEntry, { execArgv, timeoutSec: caseEntry.timeout ?? 30, cwd });
}

export async function runPlan(plan, options = {}) {
  const cwd = options.cwd ?? workspaceRoot();
  const eventsPath = options.eventsPath;
  const resultsPath = options.resultsPath;
  const eventSink = { write: (line) => writeFileSync(eventsPath, line, { flag: "a" }) };
  const planPaths = [...new Set(plan.cases.map((item) => posix(item.path)))];
  const discoveredFromFiles = planPaths.flatMap((rel) => discoverInFile(rel, cwd));
  const discovered = [];
  const mismatch = [];
  for (const entry of plan.cases) {
    const base = discoveredFromFiles.find(
      (item) =>
        posix(item.path) === posix(entry.path) &&
        item.fullName === entry.fullName &&
        item.id === entry.id,
    );
    if (!base) {
      mismatch.push({ key: caseKey(entry), kind: "missing_in_discovery" });
      continue;
    }
    discovered.push({
      ...base,
      variant: entry.variant ?? base.variant,
      profile: entry.profile ?? base.profile,
      repeat: entry.repeat ?? base.repeat,
      level: entry.level ?? base.level,
      timeout: entry.timeout ?? base.timeout,
    });
  }
  const discoveredMap = new Map(discovered.map((item) => [caseKey(item), item]));
  const planKeys = plan.cases.map((item) => caseKey(item));
  const assignedKeys = [...new Set(planKeys)].sort();

  for (const entry of plan.cases) {
    const base = discoveredFromFiles.find(
      (item) =>
        posix(item.path) === posix(entry.path) &&
        item.fullName === entry.fullName &&
        item.id === entry.id,
    );
    if (!base) continue;
    const planTimeout = entry.timeout;
    const fileTimeout = base.timeout;
    if (planTimeout != null && fileTimeout != null && planTimeout !== fileTimeout) {
      mismatch.push({
        key: caseKey(entry),
        kind: "field_timeout",
        expected: planTimeout,
        actual: fileTimeout,
      });
    }
  }
  if (mismatch.length > 0) {
    if (resultsPath) {
      writeFileSync(
        resultsPath,
        `${JSON.stringify({ schema: 1, ok: false, reason: "plan_discovery_mismatch", mismatch }, null, 2)}\n`,
      );
    }
    return { ok: false, reason: "plan_discovery_mismatch", mismatch, discovered, plan };
  }

  const total = plan.cases.length;
  let finished = 0;
  let started = 0;
  const outcomes = {};
  const bodyCalls = {};
  const finishedKeys = new Set();
  const duplicates = [];
  const heartbeats = [];

  emitEvent(eventSink, {
    kind: "plan",
    runId: plan.runId,
    caseKey: null,
    timestamp: new Date().toISOString(),
    total,
    started: 0,
    finished: 0,
    remaining: total,
  });

  const externalLimitMs = (plan.timeout ?? 600) * 1000;
  const runStarted = clockMs();

  for (const caseEntry of plan.cases) {
    const key = caseKey(caseEntry);
    if (finishedKeys.has(key)) {
      duplicates.push(key);
      emitEvent(eventSink, {
        kind: "finish",
        runId: plan.runId,
        caseKey: key,
        outcome: "DUPLICATE",
        timestamp: new Date().toISOString(),
        elapsedMs: 0,
        total,
        started,
        finished,
        remaining: total - finished,
      });
      continue;
    }
    if (clockMs() - runStarted > externalLimitMs) {
      emitEvent(eventSink, {
        kind: "finish",
        runId: plan.runId,
        caseKey: key,
        outcome: "MISSING",
        timestamp: new Date().toISOString(),
        elapsedMs: 0,
        total,
        started,
        finished,
        remaining: total - finished,
      });
      continue;
    }
    started += 1;
    emitEvent(eventSink, {
      kind: "start",
      runId: plan.runId,
      caseKey: key,
      caseId: caseEntry.id,
      level: caseEntry.level,
      timeout: caseEntry.timeout,
      timestamp: new Date().toISOString(),
      total,
      started,
      finished,
      remaining: total - finished,
    });

    const hbStart = Date.now();
    let lastBeat = 0;
    const hbInterval = setInterval(() => {
      const elapsedSec = Math.floor((Date.now() - hbStart) / 1000);
      if (elapsedSec >= 5 && elapsedSec % 5 === 0 && elapsedSec !== lastBeat) {
        lastBeat = elapsedSec;
        const stamp = { kind: "heartbeat", runId: plan.runId, caseKey: key, elapsedSec, timestamp: new Date().toISOString() };
        heartbeats.push(stamp);
        emitEvent(eventSink, stamp);
      }
    }, 250);

    const result = await executeCase(caseEntry, cwd);
    clearInterval(hbInterval);
    bodyCalls[key] = (bodyCalls[key] ?? 0) + 1;
    outcomes[key] = result.outcome;
    finished += 1;
    finishedKeys.add(key);
    emitEvent(eventSink, {
      kind: "finish",
      runId: plan.runId,
      caseKey: key,
      caseId: caseEntry.id,
      level: caseEntry.level,
      outcome: result.outcome,
      elapsedMs: result.elapsedMs,
      timestamp: new Date().toISOString(),
      total,
      started,
      finished,
      remaining: total - finished,
    });
    if (result.outcome === "FAIL" || result.outcome === "TIMEOUT") {
      // продолжаем план
    }
    if (clockMs() - runStarted > externalLimitMs) {
      break;
    }
  }

  for (let i = finished; i < total; i += 1) {
    const caseEntry = plan.cases[i];
    if (finishedKeys.has(caseKey(caseEntry))) continue;
    emitEvent(eventSink, {
      kind: "finish",
      runId: plan.runId,
      caseKey: caseKey(caseEntry),
      outcome: clockMs() - runStarted > externalLimitMs ? "MISSING" : "CANCELLED",
      timestamp: new Date().toISOString(),
      total,
      started,
      finished,
      remaining: total - finished,
    });
  }

  const pass = Object.values(outcomes).filter((value) => value === "PASS").length;
  const fail = Object.values(outcomes).filter((value) => value === "FAIL").length;
  const timeout = Object.values(outcomes).filter((value) => value === "TIMEOUT").length;
  const skip = Object.values(outcomes).filter((value) => value === "SKIP").length;
  const cancelled = Object.values(outcomes).filter((value) => value === "CANCELLED").length;
  const summary = {
    schema: 1,
    runId: plan.runId,
    selectionId: plan.selectionId ?? null,
    revision: plan.revision ?? null,
    profile: plan.profile ?? null,
    total,
    finished: finishedKeys.size,
    pass,
    fail,
    timeout,
    skip,
    cancelled,
    duplicates,
    outcomes,
    bodyCalls,
    heartbeats: heartbeats.map((item) => item.elapsedSec),
  };
  if (resultsPath) writeFileSync(resultsPath, `${JSON.stringify(summary, null, 2)}\n`);
  emitEvent(eventSink, {
    kind: "end",
    runId: plan.runId,
    caseKey: null,
    timestamp: new Date().toISOString(),
    total,
    started,
    finished: finishedKeys.size,
    remaining: total - finishedKeys.size,
    outcome: fail + timeout + duplicates.length > 0 ? "FAILED" : "PASS",
  });
  const ok =
    fail === 0 &&
    timeout === 0 &&
    skip === 0 &&
    cancelled === 0 &&
    duplicates.length === 0 &&
    finishedKeys.size === total;
  return { ok, summary, discovered };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.command === "discover") {
    const roots = args.roots.length ? args.roots : ["test/fixtures/workflow-plan-stand"];
    const cases = discoverCases(roots);
    process.stdout.write(`${JSON.stringify({ schema: 1, cases }, null, 2)}\n`);
    process.exit(0);
  }
  if (args.command === "run") {
    if (!args.plan || !args.events) {
      console.error("test-plan run требует --plan и --events");
      process.exit(2);
    }
    const eventsAbs = path.resolve(workspaceRoot(), args.events);
    const eventsDir = path.dirname(eventsAbs);
    if (!existsSync(eventsDir)) mkdirSync(eventsDir, { recursive: true });
    writeFileSync(eventsAbs, "");
    const cwd = workspaceRoot();
    const plan = readJson(path.resolve(cwd, args.plan));
    const result = await runPlan(plan, {
      cwd,
      eventsPath: path.resolve(cwd, args.events),
      resultsPath: args.results ? path.resolve(cwd, args.results) : null,
    });
    process.exit(result.ok ? 0 : 1);
  }
  console.error("Ожидается discover или run");
  process.exit(2);
}

const invokedAsCli = process.argv[1] && path.basename(process.argv[1]) === "test-plan.mjs";
if (invokedAsCli) {
  main().catch((error) => {
    console.error(error?.stack || String(error));
    process.exit(5);
  });
}