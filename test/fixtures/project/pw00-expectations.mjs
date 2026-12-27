import assert from "node:assert/strict";

/** Независимые ожидания PT-01 для PW-00 (не выводить из ответа apply). */

import { PT01_TEXT_AFTER_EACH_STEP } from "./pw00-pt01.mjs";

export const PT01_TEXT_SEQUENCE = PT01_TEXT_AFTER_EACH_STEP;

export const PT01_M = {
  previous: 7,
  projectRevision: 8,
  configuration: "AC",
  documentRevision: 8,
};

export function expectedPt01StepObservations() {
  return PT01_TEXT_SEQUENCE.map((text, index) => ({
    text,
    documentRevision: index + 1,
    projectRevision: index + 1,
  }));
}

export function expectedWl04Texts() {
  return ["AB", "AB", "EF"];
}

export function expectedDirectPortBase() {
  return {
    editorText: "AB",
    editorRevision: 7,
    analysisText: "AB",
    analysisRevision: 7,
  };
}

export function assertPw00Observation(actual, mode) {
  assert.equal(actual.mode, mode);
  assert.equal(actual.signaturesVerified, true);

  assert.equal(actual.background.pt01.finalText, "AB");
  assert.equal(actual.background.pt01.finalDocumentRevision, 7);
  assert.deepEqual(actual.background.pt01.texts, expectedPt01StepObservations());

  assert.equal(actual.background.m.text, PT01_M.configuration);
  assert.equal(actual.background.m.projectRevision, PT01_M.projectRevision);
  assert.equal(actual.background.m.previous, PT01_M.previous);
  assert.equal(actual.background.m.documentRevision, PT01_M.documentRevision);
  assert.equal(typeof actual.background.m.operationId, "string");

  assert.deepEqual(actual.wl04, expectedWl04Texts());

  const base = expectedDirectPortBase();
  assert.equal(actual.directPorts.editor.text, base.editorText);
  assert.equal(actual.directPorts.editor.revision, base.editorRevision);
  assert.equal(actual.directPorts.analysis.text, base.analysisText);
  assert.equal(actual.directPorts.analysis.revision, base.analysisRevision);
  assert.equal(actual.directPorts.editor.epoch, actual.directPorts.editorSlotEpoch);
  assert.equal(actual.directPorts.analysis.epoch, actual.directPorts.analysisSlotEpoch);
  assert.notEqual(actual.directPorts.editorSlotEpoch, actual.directPorts.analysisSlotEpoch);

  assert.equal(actual.wp03.acksBeforeApplyComplete, 0);
  assert.equal(actual.wp03.acksAfterApplyComplete, 1);
  assert.equal(actual.wp03.readText, "AB");
  assert.equal(typeof actual.wp03.applyRequestId, "string");

  assert.equal(actual.negatives.observed.actor, "Application");
  assert.equal(actual.negatives.observed.recipient, "Project");
  assert.equal(actual.negatives.observed.text, "AC");
  assert.equal(actual.negatives.observed.documentRevision, 8);
  assert.equal(actual.negatives.observed.projectRevision, 8);
  assert.equal(actual.negatives.observed.previous, 7);
  assert.equal(actual.negatives.wrongRecipient.rejected, true);
  assert.equal(actual.negatives.lostD.rejected, true);
  assert.equal(actual.negatives.abInsteadAc.rejected, true);

  assert.equal(actual.mirrorNegatives.editor.observed.recipient, "Editor");
  assert.equal(actual.mirrorNegatives.analysis.observed.recipient, "Analysis");
  assert.notEqual(
    actual.mirrorNegatives.editor.observed.epoch,
    actual.mirrorNegatives.analysis.observed.epoch,
  );
  assert.equal(actual.mirrorNegatives.editor.wrongRecipient.rejected, true);
  assert.equal(actual.mirrorNegatives.analysis.wrongRecipient.rejected, true);
  assert.equal(actual.mirrorNegatives.editor.lostD.rejected, true);
  assert.equal(actual.mirrorNegatives.analysis.lostD.rejected, true);
  assert.equal(actual.mirrorNegatives.editor.lostOperationId.rejected, true);
  assert.equal(actual.mirrorNegatives.analysis.lostOperationId.rejected, true);
  assert.equal(actual.mirrorNegatives.editor.swapOperationId.rejected, true);
  assert.equal(actual.mirrorNegatives.analysis.swapOperationId.rejected, true);
  assert.equal(
    actual.directPorts.editorObserved.operationId,
    actual.mirrorNegatives.editor.observed.operationId,
  );

  assert.equal(actual.wp03.lostAck, "owner.length");
  assert.equal(actual.wp03.earlyAck, "client.2.kind");
  assert.equal(actual.negatives.wrongRecipient.reason, "получатель Editor");
  assert.equal(actual.negatives.lostD.reason, "D отсутствует");
  assert.equal(actual.negatives.abInsteadAc.reason, "текст AB ожидался AC");
  for (const mirror of Object.values(actual.mirrorNegatives)) {
    assert.equal(mirror.wrongRecipient.reason, "получатель");
    assert.equal(mirror.lostD.reason, "D отсутствует");
    assert.equal(mirror.lostOperationId.reason, "operationId отсутствует");
    assert.equal(mirror.swapOperationId.reason, "operationId");
  }
  const { steps } = actual.clientPt01;
  assert.deepEqual(steps.map(({ text, documentRevision, projectRevision }) =>
    ({ text, documentRevision, projectRevision })), expectedPt01StepObservations());
  assert.deepEqual(steps.map(({ seq }) => seq), [1, 2, 3, 4, 5, 6, 7]);
  for (const key of ["operationId", "requestId"]) assert.equal(new Set(steps.map((s) => s[key])).size, 7);

  assert.equal(actual.clientPt01.m.text, PT01_M.configuration);
  assert.equal(actual.clientPt01.m.previous, PT01_M.previous);
  assert.equal(actual.clientPt01.m.projectRevision, PT01_M.projectRevision);
  assert.equal(actual.clientPt01.m.documentRevision, PT01_M.documentRevision);

  assert.equal(actual.wl01.maxProjects, 1);
  assert.ok(actual.wl01.workerCount >= 4);
}
