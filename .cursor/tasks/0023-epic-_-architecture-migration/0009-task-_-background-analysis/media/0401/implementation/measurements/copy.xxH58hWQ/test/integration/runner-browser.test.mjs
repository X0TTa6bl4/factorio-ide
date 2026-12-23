import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  runBrowserAbortIsolationSuite,
  runBrowserIsolationSuite,
} from "../../dev/runner-browser-env.mjs";
import {
  FAST_POLLUTION_STORAGE_KEY,
  STANDARD_CONFIGURE_PATH,
  STANDARD_DEBOUNCE_MS,
} from "../fixtures/runner-browser/constants.mjs";

function artifactDir(t, label) {
  const dir = mkdtempSync(path.join(tmpdir(), `f-logic-run04-${label}-`));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("RUN-04.01 — fast и ключ storage, затем чистый контекст на динамическом порту", async (t) => {
  const artifactDirPath = artifactDir(t, "01");
  const report = await runBrowserIsolationSuite({
    artifactDir: artifactDirPath,
    standardPath: STANDARD_CONFIGURE_PATH,
    fastStorageKey: FAST_POLLUTION_STORAGE_KEY,
  });

  assert.equal(report.first.fastMode, true, "первый контекст в fast-режиме");
  assert.equal(report.first.storageKey, FAST_POLLUTION_STORAGE_KEY);

  assert.equal(report.second.foreignStorageKey, null, "чужой ключ не перешёл во второй контекст");
  assert.equal(report.second.configAnalysisNoWorker, false, "нет fast-флага noWorker");
  assert.equal(report.second.topologyDebounceMs, STANDARD_DEBOUNCE_MS, "штатная задержка 1000 мс");
  assert.equal(report.second.workerCreated, true, "наблюдаем создание Worker");
  assert.equal(report.second.analysisMessageReceived, true, "есть ответ анализа");

  assert.equal(report.standardUrl.path, STANDARD_CONFIGURE_PATH);
  assert.equal(report.standardUrl.ok, true, "страница доступна по штатному URL");
  assert.ok(report.dynamicPort > 0, "сервер на динамическом порту");
});

test("RUN-04.02 — прерывание после запуска браузера, следующий сценарий чист", async (t) => {
  const firstArtifacts = artifactDir(t, "02a");
  const secondArtifacts = artifactDir(t, "02b");

  const report = await runBrowserAbortIsolationSuite({
    artifactDirFirst: firstArtifacts,
    artifactDirSecond: secondArtifacts,
    fastStorageKey: FAST_POLLUTION_STORAGE_KEY,
  });

  assert.equal(report.afterAbort.leakedServers, 0);
  assert.equal(report.afterAbort.openContexts, 0);
  assert.equal(report.afterAbort.pendingTimers, 0);

  assert.deepEqual(report.secondSession.storageKeys, []);
  assert.equal(report.secondSession.foreignStorageKey, null);
  assert.equal(report.artifactsDisjoint, true);
  assert.notEqual(report.firstArtifactFingerprint, report.secondArtifactFingerprint);
});