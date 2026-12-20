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
  deliverStaleBridgeResponse,
  editDocumentSpace,
  filterLiveSignals,
  openEditorEntry,
  readReadinessProbe,
  waitBridgeReady,
} from "../fixtures/analysis-ready/harness.mjs";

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

test("BG-READY.01 — открыть / и configure, старый ответ не завершает ожидание", { timeout: 240_000 }, async () => {
  for (const pathname of EDITOR_ENTRY_PATHS) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await openEditorEntry(context, port, pathname);
    try {
      await filterLiveSignals(page);
      const before = await readReadinessProbe(page);
      assert.ok(before.networkCount > 0, `сети пусты на ${pathname}`);
      await editDocumentSpace(page);
      const stale = await deliverStaleBridgeResponse(page, { requestId: "stale-ready-01", graphKey: "stale-graph" });
      assert.equal(stale.delivered, true, JSON.stringify(stale));
      const mid = await readReadinessProbe(page);
      assert.equal(mid.ready, false, "готовность не должна наступать от старого ответа");
      const readyWait = await waitBridgeReady(page);
      const after = await readReadinessProbe(page);
      assert.equal(after.bridgeInstalled, true);
      assert.equal(readyWait.ready, true, "мост должен подтвердить актуальную ревизию");
      assert.equal(after.ready, true);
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
      await editDocumentSpace(page);
      const readyWait = await waitBridgeReady(page);
      const probe = await readReadinessProbe(page);
      assert.equal(probe.bridgeInstalled, true);
      assert.equal(readyWait.ready, true, `мост готов (${mode.label})`);
      assert.equal(probe.debounceMs, mode.debounceMs);
      assert.equal(probe.usesPlannerPending, false, `ожидание не через planner (${mode.label})`);
      journals.push({
        mode: mode.label,
        journal: probe.journal,
        revision: probe.acceptedRevision,
      });
    } finally {
      await context.close();
    }
  }
  assert.notEqual(journals[0]?.journal?.mode, journals[1]?.journal?.mode);
  assert.ok(journals[0]?.revision && journals[1]?.revision);
});