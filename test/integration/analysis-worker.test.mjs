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
  constantBlock,
  dispatchInput,
  openConfigureRealWorker,
  readRevisionUnity,
  readWorkerIntegrationProbe,
  replaceRedOutput,
  setBrokenPort,
  waitHeavyGraphSettled,
} from "../fixtures/analysis-worker/harness.mjs";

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
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await openConfigureRealWorker(context, port);
  try {
    const before = await readWorkerIntegrationProbe(page);
    assert.equal(before.workerActive, true, JSON.stringify(before));
    assert.equal(before.debounceMs, STANDARD_DEBOUNCE_MS);
    const stamp = Date.now();
    await replaceRedOutput(page, "red_9");
    await waitHeavyGraphSettled(page, STANDARD_DEBOUNCE_MS);
    assert.ok(Date.now() - stamp >= STANDARD_DEBOUNCE_MS - 150, "тяжёлый расчёт раньше срока");
    const after = await readWorkerIntegrationProbe(page);
    assert.equal(after.documentState, "Код проверен");
    assert.equal(after.bridgeInstalled, true, "ожидается контроллерный мост");
    const unity = await readRevisionUnity(page);
    assert.ok(unity.revision, JSON.stringify(unity));
    assert.equal(unity.diagnostics, unity.panel);
    assert.equal(unity.panel, unity.index);
    assert.ok(after.acceptedRevision, JSON.stringify(after));
  } finally {
    await context.close();
  }
});

test("CUT-02.02 — незавершённый порт: связь сохранена до валидной правки", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await openConfigureRealWorker(context, port);
  try {
    await waitHeavyGraphSettled(page, STANDARD_DEBOUNCE_MS);
    const ownerBefore = await page.evaluate(() => {
      const wires = document.__topologyPlanner?.current?.networks ?? [];
      const wire = wires.find((item) => item.color === "red" && item.name === "red_1");
      return { count: wires.length, owner: wire?.ownerSectionId ?? null };
    });
    assert.ok(ownerBefore.count > 0);
    await setBrokenPort(page);
    await page.waitForTimeout(STANDARD_DEBOUNCE_MS + 300);
    const mid = await readWorkerIntegrationProbe(page);
    assert.equal(mid.bridgeInstalled, true);
    const ownerBroken = await page.evaluate(() => {
      const wires = document.__topologyPlanner?.current?.networks ?? [];
      const wire = wires.find((item) => item.color === "red" && item.name === "red_1");
      return { count: wires.length, owner: wire?.ownerSectionId ?? null };
    });
    assert.equal(ownerBroken.count, ownerBefore.count);
    assert.equal(ownerBroken.owner, ownerBefore.owner, "незавершённый порт не удаляет подтверждённую связь");
    await replaceRedOutput(page, "red_3");
    await waitHeavyGraphSettled(page, STANDARD_DEBOUNCE_MS);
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
    await page.evaluate(() => {
      window.__configAnalysisDelayNextCheckMs = 3500;
      window.__configAnalysisTestCheckLog = [];
    });
    await page.locator("#document").fill(broken);
    await page.waitForFunction(() => {
      const kind = document.querySelector("#editor-status")?.dataset.kind;
      return kind === "error" || kind === "errors";
    }, { timeout: 90_000 });
    await page.evaluate(() => {
      window.__configAnalysisDelayNextCheckMs = 0;
    });
    await page.locator("#document").fill(fixed);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен", {
      timeout: 90_000,
    });
    const probe = await readWorkerIntegrationProbe(page);
    assert.equal(probe.bridgeInstalled, true);
    assert.equal(await page.locator("#document").inputValue(), fixed);
    const caret = await page.locator("#document").evaluate((area) => ({
      start: area.selectionStart,
      end: area.selectionEnd,
      errs: area.closest(".fl-editor")?.querySelector(".fl-editor__paint")
        ?.querySelectorAll(".err, .err-point, .err-related").length ?? -1,
    }));
    assert.equal(caret.errs, 0);
    await dispatchInput(page);
    const unity = await readRevisionUnity(page);
    assert.equal(unity.diagnostics, unity.panel);
    assert.ok(unity.revision);
  } finally {
    await context.close();
  }
});