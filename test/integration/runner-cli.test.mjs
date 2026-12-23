import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runRunnerCli } from "../../dev/runner-cli.mjs";
import { createRunnerRegistry, selectRunnerTests } from "../../dev/runner-selection.mjs";
import {
  FAIL,
  PASS,
  cliRegistryDocument,
  writeRegistryFile,
} from "../fixtures/runner-cli/registry-fixtures.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const runnerCliBin = path.join(root, "dev/runner-cli.mjs");

const PROJECT_SMOKE = "test/unit/smoke.test.mjs";

function parseListJson(stdout) {
  const trimmed = stdout.trim();
  if (!trimmed) return { files: [] };
  return JSON.parse(trimmed);
}

function profilesFromSelection(registry, files) {
  const profiles = {};
  for (const file of files) {
    profiles[file] = registry.byPath.get(file)?.executionProfile;
  }
  return profiles;
}

function registryFixture(t) {
  const tmp = mkdtempSync(path.join(tmpdir(), "f-logic-runner-cli-"));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const registryPath = path.join(tmp, "registry.json");
  writeRegistryFile(registryPath);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;

  const spawnCli = (args) =>
    spawnSync(process.execPath, [runnerCliBin, "--test-registry", registryPath, ...args], {
      cwd: root,
      env,
      encoding: "utf8",
      timeout: 60_000,
    });

  return { registryPath, spawnCli };
}

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

function isolatedRunFixture(t) {
  const cwd = mkdtempSync(path.join(tmpdir(), "f-logic-runner-cli-run-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(path.join(cwd, "test/fixtures/runner-cli"), { recursive: true });
  const registryPath = path.join(cwd, "registry.json");
  const passRel = "test/fixtures/runner-cli/pass.test.mjs";
  const failRel = "test/fixtures/runner-cli/fail.test.mjs";
  const orphanRel = "test/fixtures/runner-cli/orphan-on-disk.test.mjs";
  const unknownRel = "test/fixtures/runner-cli/missing.test.mjs";
  writeFileSync(
    path.join(cwd, passRel),
    `import test from "node:test";\ntest("PASS marker", () => { console.log("CLI_PASS_RAN"); });\n`,
  );
  writeFileSync(
    path.join(cwd, failRel),
    `import test from "node:test";\ntest("FAIL marker", () => { throw new Error("CLI_FAIL_RAN"); });\n`,
  );
  writeFileSync(
    path.join(cwd, orphanRel),
    `import test from "node:test";\ntest("ORPHAN marker", () => { console.log("CLI_ORPHAN_RAN"); });\n`,
  );
  writeFileSync(
    path.join(cwd, "test/fixtures/runner-cli/name-alpha.test.mjs"),
    `import test from "node:test";\ntest("ALPHA_ONLY", () => { console.log("CLI_ALPHA_RAN"); });\n`,
  );
  writeFileSync(
    path.join(cwd, "test/fixtures/runner-cli/name-beta.test.mjs"),
    `import test from "node:test";\ntest("BETA_ONLY", () => { console.log("CLI_BETA_RAN"); });\n`,
  );
  writeRegistryFile(registryPath, {
    entries: [
      { path: passRel, level: "unit", areas: ["cli-run"], executionProfile: "default" },
      { path: failRel, level: "integration", areas: ["cli-run"], executionProfile: "default" },
      {
        path: "test/fixtures/runner-cli/name-alpha.test.mjs",
        level: "unit",
        areas: ["cli-run"],
        executionProfile: "default",
      },
      {
        path: "test/fixtures/runner-cli/name-beta.test.mjs",
        level: "module",
        areas: ["cli-run"],
        executionProfile: "default",
      },
    ],
    dependencyMap: {},
  });
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;

  const spawnCli = (args) =>
    spawnSync(process.execPath, [runnerCliBin, "--test-registry", registryPath, ...args], {
      cwd,
      env,
      encoding: "utf8",
      timeout: 60_000,
    });

  return {
    cwd,
    passRel,
    failRel,
    orphanRel,
    unknownRel,
  alphaRel: "test/fixtures/runner-cli/name-alpha.test.mjs",
    betaRel: "test/fixtures/runner-cli/name-beta.test.mjs",
    spawnCli,
  };
}

test("RUN-02.03 — неизвестный уровень, опечатка флага, отсутствующий --file, пустое пересечение", (t) => {
  const { spawnCli } = registryFixture(t);
  const cases = [
    {
      args: ["--level", "bogus-level", "--list"],
      stderr: /неизвестн.*уровн/i,
      label: "неизвестный уровень",
    },
    {
      args: ["--levle", "unit", "--list"],
      stderr: /неизвестн.*флаг|неверн.*флаг/i,
      label: "опечатка флага",
    },
    {
      args: ["--file"],
      stderr: /--file|значен/i,
      label: "отсутствующий --file",
    },
    {
      args: ["--level", "unit", "--area", "cli-beta", "--list"],
      stderr: /пуст|пересечен/i,
      label: "пустое пересечение",
    },
  ];

  for (const { args, stderr, label } of cases) {
    const result = spawnCli(args);
    assert.notEqual(result.status, 0, `${label}: ожидается ненулевой код`);
    assert.match(result.stderr, stderr, `${label}: точный диагноз`);
    assert.doesNotMatch(result.stdout, new RegExp(PROJECT_SMOKE.replace(/\./g, "\\.")));
    assert.doesNotMatch(result.stdout + result.stderr, /ℹ tests \d+/, `${label}: нет скрытого полного прогона`);
  }
});

test("RUN-03.01 — диспетчер: PASS+FAIL ненулевой, затем только PASS нулевой", (t) => {
  const { passRel, failRel, spawnCli } = isolatedRunFixture(t);

  const both = spawnCli(["--file", passRel, "--file", failRel]);
  assert.notEqual(both.status, 0, both.stderr + both.stdout);
  assert.match(both.stdout, /CLI_PASS_RAN/);
  assert.match(both.stdout + both.stderr, /CLI_FAIL_RAN/);

  const passOnly = spawnCli(["--file", passRel]);
  assert.equal(passOnly.status, 0, passOnly.stderr + passOnly.stdout);
  assert.match(passOnly.stdout, /CLI_PASS_RAN/);
  assert.doesNotMatch(passOnly.stdout + passOnly.stderr, /CLI_FAIL_RAN/);
});

test("RUN-03.02 — shell и JS: --list совпадает с предвыборкой и профилями", async (t) => {
  const { registryPath, spawnCli } = registryFixture(t);
  const doc = cliRegistryDocument();
  const { registry } = createRunnerRegistry(doc.entries);
  const query = { levels: ["unit", "integration"], list: true };
  const expected = selectRunnerTests(registry, query);
  const expectedProfiles = profilesFromSelection(registry, expected.files);
  const argv = [
    "--test-registry",
    registryPath,
    "--level",
    "unit,integration",
    "--list",
    "--list-format",
    "json",
  ];

  const jsResult = await runRunnerCli(argv, { cwd: root });
  assert.equal(jsResult.exitCode, 0, jsResult.stderr);
  const jsPayload = parseListJson(jsResult.stdout);
  assert.deepEqual(
    [...jsPayload.files].map((row) => row.path).sort((a, b) => a.localeCompare(b, "en")),
    [...expected.files].sort((a, b) => a.localeCompare(b, "en")),
  );
  for (const row of jsPayload.files) {
    assert.equal(row.executionProfile, expectedProfiles[row.path]);
  }

  const shell = spawnCli(["--level", "unit,integration", "--list", "--list-format", "json"]);
  assert.equal(shell.status, jsResult.exitCode, shell.stderr);
  const shellPayload = parseListJson(shell.stdout);
  assert.deepEqual(shellPayload.files, jsPayload.files);
});

test("RUN-F1 — смешанная выборка не теряет файл", (t) => {
  const { passRel, failRel, orphanRel, unknownRel, spawnCli } = isolatedRunFixture(t);

  for (const args of [
    ["--file", passRel, "--file", unknownRel],
    ["--file", passRel, "--file", orphanRel],
    ["--file", passRel, "--file", unknownRel, "--list"],
    ["--file", passRel, "--file", orphanRel, "--list"],
  ]) {
    const result = spawnCli(args);
    assert.notEqual(result.status, 0, `ожидается ошибка до запуска: ${args.join(" ")}`);
    const badPath = args.includes(unknownRel) ? unknownRel : orphanRel;
    assert.match(result.stderr + result.stdout, new RegExp(badPath.replace(/\./g, "\\.")));
    assert.equal(countOccurrences(result.stdout, "CLI_PASS_RAN"), 0);
    assert.equal(countOccurrences(result.stdout, "CLI_ORPHAN_RAN"), 0);
  }

  const both = spawnCli(["--file", passRel, "--file", failRel]);
  assert.notEqual(both.status, 0);
  assert.equal(countOccurrences(both.stdout, "CLI_PASS_RAN"), 1);
  assert.match(both.stdout + both.stderr, /CLI_FAIL_RAN/);

  const dup = spawnCli(["--file", passRel, "--file", passRel]);
  assert.equal(dup.status, 0, dup.stderr + dup.stdout);
  assert.equal(countOccurrences(dup.stdout, "CLI_PASS_RAN"), 1);
});

test("RUN-F2 — файл и фактическое имя", (t) => {
  const { passRel, alphaRel, betaRel, spawnCli } = isolatedRunFixture(t);

  const missingName = spawnCli([
    "--file",
    alphaRel,
    "--file",
    betaRel,
    "--name",
    "ABSENT_NAME_MARKER",
  ]);
  assert.notEqual(missingName.status, 0);
  assert.match(missingName.stderr, /ABSENT_NAME_MARKER/);

  const alphaOnly = spawnCli(["--file", alphaRel, "--name", "ALPHA_ONLY"]);
  assert.equal(alphaOnly.status, 0, alphaOnly.stderr + alphaOnly.stdout);
  assert.match(alphaOnly.stdout, /CLI_ALPHA_RAN/);
  assert.doesNotMatch(alphaOnly.stdout, /CLI_BETA_RAN/);

  const betaOnly = spawnCli(["--file", betaRel, "--name", "BETA_ONLY"]);
  assert.equal(betaOnly.status, 0, betaOnly.stderr + betaOnly.stdout);
  assert.match(betaOnly.stdout, /CLI_BETA_RAN/);

  const listOnly = spawnCli(["--file", passRel, "--list"]);
  assert.equal(listOnly.status, 0);
  assert.match(listOnly.stdout, /pass\.test\.mjs/);
  assert.doesNotMatch(listOnly.stdout, /CLI_PASS_RAN/);

  const listWithName = spawnCli(["--file", passRel, "--list", "--name", "PASS marker"]);
  assert.equal(listWithName.status, 0, listWithName.stderr);
  const stderr = listWithName.stderr.trim();
  assert.ok(stderr.length > 0, "при --list и --name stderr обязан содержать диагностику ограничения");
  assert.match(stderr, /ограничен|не\s+подтвержд|не\s+исполня|нельзя\s+совмещ/i);
  assert.doesNotMatch(stderr, /^--name$/i);
  assert.match(listWithName.stdout, /pass\.test\.mjs/);
  assert.doesNotMatch(listWithName.stdout, /PASS marker/);
  assert.doesNotMatch(listWithName.stdout, /CLI_PASS_RAN/);
});