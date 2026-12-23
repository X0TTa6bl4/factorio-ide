/** Integration: готовность редактора через контроллер (0009 BG-READY). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { startServer } from "../../dev/server.mjs";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import { CONFIGURATION_EXAMPLE } from "../../src/config-editor.js";
import { createAnalysisEditorBridge } from "../../src/modules/analysis-editor-bridge/application/index.mjs";
import {
  ANALYSIS_EDITOR_BRIDGE_STUB_MARKER,
  ANALYSIS_READY_TEST_PATH,
  EDITOR_ENTRY_PATHS,
  RUNNER_AREA,
} from "../fixtures/analysis-ready/expected.mjs";
import {
  ANALYSIS_READY_ROOT_SCHEME_MARK,
  baseDraft,
  assertNoForceReadyWithoutInspect,
  editDocumentPort,
  readTransportGateProbe,
  replayCapturedInspectProjectResult,
  editDocumentSpace,
  openEditorEntry,
  openEditorEntryWrongDraftKey,
  readProjectSessionId,
  readReadinessProbe,
  waitFreshAcceptedPublication,
  waitFreshBridgeReady,
  wrongDraftStorageKeys,
} from "../fixtures/analysis-ready/harness.mjs";
import { installWorkerMessageProbe, readConsumerSurfaces } from "../fixtures/analysis-worker/harness.mjs";
import { waitForOutboundKind, waitHeldInspectDelivery } from "../fixtures/analysis-worker/transport-gate.mjs";
import { productionBrowserContextOptions } from "../browser/editor-browser-profile.mjs";
import {
  ANALYSIS_READY_FIXTURE_NETWORKS,
  STARTER_EXAMPLE_NETWORK,
  readStarterExamplePanel,
  starterExamplePanelAccepted,
  waitEditorTopologyPublished,
  waitStarterExampleNetworkVisible,
} from "../browser/analysis-topology-readiness.mjs";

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
    const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
    await installWorkerMessageProbe(context);
    const page = await openEditorEntry(context, port, pathname);
    try {
      const loaded = await page.locator("#document").inputValue();
      assert.equal(loaded, baseDraft().scheme, `на ${pathname} должна быть схема фикстуры analysis-ready`);
      assert.equal(loaded.includes("Decider("), false, loaded);
      assert.match(loaded, /green_output: green_1/u);
      console.log(`@@BGREADY01@@${JSON.stringify({
        phase: "open",
        pathname,
        url: page.url(),
        scheme: loaded,
        hasGreen1: loaded.includes("green_output: green_1"),
        hasDecider: loaded.includes("Decider("),
      })}`);
      const sessionBefore = await readProjectSessionId(page);
      const before = await readReadinessProbe(page);
      assert.ok(before.networkCount > 0, `сети пусты на ${pathname}`);
      const gateBefore = await readTransportGateProbe(page);
      assert.ok(gateBefore.lastInspect, `нет capture inspect A: ${JSON.stringify(gateBefore)}`);
      await page.evaluate(() => {
        globalThis.__flWorkerTransportGate?.setHoldInspectProject(true);
      });
      const editAt = Date.now();
      await editDocumentPort(page);
      const edited = await page.locator("#document").inputValue();
      assert.match(edited, /green_output: green_9/u, `правка B должна дать green_9: ${edited}`);
      assert.equal(edited.includes("green_output: green_1"), false, edited);
      await waitForOutboundKind(page, "inspect-project", { sinceMs: editAt, timeoutMs: 35_000 });
      await waitHeldInspectDelivery(page, { minCount: 1, timeoutMs: 15_000 });
      const afterEdit = await readReadinessProbe(page);
      const consumersAfterEdit = await readConsumerSurfaces(page);
      const networksAfterEdit = afterEdit.networkCount;
      const heldBeforeReplay = await readTransportGateProbe(page);
      assert.ok(heldBeforeReplay.held >= 1, `B не удерживается до replay A: ${JSON.stringify(heldBeforeReplay)}`);
      console.log(`@@BGREADY01@@${JSON.stringify({
        phase: "held-B",
        pathname,
        held: heldBeforeReplay.held,
        heldRows: heldBeforeReplay.heldRows,
        lastInspect: heldBeforeReplay.lastInspect,
        acceptedRevision: afterEdit.acceptedRevision,
        ready: afterEdit.ready,
        editedSchemeHasGreen9: edited.includes("green_output: green_9"),
        editedSchemeHasGreen1: edited.includes("green_output: green_1"),
      })}`);
      const replayAt = Date.now();
      const replay = await replayCapturedInspectProjectResult(page);
      const gateAfterReplay = await readTransportGateProbe(page);
      const probeOnRefuse = {
        replay,
        gate: gateAfterReplay,
        readiness: await readReadinessProbe(page),
      };
      assert.equal(replay.ok, true, JSON.stringify(probeOnRefuse));
      assert.ok(replay.payloadId, `нет payloadId replay A: ${JSON.stringify(probeOnRefuse)}`);
      assert.equal(
        replay.delivered,
        true,
        `replay A не дошёл до обработчика inbound/id: ${JSON.stringify(probeOnRefuse)}`,
      );
      assert.ok(
        (replay.inboundReplay ?? []).some((row) => row.id === replay.payloadId && row.kind === "result"),
        `inbound не содержит payloadId A: ${JSON.stringify(probeOnRefuse)}`,
      );
      console.log(`@@BGREADY01@@${JSON.stringify({
        phase: "replay-A",
        pathname,
        payloadId: replay.payloadId,
        delivered: replay.delivered,
        inboundReplay: replay.inboundReplay,
        held: replay.held,
      })}`);
      assert.equal(replay.refused, true, `ожидался отказ inspect A при held B: ${JSON.stringify(probeOnRefuse)}`);
      const mid = await readReadinessProbe(page);
      const consumersAfterReplay = await readConsumerSurfaces(page);
      assert.equal(mid.acceptedRevision, afterEdit.acceptedRevision, "acceptedRevision не меняется от stale A");
      assert.equal(mid.networkCount, networksAfterEdit, "панель не меняется от stale A после edit");
      assert.equal(mid.ready, false, "isReady не от старого inspect");
      assert.equal(
        consumersAfterReplay.diagnostics?.renderStatusMark,
        consumersAfterEdit.diagnostics?.renderStatusMark,
        `диагностика изменилась от stale A: ${JSON.stringify({ before: consumersAfterEdit.diagnostics, after: consumersAfterReplay.diagnostics })}`,
      );
      assert.equal(
        consumersAfterReplay.panel?.networkFingerprint,
        consumersAfterEdit.panel?.networkFingerprint,
        `панель изменилась от stale A: ${JSON.stringify({ before: consumersAfterEdit.panel, after: consumersAfterReplay.panel })}`,
      );
      assert.equal(
        consumersAfterReplay.index?.journalMark,
        consumersAfterEdit.index?.journalMark,
        `индекс изменился от stale A: ${JSON.stringify({ before: consumersAfterEdit.index, after: consumersAfterReplay.index })}`,
      );
      assert.equal(
        consumersAfterReplay.hints?.optionsFingerprint ?? "",
        consumersAfterEdit.hints?.optionsFingerprint ?? "",
        `подсказки изменились от stale A: ${JSON.stringify({ before: consumersAfterEdit.hints, after: consumersAfterReplay.hints })}`,
      );
      console.log(`@@BGREADY01@@${JSON.stringify({
        phase: "refused-A",
        pathname,
        payloadId: replay.payloadId,
        refused: replay.refused,
        acceptedBefore: replay.acceptedBefore,
        acceptedAfter: replay.acceptedAfter,
        readyAfter: replay.readyAfter,
        journalGrew: replay.journalGrew,
        consumersUnchanged: true,
      })}`);
      await page.waitForTimeout(320);
      await assertNoForceReadyWithoutInspect(page, {
        staleAt: replayAt,
        previousAccepted: afterEdit.acceptedRevision,
      });
      const held = await readTransportGateProbe(page);
      assert.ok(held.held >= 1, `inspect B всё ещё удерживается: ${JSON.stringify(held)}`);
      const released = await page.evaluate(() => {
        globalThis.__flWorkerTransportGate?.setHoldInspectProject(false);
        return globalThis.__flWorkerTransportGate?.releaseHeld();
      });
      console.log(`@@BGREADY01@@${JSON.stringify({
        phase: "release-B",
        pathname,
        released,
      })}`);
      await waitFreshBridgeReady(page, afterEdit.acceptedRevision ?? "", 30_000);
      await waitFreshAcceptedPublication(page, {
        previousAccepted: afterEdit.acceptedRevision ?? "",
        timeoutMs: 30_000,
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
    const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
    const page = await openEditorEntry(context, port, EDITOR_ENTRY_PATHS[1], { debounceMs: mode.debounceMs });
    try {
      const probeOpen = await readReadinessProbe(page);
      const journalOpen = probeOpen.journal?.requests?.length ?? 0;
      const prevAccepted = probeOpen.acceptedRevision;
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
      assert.ok((probe.journal?.requests?.length ?? 0) >= journalOpen, "journal не регрессировал");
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

test("BG-READY.I06 — pending только через metrics и мост", { timeout: 120_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  const page = await openEditorEntry(context, port, EDITOR_ENTRY_PATHS[1]);
  try {
    const journal = [];
    const readMetricsPending = () => page.evaluate(() => ({
      metricsProbe: Boolean(document.__flProjectAnalysisMetrics?.pendingTopology?.()),
      bridgeReady: window.__analysisEditorBridge?.isReady?.() ?? false,
      bridgeInstalled: Boolean(window.__analysisEditorBridge),
    }));
    const initial = await readMetricsPending();
    journal.push({ phase: "initial", ...initial });
    await editDocumentPort(page);
    const afterEdit = await readMetricsPending();
    journal.push({ phase: "after-edit", ...afterEdit });
    const probe = await readReadinessProbe(page);
    journal.push({
      phase: "harness",
      usesPlannerPending: probe.usesPlannerPending,
      legacyPlannerPendingOnly: probe.legacyPlannerPendingOnly,
    });
    assert.equal(probe.usesPlannerPending, afterEdit.metricsProbe, JSON.stringify(journal));
    assert.equal(probe.legacyPlannerPendingOnly, false, JSON.stringify(journal));
    assert.ok(journal.length >= 3, JSON.stringify(journal));
  } finally {
    await context.close();
  }
});

test("BG-READY.I06 — контроль панели примера: пусто, фикстура, red_1", () => {
  assert.equal(
    starterExamplePanelAccepted({
      networks: [],
      exampleLoaded: true,
      fixtureMarkPresent: false,
    }),
    false,
    "пустая панель не принимается за сеть примера",
  );
  assert.equal(
    starterExamplePanelAccepted({
      networks: [...ANALYSIS_READY_FIXTURE_NETWORKS],
      exampleLoaded: false,
      fixtureMarkPresent: true,
    }),
    false,
    "сети чужой фикстуры не принимаются за сеть примера",
  );
  assert.equal(
    starterExamplePanelAccepted({
      networks: [STARTER_EXAMPLE_NETWORK],
      exampleLoaded: true,
      fixtureMarkPresent: false,
    }),
    true,
    "сеть red_1 стартового примера принимается",
  );
});

test("BG-READY.I06 — корень: без draftKey pathname схема не подхватывается", { timeout: 120_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  const page = await openEditorEntryWrongDraftKey(context, port, "/");
  const { wrongKey, rightKey } = wrongDraftStorageKeys("/");
  try {
    const opened = await page.evaluate(({ ownKey, foreignKey }) => ({
      ownDraft: localStorage.getItem(ownKey),
      foreignDraft: localStorage.getItem(foreignKey),
      keys: Object.keys(localStorage),
      scheme: document.querySelector("#document")?.value ?? "",
      tick: document.querySelector("#tick-value")?.textContent ?? null,
    }), { ownKey: rightKey, foreignKey: wrongKey });
    assert.equal(opened.ownDraft, null, `собственный черновик pathname должен отсутствовать: ${JSON.stringify(opened)}`);
    assert.ok(opened.foreignDraft, `чужой черновик должен лежать под неправильным ключом: ${JSON.stringify(opened)}`);
    const foreign = JSON.parse(opened.foreignDraft);
    assert.equal(foreign.scheme, baseDraft().scheme, "чужой черновик содержит схему фикстуры analysis-ready");
    assert.match(foreign.scheme, /green_output: green_1/u);
    assert.equal(
      opened.scheme.includes(ANALYSIS_READY_ROOT_SCHEME_MARK),
      false,
      "черновик под неверным ключом не должен попадать в редактор",
    );
    assert.equal(opened.scheme.includes("green_output: green_1"), false, opened.scheme);
    assert.equal(opened.scheme, CONFIGURATION_EXAMPLE, "на `/` без собственного черновика открыт CONFIGURATION_EXAMPLE");
    assert.equal(opened.tick, "—", "наблюдение панели выполняется до Play");

    await waitEditorTopologyPublished(page, 10_000, { requireNetworkBlocks: true });
    await waitStarterExampleNetworkVisible(page, 10_000);
    const probe = await readReadinessProbe(page);
    const panel = await readStarterExamplePanel(page);
    const schemeText = await page.locator("#document").inputValue();
    assert.equal(probe.bridgeInstalled, true, JSON.stringify(probe));
    assert.equal(probe.ready, true, JSON.stringify(probe));
    assert.equal(probe.usesPlannerPending, false, JSON.stringify(probe));
    assert.ok(probe.acceptedRevision, JSON.stringify(probe));
    assert.equal(panel.pending, false, JSON.stringify(panel));
    assert.equal(panel.bridgeReady, true, JSON.stringify(panel));
    assert.equal(panel.noWorker, false, JSON.stringify(panel));
    assert.equal(panel.tick, "—", "панель наблюдается до Play");
    assert.equal(panel.run, "none", JSON.stringify(panel));
    assert.equal(schemeText, CONFIGURATION_EXAMPLE);
    assert.equal(schemeText.includes(ANALYSIS_READY_ROOT_SCHEME_MARK), false);
    assert.equal(
      starterExamplePanelAccepted({
        ...panel,
        exampleLoaded: schemeText === CONFIGURATION_EXAMPLE,
        fixtureMarkPresent: schemeText.includes(ANALYSIS_READY_ROOT_SCHEME_MARK),
      }),
      true,
      `панель должна показывать сеть ${STARTER_EXAMPLE_NETWORK} примера: ${JSON.stringify(panel)}`,
    );
    assert.ok(panel.networks.includes(STARTER_EXAMPLE_NETWORK), JSON.stringify(panel));
    for (const foreignNetwork of ANALYSIS_READY_FIXTURE_NETWORKS) {
      assert.equal(panel.networks.includes(foreignNetwork), false, JSON.stringify(panel));
    }
    assert.notEqual(panel.networkCount, 0, "пустая панель не выполняет критерий стартового примера");
  } finally {
    await context.close();
  }
});
