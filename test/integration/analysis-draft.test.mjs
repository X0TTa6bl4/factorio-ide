/** Integration: черновик без повторного анализа (0009 BG-DRAFT). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { startServer } from "../../dev/server.mjs";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import { confirmAppDialog } from "../browser/app-dialog-helpers.mjs";
import { draftStorageKey } from "../fixtures/analysis-draft/draft-storage-key.mjs";
import {
  ANALYSIS_DRAFT_TEST_PATH,
  AUTOSAVE_MS,
  CONFIGURE_PATH,
  HEAVY_DEBOUNCE_MS,
  RUNNER_AREA,
} from "../fixtures/analysis-draft/expected.mjs";
import {
  appendSpace,
  installDraftObserve,
  openDraftPage,
  productionDraftContext,
  projectA,
  projectBOnly,
  projectDraft03,
  readBridgeTelemetry,
  readEditorInputRevision,
  readWorkerHeavyStarts,
  replaceNamedPort,
  shortenNamedPort,
  waitIncompletePortHandled,
} from "../fixtures/analysis-draft/harness.mjs";
import { BUDGET_COUNTER_KEYS } from "../fixtures/analysis-budget/expected.mjs";
import { assertAllSensorsConnected } from "../fixtures/analysis-budget/metrics.mjs";
import {
  assertFalseStorageControl,
  assertMainFullTreeScansUnchanged,
  assertDraftStorageLinksInputRevision,
  assertMainPathWithinBudget,
  assertStoredRevisionMatches,
  assertStoredSchemeMatchesInput,
  armHoldNextDraftWrite,
  counterDelta,
  advanceDraftClock,
  armDraftClock,
  readDraftObserve,
  readHeldDraftWrite,
  readMainBudgetCounters,
  readStoredDraft,
  readStoredNetworkOwner,
  releaseHeldDraftWrite,
  waitStoredNetworkOwner,
  resetMainBudgetCounters,
} from "../fixtures/analysis-draft/observe.mjs";
import { installWorkerMessageProbe } from "../fixtures/analysis-worker/harness.mjs";
import { waitEditorTopologyPublished } from "../browser/analysis-topology-readiness.mjs";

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

async function inspectCount(page) {
  return page.evaluate(() => (
    (globalThis.__flWorkerMessageProbe?.outbound ?? []).filter((row) => row.kind === "inspect-project").length
  ));
}

test("реестр 0002 — analysis-draft.test.mjs в области network-panel", () => {
  const entry = registryEntry(ANALYSIS_DRAFT_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${ANALYSIS_DRAFT_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA), JSON.stringify(entry));
  assert.equal(entry.executionProfile, "browser");
  assert.equal(entry.level, "integration");
});

test("BG-DRAFT.01 — пробел и порт на границах таймеров", { timeout: 300_000 }, async () => {
  const draft = projectA();

  const spaceContext = await productionDraftContext(browser);
  await installDraftObserve(spaceContext);
  await installWorkerMessageProbe(spaceContext);
  const spacePage = await openDraftPage(spaceContext, port, draft);
  try {
    await armDraftClock(spacePage);
    await resetMainBudgetCounters(spacePage);
    const treeBaseline = (await readMainBudgetCounters(spacePage)).main;
    const storedBefore = await readStoredDraft(spacePage);
    const inspectBefore = await inspectCount(spacePage);
    const writesBefore = (await readDraftObserve(spacePage)).writes.length;
    await appendSpace(spacePage);
    assertMainFullTreeScansUnchanged(treeBaseline, (await readMainBudgetCounters(spacePage)).main, "0 мс пробел");
    const schemeAfterSpace = await spacePage.locator("#document").inputValue();
    assert.equal(schemeAfterSpace, `${draft.scheme} `, "0 мс: DOM равен тексту с пробелом");
    assert.equal((await readStoredDraft(spacePage))?.scheme, storedBefore?.scheme, "0 мс: storage ещё старый текст");
    assert.equal(await inspectCount(spacePage), inspectBefore, "0 мс: inspect-project 0");
    await advanceDraftClock(spacePage, AUTOSAVE_MS - 1);
    assertMainFullTreeScansUnchanged(treeBaseline, (await readMainBudgetCounters(spacePage)).main, "399 мс пробел");
    assert.equal((await readDraftObserve(spacePage)).writes.length, writesBefore, "399 мс: 0 commit");
    assert.equal((await readStoredDraft(spacePage))?.revision, storedBefore?.revision, "399 мс: старый текст");
    await advanceDraftClock(spacePage, 1);
    const observe400 = await readDraftObserve(spacePage);
    assert.equal(observe400.flushStarts.length >= 1, true, "400 мс: старт штатной записи");
    const stored400 = await readStoredDraft(spacePage);
    assertStoredSchemeMatchesInput(stored400, schemeAfterSpace, "400 мс пробел");
    assert.equal(stored400?.revision, (storedBefore?.revision ?? 0) + 1, "vдо+1");
    assert.equal(await inspectCount(spacePage), inspectBefore, "400 мс: inspect-project 0");
    assertMainFullTreeScansUnchanged(treeBaseline, (await readMainBudgetCounters(spacePage)).main, "400 мс пробел");
    const heavyAfterSpace = (await readWorkerHeavyStarts(spacePage)).length;
    await advanceDraftClock(spacePage, HEAVY_DEBOUNCE_MS - AUTOSAVE_MS - 1);
    assert.equal((await readWorkerHeavyStarts(spacePage)).length, heavyAfterSpace, "999 мс пробел: тяжёлых 0");
    await advanceDraftClock(spacePage, 1);
    assert.equal((await readWorkerHeavyStarts(spacePage)).length, heavyAfterSpace, "1000 мс пробел: тяжёлых 0");
    assertMainFullTreeScansUnchanged(treeBaseline, (await readMainBudgetCounters(spacePage)).main, "1000 мс пробел");
  } finally {
    await spaceContext.close();
  }

  const portContext = await productionDraftContext(browser);
  await installDraftObserve(portContext);
  await installWorkerMessageProbe(portContext);
  const portPage = await openDraftPage(portContext, port, draft);
  try {
    await armDraftClock(portPage);
    await resetMainBudgetCounters(portPage);
    const portTreeBaseline = (await readMainBudgetCounters(portPage)).main;
    const storedBefore = await readStoredDraft(portPage);
    const inspectBefore = await inspectCount(portPage);
    const heavyBefore = (await readWorkerHeavyStarts(portPage)).length;
    const bridgeBefore = await readBridgeTelemetry(portPage);
    await replaceNamedPort(portPage, "a", "red_9");
    const schemeAfterPort = await portPage.locator("#document").inputValue();
    assert.match(schemeAfterPort, /constant a = new Constant\([\s\S]*red_output: red_9/u);
    assert.equal(await inspectCount(portPage), inspectBefore, "0 мс порт: inspect-project ещё 0");
    assertMainFullTreeScansUnchanged(portTreeBaseline, (await readMainBudgetCounters(portPage)).main, "0 мс порт");
    await advanceDraftClock(portPage, AUTOSAVE_MS - 1);
    assertMainFullTreeScansUnchanged(portTreeBaseline, (await readMainBudgetCounters(portPage)).main, "399 мс порт");
    assert.equal((await readStoredDraft(portPage))?.revision, storedBefore?.revision, "399 мс порт: записи нет");
    await advanceDraftClock(portPage, 1);
    const stored400 = await readStoredDraft(portPage);
    assertStoredSchemeMatchesInput(stored400, schemeAfterPort, "400 мс порт");
    assert.equal(await inspectCount(portPage), inspectBefore, "400 мс порт: inspect-project 0");
    assertMainFullTreeScansUnchanged(portTreeBaseline, (await readMainBudgetCounters(portPage)).main, "400 мс порт");
    await advanceDraftClock(portPage, HEAVY_DEBOUNCE_MS - 1 - AUTOSAVE_MS);
    assertMainFullTreeScansUnchanged(portTreeBaseline, (await readMainBudgetCounters(portPage)).main, "999 мс порт");
    assert.equal((await readWorkerHeavyStarts(portPage)).length, heavyBefore, "999 мс: тяжёлый ещё не стартовал");
    await advanceDraftClock(portPage, 1);
    const telemetry1000 = await readBridgeTelemetry(portPage);
    const heavyAt1000 = (await readWorkerHeavyStarts(portPage)).length;
    assert.equal(
      heavyAt1000 - heavyBefore,
      1,
      `1000 мс: один тяжёлый; telemetry=${JSON.stringify(telemetry1000)} inspect=${heavyAt1000}`,
    );
    await waitEditorTopologyPublished(portPage, 90_000);
    const storedAfter = await readStoredDraft(portPage);
    assertStoredSchemeMatchesInput(storedAfter, schemeAfterPort, "после порта");
    const bridgeAfter = await readBridgeTelemetry(portPage);
    assert.notEqual(bridgeAfter.telemetry?.heavyDueAt, undefined);
    assert.equal(
      assertFalseStorageControl(stored400, draft.scheme, schemeAfterPort),
      false,
      "контроль: успешная запись не оставляет прежний текст",
    );
    void bridgeBefore;
  } finally {
    await portContext.close();
  }
});

test("BG-DRAFT.02 — запись с реальным Worker", { timeout: 300_000 }, async () => {
  const context = await productionDraftContext(browser);
  await installDraftObserve(context);
  await installWorkerMessageProbe(context);
  const draft = projectA();
  const page = await openDraftPage(context, port, draft);
  try {
    await armDraftClock(page);
    await resetMainBudgetCounters(page);
    const beforeCounters = await readMainBudgetCounters(page);
    const beforeHeavy = (await readWorkerHeavyStarts(page)).length;
    const revisionBeforeStored = (await readStoredDraft(page))?.revision ?? null;
    const observeBefore = await readDraftObserve(page);
    await replaceNamedPort(page, "a", "red_3");
    const schemeAfterInput = await page.locator("#document").inputValue();
    const revisionAfterInput = await readEditorInputRevision(page);
    assert.ok(revisionAfterInput != null, "ревизия ввода доступна до записи");
    const countersAfterTyping = await readMainBudgetCounters(page);
    assertMainPathWithinBudget(beforeCounters.main, countersAfterTyping.main, "ввод порта до flush", {
      fullTreeScans: 0,
      projectSerializations: 0,
      requireConnectedSensors: false,
    });
    await advanceDraftClock(page, AUTOSAVE_MS);
    const stored = await readStoredDraft(page);
    const reread = await readStoredDraft(page);
    assertStoredSchemeMatchesInput(stored, schemeAfterInput, "BG-DRAFT.02");
    assertStoredSchemeMatchesInput(reread, schemeAfterInput, "повторное чтение storage");
    assert.equal(stored?.revision, reread?.revision, "ревизия storage стабильна при повторном чтении");
    const observeFlush = await readDraftObserve(page);
    assertDraftStorageLinksInputRevision(
      observeFlush,
      revisionAfterInput,
      stored,
      schemeAfterInput,
      "BG-DRAFT.02 r/v",
    );
    assert.match(stored?.scheme ?? "", /red_3/u);
    if (revisionBeforeStored != null) {
      assert.ok((stored?.revision ?? 0) > revisionBeforeStored, "autosave увеличивает ревизию черновика");
    }
    const afterFlushCounters = await readMainBudgetCounters(page);
    const wired = assertAllSensorsConnected({ main: afterFlushCounters.main, keys: BUDGET_COUNTER_KEYS }, "main");
    assert.equal(wired.ok, true, JSON.stringify(wired));
    assertMainPathWithinBudget(countersAfterTyping.main, afterFlushCounters.main, "autosave flush", {
      fullTreeScans: 0,
      projectSerializations: 0,
    });
    const heavyAfterFlush = (await readWorkerHeavyStarts(page)).length;
    assert.equal(heavyAfterFlush, beforeHeavy, "autosave не запускает новый тяжёлый анализ");
    await advanceDraftClock(page, HEAVY_DEBOUNCE_MS);
    await page.waitForFunction(
      (before) => (
        (globalThis.__flWorkerMessageProbe?.outbound ?? []).filter((row) => row.kind === "inspect-project").length
          > before
      ),
      beforeHeavy,
      { timeout: 20_000 },
    );
    assert.equal((await readWorkerHeavyStarts(page)).length - beforeHeavy, 1, "порт даёт один тяжёлый по сроку");
    const observeAfter = await readDraftObserve(page);
    assert.ok(observeAfter.writes.length > observeBefore.writes.length, "запись готовой строки отделена");
    assert.ok(observeAfter.flushStarts.length >= observeBefore.flushStarts.length, "старт записи отмечен отдельно");
    await page.close();
    const reopen = await context.newPage();
    await reopen.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
    await reopen.locator("#document").waitFor();
    const loaded = await reopen.locator("#document").inputValue();
    assert.equal(loaded, schemeAfterInput, "новое открытие читает red_3");
    const storedReopen = await readStoredDraft(reopen);
    assert.equal(storedReopen?.revision, stored?.revision, "та же сохранённая v");
    assert.throws(
      () => assertStoredSchemeMatchesInput({ ...stored, scheme: schemeAfterInput.replace("red_3", "red_1") }, schemeAfterInput, "ложный текст"),
      /не совпал/,
    );
    assert.throws(
      () => assertStoredRevisionMatches({ ...stored, revision: (stored.revision ?? 0) - 1 }, stored.revision, "ложная v"),
      /ревизия не совпала/,
    );
    assert.throws(
      () => assertDraftStorageLinksInputRevision(
        observeFlush,
        `${revisionAfterInput}-foreign`,
        stored,
        schemeAfterInput,
        "чужая r",
      ),
      /журнал записи r не совпал|ревизия ввода/,
    );
    assert.notEqual(String(stored?.revision), String(revisionAfterInput), "рост v не выдаётся за r");
    await reopen.close();
  } finally {
    await context.close();
  }
});

test("BG-DRAFT.03 — смена владельца сети при pending", { timeout: 300_000 }, async () => {
  const context = await productionDraftContext(browser);
  await installDraftObserve(context);
  await installWorkerMessageProbe(context);
  const draft = projectDraft03();
  const page = await openDraftPage(context, port, draft);
  try {
    const ownerRed1 = await waitStoredNetworkOwner(page, "red_1");
    const ownerRed9 = await waitStoredNetworkOwner(page, "red_9");
    assert.equal(ownerRed1?.ownerSectionId, "s1", JSON.stringify(ownerRed1));
    assert.equal(ownerRed9?.ownerSectionId, "s3", JSON.stringify(ownerRed9));
    await armDraftClock(page);
    await page.evaluate(() => {
      globalThis.__flWorkerTransportGate?.setHoldInspectProject?.(true);
    });
    await replaceNamedPort(page, "x", "red_1");
    const schemePending = await page.locator("#document").inputValue();
    await advanceDraftClock(page, AUTOSAVE_MS);
    const storedPending = await readStoredDraft(page);
    assertStoredSchemeMatchesInput(storedPending, schemePending, "pending");
    const pendingRed1 = await readStoredNetworkOwner(page, "red_1");
    const pendingRed9 = await readStoredNetworkOwner(page, "red_9");
    assert.equal(pendingRed1?.ownerSectionId, "s1", "до графа red_1→s1");
    assert.equal(pendingRed9?.ownerSectionId, "s3", "до графа red_9→s3");
    await advanceDraftClock(page, HEAVY_DEBOUNCE_MS);
    await page.evaluate(() => {
      globalThis.__flWorkerTransportGate?.setHoldInspectProject?.(false);
      globalThis.__flWorkerTransportGate?.releaseHeld?.();
    });
    await waitEditorTopologyPublished(page, 90_000);
    const ownerAfterRed1 = await readStoredNetworkOwner(page, "red_1");
    const ownerAfterRed9 = await readStoredNetworkOwner(page, "red_9");
    assert.equal(ownerAfterRed1?.ownerSectionId, "s3", "после графа red_1→s3");
    assert.equal(ownerAfterRed9?.ownerSectionId, "s3", "после графа red_9→s3");
    const storedAfter = await readStoredDraft(page);
    assert.equal(storedAfter.revision, storedPending.revision, "владелец обновлён без нового ввода");
    await page.close();
    const reload = await context.newPage();
    await reload.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
    await reload.locator("#document").waitFor();
    assert.equal(await reload.locator("#document").inputValue(), schemePending);
    const reloadRed1 = await readStoredNetworkOwner(reload, "red_1");
    const reloadRed9 = await readStoredNetworkOwner(reload, "red_9");
    assert.equal(reloadRed1?.ownerSectionId, "s3");
    assert.equal(reloadRed9?.ownerSectionId, "s3");
    await reload.close();
  } finally {
    await context.close();
  }
});

test("BG-DRAFT.04 — незавершённый порт и ранний pagehide", { timeout: 180_000 }, async () => {
  const draft = projectA();
  let primaryError = null;
  const context = await productionDraftContext(browser);
  await installDraftObserve(context);
  await installWorkerMessageProbe(context);
  const page = await openDraftPage(context, port, draft);
  try {
    const ownerBefore = await waitStoredNetworkOwner(page, "red_1");
    assert.equal(ownerBefore?.ownerSectionId, "s1");
    await resetMainBudgetCounters(page);
    const budgetBeforeHide = await readMainBudgetCounters(page);
    await shortenNamedPort(page, "a");
    await waitIncompletePortHandled(page, 45_000);
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
    });
    await page.waitForFunction((key) => localStorage.getItem(key)?.includes("red_output: red_"), draftStorageKey(CONFIGURE_PATH));
    const budgetAfterHide = await readMainBudgetCounters(page);
    assertMainFullTreeScansUnchanged(budgetBeforeHide.main, budgetAfterHide.main, "pagehide flush на main");
    const schemeBroken = await page.locator("#document").inputValue();
    await page.close();
    const reload = await context.newPage();
    await reload.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
    await reload.locator("#document").waitFor();
    const loaded = await reload.locator("#document").inputValue();
    assert.equal(loaded, schemeBroken, "reload без seed читает незавершённый текст");
    const stored = await readStoredDraft(reload);
    assertStoredSchemeMatchesInput(stored, schemeBroken, "после reload storage");
    const ownerAfter = await readStoredNetworkOwner(reload, "red_1");
    assert.equal(ownerAfter?.ownerSectionId, "s1", "последний подтверждённый red_1→s1");
    await reload.close();
  } catch (error) {
    primaryError = error;
  } finally {
    await context.close();
  }

  const noWorker = await productionDraftContext(browser);
  await installDraftObserve(noWorker);
  await installWorkerMessageProbe(noWorker);
  const seedPage = await openDraftPage(noWorker, port, draft);
  const schemeA = await seedPage.locator("#document").inputValue();
  await seedPage.close();
  const blocked = await noWorker.newPage();
  await blocked.addInitScript(() => {
    window.__configAnalysisNoWorker = true;
  });
  await blocked.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
  await blocked.locator("#document").waitFor();
  assert.equal(await blocked.locator("#document").inputValue(), schemeA);
  await shortenNamedPort(blocked, "a");
  await waitIncompletePortHandled(blocked, 45_000, { requireBridge: false });
  const schemeBrokenNoWorker = await blocked.locator("#document").inputValue();
  await blocked.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
  });
  await blocked.waitForFunction(
    (key) => localStorage.getItem(key)?.includes("red_output: red_"),
    draftStorageKey(CONFIGURE_PATH),
  );
  const suitability = await blocked.evaluate(() => ({
    noWorker: window.__configAnalysisNoWorker === true,
    bridgeInstalled: Boolean(window.__analysisEditorBridge),
    inspectOutbound: (globalThis.__flWorkerMessageProbe?.outbound ?? [])
      .filter((row) => row.kind === "inspect-project").length,
    documentState: document.querySelector("#document-state")?.textContent ?? "",
  }));
  assert.equal(suitability.noWorker, true, "отказ анализа задан до загрузки");
  assert.equal(suitability.bridgeInstalled, false, "мост не создаётся при отказе Worker");
  assert.equal(suitability.inspectOutbound, 0, "нет inspect-project");
  await blocked.close();
  const reloadNoWorker = await noWorker.newPage();
  await reloadNoWorker.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
  await reloadNoWorker.locator("#document").waitFor();
  const loadedNoWorker = await reloadNoWorker.locator("#document").inputValue();
  assert.equal(loadedNoWorker, schemeBrokenNoWorker, "noWorker reload без seed: незавершённый текст");
  const storedNoWorker = await readStoredDraft(reloadNoWorker);
  assertStoredSchemeMatchesInput(storedNoWorker, schemeBrokenNoWorker, "noWorker pagehide bytes");
  const ownerNoWorker = await readStoredNetworkOwner(reloadNoWorker, "red_1");
  assert.equal(ownerNoWorker?.ownerSectionId, "s1", "noWorker: подтверждённый red_1→s1");
  await reloadNoWorker.close();
  await noWorker.close();
  if (primaryError) throw primaryError;
});

test("BG-DRAFT.05 — задержка записи и конфликт хранения", { timeout: 300_000 }, async () => {
  const context = await productionDraftContext(browser);
  await installDraftObserve(context);
  const configureKey = draftStorageKey(CONFIGURE_PATH);
  const draft = projectA();
  const first = await openDraftPage(context, port, draft);
  try {
    await armDraftClock(first);
    await armHoldNextDraftWrite(first);
    await appendSpace(first);
    await advanceDraftClock(first, AUTOSAVE_MS);
    const held = await readHeldDraftWrite(first);
    assert.ok(held?.value, "реальная попытка r1 удержана до применения");
    await appendSpace(first);
    const released = await releaseHeldDraftWrite(first);
    assert.equal(released.released, true, JSON.stringify(released));
    await advanceDraftClock(first, AUTOSAVE_MS);
    const storedTwo = await readStoredDraft(first);
    assert.equal(storedTwo?.scheme, `${draft.scheme}  `, "два пробела после гонки r1/r2");
    await first.close();
    const reopen = await context.newPage();
    await reopen.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
    await reopen.locator("#document").waitFor();
    assert.equal(await reopen.locator("#document").inputValue(), `${draft.scheme}  `);
    await reopen.close();

    const tabB = await context.newPage();
    await tabB.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
    await tabB.locator("#document").waitFor();
    await armHoldNextDraftWrite(tabB);
    await appendSpace(tabB);
    const projectB = projectBOnly();
    await tabB.locator("[data-draft-file]").setInputFiles({
      name: "project-b.f-logic-draft.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({
        format: "f-logic-draft",
        version: 1,
        revision: 1,
        scheme: projectB.scheme,
        scenario: projectB.scenario,
        active: projectB.active,
        tree: projectB.tree,
      })),
    });
    await confirmAppDialog(tabB);
    await tabB.waitForFunction(() => document.querySelector("#document")?.value.includes("green_7"));
    await releaseHeldDraftWrite(tabB);
    const storedB = await readStoredDraft(tabB);
    assert.match(storedB?.scheme ?? "", /green_7/u);
    assert.doesNotMatch(storedB?.scheme ?? "", /constant a /u, "поздняя r1 не меняет B");
    await tabB.close();

    const left = await openDraftPage(context, port, draft);
    const right = await context.newPage();
    await right.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
    await right.locator("#document").waitFor();
    await right.evaluate(() => {
      const original = window.setTimeout.bind(window);
      window.setTimeout = (fn, delay, ...args) => original(fn, Math.max(Number(delay) || 0, 8000), ...args);
    });
    await right.locator("#document").fill("from-tab-b");
    await left.locator("#document").fill("from-tab-a");
    await left.waitForFunction((key) => localStorage.getItem(key)?.includes("from-tab-a"), configureKey);
    await right.locator("#draft-conflict").waitFor({ state: "visible" });
    assert.equal(await right.locator("#document").inputValue(), "from-tab-b");
    const storedConflict = await readStoredDraft(right);
    assert.match(storedConflict?.scheme ?? "", /from-tab-a/u);
    await right.getByRole("button", { name: "Оставить этот текст" }).click();
    const storedAfter = await readStoredDraft(left);
    assert.match(storedAfter?.scheme ?? "", /from-tab-b/u);
    await right.close();
    await left.close();
  } finally {
    await context.close();
  }
});
