import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  assertFault,
  loadCreateProject,
  openCatalogProfile,
  unwrapOk,
  runVariants,
} from "../../fixtures/project/document-helpers.mjs";
import { S9_CONFIGURATION } from "../../fixtures/project/document-expectations.mjs";
import {
  applyExpectFault,
  applyOk as applyWithOriginal,
  applyScope,
  assertApplySuccess,
  assertReadDtoSensitivity,
  assertReadValue,
  assertS1Observation,
  assertSnapshotValue,
  assertTextObservation,
  expectedApplyValue,
  expectedRead,
  expectedSnapshot,
  observedDocument,
  bindApply,
  buildContentS1Only,
  buildContentS1S2,
  newOperationId,
  openText,
  readRFromApplyResult,
  reorderChangeKeys,
  replaceEdit,
  textPatch,
} from "../../fixtures/project/text-helpers.mjs";
import {
  runPt12Mode,
  pt12Modes,
} from "../../fixtures/project/text-pt12-observer.mjs";

async function acquireProject(t, criterion) {
  const catalog = await openCatalogProfile("base");
  const createProject = await loadCreateProject(
    t,
    criterion,
    () => assert.equal(catalog.version, "2.1.24"),
  );
  return {
    project: unwrapOk(createProject({ version: catalog.version })),
    version: catalog.version,
    createProject,
  };
}

// Отделяем эталон accepted change от входа продукта.
function applyOk(project, r, operationId, change) {
  return applyWithOriginal(project, r, operationId, structuredClone(change));
}

function assertCounterexample(value, observe, label, corrupt) {
  observe(value);
  const broken = structuredClone(value);
  corrupt(broken);
  assert.throws(() => observe(broken), (error) => (
    error.code === "ERR_ASSERTION" && error.actual === broken
  ), label);
}

function assertRejectedApply(result, wronglyAccepted, code, description) {
  assertFault(result, code);
  assert.throws(
    () => assertFault({ ok: true, value: wronglyAccepted }, code),
    { code: "ERR_ASSERTION", actual: true, expected: false },
    description,
  );
}

function faultSample(code) {
  return { ok: false, error: { code, retryable: false } };
}

function assertRepeatResult(actual, expected) {
  assert.deepEqual(actual, expected, "повтор возвращает исходный Result");
}

function applyRequest(project, r, operationId, change) {
  return project.apply({ ...applyScope(r), operationId, change: structuredClone(change) });
}

function buildPt01ThroughR7(project, version) {
  bindApply(project, "buildPt01ThroughR7");
  const content = buildContentS1Only({
    id: randomUUID(),
    name: "PT01",
    version,
  });
  let r = openText(project, content).scope;
  const planned = [
    { edits: [replaceEdit(0, 0, "A")], text: "A", nextR: 1 },
    { edits: [replaceEdit(1, 1, "B")], text: "AB", nextR: 2 },
    { edits: [replaceEdit(1, 2, "C")], text: "AC", nextR: 3 },
    { edits: [replaceEdit(1, 2, "B")], text: "AB", nextR: 4 },
    { edits: [replaceEdit(1, 2, "C")], text: "AC", nextR: 5 },
    { edits: [replaceEdit(1, 2, "D")], text: "AD", nextR: 6 },
    { edits: [replaceEdit(1, 2, "B")], text: "AB", nextR: 7 },
  ];
  for (const step of planned) {
    const baseD = step.nextR - 1;
    const opId = newOperationId();
    const change = textPatch("s1", "configuration", baseD, step.edits);
    const result = applyOk(project, r, opId, change);
    assertApplySuccess(result, {
      scopeOrR: r,
      operationId: opId,
      previous: baseD,
      projectRevision: step.nextR,
      applied: change,
      documents: [
        { sectionId: "s1", kind: "configuration", documentRevision: step.nextR },
      ],
    });
    r = readRFromApplyResult(result);
    assertS1Observation(project, r, step.text, step.nextR);
  }
  const savedR7 = { ...r };
  const { snapshot: snapshotR7 } = assertS1Observation(project, savedR7, "AB", 7);

  const mId = newOperationId();
  const mChange = textPatch("s1", "configuration", 7, [replaceEdit(1, 2, "C")]);
  return { r, savedR7, snapshotR7, mId, mChange, content, expectedR7: expectedSnapshot(project, savedR7, [
    observedDocument("s1", "configuration", "AB", 7),
  ]) };
}

test("PT-00", async (t) => {
  const { project, version } = await acquireProject(t, "PT-00");
  const content = buildContentS1Only({
    id: randomUUID(),
    name: "PT00",
    version,
    configuration: "AB",
  });
  const { scope: r } = openText(project, content);
  const read = unwrapOk(
    project.read({
      ...r,
      sectionId: "s1",
      kind: "configuration",
      from: 0,
      to: 2,
    }),
  );
  const expected = {
    sectionId: "s1",
    kind: "configuration",
    documentRevision: 0,
    from: 0,
    to: 2,
    text: "AB",
  };
  assert.deepEqual(read, expected);
  assertReadDtoSensitivity(read);
  const clone = structuredClone(read);
  clone.text = "AC";
  assert.throws(() => assert.deepEqual(clone, expected), { code: "ERR_ASSERTION" });
  const cloneRev = structuredClone(read);
  cloneRev.documentRevision = 1;
  assert.throws(() => assert.deepEqual(cloneRev, expected), { code: "ERR_ASSERTION" });
  assert.equal(S9_CONFIGURATION.length, 4);
  t.diagnostic("PT-00: read AB и UTF-16 контроль без apply");
});

test("PT-01", async (t) => {
  const { project, version } = await acquireProject(t, "PT-01");
  const observeVersions = (value, expectation) => {
    const observe = (actual) => assertApplySuccess(actual, expectation);
    assertCounterexample(value, observe, "PT-01: пропущено увеличение D",
      (broken) => { broken.documents[0].documentRevision = expectation.previous; });
    assertCounterexample(value, observe, "PT-01: неверная прежняя r",
      (broken) => { broken.previous -= 1; });
  };
  const planned = {
    scopeOrR: { projectId: randomUUID(), sessionId: randomUUID(), projectRevision: 7 },
    operationId: newOperationId(), previous: 7, projectRevision: 8,
    applied: textPatch("s1", "configuration", 7, [replaceEdit(1, 2, "C")]),
    documents: [{ sectionId: "s1", kind: "configuration", documentRevision: 8 }],
  };
  observeVersions(expectedApplyValue(planned), planned);
  t.diagnostic("PT-01: до apply обнаружены неверные previous и D");
  const { r, savedR7, snapshotR7, mId, mChange, expectedR7 } = buildPt01ThroughR7(project, version);

  const mResult = applyOk(project, r, mId, mChange);
  const expectation = {
    scopeOrR: r,
    operationId: mId,
    previous: 7,
    projectRevision: 8,
    applied: mChange,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 8 },
    ],
  };
  observeVersions(mResult, expectation);
  const r8 = readRFromApplyResult(mResult);
  assertS1Observation(project, r8, "AC", 8);
  assertSnapshotValue(snapshotR7, expectedR7);
  assertFault(
    project.read({
      ...savedR7,
      sectionId: "s1",
      kind: "configuration",
      from: 0,
      to: 2,
    }),
    "stale",
  );
  assertS1Observation(project, r8, "AC", 8);
  assertFault(project.snapshot(savedR7), "stale");
  assertS1Observation(project, r8, "AC", 8);
});

test("PT-02", async (t) => {
  const { project, version } = await acquireProject(t, "PT-02");
  // Контроли работают до появления apply, затем повторяются на реальном ответе.
  const fixtureR = {
    projectId: randomUUID(), sessionId: randomUUID(), projectRevision: 7,
  };
  const fixture = { ok: true, value: expectedApplyValue({
    scopeOrR: fixtureR,
    operationId: newOperationId(),
    previous: 7,
    projectRevision: 8,
    applied: textPatch("s1", "configuration", 7, [replaceEdit(1, 2, "C")]),
    documents: [{ sectionId: "s1", kind: "configuration", documentRevision: 8 }],
  }) };
  const advanceReplay = (broken) => { broken.value.projectRevision += 1; };
  assertCounterexample(
    fixture, (actual) => assertRepeatResult(actual, fixture), "PT-02: повтор с новой r", advanceReplay,
  );
  t.diagnostic("PT-02: наблюдатель повтора отклонил Result с новой r");

  const { r, mId, mChange } = buildPt01ThroughR7(project, version);
  const expectation = {
    scopeOrR: r,
    operationId: mId,
    previous: 7,
    projectRevision: 8,
    applied: mChange,
    documents: [{ sectionId: "s1", kind: "configuration", documentRevision: 8 }],
  };
  const first = applyRequest(project, r, mId, mChange);
  const mFirst = unwrapOk(first);
  assertApplySuccess(mFirst, expectation);
  const savedFirst = structuredClone(first);
  const r8 = readRFromApplyResult(mFirst);
  assertS1Observation(project, r8, "AC", 8);

  const repeated = applyRequest(project, r8, mId, reorderChangeKeys(mChange));
  assertApplySuccess(unwrapOk(repeated), expectation);
  assertCounterexample(
    repeated, (actual) => assertRepeatResult(actual, savedFirst), "PT-02: повтор с новой r", advanceReplay,
  );
  t.diagnostic("PT-02: реальный ответ повтора совпал, подмена r обнаружена");
  assertS1Observation(project, r8, "AC", 8);

  const tamperZ = structuredClone(mChange);
  tamperZ.patch.edits[0].insert = "Z";
  applyExpectFault(project, r8, mId, tamperZ, "invalid-input");
  assertS1Observation(project, r8, "AC", 8);

  const tamperSection = structuredClone(mChange);
  tamperSection.patch.sectionId = "s9";
  applyExpectFault(project, r8, mId, tamperSection, "invalid-input");
  assertS1Observation(project, r8, "AC", 8);

  const tamperD = structuredClone(mChange);
  tamperD.patch.documentRevision = 8;
  applyExpectFault(project, r8, mId, tamperD, "invalid-input");
  assertS1Observation(project, r8, "AC", 8);

  applyExpectFault(project, r8, newOperationId(), mChange, "base-mismatch");
  assertS1Observation(project, r8, "AC", 8);
});

test("PT-03", async (t) => {
  const { project, version } = await acquireProject(t, "PT-03");
  const prospect = expectedApplyValue({
    scopeOrR: { projectId: randomUUID(), sessionId: randomUUID(), projectRevision: 0 },
    operationId: newOperationId(), previous: 0, projectRevision: 1,
    applied: textPatch("s1", "configuration", 0, [replaceEdit(0, 0, "X")]),
    documents: [{ sectionId: "s1", kind: "configuration", documentRevision: 1 }],
  });
  assertRejectedApply(faultSample("stale"), prospect, "stale", "PT-03: успех с чужим Scope");
  t.diagnostic("PT-03: до apply наблюдатель отклонил принятие чужого Scope");
  bindApply(project, "PT-03");
  const { r, mId, mChange, content } = buildPt01ThroughR7(project, version);
  const mResult = applyOk(project, r, mId, mChange);
  assertApplySuccess(mResult, {
    scopeOrR: r,
    operationId: mId,
    previous: 7,
    projectRevision: 8,
    applied: mChange,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 8 },
    ],
  });
  let scopeR = readRFromApplyResult(mResult);
  assertS1Observation(project, scopeR, "AC", 8);

  const adId = newOperationId();
  const adChange = textPatch("s1", "configuration", 8, [replaceEdit(1, 2, "D")]);
  const adResult = applyOk(project, scopeR, adId, adChange);
  assertApplySuccess(adResult, {
    scopeOrR: scopeR,
    operationId: adId,
    previous: 8,
    projectRevision: 9,
    applied: adChange,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 9 },
    ],
  });
  scopeR = readRFromApplyResult(adResult);
  assertS1Observation(project, scopeR, "AD", 9);

  applyExpectFault(project, scopeR, mId, mChange, "base-mismatch");
  assertS1Observation(project, scopeR, "AD", 9);

  const reopened = openText(project, content);
  assert.equal(reopened.scope.projectId, scopeR.projectId);
  assert.notEqual(reopened.scope.sessionId, scopeR.sessionId);
  assertS1Observation(project, reopened.scope, "", 0);

  applyExpectFault(project, scopeR, mId, mChange, "stale");
  assertS1Observation(project, reopened.scope, "", 0);

  const freshChange = textPatch("s1", "configuration", 0, [replaceEdit(0, 0, "X")]);
  applyExpectFault(project, scopeR, newOperationId(), freshChange, "stale");
  assertS1Observation(project, reopened.scope, "", 0);

  const otherProjectId = randomUUID();
  assert.notEqual(otherProjectId, reopened.scope.projectId);
  const foreignScope = { ...reopened.scope, projectId: otherProjectId };
  const foreignId = newOperationId();
  const rejected = applyRequest(project, foreignScope, foreignId, freshChange);
  assertRejectedApply(rejected, {
    ...prospect, ...applyScope(reopened.scope), operationId: foreignId, applied: freshChange,
  }, "stale", "PT-03: успех с чужим P");
  assertS1Observation(project, reopened.scope, "", 0);
});

test("PT-04", async (t) => {
  const { project, version } = await acquireProject(t, "PT-04");
  const content = buildContentS1S2({
    id: randomUUID(),
    name: "PT04",
    version,
  });
  let r = openText(project, content).scope;
  const events = observedDocument("s1", "events", "main(", 1);
  const originalConfiguration = observedDocument("s1", "configuration", "AB", 7);
  const checkUnrelatedDocument = (actual, expected) => {
    assertCounterexample(actual, (value) => assertSnapshotValue(value, expected),
      "PT-04: изменение незатронутой D при правке events",
      (broken) => { broken.documents[0].documentRevision += 1; });
  };
  const anticipated = expectedSnapshot(project, { ...r, projectRevision: 8 }, [originalConfiguration, events]);
  checkUnrelatedDocument(anticipated, anticipated);
  t.diagnostic("PT-04: до apply обнаружено изменение незатронутой D");
  bindApply(project, "PT-04");
  const pt04Steps = [
    { edits: [replaceEdit(0, 0, "A")], text: "A", nextR: 1 },
    { edits: [replaceEdit(1, 1, "B")], text: "AB", nextR: 2 },
    { edits: [replaceEdit(1, 2, "C")], text: "AC", nextR: 3 },
    { edits: [replaceEdit(1, 2, "B")], text: "AB", nextR: 4 },
    { edits: [replaceEdit(1, 2, "C")], text: "AC", nextR: 5 },
    { edits: [replaceEdit(1, 2, "D")], text: "AD", nextR: 6 },
    { edits: [replaceEdit(1, 2, "B")], text: "AB", nextR: 7 },
  ];
  for (const step of pt04Steps) {
    const baseD = step.nextR - 1;
    const opId = newOperationId();
    const change = textPatch("s1", "configuration", baseD, step.edits);
    const result = applyOk(project, r, opId, change);
    assertApplySuccess(result, {
      scopeOrR: r,
      operationId: opId,
      previous: baseD,
      projectRevision: step.nextR,
      applied: change,
      documents: [
        { sectionId: "s1", kind: "configuration", documentRevision: step.nextR },
      ],
    });
    r = readRFromApplyResult(result);
    assertS1Observation(project, r, step.text, step.nextR);
  }
  const mId = newOperationId();
  const mChange = textPatch("s1", "configuration", 7, [replaceEdit(1, 2, "C")]);

  const evChange = textPatch("s1", "events", 0, [replaceEdit(0, 0, "main(")]);
  const evId = newOperationId();
  const evResult = applyOk(project, r, evId, evChange);
  assertApplySuccess(evResult, {
    scopeOrR: r,
    operationId: evId,
    previous: 7,
    projectRevision: 8,
    applied: evChange,
    documents: [{ sectionId: "s1", kind: "events", documentRevision: 1 }],
  });
  let scopeR = readRFromApplyResult(evResult);
  const withEvents = assertTextObservation(project, scopeR, [originalConfiguration, events]);
  const expectedEvents = expectedSnapshot(project, scopeR, [originalConfiguration, events]);
  checkUnrelatedDocument(withEvents.snapshot, expectedEvents);
  assertCounterexample(withEvents.snapshot, (actual) => assertSnapshotValue(actual, expectedEvents),
    "PT-04: изменение events в snapshot", (broken) => { broken.content.tree[0].events = ""; });
  const expectEventsRead = expectedRead("s1", "events", "main(", 1);
  assertCounterexample(withEvents.reads[1], (actual) => assertReadValue(actual, expectEventsRead),
    "PT-04: чужой адрес в read", (broken) => { broken.sectionId = "s2"; });

  const s2Change = textPatch("s2", "configuration", 0, [replaceEdit(0, 0, "X")]);
  const s2Id = newOperationId();
  const s2Result = applyOk(project, scopeR, s2Id, s2Change);
  assertApplySuccess(s2Result, {
    scopeOrR: scopeR,
    operationId: s2Id,
    previous: 8,
    projectRevision: 9,
    applied: s2Change,
    documents: [{ sectionId: "s2", kind: "configuration", documentRevision: 1 }],
  });
  scopeR = readRFromApplyResult(s2Result);
  const east = observedDocument("s2", "configuration", "X", 1);
  assertTextObservation(project, scopeR, [originalConfiguration, events, east]);

  const mResult = applyOk(project, scopeR, mId, mChange);
  assertApplySuccess(mResult, {
    scopeOrR: scopeR,
    operationId: mId,
    previous: 9,
    projectRevision: 10,
    applied: mChange,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 8 },
    ],
  });
  scopeR = readRFromApplyResult(mResult);

  const finalDocuments = [observedDocument("s1", "configuration", "AC", 8), events, east];
  assertTextObservation(project, scopeR, finalDocuments);

  applyExpectFault(
    project,
    scopeR,
    newOperationId(),
    textPatch("s1", "events", 0, [replaceEdit(0, 0, "Y")]),
    "base-mismatch",
  );
  assertTextObservation(project, scopeR, finalDocuments);
});

test("PT-05", async (t) => {
  const { project, version } = await acquireProject(t, "PT-05");
  const content = buildContentS1Only({
    id: randomUUID(),
    name: "PT05",
    version,
    configuration: "abcdef",
  });
  const r = openText(project, content).scope;
  const change = textPatch("s1", "configuration", 0, [
    replaceEdit(0, 1, "XY"),
    replaceEdit(1, 3, ""),
    replaceEdit(4, 4, "Z"),
    replaceEdit(6, 6, "!"),
  ]);
  const opId = newOperationId();
  const expectation = {
    scopeOrR: r,
    operationId: opId,
    previous: 0,
    projectRevision: 1,
    applied: change,
    documents: [{ sectionId: "s1", kind: "configuration", documentRevision: 1 }],
  };
  const observe = (actual) => assertApplySuccess(actual, expectation);
  const damage = [
    ["порядок edits", (broken) => { broken.applied.patch.edits.reverse(); }],
    ["лишнее поле верхнего уровня", (broken) => { broken.unexpected = true; }],
    ["лишнее поле D", (broken) => { broken.documents[0].unexpected = true; }],
  ];
  for (const [label, corrupt] of damage) {
    assertCounterexample(expectedApplyValue(expectation), observe, label, corrupt);
  }
  t.diagnostic("PT-05: эталонный наблюдатель отклонил перестановку edits и лишние поля");
  bindApply(project, "PT-05");
  const result = applyOk(project, r, opId, change);
  assertS1Observation(project, readRFromApplyResult(result), "XYdZef!", 1);
  for (const [label, corrupt] of damage) {
    assertCounterexample(result, observe, label, corrupt);
  }
  t.diagnostic("PT-05: реальный ответ принят, три искажения обнаружены");
  const replay = applyOk(project, r, opId, reorderChangeKeys(change));
  observe(replay);
  const after = readRFromApplyResult(result);
  assertS1Observation(project, after, "XYdZef!", 1);

  const reordered = structuredClone(change);
  reordered.patch.edits.reverse();
  assert.notDeepEqual(reordered.patch.edits, change.patch.edits);
  const rejected = applyRequest(project, after, opId, reordered);
  assertRejectedApply(rejected, replay, "invalid-input", "PT-05: прежний успех с другим порядком edits");
  assertS1Observation(project, after, "XYdZef!", 1);
});

test("PT-06", async (t) => {
  const { project, version } = await acquireProject(t, "PT-06");
  const control = openText(project, buildContentS1Only({
    id: randomUUID(), name: "PT06-control", version, configuration: "AB",
  }));
  const expected = expectedSnapshot(project, control.scope);
  const observe = (actual) => assertSnapshotValue(actual, expected);
  const partialApply = (broken) => { broken.content.tree[0].configuration = "AC"; };
  assertCounterexample(control.snapshot, observe, "PT-06: первая замена после отказа", partialApply);
  t.diagnostic("PT-06: контроль атомарности обнаружил AC при прежних r и D");
  bindApply(project, "PT-06");
  const { r: scope7 } = buildPt01ThroughR7(project, version);

  applyExpectFault(
    project,
    scope7,
    newOperationId(),
    textPatch("s1", "configuration", 7, [
      replaceEdit(1, 2, "C"),
      replaceEdit(3, 4, "D"),
    ]),
    "invalid-input",
  );
  const afterFault = assertS1Observation(project, scope7, "AB", 7);
  const expectedAfterFault = expectedSnapshot(project, scope7, [
    observedDocument("s1", "configuration", "AB", 7),
  ]);
  assertCounterexample(afterFault.snapshot, (actual) => assertSnapshotValue(actual, expectedAfterFault),
    "PT-06: частичный результат после отказа", partialApply);

  const allowedAb = textPatch("s1", "configuration", 7, [replaceEdit(1, 2, "C")]);
  const fixAbId = newOperationId();
  const fixAb = applyOk(project, scope7, fixAbId, allowedAb);
  assertApplySuccess(fixAb, {
    scopeOrR: scope7,
    operationId: fixAbId,
    previous: 7,
    projectRevision: 8,
    applied: allowedAb,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 8 },
    ],
  });
  const rAb = readRFromApplyResult(fixAb);
  assertS1Observation(project, rAb, "AC", 8);

  const variants = [
    ["overlap-a", textPatch("s1", "configuration", 0, [replaceEdit(0, 2, "X"), replaceEdit(1, 3, "X")])],
    ["overlap-b", textPatch("s1", "configuration", 0, [replaceEdit(2, 3, "X"), replaceEdit(0, 1, "X")])],
    ["touching", textPatch("s1", "configuration", 0, [replaceEdit(1, 1, "X"), replaceEdit(1, 2, "X")])],
  ];

  await runVariants(t, variants, async (_name, badChange) => {
    const { scope } = openText(project, buildContentS1Only({
      id: randomUUID(), name: "PT06", version, configuration: "abcd",
    }));
    applyExpectFault(project, scope, newOperationId(), badChange, "invalid-input");
    assertS1Observation(project, scope, "abcd", 0);

    const allowed = textPatch("s1", "configuration", 0, [replaceEdit(0, 1, "X")]);
    const operationId = newOperationId();
    const fixed = applyOk(project, scope, operationId, allowed);
    assertApplySuccess(fixed, {
      scopeOrR: scope, operationId, previous: 0, projectRevision: 1, applied: allowed,
      documents: [{ sectionId: "s1", kind: "configuration", documentRevision: 1 }],
    });
    assertS1Observation(project, readRFromApplyResult(fixed), "Xbcd", 1);
  });
});

test("PT-07", async (t) => {
  const { project, version } = await acquireProject(t, "PT-07");
  const emoji = S9_CONFIGURATION;
  assert.equal(emoji.length, 4);
  const { scope: r } = openText(
    project,
    buildContentS1Only({
      id: randomUUID(),
      name: "PT07",
      version,
      configuration: emoji,
    }),
  );

  const good = textPatch("s1", "configuration", 0, [replaceEdit(1, 3, "C")]);
  const goodId = newOperationId();
  const goodExpectation = {
    scopeOrR: r,
    operationId: goodId,
    previous: 0,
    projectRevision: 1,
    applied: good,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 1 },
    ],
  };

  const invalidSpans = [
    ["surrogate-cut", [replaceEdit(2, 3, "C")]],
    ["surrogate-from", [replaceEdit(1, 2, "C")]],
    ["empty-surrogate", [replaceEdit(2, 2, "C")]],
    ["reversed", [replaceEdit(3, 1, "C")]],
    ["whole-over", [replaceEdit(0, 5, "C")]],
    ["negative", [{ from: -1, to: 1, insert: "C" }]],
    ["fraction", [{ from: 0.5, to: 1, insert: "C" }]],
    ["string-index", [{ from: "0", to: 1, insert: "C" }]],
    ["max-safe-plus", [{ from: 0, to: Number.MAX_SAFE_INTEGER + 1, insert: "C" }]],
  ];

  const falseAcceptance = (baseline, scope, operationId, change) => ({
    ...baseline, ...applyScope(scope), operationId, applied: change,
  });
  const invalidInput = faultSample("invalid-input");
  for (const [name, edits] of invalidSpans) {
    const change = textPatch("s1", "configuration", 0, edits);
    assertRejectedApply(invalidInput, falseAcceptance(expectedApplyValue(goodExpectation), r, goodId, change),
      "invalid-input", `PT-07: успешный Result для ${name}`);
  }
  t.diagnostic("PT-07: до apply наблюдатель отклонил успех для разрезов UTF-16 и неверных диапазонов");
  bindApply(project, "PT-07");

  const goodResult = applyOk(project, r, goodId, good);
  assertApplySuccess(goodResult, goodExpectation);
  assertS1Observation(project, readRFromApplyResult(goodResult), "ACB", 1);

  await runVariants(t, invalidSpans, async (name, edits) => {
    const fresh = openText(
      project,
      buildContentS1Only({
        id: randomUUID(),
        name: "PT07-invalid",
        version,
        configuration: emoji,
      }),
    );
    const operationId = newOperationId();
    const change = textPatch("s1", "configuration", 0, edits);
    const rejected = applyRequest(project, fresh.scope, operationId, change);
    assertRejectedApply(rejected, falseAcceptance(goodResult, fresh.scope, operationId, change),
      "invalid-input", `PT-07: успешный Result для ${name}`);
    assertS1Observation(project, fresh.scope, emoji, 0);
  });
  t.diagnostic("PT-07: реальные отказы сохранены, ложное принятие разреза UTF-16 обнаружено");
});

test("PT-08", async (t) => {
  const { project, version } = await acquireProject(t, "PT-08");
  const ab = openText(
    project,
    buildContentS1Only({
      id: randomUUID(),
      name: "PT08",
      version,
      configuration: "AB",
    }),
  );
  let r = ab.scope;
  const clear = textPatch("s1", "configuration", 0, [replaceEdit(0, 2, "")]);
  const clearId = newOperationId();
  const expectedEmpty = expectedSnapshot(project, { ...r, projectRevision: 1 }, [
    observedDocument("s1", "configuration", "", 1),
  ]);
  const checkEmpty = (actual) => assertCounterexample(
    actual, (value) => assertSnapshotValue(value, expectedEmpty),
    "PT-08: оставленный суффикс", (broken) => { broken.content.tree[0].configuration = "AB"; },
  );
  const noop = textPatch("s1", "configuration", 0, [
    replaceEdit(0, 1, "AB"),
    replaceEdit(1, 2, ""),
  ]);
  const noopId = newOperationId();
  const plannedNoop = {
    scopeOrR: r, operationId: noopId, previous: 0, projectRevision: 0,
    changed: false, applied: noop, documents: [],
  };
  const checkNoop = (actual, expectation) => {
    const observe = (value) => assertApplySuccess(value, expectation);
    assertCounterexample(actual, observe, "PT-08: изменение r при changed=false",
      (broken) => { broken.projectRevision += 1; });
    assertCounterexample(actual, observe, "PT-08: nodeId при changed=false",
      (broken) => { broken.nodeId = "s1"; });
  };
  checkEmpty(expectedEmpty);
  checkNoop(expectedApplyValue(plannedNoop), plannedNoop);
  t.diagnostic("PT-08: до apply обнаружены оставшийся текст и изменение r при тождественной правке");
  bindApply(project, "PT-08");

  const clearResult = applyOk(project, r, clearId, clear);
  assertApplySuccess(clearResult, {
    scopeOrR: r,
    operationId: clearId,
    previous: 0,
    projectRevision: 1,
    applied: clear,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 1 },
    ],
  });
  r = readRFromApplyResult(clearResult);
  const afterClear = assertS1Observation(project, r, "", 1);
  checkEmpty(afterClear.snapshot);

  const insertX = textPatch("s1", "configuration", 1, [replaceEdit(0, 0, "X")]);
  const insertId = newOperationId();
  const insertResult = applyOk(project, r, insertId, insertX);
  assertApplySuccess(insertResult, {
    scopeOrR: r,
    operationId: insertId,
    previous: 1,
    projectRevision: 2,
    applied: insertX,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 2 },
    ],
  });
  r = readRFromApplyResult(insertResult);
  assertS1Observation(project, r, "X", 2);

  const freshAb = openText(
    project,
    buildContentS1Only({
      id: randomUUID(),
      name: "PT08-idempotent",
      version,
      configuration: "AB",
    }),
  );
  const noopResult = applyOk(project, freshAb.scope, noopId, noop);
  checkNoop(noopResult, { ...plannedNoop, scopeOrR: freshAb.scope });
  assertS1Observation(project, freshAb.scope, "AB", 0);

  const emptyInsert = textPatch("s1", "configuration", 0, [replaceEdit(2, 2, "")]);
  const emptyId = newOperationId();
  const emptyResult = applyOk(project, freshAb.scope, emptyId, emptyInsert);
  assertApplySuccess(emptyResult, {
    scopeOrR: freshAb.scope,
    operationId: emptyId,
    previous: 0,
    projectRevision: 0,
    changed: false,
    applied: emptyInsert,
    documents: [],
  });
  assertS1Observation(project, freshAb.scope, "AB", 0);
});

function assertPt09Baseline(project, r) {
  assertS1Observation(project, r, "AB", 0);
}

test("PT-09", async (t) => {
  const { project, version, createProject } = await acquireProject(t, "PT-09");
  const { scope: r } = openText(
    project,
    buildContentS1Only({ id: randomUUID(), name: "PT09", version, configuration: "AB" }),
  );

  const valid = textPatch("s1", "configuration", 0, [replaceEdit(0, 1, "X"), replaceEdit(1, 2, "Y")]);

  function freshApplyBody(changeOverride = valid) {
    return {
      projectId: r.projectId,
      sessionId: r.sessionId,
      operationId: newOperationId(),
      change: structuredClone(changeOverride),
    };
  }

  const corruptCases = [];

  const missingOp = freshApplyBody();
  delete missingOp.operationId;
  corruptCases.push(["missing-operationId", missingOp]);

  const extraRoot = freshApplyBody();
  extraRoot.extra = 1;
  corruptCases.push(["extra-root", extraRoot]);

  const revisionInApply = freshApplyBody();
  revisionInApply.projectRevision = 0;
  corruptCases.push(["revision-in-apply", revisionInApply]);

  const noType = freshApplyBody();
  noType.change = { patch: valid.patch };
  corruptCases.push(["missing-change-type", noType]);

  const extraChange = freshApplyBody();
  extraChange.change = { ...valid, tail: 1 };
  corruptCases.push(["extra-change-field", extraChange]);

  const nullOperation = freshApplyBody();
  nullOperation.operationId = null;
  corruptCases.push(["null-operationId", nullOperation]);

  const nullType = freshApplyBody();
  nullType.change = { type: null, patch: valid.patch };
  corruptCases.push(["null-change-type", nullType]);

  const missingSection = freshApplyBody();
  const { sectionId: _s, ...patchNoSection } = valid.patch;
  missingSection.change = { type: "text", patch: patchNoSection };
  corruptCases.push(["missing-patch-sectionId", missingSection]);

  const emptySection = freshApplyBody();
  emptySection.change.patch.sectionId = "";
  corruptCases.push(["empty-patch-sectionId", emptySection]);

  const extraPatch = freshApplyBody();
  extraPatch.change = textPatch("s1", "configuration", 0, valid.patch.edits);
  extraPatch.change.patch.extra = 1;
  corruptCases.push(["extra-patch-field", extraPatch]);

  corruptCases.push([
    "bad-patch-kind",
    freshApplyBody(textPatch("s1", "grammar", 0, valid.patch.edits)),
  ]);

  corruptCases.push([
    "null-patch-kind",
    freshApplyBody(textPatch("s1", null, 0, valid.patch.edits)),
  ]);

  const missingFrom = freshApplyBody();
  delete missingFrom.change.patch.edits.at(-1).from;
  corruptCases.push(["missing-edit-from", missingFrom]);

  const extraEdit = freshApplyBody();
  extraEdit.change.patch.edits.at(-1).meta = 1;
  corruptCases.push(["extra-edit-field", extraEdit]);

  const badUuid = freshApplyBody();
  badUuid.operationId = "not-a-uuid";
  corruptCases.push(["bad-operationId", badUuid]);

  const nullInsert = freshApplyBody();
  nullInsert.change.patch.edits.at(-1).insert = null;
  corruptCases.push(["null-insert", nullInsert]);

  corruptCases.push([
    "empty-edits",
    freshApplyBody(textPatch("s1", "configuration", 0, [])),
  ]);

  for (const [label, badBase] of [
    ["negative-base", -1],
    ["fraction-base", 0.5],
    ["string-base", "0"],
    ["max-base-plus", Number.MAX_SAFE_INTEGER + 1],
  ]) {
    corruptCases.push([
      label,
      freshApplyBody(textPatch("s1", "configuration", badBase, valid.patch.edits)),
    ]);
  }

  const validId = newOperationId();
  const acceptedExpectation = {
    scopeOrR: r, operationId: validId, previous: 0, projectRevision: 1, applied: valid,
    documents: [{ sectionId: "s1", kind: "configuration", documentRevision: 1 }],
  };
  const closedInputObservation = (name, body, rejected, baseline) => {
    const wronglyAccepted = { ...baseline, operationId: body.operationId, applied: body.change };
    assertRejectedApply(rejected, wronglyAccepted, "invalid-input", `PT-09: успешный Result для ${name}`);
  };
  for (const [name, body] of corruptCases) {
    closedInputObservation(name, body, faultSample("invalid-input"), expectedApplyValue(acceptedExpectation));
  }
  assert.throws(
    () => assertFault(faultSample("unknown-id"), "invalid-input"),
    { code: "ERR_ASSERTION", actual: "unknown-id", expected: "invalid-input" },
    "PT-09: пустой sectionId нельзя считать отсутствующим разделом",
  );
  t.diagnostic("PT-09: до apply наблюдатель отклонил успех при лишних полях запроса, change, patch и последнего Edit");
  bindApply(project, "PT-09");

  const notReadyProject = unwrapOk(createProject({ version }));
  bindApply(notReadyProject, "PT-09-not-ready");
  applyExpectFault(notReadyProject, r, newOperationId(), valid, "not-ready");
  assertFault(notReadyProject.snapshot(r), "not-ready");
  assertPt09Baseline(project, r);

  const separateCases = [
    ["unknown-id-s99", textPatch("s99", "configuration", 0, [replaceEdit(0, 0, "X")]), "unknown-id"],
    ["base-max-safe", textPatch("s1", "configuration", Number.MAX_SAFE_INTEGER, [replaceEdit(0, 0, "X")]), "base-mismatch"],
  ];

  await runVariants(t, separateCases, async (_name, change, code) => {
    applyExpectFault(project, r, newOperationId(), change, code);
    assertPt09Baseline(project, r);
  });

  const rejectedInputs = [];
  await runVariants(t, corruptCases, async (name, body) => {
    const result = project.apply(structuredClone(body));
    assertPt09Baseline(project, r);
    assertFault(result, "invalid-input");
    rejectedInputs.push({ name, body, result });
  });

  const accepted = applyOk(project, r, validId, valid);
  assertApplySuccess(accepted, acceptedExpectation);
  assertS1Observation(project, readRFromApplyResult(accepted), "XY", 1);
  for (const { name, body, result } of rejectedInputs) {
    closedInputObservation(name, body, result, accepted);
  }
  t.diagnostic("PT-09: реальные отказы сохранены, ложное принятие лишнего поля обнаружено");
});

test("PT-10", async (t) => {
  const { project, version } = await acquireProject(t, "PT-10");
  const observeOwnership = (actual, expectation) => {
    const observe = (value) => assertApplySuccess(value, expectation);
    assertCounterexample(actual, observe, "PT-10: подменённое значение edits при повторе",
      (broken) => { broken.applied.patch.edits[0].insert = "Z"; });
    assertCounterexample(actual, observe, "PT-10: подменённая D при повторе",
      (broken) => { broken.documents[0].documentRevision = 99; });
  };
  const planned = {
    scopeOrR: { projectId: randomUUID(), sessionId: randomUUID(), projectRevision: 7 },
    operationId: newOperationId(), previous: 7, projectRevision: 8,
    applied: textPatch("s1", "configuration", 7, [replaceEdit(1, 2, "C")]),
    documents: [{ sectionId: "s1", kind: "configuration", documentRevision: 8 }],
  };
  observeOwnership(expectedApplyValue(planned), planned);
  t.diagnostic("PT-10: до apply обнаружена подмена edits и D сохранённого ответа");
  bindApply(project, "PT-10");
  const { r, mId, mChange } = buildPt01ThroughR7(project, version);

  const savedM = structuredClone(mChange);
  const first = applyWithOriginal(project, r, mId, mChange);
  const expectation = {
    scopeOrR: r, operationId: mId, previous: 7, projectRevision: 8, applied: savedM,
    documents: [{ sectionId: "s1", kind: "configuration", documentRevision: 8 }],
  };
  assertApplySuccess(first, expectation);
  const r8 = readRFromApplyResult(first);
  assertS1Observation(project, r8, "AC", 8);

  mChange.patch.edits[0].insert = "Z";
  assertApplySuccess(first, expectation);

  try {
    first.applied.patch.edits[0].insert = "Z";
  } catch (error) {
    assert.ok(error instanceof TypeError);
  }
  try {
    first.documents[0].documentRevision = 99;
  } catch (error) {
    assert.ok(error instanceof TypeError);
  }

  const replay = applyOk(project, r8, mId, savedM);
  observeOwnership(replay, expectation);
  assertS1Observation(project, r8, "AC", 8);
});

test("PT-11", async (t) => {
  const { project, version } = await acquireProject(t, "PT-11");
  const expected = expectedRead("s1", "configuration", "AC", 8);
  const checkTextAfterSuccess = (actual, retainedText) => {
    assertCounterexample(actual, (value) => assertReadValue(value, expected),
      "PT-11: успешный apply оставил текст AB", (broken) => { broken.text = retainedText; });
  };
  const checkFaultReplay = (actual, first) => {
    assertCounterexample(actual, (value) => assertRepeatResult(value, first),
      "PT-11: искажённый повтор отказа", (broken) => { broken.error.code = "base-mismatch"; });
  };
  const plannedFault = faultSample("invalid-input");
  checkFaultReplay(plannedFault, plannedFault);
  checkTextAfterSuccess(expected, "AB");
  t.diagnostic("PT-11: до apply обнаружены искажение повтора отказа и ложный успех с AB");
  bindApply(project, "PT-11");
  const { r } = buildPt01ThroughR7(project, version);

  const bad = textPatch("s1", "configuration", 7, [replaceEdit(1, 3, "C")]);
  const badId = newOperationId();
  const badFirst = project.apply({ ...applyScope(r), operationId: badId, change: bad });
  assertFault(badFirst, "invalid-input");
  const beforeReplay = assertS1Observation(project, r, "AB", 7);
  const savedFault = structuredClone(badFirst);
  const badSecond = project.apply({ ...applyScope(r), operationId: badId, change: bad });
  assertFault(badSecond, "invalid-input");
  checkFaultReplay(badSecond, savedFault);
  assertS1Observation(project, r, "AB", 7);

  const fixedSameId = textPatch("s1", "configuration", 7, [replaceEdit(1, 2, "C")]);
  applyExpectFault(project, r, badId, fixedSameId, "invalid-input");
  assertS1Observation(project, r, "AB", 7);

  const fixedNewId = newOperationId();
  const okResult = applyOk(project, r, fixedNewId, fixedSameId);
  assertApplySuccess(okResult, {
    scopeOrR: r,
    operationId: fixedNewId,
    previous: 7,
    projectRevision: 8,
    applied: fixedSameId,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 8 },
    ],
  });
  const r8 = readRFromApplyResult(okResult);
  const afterSuccess = assertS1Observation(project, r8, "AC", 8);
  checkTextAfterSuccess(afterSuccess.reads[0], beforeReplay.reads[0].text);
});

test("PT-12", async (t) => {
  const ids = {
    project: randomUUID(),
    operations: [newOperationId(), newOperationId(), newOperationId()],
  };
  const sessions = new Set();
  let baseline;
  await runVariants(t, pt12Modes.map((mode) => [mode]), (mode) => {
    const report = runPt12Mode(mode, ids);
    assert.ok(!sessions.has(report.sessionId), "независимая сессия");
    sessions.add(report.sessionId);
    baseline ??= report.effect; // Обычный запуск всегда первый.
    assert.deepEqual(report.effect, baseline, "ответ apply и состояние совпадают с обычной загрузкой");
    t.diagnostic(JSON.stringify({ mode, ...report }));
  });
});
