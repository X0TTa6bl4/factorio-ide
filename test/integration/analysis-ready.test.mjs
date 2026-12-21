/** Integration: готовность редактора через контроллер (0009 BG-READY). */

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
  ANALYSIS_READY_TEST_PATH,
  EDITOR_ENTRY_PATHS,
  RUNNER_AREA,
} from "../fixtures/analysis-ready/expected.mjs";
import {
  ANALYSIS_READY_ROOT_SCHEME_MARK,
  assertNoForceReadyWithoutInspect,
  deliverStaleBridgeResponse,
  editDocumentPort,
  editDocumentSpace,
  openEditorEntry,
  openEditorEntryWrongDraftKey,
  readProjectSessionId,
  readReadinessProbe,
  waitFreshAcceptedPublication,
  waitFreshBridgeReady,
} from "../fixtures/analysis-ready/harness.mjs";
import { installWorkerMessageProbe } from "../fixtures/analysis-worker/harness.mjs";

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

test("реестр 0002 — analysis-ready.test.mjs в области network-panel", () => {
  const entry = registryEntry(ANALYSIS_READY_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${ANALYSIS_READY_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA));
  assert.equal(entry.executionProfile, "browser");
  assert.equal(entry.level, "integration");
});

test("контроль заглушки — createAnalysisEditorBridge бросает ANALYSIS_EDITOR_BRIDGE_STUB_MARKER", () => {
  assert.throws(
    () => createAnalysisEditorBridge({}),
    (error) => error instanceof Error && error.message === ANALYSIS_EDITOR_BRIDGE_STUB_MARKER,
  );
});

test("BG-READY.01 — открыть / и configure, старый ответ не завершает ожидание", { timeout: 360_000 }, async () => {
  const paths = [...EDITOR_ENTRY_PATHS].sort((left, right) => {
    if (left.includes("configure")) return -1;
    if (right.includes("configure")) return 1;
    return 0;
  });
  for (const pathname of paths) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await installWorkerMessageProbe(context);
    const page = await openEditorEntry(context, port, pathname);
    try {
      const sessionBefore = await readProjectSessionId(page);
      const before = await readReadinessProbe(page);
      assert.ok(before.networkCount > 0, `сети пусты на ${pathname}`);
      const networksBefore = before.networkCount;
      const journalBefore = before.journal?.requests?.length ?? 0;
      await editDocumentPort(page);
      const afterEdit = await readReadinessProbe(page);
      const staleDeliveredAt = Date.now();
      const stale = await deliverStaleBridgeResponse(page, { requestId: "stale-ready-01", graphKey: "stale-graph" });
      assert.equal(stale.delivered, true, JSON.stringify(stale));
      assert.equal(stale.accepted, false, "чужая публикация должна быть отклонена");
      const mid = await readReadinessProbe(page);
      assert.equal(mid.acceptedRevision, afterEdit.acceptedRevision, "acceptedRevision не меняется от stale");
      assert.equal(mid.networkCount, networksBefore, "панель не меняется от stale");
      assert.equal(mid.ready, false, "isReady не от старого ответа");
      await page.waitForTimeout(320);
      await assertNoForceReadyWithoutInspect(page, {
        staleAt: staleDeliveredAt,
        previousAccepted: afterEdit.acceptedRevision,
      });
      const journalAtStale = mid.journal?.requests?.length ?? journalBefore;
      await waitFreshAcceptedPublication(page, {
        previousAccepted: afterEdit.acceptedRevision ?? "",
        sinceMs: staleDeliveredAt,
        journalLengthBefore: journalAtStale,
        requireWorkerInspect: false,
        timeoutMs: 150_000,
      });
      const after = await readReadinessProbe(page);
      const sessionAfter = await readProjectSessionId(page);
      assert.equal(after.bridgeInstalled, true);
      assert.equal(after.ready, true);
      assert.notEqual(after.acceptedRevision, afterEdit.acceptedRevision, "принята свежая ревизия после правки");
      assert.equal(sessionAfter, sessionBefore, "сессия проекта не меняется");
      assert.equal(after.usesPlannerPending, false);
      assert.ok(after.acceptedRevision);
    } finally {
      await context.close();
    }
  }
});

test("BG-READY.02 — debounce 1000 и 0 мс: режимы различены, не planner recalc", { timeout: 240_000 }, async () => {
  const modes = [
    { debounceMs: 1000, label: "standard" },
    { debounceMs: 0, label: "immediate" },
  ];
  const journals = [];
  for (const mode of modes) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await openEditorEntry(context, port, EDITOR_ENTRY_PATHS[1], { debounceMs: mode.debounceMs });
    try {
      const recalcAtOpen = (await readReadinessProbe(page)).plannerRecalc;
      const prevAccepted = (await readReadinessProbe(page)).acceptedRevision;
      await page.locator("#document").evaluate((area) => {
        area.value = area.value.replace(/green_output: green_1/u, "green_output: green_9");
        area.focus();
        area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
      });
      await waitFreshBridgeReady(page, prevAccepted ?? "");
      const probe = await readReadinessProbe(page);
      assert.equal(probe.bridgeInstalled, true);
      assert.equal(probe.ready, true, `мост готов (${mode.label})`);
      assert.equal(probe.debounceMs, mode.debounceMs);
      assert.equal(probe.usesPlannerPending, false, `ожидание не через metrics pending (${mode.label})`);
      assert.equal(probe.plannerRecalc, recalcAtOpen, "recalcCount не условие готовности");
      const journal = probe.journal;
      assert.ok(journal?.requests?.length, JSON.stringify(journal));
      const token = probe.acceptedRevision ?? "";
      assert.ok(
        journal.requests.some((row) => token.startsWith(String(row.graphKey ?? ""))),
        `journal не привязан к acceptedRevision (${mode.label})`,
      );
      journals.push({
        mode: mode.label,
        journal,
        revision: probe.acceptedRevision,
      });
    } finally {
      await context.close();
    }
  }
  assert.notEqual(journals[0]?.journal?.mode, journals[1]?.journal?.mode);
  assert.ok(journals[0]?.revision && journals[1]?.revision);
});

function legacyHarnessPendingFromProbes(probes) {
  return Boolean(probes.legacyProbe);
}

function metricsHarnessPendingFromProbes(probes) {
  return Boolean(probes.metricsProbe);
}

test("BG-READY.I06 — журнал dual-probe pending", { timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await openEditorEntry(context, port, EDITOR_ENTRY_PATHS[1]);
  try {
    const journal = [];
    const readDual = () => page.evaluate(() => ({
      legacyProbe: Boolean(document.__topologyPlanner?.pendingRevision?.()),
      metricsProbe: Boolean(document.__flProjectAnalysisMetrics?.pendingTopology?.()),
    }));
    const initial = await readDual();
    journal.push({ phase: "initial", ...initial });
    await editDocumentPort(page);
    const afterEdit = await readDual();
    journal.push({
      phase: "after-edit",
      ...afterEdit,
      legacyHarness: legacyHarnessPendingFromProbes(afterEdit),
      metricsHarness: metricsHarnessPendingFromProbes(afterEdit),
    });
    const probe = await readReadinessProbe(page);
    journal.push({
      phase: "harness",
      usesPlannerPending: probe.usesPlannerPending,
      legacyPlannerPendingOnly: probe.legacyPlannerPendingOnly,
    });
    assert.equal(probe.usesPlannerPending, metricsHarnessPendingFromProbes(afterEdit), JSON.stringify(journal));
    const simulated = { legacyProbe: true, metricsProbe: false };
    journal.push({
      phase: "simulated-divergence",
      ...simulated,
      legacyHarness: legacyHarnessPendingFromProbes(simulated),
      metricsHarness: metricsHarnessPendingFromProbes(simulated),
    });
    assert.equal(journal.at(-1).legacyHarness, true, JSON.stringify(journal));
    assert.equal(journal.at(-1).metricsHarness, false, JSON.stringify(journal));
    assert.notEqual(journal.at(-1).legacyHarness, journal.at(-1).metricsHarness, JSON.stringify(journal));
    if (afterEdit.legacyProbe !== afterEdit.metricsProbe) {
      journal.push({ phase: "live-divergence", ...afterEdit });
      assert.equal(probe.usesPlannerPending, afterEdit.metricsProbe, JSON.stringify(journal));
      assert.notEqual(legacyHarnessPendingFromProbes(afterEdit), metricsHarnessPendingFromProbes(afterEdit));
    }
    assert.ok(journal.length >= 4, JSON.stringify(journal));
  } finally {
    await context.close();
  }
});

test("BG-READY.I06 — корень: без draftKey pathname схема не подхватывается", { timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await openEditorEntryWrongDraftKey(context, port, "/");
  try {
    await page.waitForTimeout(1500);
    const probe = await readReadinessProbe(page);
    const schemeText = await page.locator("#document").inputValue();
    assert.equal(
      schemeText.includes(ANALYSIS_READY_ROOT_SCHEME_MARK),
      false,
      "черновик под неверным ключом не должен попадать в редактор",
    );
    assert.equal(probe.networkCount, 0, "без черновика панель пуста");
  } finally {
    await context.close();
  }
});
