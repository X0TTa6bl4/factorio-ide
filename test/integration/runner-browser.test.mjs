import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { isBridgeTopologyIdle } from "../browser/analysis-topology-readiness.mjs";
import {
  runBrowserAbortIsolationSuite,
  runBrowserIsolationSuite,
} from "../../dev/runner-browser-env.mjs";
import {
  FAST_POLLUTION_STORAGE_KEY,
  STANDARD_CONFIGURE_PATH,
  STANDARD_DEBOUNCE_MS,
} from "../fixtures/runner-browser/constants.mjs";
import {
  legacyPanelWouldMisleadWithoutBridge,
  runnerBridgeReadinessAccepted,
} from "../fixtures/runner-browser/readiness-control.mjs";
import { CONFIGURATION_EXAMPLE } from "../../src/config-editor.js";
import {
  isRunnerMinimalDraftScheme,
  runRunnerBridgeIsolationSuite,
  runRunnerHeldThenFreshSuite,
  runRunnerNoBridgeLiveDeny,
  runRunnerReadinessAbortSuite,
} from "../fixtures/runner-browser/readiness.mjs";
import { splitAcceptedToken } from "../fixtures/analysis-worker/harness.mjs";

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

test("RUN-F5 — рабочая готовность без planner", { timeout: 240_000 }, async (t) => {
  const artifactDirPath = artifactDir(t, "f5");
  const report = await runRunnerBridgeIsolationSuite({
    artifactDir: artifactDirPath,
    standardPath: STANDARD_CONFIGURE_PATH,
    fastStorageKey: FAST_POLLUTION_STORAGE_KEY,
  });

  assert.equal(report.first.fastMode, true, "первый контекст fast");
  assert.equal(report.first.workerRequired, false, "fast не требует Worker");
  assert.equal(report.first.workerCreated, false, "fast не создаёт Worker");
  assert.equal(report.first.workerObserved.noWorker, true);
  assert.equal(report.second.foreignStorageKey, null, "чужой ключ storage");
  assert.equal(report.second.configAnalysisNoWorker, false, "нет утечки fast noWorker");
  assert.equal(report.second.topologyDebounceMs, STANDARD_DEBOUNCE_MS);
  assert.equal(report.second.workerCreated, true);
  assert.ok(report.second.workerObserved.outboundInspect > 0, "штатный контекст шлёт inspect в Worker");
  assert.equal(report.second.bridgeInstalled, true);
  assert.equal(report.second.bridgeReady, true);
  assert.equal(report.second.metricsPending, false, "нет pendingTopology");
  assert.equal(report.second.schemeHasDraftWire, true, "черновик red_1 на странице");
  assert.equal(isRunnerMinimalDraftScheme(CONFIGURATION_EXAMPLE), false, "стартовый пример ≠ черновик RUN-F5");
  assert.equal(
    isRunnerMinimalDraftScheme(
      "Constant(\n\tenabled: true,\n\tred_output: red_1,\n\tsignals: [{ signal: Signal.Signals.signal_clock, constant: 1 }]\n)",
    ),
    true,
    "минимальный черновик RUN-F5 узнаётся",
  );
  assert.equal(report.second.acceptedMatchesDraft, true, "принятая ревизия совпадает с red_1");
  assert.equal(
    runnerBridgeReadinessAccepted(report.second),
    true,
    "RUN-F5: критерий моста без требования #step",
  );
  assert.equal(report.second.stepDisabledNative, true, "RUN-F5 читает нативный #step.disabled");
  assert.equal(report.second.stepDisabled, false, "RUN-F5: на валидном черновике #step включена");
  assert.equal(report.second.currentInputMatchesAccepted, true, "RUN-F5: ревизия черновика red_1");
  assert.ok(
    report.liveStepDisabledReady,
    "T05b: живой снимок моста при выключенной #step",
  );
  assert.equal(report.liveStepDisabledReady.stepDisabledNative, true, "снимок читает нативный #step.disabled");
  assert.equal(report.liveStepDisabledReady.stepDisabled, true, "снимок ожидания: #step выключена");
  assert.equal(report.liveStepDisabledReady.bridgeReady, true, "снимок ожидания: мост готов");
  assert.equal(report.liveStepDisabledReady.metricsPending, false, "снимок ожидания: pending снят");
  assert.equal(
    report.liveStepDisabledReady.currentInputMatchesAccepted,
    true,
    "снимок ожидания: ревизия текущего входа",
  );
  assert.equal(
    runnerBridgeReadinessAccepted(report.liveStepDisabledReady),
    true,
    "T05b на живой странице",
  );
  assert.equal(
    report.enabledStepRefused,
    true,
    "ожидание с требованием включённой #step падает",
  );
  const liveGraphKey = splitAcceptedToken(report.liveStepDisabledReady.acceptedRevision).graphKey;
  assert.ok(liveGraphKey.includes("red_1"), "принятый graphKey относится к черновику red_1");
  assert.ok(report.second.acceptedRevision, "мост принял ревизию");
  assert.equal(report.second.analysisMessageReceived, true, "публикация топологии зафиксирована журналом моста");
  assert.deepEqual(report.second.plannerReadsDuringWait, []);
  assert.equal(report.plannerControl.refused, true, "контрольное чтение planner роняет assertNoLegacyPlannerReads");
  assert.ok(report.plannerControl.reads.includes("current"), "журнал ловит чтение planner.current");
  assert.throws(
    () => assert.deepEqual(report.plannerControl.reads, []),
    assert.AssertionError,
    "контрольное чтение роняет deepEqual []",
  );
  if (report.earlyOpen.plannerCurrent != null && report.earlyOpen.networkBlocks > 0) {
    assert.equal(
      isBridgeTopologyIdle({
        metricsPending: report.earlyOpen.metricsPending,
        bridgeInstalled: report.earlyOpen.bridgeInstalled,
        bridgeReady: report.earlyOpen.bridgeReady,
      }),
      false,
      "ранний planner+панель без готового моста не даёт успеха",
    );
  }
  assert.equal(
    runnerBridgeReadinessAccepted({
      stepDisabled: true,
      metricsPending: false,
      bridgeInstalled: true,
      bridgeReady: true,
      acceptedRevision: "graph\u0000src",
    }),
    true,
    "T05b: выключенная #step не блокирует критерий моста",
  );
  assert.equal(report.standardUrl.ok, true);
  assert.ok(report.dynamicPort > 0);
});

test("RUN-F6 — прежняя панель не подтверждает готовность", { timeout: 360_000 }, async (t) => {
  const pendingSnap = {
    stepDisabled: false,
    metricsPending: true,
    bridgeInstalled: true,
    bridgeReady: false,
    acceptedRevision: "sess:0",
    networkBlocks: 2,
    plannerCurrent: {},
  };
  const foreignSnap = {
    stepDisabled: false,
    metricsPending: false,
    bridgeInstalled: true,
    bridgeReady: true,
    acceptedRevision: "sess:0",
    currentInputMatchesAccepted: false,
    networkBlocks: 2,
    plannerCurrent: {},
  };
  const noBridgeSnap = {
    stepDisabled: false,
    metricsPending: false,
    bridgeInstalled: false,
    bridgeReady: false,
    acceptedRevision: null,
    networkBlocks: 2,
    plannerCurrent: {},
  };
  const freshSnap = {
    stepDisabled: false,
    metricsPending: false,
    bridgeInstalled: true,
    bridgeReady: true,
    acceptedRevision: "sess:1",
    networkBlocks: 1,
    plannerCurrent: {},
  };

  assert.equal(runnerBridgeReadinessAccepted(pendingSnap), false);
  assert.equal(runnerBridgeReadinessAccepted(foreignSnap), false);
  assert.equal(runnerBridgeReadinessAccepted(noBridgeSnap), false);
  assert.equal(legacyPanelWouldMisleadWithoutBridge(pendingSnap), true);
  assert.equal(legacyPanelWouldMisleadWithoutBridge(noBridgeSnap), true);
  assert.equal(runnerBridgeReadinessAccepted(freshSnap), true);

  const noBridgeLive = await runRunnerNoBridgeLiveDeny();
  assert.equal(noBridgeLive.noBridgeDenied, true, "без моста после инициализации ожидание не успешно");
  assert.equal(legacyPanelWouldMisleadWithoutBridge(noBridgeLive.misleading), true);
  assert.equal(noBridgeLive.freshReady, true, "свежий ответ моста на новой вкладке");

  const held = await runRunnerHeldThenFreshSuite();
  assert.equal(held.foreignSnap.metricsPending, false, "чужая ревизия: pending уже false");
  assert.equal(held.foreignSnap.stepDisabled, false, "чужая ревизия: #step включена");
  assert.ok(held.foreignSnap.networkBlocks > 0, "чужая ревизия: прежняя панель непуста");
  assert.equal(held.foreignSnap.bridgeReady, true, "чужая ревизия: isReady ещё true");
  assert.equal(held.foreignSnap.documentRedWire, "red_9", "чужая ревизия: текущий вход red_9");
  assert.equal(
    held.foreignSnap.currentInputMatchesAccepted,
    false,
    "принятая ревизия не текущего входа",
  );
  assert.equal(held.foreignDenied, true, "чужая ревизия не подтверждает готовность");
  assert.equal(runnerBridgeReadinessAccepted(held.foreignSnap), false);
  assert.equal(legacyPanelWouldMisleadWithoutBridge(held.foreignSnap), true);
  assert.equal(held.pendingDenied, true, "pending не подтверждает готовность");
  assert.equal(held.pendingSnap.metricsPending, true, "pending-отказ отделён от чужой ревизии");
  assert.equal(held.staleDenied, true, "stale replay при удержанном inspect не даёт успеха");
  assert.equal(held.replayRefused, true);
  assert.equal(runnerBridgeReadinessAccepted(held.pendingSnap), false);
  assert.equal(legacyPanelWouldMisleadWithoutBridge(held.pendingSnap), true);
  assert.equal(runnerBridgeReadinessAccepted(held.fresh), true);
  assert.equal(held.fresh.bridgeReady, true);
  assert.equal(held.fresh.metricsPending, false);
  assert.equal(held.fresh.currentInputMatchesAccepted, true, "свежая ревизия текущего входа");
  assert.ok(held.fresh.acceptedRevision);

  const firstArtifacts = artifactDir(t, "f6a");
  const secondArtifacts = artifactDir(t, "f6b");
  const abortReport = await runRunnerReadinessAbortSuite({
    artifactDirFirst: firstArtifacts,
    artifactDirSecond: secondArtifacts,
    fastStorageKey: FAST_POLLUTION_STORAGE_KEY,
  });
  assert.equal(abortReport.afterAbort.leakedServers, 0);
  assert.equal(abortReport.afterAbort.openContexts, 0);
  assert.equal(abortReport.afterAbort.pendingTimers, 0);
  assert.deepEqual(abortReport.secondSession.storageKeys, []);
  assert.equal(abortReport.secondSession.foreignStorageKey, null);
  assert.ok(abortReport.secondSession.port > 0, "повтор на новом порту");
  assert.equal(abortReport.artifactsDisjoint, true);
});