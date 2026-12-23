import assert from "node:assert/strict";
import { navigationOpenPlanOracle } from "./ranges-oracle.mjs";

export function expectedCrossSectionPlan(compiled, sourceIndex, intent) {
  return navigationOpenPlanOracle(compiled, sourceIndex, intent);
}

export function assertHostMatches(host, expected) {
  const snap = host.snapshot();
  assert.equal(snap.sessionId, expected.sessionId);
  assert.equal(snap.activeSectionId, expected.activeSectionId);
  assert.equal(snap.view, expected.view);
  assert.equal(snap.fieldId, expected.fieldId);
  assert.equal(snap.selectionStart, expected.selectionStart);
  assert.equal(snap.selectionEnd, expected.selectionEnd);
  assert.equal(snap.scrollTop, expected.scrollTop);
}

export function frozenHostSnapshot(host) {
  return structuredClone(host.snapshot());
}