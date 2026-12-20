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
  ACCEPTANCE_PROFILE_TEST_FILES,
  sha256FileContent,
} from "../../browser/performance/editor-timing/acceptance-command-roles.mjs";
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

function stripCaptureConfirmation(bundle) {
  delete bundle.captureId;
  for (const command of Object.values(bundle.commands)) {
    delete command.recordFile;
  }
  return bundle;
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

function profileSpecLog(pass = 84) {
  const lines = [];
  for (const file of ACCEPTANCE_PROFILE_TEST_FILES) {
    lines.push(`# Subtest: ${file}`);
    lines.push(`✔ smoke (${pass}ms)`);
    lines.push("");
  }
  return `${lines.join("\n")}${greenSpecFooter({ pass })}`;
}

async function refreshCaptureRecords(bundle) {
  for (const command of Object.values(bundle.commands)) {
    if (!command.recordFile) continue;
    const record = JSON.parse(await readFile(command.recordFile, "utf8"));
    record.logSha256 = sha256FileContent(await readFile(command.logFile));
    record.exitSha256 = sha256FileContent(await readFile(command.exitFile));
    await writeFile(command.recordFile, `${JSON.stringify(record, null, 2)}\n`);
  }
}

async function writeCaptureRecord(root, name, role, ctx) {
  const recordPath = path.join(root, `${name}.record.json`);
  const logBytes = await readFile(ctx.logFile);
  const exitBytes = await readFile(ctx.exitFile);
  const record = {
    captureId: ctx.captureId,
    appSha: ctx.appSha,
    role,
    logFile: path.basename(ctx.logFile),
    exitFile: path.basename(ctx.exitFile),
    exitCode: ctx.exitCode,
    logSha256: sha256FileContent(logBytes),
    exitSha256: sha256FileContent(exitBytes),
    command: ctx.command ?? `node --test ${name}`,
  };
  if (role === "profile") {
    record.testFiles = [...ACCEPTANCE_PROFILE_TEST_FILES];
  }
  await writeFile(recordPath, `${JSON.stringify(record, null, 2)}\n`);
  return recordPath;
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

async function writeBundle(root, {
  expectedSha,
  codeSha,
  eventsSha,
  testFullExit = 0,
  fullLog = null,
  captureId = null,
}) {
  const codeJson = path.join(root, "code.json");
  const eventsJson = path.join(root, "events.json");
  await writeTiming(codeJson, codeSha, "code", 1200);
  await writeTiming(eventsJson, eventsSha, "events", 120);
  const testLog = path.join(root, "test.log");
  const profileLog = path.join(root, "profile.log");
  const fullLogPath = path.join(root, "full.log");
  await writeFile(testLog, `${greenSpecFooter({ pass: 646 })}\n`);
  await writeFile(profileLog, profileSpecLog(84));
  const defaultFullLog = testFullExit === 0
    ? `${greenSpecFooter({ pass: 921 })}\n`
    : fullLogForScenarios(FULL_SUITE_BASELINE_407ED8B);
  await writeFile(fullLogPath, fullLog ?? defaultFullLog);
  await writeFile(path.join(root, "test.exit"), "0\n");
  await writeFile(path.join(root, "profile.exit"), "0\n");
  await writeFile(path.join(root, "full.exit"), `${testFullExit}\n`);
  const cap = captureId ?? `cap-${Date.now()}`;
  const commands = {
    test: { exitCode: 0, exitFile: path.join(root, "test.exit"), logFile: testLog },
    profile: { exitCode: 0, exitFile: path.join(root, "profile.exit"), logFile: profileLog },
    testFull: {
      exitCode: testFullExit,
      exitFile: path.join(root, "full.exit"),
      logFile: fullLogPath,
    },
  };
  commands.test.recordFile = await writeCaptureRecord(root, "test", "test", {
    captureId: cap,
    appSha: expectedSha,
    logFile: testLog,
    exitFile: path.join(root, "test.exit"),
    exitCode: 0,
    command: "node --test (unit)",
  });
  commands.profile.recordFile = await writeCaptureRecord(root, "profile", "profile", {
    captureId: cap,
    appSha: expectedSha,
    logFile: profileLog,
    exitFile: path.join(root, "profile.exit"),
    exitCode: 0,
    command: "node --test --test-concurrency=1 (profile)",
  });
  commands.testFull.recordFile = await writeCaptureRecord(root, "testFull", "testFull", {
    captureId: cap,
    appSha: expectedSha,
    logFile: fullLogPath,
    exitFile: path.join(root, "full.exit"),
    exitCode: testFullExit,
    command: "node dev/commands.mjs test:full",
  });

  return {
    expectedSha,
    captureId: cap,
    timing: { codeJson, eventsJson },
    commands,
  };
}

test("валидатор принимает стендовый JSON и зелёный test:full в итоговой приёмке", async () => {
  const dir = await tempDir();
  const sha = "a".repeat(40);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  await verifyAcceptanceBundle(bundle);
});

test("валидатор принимает семь базовых падений в комплекте с captureId и записями захвата", async () => {
  const dir = await tempDir();
  const sha = "a0".repeat(20);
  const bundle = await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 1,
    fullLog: fullLogForScenarios(FULL_SUITE_BASELINE_407ED8B),
  });
  await verifyAcceptanceBundle(bundle);
});

test("валидатор принимает неизменённый комплект 0324 с captureId и базовым test:full", async () => {
  const repoRoot = process.cwd();
  const manifestRel = ".cursor/tasks/_archive/0016-epic-_-editor-formatting-performance/0006-task-_-editor-performance-acceptance/media/0324-acceptance-manifest.json";
  const manifestPath = path.join(repoRoot, manifestRel);
  const bundle = JSON.parse(await readFile(manifestPath, "utf8"));
  for (const [name, jsonPath] of Object.entries(bundle.timing)) {
    bundle.timing[name] = path.join(repoRoot, jsonPath);
  }
  for (const command of Object.values(bundle.commands)) {
    for (const key of ["logFile", "exitFile", "recordFile"]) {
      if (command[key]) {
        command[key] = path.join(repoRoot, command[key]);
      }
    }
  }
  await verifyAcceptanceBundle(bundle, { repoRoot });
});

test("валидатор принимает непустое подмножество базовых падений в историческом комплекте", async () => {
  const dir = await tempDir();
  const sha = "a1".repeat(20);
  const subset = FULL_SUITE_BASELINE_407ED8B.slice(0, 3);
  const bundle = stripCaptureConfirmation(await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 1,
    fullLog: fullLogForScenarios(subset),
  }));
  await verifyAcceptanceBundle(bundle);
});

test("валидатор принимает полный исторический test:full на базе 407ed8b", async () => {
  const dir = await tempDir();
  const sha = "a2".repeat(20);
  const bundle = stripCaptureConfirmation(await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 1,
    fullLog: fullLogForScenarios(FULL_SUITE_BASELINE_407ED8B),
  }));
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
  await refreshCaptureRecords(bundle2);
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
  const bundle = stripCaptureConfirmation(await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 1,
    fullLog: fullLogForScenarios(extra),
  }));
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
  const bundle = stripCaptureConfirmation(await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 1,
    fullLog: fullLogForScenarios([...FULL_SUITE_BASELINE_407ED8B, ...extras]),
  }));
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
  const bundle = stripCaptureConfirmation(await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 1,
    fullLog: fullLogForScenarios(swapped),
  }));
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
  const bundle = stripCaptureConfirmation(await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 1,
    fullLog: fullLogForScenarios(forged),
  }));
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
  await refreshCaptureRecords(bundle);
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /сводки spec/);

  const dir2 = await tempDir();
  const bundle2 = await writeBundle(dir2, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  await writeFile(bundle2.commands.test.logFile, "ℹ tests 633\nℹ suites 0\nℹ pass 632\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ duration_ms 1\n");
  await refreshCaptureRecords(bundle2);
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
  await assert.rejects(
    () => verifyAcceptanceBundle(bundle),
    /прерванный прогон/,
  );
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
  const bundle = stripCaptureConfirmation(await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 1,
    fullLog: fullLogForScenarios(dup),
  }));
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /повтор базового/);
});

test("parseFailureScenarios извлекает путь, название и блок причины", async () => {
  const log = fullLogForScenarios(FULL_SUITE_BASELINE_407ED8B);
  const parsed = parseFailureScenarios(log);
  assert.equal(parsed.length, FULL_SUITE_BASELINE_407ED8B.length);
  assert.equal(parsed[1].title, FULL_SUITE_BASELINE_407ED8B[1].title);
  assert.ok(await failureMatchesBaseline(parsed[0], FULL_SUITE_BASELINE_407ED8B[0]));
  assert.ok(parsed[0].detail.includes("assert.ok(inside >= 0)"));
});

test("frozenWaitBlock editor-revision привязан к строке стека :106", async () => {
  const entry = FULL_SUITE_BASELINE_407ED8B.find((row) => row.file === "test/browser/editor-revision.test.mjs");
  assert.ok(entry?.timeoutPhase?.frozenStackLine === 106);
  const valid = {
    file: entry.file,
    title: entry.title,
    detail: entry.logDetail,
  };
  assert.ok(await failureMatchesBaseline(valid, entry));
  const forgedStack = {
    ...valid,
    detail: entry.logDetail.replace(":106:", ":9999:"),
  };
  assert.equal(await failureMatchesBaseline(forgedStack, entry), false);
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

test("валидатор отклоняет подмену unit-лога в профиль", async () => {
  const dir = await tempDir();
  const sha = "b1".repeat(20);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  await writeFile(bundle.commands.profile.logFile, await readFile(bundle.commands.test.logFile, "utf8"));
  await assert.rejects(
    () => verifyAcceptanceBundle(bundle),
    /logSha256 записи не совпадает|профил|tests=/,
  );
});

test("валидатор отклоняет пустой профиль", async () => {
  const dir = await tempDir();
  const sha = "b2".repeat(20);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  await writeFile(
    bundle.commands.profile.logFile,
    "ℹ tests 0\nℹ suites 0\nℹ pass 0\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ duration_ms 1\n",
  );
  await refreshCaptureRecords(bundle);
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /не выполняла тесты|без выполненных/);
});

test("валидатор отклоняет test:full с кодом 137 при согласованной сводке", async () => {
  const dir = await tempDir();
  const sha = "b3".repeat(20);
  const bundle = stripCaptureConfirmation(await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 137,
    fullLog: fullLogForScenarios(FULL_SUITE_BASELINE_407ED8B),
  }));
  await writeFile(bundle.commands.testFull.exitFile, "137\n");
  bundle.commands.testFull.exitCode = 137;
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /прерванный прогон \(код 137\)/);
});

test("валидатор принимает crude-oil с другим номером строки той же фазы", async () => {
  const dir = await tempDir();
  const sha = "b4".repeat(20);
  const shiftedLine = FULL_SUITE_BASELINE_407ED8B.map((row) => (
    row.title === "одноимённые crude-oil различимы в таблице, фильтре и шаге назад"
      ? {
        ...row,
        logDetail: row.logDetail.replace(":2464:", ":2463:"),
      }
      : row
  ));
  const bundle = stripCaptureConfirmation(await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 1,
    fullLog: fullLogForScenarios(shiftedLine),
  }));
  await verifyAcceptanceBundle(bundle);
});

test("валидатор отклоняет таймаут скрытия колонки сетей в crude-oil", async () => {
  const dir = await tempDir();
  const sha = "b4".repeat(20);
  const networksPhase = FULL_SUITE_BASELINE_407ED8B.map((row) => (
    row.title === "одноимённые crude-oil различимы в таблице, фильтре и шаге назад"
      ? {
        ...row,
        logDetail: row.logDetail.replace(/configure-page\.test\.mjs:\d+:/, "configure-page.test.mjs:2451:"),
      }
      : row
  ));
  const bundle = stripCaptureConfirmation(await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 1,
    fullLog: fullLogForScenarios(networksPhase),
  }));
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /неизвестное или неверное падение/);
});

test("валидатор отклоняет другую фазу crude-oil при том же таймауте", async () => {
  const dir = await tempDir();
  const sha = "b4".repeat(20);
  const swappedPhase = FULL_SUITE_BASELINE_407ED8B.map((row) => (
    row.title === "одноимённые crude-oil различимы в таблице, фильтре и шаге назад"
      ? {
        ...row,
        logDetail: row.logDetail.replace(/configure-page\.test\.mjs:\d+:/, "configure-page.test.mjs:2433:"),
      }
      : row
  ));
  const bundle = stripCaptureConfirmation(await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 1,
    fullLog: fullLogForScenarios(swappedPhase),
  }));
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /неизвестное или неверное падение/);
});

test("валидатор отклоняет запись capture с чужим appSha", async () => {
  const dir = await tempDir();
  const sha = "b5".repeat(20);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  const profileRecord = JSON.parse(await readFile(bundle.commands.profile.recordFile, "utf8"));
  profileRecord.appSha = "c".repeat(40);
  await writeFile(bundle.commands.profile.recordFile, `${JSON.stringify(profileRecord, null, 2)}\n`);
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /appSha записи не совпадает/);
});

test("валидатор отклоняет перенос записи capture между командами", async () => {
  const dir = await tempDir();
  const sha = "b5".repeat(20);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  const profileRecord = JSON.parse(await readFile(bundle.commands.profile.recordFile, "utf8"));
  profileRecord.role = "test";
  await writeFile(bundle.commands.profile.recordFile, `${JSON.stringify(profileRecord, null, 2)}\n`);
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /роль в записи/);
});

test("валидатор отклоняет итоговый комплект без captureId", async () => {
  const dir = await tempDir();
  const sha = "c0".repeat(20);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  delete bundle.captureId;
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /итоговый комплект приёмки требует captureId/);
});

test("валидатор отклоняет test:full с отменённым тестом", async () => {
  const dir = await tempDir();
  const sha = "c1".repeat(20);
  const failCount = FULL_SUITE_BASELINE_407ED8B.length;
  const passCount = 842;
  const cancelledTail = [
    `ℹ tests ${passCount + failCount + 1}`,
    "ℹ suites 0",
    `ℹ pass ${passCount}`,
    `ℹ fail ${failCount}`,
    "ℹ cancelled 1",
    "ℹ skipped 0",
    "ℹ duration_ms 1",
    "",
    "✖ failing tests:",
    "",
    ...fullLogForScenarios(FULL_SUITE_BASELINE_407ED8B).split("\n").slice(8),
  ].join("\n");
  const bundle = stripCaptureConfirmation(await writeBundle(dir, {
    expectedSha: sha,
    codeSha: sha,
    eventsSha: sha,
    testFullExit: 1,
    fullLog: cancelledTail,
  }));
  await assert.rejects(() => verifyAcceptanceBundle(bundle), /отменённые тесты/);
});

test("исторический manifest d90b210 не совпадает с ожиданием ff2425d", async () => {
  const historicalSha = "d90b210e0afa0324bf73fd4ad4e176db8eb7efa5";
  const revisionSha = "ff2425d2c4b28c6c5821f09b8296d2c5ff384084";

  const dirOk = await tempDir();
  const consistent = stripCaptureConfirmation(await writeBundle(dirOk, {
    expectedSha: historicalSha,
    codeSha: historicalSha,
    eventsSha: historicalSha,
    testFullExit: 1,
    fullLog: fullLogForScenarios(FULL_SUITE_BASELINE_407ED8B),
  }));
  await verifyAcceptanceBundle(consistent);

  const dirMixed = await tempDir();
  const mixed = await writeBundle(dirMixed, {
    expectedSha: revisionSha,
    codeSha: historicalSha,
    eventsSha: historicalSha,
  });
  const codeBasename = path.basename(mixed.timing.codeJson);
  await assert.rejects(
    () => verifyAcceptanceBundle(mixed),
    (error) => {
      assert.match(error.message, /не совпадает/);
      assert.match(error.message, new RegExp(codeBasename.replace(".", "\\.")));
      assert.match(error.message, /d90b210e0afa0324bf73fd4ad4e176db8eb7efa5/);
      assert.match(error.message, /ff2425d2c4b28c6c5821f09b8296d2c5ff384084/);
      return true;
    },
  );
});