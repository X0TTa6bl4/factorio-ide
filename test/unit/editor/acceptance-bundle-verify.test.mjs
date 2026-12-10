import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { eventSource, lineCount, schemeCombinators } from "../../browser/performance/editor-timing/fixtures.mjs";
import { verifyAcceptanceBundle } from "../../browser/performance/editor-timing/verify-acceptance-bundle.mjs";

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
    formatButton: { status: "measured", completed: 3, attempted: 3 },
    format: { medianMs: 12 },
    input: { medianMs: 8 },
  };
}

async function writeTiming(filePath, appSha, view, lines) {
  const samples = view === "code"
    ? [
      uiSample("code", lines, 1024),
      uiSample("code", lines, 390),
    ]
    : [
      uiSample("events", lines, 1024),
      uiSample("events", lines, 390),
    ];
  await writeFile(filePath, `${JSON.stringify({
    appSha,
    harnessVersion: "0016-0001-3",
    samples,
    skipped: [],
  }, null, 2)}\n`);
}

async function writeBundle(root, { expectedSha, codeSha, eventsSha, testFullExit = 1 }) {
  const codeJson = path.join(root, "code.json");
  const eventsJson = path.join(root, "events.json");
  const codeLines = lineCount(schemeCombinators(200));
  const eventLines = lineCount(eventSource(20));
  await writeTiming(codeJson, codeSha, "code", codeLines);
  await writeTiming(eventsJson, eventsSha, "events", eventLines);
  const allowed = [
    "case-completion.test.mjs",
    "config-check.test.mjs",
    "configure-page.test.mjs",
    "editor-revision.test.mjs",
    "revision-acceptance.test.mjs",
    "screen-layout.test.mjs",
    "starter-clock.test.mjs",
  ];
  const log = [
    "# fail 1",
    ...allowed.map((name) => `✖ ${name}`),
    "# fail 2",
    "pass 856",
  ].join("\n");
  const testLog = path.join(root, "test.log");
  const profileLog = path.join(root, "profile.log");
  const fullLog = path.join(root, "full.log");
  await writeFile(testLog, "ok\n");
  await writeFile(profileLog, "ok\n");
  await writeFile(fullLog, log);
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
        logFile: fullLog,
        allowedFailures: testFullExit === 0 ? undefined : allowed,
      },
    },
  };
}

test("валидатор принимает согласованный комплект", async () => {
  const dir = await tempDir();
  const sha = "a".repeat(40);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  await verifyAcceptanceBundle(bundle);
});

test("валидатор отклоняет смешение SHA в JSON стенда", async () => {
  const dir = await tempDir();
  const expected = "b303396ca7ed8fa2efcc65c9616d592d83e4e59d";
  const bundle = await writeBundle(dir, {
    expectedSha: expected,
    codeSha: "fb1c38711111111111111111111111111111111111",
    eventsSha: expected,
  });
  await assert.rejects(
    () => verifyAcceptanceBundle(bundle),
    (error) => error.message.includes("code.json") && error.message.includes("fb1c387"),
  );
});

test("валидатор отклоняет отсутствующий код выхода и неполный test:full", async () => {
  const dir = await tempDir();
  const sha = "c".repeat(40);
  const bundle = await writeBundle(dir, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  bundle.commands.test.exitFile = path.join(dir, "missing.exit");
  await assert.rejects(
    () => verifyAcceptanceBundle(bundle),
    /отсутствует файл/,
  );

  const dir2 = await tempDir();
  const bundle2 = await writeBundle(dir2, { expectedSha: sha, codeSha: sha, eventsSha: sha });
  bundle2.commands.testFull.allowedFailures = ["only-one.test.mjs"];
  await assert.rejects(
    () => verifyAcceptanceBundle(bundle2),
    /расхождение падений/,
  );
});