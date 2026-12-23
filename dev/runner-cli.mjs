/**
 * CLI выбора тестов по реестру (0023/0002/0200).
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { run } from "node:test";
import { spec } from "node:test/reporters";
import { parseArgs } from "node:util";
import { createRunnerRegistry, selectRunnerTests, validateRunnerRegistry } from "./runner-selection.mjs";
import { loadProjectTestRegistry } from "./runner-test-registry.mjs";

const KNOWN_LEVELS = new Set([
  "unit",
  "module",
  "viewmodel",
  "contract",
  "ui-component",
  "integration",
  "e2e",
  "performance",
]);

const CLI_OPTIONS = {
  "test-registry": { type: "string" },
  level: { type: "string" },
  area: { type: "string", multiple: true },
  file: { type: "string", multiple: true },
  changed: { type: "string", multiple: true },
  list: { type: "boolean" },
  "list-format": { type: "string" },
  name: { type: "string", multiple: true },
};

class CliError extends Error {
  constructor(exitCode, message) {
    super(message);
    this.exitCode = exitCode;
  }
}

function splitCsv(value) {
  return value.split(",").map((part) => part.trim()).filter(Boolean);
}

function parseCli(argv) {
  try {
    return parseArgs({
      args: argv,
      options: CLI_OPTIONS,
      strict: true,
      allowPositionals: false,
    });
  } catch (error) {
    if (error?.code === "ERR_PARSE_ARGS_UNKNOWN_OPTION") {
      throw new CliError(2, `Неизвестный или неверный флаг: ${error.option}`);
    }
    if (error?.code === "ERR_PARSE_ARGS_INVALID_OPTION_VALUE") {
      const option = error?.option ?? "опции";
      if (option === "file") {
        throw new CliError(2, "Укажите значение для --file");
      }
      throw new CliError(2, `Отсутствует значение для --${option}`);
    }
    throw error;
  }
}

function loadRegistryDocument(registryPath, cwd) {
  if (registryPath) {
    const text = readFileSync(path.resolve(cwd, registryPath), "utf8");
    return JSON.parse(text);
  }
  return loadProjectTestRegistry(cwd);
}

function buildQuery(values) {
  const query = {};

  if (values.level) {
    const levels = splitCsv(values.level);
    for (const level of levels) {
      if (!KNOWN_LEVELS.has(level)) {
        throw new CliError(2, `Неизвестное значение уровня: ${level}`);
      }
    }
    query.levels = levels;
  }

  if (values.area?.length) query.areas = [...values.area];

  if (values.file?.length) query.files = [...values.file];

  if (values.changed?.length) query.changed = [...values.changed];

  if (values.list) query.list = true;

  return query;
}

function ensureQueryPresent(query) {
  const hasFilter =
    query.levels?.length ||
    query.areas?.length ||
    query.files?.length ||
    query.changed?.length;
  if (!hasFilter) {
    throw new CliError(2, "Укажите --level, --area, --file или --changed.");
  }
}

function ensureRegisteredFileSelection(files, registry, pathsOnDisk = []) {
  if (!files?.length) return;

  const { errors: orphanErrors } = validateRunnerRegistry(registry, { pathsOnDisk });
  const orphanByPath = new Map(orphanErrors.map((error) => [error.path, error.message]));

  for (const filePath of [...new Set(files)]) {
    if (orphanByPath.has(filePath)) {
      throw new CliError(2, orphanByPath.get(filePath));
    }
    if (!registry.byPath.has(filePath)) {
      throw new CliError(2, `Тест не зарегистрирован в реестре: ${filePath}`);
    }
  }
}

const LIST_NAME_LIMITATION =
  "Режим --list не подтверждает имена тестов; фильтр --name не исполняется при выводе списка.\n";

function formatListOutput(selection, registry, listFormat) {
  if (listFormat === "json") {
    const payload = {
      files: selection.files.map((filePath) => ({
        path: filePath,
        executionProfile: registry.byPath.get(filePath)?.executionProfile ?? "default",
      })),
    };
    return `${JSON.stringify(payload)}\n`;
  }
  return `${selection.files.join("\n")}\n`;
}

function usesBrowserProfile(filePath, registry) {
  const profile = registry.byPath.get(filePath)?.executionProfile;
  return profile === "browser" || filePath.startsWith("test/browser/");
}

async function runTestFiles(files, registry, cwd, names) {
  const namePatterns = names.map(
    (name) => "^" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$",
  );
  const groups = [
    { files: files.filter((f) => !usesBrowserProfile(f, registry)), execArgv: [] },
    {
      files: files.filter((f) => usesBrowserProfile(f, registry)),
      execArgv: ["--import=./test/browser/playwright-test-setup.mjs"],
    },
  ];

  let failed = false;
  const missing = new Set(names);

  for (const { files: groupFiles, execArgv } of groups) {
    if (!groupFiles.length) continue;
    const tests = run({
      cwd,
      files: groupFiles,
      concurrency: 1,
      execArgv,
      testNamePatterns: namePatterns.length ? namePatterns : undefined,
    });

    let hasEmptyFile = false;
    const results = tests.filter(({ type, data }) => {
      if (type === "test:pass" && data.line === 1 && data.column === 1 && groupFiles.includes(data.name)) {
        hasEmptyFile = true;
        if (!names.length) {
          failed = true;
        }
        return false;
      }
      if (hasEmptyFile && type === "test:diagnostic" && !data.file) return false;
      if (type === "test:fail") failed = true;
      if ((type === "test:pass" || type === "test:fail") && !data.skip && !data.todo) {
        missing.delete(data.name);
      }
      return true;
    });
    for await (const chunk of results.compose(spec)) {
      process.stdout.write(chunk);
    }
  }

  for (const name of missing) {
    process.stderr.write(`Тест не выполнен: ${name}\n`);
  }
  return failed || missing.size ? 1 : 0;
}

/**
 * @param {string[]} argv
 * @param {{ cwd?: string }} [options]
 */
export async function runRunnerCli(argv, options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const parsed = parseCli(argv);
  const { values } = parsed;
  const query = buildQuery(values);
  ensureQueryPresent(query);

  const document = loadRegistryDocument(values["test-registry"], cwd);
  const { registry, errors } = createRunnerRegistry(document.entries ?? []);
  if (errors.length > 0) {
    throw new CliError(2, errors[0].message);
  }

  if (query.files?.length) {
    ensureRegisteredFileSelection(query.files, registry, query.files);
  }

  const dependencyMap = document.dependencyMap ?? {};
  const selection = selectRunnerTests(registry, query, dependencyMap);

  if (selection.files.length === 0) {
    throw new CliError(2, "Пустое пересечение фильтров уровня и области");
  }

  const listFormat = values["list-format"] ?? "paths";
  const names = values.name ?? [];
  for (const name of names) {
    if (!name.trim()) throw new CliError(2, "Пустое имя теста в --name.");
  }

  if (selection.listOnly) {
    let stderr = selection.reason ? `${selection.reason}\n` : "";
    if (names.length > 0) {
      stderr += LIST_NAME_LIMITATION;
    }
    return {
      exitCode: 0,
      stdout: formatListOutput(selection, registry, listFormat),
      stderr,
      selection,
    };
  }

  const exitCode = await runTestFiles(selection.files, registry, cwd, names);
  return {
    exitCode,
    stdout: "",
    stderr: selection.reason ? `${selection.reason}\n` : "",
    selection,
  };
}

async function main() {
  try {
    const result = await runRunnerCli(process.argv.slice(2));
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    process.exit(result.exitCode);
  } catch (error) {
    const exitCode = error instanceof CliError ? error.exitCode : 2;
    console.error(error.message);
    process.exit(exitCode);
  }
}

if (process.argv[1]?.endsWith("runner-cli.mjs")) {
  main();
}