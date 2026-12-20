/** NAV-04: отложенный браузерный эффект и отмена при смене сессии. */

import assert from "node:assert/strict";
import test from "node:test";
import { runNavigationIntent } from "../../src/modules/navigation/application/index.mjs";
import { createBrowserNavigationOpenPort } from "../../src/modules/navigation/infrastructure/browser-open-port.mjs";
import {
  assertHostMatches,
  expectedCrossSectionPlan,
  frozenHostSnapshot,
} from "../fixtures/navigation/browser-oracle.mjs";
import { createSimulatedBrowserHost } from "../fixtures/navigation/browser-host.mjs";
import {
  buildNavigationContext,
  navigationIntentPayload,
} from "../fixtures/navigation/harness.mjs";
import { targetKeyForDevice } from "../fixtures/navigation/ranges-oracle.mjs";
import {
  nav01DualSectionSnapshot,
  nav02Baseline,
} from "../fixtures/navigation/scenarios.mjs";

const SESSION_A = "nav-session-A-0300";
const SESSION_B = "nav-session-B-0300";

function sideGreenIntent(context) {
  const targetKey = targetKeyForDevice(context.sourceIndex, "s2", "A1");
  assert.ok(targetKey);
  return navigationIntentPayload(context, {
    sectionId: "s2",
    targetKey,
    port: { direction: "out", color: "green" },
  });
}

function mainBlockIntent(context) {
  const targetKey = targetKeyForDevice(context.sourceIndex, "s1", "A1");
  assert.ok(targetKey);
  return navigationIntentPayload(context, {
    sectionId: "s1",
    targetKey,
    port: null,
  });
}

function navigationPorts(host) {
  const browser = createBrowserNavigationOpenPort(host);
  return {
    openPort(plan) {
      browser.openPort(plan);
    },
  };
}

test("NAV-04.01 — отложенный переход A: до эффекта открыть B, UI B не меняется", () => {
  const snapshotA = nav01DualSectionSnapshot();
  const snapshotB = nav02Baseline();
  const contextA = buildNavigationContext(snapshotA, SESSION_A);
  const plan = expectedCrossSectionPlan(contextA.compiled, contextA.sourceIndex, {
    targetKey: targetKeyForDevice(contextA.sourceIndex, "s1", "A1"),
    port: null,
  });
  assert.ok(plan?.range);

  const host = createSimulatedBrowserHost();
  host.loadProject({
    sessionId: SESSION_A,
    activeSectionId: "s2",
    view: "code",
    fieldText: snapshotA.scheme,
    selectionStart: 4,
    selectionEnd: 4,
    scrollTop: 12,
  });

  const result = runNavigationIntent(
    contextA,
    mainBlockIntent(contextA),
    navigationPorts(host),
  );
  assert.equal(result.ok, true);

  host.loadProject({
    sessionId: SESSION_B,
    activeSectionId: "s1",
    view: "code",
    fieldText: snapshotB.scheme,
    selectionStart: 2,
    selectionEnd: 2,
    scrollTop: 8,
  });
  const baselineB = frozenHostSnapshot(host);

  host.flushAnimationFrames();

  assertHostMatches(host, {
    sessionId: baselineB.sessionId,
    activeSectionId: baselineB.activeSectionId,
    view: baselineB.view,
    fieldId: baselineB.fieldId,
    selectionStart: baselineB.selectionStart,
    selectionEnd: baselineB.selectionEnd,
    scrollTop: baselineB.scrollTop,
  });
});

test("NAV-04.02 — без смены сессии: один переход и повтор фокуса без второго открытия", () => {
  const snapshot = nav01DualSectionSnapshot();
  const context = buildNavigationContext(snapshot, SESSION_A);
  const crossPlan = expectedCrossSectionPlan(context.compiled, context.sourceIndex, {
    targetKey: targetKeyForDevice(context.sourceIndex, "s1", "A1"),
    port: null,
  });
  assert.ok(crossPlan?.range);

  const host = createSimulatedBrowserHost();
  host.loadProject({
    sessionId: SESSION_A,
    activeSectionId: "s2",
    view: "code",
    fieldText: snapshot.scheme,
    selectionStart: 0,
    selectionEnd: 0,
    scrollTop: 0,
  });

  const browser = createBrowserNavigationOpenPort(host);
  const ports = { openPort: (plan) => browser.openPort(plan) };

  const nav = runNavigationIntent(context, mainBlockIntent(context), ports);
  assert.equal(nav.ok, true);
  host.flushAnimationFrames();

  assert.equal(host.journal.showSectionCalls, 1);
  assert.equal(host.journal.showViewCalls, 1);
  assert.equal(host.snapshot().activeSectionId, "s1");
  assert.equal(host.snapshot().view, "code");
  assert.equal(host.snapshot().selectionStart, crossPlan.range.start);
  assert.equal(host.snapshot().selectionEnd, crossPlan.range.end);

  browser.restoreEditorFocus(crossPlan);
  browser.restoreEditorFocus(crossPlan);
  assert.equal(host.journal.showSectionCalls, 1, "повторное восстановление фокуса не открывает раздел снова");
  assert.equal(host.journal.showViewCalls, 1, "вид выбирается один раз");
  assert.equal(host.snapshot().selectionStart, crossPlan.range.start);
  assert.equal(host.snapshot().selectionEnd, crossPlan.range.end);
});

test("контроль NAV-04 — внутри сессии без defer: выделение обновляется сразу", () => {
  const snapshot = nav01DualSectionSnapshot();
  const context = buildNavigationContext(snapshot, SESSION_A);
  const host = createSimulatedBrowserHost();
  host.loadProject({
    sessionId: SESSION_A,
    activeSectionId: "s2",
    view: "code",
    fieldText: snapshot.scheme,
  });
  const withinPlan = expectedCrossSectionPlan(context.compiled, context.sourceIndex, {
    targetKey: targetKeyForDevice(context.sourceIndex, "s2", "A1"),
    port: { direction: "out", color: "green" },
  });
  assert.ok(withinPlan?.range);
  const ports = navigationPorts(host);
  const result = runNavigationIntent(context, sideGreenIntent(context), ports);
  assert.equal(result.ok, true);
  host.flushAnimationFrames();
  assert.equal(host.snapshot().activeSectionId, "s2");
  assert.equal(host.snapshot().selectionStart, withinPlan.range.start);
  assert.equal(host.snapshot().selectionEnd, withinPlan.range.end);
});