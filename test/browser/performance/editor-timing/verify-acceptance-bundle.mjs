#!/usr/bin/env node
/** Проверка комплекта артефактов приёмки эпика 0016 (SHA, JSON стенда, коды выхода). */

import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

function assertSha(value, label) {
  if (typeof value !== "string" || value.trim() === "" || value === "unknown") {
    throw new Error(`${label}: ожидается непустой SHA, получено ${JSON.stringify(value)}`);
  }
  return value.trim();
}

function shaMatches(expected, actual, artifact) {
  const norm = (item) => item.trim().toLowerCase();
  const e = norm(expected);
  const a = norm(actual);
  if (a === e || a.startsWith(e) || e.startsWith(a)) return;
  throw new Error(`${artifact}: SHA ${actual} не совпадает с ожидаемым ${expected}`);
}

async function readExitCode(filePath, label) {
  await assertFile(filePath, label);
  const raw = (await readFile(filePath, "utf8")).trim();
  const code = Number(raw);
  if (!Number.isInteger(code) || code < 0 || code > 255) {
    throw new Error(`${label}: некорректный код выхода в ${filePath}: ${JSON.stringify(raw)}`);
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

function assertMeasuredUi(sample, label) {
  if (!sample) throw new Error(`${label}: нет UI-ячейки в JSON`);
  const button = sample.formatButton ?? {};
  if (button.status !== "measured" || !button.completed) {
    throw new Error(`${label}: кнопка не измерена (status=${button.status}, completed=${button.completed})`);
  }
  if (!sample.format?.medianMs && sample.format?.medianMs !== 0) {
    throw new Error(`${label}: нет медианы format`);
  }
  if (!sample.input?.medianMs && sample.input?.medianMs !== 0) {
    throw new Error(`${label}: нет медианы input`);
  }
}

function parseFailureFiles(logText) {
  const files = new Set();
  const section = logText.includes("✖ failing tests:")
    ? logText.split("✖ failing tests:")[1] ?? logText
    : logText;
  for (const line of section.split("\n")) {
    const at = line.match(/^test at (test\/(?:unit|browser)\/[\w./-]+\.test\.mjs)/);
    if (at) {
      files.add(path.basename(at[1]));
      continue;
    }
    const named = line.match(/^\s*✖\s+(.+\.test\.mjs)/);
    if (named) files.add(path.basename(named[1]));
  }
  return [...files].sort();
}

/**
 * @param {object} bundle
 * @param {string} bundle.expectedSha
 * @param {{ codeJson: string, eventsJson: string }} bundle.timing
 * @param {Record<string, { exitCode: number, exitFile?: string, logFile: string, allowedFailures?: string[] }>} bundle.commands
 */
export async function verifyAcceptanceBundle(bundle) {
  const expectedSha = assertSha(bundle.expectedSha, "expectedSha");
  if (!bundle.timing?.codeJson || !bundle.timing?.eventsJson) {
    throw new Error("timing: нужны codeJson и eventsJson");
  }
  if (!bundle.commands?.test || !bundle.commands?.profile || !bundle.commands?.testFull) {
    throw new Error("commands: нужны test, profile и testFull");
  }

  for (const [name, jsonPath] of Object.entries(bundle.timing)) {
    await assertFile(jsonPath, `timing.${name}`);
    const payload = JSON.parse(await readFile(jsonPath, "utf8"));
    shaMatches(expectedSha, assertSha(payload.appSha, `${jsonPath} appSha`), jsonPath);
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
    await assertFile(command.logFile, `${prefix}.logFile`);
    if (command.exitFile) {
      const fromFile = await readExitCode(command.exitFile, prefix);
      if (fromFile !== command.exitCode) {
        throw new Error(`${prefix}: exitFile ${command.exitFile} содержит ${fromFile}, ожидался ${command.exitCode}`);
      }
    }
    if (name === "test" || name === "profile") {
      if (command.exitCode !== 0) {
        throw new Error(`${prefix}: обязательная команда должна завершиться с 0, получено ${command.exitCode}`);
      }
    }
    if (name === "testFull") {
      const log = await readFile(command.logFile, "utf8");
      if (command.exitCode === 0) {
        if (command.allowedFailures?.length) {
          throw new Error(`${prefix}: allowedFailures задан при exit 0`);
        }
        continue;
      }
      if (!Array.isArray(command.allowedFailures) || command.allowedFailures.length === 0) {
        throw new Error(`${prefix}: при ненулевом exit нужен явный allowedFailures`);
      }
      const seen = parseFailureFiles(log);
      const allowed = [...command.allowedFailures].map((item) => path.basename(item)).sort();
      const extra = seen.filter((item) => !allowed.includes(item));
      const missing = allowed.filter((item) => !seen.includes(item));
      if (extra.length || missing.length) {
        throw new Error(`${prefix}: расхождение падений: лишние=${extra.join(", ") || "—"}, нет в логе=${missing.join(", ") || "—"}`);
      }
    }
  }

  return { ok: true, expectedSha };
}

async function main() {
  const manifestPath = process.argv[2];
  if (!manifestPath) {
    console.error("Использование: node verify-acceptance-bundle.mjs <manifest.json>");
    process.exit(2);
  }
  const bundle = JSON.parse(await readFile(manifestPath, "utf8"));
  await verifyAcceptanceBundle(bundle);
  console.log(`acceptance-bundle: ok (${bundle.expectedSha})`);
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invoked) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}