import { spawn } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const command = process.argv[2] ?? "test";

const DISCOVERY_EXCLUDED_PREFIXES = ["test/fixtures/"];
const DISCOVERY_EXCLUDED_BASENAMES = new Set(["fail.test.mjs"]);
const EDITOR_TIMING_SERIES_GLOB = "test/browser/performance/editor-timing/";

function isDiscoveryExcluded(relativePath) {
  const posix = relativePath.split(path.sep).join("/");
  if (DISCOVERY_EXCLUDED_PREFIXES.some((prefix) => posix.startsWith(prefix))) return true;
  const base = posix.split("/").pop();
  if (DISCOVERY_EXCLUDED_BASENAMES.has(base)) return true;
  if (posix.startsWith(EDITOR_TIMING_SERIES_GLOB)) return true;
  return false;
}

function discoverRootOrExit(directory, options = {}) {
  const absolute = path.join(root, directory);
  if (!existsSync(absolute)) {
    if (options.optionalAbsent) return null;
    console.error(`Отсутствует обязательный каталог: ${directory}`);
    process.exit(1);
  }
  let stat;
  try {
    stat = statSync(absolute);
  } catch (error) {
    console.error(`Ошибка обхода ${directory}: ${error.message}`);
    process.exit(1);
  }
  if (!stat.isDirectory()) {
    console.error(`Ошибка обхода ${directory}: ENOTDIR (not a directory)`);
    process.exit(1);
  }
  return absolute;
}

function testFiles(directory, options = {}) {
  const absolute = discoverRootOrExit(directory, options);
  if (absolute === null) return [];
  const result = [];
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...testFiles(relative));
    else if (entry.name.endsWith(".test.mjs") && !isDiscoveryExcluded(relative)) result.push(relative);
  }
  return result;
}

function run(args) {
  return new Promise((resolve) => {
    const child = spawn(args[0], args.slice(1), {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    });
    child.on("error", () => resolve(127));
    child.on("exit", (code, signal) => resolve(signal ? 1 : (code ?? 1)));
  });
}

function runTests(directory, options = {}) {
  const files = testFiles(directory);
  if (files.length === 0) {
    console.error(`Нет тестов в ${directory}`);
    return Promise.resolve(1);
  }
  const prefix = options.playwrightSetup
    ? ["node", "--import=./test/browser/playwright-test-setup.mjs", "--test", "--test-reporter=spec"]
    : ["node", "--test", "--test-reporter=spec"];
  return run([...prefix, ...files]);
}

if (command === "test") {
  let code = 0;
  code ||= await runTests("test/unit");
  code ||= await runTests("test/module");
  code ||= await runTests("test/viewmodel");
  code ||= await runTests("test/contract");
  process.exit(code);
}

if (command === "test:browser") {
  process.exit(await runTests("test/browser", { playwrightSetup: true }));
}

if (command === "test:editor-timing") {
  const extra = process.argv.slice(3);
  process.exit(await run(["node", "test/browser/performance/editor-timing/run-editor-timing.mjs", ...extra]));
}

if (command === "serve") {
  process.exit(await run(["node", "dev/server.mjs"]));
}

if (command === "test:select") {
  const { runRunnerCli } = await import("./runner-cli.mjs");
  try {
    const result = await runRunnerCli(process.argv.slice(3));
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    process.exit(result.exitCode);
  } catch (error) {
    console.error(error.message);
    process.exit(error.exitCode ?? 2);
  }
}

if (command === "test:full") {
  const include = [
    "--include=dev/smoke/**/*.js",
    "--include=dev/sample/**/*.js",
  ];
  if (existsSync(path.join(root, "src"))) include.push("--include=src/**/*.js");
  const fullFiles = [
    ...testFiles("test/unit"),
    ...testFiles("test/browser"),
    ...testFiles("test/module"),
    ...testFiles("test/viewmodel"),
    ...testFiles("test/contract"),
    ...testFiles("test/ui-component"),
    ...testFiles("test/integration"),
    ...testFiles("test/e2e", { optionalAbsent: true }),
    ...testFiles("test/performance"),
  ];
  if (fullFiles.length === 0) {
    console.error("Полный набор: нет тестовых файлов в обязательных корнях");
    process.exit(1);
  }
  const code = await run([
    "c8",
    "--all",
    ...include,
    "--exclude=test/**",
    "--exclude=dev/artifacts/**",
    "--reporter=text",
    "--reporter=lcov",
    "--reporter=html",
    "--reports-dir=dev/artifacts/coverage",
    "node",
    "--import=./test/browser/playwright-test-setup.mjs",
    "--test",
    "--test-concurrency=1",
    "--test-reporter=spec",
    ...fullFiles,
  ]);
  if (code !== 0) process.exit(code);
  await import("./check-coverage.mjs");
  process.exit(0);
}

console.error(`Неизвестная команда: ${command}`);
console.error("Ожидается test, test:select, test:browser, test:editor-timing, test:full или serve.");
process.exit(2);
