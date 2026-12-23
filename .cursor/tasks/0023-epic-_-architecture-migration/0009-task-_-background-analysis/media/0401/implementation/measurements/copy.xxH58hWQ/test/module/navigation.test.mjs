/** Module: разрешение адреса блока и выхода по актуальному индексу (NAV-01, NAV-02). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import { runNavigationIntent } from "../../src/modules/navigation/application/index.mjs";
import {
  buildNavigationContext,
  navigationIntentPayload,
} from "../fixtures/navigation/harness.mjs";
import {
  NAVIGATION_TEST_PATH,
  NAV_SESSION,
  RUNNER_AREA,
} from "../fixtures/navigation/expected.mjs";
import {
  navigationOpenPlanOracle,
  targetKeyForDevice,
} from "../fixtures/navigation/ranges-oracle.mjs";
import {
  nav01DualSectionSnapshot,
  nav02Baseline,
  nav02Shifted,
  nav02WithoutA1,
  nav03Pub03Snapshot,
} from "../fixtures/navigation/scenarios.mjs";
import {
  navigationEventPlanOracle,
  targetKeyForEvent,
} from "../fixtures/navigation/events-oracle.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SIDE_SECTION = "s2";
const MAIN_SECTION = "s1";
const BRAVO_SECTION = "s2";

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

function openJournal() {
  const calls = [];
  return {
    calls,
    openPort(plan) {
      calls.push(structuredClone(plan));
    },
  };
}

function assertSameRange(left, right) {
  assert.deepEqual(left, right);
}

test("реестр 0002 — navigation.test.mjs зарегистрирован в области network-panel", () => {
  const entry = registryEntry(NAVIGATION_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${NAVIGATION_TEST_PATH}`);
  assert.ok(
    entry.areas.includes(RUNNER_AREA),
    `${NAVIGATION_TEST_PATH} должен иметь область ${RUNNER_AREA}`,
  );
});

test("NAV-01.01 — при A1 в двух разделах red и green выход Side: два вызова и точные диапазоны", () => {
  const context = buildNavigationContext(nav01DualSectionSnapshot(), NAV_SESSION);
  const targetKey = targetKeyForDevice(context.sourceIndex, SIDE_SECTION, "A1");
  assert.ok(targetKey, "targetKey A1 в Side");

  const journal = openJournal();
  const redIntent = navigationIntentPayload(context, {
    sectionId: SIDE_SECTION,
    view: "code",
    targetKey,
    port: { direction: "out", color: "red" },
  });
  const greenIntent = navigationIntentPayload(context, {
    sectionId: SIDE_SECTION,
    view: "code",
    targetKey,
    port: { direction: "out", color: "green" },
  });

  const redExpected = navigationOpenPlanOracle(context.compiled, context.sourceIndex, {
    targetKey,
    port: { direction: "out", color: "red" },
  });
  const greenExpected = navigationOpenPlanOracle(context.compiled, context.sourceIndex, {
    targetKey,
    port: { direction: "out", color: "green" },
  });
  assert.ok(redExpected?.range && greenExpected?.range);
  assert.notEqual(redExpected.range.start, greenExpected.range.start);
  assert.equal(redExpected.sectionId, SIDE_SECTION);
  assert.equal(greenExpected.sectionId, SIDE_SECTION);

  const redResult = runNavigationIntent(context, redIntent, { openPort: journal.openPort });
  assert.equal(redResult.ok, true);
  const greenResult = runNavigationIntent(context, greenIntent, { openPort: journal.openPort });
  assert.equal(greenResult.ok, true);

  assert.equal(journal.calls.length, 2);
  assertSameRange(journal.calls[0].range, redExpected.range);
  assert.equal(journal.calls[0].sectionId, SIDE_SECTION);
  assert.equal(journal.calls[0].view, "code");
  assertSameRange(journal.calls[1].range, greenExpected.range);
  assert.equal(journal.calls[1].sectionId, SIDE_SECTION);
});

test("NAV-01.02 — цель подключения без порта выделяет объявление Side.A1, не выход", () => {
  const context = buildNavigationContext(nav01DualSectionSnapshot(), NAV_SESSION);
  const targetKey = targetKeyForDevice(context.sourceIndex, SIDE_SECTION, "A1");
  assert.ok(targetKey);

  const expected = navigationOpenPlanOracle(context.compiled, context.sourceIndex, {
    targetKey,
    port: null,
  });
  assert.ok(expected?.range);

  const redPort = navigationOpenPlanOracle(context.compiled, context.sourceIndex, {
    targetKey,
    port: { direction: "out", color: "red" },
  });
  const greenPort = navigationOpenPlanOracle(context.compiled, context.sourceIndex, {
    targetKey,
    port: { direction: "out", color: "green" },
  });
  assert.notDeepEqual(expected.range, redPort.range);
  assert.notDeepEqual(expected.range, greenPort.range);

  const journal = openJournal();
  const intent = navigationIntentPayload(context, {
    sectionId: SIDE_SECTION,
    view: "code",
    targetKey,
    port: null,
  });
  const result = runNavigationIntent(context, intent, { openPort: journal.openPort });
  assert.equal(result.ok, true);
  assert.equal(journal.calls.length, 1);
  assert.equal(journal.calls[0].port ?? null, null);
  assertSameRange(journal.calls[0].range, expected.range);
});

test("NAV-02.01 — вставка строки сверху: pending до r2, затем только новый диапазон", () => {
  const baseline = nav02Baseline();
  const contextR1 = buildNavigationContext(baseline, "nav-02-shift");
  const targetKey = targetKeyForDevice(contextR1.sourceIndex, MAIN_SECTION, "A1");
  assert.ok(targetKey);

  const shifted = nav02Shifted(baseline);
  const compiledShifted = buildNavigationContext(shifted, "nav-02-shift").compiled;
  const afterExpected = navigationOpenPlanOracle(
    compiledShifted,
    contextR1.sourceIndex,
    { targetKey, port: null },
  );
  const beforeExpected = navigationOpenPlanOracle(
    contextR1.compiled,
    contextR1.sourceIndex,
    { targetKey, port: null },
  );
  assert.ok(beforeExpected?.range && afterExpected?.range);
  assert.equal(afterExpected.range.start, beforeExpected.range.start + "// shift\n".length);

  const journalEarly = openJournal();
  const earlyIntent = navigationIntentPayload(
    contextR1,
    { sectionId: MAIN_SECTION, targetKey, port: null },
    {
      documentRevision: compiledShifted.revision,
      acceptedIndexRevision: contextR1.indexRevision,
    },
  );
  const early = runNavigationIntent(contextR1, earlyIntent, { openPort: journalEarly.openPort });
  assert.equal(early.ok, false);
  assert.equal(early.code, "pending-index");
  assert.equal(journalEarly.calls.length, 0);

  const contextR2 = buildNavigationContext(shifted, "nav-02-shift");
  const journalLate = openJournal();
  const lateIntent = navigationIntentPayload(contextR2, {
    sectionId: MAIN_SECTION,
    targetKey,
    port: null,
  });
  const late = runNavigationIntent(contextR2, lateIntent, { openPort: journalLate.openPort });
  assert.equal(late.ok, true);
  assert.equal(journalLate.calls.length, 1);
  assertSameRange(journalLate.calls[0].range, afterExpected.range);
});

test("NAV-02.02 — после удаления A1 и r3: missing-target, порт 0, документ не тронут", () => {
  const baseline = nav02Baseline();
  const contextR1 = buildNavigationContext(baseline, "nav-02-delete");
  const targetKey = targetKeyForDevice(contextR1.sourceIndex, MAIN_SECTION, "A1");
  assert.ok(targetKey);

  const without = nav02WithoutA1(baseline);
  const contextR3 = buildNavigationContext(without, "nav-02-delete");

  const documentState = {
    sectionId: MAIN_SECTION,
    text: contextR3.snapshot.scheme,
    selection: { start: 4, end: 4 },
  };
  const journal = openJournal();
  let touched = false;
  const intent = navigationIntentPayload(
    contextR3,
    { sectionId: MAIN_SECTION, targetKey, port: null },
    { documentState },
  );
  const result = runNavigationIntent(contextR3, intent, {
    openPort: journal.openPort,
    touchDocumentState: () => {
      touched = true;
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.code, "missing-target");
  assert.equal(journal.calls.length, 0);
  assert.equal(touched, false);
  assert.equal(documentState.sectionId, MAIN_SECTION);
  assert.equal(documentState.selection.start, 4);
});

test("NAV-03.01 — PUB-03 named Bravo, затем привязки paired по bindingId", () => {
  const context = buildNavigationContext(nav03Pub03Snapshot(), "nav-03-events");
  const namedKey = targetKeyForEvent(context.sourceIndex, "named");
  const pairedKey = targetKeyForEvent(context.sourceIndex, "paired");
  assert.ok(namedKey && pairedKey);

  const namedExpected = navigationEventPlanOracle(context.compiled, context.sourceIndex, {
    targetKey: namedKey,
    view: "events",
    bindingId: null,
    port: null,
  });
  const outExpected = navigationEventPlanOracle(context.compiled, context.sourceIndex, {
    targetKey: pairedKey,
    bindingId: "b_out",
    port: { direction: "out", color: "green" },
  });
  const inExpected = navigationEventPlanOracle(context.compiled, context.sourceIndex, {
    targetKey: pairedKey,
    bindingId: "b_in",
    port: { direction: "out", color: "red" },
  });
  assert.ok(namedExpected?.range && outExpected?.range && inExpected?.range);
  assert.notEqual(namedExpected.range.start, outExpected.range.start);

  const journal = openJournal();
  const namedIntent = navigationIntentPayload(context, {
    sectionId: BRAVO_SECTION,
    view: "events",
    targetKey: namedKey,
    bindingId: null,
    port: null,
  });
  assert.equal(runNavigationIntent(context, namedIntent, { openPort: journal.openPort }).ok, true);
  assert.equal(journal.calls[0].bindingId ?? null, null);
  assert.equal("wireId" in journal.calls[0], false);
  assert.deepEqual(journal.calls[0].range, namedExpected.range);

  const outIntent = navigationIntentPayload(context, {
    sectionId: BRAVO_SECTION,
    view: "events",
    targetKey: pairedKey,
    bindingId: "b_out",
    port: { direction: "out", color: "green" },
  });
  assert.equal(runNavigationIntent(context, outIntent, { openPort: journal.openPort }).ok, true);
  assert.equal(journal.calls[1].bindingId, "b_out");
  assert.deepEqual(journal.calls[1].range, outExpected.range);

  const inIntent = navigationIntentPayload(context, {
    sectionId: BRAVO_SECTION,
    view: "events",
    targetKey: pairedKey,
    bindingId: "b_in",
    port: { direction: "out", color: "red" },
  });
  assert.equal(runNavigationIntent(context, inIntent, { openPort: journal.openPort }).ok, true);
  assert.equal(journal.calls.length, 3);
  assert.equal(journal.calls[2].bindingId, "b_in");
  assert.notEqual(namedExpected.range.start, outExpected.range.start);
});

test("NAV-03.02 — сессия B: stale-session для A и несовместимый цвет привязки", () => {
  const snapshot = nav03Pub03Snapshot();
  const contextA = buildNavigationContext(snapshot, "nav-03-session-a");
  const contextB = buildNavigationContext(snapshot, "nav-03-session-b");
  const keyA = targetKeyForEvent(contextA.sourceIndex, "paired");
  const keyB = targetKeyForEvent(contextB.sourceIndex, "paired");
  assert.ok(keyA && keyB);

  const journal = openJournal();
  const stale = runNavigationIntent(contextB, {
    sessionId: "nav-03-session-a",
    sectionId: BRAVO_SECTION,
    view: "events",
    targetKey: keyA,
    bindingId: "b_out",
    port: { direction: "out", color: "green" },
    acceptedIndexRevision: contextB.indexRevision,
    documentRevision: contextB.documentRevision,
  }, { openPort: journal.openPort });
  assert.equal(stale.ok, false);
  assert.equal(stale.code, "stale-session");
  assert.equal(journal.calls.length, 0);

  const mismatched = runNavigationIntent(contextB, navigationIntentPayload(contextB, {
    sectionId: BRAVO_SECTION,
    view: "events",
    targetKey: keyB,
    bindingId: "b_in",
    port: { direction: "out", color: "green" },
  }), { openPort: journal.openPort });
  assert.equal(mismatched.ok, false);
  assert.equal(journal.calls.length, 0);
});