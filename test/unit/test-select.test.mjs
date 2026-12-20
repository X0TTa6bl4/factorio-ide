import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const runner = fileURLToPath(new URL("../../dev/test-select.mjs", import.meta.url));
const unit = "test/unit/sample.test.mjs";
const browser = "test/browser/sample.test.mjs";

// Изолированный набор исключает запуск тестов проекта даже при ошибке фильтра.
function fixture(t) {
  const cwd = mkdtempSync(path.join(tmpdir(), "f-logic-select-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const dir of ["test/unit", "test/browser"]) {
    mkdirSync(path.join(cwd, dir), { recursive: true });
  }
  writeFileSync(path.join(cwd, unit), `
    import test from "node:test";
    test("A+B (1)", () => {
      if (globalThis.browserSetup) throw Error("Лишний preload");
      console.log("UNIT_RAN");
    });
    test("A+B (1) ещё", () => { throw Error("NEIGHBOR_RAN"); });
  `);
  writeFileSync(path.join(cwd, "test/browser/playwright-test-setup.mjs"), "globalThis.browserSetup = true;");
  writeFileSync(path.join(cwd, "test/unit/empty.test.mjs"), "");
  writeFileSync(path.join(cwd, browser), `
    import test from "node:test";
    test("browser", () => {
      if (!globalThis.browserSetup) throw Error("Нет preload");
      console.log("BROWSER_RAN");
    });
  `);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return (...args) => spawnSync(process.execPath, [runner, ...args], {
    cwd, env, encoding: "utf8", timeout: 15_000,
  });
}

test("test:select --list объединяет файлы без дублей и не исполняет их", (t) => {
  const run = fixture(t);
  const result = run("--file", browser, "--file", unit, "--file", "./" + unit, "--list");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split("\n"), [unit, browser]);
});

test("test:select исполняет только точные имена и применяет preload только к browser", (t) => {
  const run = fixture(t);
  const result = run("--file", unit, "--file", browser, "--name", "A+B (1)", "--name", "browser");
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /UNIT_RAN/);
  assert.match(result.stdout, /BROWSER_RAN/);
  assert.doesNotMatch(result.stdout, /NEIGHBOR_RAN/);
});

test("test с путём ограничивает запуск файлом и возвращает ошибку упавшего теста", (t) => {
  const run = fixture(t);
  const ok = run(browser);
  assert.equal(ok.status, 0, ok.stderr + ok.stdout);
  assert.match(ok.stdout, /BROWSER_RAN/);
  assert.doesNotMatch(ok.stdout, /UNIT_RAN/);
  const failed = run(unit);
  assert.equal(failed.status, 1);
  assert.match(failed.stdout, /NEIGHBOR_RAN/);
});

test("повтор одного пути запускает файл один раз", (t) => {
  const run = fixture(t);
  const selected = run("--file", browser, "--file", "./" + browser);
  assert.equal(selected.status, 0, selected.stderr);
  assert.equal(selected.stdout.match(/BROWSER_RAN/g)?.length, 1);
});

test("пустая выборка, опечатка или отсутствующий файл отменяют весь запуск", (t) => {
  const run = fixture(t);
  for (const args of [
    [], ["--file"], ["--fiel", unit], ["--name", "A+B (1)"], [unit, "--name", ""],
    [browser, "test/unit/missing.test.mjs"], ["test/browser/playwright-test-setup.mjs"],
    ["test/unit/../../outside.test.mjs"],
  ]) {
    const result = run(...args);
    assert.equal(result.status, 2, args.join(" "));
    assert.ok(result.stderr.trim());
    assert.doesNotMatch(result.stdout, /UNIT_RAN|BROWSER_RAN|NEIGHBOR_RAN/);
  }
});

test("отсутствующее имя даёт ошибку даже при наличии других совпадений", (t) => {
  const run = fixture(t);
  for (const names of [["--name", "нет"], ["--name", "A+B (1)", "--name", "нет"]]) {
    const result = run(unit, ...names);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /нет/);
    assert.doesNotMatch(result.stdout, /NEIGHBOR_RAN|✔ test\/unit\//);
  }
});

test("пустой тестовый файл не засчитывается как успешная проверка", (t) => {
  const empty = fixture(t)("--file", "test/unit/empty.test.mjs");
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /нет тестов/);
});
