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
import {
  assertInspectProjectNotBeforeDebounce,
  constantBlock,
  dispatchInput,
  fixIncompleteRedOutput,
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
  readWorkerIntegrationProbe,
  replaceRedOutput,
  setBrokenPort,
  waitHeavyGraphSettled,
} from "../fixtures/analysis-worker/harness.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PAINT04_CHECK_DELAY_MS = 3500;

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
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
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
    const unity = await readRevisionUnity(page);
    assert.ok(unity.accepted, JSON.stringify(unity));
    assert.ok(unity.baselineB?.wire === "red_9", JSON.stringify(unity.baselineB));
    const afterFp = surfaceFingerprints(unity);
    assert.notEqual(afterFp.panel, beforeFp.panel);
    assert.equal(unity.journal?.index?.graphKey, unity.acceptedGraphKey);
    assert.equal(unity.journal?.index?.content?.usedMap, false);
    assert.deepEqual(unity.index?.badges ?? [], []);
    assert.equal(afterFp.wire, "red_9");
    assert.ok(after.acceptedRevision, JSON.stringify(after));
  } finally {
    await context.close();
  }
});

test("T03 chromium negative — панель устарела (DOM)", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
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
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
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
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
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
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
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
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await openConfigureRealWorker(context, port);
  try {
    await waitHeavyGraphSettled(page);
    const ownerBefore = await page.evaluate(() => {
      const wires = document.__topologyPlanner?.current?.networks ?? [];
      const wire = wires.find((item) => item.color === "red" && item.name === "red_1");
      return { count: wires.length, owner: wire?.ownerSectionId ?? null };
    });
    assert.ok(ownerBefore.count > 0);
    await setBrokenPort(page);
    await page.waitForTimeout(STANDARD_DEBOUNCE_MS + 300);
    const brokenFragment = await readRedOutputFragment(page);
    assert.match(brokenFragment ?? "", /red_output:\s*red_$/u, `ожидался незавершённый red_, получено: ${brokenFragment}`);
    const mid = await readWorkerIntegrationProbe(page);
    assert.equal(mid.bridgeInstalled, true);
    const ownerBroken = await page.evaluate(() => {
      const wires = document.__topologyPlanner?.current?.networks ?? [];
      const wire = wires.find((item) => item.color === "red" && item.name === "red_1");
      return { count: wires.length, owner: wire?.ownerSectionId ?? null };
    });
    assert.equal(ownerBroken.count, ownerBefore.count);
    assert.equal(ownerBroken.owner, ownerBefore.owner, "незавершённый порт не удаляет подтверждённую связь");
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
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const scheme = constantBlock(1);
  const page = await openConfigureRealWorker(context, port, { scheme });
  try {
    const broken = "Constant({ enabled: true, signals: [{ signal: SSignal.Signals.signal_A, constant: 1 }] })";
    const fixed = broken.replaceAll("SSignal", "Signal");
    await page.evaluate((delayMs) => {
      window.__configAnalysisDelayNextCheckMs = delayMs;
      window.__configAnalysisTestCheckLog = [];
      window.__paint04FreshOkAt = 0;
    }, PAINT04_CHECK_DELAY_MS);
    await page.locator("#document").fill(broken);
    const gapBeforeFixed = Date.now();
    await page.evaluate(() => {
      window.__configAnalysisDelayNextCheckMs = 0;
    });
    await page.locator("#document").fill(fixed);
    const gapMs = Date.now() - gapBeforeFixed;
    assert.ok(gapMs < PAINT04_CHECK_DELAY_MS - 500, `fixed слишком поздно: ${gapMs}ms`);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен", {
      timeout: 90_000,
    });
    await page.evaluate(() => {
      window.__paint04FreshOkAt = Date.now();
    });
    const settled = await page.locator("#document").evaluate((area) => ({
      value: area.value,
      start: area.selectionStart,
      end: area.selectionEnd,
      errs: area.closest(".fl-editor")?.querySelector(".fl-editor__paint")
        ?.querySelectorAll(".err, .err-point, .err-related").length ?? -1,
    }));
    assert.equal(settled.value, fixed);
    assert.equal(settled.errs, 0);
    await page.waitForFunction((delayMs) => {
      const log = window.__configAnalysisTestCheckLog ?? [];
      const scheduledAt = Number(window.__configAnalysisTestCheckScheduledAt ?? 0);
      const freshAt = Number(window.__paint04FreshOkAt ?? 0);
      const stale = log.find((entry) => entry.diagnostics > 0 && entry.at >= scheduledAt + delayMs - 200);
      return Boolean(stale && freshAt > 0);
    }, PAINT04_CHECK_DELAY_MS, { timeout: PAINT04_CHECK_DELAY_MS + 20_000 });
    const afterStale = await page.locator("#document").evaluate((area) => ({
      value: area.value,
      start: area.selectionStart,
      end: area.selectionEnd,
      errs: area.closest(".fl-editor")?.querySelector(".fl-editor__paint")
        ?.querySelectorAll(".err, .err-point, .err-related").length ?? -1,
      kind: document.querySelector("#editor-status")?.dataset.kind ?? "",
      log: [...(window.__configAnalysisTestCheckLog ?? [])],
      freshOkAt: window.__paint04FreshOkAt,
    }));
    assert.equal(afterStale.value, fixed, "устаревший check-section сменил текст");
    assert.equal(afterStale.errs, 0, "устаревший ответ вернул отметки");
    await page.waitForFunction(() => document.querySelector("#editor-status")?.dataset.kind === "ok", {
      timeout: PAINT04_CHECK_DELAY_MS + 25_000,
    });
    const kindAfterStale = await page.evaluate(() => document.querySelector("#editor-status")?.dataset.kind ?? "");
    assert.equal(kindAfterStale, "ok");
    assert.equal(afterStale.start, settled.start);
    assert.equal(afterStale.end, settled.end);
    const freshEntry = afterStale.log.find((entry) => entry.diagnostics === 0);
    const staleEntry = afterStale.log.find((entry) => entry.diagnostics > 0);
    assert.ok(freshEntry && staleEntry, afterStale.log);
    assert.ok(freshEntry.at <= afterStale.freshOkAt + 500, "fresh после UI OK");
    assert.ok(staleEntry.at > freshEntry.at, "stale не после fresh");
    const probe = await readWorkerIntegrationProbe(page);
    assert.equal(probe.bridgeInstalled, true);
  } finally {
    await context.close();
  }
});