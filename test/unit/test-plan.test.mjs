import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { runPlan } from "../../dev/test-plan.mjs";

const first = {
  path: "test/unit/selection.test.mjs", fullName: "[A] one", id: "A",
  variant: "default", profile: "unit", repeat: 1, level: "unit", timeout: 30,
};
const second = { ...first, fullName: "[B] two", id: "B" };
const bodies = [
  'test("[A] one", () => mark("A"));',
  'test("[B] two", () => mark("B"));',
].join("\n");

function fixture(t, source = bodies) {
  const cwd = mkdtempSync(path.join(tmpdir(), "test-plan-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const at = (p) => path.join(cwd, p);
  mkdirSync(at("test/unit"), { recursive: true });
  writeFileSync(at(first.path), [
    'import test from "node:test";',
    'import { appendFileSync } from "node:fs";',
    'const mark = (id) => appendFileSync("calls", id);',
    source,
  ].join("\n"));
  const options = { cwd, eventsPath: at("events"), resultsPath: at("results") };
  return {
    at, options,
    run: (cases, timeout = 30) => runPlan({ schema: 1, runId: "test", revision: "local", timeout, cases }, options),
    calls: () => existsSync(at("calls")) ? readFileSync(at("calls"), "utf8") : "",
    events: () => readFileSync(at("events"), "utf8").trim().split("\n").map(JSON.parse),
  };
}

test("test:plan исполняет каждое назначенное тело один раз, сохраняет три списка ключей", async (t) => {
  const sample = fixture(t, bodies + '\ntest("[C] extra", () => mark("C"));');
  const { ok, summary } = await sample.run([first, second]);
  assert.equal(sample.calls(), "AB");
  assert.equal(ok, true);
  assert.equal(summary.assignedKeys.length, 2);
  assert.deepEqual(summary.discoveredKeys, summary.assignedKeys);
  assert.deepEqual(summary.finishedKeys, summary.assignedKeys);
  assert.deepEqual(sample.events().map(e => e.kind), ["plan", "start", "finish", "start", "finish", "end"]);
  assert.deepEqual(sample.events().map(e => e.seq), [1, 2, 3, 4, 5, 6]);
});

test("test:plan сравнивает каждое поле с декларацией до вызова тел", async (t) => {
  for (const [field, value] of Object.entries({
    variant: "other", profile: "browser", repeat: 2, level: "module", timeout: 1,
  })) {
    const sample = fixture(t);
    const result = await sample.run([first, { ...second, [field]: value }]);
    assert.equal(result.ok, false, field);
    assert.equal(sample.calls(), "", field);
    assert.equal(result.mismatch[0].kind, "field_" + field);
  }
});

test("test:plan отклоняет пустой план, повторное назначение и дубли деклараций", async (t) => {
  for (const [cases, source] of [[[], bodies], [[first, first], bodies], [[first], bodies + "\n" + bodies]]) {
    const sample = fixture(t, source);
    assert.equal((await sample.run(cases)).ok, false);
    assert.equal(sample.calls(), "");
  }
});

test("test:plan не позволяет пропустить падающее тело через окружение, продолжает после FAIL", async (t) => {
  const old = process.env.F_LOGIC_PLAN_FAST;
  process.env.F_LOGIC_PLAN_FAST = "1";
  t.after(() => {
    if (old === undefined) delete process.env.F_LOGIC_PLAN_FAST;
    else process.env.F_LOGIC_PLAN_FAST = old;
  });
  const sample = fixture(t, bodies.replace('mark("A")', '{ mark("A"); throw Error("bad"); }'));
  const { ok, summary } = await sample.run([first, second]);
  assert.equal(sample.calls(), "AB");
  assert.equal(ok, false);
  assert.equal(summary.fail, 1);
  assert.equal(summary.pass, 1);
});

test("test:plan не засчитывает пропуск, TODO, отсутствие события и поддельный TAP", async (t) => {
  for (const source of [
    'test("[A] one", {skip:true}, () => {});',
    'test("[A] one", {todo:true}, () => {});',
    'console.log("ok 1 - [A] one");\nprocess.exit(0);\n' + bodies,
  ]) {
    const sample = fixture(t, source);
    const { ok, summary } = await sample.run([first]);
    assert.equal(ok, false);
    assert.equal(summary.pass, 0);
    assert.equal(sample.events().at(-1).outcome, "FAILED");
  }
});

test("test:plan останавливает начатое тело и не запускает следующее при общем лимите", async (t) => {
  const sample = fixture(t, bodies.replace('mark("A")', 'new Promise(r => setTimeout(r, 3000))'));
  const { ok, summary } = await sample.run([first, second], 1);
  assert.equal(ok, false);
  assert.deepEqual(Object.values(summary.outcomes), ["CANCELLED", "MISSING"]);
  assert.equal(sample.calls(), "");
  assert.equal(sample.events().at(-1).outcome, "FAILED");
});

test("test:plan сохраняет чужие отчёты и отвергает совпадающие пути и ссылки", async (t) => {
  for (const kind of ["events", "results", "same", "link"]) {
    const sample = fixture(t);
    const existing = sample.at(kind);
    if (kind === "same") sample.options.resultsPath = sample.options.eventsPath;
    else if (kind === "link") {
      symlinkSync(sample.at("test"), existing);
      sample.options.resultsPath = sample.at("link/report");
    } else writeFileSync(existing, "foreign");
    await assert.rejects(sample.run([first]));
    if (kind === "events" || kind === "results") assert.equal(readFileSync(existing, "utf8"), "foreign");
    assert.equal(sample.calls(), "");
  }
});

test("test:plan принимает объявленный вариант, отдельно подтверждает исход исполненного тела", async (t) => {
  const sample = fixture(t, [
    "// plan-variant: advanced", "// plan-repeat: 2", "// plan-profile: local", "// plan-level: module",
    "test('[A] one', () => mark('A'));",
  ].join("\n"));
  const entry = { ...first, variant: "advanced", repeat: 2, profile: "local", level: "module" };
  const { ok, summary } = await sample.run([entry]);
  assert.equal(ok, true);
  assert.equal(sample.calls(), "A");
  assert.deepEqual(summary.finishedKeys, summary.assignedKeys);
});

test("test:plan отклоняет незаявленный дубль фактического события и подмену файла", async (t) => {
  const duplicate = fixture(t, bodies + '\ntest(["[A]", "one"].join(" "), () => mark("X"));');
  const result = await duplicate.run([first]);
  assert.equal(result.ok, false);
  assert.deepEqual(result.summary.finishedKeys, []);
  assert.equal(duplicate.calls(), "AX");
  const foreign = fixture(t, 'import "./other.mjs";\nif (false) {\n' + bodies + "\n}");
  writeFileSync(foreign.at("test/unit/other.mjs"), 'import test from "node:test";\ntest("[A] one", () => {});\n');
  assert.equal((await foreign.run([first])).ok, false);
});

test("test:plan не выходит за корень через путь и символическую ссылку", async (t) => {
  const sample = fixture(t);
  symlinkSync(sample.at("test/unit"), sample.at("test/other"));
  await assert.rejects(sample.run([{ ...first, path: "test/other/selection.test.mjs" }]));
  await assert.rejects(sample.run([{ ...first, path: "test/../test/unit/selection.test.mjs" }]));
  assert.equal(sample.calls(), "");
});

test("test:plan различает дедлайн кейса и лимит плана", async (t) => {
  const sample = fixture(t, '// plan-timeout: 1\n' + bodies.replace('mark("A")', 'new Promise(r => setTimeout(r, 3000))'));
  const result = await sample.run([{ ...first, timeout: 1 }, { ...second, timeout: 1 }]);
  assert.equal(result.ok, false);
  assert.deepEqual(Object.values(result.summary.outcomes), ["TIMEOUT", "PASS"]);
  assert.equal(sample.calls(), "B");
});

test("test:plan через CLI сохраняет входной план, отклоняет лишние опции и перезапись", t => {
  const sample = fixture(t);
  const input = JSON.stringify({schema: 1, runId: "cli", timeout: 30, cases: [first]});
  writeFileSync(sample.at("plan"), input);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const cli = (...args) => spawnSync(process.execPath, [
    path.resolve("dev/commands.mjs"), "test:plan", "--plan", "plan", ...args,
  ], { cwd: path.dirname(sample.at("plan")), env, encoding: "utf8" });
  assert.equal(cli("--events", "plan").status, 2);
  assert.equal(readFileSync(sample.at("plan"), "utf8"), input);
  assert.equal(cli("--events", "events", "--unknown").status, 2);
  assert.equal(sample.calls(), "");
  const outcome = cli("--events", "events", "--results", "results");
  assert.equal(outcome.status, 0, outcome.stderr);
  assert.equal(JSON.parse(readFileSync(sample.at("results"), "utf8")).ok, true);
  assert.equal(cli("--events", "events").status, 2);
  assert.equal(sample.calls(), "A");
});

test("f-logic при отказе Docker оставляет чужие файлы и контейнеры нетронутыми", t => {
  const sample = fixture(t);
  mkdirSync(sample.at("dev"));
  for (const file of ["versions.env", "f-logic"]) copyFileSync(path.resolve("dev", file), sample.at("dev/" + file));
  const existing = sample.at("test/unit/intentional-fail.test.mjs");
  writeFileSync(existing, "foreign");
  writeFileSync(sample.at("docker"), '#!/bin/sh\necho "$@" >> log\nexit 1\n', {mode: 0o755});
  const root = path.dirname(existing).replace(/\/test\/unit$/, "");
  const result = spawnSync("sh", ["dev/f-logic", "verify"], { cwd: root, env: { PATH: root + ":/usr/bin:/bin" } });
  assert.equal(result.status, 127);
  assert.equal(readFileSync(sample.at("log"), "utf8"), "info\n");
  assert.equal(readFileSync(existing, "utf8"), "foreign");
});

test("test:plan повторно сверяет вариант по завершившемуся файлу", async t => {
  const sample = fixture(t, [
    'test("[A] one", () => appendFileSync(new URL(import.meta.url), "\\n// plan-variant: changed\\n"));',
  ].join("\n"));
  const {ok, summary} = await sample.run([first]);
  assert.equal(ok, false);
  assert.equal(summary.pass, 0);
  assert.notDeepEqual(summary.assignedKeys, summary.finishedKeys);
});

test("test:plan при занятом имени контейнера завершается без очистки и повторов", t => {
  const sample = fixture(t);
  mkdirSync(sample.at("dev"));
  for (const file of ["versions.env", "f-logic"]) copyFileSync(path.resolve("dev", file), sample.at("dev/" + file));
  writeFileSync(sample.at("docker"), '#!/bin/sh\necho "$@" >> log\nif [ "$1" = run ]; then exit 125; fi\n', {mode: 0o755});
  const root = path.dirname(sample.at("log"));
  const result = spawnSync("sh", ["dev/f-logic", "test:plan", "--plan", "plan", "--events", "events"], {
    cwd: root, env: { PATH: root + ":/usr/bin:/bin", F_LOGIC_PLAN_FAST: "1" },
  });
  assert.equal(result.status, 125);
  const commands = readFileSync(sample.at("log"), "utf8").trim().split("\n");
  assert.deepEqual(commands.map(cmd => cmd.split(" ")[0]), ["info", "image", "run"]);
  assert.match(commands[2], /--rm .*--name f-logic-tests /);
  assert.doesNotMatch(commands[2], /F_LOGIC_PLAN_FAST/);
});
