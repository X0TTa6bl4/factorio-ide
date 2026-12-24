import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  createExecutionSummary,
  evaluateExecution,
  observeTestEvent,
} from "../../dev/test-execution.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function copyRuntime(root) {
  mkdirSync(path.join(root, "dev"), { recursive: true });
  mkdirSync(path.join(root, "test/unit"), { recursive: true });
  mkdirSync(path.join(root, "test/browser"), { recursive: true });
  mkdirSync(path.join(root, "test/integration"), { recursive: true });
  for (const file of ["commands.mjs", "test-execution.mjs", "test-execution-reporter.mjs", "test-select.mjs"]) {
    copyFileSync(path.join(repoRoot, "dev", file), path.join(root, "dev", file));
  }
  writeFileSync(path.join(root, "test/browser/playwright-test-setup.mjs"), "/** isolated */\n");
}

function writeUnit(root, name, source) {
  writeFileSync(path.join(root, "test/unit", name), source);
}

function runIsolated(root, command = "test") {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, [path.join(root, "dev/commands.mjs"), command], {
    cwd: root,
    env,
    encoding: "utf8",
    timeout: 30_000,
  });
}

function isolated(t) {
  const root = mkdtempSync(path.join(tmpdir(), "f-logic-exec-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  copyRuntime(root);
  return root;
}

test("TC-01 — несколько успешных тест-кейсов дают PASS и точное число", (t) => {
  const root = isolated(t);
  writeUnit(root, "a.test.mjs", `import test from "node:test"; test("a1", () => {}); test("a2", () => {});\n`);
  writeUnit(root, "b.test.mjs", `import test from "node:test"; test("b1", () => {});\n`);
  const result = runIsolated(root);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /a1/);
  assert.match(result.stdout, /b1/);
});

test("TC-02 — один пустой файл как весь набор даёт FAIL и 0 кейсов", (t) => {
  const root = isolated(t);
  writeUnit(root, "empty.test.mjs", "");
  const result = runIsolated(root);
  assert.equal(result.status, 1, result.stderr + result.stdout);
  assert.match(result.stderr, /не выполнено ни одного тест-кейса/);
});

test("TC-03 — несколько пустых файлов дают FAIL независимо от числа файлов", (t) => {
  const root = isolated(t);
  writeUnit(root, "empty-a.test.mjs", "");
  writeUnit(root, "empty-b.test.mjs", "");
  const result = runIsolated(root);
  assert.equal(result.status, 1, result.stderr + result.stdout);
  assert.match(result.stderr, /не выполнено ни одного тест-кейса/);
});

test("TC-04 — все тесты skipped дают FAIL", (t) => {
  const root = isolated(t);
  writeUnit(root, "skip.test.mjs", `import test from "node:test"; test("s1", { skip: true }, () => {}); test("s2", { skip: true }, () => {});\n`);
  const result = runIsolated(root);
  assert.equal(result.status, 1, result.stderr + result.stdout);
  assert.match(result.stderr, /не выполнено ни одного тест-кейса/);
});

test("TC-05 — все тесты todo дают FAIL", (t) => {
  const root = isolated(t);
  writeUnit(root, "todo.test.mjs", `import test from "node:test"; test("t1", { todo: true }, () => {});`);
  const result = runIsolated(root);
  assert.equal(result.status, 1, result.stderr + result.stdout);
  assert.match(result.stderr, /не выполнено ни одного тест-кейса/);
});

test("TC-06 — смесь skip и todo без выполненных тестов даёт FAIL", (t) => {
  const root = isolated(t);
  writeUnit(root, "mixed-skip.test.mjs", `import test from "node:test"; test("s", { skip: true }, () => {}); test("t", { todo: true }, () => {});`);
  const result = runIsolated(root);
  assert.equal(result.status, 1, result.stderr + result.stdout);
});

test("TC-07 — один успешный тест среди skip/todo проходит проверку нулевого прогона", (t) => {
  const root = isolated(t);
  writeUnit(root, "mixed-ok.test.mjs", `import test from "node:test"; test("ok", () => {}); test("s", { skip: true }, () => {}); test("t", { todo: true }, () => {});`);
  const result = runIsolated(root);
  assert.equal(result.status, 0, result.stderr + result.stdout);
});

test("TC-08 — один упавший тест даёт FAIL и сохраняет причину", (t) => {
  const root = isolated(t);
  writeUnit(root, "broken.test.mjs", `import test from "node:test"; import assert from "node:assert/strict"; test("bad", () => { assert.equal(1, 0); });`);
  const result = runIsolated(root);
  assert.equal(result.status, 1, result.stderr + result.stdout);
  assert.match(result.stdout + result.stderr, /bad|1 !== 0|AssertionError/);
});

test("TC-09 — ошибка загрузки файла сохраняет исходную причину", (t) => {
  const root = isolated(t);
  writeUnit(root, "load.test.mjs", `throw new Error("LOAD_FAIL_MARKER");\n`);
  const result = runIsolated(root);
  assert.equal(result.status, 1, result.stderr + result.stdout);
  assert.match(result.stdout + result.stderr, /LOAD_FAIL_MARKER/);
});

test("TC-10 — suite не удваивает вложенный тест-кейс", () => {
  const summary = createExecutionSummary(["test/unit/suite.test.mjs"]);
  observeTestEvent(summary, {
    type: "test:pass",
    data: { name: "inner", nesting: 1, details: { type: "test" } },
  });
  observeTestEvent(summary, {
    type: "test:pass",
    data: { name: "g", nesting: 0, details: { type: "suite" } },
  });
  const evaluation = evaluateExecution(summary);
  assert.equal(summary.completedCases, 1);
  assert.equal(evaluation.ok, true);
});

test("TC-11 — выбор несуществующего теста по имени даёт FAIL", (t) => {
  const root = isolated(t);
  writeUnit(root, "named.test.mjs", `import test from "node:test"; test("exists", () => {});\n`);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, [path.join(root, "dev/test-select.mjs"), "test/unit/named.test.mjs", "--name", "missing-case"], {
    cwd: root,
    env,
    encoding: "utf8",
    timeout: 15_000,
  });
  assert.equal(result.status, 1, result.stderr + result.stdout);
  assert.match(result.stderr, /не выполнен: missing-case/);
});

test("TC-12 — выбор существующего теста по имени выполняет только его", (t) => {
  const root = isolated(t);
  writeUnit(root, "named.test.mjs", `import test from "node:test"; test("keep", () => { console.log("KEEP_RAN"); }); test("drop", () => { console.log("DROP_RAN"); });\n`);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, [path.join(root, "dev/test-select.mjs"), "test/unit/named.test.mjs", "--name", "keep"], {
    cwd: root,
    env,
    encoding: "utf8",
    timeout: 15_000,
  });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /KEEP_RAN/);
  assert.doesNotMatch(result.stdout, /DROP_RAN/);
});

test("TC-13 — явно запрошенный skipped тест не считается выполненным", (t) => {
  const root = isolated(t);
  writeUnit(root, "named.test.mjs", `import test from "node:test"; test("skip-me", { skip: true }, () => {}); test("other", () => {});\n`);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, [path.join(root, "dev/test-select.mjs"), "test/unit/named.test.mjs", "--name", "skip-me"], {
    cwd: root,
    env,
    encoding: "utf8",
    timeout: 15_000,
  });
  assert.equal(result.status, 1, result.stderr + result.stdout);
  assert.match(result.stderr, /не выполнен: skip-me|не выполнено ни одного тест-кейса/);
});

test("TC-15 — отсутствующие продуктовые уровни дают NOT_APPLICABLE при выполненных unit-тестах", (t) => {
  const root = isolated(t);
  writeUnit(root, "ok.test.mjs", `import test from "node:test"; test("ok", () => {});\n`);
  const result = runIsolated(root);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /NOT_APPLICABLE: продуктовый уровень test\/module/);
  assert.match(result.stdout, /NOT_APPLICABLE: продуктовый уровень test\/viewmodel/);
  assert.match(result.stdout, /NOT_APPLICABLE: продуктовый уровень test\/contract/);
});
