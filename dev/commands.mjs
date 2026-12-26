import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateExecution, runNodeTestFiles } from "./test-execution.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const command = process.argv[2] ?? "test";

const DISCOVERY_EXCLUDED_PREFIXES = ["test/fixtures/"];
const DISCOVERY_EXCLUDED_BASENAMES = new Set(["fail.test.mjs"]);
const EDITOR_TIMING_SERIES_GLOB = "test/browser/performance/editor-timing/";

const PRODUCT_ROOTS = new Set([
  "test/module",
  "test/viewmodel",
  "test/contract",
  "test/ui-component",
  "test/performance",
  "test/e2e",
]);

function isDiscoveryExcluded(relativePath) {
  const posix = relativePath.split(path.sep).join("/");
  if (DISCOVERY_EXCLUDED_PREFIXES.some((prefix) => posix.startsWith(prefix))) return true;
  const base = posix.split("/").pop();
  if (DISCOVERY_EXCLUDED_BASENAMES.has(base)) return true;
  if (posix.startsWith(EDITOR_TIMING_SERIES_GLOB)) return true;
  return false;
}

function isProductRoot(directory) {
  const posix = directory.split(path.sep).join("/");
  return [...PRODUCT_ROOTS].some((rootName) => posix === rootName || posix.startsWith(`${rootName}/`));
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
  const product = options.product ?? isProductRoot(directory);
  const absolute = discoverRootOrExit(directory, { optionalAbsent: product || options.optionalAbsent });
  if (absolute === null) return [];
  const result = [];
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...testFiles(relative, { product }));
    else if (entry.name.endsWith(".test.mjs") && !isDiscoveryExcluded(relative)) result.push(relative);
  }
  return result;
}

function run(args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(args[0], args.slice(1), {
      cwd: root,
      stdio: "inherit",
      env: options.env ?? process.env,
    });
    child.on("error", () => resolve(127));
    child.on("exit", (code, signal) => resolve(signal ? 1 : (code ?? 1)));
  });
}

async function runTests(directory, options = {}) {
  const product = options.product ?? isProductRoot(directory);
  const files = testFiles(directory, { product });
  if (files.length === 0) {
    if (product) {
      console.log(`NOT_APPLICABLE: продуктовый уровень ${directory} ещё не реализован`);
      return { code: 0, executed: 0 };
    }
    console.error(`FAIL: обязательный инфраструктурный уровень ${directory} пуст`);
    return { code: 1, executed: 0 };
  }
  const execArgv = options.playwrightSetup ? ["--import=./test/browser/playwright-test-setup.mjs"] : [];
  const result = await runNodeTestFiles({ files, cwd: root, execArgv });
  if (!result.evaluation.ok) {
    for (const reason of result.evaluation.reasons) console.error(reason);
  }
  return { code: result.code, executed: result.summary.completedCases, summary: result.summary };
}

function finishRun(results) {
  const executed = results.reduce((sum, item) => sum + item.executed, 0);
  const code = results.reduce((acc, item) => acc || item.code, 0);
  if (code !== 0) process.exit(code);
  if (executed === 0) {
    console.error("FAIL: за обязательный прогон не выполнено ни одного тест-кейса");
    process.exit(1);
  }
  process.exit(0);
}

if (command === "test") {
  const results = [];
  results.push(await runTests("test/unit"));
  results.push(await runTests("test/module", { product: true }));
  results.push(await runTests("test/viewmodel", { product: true }));
  results.push(await runTests("test/contract", { product: true }));
  finishRun(results);
}

if (command === "test:browser") {
  finishRun([await runTests("test/browser", { playwrightSetup: true })]);
}

if (command === "test:editor-timing") {
  console.error("FAIL: набор test:editor-timing отсутствует");
  process.exit(1);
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

  function takeLevel(directory, product) {
    const files = testFiles(directory, { product });
    if (files.length === 0) {
      if (product) {
        console.log(`NOT_APPLICABLE: продуктовый уровень ${directory} ещё не реализован`);
        return [];
      }
      console.error(`FAIL: обязательный инфраструктурный уровень ${directory} пуст`);
      process.exit(1);
    }
    return files;
  }
  const fullFiles = [
    ...takeLevel("test/unit", false),
    ...takeLevel("test/browser", false),
    ...takeLevel("test/module", true),
    ...takeLevel("test/viewmodel", true),
    ...takeLevel("test/contract", true),
    ...takeLevel("test/ui-component", true),
    ...takeLevel("test/integration", false),
    ...takeLevel("test/e2e", true),
    ...takeLevel("test/performance", true),
  ];
  if (fullFiles.length === 0) {
    console.error("FAIL: за обязательный прогон не выполнено ни одного теста");
    process.exit(1);
  }
  const summaryDir = mkdtempSync(path.join(tmpdir(), "f-logic-full-summary-"));
  const summaryPath = path.join(summaryDir, "summary.json");
  const coverageCode = await run([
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
    "--test-reporter-destination=stdout",
    "--test-reporter=./dev/test-execution-reporter.mjs",
    `--test-reporter-destination=${summaryPath}`,
    ...fullFiles,
  ], { env: { ...process.env, F_LOGIC_TEST_FILES: JSON.stringify(fullFiles) } });
  let summary;
  try {
    summary = JSON.parse(readFileSync(summaryPath, "utf8"));
  } catch (error) {
    rmSync(summaryDir, { recursive: true, force: true });
    console.error(`FAIL: не удалось прочитать события выполнения: ${error.message}`);
    process.exit(coverageCode !== 0 ? coverageCode : 1);
  }
  rmSync(summaryDir, { recursive: true, force: true });
  const evaluation = evaluateExecution(summary);
  if (coverageCode !== 0) process.exit(coverageCode);
  if (!evaluation.ok) {
    for (const reason of evaluation.reasons) console.error(reason);
    process.exit(1);
  }
  await import("./check-coverage.mjs");
  process.exit(0);
}

if (command === "test:plan") {
  const { runPlanCli } = await import("./test-plan-cli.mjs");
  try {
    const result = await runPlanCli(process.argv.slice(3));
    process.exitCode = result.exitCode;
  } catch (error) {
    console.error(error.message);
    process.exitCode = error.exitCode ?? 2;
  }
} else {
  console.error(`Неизвестная команда: ${command}`);
  console.error("Ожидается test, test:plan, test:select, test:browser, test:editor-timing, test:full или serve.");
  process.exitCode = 2;
}
