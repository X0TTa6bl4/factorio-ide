/** Integration: реальный Worker и единая ревизия потребителей (0009 CUT-02). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { startServer } from "../../dev/server.mjs";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import { createAnalysisEditorBridge } from "../../src/modules/analysis-editor-bridge/application/index.mjs";
import {
  ANALYSIS_EDITOR_BRIDGE_STUB_MARKER,
  ANALYSIS_WORKER_TEST_PATH,
  RUNNER_AREA,
  STANDARD_DEBOUNCE_MS,
} from "../fixtures/analysis-worker/expected.mjs";
import { CUT0201_HINTS_FINGERPRINT_B, cut0201IndependentBaselineB } from "../fixtures/analysis-worker/cut0201-baseline.mjs";
import {
  assertInspectProjectNotBeforeDebounce,
  constantBlock,
  dispatchInput,
  fixIncompleteRedOutput,
  assertCut0201IndexObservationAfterStep,
  assertSurfacesRejectAfterSnapshotRestore,
  buildCut0201SurfaceSnapshots,
  installWorkerMessageProbe,
  prepareCut0201PublicationB,
  openConfigureRealWorker,
  probeCaretRedOutputHints,
  probeCaretSuggestRevision,
  readConsumerSurfaces,
  readRedOutputFragment,
  readRevisionUnity,
  surfaceFingerprints,
  readWorkerInspectCorrelation,
  readWireOwner,
  readWorkerIntegrationProbe,
  replaceRedOutput,
  setBrokenPort,
  waitHeavyGraphSettled,
} from "../fixtures/analysis-worker/harness.mjs";
import { productionBrowserContextOptions } from "../browser/editor-browser-profile.mjs";
import {
  assertPaint04FreshBeforeStale,
  runPaint04FreshStaleRace,
} from "../fixtures/analysis-worker/paint04-race.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
let server;
let browser;
let port;

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

test("реестр 0002 — analysis-worker.test.mjs в области network-panel", () => {
  const entry = registryEntry(ANALYSIS_WORKER_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${ANALYSIS_WORKER_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA));
  assert.equal(entry.executionProfile, "browser");
  assert.equal(entry.level, "integration");
});

test("контроль заглушки — createAnalysisEditorBridge бросает ANALYSIS_EDITOR_BRIDGE_STUB_MARKER", () => {
  assert.throws(
    () => createAnalysisEditorBridge({}),
    (error) => error instanceof Error && error.message === ANALYSIS_EDITOR_BRIDGE_STUB_MARKER,
  );
  assert.throws(
    () => createAnalysisEditorBridge({ controller: {}, host: {} }),
    (error) => error instanceof Error && error.message === ANALYSIS_EDITOR_BRIDGE_STUB_MARKER,
  );
});

test("CUT-02.01 — Chromium без fast изменить реальный порт; Worker, ID и единая ревизия", { timeout: 180_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  await installWorkerMessageProbe(context);
  const page = await openConfigureRealWorker(context, port);
  try {
    const before = await readWorkerIntegrationProbe(page);
    assert.equal(before.workerActive, true, JSON.stringify(before));
    assert.equal(before.debounceMs, STANDARD_DEBOUNCE_MS);
    const opened = await page.locator("#document").inputValue();
    assert.equal(opened.includes("Decider("), false, opened);
    assert.match(opened, /red_output: red_1/u);
    const beforeSurfaces = await readConsumerSurfaces(page);
    const beforeFp = surfaceFingerprints(beforeSurfaces);
    const editAt = Date.now();
    await replaceRedOutput(page, "red_9");
    await assertInspectProjectNotBeforeDebounce(page, editAt, STANDARD_DEBOUNCE_MS);
    await waitHeavyGraphSettled(page);
    const correlation = await readWorkerInspectCorrelation(page);
    assert.ok(correlation.request?.id, JSON.stringify(correlation));
    assert.ok(correlation.response?.id, JSON.stringify(correlation));
    assert.equal(correlation.request.id, correlation.response.id);
    assert.ok(correlation.response.at >= correlation.request.at);
    const after = await readWorkerIntegrationProbe(page);
    assert.equal(after.documentState, "Код проверен");
    assert.equal(after.bridgeInstalled, true, "ожидается контроллерный мост");
    const unity = await readRevisionUnity(page, {
      baselineB: cut0201IndependentBaselineB(CUT0201_HINTS_FINGERPRINT_B),
      hintsProbe: "red_output",
    });
    assert.ok(unity.accepted, JSON.stringify(unity));
    assert.ok(unity.baselineB?.wire === "red_9", JSON.stringify(unity.baselineB));
    assert.equal(unity.baselineB?.hintsRedOutputFingerprint, CUT0201_HINTS_FINGERPRINT_B);
    const afterFp = surfaceFingerprints(unity);
    assert.notEqual(afterFp.panel, beforeFp.panel);
    assert.equal(unity.journal?.index?.graphKey, unity.acceptedGraphKey);
    assert.equal(unity.journal?.index?.content?.usedMap, false);
    assert.deepEqual(unity.index?.badges ?? [], []);
    assert.equal(afterFp.wire, "red_9");
    assert.ok(after.acceptedRevision, JSON.stringify(after));
    await assertCut0201IndexObservationAfterStep(page, "red_9");
  } finally {
    await context.close();
  }
});

test("T03 chromium negative — панель устарела (DOM)", { timeout: 180_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  try {
    const page = await openConfigureRealWorker(context, port);
    const { snapshotA, baselineB } = await buildCut0201SurfaceSnapshots(page);
    await assertSurfacesRejectAfterSnapshotRestore(page, {
      snapshotA,
      baselineB,
      consumer: "panel",
      messagePattern: /панель:/,
    });
  } finally {
    await context.close();
  }
});

test("T03 chromium negative — диагностика устарела (DOM)", { timeout: 180_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  try {
    const page = await openConfigureRealWorker(context, port);
    const { snapshotA, baselineB } = await buildCut0201SurfaceSnapshots(page);
    await assertSurfacesRejectAfterSnapshotRestore(page, {
      snapshotA,
      baselineB,
      consumer: "diagnostics",
      messagePattern: /диагностика:/,
    });
  } finally {
    await context.close();
  }
});

test("T03 chromium negative — индекс устарел (DOM)", { timeout: 180_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  try {
    const page = await openConfigureRealWorker(context, port);
    const { snapshotA, baselineB } = await buildCut0201SurfaceSnapshots(page);
    await assertSurfacesRejectAfterSnapshotRestore(page, {
      snapshotA,
      baselineB,
      consumer: "index",
      messagePattern: /индекс:/,
    });
  } finally {
    await context.close();
  }
});

test("T03 chromium negative — подсказки устарели (DOM)", { timeout: 180_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  try {
    const page = await openConfigureRealWorker(context, port);
    const { snapshotA, baselineB } = await buildCut0201SurfaceSnapshots(page);
    assert.ok(snapshotA.hints?.options?.length, "снимок A: подсказки у red_output");
    await assertSurfacesRejectAfterSnapshotRestore(page, {
      snapshotA,
      baselineB,
      consumer: "hints",
      messagePattern: /подсказки:/,
    });
  } finally {
    await context.close();
  }
});

test("CUT-02.02 — незавершённый порт: связь сохранена до валидной правки", { timeout: 180_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  const page = await openConfigureRealWorker(context, port);
  try {
    await waitHeavyGraphSettled(page);
    const networksBefore = await page.evaluate(
      () => document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length,
    );
    const ownerBefore = await readWireOwner(page, "red_1");
    assert.ok(networksBefore > 0);
    await setBrokenPort(page);
    await page.waitForTimeout(STANDARD_DEBOUNCE_MS + 300);
    const brokenFragment = await readRedOutputFragment(page);
    assert.match(brokenFragment ?? "", /red_output:\s*red_$/u, `ожидался незавершённый red_, получено: ${brokenFragment}`);
    const mid = await readWorkerIntegrationProbe(page);
    assert.equal(mid.bridgeInstalled, true);
    const networksBroken = await page.evaluate(
      () => document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length,
    );
    const ownerBroken = await readWireOwner(page, "red_1");
    assert.equal(networksBroken, networksBefore);
    assert.deepEqual(ownerBroken, ownerBefore, "незавершённый порт не удаляет подтверждённую связь");
    assert.ok(ownerBefore?.connectionLabel, JSON.stringify(ownerBefore));
    await fixIncompleteRedOutput(page, "red_3");
    const fixedFragment = await readRedOutputFragment(page);
    assert.match(fixedFragment ?? "", /red_output:\s*red_3/u);
    await waitHeavyGraphSettled(page);
    const valid = await readWorkerIntegrationProbe(page);
    assert.equal(valid.documentState, "Код проверен");
    assert.ok(valid.acceptedRevision);
  } finally {
    await context.close();
  }
});

test("CUT-02.03 — две быстрые правки с Worker: PAINT-04 не откатывает свежую ревизию", { timeout: 240_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  await installWorkerMessageProbe(context);
  const scheme = constantBlock(1);
  const page = await openConfigureRealWorker(context, port, { scheme });
  try {
    const broken = "Constant({ enabled: true, signals: [{ signal: SSignal.Signals.signal_A, constant: 1 }] })";
    const fixed = broken.replaceAll("SSignal", "Signal");
    const race = await runPaint04FreshStaleRace(page, { broken, fixed });
    assert.equal(race.snapshot.value, fixed);
    assertPaint04FreshBeforeStale(race);
    const probe = await readWorkerIntegrationProbe(page);
    assert.equal(probe.bridgeInstalled, true);
  } finally {
    await context.close();
  }
});