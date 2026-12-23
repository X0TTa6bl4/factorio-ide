/** Integration: черновик без повторного анализа (0009 BG-DRAFT). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { startServer } from "../../dev/server.mjs";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import { confirmAppDialog } from "../browser/app-dialog-helpers.mjs";
import { draftRecoveryStorageKey, draftStorageKey } from "../fixtures/analysis-draft/draft-storage-key.mjs";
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
  dispatchPagehide,
  installRecoveryWriteFailure,
  readWorkerHeavyStarts,
  replaceNamedPort,
  shortenNamedPort,
} from "../fixtures/analysis-draft/harness.mjs";
import { BUDGET_COUNTER_KEYS } from "../fixtures/analysis-budget/expected.mjs";
import { assertAllSensorsConnected } from "../fixtures/analysis-budget/metrics.mjs";
import {
  assertFalseStorageControl,
  assertMainFullTreeScansUnchanged,
  assertDraftStorageLinksInputRevision,
  assertLastWriteSource,
  assertMainBudgetZeroWindow,
  assertMainPathWithinBudget,
  assertStoredRevisionMatches,
  assertStoredSchemeMatchesInput,
  armHoldNextDraftWrite,
  assertRecoveryKeyAbsent,
  advanceDraftClock,
  armDraftClock,
  readDraftObserve,
  readStoredRecovery,
  readHeldDraftWrite,
  readMainBudgetCounters,
  readStoredDraft,
  readStoredNetworkOwner,
  releaseHeldDraftWrite,
  waitStoredNetworkOwner,
  resetMainBudgetCounters,
} from "../fixtures/analysis-draft/observe.mjs";
import {
  assertDraftSnapshotNotReadyNote,
  assertFullSlotUnchangedWhileHeld,
  assertPackagingRevision,
  assertRecoveryRecord,
  assertReportNotConfirmedForRevision,
  clickDraftExport,
  parseExportedDraftFile,
  readDownloadUtf8,
  readVisibleDraftNote,
  treeSectionScheme,
  waitForFullSlotCommit,
  waitForInboundPackagingSameRevision,
  waitForPackagingOutbound,
} from "../fixtures/analysis-draft/packaging.mjs";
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

async function assertPagehideMainBudgetZero(page, label) {
  const before = await readMainBudgetCounters(page);
  const wired = assertAllSensorsConnected({ main: before.main, keys: BUDGET_COUNTER_KEYS }, "main");
  assert.equal(wired.ok, true, JSON.stringify(wired));
  await dispatchPagehide(page);
  const after = await readMainBudgetCounters(page);
  assertMainBudgetZeroWindow(before.main, after.main, label);
}

async function runRecoveryVersionMismatchChoice(browser, serverPort, draft, configureKey, choice) {
  const mismatch = await productionDraftContext(browser);
  await installDraftObserve(mismatch);
  await installWorkerMessageProbe(mismatch);
  const seed = await openDraftPage(mismatch, serverPort, draft);
  const other = await mismatch.newPage();
  await other.goto(`http://127.0.0.1:${serverPort}${CONFIGURE_PATH}`);
  await other.locator("#document").waitFor();
  const otherScheme = `${draft.scheme}\n`;
  await other.locator("#document").fill(otherScheme);
  await other.waitForFunction((key) => {
    const raw = localStorage.getItem(key);
    try {
      return (JSON.parse(String(raw)).revision ?? 0) > 1;
    } catch {
      return false;
    }
  }, configureKey, { timeout: 15_000 });
  const bumped = await readStoredDraft(other);
  assert.equal(bumped?.scheme, otherScheme, "05г-v: другая вкладка записала свой текст");
  await armDraftClock(seed);
  await seed.evaluate(() => globalThis.__flWorkerTransportGate?.setHoldDraftPackaging?.(true));
  await shortenNamedPort(seed, "a");
  const recoveryRevision = await readEditorInputRevision(seed);
  assert.ok(recoveryRevision != null, "05г-v: r recovery обязательна");
  const recoveryScheme = await seed.locator("#document").inputValue();
  assert.match(recoveryScheme, /red_output: red_/u, "05г-v: recovery-текст с незавершённым портом");
  await dispatchPagehide(seed);
  const recoveryWritten = await readStoredRecovery(seed);
  assert.ok(recoveryWritten, "05г-v: recovery записан");
  assertRecoveryRecord(recoveryWritten, {
    baseRevision: bumped?.revision ?? null,
    activeSection: "s1",
    inputRevision: recoveryRevision,
    schemeFragment: /red_output: red_/u,
    label: "05г-v writer",
  });
  const fullAfterHide = await readStoredDraft(seed);
  assert.equal(fullAfterHide?.scheme, otherScheme, "05г-v: полный слот остаётся версией другой вкладки");
  assert.equal(fullAfterHide?.revision, bumped?.revision, "05г-v: v полного слота не сброшена recovery");
  await seed.close();
  await other.close();

  const reopen = await mismatch.newPage();
  await reopen.goto(`http://127.0.0.1:${serverPort}${CONFIGURE_PATH}`);
  await reopen.locator("#document").waitFor();
  await reopen.locator("#draft-conflict").waitFor({ state: "visible" });
  assert.equal(await reopen.getByRole("button", { name: "Оставить этот текст" }).count(), 1);
  assert.equal(await reopen.getByRole("button", { name: "Взять другую версию" }).count(), 1);
  const storedBeforeChoice = await readStoredDraft(reopen);
  const recoveryBeforeChoice = await readStoredRecovery(reopen);
  assert.equal(storedBeforeChoice?.scheme, otherScheme, "05г-v: до выбора полный слот — версия другой вкладки");
  assert.equal(storedBeforeChoice?.revision, bumped?.revision, "05г-v: до выбора v полного слота");
  assert.ok(recoveryBeforeChoice, "05г-v: до выбора :recovery на месте");
  assertRecoveryRecord(recoveryBeforeChoice, {
    baseRevision: bumped?.revision ?? null,
    activeSection: "s1",
    inputRevision: recoveryRevision,
    schemeFragment: /red_output: red_/u,
    label: "05г-v до выбора",
  });
  const recoveryText = String(
    recoveryBeforeChoice.scheme ?? recoveryBeforeChoice.sectionScheme ?? recoveryBeforeChoice.text ?? "",
  );
  assert.equal(recoveryText, recoveryScheme, "05г-v: recovery хранит текст writer");
  assert.equal(
    await reopen.locator("#document").inputValue(),
    otherScheme,
    "05г-v: открытие загружает актуальный полный слот, не подменяет recovery",
  );
  assert.notEqual(storedBeforeChoice?.scheme, recoveryText, "05г-v: оба текста различны и доступны");

  if (choice === "keep") {
    await reopen.getByRole("button", { name: "Оставить этот текст" }).click();
    const storedKeep = await waitForFullSlotCommit(reopen, {
      scheme: recoveryScheme,
      minRevision: (bumped?.revision ?? 0) + 1,
    });
    assert.equal(storedKeep?.scheme, recoveryScheme, "05г-v keep: recovery-текст в актуальном снимке");
    assert.match(storedKeep?.scheme ?? "", /red_output: red_/u);
    assert.equal(await reopen.locator("#document").inputValue(), recoveryScheme, "05г-v keep: редактор с recovery-текстом");
    await assertRecoveryKeyAbsent(reopen, CONFIGURE_PATH, "05г-v keep");
  } else {
    await reopen.getByRole("button", { name: "Взять другую версию" }).click();
    await reopen.locator("#draft-conflict").waitFor({ state: "hidden" });
    const storedTake = await readStoredDraft(reopen);
    assert.equal(storedTake?.scheme, otherScheme, "05г-v take: полный слот оставлен");
    assert.equal(storedTake?.revision, bumped?.revision, "05г-v take: v полного слота не менялась выбором");
    assert.equal(await reopen.locator("#document").inputValue(), otherScheme, "05г-v take: редактор с полным слотом");
    await assertRecoveryKeyAbsent(reopen, CONFIGURE_PATH, "05г-v take");
  }

  await reopen.close();
  await mismatch.close();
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
    const stored400 = await waitForFullSlotCommit(spacePage, {
      scheme: schemeAfterSpace,
      minRevision: (storedBefore?.revision ?? 0) + 1,
    });
    assertStoredSchemeMatchesInput(stored400, schemeAfterSpace, "400 мс пробел");
    assert.equal(stored400?.revision, (storedBefore?.revision ?? 0) + 1, "vдо+1");
    await assertRecoveryKeyAbsent(spacePage, CONFIGURE_PATH, "400 мс пробел");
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
    const stored400 = await waitForFullSlotCommit(portPage, {
      scheme: schemeAfterPort,
      minRevision: (storedBefore?.revision ?? 0) + 1,
    });
    assertStoredSchemeMatchesInput(stored400, schemeAfterPort, "400 мс порт");
    await assertRecoveryKeyAbsent(portPage, CONFIGURE_PATH, "400 мс порт");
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
    const baselineStored = await readStoredDraft(page);
    const revisionBeforeStored = baselineStored?.revision ?? null;
    const observeBefore = await readDraftObserve(page);
    await page.evaluate(() => {
      globalThis.__flWorkerTransportGate?.setHoldDraftPackaging?.(true);
    });
    await replaceNamedPort(page, "a", "red_3");
    const schemeAfterInput = await page.locator("#document").inputValue();
    const revisionAfterInput = await readEditorInputRevision(page);
    assert.ok(revisionAfterInput != null, "BG-DRAFT.02: r ввода обязательна");
    const countersAfterTyping = await readMainBudgetCounters(page);
    assertMainPathWithinBudget(beforeCounters.main, countersAfterTyping.main, "ввод порта до flush", {
      fullTreeScans: 0,
      projectSerializations: 0,
      requireConnectedSensors: false,
    });
    await advanceDraftClock(page, AUTOSAVE_MS);
    const packagingOutbound = await waitForPackagingOutbound(page, 20_000);
    assert.ok(packagingOutbound.length >= 1, `BG-DRAFT.02: pack-draft ${JSON.stringify(packagingOutbound)}`);
    const packagingRow = packagingOutbound.at(-1);
    assertPackagingRevision(packagingRow, revisionAfterInput, "BG-DRAFT.02");
    await assertFullSlotUnchangedWhileHeld(page, baselineStored, "до inbound упаковки");
    await assertReportNotConfirmedForRevision(page, revisionAfterInput, "до release упаковки");
    await waitForInboundPackagingSameRevision(page, packagingRow, 20_000);
    await page.evaluate(() => {
      globalThis.__flWorkerTransportGate?.setHoldDraftPackaging?.(false);
      globalThis.__flWorkerTransportGate?.releaseHeld?.();
    });
    const stored = await waitForFullSlotCommit(page, {
      scheme: schemeAfterInput,
      minRevision: (revisionBeforeStored ?? 0) + 1,
    });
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
    const inputRevisionBefore = await readEditorInputRevision(page);
    assert.ok(inputRevisionBefore != null, "BG-DRAFT.03: r до правки обязательна");
    await armDraftClock(page);
    await page.evaluate(() => {
      globalThis.__flWorkerTransportGate?.setHoldInspectProject?.(true);
    });
    await replaceNamedPort(page, "x", "red_1");
    const inputRevisionPending = await readEditorInputRevision(page);
    assert.ok(inputRevisionPending != null, "BG-DRAFT.03: r после правки обязательна");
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
    assert.ok(
      (storedAfter?.revision ?? 0) > (storedPending?.revision ?? 0),
      `BG-DRAFT.03: v выросла при обновлении владельца ${storedPending?.revision}→${storedAfter?.revision}`,
    );
    await page.close();
    const reload = await context.newPage();
    await reload.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
    await reload.locator("#document").waitFor();
    assert.equal(await reload.locator("#document").inputValue(), schemePending);
    const revisionReload = await readEditorInputRevision(reload);
    assert.ok(revisionReload != null, "BG-DRAFT.03: r после reload обязательна");
    assert.equal(String(revisionReload), String(inputRevisionPending), "BG-DRAFT.03: r ввода не изменилась после reload");
    const reloadRed1 = await readStoredNetworkOwner(reload, "red_1");
    const reloadRed9 = await readStoredNetworkOwner(reload, "red_9");
    assert.equal(reloadRed1?.ownerSectionId, "s3");
    assert.equal(reloadRed9?.ownerSectionId, "s3");
    await reload.close();
  } finally {
    await context.close();
  }
});

test("BG-DRAFT.04 — pagehide, :recovery и полный слот", { timeout: 300_000 }, async () => {
  const draft = projectA();
  const configureKey = draftStorageKey(CONFIGURE_PATH);

  const readyContext = await productionDraftContext(browser);
  await installDraftObserve(readyContext);
  await installWorkerMessageProbe(readyContext);
  const readyPage = await openDraftPage(readyContext, port, draft);
  try {
    await armDraftClock(readyPage);
    const vBeforeReady = (await readStoredDraft(readyPage))?.revision ?? null;
    const writesBefore = (await readDraftObserve(readyPage)).writeAttempts.length;
    const inputRevision = await (async () => {
      await replaceNamedPort(readyPage, "a", "red_3");
      const r = await readEditorInputRevision(readyPage);
      assert.ok(r != null, "04a: r обязательна");
      return r;
    })();
    const packagingRow = (await waitForPackagingOutbound(readyPage, 20_000)).at(-1);
    assertPackagingRevision(packagingRow, inputRevision, "04a");
    await waitForInboundPackagingSameRevision(readyPage, packagingRow, 20_000);
    await readyPage.evaluate(() => {
      globalThis.__flWorkerTransportGate?.setHoldDraftPackaging?.(false);
      globalThis.__flWorkerTransportGate?.releaseHeld?.();
    });
    const writesBeforeHide = (await readDraftObserve(readyPage)).writeAttempts.length;
    await assertPagehideMainBudgetZero(readyPage, "04a pagehide");
    const observeAfterHide = await readDraftObserve(readyPage);
    assert.equal(observeAfterHide.writeAttempts.length, writesBeforeHide + 1, "04a: одна запись на pagehide");
    assertLastWriteSource(observeAfterHide, "pagehide", "04a");
    const storedReady = await readStoredDraft(readyPage);
    assert.match(storedReady?.scheme ?? "", /red_3/u, "04a: готовая строка в полном слоте");
    assert.equal(storedReady?.revision, (vBeforeReady ?? 0) + 1, "04a: v+1 на pagehide");
    await assertRecoveryKeyAbsent(readyPage, CONFIGURE_PATH, "04a");
  } finally {
    await readyContext.close();
  }

  const recoveryContext = await productionDraftContext(browser);
  await installDraftObserve(recoveryContext);
  await installWorkerMessageProbe(recoveryContext);
  const recoveryPage = await openDraftPage(recoveryContext, port, draft);
  try {
    await armDraftClock(recoveryPage);
    const baselineFull = await readStoredDraft(recoveryPage);
    const schemeBase = baselineFull?.scheme ?? draft.scheme;
    const vBeforeRecovery = baselineFull?.revision ?? null;
    await recoveryPage.evaluate(() => globalThis.__flWorkerTransportGate?.setHoldDraftPackaging?.(true));
    await shortenNamedPort(recoveryPage, "a");
    const inputRevision = await readEditorInputRevision(recoveryPage);
    assert.ok(inputRevision != null, "04b: r обязательна");
    await assertPagehideMainBudgetZero(recoveryPage, "04b pagehide");
    const storedFull = await readStoredDraft(recoveryPage);
    assert.equal(storedFull?.scheme, schemeBase, "04b: полный слот сохраняет текст A");
    assert.equal(storedFull?.revision, vBeforeRecovery, "04b: v полного слота не меняется");
    assert.match(JSON.stringify(await readStoredDraft(recoveryPage)), /"s2"/u, "04b: второй раздел в полном слоте");
    const recoveryRecord = await readStoredRecovery(recoveryPage);
    assertRecoveryRecord(recoveryRecord, {
      baseRevision: vBeforeRecovery,
      activeSection: "s1",
      inputRevision,
      schemeFragment: /red_output: red_/u,
      label: "04b",
    });
    const schemeBroken = await recoveryPage.locator("#document").inputValue();
    await recoveryPage.close();
    const reloadRecovery = await recoveryContext.newPage();
    await reloadRecovery.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
    await reloadRecovery.locator("#document").waitFor();
    const loadedRecovery = await reloadRecovery.locator("#document").inputValue();
    assert.equal(loadedRecovery, schemeBroken, "04b: reload накладывает текст recovery");
    const storedReload = await readStoredDraft(reloadRecovery);
    assert.equal(storedReload?.scheme, schemeBase, "04b: сценарий/book из базового полного слота");
    const ownerAfter = await readStoredNetworkOwner(reloadRecovery, "red_1");
    assert.equal(ownerAfter?.ownerSectionId, "s1", "04b: владелец из полного слота");
    await reloadRecovery.close();
  } finally {
    await recoveryContext.close();
  }

  const failContext = await productionDraftContext(browser);
  await installRecoveryWriteFailure(failContext);
  await installDraftObserve(failContext);
  await installWorkerMessageProbe(failContext);
  const failPage = await openDraftPage(failContext, port, draft);
  try {
    await armDraftClock(failPage);
    const baseline = await readStoredDraft(failPage);
    await failPage.evaluate(() => globalThis.__flWorkerTransportGate?.setHoldDraftPackaging?.(true));
    await shortenNamedPort(failPage, "a");
    const inputRevision = await readEditorInputRevision(failPage);
    assert.ok(inputRevision != null, "04c: r обязательна");
    await assertPagehideMainBudgetZero(failPage, "04c pagehide");
    const storedAfterFail = await readStoredDraft(failPage);
    assert.equal(storedAfterFail?.scheme, baseline?.scheme, "04c: полный слот цел");
    assert.equal(storedAfterFail?.revision, baseline?.revision, "04c: v не выросла при отказе recovery");
    assert.equal(await readStoredRecovery(failPage), null, "04c: recovery не записан");
    await assertReportNotConfirmedForRevision(failPage, inputRevision, "04c");
  } finally {
    await failContext.close();
  }

  const conflictContext = await productionDraftContext(browser);
  await installDraftObserve(conflictContext);
  await installWorkerMessageProbe(conflictContext);
  const left = await openDraftPage(conflictContext, port, draft);
  const right = await conflictContext.newPage();
  await right.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
  await right.locator("#document").waitFor();
  try {
    await armDraftClock(right);
    const vBase = (await readStoredDraft(left))?.revision ?? 1;
    await left.locator("#document").fill(`${draft.scheme}\n`);
    await left.waitForFunction((key) => {
      const raw = localStorage.getItem(key);
      if (!raw) return false;
      try {
        return (JSON.parse(raw).revision ?? 0) > 1;
      } catch {
        return false;
      }
    }, configureKey, { timeout: 15_000 });
    const bumped = await readStoredDraft(left);
    assert.ok((bumped?.revision ?? 0) > vBase, "04d: другая вкладка подняла v");
    await replaceNamedPort(right, "a", "red_3");
    const row = (await waitForPackagingOutbound(right, 20_000)).at(-1);
    await waitForInboundPackagingSameRevision(right, row, 20_000);
    await right.evaluate(() => {
      globalThis.__flWorkerTransportGate?.setHoldDraftPackaging?.(false);
      globalThis.__flWorkerTransportGate?.releaseHeld?.();
    });
    await assertPagehideMainBudgetZero(right, "04d pagehide");
    const afterConflict = await readStoredDraft(right);
    assert.equal(afterConflict?.revision, bumped?.revision, "04d: pagehide не перезаписал конфликтующий слот");
    assert.doesNotMatch(afterConflict?.scheme ?? "", /red_3/u, "04d: чужая готовая строка не попала в слот");
  } finally {
    await left.close();
    await right.close();
    await conflictContext.close();
  }

  const noWorker = await productionDraftContext(browser);
  await installDraftObserve(noWorker);
  await installWorkerMessageProbe(noWorker);
  const seedPage = await openDraftPage(noWorker, port, draft);
  const schemeA = await seedPage.locator("#document").inputValue();
  const vSeed = (await readStoredDraft(seedPage))?.revision ?? null;
  await seedPage.close();
  const blocked = await noWorker.newPage();
  await blocked.addInitScript(() => {
    window.__configAnalysisNoWorker = true;
  });
  await blocked.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
  await blocked.locator("#document").waitFor();
  try {
    await armDraftClock(blocked);
    assert.equal(await blocked.locator("#document").inputValue(), schemeA);
    await blocked.evaluate(() => globalThis.__flWorkerTransportGate?.setHoldDraftPackaging?.(true));
    await shortenNamedPort(blocked, "a");
    const inputRevision = await readEditorInputRevision(blocked);
    assert.ok(inputRevision != null, "04e: r обязательна");
    await assertPagehideMainBudgetZero(blocked, "04e pagehide");
    const suitability = await blocked.evaluate(() => ({
      noWorker: window.__configAnalysisNoWorker === true,
      bridgeInstalled: Boolean(window.__analysisEditorBridge),
      inspectOutbound: (globalThis.__flWorkerMessageProbe?.outbound ?? [])
        .filter((row) => row.kind === "inspect-project").length,
    }));
    assert.equal(suitability.noWorker, true, "04e: отказ Worker");
    assert.equal(suitability.inspectOutbound, 0, "04e: нет inspect-project");
    const fullAfterNoWorker = await readStoredDraft(blocked);
    const recoveryNoWorker = await readStoredRecovery(blocked);
    assert.equal(fullAfterNoWorker?.scheme, schemeA, "04e: полный слот не получает незавершённый текст");
    assert.equal(fullAfterNoWorker?.revision, vSeed, "04e: v полного слота не меняется");
    assert.ok(recoveryNoWorker, "04e: запись :recovery обязательна");
    assertRecoveryRecord(recoveryNoWorker, {
      baseRevision: vSeed,
      activeSection: "s1",
      inputRevision,
      schemeFragment: /red_output: red_/u,
      label: "04e",
    });
    const schemeBrokenNoWorker = await blocked.locator("#document").inputValue();
    await blocked.close();
    const reloadNoWorker = await noWorker.newPage();
    await reloadNoWorker.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
    await reloadNoWorker.locator("#document").waitFor();
    const loadedNoWorker = await reloadNoWorker.locator("#document").inputValue();
    assert.equal(loadedNoWorker, schemeBrokenNoWorker, "04e: reload восстанавливает незавершённый текст");
    const ownerNoWorker = await readStoredNetworkOwner(reloadNoWorker, "red_1");
    assert.equal(ownerNoWorker?.ownerSectionId, "s1", "04e: red_1→s1");
    await reloadNoWorker.close();
  } finally {
    await noWorker.close();
  }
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

    const recoveryTabs = await productionDraftContext(browser);
    await installDraftObserve(recoveryTabs);
    await installWorkerMessageProbe(recoveryTabs);
    const watcher = await openDraftPage(recoveryTabs, port, draft);
    const fullBefore = await readStoredDraft(watcher);
    const writer = await recoveryTabs.newPage();
    await writer.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
    await writer.locator("#document").waitFor();
    await armDraftClock(writer);
    const textBeforeStorage = await watcher.locator("#document").inputValue();
    await writer.evaluate(() => globalThis.__flWorkerTransportGate?.setHoldDraftPackaging?.(true));
    await shortenNamedPort(writer, "a");
    const writerRevision = await readEditorInputRevision(writer);
    assert.ok(writerRevision != null, "05г: r writer обязательна");
    await dispatchPagehide(writer);
    const schemeBrokenWriter = await writer.locator("#document").inputValue();
    const recoveryWritten = await readStoredRecovery(writer);
    assert.ok(recoveryWritten, "05г: writer записал :recovery");
    assertRecoveryRecord(recoveryWritten, {
      baseRevision: fullBefore?.revision ?? null,
      activeSection: "s1",
      inputRevision: writerRevision,
      schemeFragment: /red_output: red_/u,
      label: "05г writer",
    });
    const fullAfter = await readStoredDraft(writer);
    assert.equal(fullAfter?.scheme, fullBefore?.scheme, "05г: полный слот не менялся при recovery");
    await writer.close();
    assert.equal(await watcher.locator("#document").inputValue(), textBeforeStorage, "05г: storage :recovery не меняет открытую вкладку");
    await watcher.close();
    const reopenSameV = await recoveryTabs.newPage();
    await reopenSameV.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
    await reopenSameV.locator("#document").waitFor();
    assert.equal(await reopenSameV.locator("#document").inputValue(), schemeBrokenWriter, "05г: при той же v накладывается текст recovery");
    assert.equal(await reopenSameV.locator("#draft-conflict").isVisible().catch(() => false), false, "05г: без конфликта при совпавшей v");
    await reopenSameV.close();

    await runRecoveryVersionMismatchChoice(browser, port, draft, configureKey, "keep");
    await runRecoveryVersionMismatchChoice(browser, port, draft, configureKey, "take");
    await recoveryTabs.close();
  } finally {
    await context.close();
  }
});

test("BG-DRAFT.06 — экспорт до и после готовности снимка", { timeout: 180_000 }, async () => {
  const context = await productionDraftContext(browser);
  await installDraftObserve(context);
  await installWorkerMessageProbe(context);
  const draft = projectA();
  const page = await openDraftPage(context, port, draft);
  try {
    await armDraftClock(page);
    const baseline = await readStoredDraft(page);
    await page.evaluate(() => globalThis.__flWorkerTransportGate?.setHoldDraftPackaging?.(true));
    await replaceNamedPort(page, "a", "red_8");
    const schemePending = await page.locator("#document").inputValue();
    const inputRevision = await readEditorInputRevision(page);
    assert.ok(inputRevision != null, "06: r обязательна");
    await advanceDraftClock(page, AUTOSAVE_MS);
    const packRow = (await waitForPackagingOutbound(page, 20_000)).at(-1);
    assertPackagingRevision(packRow, inputRevision, "06");
    const earlyDownload = await clickDraftExport(page);
    assert.equal(earlyDownload, null, "06: скачивание не должно начаться до готового снимка");
    assertDraftSnapshotNotReadyNote(await readVisibleDraftNote(page), "06 до готовности");
    const heldSlot = await readStoredDraft(page);
    assert.equal(heldSlot?.scheme, baseline?.scheme, "06: полный слот ещё baseline");
    assert.doesNotMatch(heldSlot?.scheme ?? "", /red_8/u, "06: baseline без red_8");
    await page.evaluate(() => {
      globalThis.__flWorkerTransportGate?.setHoldDraftPackaging?.(false);
      globalThis.__flWorkerTransportGate?.releaseHeld?.();
    });
    const stored = await waitForFullSlotCommit(page, {
      scheme: schemePending,
      minRevision: (baseline?.revision ?? 0) + 1,
    });
    assert.match(stored?.scheme ?? "", /red_8/u);
    const readyDownload = await clickDraftExport(page);
    assert.ok(readyDownload, "06: после готовности снимок скачивается");
    const downloadPath = await readyDownload.path();
    assert.ok(downloadPath, "06: путь загрузки");
    const text = await readDownloadUtf8(readyDownload);
    const exported = parseExportedDraftFile(text, "06");
    assert.equal(exported.scheme, schemePending, "06: активная схема равна правке");
    assert.match(exported.scheme ?? "", /red_8/u, "06: файл содержит актуальный red_8");
    assert.notEqual(exported.scheme, baseline?.scheme, "06: выгрузка не равна baseline без red_8");
    const exportedS2 = treeSectionScheme(exported, "s2");
    assert.match(exportedS2 ?? "", /red_output:\s*red_1/u, "06: s2 сохраняет легитимный red_1");
    assert.equal(exported.active, "s1", "06: активный раздел s1");
  } finally {
    await context.close();
  }
});
