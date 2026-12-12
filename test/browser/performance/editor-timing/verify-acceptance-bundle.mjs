#!/usr/bin/env node
/** Проверка комплекта артефактов приёмки эпика 0016 (SHA, JSON стенда, коды выхода). */

import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  validateBaselineFailures,
  fullSuiteBaselineForAcceptance,
} from "./acceptance-baseline.mjs";
import {
  assertCommandLogRole,
  validateCaptureRecord,
} from "./acceptance-command-roles.mjs";

function assertSha(value, label) {
  if (typeof value !== "string" || value.trim() === "" || value === "unknown") {
    throw new Error(`${label}: ожидается непустой SHA, получено ${JSON.stringify(value)}`);
  }
  const sha = value.trim();
  if (!/^[0-9a-f]{40}$/i.test(sha)) {
    throw new Error(`${label}: ожидается полный 40-символьный SHA, получено ${JSON.stringify(sha)}`);
  }
  return sha.toLowerCase();
}

function shaMatches(expected, actual, artifact) {
  const e = assertSha(expected, "expectedSha");
  const a = assertSha(actual, `${artifact} appSha`);
  if (a !== e) {
    throw new Error(`${artifact}: SHA ${actual} не совпадает с ожидаемым ${expected}`);
  }
}

async function readExitCode(filePath, label) {
  await assertFile(filePath, label);
  const rawFull = await readFile(filePath, "utf8");
  const raw = rawFull.trim();
  if (raw === "") {
    throw new Error(`${label}: пустое значение кода выхода в ${filePath}`);
  }
  if (!/^\d{1,3}$/.test(raw)) {
    throw new Error(`${label}: некорректный код выхода в ${filePath}: ${JSON.stringify(rawFull)}`);
  }
  const code = Number(raw);
  if (!Number.isInteger(code) || code < 0 || code > 255) {
    throw new Error(`${label}: код выхода вне диапазона 0–255 в ${filePath}: ${code}`);
  }
  return code;
}

async function assertFile(filePath, label) {
  try {
    const info = await stat(filePath);
    if (!info.isFile() || info.size === 0) {
      throw new Error(`${label}: пустой или не файл: ${filePath}`);
    }
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw new Error(`${label}: отсутствует файл ${filePath}`);
    }
    throw error;
  }
}

function findUiSample(samples, { view, lines, width }) {
  return samples.find((row) => row.kind === "ui"
    && row.view === view
    && row.lines === lines
    && row.wrap === true
    && row.width === width);
}

function assertMedianComponent(stat, label, key, index, { integer = false, min = 0 } = {}) {
  const value = stat.median[index];
  if (value == null || Number.isNaN(value)) {
    throw new Error(`${label}: медиана ${key}[${index}] отсутствует или не число`);
  }
  if (integer) {
    if (!Number.isInteger(value) || value < min) {
      throw new Error(`${label}: медиана ${key}[${index}] должна быть целым ≥ ${min}, получено ${value}`);
    }
    return;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value < min) {
    throw new Error(`${label}: медиана ${key}[${index}] должна быть конечным числом ≥ ${min}, получено ${value}`);
  }
}

function assertMeasuredUi(sample, label, reps = 3) {
  if (!sample) throw new Error(`${label}: нет UI-ячейки в JSON`);
  const button = sample.formatButton ?? {};
  if (button.status !== "measured") {
    throw new Error(`${label}: кнопка не измерена (status=${button.status})`);
  }
  if (button.attempted !== reps || button.completed !== reps) {
    throw new Error(
      `${label}: кнопка ${button.completed}/${button.attempted}, ожидалось ${reps}/${reps}`,
    );
  }
  for (const key of ["format", "input"]) {
    const rowStat = sample[key];
    if (!rowStat?.median || !Array.isArray(rowStat.median) || rowStat.median.length === 0) {
      throw new Error(`${label}: нет медианы ${key}`);
    }
    if (!Number.isInteger(rowStat.n) || rowStat.n < reps) {
      throw new Error(`${label}: неполная серия ${key} (n=${rowStat.n}, нужно ≥ ${reps})`);
    }
    assertMedianComponent(rowStat, label, key, 0);
    assertMedianComponent(rowStat, label, key, 1);
    if (sample.wrap) {
      assertMedianComponent(rowStat, label, key, 3, { integer: true, min: 0 });
    }
  }
  if (typeof sample.repetitions === "number" && sample.repetitions !== reps) {
    throw new Error(`${label}: repetitions ${sample.repetitions} ≠ ${reps}`);
  }
  if (sample.view === "events") {
    assertMedianComponent(sample.input, label, "input", 3, { integer: true, min: 0 });
  }
}

export function parseSpecSummary(logText) {
  const lines = logText.replace(/\r\n/g, "\n").split("\n");
  let tests = null;
  let pass = null;
  let fail = null;
  let cancelled = 0;
  let skipped = 0;
  for (const line of lines) {
    const t = line.match(/^ℹ tests (\d+)/);
    if (t) tests = Number(t[1]);
    const p = line.match(/^ℹ pass (\d+)/);
    if (p) pass = Number(p[1]);
    const f = line.match(/^ℹ fail (\d+)/);
    if (f) fail = Number(f[1]);
    const c = line.match(/^ℹ cancelled (\d+)/);
    if (c) cancelled = Number(c[1]);
    const s = line.match(/^ℹ skipped (\d+)/);
    if (s) skipped = Number(s[1]);
  }
  if (tests == null || pass == null || fail == null) {
    return null;
  }
  return { tests, pass, fail, cancelled, skipped };
}

export function parseFailureScenarios(logText) {
  if (!logText.includes("✖ failing tests:")) {
    return [];
  }
  const section = logText.split("✖ failing tests:")[1] ?? "";
  const scenarios = [];
  const parts = section.split(/\n(?=test at test\/)/);
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed.startsWith("test at")) continue;
    const fileLine = trimmed.match(/^test at (test\/(?:unit|browser)\/[\w./-]+\.test\.mjs):\d+:\d+/);
    if (!fileLine) continue;
    const file = fileLine[1];
    const fail = trimmed.match(/\n✖ (.+) \(\d[\d.]*ms\)/);
    if (!fail) continue;
    const detailStart = fail.index + fail[0].length;
    const detail = trimmed.slice(detailStart).trim();
    scenarios.push({ file, title: fail[1].trim(), detail });
  }
  return scenarios;
}

async function assertSpecLog(log, prefix, {
  exitCode,
  requireFailures = false,
  baseline = null,
  repoRoot = process.cwd(),
}) {
  const summary = parseSpecSummary(log);
  if (!summary) {
    throw new Error(`${prefix}: незавершённый лог — нет согласованной сводки spec (tests/pass/fail)`);
  }
  const accounted = summary.pass + summary.fail + summary.cancelled + summary.skipped;
  if (accounted !== summary.tests) {
    throw new Error(
      `${prefix}: сводка противоречива (tests=${summary.tests}, pass+fail+cancelled+skipped=${accounted})`,
    );
  }

  const hasFailSection = log.includes("✖ failing tests:");
  const parsed = hasFailSection ? parseFailureScenarios(log) : [];

  if (exitCode === 0) {
    if (summary.tests === 0 || summary.pass === 0) {
      throw new Error(`${prefix}: зелёный прогон без выполненных тестов (tests=${summary.tests}, pass=${summary.pass})`);
    }
    if (summary.fail > 0) {
      throw new Error(`${prefix}: в сводке fail ${summary.fail} при exit 0`);
    }
    if (hasFailSection) {
      throw new Error(`${prefix}: в логе есть failing tests при заявленном exit 0`);
    }
    if (parsed.length > 0) {
      throw new Error(`${prefix}: разобраны падения при exit 0`);
    }
    return;
  }

  if (exitCode === 137 || exitCode === 143) {
    throw new Error(`${prefix}: прерванный прогон (код ${exitCode}) не принимается как приёмка`);
  }
  if (exitCode !== 0 && exitCode !== 1) {
    throw new Error(`${prefix}: недопустимый код выхода ${exitCode} (ожидается 0 или 1)`);
  }

  if (requireFailures) {
    if (summary.cancelled > 0) {
      throw new Error(`${prefix}: отменённые тесты (cancelled=${summary.cancelled}) не входят в согласованный набор приёмки`);
    }
    if (summary.fail === 0) {
      throw new Error(`${prefix}: ненулевой exit при fail 0 в сводке`);
    }
    if (!hasFailSection) {
      throw new Error(`${prefix}: нет секции failing tests при fail ${summary.fail}`);
    }
    if (parsed.length !== summary.fail) {
      throw new Error(
        `${prefix}: число падений в секции ${parsed.length} ≠ fail ${summary.fail} в сводке`,
      );
    }
    const cmp = await validateBaselineFailures(parsed, { repoRoot, baseline: baseline ?? undefined });
    if (!cmp.ok) {
      throw new Error(`${prefix}: ${cmp.reason}`);
    }
  } else if (hasFailSection && parsed.length !== summary.fail) {
    throw new Error(
      `${prefix}: число падений в секции ${parsed.length} ≠ fail ${summary.fail} в сводке`,
    );
  }
}

function bundleRequiresCaptureConfirmation(bundle) {
  if (bundle.captureId) return true;
  if (bundle.acceptanceConfirmation === true) return true;
  if (bundle.commands) {
    for (const command of Object.values(bundle.commands)) {
      if (command?.recordFile) return true;
    }
  }
  return false;
}

/**
 * @param {object} bundle
 */
export async function verifyAcceptanceBundle(bundle, options = {}) {
  const repoRoot = options.repoRoot ?? process.cwd();
  const expectedSha = assertSha(bundle.expectedSha, "expectedSha");
  const confirmedCapture = bundleRequiresCaptureConfirmation(bundle);
  if (confirmedCapture && !bundle.captureId) {
    throw new Error("итоговый комплект приёмки требует captureId и записи всех обязательных команд");
  }
  if (!bundle.timing?.codeJson || !bundle.timing?.eventsJson) {
    throw new Error("timing: нужны codeJson и eventsJson");
  }
  if (!bundle.commands?.test || !bundle.commands?.profile || !bundle.commands?.testFull) {
    throw new Error("commands: нужны test, profile и testFull");
  }

  for (const [name, jsonPath] of Object.entries(bundle.timing)) {
    await assertFile(jsonPath, `timing.${name}`);
    const payload = JSON.parse(await readFile(jsonPath, "utf8"));
    shaMatches(expectedSha, payload.appSha, jsonPath);
    const samples = payload.samples ?? [];
    if (name === "codeJson") {
      assertMeasuredUi(findUiSample(samples, { view: "code", lines: 1200, width: 1024 }), `${jsonPath} code/1200/1024`);
      assertMeasuredUi(findUiSample(samples, { view: "code", lines: 1200, width: 390 }), `${jsonPath} code/1200/390`);
    }
    if (name === "eventsJson") {
      assertMeasuredUi(findUiSample(samples, { view: "events", lines: 120, width: 1024 }), `${jsonPath} events/120/1024`);
      assertMeasuredUi(findUiSample(samples, { view: "events", lines: 120, width: 390 }), `${jsonPath} events/120/390`);
    }
  }

  for (const [name, command] of Object.entries(bundle.commands)) {
    const prefix = `commands.${name}`;
    if (!Number.isInteger(command.exitCode)) {
      throw new Error(`${prefix}: exitCode обязателен`);
    }
    if (!command.exitFile) {
      throw new Error(`${prefix}: exitFile обязателен`);
    }
    if (command.allowedScenarios != null) {
      throw new Error(`${prefix}: поле allowedScenarios запрещено — используйте согласованный базовый набор`);
    }
    await assertFile(command.logFile, `${prefix}.logFile`);
    const fromFile = await readExitCode(command.exitFile, prefix);
    if (fromFile !== command.exitCode) {
      throw new Error(`${prefix}: exitFile ${command.exitFile} содержит ${fromFile}, ожидался ${command.exitCode}`);
    }
    const log = await readFile(command.logFile, "utf8");
    if (bundle.captureId) {
      if (!command.recordFile) {
        throw new Error(`${prefix}: при captureId нужен recordFile`);
      }
      await assertFile(command.recordFile, `${prefix}.recordFile`);
      const record = JSON.parse(await readFile(command.recordFile, "utf8"));
      await validateCaptureRecord(record, {
        captureId: bundle.captureId,
        expectedSha,
        role: name,
        logFile: command.logFile,
        exitFile: command.exitFile,
        exitCode: command.exitCode,
        requireArtifactHashes: true,
      });
    } else if (confirmedCapture) {
      throw new Error(`${prefix}: итоговый комплект требует recordFile для каждой обязательной команды`);
    }
    if (name === "test" || name === "profile") {
      if (command.exitCode !== 0) {
        throw new Error(`${prefix}: обязательная команда должна завершиться с 0, получено ${command.exitCode}`);
      }
      await assertSpecLog(log, prefix, { exitCode: 0, repoRoot });
      assertCommandLogRole(log, name, prefix);
    } else if (name === "testFull") {
      const currentAcceptance = Boolean(bundle.captureId);
      const baseline = fullSuiteBaselineForAcceptance({ captureId: bundle.captureId });
      if (currentAcceptance && command.exitCode !== 0) {
        throw new Error(`${prefix}: итоговая приёмка требует зелёный test:full (exit 0)`);
      }
      await assertSpecLog(log, prefix, {
        exitCode: command.exitCode,
        requireFailures: !currentAcceptance && command.exitCode !== 0,
        baseline,
        repoRoot,
      });
    }
  }

  return {
    ok: true,
    expectedSha,
    historical: !bundle.captureId,
  };
}

async function main() {
  const manifestPath = process.argv[2];
  if (!manifestPath) {
    console.error("Использование: node verify-acceptance-bundle.mjs <manifest.json>");
    process.exit(2);
  }
  const bundle = JSON.parse(await readFile(manifestPath, "utf8"));
  const result = await verifyAcceptanceBundle(bundle);
  if (result.historical) {
    console.log(`acceptance-bundle: ok (${bundle.expectedSha}) [исторический комплект без подтверждения захвата]`);
  } else {
    console.log(`acceptance-bundle: ok (${bundle.expectedSha})`);
  }
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invoked) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}