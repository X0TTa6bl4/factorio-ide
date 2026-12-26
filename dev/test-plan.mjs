/** Независимая сверка плана и запуск только назначенных статических тестов node:test. */
import { spawn } from "node:child_process";
import {
  closeSync, existsSync, openSync, readFileSync, readdirSync, realpathSync, writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const reporter = fileURLToPath(new URL("./test-execution-reporter.mjs", import.meta.url));
const keyFields = ["path", "fullName", "id", "variant", "profile", "repeat"];
const caseKey = entry => keyFields.map(field => entry[field]).join("\0");
const levels = ["unit", "module", "viewmodel", "contract", "integration", "ui-component", "e2e", "performance", "browser"];
const validTimeout = number => Number.isInteger(number) && number > 0 && number <= 3600;

export function localPath(cwd, name, output = false) {
  const absolute = path.resolve(cwd, name);
  const target = output ? path.dirname(absolute) : absolute;
  if (!absolute.startsWith(cwd + path.sep) || realpathSync(target) !== target) {
    throw Error("Путь вне проекта или через ссылку: " + name);
  }
  if (output && existsSync(absolute)) throw Error("Файл уже существует: " + name);
  return absolute;
}

function discoverFile(relative, cwd) {
  if (!relative.startsWith("test/") || !relative.endsWith(".test.mjs") || path.normalize(relative) !== relative) {
    throw Error("Ожидается путь test/**/*.test.mjs: " + relative);
  }
  const source = readFileSync(localPath(cwd, relative), "utf8");
  const fields = {};
  for (const [, name, value] of source.matchAll(/^\/\/ plan-(timeout|variant|repeat|level|profile):[ \t]*(.*)$/gm)) {
    if (name in fields || !value.trim() || value.includes("\0")) throw Error("Некорректное поле plan-" + name);
    fields[name] = value.trim();
  }
  const level = fields.level ?? relative.split("/").find(part => levels.includes(part)) ?? "unit";
  const profile = fields.profile ?? level;
  const timeout = Number(fields.timeout ?? (level === "browser" ? 60 : 30));
  const repeat = Number(fields.repeat ?? 1);
  if (!levels.includes(level) || !validTimeout(timeout) || !Number.isSafeInteger(repeat) || repeat < 1) {
    throw Error("Некорректная декларация теста: " + relative);
  }
  const cases = [];
  // Динамические имена нельзя подтверждать без исполнения модуля.
  for (const [, double, single] of source.matchAll(/^[ \t]*test\s*\(\s*(?:"([^"\\\n]+)"|'([^'\\\n]+)')\s*,/gm)) {
    const fullName = double ?? single;
    const id = fullName.match(/\[([^\]]+)\]/)?.[1] ?? fullName;
    cases.push({ path: relative, fullName, id, variant: fields.variant ?? "default", profile, repeat, level, timeout });
  }
  return cases;
}

export function discoverCases(roots, cwd = process.cwd()) {
  const cases = [];
  function walk(root) {
    for (const entry of readdirSync(localPath(cwd, root), { withFileTypes: true })) {
      const relative = path.join(root, entry.name);
      if (entry.isDirectory()) walk(relative);
      if (entry.isFile() && entry.name.endsWith(".test.mjs")) cases.push(...discoverFile(relative, cwd));
    }
  }
  roots.forEach(walk);
  return cases;
}

function compareCases(cases, cwd) {
  const mismatch = [];
  const discovered = [];
  const files = new Map();
  const seen = new Set();
  if (!cases.length) mismatch.push({ kind: "empty_plan" });
  for (const entry of cases) {
    const key = caseKey(entry);
    if (seen.has(key)) mismatch.push({ key, kind: "duplicate_assignment" });
    seen.add(key);
    if (!files.has(entry.path)) {
      try { files.set(entry.path, discoverFile(entry.path, cwd)); }
      catch (error) {
        if (error.code !== "ENOENT") throw error;
        files.set(entry.path, []);
      }
    }
    const matches = files.get(entry.path).filter(item => item.fullName === entry.fullName);
    if (matches.length !== 1) {
      mismatch.push({ key, kind: matches.length ? "duplicate_declaration" : "missing_in_discovery" });
      continue;
    }
    const [actual] = matches;
    discovered.push(actual);
    for (const field of [...keyFields, "level", "timeout"]) {
      if (actual[field] !== entry[field]) {
        mismatch.push({ key, kind: "field_" + field, expected: entry[field], actual: actual[field] });
      }
    }
  }
  return { mismatch, discovered };
}

async function runCase(entry, cwd, remainingMs) {
  const pattern = "^" + entry.fullName.replace(/[.*+?^{}$()|[\]\\]/g, "\\$&") + "$";
  const browser = entry.profile === "browser" || entry.level === "browser";
  const args = [
    ...(browser ? ["--import=./test/browser/playwright-test-setup.mjs"] : []),
    "--test", "--test-concurrency=1", "--test-reporter=" + reporter, "--test-name-pattern=" + pattern, entry.path,
  ];
  const env = { ...process.env, F_LOGIC_TEST_FILES: JSON.stringify([entry.path]) };
  delete env.NODE_TEST_CONTEXT;
  // Отдельная группа в Linux-контейнере включает и процесс тестового файла.
  const child = spawn(process.execPath, args, { cwd, env, detached: true, stdio: ["ignore", "pipe", "inherit"] });
  let output = "";
  child.stdout.setEncoding("utf8").on("data", chunk => { output += chunk; });
  const limit = Math.min(entry.timeout * 1000, remainingMs);
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    if (child.pid && child.exitCode === null && !child.signalCode) {
      try { process.kill(-child.pid, "SIGKILL"); }
      catch (error) { if (error.code !== "ESRCH") throw error; }
    }
  }, limit);
  const code = await new Promise(resolve => {
    child.once("error", () => resolve(127));
    child.once("close", resolve);
  });
  clearTimeout(timer);
  if (expired) return { outcome: limit === remainingMs ? "CANCELLED" : "TIMEOUT", reason: "deadline" };
  let report;
  try { report = JSON.parse(output); }
  catch { return { outcome: "FAIL", reason: "missing_report" }; }
  const [actual] = report.cases;
  if (report.cases.length !== 1 || actual.name !== entry.fullName || report.infrastructureErrors.length) {
    return { outcome: "FAIL", reason: "unexpected_terminal_events" };
  }
  if (actual.outcome === "skipped" || actual.outcome === "todo") return { outcome: "SKIP", reason: actual.outcome };
  if (actual.outcome === "cancelled") return { outcome: "CANCELLED", reason: "cancelled" };
  if (report.completedFiles.length !== 1 || path.resolve(cwd, report.completedFiles[0]) !== path.resolve(cwd, entry.path)) {
    return { outcome: "FAIL", reason: "unexpected_test_file" };
  }
  // node:test сообщает имя и файл. Остальные поля заново берём из
  // завершившегося файла, чтобы замена декларации не дала ложного PASS.
  const relative = path.relative(cwd, path.resolve(cwd, report.completedFiles[0]));
  let current;
  try { current = discoverFile(relative, cwd).filter(item => item.fullName === actual.name); }
  catch (error) { return { outcome: "FAIL", reason: error.message }; }
  if (current.length !== 1) return { outcome: "FAIL", reason: "declaration_changed" };
  const observedKey = caseKey(current[0]);
  if (observedKey !== caseKey(entry) || current[0].level !== entry.level || current[0].timeout !== entry.timeout) {
    return { outcome: "FAIL", observedKey, reason: "declaration_changed" };
  }
  if (code === 0 && actual.outcome === "passed") return { outcome: "PASS", observedKey };
  return { outcome: "FAIL", observedKey, reason: actual.message ?? "runner_exit_" + code };
}

async function execute(plan, discovered, cwd, summary, emit) {
  const start = performance.now();
  const deadline = start + plan.timeout * 1000;
  const { runId } = plan;
  let seq = 0;
  const send = (kind, caseKey = null, fields = {}) => emit({
    kind, seq: ++seq, runId, caseKey, timestamp: new Date().toISOString(),
    elapsedMs: Math.round(performance.now() - start), total: summary.total,
    started: summary.started, finished: summary.finished, remaining: summary.total - summary.finished,
    ...fields,
  });
  send("plan");
  for (const entry of discovered) {
    const key = caseKey(entry);
    const begin = performance.now();
    const remainingMs = deadline - begin;
    let result = { outcome: "MISSING", reason: "plan_deadline" };
    if (remainingMs > 0) {
      summary.started++;
      send("start", key, { caseId: entry.id, fullName: entry.fullName, level: entry.level, timeout: entry.timeout });
      const heartbeat = setInterval(() => send("heartbeat", key, {
        elapsedSec: Math.floor((performance.now() - begin) / 1000),
      }), 5000);
      try { result = await runCase(entry, cwd, remainingMs); }
      finally { clearInterval(heartbeat); }
      summary.finished++;
    }
    if (result.observedKey) summary.finishedKeys.push(result.observedKey);
    if (result.reason) summary.reasons[key] = result.reason;
    summary.outcomes[key] = result.outcome;
    summary[result.outcome.toLowerCase()]++;
    send("finish", key, {
      caseId: entry.id, level: entry.level, outcome: result.outcome, reason: result.reason,
      elapsedMs: Math.round(performance.now() - begin),
    });
  }
  summary.ok = summary.pass === summary.total && summary.assignedKeys.every((key, index) =>
    key === summary.discoveredKeys[index] && key === summary.finishedKeys[index]);
  send("end", null, { outcome: summary.ok ? "PASS" : "FAILED" });
}

export async function runPlan(plan, { cwd = process.cwd(), eventsPath, resultsPath, progress }) {
  if (plan.schema !== 1 || !plan.runId || !Array.isArray(plan.cases) || !validTimeout(plan.timeout)) {
    throw Error("Некорректный план: нужны schema=1, runId, cases и timeout от 1 до 3600 секунд");
  }
  const events = localPath(cwd, eventsPath, true);
  const results = resultsPath && localPath(cwd, resultsPath, true);
  if (events === results) throw Error("Для events и results нужны разные файлы");
  const { mismatch, discovered } = compareCases(plan.cases, cwd);
  const summary = {
    schema: 1, ok: false, runId: plan.runId, revision: plan.revision ?? null,
    selectionId: plan.selectionId ?? null, profile: plan.profile ?? null,
    assignedKeys: plan.cases.map(caseKey), discoveredKeys: discovered.map(caseKey), finishedKeys: [],
    total: plan.cases.length, started: 0, finished: 0, pass: 0, fail: 0, skip: 0,
    cancelled: 0, timeout: 0, missing: 0, outcomes: {}, reasons: {},
  };
  const eventsFd = openSync(events, "wx");
  let resultsFd;
  try {
    if (results) resultsFd = openSync(results, "wx");
    if (mismatch.length) {
      summary.reason = "plan_discovery_mismatch";
      summary.mismatch = mismatch;
    } else {
      await execute(plan, discovered, cwd, summary, event => {
        const line = JSON.stringify(event) + "\n";
        writeFileSync(eventsFd, line);
        progress?.(line);
      });
    }
    if (results) writeFileSync(resultsFd, JSON.stringify(summary, null, 2) + "\n");
    return { ok: summary.ok, reason: summary.reason, mismatch, discovered, summary };
  } finally {
    closeSync(eventsFd);
    if (resultsFd !== undefined) closeSync(resultsFd);
  }
}
