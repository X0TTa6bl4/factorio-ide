/** Integration: восстановление Worker анализа (0009 CUT-03). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  ANALYSIS_RECOVERY_STUB_MARKER,
  ANALYSIS_RECOVERY_TEST_PATH,
  ENVELOPE_FIELDS,
  RUNNER_AREA,
  SESSION_A,
  SESSION_B,
} from "../fixtures/analysis-recovery/expected.mjs";
import {
  corruptEnvelope,
  envelopeForSessionB,
} from "../fixtures/analysis-recovery/envelope.mjs";
import {
  createRecoveryHarness,
  defaultInspectEnvelope,
} from "../fixtures/analysis-recovery/harness.mjs";
import { createAnalysisRecoveryHost } from "../../src/modules/analysis-recovery/application/index.mjs";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import { inspectSectionsWorkCount } from "../../src/section-compile.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

test("реестр 0002 — analysis-recovery.test.mjs в области network-panel", () => {
  const entry = registryEntry(ANALYSIS_RECOVERY_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${ANALYSIS_RECOVERY_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA));
  assert.equal(entry.executionProfile, "default");
  assert.equal(entry.level, "integration");
});

test("контроль заглушки — createAnalysisRecoveryHost бросает ANALYSIS_RECOVERY_STUB_MARKER", () => {
  assert.throws(
    () => createAnalysisRecoveryHost({}),
    (error) => error instanceof Error && error.message === ANALYSIS_RECOVERY_STUB_MARKER,
  );
});

test("CUT-03.01 — DataCloneError и ошибка Worker: одно пересоздание, ready, новый эпизод", async () => {
  const cloneCase = createRecoveryHarness();
  const before = inspectSectionsWorkCount();
  cloneCase.worker.setFailPostWith("DataCloneError");
  await cloneCase.host.requestInspect(defaultInspectEnvelope());
  let telemetry = cloneCase.host.readTelemetry();
  assert.equal(telemetry.pendingRequestCount, 0);
  assert.equal(telemetry.recreateCount, 1);
  assert.equal(telemetry.listenersAttached, 1);
  await cloneCase.host.completeRecovery(defaultInspectEnvelope());
  telemetry = cloneCase.host.readTelemetry();
  assert.equal(telemetry.status, "ready");
  assert.equal(telemetry.mainFallbackCount, 0);
  assert.equal(inspectSectionsWorkCount(), before);
  cloneCase.host.dispose();

  const errorCase = createRecoveryHarness();
  errorCase.worker.setFailWithError(true);
  await errorCase.host.requestInspect(defaultInspectEnvelope());
  telemetry = errorCase.host.readTelemetry();
  assert.equal(telemetry.recreateCount, 1);
  errorCase.worker.recreate();
  errorCase.worker.setFailWithError(false);
  await errorCase.host.completeRecovery(defaultInspectEnvelope());
  assert.equal(errorCase.host.readTelemetry().status, "ready");

  errorCase.worker.setFailWithError(true);
  await errorCase.host.requestInspect(defaultInspectEnvelope({ requestId: "req-ep2" }));
  assert.equal(errorCase.host.readTelemetry().episodeCount, 2);
  errorCase.host.dispose();
});

test("CUT-03.02 — двойной сбой до подтверждения: unavailable и main fallback 0", async () => {
  const before = inspectSectionsWorkCount();
  const { host, worker } = createRecoveryHarness();
  worker.setFailWithError(true);
  await host.requestInspect(defaultInspectEnvelope());
  await host.failRecovery();
  await host.requestInspect(defaultInspectEnvelope({ requestId: "req-retry" }));
  await host.failRecovery();
  const telemetry = host.readTelemetry();
  assert.equal(telemetry.status, "unavailable");
  assert.equal(telemetry.inputAvailable, true);
  assert.equal(telemetry.mainFallbackCount, 0);
  assert.equal(telemetry.recoveryLoopCount, 0);
  assert.equal(inspectSectionsWorkCount(), before);
  host.dispose();

  const noWorker = createRecoveryHarness({ worker: null, productionMode: true });
  const outcome = await noWorker.host.requestInspect(defaultInspectEnvelope());
  assert.equal(outcome?.accepted, false);
  assert.equal(noWorker.host.readTelemetry().status, "unavailable");
  assert.equal(noWorker.host.readTelemetry().mainFallbackCount, 0);
  noWorker.host.dispose();
});

test("CUT-03.03 — смена сессии B и отбрасывание чужих конвертов", async () => {
  const { host } = createRecoveryHarness();
  const envelopeA = defaultInspectEnvelope({ sessionId: SESSION_A, requestId: "req-a" });
  const pendingA = host.requestInspect(envelopeA);
  host.switchSession(SESSION_B);
  const envelopeB = envelopeForSessionB();
  const pendingB = host.requestInspect(envelopeB);

  for (const field of ENVELOPE_FIELDS) {
    const tampered = corruptEnvelope(envelopeB, field, field === "generation" ? 0 : `wrong-${field}`);
    const before = host.readTelemetry().acceptedInspectCount;
    await host.deliverResult(tampered, { inspected: { plan: { wires: [{ id: "bad" }] } } });
    assert.equal(host.readTelemetry().acceptedInspectCount, before, `поле ${field}`);
    assert.equal(host.readTelemetry().sessionId, SESSION_B);
  }

  await host.deliverResult(envelopeB, { inspected: { plan: { wires: [{ id: "ok-b" }] } } });
  assert.equal(host.readTelemetry().publishedGraphKey, "graph-b");
  assert.equal(host.readTelemetry().sessionId, SESSION_B);

  await host.deliverResult(envelopeA, { inspected: { plan: { wires: [{ id: "late-a" }] } } });
  assert.notEqual(host.readTelemetry().publishedGraphKey, "graph-a");
  assert.equal(host.readTelemetry().sessionId, SESSION_B);

  await pendingB;
  void pendingA;
  host.dispose();
});