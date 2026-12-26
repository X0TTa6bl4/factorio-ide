/**
 * Изолированные деревья для RUN-F7–F9 (фактический dev/commands.mjs test:full).
 * Эталон U/E задан до вызова раннера. Состав сверяется по событиям дочернего процесса.
 */

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURE_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(FIXTURE_DIR, "../../..");

export const RUN_F7_CONTROL_NAME = "RUN-F7 — якорный unit-контроль";
export const RUN_F7_ANCHOR_PATH = "test/unit/run-f7-anchor.test.mjs";
export const RUN_F8_E2E_NAME = "RUN-F8 — первый e2e в полном наборе";
export const RUN_F8_E2E_FAIL_NAME = "RUN-F8 — намеренное падение e2e";
export const RUN_F8_E2E_PATH = "test/e2e/first-e2e.test.mjs";
export const RUN_F8_NESTED_E2E_PATH = "test/e2e/panel/first-e2e.test.mjs";
export const RUN_F8_FAIL_MARKER = "RUN_F8_FAIL_MARKER";
export const RUN_F8_SERVICE_NAME = "service outside roots";
export const RUN_F8_SERVICE_PATH = "fixtures-outside/service-marker.test.mjs";

export const RUN_F7_ANCHOR_U = Object.freeze({
  path: RUN_F7_ANCHOR_PATH,
  name: RUN_F7_CONTROL_NAME,
});
export const RUN_F8_ANCHOR_E = Object.freeze({
  path: RUN_F8_E2E_PATH,
  name: RUN_F8_E2E_NAME,
});

const FULL_SUITE_DIRS = [
  "test/unit",
  "test/browser",
  "test/module",
  "test/viewmodel",
  "test/contract",
  "test/ui-component",
  "test/integration",
  "test/e2e",
  "test/performance",
];

const STUB_CHECK_COVERAGE = `import { existsSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "dev/artifacts/coverage"), { recursive: true });
writeFileSync(path.join(root, "dev/artifacts/coverage/lcov.info"), "SF:unexecuted.js\\nDA:1,0\\nend_of_record\\nSF:executed.js\\nDA:1,1\\nend_of_record\\nSF:dev/smoke/app.js\\nDA:1,1\\nend_of_record\\n");
writeFileSync(path.join(root, "dev/artifacts/coverage/index.html"), "<html></html>");
`;

const STUB_UI_CHECK = `process.exit(0);\n`;

function stripAnsi(text) {
  return String(text ?? "").replace(/\u001b\[[0-9;]*m/g, "");
}

function posixPath(value) {
  return String(value ?? "").split(path.sep).join("/");
}

function writeUnitAnchor(root, testName = RUN_F7_CONTROL_NAME) {
  const filePath = path.join(root, RUN_F7_ANCHOR_PATH);
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(
    filePath,
    `import test from "node:test";\ntest(${JSON.stringify(testName)}, () => {});\n`,
  );
  return RUN_F7_ANCHOR_PATH;
}

function materializeScaffold(root) {
  mkdirSync(path.join(root, "dev/smoke"), { recursive: true });
  mkdirSync(path.join(root, "dev/sample"), { recursive: true });
  mkdirSync(path.join(root, "ui/tests"), { recursive: true });
  for (const directory of FULL_SUITE_DIRS) {
    mkdirSync(path.join(root, directory), { recursive: true });
  }
  copyFileSync(path.join(REPO_ROOT, "dev/commands.mjs"), path.join(root, "dev/commands.mjs"));
  copyFileSync(path.join(REPO_ROOT, "dev/test-execution.mjs"), path.join(root, "dev/test-execution.mjs"));
  copyFileSync(path.join(REPO_ROOT, "dev/test-execution-reporter.mjs"), path.join(root, "dev/test-execution-reporter.mjs"));
  cpSync(path.join(REPO_ROOT, "dev/smoke"), path.join(root, "dev/smoke"), { recursive: true });
  cpSync(path.join(REPO_ROOT, "dev/sample"), path.join(root, "dev/sample"), { recursive: true });
  writeFileSync(path.join(root, "dev/check-coverage.mjs"), STUB_CHECK_COVERAGE);
  writeFileSync(path.join(root, "ui/tests/check.mjs"), STUB_UI_CHECK);
  mkdirSync(path.join(root, "test/browser"), { recursive: true });
  writeFileSync(
    path.join(root, "test/browser/playwright-test-setup.mjs"),
    "/** Изоляция RUN-F7–F9: unit/e2e без Playwright-зависимостей. */\n",
  );
  writeUnitAnchor(root);
  writeFileSync(
    path.join(root, "test/browser/run-f7-browser.test.mjs"),
    'import test from "node:test";\ntest("RUN-F7 — инфраструктурный browser-якорь", () => {});\n',
  );
  mkdirSync(path.join(root, "test/integration"), { recursive: true });
  writeFileSync(
    path.join(root, "test/integration/run-f7-integration.test.mjs"),
    'import test from "node:test";\ntest("RUN-F7 — инфраструктурный integration-якорь", () => {});\n',
  );
}

function writeE2eCase(root, relativePath, testName, { fail = false } = {}) {
  const filePath = path.join(root, relativePath);
  mkdirSync(path.dirname(filePath), { recursive: true });
  const body = fail
    ? `import test from "node:test";\ntest(${JSON.stringify(testName)}, () => { throw new Error(${JSON.stringify(RUN_F8_FAIL_MARKER)}); });\n`
    : `import test from "node:test";\ntest(${JSON.stringify(testName)}, () => {});\n`;
  writeFileSync(filePath, body);
}

/**
 * @param {{ e2e?: "absent"|"empty"|"file"|"nested-test"|"nested-panel", outsideFixture?: boolean, missingUnit?: boolean, emptyRequired?: boolean }} shape
 */
export function createIsolatedFullSuiteTree(shape = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-run-f7-"));
  materializeScaffold(root);
  const e2e = shape.e2e ?? "absent";
  const e2eDir = path.join(root, "test/e2e");

  if (e2e === "empty") {
    mkdirSync(e2eDir, { recursive: true });
  } else if (e2e === "absent") {
    rmSync(e2eDir, { recursive: true, force: true });
  } else if (e2e === "file") {
    rmSync(e2eDir, { recursive: true, force: true });
    writeFileSync(e2eDir, "not-a-directory");
  } else if (e2e === "nested-test") {
    writeE2eCase(root, RUN_F8_E2E_PATH, RUN_F8_E2E_NAME);
  } else if (e2e === "nested-panel") {
    writeE2eCase(root, RUN_F8_NESTED_E2E_PATH, RUN_F8_E2E_NAME);
  }

  if (shape.outsideFixture) {
    mkdirSync(path.join(root, "fixtures-outside"), { recursive: true });
    writeFileSync(
      path.join(root, RUN_F8_SERVICE_PATH),
      `import test from "node:test";\ntest(${JSON.stringify(RUN_F8_SERVICE_NAME)}, () => { throw new Error("SERVICE_SHOULD_NOT_RUN"); });\n`,
    );
  }

  if (shape.missingUnit) {
    rmSync(path.join(root, "test/unit"), { recursive: true, force: true });
  }

  if (shape.emptyRequired) {
    rmSync(path.join(root, RUN_F7_ANCHOR_PATH), { force: true });
  }

  return {
    root,
    dispose() {
      rmSync(root, { recursive: true, force: true });
    },
  };
}

export function spawnCommandsTestFull(root, options = {}) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  // Node наследует и удалённую из env переменную. Вложенный c8 очищает только каталог фикстуры.
  env.NODE_V8_COVERAGE = path.join(root, "dev/artifacts/coverage/tmp");
  const timeout = options.timeoutMs ?? 180_000;
  return spawnSync(process.execPath, [path.join(root, "dev/commands.mjs"), "test:full"], {
    cwd: root,
    env,
    encoding: "utf8",
    timeout,
  });
}

export function spawnCommandsTestFullCollectError(root, options = {}) {
  try {
    return spawnCommandsTestFull(root, options);
  } catch (error) {
    return {
      status: 1,
      stdout: "",
      stderr: String(error?.message ?? error),
      error,
    };
  }
}

export function childJournal(output) {
  return `${output?.stdout ?? ""}\n${output?.stderr ?? ""}`;
}

export function journalIncludesTestName(output, testName) {
  return childJournal(output).includes(testName);
}

export function extractEnoentE2eEvidence(output) {
  const text = childJournal(output);
  const hasEnoent = /ENOENT/i.test(text);
  const mentionsE2e = /test\/e2e/.test(text);
  return { text, hasEnoent, mentionsE2e };
}

function looksLikeTestPath(value) {
  const posix = posixPath(value);
  return /(?:^|\/)test\/.+\.m?js$/u.test(posix) || posix.endsWith(".test.mjs");
}

/**
 * События исполнения spec-репортёра дочернего test:full: путь, имя, исход.
 * Не использует --list и не считает произвольные вхождения строки.
 */
function executionSection(text) {
  const cut = text.search(/^\s*✖ failing tests:\s*$/mu);
  return cut === -1 ? text : text.slice(0, cut);
}

export function parseChildExecutionEvents(output) {
  const text = executionSection(stripAnsi(childJournal(output)));
  const events = [];
  let currentPath = null;
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].replace(/\s+$/u, "");
    const suite = line.match(/^\s*[▶►]\s+(.+?)\s*$/u);
    if (suite && looksLikeTestPath(suite[1])) {
      currentPath = posixPath(suite[1].replace(/^\.\//u, ""));
      continue;
    }
    const fileMark = line.match(/^\s*(✔|✖)\s+((?:\/|\.?\/)?(?:test\/).+\.m?js)(?:\s+\([\d.]+ms\))?\s*$/u);
    if (fileMark) {
      currentPath = posixPath(fileMark[2].replace(/^\.\//u, ""));
      continue;
    }
    const result = line.match(/^\s*(✔|✖)\s+(.+?)(?:\s+\([\d.]+ms\))?\s*$/u);
    if (!result) continue;
    const name = result[2].trim();
    if (looksLikeTestPath(name) || name === "failing tests:") {
      if (looksLikeTestPath(name)) currentPath = posixPath(name.replace(/^\.\//u, ""));
      continue;
    }
    let eventPath = currentPath;
    for (let look = index + 1; look < Math.min(lines.length, index + 8); look += 1) {
      const at = lines[look].match(/test at ((?:\/|\.?\/)?[^\s:]+\.m?js):\d+/u);
      if (at) {
        eventPath = posixPath(at[1].replace(/^\.\//u, ""));
        break;
      }
      if (/^\s*(✔|✖)\s+/u.test(lines[look])) break;
    }
    events.push({
      path: eventPath,
      name,
      outcome: result[1] === "✔" ? "pass" : "fail",
    });
  }
  return events;
}

export function enrichEventsWithTree(root, events) {
  const byName = new Map();
  for (const relative of walkTreeTestFiles(root)) {
    let source = "";
    try {
      source = readFileSync(path.join(root, relative), "utf8");
    } catch {
      continue;
    }
    for (const name of declaredTestNames(source)) {
      const list = byName.get(name) ?? [];
      list.push(relative);
      byName.set(name, list);
    }
  }
  return events.map((row) => {
    if (row.path) {
      const posix = posixPath(row.path);
      const marker = posix.lastIndexOf("/test/");
      const relative = marker >= 0 ? posix.slice(marker + 1) : posix.replace(/^.*\/(test\/)/u, "$1");
      return { ...row, path: relative.startsWith("test/") ? relative : row.path };
    }
    const paths = byName.get(row.name) ?? [];
    return { ...row, path: paths.length === 1 ? paths[0] : row.path };
  });
}

function pathMatches(eventPath, expectedPath) {
  if (!expectedPath) return true;
  if (!eventPath) return false;
  const left = posixPath(eventPath);
  const right = posixPath(expectedPath);
  return left === right || left.endsWith(`/${right}`) || right.endsWith(`/${left}`);
}

export function eventsForAnchor(events, anchor) {
  return events.filter((row) => row.name === anchor.name && pathMatches(row.path, anchor.path));
}

export function executedPassCount(events, anchor) {
  return eventsForAnchor(events, anchor).filter((row) => row.outcome === "pass").length;
}

export function executedFailCount(events, anchor) {
  return eventsForAnchor(events, anchor).filter((row) => row.outcome === "fail").length;
}

export function summarizeExecutedAnchors(events, anchors) {
  return anchors.map((anchor) => ({
    path: anchor.path,
    name: anchor.name,
    pass: executedPassCount(events, anchor),
    fail: executedFailCount(events, anchor),
  }));
}

export function assertExecutedSet(events, expected) {
  const reasons = [];
  for (const row of expected) {
    const pass = executedPassCount(events, row);
    const fail = executedFailCount(events, row);
    if ((row.pass ?? 0) !== pass) {
      reasons.push(`${row.path} «${row.name}» pass×${pass}, ожидалось ×${row.pass ?? 0}`);
    }
    if ((row.fail ?? 0) !== fail) {
      reasons.push(`${row.path} «${row.name}» fail×${fail}, ожидалось ×${row.fail ?? 0}`);
    }
  }
  return { ok: reasons.length === 0, reasons };
}

export function missingAnchorsAgainstSaved(savedExpected, actualEvents) {
  return savedExpected.filter((row) => executedPassCount(actualEvents, row) < (row.pass ?? 1));
}

export function declaredTestNames(source) {
  const names = [];
  const pattern = /^\s*test\(\s*"((?:\\.|[^"\\])*)"/gm;
  for (const match of source.matchAll(pattern)) {
    names.push(match[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\"));
  }
  return names;
}

export function walkTreeTestFiles(root, directory = "test") {
  const result = [];
  const absolute = path.join(root, directory);
  if (!existsSync(absolute)) return result;
  let entries = [];
  try {
    entries = readdirSync(absolute, { withFileTypes: true });
  } catch {
    return result;
  }
  for (const entry of entries) {
    const relative = posixPath(path.join(directory, entry.name));
    if (entry.isDirectory()) result.push(...walkTreeTestFiles(root, relative));
    else if (entry.name.endsWith(".test.mjs")) result.push(relative);
  }
  return result;
}

export function removeE2eCaseFromTree(root, relativePath = RUN_F8_E2E_PATH) {
  rmSync(path.join(root, relativePath), { force: true });
}

export function removeFirstE2eFromTree(root) {
  removeE2eCaseFromTree(root, RUN_F8_E2E_PATH);
}

export function writeFailingE2eCase(root) {
  writeE2eCase(root, RUN_F8_E2E_PATH, RUN_F8_E2E_FAIL_NAME, { fail: true });
}

export function formatExecutedJournal(events) {
  return events.map((row) => `${row.path ?? "?"}\t${row.name}\t${row.outcome}`).join("\n");
}

/** Сохранить независимый эталон состава до вызова раннера. */
export function expectedAnchorSet(anchors) {
  return anchors.map((anchor) => ({
    path: anchor.path,
    name: anchor.name,
    pass: 1,
    fail: 0,
  }));
}

export function readDeclaredAnchor(root, relativePath) {
  const source = readFileSync(path.join(root, relativePath), "utf8");
  return { path: relativePath, names: declaredTestNames(source) };
}
