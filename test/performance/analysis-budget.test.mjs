/** Performance smoke: стоимость ввода и принятия ответа (0009 CUT-06). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { startServer } from "../../dev/server.mjs";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import {
  ANALYSIS_BUDGET_TEST_PATH,
  BUDGET_COUNTER_KEYS,
  HEAVY_DEBOUNCE_MS,
  RUNNER_AREA,
} from "../fixtures/analysis-budget/expected.mjs";
import {
  assertColdOpenSerialization,
  assertMainForbiddenSensorsConnected,
  assertMainForbiddenStayZero,
  assertOwnerStreamSensorsConnected,
  assertPortChangeOwnerDeltas,
  assertPositiveOwnerDeltaByStream,
  assertSpuriousPassDetected,
  budgetDelta,
  COUNTER_OWNER_STREAM,
  installBudgetObserve,
  installContributionBudgetProbe,
  readBudgetSensors,
} from "../fixtures/analysis-budget/metrics.mjs";
import {
  applyRetypeActiveToGlobal,
  expectedCanonicalKeysG,
  insertSpaceBeforeConstant,
  installWorkerMessageProbe,
  moveCaret,
  openDraftPage,
  openJumpToBlock,
  productionDraftContext,
  projectD,
  projectG,
  projectT,
  readAcceptedPublication,
  readPanelNetworkNames,
  replaceFirstPort,
  switchProjectSection,
  triggerPulseStepToTick1,
  triggerRenderRead,
  waitEditorTopologyPublished,
} from "../fixtures/analysis-budget/harness.mjs";
import {
  localCheckAppliedForRequest,
  readInboundChecked,
  readLocalCheckApplicationProbe,
  readLocalCheckExpectedKeys,
  readOutboundSince,
  waitForInboundChecked,
  waitForLocalCheckApplied,
  waitForOutboundCheckSection,
  waitForOutboundKind,
} from "../fixtures/analysis-worker/transport-gate.mjs";
import {
  assertColdHeavyKeyPositive,
  assertWorkerHeavyDeltasMatchReference,
  measureWorkerInspectReference,
} from "../fixtures/analysis-budget/worker-reference.mjs";
import { installConsumerObserve } from "../fixtures/analysis-worker/harness.mjs";
import { CONFIGURE_PATH } from "../fixtures/analysis-draft/expected.mjs";
import { readStoredNetworkOwner } from "../fixtures/analysis-draft/observe.mjs";
import { assertMainPathWithinBudget } from "../fixtures/analysis-draft/observe.mjs";
import { counterDelta, resetMainBudgetCounters } from "../fixtures/analysis-draft/observe.mjs";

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

function requireSensors(snapshot, sizeLabel) {
  const owners = assertOwnerStreamSensorsConnected(snapshot);
  assert.equal(owners.ok, true, `владельцы счётчиков ${sizeLabel}: ${JSON.stringify(owners)}`);
  const forbiddenMain = assertMainForbiddenSensorsConnected(snapshot);
  assert.equal(forbiddenMain.ok, true, `main-запрет ${sizeLabel}: ${JSON.stringify(forbiddenMain)}`);
  const viewDelta = snapshot.main?.viewModelFullBuilds;
  assert.ok(viewDelta !== null && viewDelta !== undefined, `viewModelFullBuilds ${sizeLabel}`);
}

function assertPhaseZeroExcept(beforeSnap, afterSnap, label, allowed = {}) {
  for (const stream of ["main", "worker"]) {
    for (const key of BUDGET_COUNTER_KEYS) {
      const { delta, connected } = counterDelta(beforeSnap[stream], afterSnap[stream], key);
      if (!connected) {
        assert.fail(`${label}: датчик ${key}@${stream} не подключён`);
      }
      const owner = COUNTER_OWNER_STREAM[key];
      if (stream === owner && allowed[key] != null) {
        assert.equal(delta, allowed[key], `${label} ${key}@${stream}`);
        continue;
      }
      if (stream === "main" && key === "configurationCheck" && allowed.mainConfigurationCheckMax != null) {
        assert.ok(delta >= 0 && delta <= allowed.mainConfigurationCheckMax, `${label} M.C=${delta}`);
        continue;
      }
      assert.equal(delta, 0, `${label}: ${key}@${stream}`);
    }
  }
}

async function measureReferenceOnFreshPage(draft, options = {}) {
  const refContext = await productionDraftContext(browser);
  const refPage = await refContext.newPage();
  await refPage.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
  try {
    return await measureWorkerInspectReference(refPage, draft, options);
  } finally {
    await refContext.close();
  }
}

async function waitForInboundInspect(page, { sinceMs = 0, timeoutMs = 30_000 } = {}) {
  await page.waitForFunction((since) => {
    const inbound = globalThis.__flWorkerMessageProbe?.inbound ?? [];
    return inbound.some((row) => row.inspected && row.at >= since);
  }, sinceMs, { timeout: timeoutMs });
}

test("реестр 0002 — analysis-budget.test.mjs в области network-panel", () => {
  const entry = registryEntry(ANALYSIS_BUDGET_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${ANALYSIS_BUDGET_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA), JSON.stringify(entry));
  assert.equal(entry.executionProfile, "performance-smoke");
  assert.equal(entry.level, "performance");
});

test("CUT-06.01 — контроль счётчиков на 1 и 1000 сетях", { timeout: 600_000 }, async () => {
  for (const size of [1, 1000]) {
    const context = await productionDraftContext(browser);
    await installBudgetObserve(context);
    await installWorkerMessageProbe(context);
    const draft = projectG(size);
    const expectedKeys = expectedCanonicalKeysG(size);
    const workerRef = await measureReferenceOnFreshPage(draft);
    assert.equal(workerRef?.staffWorker, true, `эталон G(${size}) на штатном Worker`);
    assert.equal(workerRef?.observerConnected, true, `эталон G(${size}) независимый наблюдатель`);
    assert.equal(workerRef?.visitAccounting, "probe-section-visits", `эталон G(${size}) считает посещения`);
    assert.equal(workerRef?.keyBound, true, `эталон G(${size}) точка ключа привязана`);
    assert.equal(typeof workerRef?.keyAccounting, "string", `эталон G(${size}) операция ключа`);
    assert.notEqual(workerRef.keyAccounting, "", `эталон G(${size}) имя операции ключа`);
    assert.equal(Number.isInteger(workerRef.sectionVisits), true, `vRef G(${size})`);
    assert.equal(Number.isInteger(workerRef.fullTreeScans), true, `fRef G(${size})`);
    assert.equal(Number.isInteger(workerRef.fullGraphKeys), true, `kRef G(${size})`);
    assert.ok(workerRef.sectionVisits >= 2, `холодный G(${size}) посещает s1 и s2: ${workerRef.sectionVisits}`);
    assert.ok(workerRef.fullTreeScans >= 1, `холодный G(${size}) полный обход: ${workerRef.fullTreeScans}`);
    assert.ok(workerRef.fullGraphKeys >= 1, `холодный G(${size}) kRef≥1: ${workerRef.fullGraphKeys}`);
    assert.equal(workerRef.sectionVisits, workerRef.observedSectionVisits, `vRef равен посещениям G(${size})`);
    assert.equal(workerRef.fullGraphKeys, workerRef.observedFullGraphKeys, `kRef равен ключам G(${size})`);
    const missingKey = assertWorkerHeavyDeltasMatchReference(
      { sectionVisits: 0, fullTreeScans: 0, fullGraphKeys: null },
      { sectionVisits: workerRef.sectionVisits, fullTreeScans: workerRef.fullTreeScans, fullGraphKeys: 1 },
      workerRef,
      `G(${size}) missing K`,
    );
    assert.equal(missingKey.ok, false, JSON.stringify(missingKey));
    assert.equal(missingKey.reason, "missing-sensor", JSON.stringify(missingKey));
    const extraWorkerPass = assertWorkerHeavyDeltasMatchReference(
      { sectionVisits: 0, fullTreeScans: 0, fullGraphKeys: 0 },
      {
        sectionVisits: workerRef.sectionVisits,
        fullTreeScans: workerRef.fullTreeScans + 1,
        fullGraphKeys: workerRef.fullGraphKeys,
      },
      workerRef,
      `G(${size}) extra W pass`,
    );
    assert.equal(extraWorkerPass.ok, false, JSON.stringify(extraWorkerPass));
    assert.equal(extraWorkerPass.reason, "delta-mismatch", JSON.stringify(extraWorkerPass));
    const zeroKeyRef = { ...workerRef, fullGraphKeys: 0, observedFullGraphKeys: 0 };
    const zeroKeyCold = assertWorkerHeavyDeltasMatchReference(
      { sectionVisits: 0, fullTreeScans: 0, fullGraphKeys: 0 },
      {
        sectionVisits: workerRef.sectionVisits,
        fullTreeScans: workerRef.fullTreeScans,
        fullGraphKeys: workerRef.fullGraphKeys,
      },
      zeroKeyRef,
      `G(${size}) cold H kRef=0`,
    );
    assert.equal(zeroKeyCold.ok, false, `kRef=0 на холодном G(${size}) валит эталон: ${JSON.stringify(zeroKeyCold)}`);
    const unboundKeyRef = { ...workerRef, keyBound: false };
    const unboundMatch = assertWorkerHeavyDeltasMatchReference(
      { sectionVisits: 0, fullTreeScans: 0, fullGraphKeys: 0 },
      {
        sectionVisits: workerRef.sectionVisits,
        fullTreeScans: workerRef.fullTreeScans,
        fullGraphKeys: workerRef.fullGraphKeys,
      },
      unboundKeyRef,
      `G(${size}) unbound K`,
    );
    assert.equal(unboundMatch.ok, false, JSON.stringify(unboundMatch));
    assert.equal(unboundMatch.reason, "reference-key-unbound", JSON.stringify(unboundMatch));
    const page = await openDraftPage(context, port, draft, { readyTimeoutMs: 180_000 });
    try {
      await installContributionBudgetProbe(page);
      await waitEditorTopologyPublished(page, 120_000);
      const opened = await readBudgetSensors(page, "O-I");
      requireSensors(opened, `G(${size}) open`);
      assertColdOpenSerialization(opened.main, `G(${size}) O`);
      const coldKey = assertColdHeavyKeyPositive(opened.worker, `G(${size}) cold H`);
      assert.equal(coldKey.ok, true, JSON.stringify({ coldKey, worker: opened.worker }));
      const coldH = assertWorkerHeavyDeltasMatchReference(
        { sectionVisits: 0, fullTreeScans: 0, fullGraphKeys: 0 },
        opened.worker,
        workerRef,
        `G(${size}) cold H`,
      );
      assert.equal(coldH.ok, true, JSON.stringify({ coldH, workerRef }));
      const panelNames = await readPanelNetworkNames(page);
      for (const key of expectedKeys) {
        assert.ok(panelNames.includes(key.name), `G(${size}) панель содержит ${key.name}: ${panelNames.join(",")}`);
      }
      assert.equal(new Set(panelNames.filter((name) => /^red_/u.test(name))).size, size, `G(${size}) ровно ${size} различных red`);

      await resetMainBudgetCounters(page);
      const beforePort = await readBudgetSensors(page, "L-before");
      requireSensors(beforePort, `G(${size}) before port`);
      const portSince = await page.evaluate(() => Date.now());
      await replaceFirstPort(page, `red_${size + 1}`);
      await waitForOutboundKind(page, "check-section", { sinceMs: portSince, timeoutMs: 20_000 });
      const afterLocal = await readBudgetSensors(page, "WL-AL");
      requireSensors(afterLocal, `G(${size}) WL-AL`);
      assertPhaseZeroExcept(beforePort, afterLocal, `G(${size}) WL-AL`, {
        configurationCheck: 1,
        sectionVisits: 1,
        mainConfigurationCheckMax: 1,
      });
      await waitForOutboundKind(
        page,
        "inspect-project",
        { sinceMs: portSince, timeoutMs: HEAVY_DEBOUNCE_MS + 15_000 },
      );
      const afterHeavyDispatch = await readBudgetSensors(page, "Q-H-dispatch");
      requireSensors(afterHeavyDispatch, `G(${size}) Q-H dispatch`);
      assertPhaseZeroExcept(afterLocal, afterHeavyDispatch, `G(${size}) Q до H`, {
        projectSerializations: 1,
      });
      await waitForInboundInspect(page, { sinceMs: portSince, timeoutMs: 120_000 });
      const afterH = await readBudgetSensors(page, "H");
      requireSensors(afterH, `G(${size}) H`);
      const portDraft = {
        ...draft,
        scheme: draft.scheme.replace(/red_output: red_1\b/u, `red_output: red_${size + 1}`),
      };
      const portRef = await measureReferenceOnFreshPage(portDraft, {
        warmupDraft: draft,
        checkText: portDraft.scheme,
      });
      assert.equal(portRef?.observerConnected, true, `эталон порта G(${size}) наблюдатель`);
      assert.equal(portRef?.keyBound, true, `эталон порта G(${size}) точка ключа привязана`);
      assert.equal(Number.isInteger(portRef.sectionVisits), true, `vRef порта G(${size})`);
      assert.equal(Number.isInteger(portRef.fullTreeScans), true, `fRef порта G(${size})`);
      assert.equal(Number.isInteger(portRef.fullGraphKeys), true, `kRef порта G(${size})`);
      assert.equal(Number.isInteger(portRef.topologyBuilds), true, `tRef порта G(${size})`);
      assert.ok(portRef.topologyBuilds >= 0 && portRef.topologyBuilds <= 1, `tRef порта G(${size}) в 0–1`);
      assert.equal(portRef.fullGraphKeys, portRef.observedFullGraphKeys, `kRef порта равен ключам G(${size})`);
      const heavyMatch = assertWorkerHeavyDeltasMatchReference(
        afterHeavyDispatch.worker,
        afterH.worker,
        portRef,
        `G(${size}) H`,
      );
      assert.equal(heavyMatch.ok, true, JSON.stringify({ heavyMatch, portRef, workerRef }));
      await waitEditorTopologyPublished(page, 120_000);
      const afterPort = await readBudgetSensors(page, "U");
      requireSensors(afterPort, `G(${size}) after port`);
      assertPhaseZeroExcept(afterH, afterPort, `G(${size}) U`, {});

      const ownerPositive = assertPortChangeOwnerDeltas(beforePort, afterPort, portRef, `G(${size}) port`);
      assert.equal(ownerPositive.ok, true, `положительный контроль владельцев порта G(${size}): ${JSON.stringify(ownerPositive)}`);

      const panelAfterPort = await readPanelNetworkNames(page);
      const nextRed = `red_${size + 1}`;
      assert.ok(panelAfterPort.includes(nextRed), `G(${size}) панель после порта содержит ${nextRed}: ${panelAfterPort.join(",")}`);
      assert.equal(panelAfterPort.includes("red_1"), false, `G(${size}) red_1 снята после порта: ${panelAfterPort.join(",")}`);

      const mainForbidden = assertMainForbiddenStayZero(beforePort.main, afterPort.main);
      assert.equal(mainForbidden.ok, true, `main без полного обхода после порта G(${size}): ${JSON.stringify(mainForbidden)}`);

      const journalHeavy = afterPort.journal.filter((row) => (
        row.phase === "dispatch" && (row.name === "inspect-project" || row.name === "check-section")
      ));
      assert.ok(journalHeavy.length >= 1, "журнал фиксирует тяжёлые/локальные dispatch");
      assert.equal(afterPort.journal.some((row) => row.name === "budget-sensors"), false, "чтение датчиков не пишет журнал");

      for (const key of BUDGET_COUNTER_KEYS) {
        const stream = COUNTER_OWNER_STREAM[key];
        const deltas = budgetDelta(beforePort, afterPort, stream);
        if (!deltas[key]?.connected) {
          assert.fail(`отсутствующий датчик не считается нулём: ${key}@${stream}@G(${size})`);
        }
      }
      const mainForbiddenU = assertMainForbiddenStayZero(afterHeavyDispatch.main, afterPort.main);
      assert.equal(mainForbiddenU.ok, true, `G(${size}) U main: ${JSON.stringify(mainForbiddenU)}`);
    } finally {
      await context.close();
    }

    const tickContext = await productionDraftContext(browser);
    await installBudgetObserve(tickContext);
    await installWorkerMessageProbe(tickContext);
    const tickPage = await openDraftPage(tickContext, port, projectT(size), { readyTimeoutMs: 180_000 });
    try {
      await installContributionBudgetProbe(tickPage);
      const beforeTick = await readBudgetSensors(tickPage);
      requireSensors(beforeTick, `T(${size}) before tick`);
      const ticks = await triggerPulseStepToTick1(tickPage);
      assert.match(String(ticks.tick0.text), /5/, `T(${size}) тик 0 green_1/signal-A=5: ${JSON.stringify(ticks.tick0)}`);
      assert.match(String(ticks.tick1.text), /2/, `T(${size}) тик 1 green_1/signal-A=2: ${JSON.stringify(ticks.tick1)}`);
      const afterTick = await readBudgetSensors(tickPage);
      requireSensors(afterTick, `T(${size}) after tick`);
      const tickPositive = assertPositiveOwnerDeltaByStream(beforeTick, afterTick, ["contributionAggregations"]);
      assert.equal(tickPositive.ok, true, `тик агрегирует канал у Simulation: ${JSON.stringify(tickPositive)}`);
      const tickMain = assertMainForbiddenStayZero(beforeTick.main, afterTick.main);
      assert.equal(tickMain.ok, true, `тик не требует полный обход на main: ${JSON.stringify(tickMain)}`);
      const viewDelta = counterDelta(beforeTick.main, afterTick.main, "viewModelFullBuilds");
      if (!viewDelta.connected) {
        assert.fail(`датчик viewModelFullBuilds не подключён для тика T(${size})`);
      }
      assert.equal(viewDelta.delta, 0, "тик 0→1 с одним каналом не собирает всю панель заново");
      const rereadBefore = await readBudgetSensors(tickPage);
      await readChannelAgain(tickPage);
      const rereadAfter = await readBudgetSensors(tickPage);
      for (const key of BUDGET_COUNTER_KEYS) {
        const { delta, connected } = counterDelta(rereadBefore.main, rereadAfter.main, key);
        if (!connected) assert.fail(`датчик ${key} не подключён для повторного чтения T(${size})`);
        assert.equal(delta, 0, `${key} после двух чтений канала`);
      }
    } finally {
      await tickContext.close();
    }
  }
});

async function readChannelAgain(page) {
  await page.locator('#live-signals .fl-network-block[data-network="green_1"]').first().textContent();
  await page.locator('#live-signals .fl-network-block[data-network="green_1"]').first().textContent();
}

test("CUT-06.02 — пробел, каретка и повторный render", { timeout: 360_000 }, async () => {
  for (const size of [1, 1000]) {
    const context = await productionDraftContext(browser);
    await installBudgetObserve(context);
    await installConsumerObserve(context);
    await installWorkerMessageProbe(context);
    const draft = projectG(size);
    const page = await openDraftPage(context, port, draft, { readyTimeoutMs: 180_000 });
    try {
      await waitEditorTopologyPublished(page, 90_000);
      await resetMainBudgetCounters(page);
      const base = await readBudgetSensors(page);
      const beforeText = await page.locator("#document").inputValue();
      const c1Index = beforeText.indexOf("constant c1 ");
      assert.ok(c1Index >= 0, "объявление c1");
      const acceptedBefore = await readAcceptedPublication(page);
      const inboundBefore = await readInboundChecked(page, { sinceMs: 0 });
      const inspectBefore = await page.evaluate(() => (
        (globalThis.__flWorkerMessageProbe?.outbound ?? []).filter((row) => row.kind === "inspect-project").length
      ));

      await page.evaluate(() => {
        const gate = globalThis.__flWorkerTransportGate;
        if (!gate) throw new Error("transport gate не установлен");
        gate.setHoldCheckSection(1);
      });

      const dispatchSince = await page.evaluate(() => Date.now());
      const inserted = await insertSpaceBeforeConstant(page, "c1");
      assert.equal(inserted.text, `${beforeText.slice(0, c1Index)} ${beforeText.slice(c1Index)}`, "текст с одним U+0020 перед c1");

      try {
        await waitForOutboundCheckSection(page, { sinceMs: dispatchSince, timeoutMs: 20_000 });
      } catch (error) {
        const outboundFail = await readOutboundSince(page, "check-section", dispatchSince);
        assert.fail(`пробел без локального ответа check-section B: ${error.message}; outbound=${JSON.stringify(outboundFail)}`);
      }
      const outbound = await readOutboundSince(page, "check-section", dispatchSince);
      assert.equal(outbound.length, 1, `ровно один check-section B: ${JSON.stringify(outbound)}`);
      const requestB = outbound[0];
      assert.ok(requestB.id != null, `id исходящего B: ${JSON.stringify(requestB)}`);
      assert.ok(requestB.revision != null && requestB.revision !== "", `ревизия B: ${JSON.stringify(requestB)}`);
      assert.ok(requestB.generation != null, `generation B: ${JSON.stringify(requestB)}`);
      assert.ok(requestB.workerIndex != null, `workerIndex B: ${JSON.stringify(requestB)}`);
      assert.equal(requestB.text, inserted.text, "исходящий B несёт новый текст");

      await page.waitForFunction(
        (requestId) => {
          const held = globalThis.__flWorkerTransportGate?.heldSnapshot?.() ?? [];
          return held.some((row) => row.kind === "check-section" && row.id === requestId);
        },
        requestB.id,
        { timeout: 20_000 },
      );
      const held = await page.evaluate(() => globalThis.__flWorkerTransportGate.heldSnapshot());
      assert.equal(held.some((row) => row.id === requestB.id), true, `удержан ответ B: ${JSON.stringify(held)}`);

      const staleApplied = await readAcceptedPublication(page);
      const inboundWhileHeld = await readInboundChecked(page, { id: requestB.id, sinceMs: dispatchSince });
      assert.equal(inboundWhileHeld.length, 0, "удержанный B ещё не доставлен");
      const probeHeld = await readLocalCheckApplicationProbe(page);
      const expectedHeld = await readLocalCheckExpectedKeys(page, requestB);
      assert.equal(
        localCheckAppliedForRequest(probeHeld, requestB, { ...expectedHeld, c1Index, schemeIndex: inserted.text.indexOf("constant c1 ") }),
        false,
        `удержанный B: потребители 0400 ещё не применили revision ${JSON.stringify(probeHeld)}`,
      );
      assert.equal(
        localCheckAppliedForRequest(probeHeld, { ...requestB, id: "foreign-check-id" }, expectedHeld),
        false,
        "чужой id не проходит применение B",
      );
      if (inboundBefore.length > 0) {
        assert.equal(
          staleApplied.accepted,
          acceptedBefore.accepted,
          "старый checked(A) не доказывает применение B",
        );
      }

      await page.evaluate(() => globalThis.__flWorkerTransportGate.releaseHeld());
      const appliedCheck = await waitForLocalCheckApplied(page, {
        requestB,
        dispatchSince,
        timeoutMs: HEAVY_DEBOUNCE_MS + 15_000,
      });
      const inboundB = [appliedCheck.inbound];
      assert.equal(inboundB.length >= 1, true, "доставлен checked B с id исходящего");
      const applied = await readAcceptedPublication(page);
      const shifted = applied.scheme.indexOf("constant c1 ");
      assert.equal(shifted, c1Index + 1, "диапазон идентификатора c1 смещён на 1");

      const afterSpace = await readBudgetSensors(page);
      requireSensors(afterSpace, `CUT-06.02 G(${size})`);
      const inspectAfter = await page.evaluate(() => (
        (globalThis.__flWorkerMessageProbe?.outbound ?? []).filter((row) => row.kind === "inspect-project").length
      ));
      assert.equal(inspectAfter - inspectBefore, 0, `новых тяжёлых после пробела: ${inspectAfter}`);
      assertMainPathWithinBudget(base.main, afterSpace.main, "пробел (п.2)", {
        fullTreeScans: 0,
        projectSerializations: 0,
        configurationCheck: 1,
        requireConnectedSensors: true,
      });
      for (const key of BUDGET_COUNTER_KEYS) {
        if (key === "configurationCheck") continue;
        const { delta, connected } = counterDelta(base.main, afterSpace.main, key);
        if (!connected) {
          assert.fail(`датчик ${key} не подключён для пробела`);
        }
        assert.equal(delta, 0, `${key} после пробела`);
      }
      const checkDispatch = afterSpace.journal.find((row) => (
        row.phase === "dispatch" && row.name === "check-section" && row.at >= dispatchSince
      ));
      assert.ok(checkDispatch, "независимый журнал фиксирует локальный dispatch check-section");
      assert.equal(checkDispatch.stream, "main", JSON.stringify(checkDispatch));
      assert.ok(
        checkDispatch.detail?.revision != null && checkDispatch.detail.revision !== "",
        `журнал должен содержать ревизию ввода: ${JSON.stringify(checkDispatch)}`,
      );
      assert.equal(checkDispatch.detail?.id, requestB.id, "журнал коррелирует id исходящего B");

      await moveCaret(page);
      const afterCaret = await readBudgetSensors(page);
      for (const key of BUDGET_COUNTER_KEYS) {
        const { delta, connected } = counterDelta(afterSpace.main, afterCaret.main, key);
        if (!connected) {
          assert.fail(`датчик ${key} не подключён для каретки`);
        }
        assert.equal(delta, 0, `${key} после каретки`);
      }
      const renderProbe = await triggerRenderRead(page);
      assert.ok(
        renderProbe.delta > 0 || renderProbe.chromeDelta > 0,
        "повторный render через переход к блоку, не пустой probe",
      );
      const afterRender = await readBudgetSensors(page);
      for (const key of BUDGET_COUNTER_KEYS) {
        const { delta, connected } = counterDelta(afterCaret.main, afterRender.main, key);
        if (!connected) {
          assert.fail(`датчик ${key} не подключён для render`);
        }
        assert.equal(delta, 0, `${key} после render`);
      }
    } finally {
      await context.close();
    }

    const negative = await productionDraftContext(browser);
    await installBudgetObserve(negative);
    await installConsumerObserve(negative);
    await installWorkerMessageProbe(negative);
    const negativePage = await openDraftPage(negative, port, projectG(size), { readyTimeoutMs: 180_000 });
    try {
      await waitEditorTopologyPublished(negativePage, 90_000);
      const acceptedA = await readAcceptedPublication(negativePage);
      await negativePage.evaluate(() => {
        globalThis.__flWorkerTransportGate.setHoldCheckSection(1);
      });
      const since = await negativePage.evaluate(() => Date.now());
      await insertSpaceBeforeConstant(negativePage, "c1");
      await waitForOutboundKind(negativePage, "check-section", { sinceMs: since, timeoutMs: 20_000 });
      const outboundB = await readOutboundSince(negativePage, "check-section", since);
      await negativePage.waitForFunction(
        () => (globalThis.__flWorkerTransportGate?.heldCount?.() ?? 0) >= 1,
        undefined,
        { timeout: 20_000 },
      );
      const stillA = await readAcceptedPublication(negativePage);
      const deliveredB = await readInboundChecked(negativePage, { id: outboundB[0]?.id, sinceMs: since });
      assert.equal(deliveredB.length, 0, "отрицательный порядок: B не доставлен");
      assert.equal(stillA.accepted, acceptedA.accepted, "без доставки B применение B ложно");
      await negativePage.evaluate(() => globalThis.__flWorkerTransportGate.releaseHeld());
      await waitForInboundChecked(negativePage, { id: outboundB[0].id, sinceMs: since, timeoutMs: 20_000 });
    } finally {
      await negative.close();
    }
  }
});

test("CUT-06.03 — открытие, структурная правка и тяжёлый ответ", { timeout: 360_000 }, async () => {
  const isolated = await productionDraftContext(browser);
  await installBudgetObserve(isolated);
  await installWorkerMessageProbe(isolated);
  const isolatedPage = await openDraftPage(isolated, port, projectD(), { readyTimeoutMs: 120_000 });
  try {
    await waitEditorTopologyPublished(isolatedPage, 90_000);
    await assertSpuriousPassDetected(isolatedPage, CONFIGURE_PATH);
  } finally {
    await isolated.close();
  }

  const context = await productionDraftContext(browser);
  await installBudgetObserve(context);
  await installWorkerMessageProbe(context);
  const page = await openDraftPage(context, port, projectD(), { readyTimeoutMs: 120_000 });
  try {
    await installContributionBudgetProbe(page);
    await waitEditorTopologyPublished(page, 90_000);
    const opened = await readBudgetSensors(page);
    requireSensors(opened, "D open");
    const namesBefore = await readPanelNetworkNames(page);
    assert.ok(namesBefore.includes("red_1"), `до команды локальная red_1: ${namesBefore.join(",")}`);
    const beforeEdit = opened;
    assertColdOpenSerialization(opened.main, "D O");

    await applyRetypeActiveToGlobal(page);
    await waitEditorTopologyPublished(page, 120_000);
    const applied = await readBudgetSensors(page);
    requireSensors(applied, "D after retype");
    if (applied.main.projectSerializations == null || beforeEdit.main.projectSerializations == null) {
      assert.fail("датчик projectSerializations не подключён");
    }
    const serialDelta = applied.main.projectSerializations - beforeEdit.main.projectSerializations;
    assert.ok(serialDelta <= 1, `сериализаций на полный запрос: ${serialDelta}`);
    const treeDelta = (applied.main.fullTreeScans ?? 0) - (beforeEdit.main.fullTreeScans ?? 0);
    assert.equal(treeDelta, 0, "нет повторного обхода при получении ответа");
    const owner = await readStoredNetworkOwner(page, "red_1");
    assert.equal(owner?.ownerSectionId, "s1", `после global владелец s1: ${JSON.stringify(owner)}`);
    const namesAfter = await readPanelNetworkNames(page);
    assert.ok(namesAfter.includes("red_1"), `после команды global red_1: ${namesAfter.join(",")}`);

    await switchProjectSection(page, "s2");
    await switchProjectSection(page, "s1");
    await openJumpToBlock(page, { blockLabel: "a", network: "red_1" });
    const afterHydration = await readBudgetSensors(page);
    for (const key of BUDGET_COUNTER_KEYS) {
      const { delta, connected } = counterDelta(applied.main, afterHydration.main, key);
      if (!connected) {
        assert.fail(`датчик ${key} не подключён для гидратации`);
      }
      assert.equal(delta, 0, `${key} после catalog/followScheme`);
    }
    assertMainPathWithinBudget(applied.main, afterHydration.main, "гидратация без повторного обхода", {
      fullTreeScans: 0,
      projectSerializations: 0,
      requireConnectedSensors: true,
    });
    const beforeSpace = await readBudgetSensors(page);
    const spaceSince = await page.evaluate(() => Date.now());
    await insertSpaceBeforeConstant(page, "a");
    await waitForOutboundKind(page, "check-section", { sinceMs: spaceSince, timeoutMs: 20_000 });
    const afterLocal = await readAcceptedPublication(page);
    assert.ok(afterLocal.scheme.includes(" constant a ") || afterLocal.scheme.startsWith(" constant a") || afterLocal.scheme.includes("\n constant a"), afterLocal.scheme.slice(0, 80));
    await openJumpToBlock(page, { blockLabel: "a", network: "red_1" });
    await openJumpToBlock(page, { blockLabel: "a", network: "red_1" });
    const afterReads = await readBudgetSensors(page);
    const scanDelta = counterDelta(beforeSpace.main, afterReads.main, "fullTreeScans");
    if (!scanDelta.connected) assert.fail("датчик fullTreeScans не подключён для двух чтений catalog");
    assert.equal(scanDelta.delta, 0, "два чтения catalog без повторного полного обхода");
  } finally {
    await context.close();
  }
});
