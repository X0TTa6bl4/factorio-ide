/**
 * Учёт фактического выполнения node:test по структурированным событиям.
 * Не считает файлы, suite, skip, todo и отмены выполненными тест-кейсами.
 */

import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { run } from "node:test";
import { spec } from "node:test/reporters";

export function createExecutionSummary(plannedFiles = []) {
  return {
    plannedFiles: [...plannedFiles],
    launchedFiles: [],
    completedCases: 0,
    passed: 0,
    failed: 0,
    skipped: 0,
    todo: 0,
    cancelled: 0,
    emptyFiles: [],
    infrastructureErrors: [],
    cases: [],
  };
}

function posix(value) {
  return String(value ?? "").split(path.sep).join("/");
}

function fileKey(value) {
  return posix(value).replace(/^\.\//, "");
}

function matchesPlannedFile(name, plannedFiles) {
  const key = fileKey(name);
  return plannedFiles.some((filePath) => {
    const planned = fileKey(filePath);
    return key === planned || key.endsWith(`/${planned}`);
  });
}

function isCancelled(data) {
  const failureType = data?.details?.error?.failureType;
  return failureType === "cancelledByParent" || failureType === "testTimeoutFailure" || data?.cancelled === true;
}

export function observeTestEvent(summary, event) {
  const data = event?.data ?? {};
  if (event.type === "test:enqueue" || event.type === "test:dequeue") {
    const name = fileKey(data.file ?? data.name);
    if (matchesPlannedFile(name, summary.plannedFiles) && !summary.launchedFiles.includes(name)) {
      summary.launchedFiles.push(name);
    }
    return;
  }

  if (event.type !== "test:pass" && event.type !== "test:fail") return;
  if (data.details?.type === "suite") return;

  if (matchesPlannedFile(data.name, summary.plannedFiles) && (data.nesting ?? 0) === 0) {
    if (event.type === "test:fail") {
      summary.infrastructureErrors.push({
        file: fileKey(data.name),
        message: data.details?.error?.message ?? "ошибка загрузки тестового файла",
      });
    } else {
      summary.emptyFiles.push(fileKey(data.name));
    }
    return;
  }

  if (data.skip) {
    summary.skipped += 1;
    summary.cases.push({ name: data.name, outcome: "skipped" });
    return;
  }
  if (data.todo) {
    summary.todo += 1;
    summary.cases.push({ name: data.name, outcome: "todo" });
    return;
  }
  if (isCancelled(data)) {
    summary.cancelled += 1;
    summary.cases.push({ name: data.name, outcome: "cancelled" });
    return;
  }

  summary.completedCases += 1;
  if (event.type === "test:pass") {
    summary.passed += 1;
    summary.cases.push({ name: data.name, outcome: "passed" });
  } else {
    summary.failed += 1;
    summary.cases.push({
      name: data.name,
      outcome: "failed",
      message: data.details?.error?.message ?? "тест упал",
    });
  }
}

export function evaluateExecution(summary, options = {}) {
  const reasons = [];
  if (summary.infrastructureErrors.length > 0) {
    for (const error of summary.infrastructureErrors) {
      reasons.push(`ошибка инфраструктуры ${error.file}: ${error.message}`);
    }
  }
  if (summary.failed > 0) {
    reasons.push(`упало тест-кейсов: ${summary.failed}`);
  }
  if (summary.cancelled > 0) {
    reasons.push(`отменено тест-кейсов: ${summary.cancelled}`);
  }
  if (options.requireRequestedNames) {
    for (const name of options.missingNames ?? []) {
      reasons.push(`Тест не выполнен: ${name}`);
    }
  }
  if (summary.completedCases === 0) {
    reasons.push("FAIL: за обязательный прогон не выполнено ни одного тест-кейса");
  }
  return {
    ok: reasons.length === 0,
    reasons,
    summary,
  };
}

export async function runNodeTestFiles(options) {
  const {
    files,
    cwd = process.cwd(),
    execArgv = [],
    names = [],
    stdout = process.stdout,
    checkMissingNames = true,
  } = options;
  const summary = createExecutionSummary(files);
  if (files.length === 0) {
    return { code: 1, summary, evaluation: evaluateExecution(summary) };
  }

  const namePatterns = names.map((name) => `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
  const missing = new Set(names);
  const stream = run({
    cwd,
    files,
    concurrency: 1,
    execArgv,
    testNamePatterns: namePatterns.length ? namePatterns : undefined,
  });

  const filtered = stream.filter((event) => {
    observeTestEvent(summary, event);
    if (
      (event.type === "test:pass" || event.type === "test:fail") &&
      !event.data?.skip &&
      !event.data?.todo &&
      event.data?.details?.type !== "suite" &&
      !matchesPlannedFile(event.data?.name, files)
    ) {
      missing.delete(event.data.name);
    }
    if (
      event.type === "test:pass" &&
      event.data?.line === 1 &&
      event.data?.column === 1 &&
      matchesPlannedFile(event.data?.name, files)
    ) {
      return false;
    }
    return true;
  });

  for await (const chunk of filtered.compose(spec)) {
    stdout.write(chunk);
  }

  const evaluation = evaluateExecution(summary, {
    requireRequestedNames: checkMissingNames && names.length > 0,
    missingNames: [...missing],
  });
  return {
    code: evaluation.ok ? 0 : 1,
    summary,
    evaluation,
  };
}

export function writeSummaryFile(summary, filePath) {
  writeFileSync(filePath, `${JSON.stringify(summary, null, 2)}\n`);
}

export function readSummaryFile(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

export async function runNodeTestCli(options) {
  const {
    files,
    cwd = process.cwd(),
    execArgv = [],
    env = process.env,
  } = options;
  const dir = mkdtempSync(path.join(tmpdir(), "f-logic-test-summary-"));
  const summaryPath = path.join(dir, "summary.json");
  const reporter = path.resolve(cwd, "dev/test-execution-reporter.mjs");
  const args = [
    ...execArgv,
    "--test",
    "--test-concurrency=1",
    "--test-reporter=spec",
    "--test-reporter-destination=stdout",
    `--test-reporter=${reporter}`,
    `--test-reporter-destination=${summaryPath}`,
    ...files,
  ];
  const code = await new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd,
      stdio: ["ignore", "inherit", "inherit"],
      env: { ...env, F_LOGIC_TEST_FILES: JSON.stringify(files) },
    });
    child.on("error", () => resolve(127));
    child.on("exit", (exitCode, signal) => resolve(signal ? 1 : (exitCode ?? 1)));
  });

  let summary = createExecutionSummary(files);
  try {
    summary = readSummaryFile(summaryPath);
  } catch (error) {
    summary.infrastructureErrors.push({
      file: "dev/test-execution-reporter.mjs",
      message: error.message,
    });
  }
  rmSync(dir, { recursive: true, force: true });
  const evaluation = evaluateExecution(summary);
  return {
    code: code !== 0 || !evaluation.ok ? (code !== 0 ? code : 1) : 0,
    nodeCode: code,
    summary,
    evaluation,
  };
}
