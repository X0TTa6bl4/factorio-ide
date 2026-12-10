import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  FULL_SUITE_BASELINE_407ED8B,
  failureMatchesBaseline,
} from "../../browser/performance/editor-timing/acceptance-baseline.mjs";
import {
  parseFailureScenarios,
  parseSpecSummary,
  verifyAcceptanceBundle,
} from "../../browser/performance/editor-timing/verify-acceptance-bundle.mjs";

async function tempDir() {
  const dir = path.join(os.tmpdir(), `f-logic-bundle-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  await mkdir(dir, { recursive: true });
  return dir;
}

function uiSample(view, lines, width) {
  return {
    kind: "ui",
    view,
    lines,
    wrap: true,
    width,
    repetitions: 3,
    formatButton: { status: "measured", completed: 3, attempted: 3 },
    format: { n: 3, median: [12, 8, 2, 1], max: [20, 10, 3, 2] },
    input: { n: 3, median: [8, 5, 1, 1], max: [12, 7, 2, 1] },
  };
}

async function writeTiming(filePath, appSha, view, lines) {
  const samples = view === "code"
    ? [uiSample("code", lines, 1024), uiSample("code", lines, 390)]
    : [uiSample("events", lines, 1024), uiSample("events", lines, 390)];
  await writeFile(filePath, `${JSON.stringify({
    appSha,
    harnessVersion: "0016-0001-3",
    samples,
    skipped: [],
  }, null, 2)}\n`);
}

function greenSpecFooter({ pass }) {
  return [
    `ℹ tests ${pass}`,
    "ℹ suites 0",
    `ℹ pass ${pass}`,
    "ℹ fail 0",
    "ℹ cancelled 0",
    "ℹ skipped 0",
    "ℹ duration_ms 1000",
    "",
  ].join("\n");
}

function fullLogForScenarios(scenarios) {
  const failCount = scenarios.length;
  const passCount = 842 - failCount;
  const lines = [
    `ℹ tests ${passCount + failCount}`,
    "ℹ suites 0",
    `ℹ pass ${passCount}`,
    `ℹ fail ${failCount}`,
    "ℹ cancelled 0",
    "ℹ skipped 0",
    "ℹ duration_ms 294881",
    "",
    "✖ failing tests:",
    "",
  ];
  for (const item of scenarios) {
    const baseline = FULL_SUITE_BASELINE_407ED8B.find((row) => row.file === item.file && row.title === item.title);
    const detail = item.logDetail ?? baseline?.logDetail ?? "";
    lines.push(`test at ${item.file}:1:1`);
    lines.push(`✖ ${item.title} (10ms)`);
    if (detail) {
      lines.push(detail);
    }
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

async function writeBundle(root, { expectedSha, codeSha, eventsSha, testFullExit = 1, fullLog = null }) {
  const codeJson = path.join(root, "code.json");
  const eventsJson = path.join(root, "events.json");
  await writeTiming(codeJson, codeSha, "code", 1200);
  await writeTiming(eventsJson, eventsSha, "events", 120);
  const testLog = path.join(root, "test.log");
  const profileLog = path.join(root, "profile.log");
  const fullLogPath = path.join(root, "full.log");
  await writeFile(testLog, `${greenSpecFooter({ pass: 633 })}\n`);
  await writeFile(profileLog, `${greenSpecFooter({ pass: 84 })}\n`);
  await writeFile(fullLogPath, fullLog ?? fullLogForScenarios(FULL_SUITE_BASELINE_407ED8B));
  await writeFile(path.join(root, "test.exit"), "0\n");
  await writeFile(path.join(root, "profile.exit"), "0\n");
  await writeFile(path.join(root, "full.exit"), `${testFullExit}\n`);
  return {
    expectedSha,
    timing: { codeJson, eventsJson },
    commands: {
      test: { exitCode: 0, exitFile: path.join(root, "test.exit"), logFile: testLog },
      profile: { exitCode: 0, exitFile: path.join(root, "profile.exit"), logFile: profileLog },
      testFull: {
        exitCode: testFullExit,
        exitFile: path.join(root, "full.exit"),
        logFile: fullLogPath,
      },
    },
  };
}

test("валидатор принимает стендовый JSON и полный базовый test:full", async () => {
  const dir = await tempDir();
  const sha = "a".repeat(40);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  await verifyAcceptanceBundle(bundle);
});

test("валидатор принимает непустое подмножество базовых падений", async () => {
  const dir = await tempDir();
  const sha = "a1".repeat(20);
  const subset = FULL_SUITE_BASELINE_407ED8B.slice(0, 3);
  const bundle = await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    fullLog: fullLogForScenarios(subset),
  });
  await verifyAcceptanceBundle(bundle);
});

test("валидатор отклоняет смешение SHA", async () => {
  const dir = await tempDir();
  const expected = "b".repeat(40);
  const bundle = await writeBundle(dir, {
    expectedSha: expected,
    codeSha: "c".repeat(40),
    eventsSha: expected,
  });
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /не совпадает/);
});

test("валидатор отклоняет medianMs и красный лог при exit 0", async () => {
  const dir = await tempDir();
  const sha = "d".repeat(40);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  const broken = JSON.parse(await readFile(bundle.timing.codeJson, "utf8"));
  broken.samples[0].format = { medianMs: 1 };
  await writeFile(bundle.timing.codeJson, `${JSON.stringify(broken, null, 2)}\n`);
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /нет медианы format/);

  const dir2 = await tempDir();
  const bundle2 = await writeBundle(dir2, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  await writeFile(bundle2.commands.test.logFile, "ℹ pass 633\nℹ fail 1\n✖ failing tests:\n");
  await assert.rejects(() => verifyAcceptanceBundle(bundle2), /сводки spec/);
});

test("валидатор отклоняет новый сценарий сверх базового набора", async () => {
  const dir = await tempDir();
  const sha = "e".repeat(40);
  const extra = [...FULL_SUITE_BASELINE_407ED8B, {
    file: "test/browser/circuit-page.test.mjs",
    title: "новый сценарий",
    logDetail: "  AssertionError: новый",
  }];
  const bundle = await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    fullLog: fullLogForScenarios(extra),
  });
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /неизвестное или неверное падение/);
});

test("валидатор отклоняет 11 падений как на 0093c5f относительно базы из семи", async () => {
  const dir = await tempDir();
  const sha = "e1".repeat(20);
  const extras = [
    {
      file: "test/browser/circuit-page.test.mjs",
      title: "зависание Worker не публикует B",
      logDetail: "  TimeoutError: wait",
    },
    {
      file: "test/browser/docs-implicit-acceptance.test.mjs",
      title: "лишнее падение документации",
      logDetail: "  AssertionError: fail",
    },
    {
      file: "test/browser/event-page.test.mjs",
      title: "лишнее падение событий",
      logDetail: "  AssertionError: fail",
    },
    {
      file: "test/browser/global-section-ui.test.mjs",
      title: "лишнее падение раздела",
      logDetail: "  AssertionError: fail",
    },
  ];
  const bundle = await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    fullLog: fullLogForScenarios([...FULL_SUITE_BASELINE_407ED8B, ...extras]),
  });
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /неизвестное или неверное падение|число падений/);
});

test("валидатор отклоняет подмену причины при том же пути и названии", async () => {
  const dir = await tempDir();
  const sha = "f".repeat(40);
  const swapped = FULL_SUITE_BASELINE_407ED8B.map((row) => (
    row.file === "test/browser/case-completion.test.mjs"
      ? { ...row, logDetail: "  AssertionError: assert.ok(false)" }
      : row
  ));
  const bundle = await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    fullLog: fullLogForScenarios(swapped),
  });
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /неизвестное или неверное падение/);
});

test("валидатор отклоняет замену одного configure-page другим при том же числе падений", async () => {
  const dir = await tempDir();
  const sha = "f1".repeat(20);
  const forged = FULL_SUITE_BASELINE_407ED8B.map((row) => (
    row.title === "редактор подсвечивает слова конфигурации и пути сигналов"
      ? {
        file: row.file,
        title: "одноимённые crude-oil различимы в таблице, фильтре и шаге назад",
        logDetail: FULL_SUITE_BASELINE_407ED8B[2].logDetail,
      }
      : row
  ));
  const bundle = await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    fullLog: fullLogForScenarios(forged),
  });
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /неизвестное|повтор базового|число падений/);
});

test("валидатор отклоняет allowedScenarios в манифесте", async () => {
  const dir = await tempDir();
  const sha = "ab".repeat(20);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  bundle.commands.testFull.allowedScenarios = FULL_SUITE_BASELINE_407ED8B;
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /allowedScenarios запрещено/);
});

test("валидатор отклоняет обрезанный зелёный лог и противоречивую сводку", async () => {
  const dir = await tempDir();
  const sha = "ac".repeat(20);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  await writeFile(bundle.commands.test.logFile, "ℹ pass 633\n");
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /сводки spec/);

  const dir2 = await tempDir();
  const bundle2 = await writeBundle(dir2, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  await writeFile(bundle2.commands.test.logFile, "ℹ tests 633\nℹ suites 0\nℹ pass 632\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ duration_ms 1\n");
  await assert.rejects(() => verifyAcceptanceBundle(bundle2), /противоречива/);
});

test("валидатор отклоняет пустой exit и несовпадение exitFile", async () => {
  const dir = await tempDir();
  const sha = "ad".repeat(20);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  await writeFile(bundle.commands.test.exitFile, "  \n");
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /пустое значение кода выхода/);

  const dir2 = await tempDir();
  const bundle2 = await writeBundle(dir2, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  await writeFile(bundle2.commands.testFull.exitFile, "1\n");
  bundle2.commands.testFull.exitCode = 0;
  await assert.rejects(() => verifyAcceptanceBundle(bundle2), /содержит 1, ожидался 0/);
});

test("валидатор отклоняет прерванный test:full со статусом 143", async () => {
  const dir = await tempDir();
  const sha = "c3".repeat(20);
  const bundle = await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 143,
    fullLog: "ℹ tests 100\nℹ pass 50\nℹ fail 0\nℹ cancelled 0\nℹ skipped 50\n",
  });
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /прерванный прогон/);
});

test("валидатор отклоняет некорректные медианы и счётчики кнопки", async () => {
  const dir = await tempDir();
  const sha = "ae".repeat(20);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  const broken = JSON.parse(await readFile(bundle.timing.codeJson, "utf8"));
  broken.samples[0].format.median = [null, "x"];
  await writeFile(bundle.timing.codeJson, `${JSON.stringify(broken, null, 2)}\n`);
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /format\[0\]/);

  const dir2 = await tempDir();
  const bundle2 = await writeBundle(dir2, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  const broken2 = JSON.parse(await readFile(bundle2.timing.codeJson, "utf8"));
  broken2.samples[0].formatButton = { status: "measured", completed: 2, attempted: 1 };
  await writeFile(bundle2.timing.codeJson, `${JSON.stringify(broken2, null, 2)}\n`);
  await assert.rejects(() => verifyAcceptanceBundle(bundle2), /кнопка 2\/1/);

  const dir3 = await tempDir();
  const bundle3 = await writeBundle(dir3, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  const broken3 = JSON.parse(await readFile(bundle3.timing.codeJson, "utf8"));
  broken3.samples[0].format.n = 1;
  await writeFile(bundle3.timing.codeJson, `${JSON.stringify(broken3, null, 2)}\n`);
  await assert.rejects(() => verifyAcceptanceBundle(bundle3), /неполная серия/);
});

test("валидатор отклоняет дубликат базового падения", async () => {
  const dir = await tempDir();
  const sha = "af".repeat(20);
  const dup = [
    FULL_SUITE_BASELINE_407ED8B[0],
    FULL_SUITE_BASELINE_407ED8B[0],
    ...FULL_SUITE_BASELINE_407ED8B.slice(1, 6),
  ];
  const bundle = await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    fullLog: fullLogForScenarios(dup),
  });
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /повтор базового/);
});

test("parseFailureScenarios извлекает путь, название и блок причины", () => {
  const log = fullLogForScenarios(FULL_SUITE_BASELINE_407ED8B);
  const parsed = parseFailureScenarios(log);
  assert.equal(parsed.length, FULL_SUITE_BASELINE_407ED8B.length);
  assert.equal(parsed[1].title, FULL_SUITE_BASELINE_407ED8B[1].title);
  assert.ok(failureMatchesBaseline(parsed[0], FULL_SUITE_BASELINE_407ED8B[0]));
  assert.ok(parsed[0].detail.includes("assert.ok(inside >= 0)"));
});

test("parseSpecSummary читает завершённую сводку", () => {
  const summary = parseSpecSummary(greenSpecFooter({ pass: 10 }));
  assert.deepEqual(summary, {
    tests: 10,
    pass: 10,
    fail: 0,
    cancelled: 0,
    skipped: 0,
  });
});