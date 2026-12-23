/** Роли команд приёмки 0016/0311 (профиль = 8 browser + 2 unit). */

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

export function sha256FileContent(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

export const ACCEPTANCE_PROFILE_TEST_FILES = Object.freeze([
  "test/browser/events-editor-ui.test.mjs",
  "test/browser/code-paint-wrap-incremental.test.mjs",
  "test/browser/editor-analysis.test.mjs",
  "test/browser/display-settings.test.mjs",
  "test/browser/draft-persistence.test.mjs",
  "test/browser/event-page.test.mjs",
  "test/browser/section-navigation.test.mjs",
  "test/browser/format-preferences.test.mjs",
  "test/unit/editor/config-format.test.mjs",
  "test/unit/editor/single-scheme-format.test.mjs",
]);

/**
 * @param {string} log
 * @param {"test"|"profile"} role
 */
export function assertCommandLogRole(log, role, prefix) {
  const summary = parseInlineSummary(log);
  if (!summary) {
    throw new Error(`${prefix}: незавершённый лог — нет сводки spec`);
  }
  if (summary.tests === 0 || summary.pass === 0) {
    throw new Error(`${prefix}: команда не выполняла тесты (tests=${summary.tests}, pass=${summary.pass})`);
  }
  if (summary.fail > 0 || summary.cancelled > 0) {
    throw new Error(`${prefix}: обязательная команда с падениями (fail=${summary.fail})`);
  }
  if (summary.pass !== summary.tests) {
    throw new Error(`${prefix}: не все тесты учтены (tests=${summary.tests}, pass=${summary.pass})`);
  }

  if (role === "test") {
    if (summary.tests < 500) {
      throw new Error(`${prefix}: лог unit-прогона слишком мал (tests=${summary.tests}, нужно ≥ 500)`);
    }
    if (logIncludesProfileOnlySignal(log)) {
      throw new Error(`${prefix}: лог похож на профиль эпика, а не на полный unit`);
    }
    return;
  }

  if (role === "profile") {
    if (summary.tests < 10 || summary.tests > 200) {
      throw new Error(`${prefix}: число тестов профиля вне ожидаемого (tests=${summary.tests})`);
    }
    const mentioned = ACCEPTANCE_PROFILE_TEST_FILES.filter((file) => log.includes(file));
    if (mentioned.length === 0) {
      return;
    }
    if (mentioned.length !== ACCEPTANCE_PROFILE_TEST_FILES.length) {
      throw new Error(`${prefix}: профиль перечисляет неполный набор файлов (${mentioned.length}/${ACCEPTANCE_PROFILE_TEST_FILES.length})`);
    }
    return;
  }

  throw new Error(`${prefix}: неизвестная роль ${role}`);
}

function logIncludesProfileOnlySignal(log) {
  let hits = 0;
  for (const file of ACCEPTANCE_PROFILE_TEST_FILES) {
    if (log.includes(file)) hits += 1;
  }
  return hits === ACCEPTANCE_PROFILE_TEST_FILES.length && !log.includes("test/browser/circuit-page.test.mjs");
}

function parseInlineSummary(logText) {
  const lines = logText.replace(/\r\n/g, "\n").split("\n");
  let tests = null;
  let pass = null;
  let fail = null;
  let cancelled = 0;
  for (const line of lines) {
    const t = line.match(/^ℹ tests (\d+)/);
    if (t) tests = Number(t[1]);
    const p = line.match(/^ℹ pass (\d+)/);
    if (p) pass = Number(p[1]);
    const f = line.match(/^ℹ fail (\d+)/);
    if (f) fail = Number(f[1]);
    const c = line.match(/^ℹ cancelled (\d+)/);
    if (c) cancelled = Number(c[1]);
  }
  if (tests == null || pass == null || fail == null) return null;
  return { tests, pass, fail, cancelled };
}

/**
 * @param {object} record
 * @param {object} ctx
 */
export async function validateCaptureRecord(record, ctx) {
  const {
    captureId,
    expectedSha,
    role,
    logFile,
    exitFile,
    exitCode,
    requireArtifactHashes = true,
  } = ctx;
  if (record.captureId !== captureId) {
    throw new Error(`${role}: captureId записи не совпадает с манифестом`);
  }
  const sha = record.appSha?.trim()?.toLowerCase();
  if (!sha || sha !== expectedSha.toLowerCase()) {
    throw new Error(`${role}: appSha записи не совпадает с expectedSha`);
  }
  if (record.role !== role) {
    throw new Error(`${role}: роль в записи ${JSON.stringify(record.role)}`);
  }
  if (record.exitCode !== exitCode) {
    throw new Error(`${role}: exitCode в записи ${record.exitCode} ≠ ${exitCode}`);
  }
  const recordLogName = path.basename(String(record.logFile ?? "").replace(/\\/g, "/"));
  const actualLogName = path.basename(String(logFile ?? "").replace(/\\/g, "/"));
  if (!recordLogName || recordLogName !== actualLogName) {
    throw new Error(`${role}: logFile записи не совпадает с ${logFile}`);
  }
  const recordExitName = path.basename(String(record.exitFile ?? "").replace(/\\/g, "/"));
  const actualExitName = path.basename(String(exitFile ?? "").replace(/\\/g, "/"));
  if (!record.exitFile || !recordExitName || recordExitName !== actualExitName) {
    throw new Error(`${role}: exitFile записи не совпадает с ${exitFile}`);
  }
  const logBytes = await readFile(logFile);
  const exitBytes = await readFile(exitFile);
  const logHash = sha256FileContent(logBytes);
  const exitHash = sha256FileContent(exitBytes);
  if (requireArtifactHashes) {
    if (!record.logSha256) {
      throw new Error(`${role}: в записи отсутствует logSha256`);
    }
    if (!record.exitSha256) {
      throw new Error(`${role}: в записи отсутствует exitSha256`);
    }
  }
  if (record.logSha256 && record.logSha256 !== logHash) {
    throw new Error(`${role}: logSha256 записи не совпадает с содержимым лога`);
  }
  if (record.exitSha256 && record.exitSha256 !== exitHash) {
    throw new Error(`${role}: exitSha256 записи не совпадает с содержимым exitFile`);
  }
  if (role === "profile") {
    const files = record.testFiles ?? [];
    if (files.length !== ACCEPTANCE_PROFILE_TEST_FILES.length) {
      throw new Error(`${role}: testFiles записи неполный список профиля`);
    }
    for (let i = 0; i < ACCEPTANCE_PROFILE_TEST_FILES.length; i += 1) {
      if (files[i] !== ACCEPTANCE_PROFILE_TEST_FILES[i]) {
        throw new Error(`${role}: testFiles[${i}] не совпадает с согласованным профилем`);
      }
    }
  }
}