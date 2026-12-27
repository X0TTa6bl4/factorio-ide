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
  applyOk,
  applyScope,
  assertApplySuccess,
  assertReadDtoSensitivity,
  assertReadWhole,
  assertS1Observation,
  assertSnapshotDocuments,
  assertSnapshotSectionConfiguration,
  bindApply,
  buildContentS1Only,
  buildContentS1S2,
  buildThousandSectionContent,
  newOperationId,
  openContent,
  readRFromApplyResult,
  reorderChangeKeys,
  replaceEdit,
  textPatch,
} from "../../fixtures/project/text-helpers.mjs";
import {
  assertPt12BudgetExceeded,
  assertPt12BudgetZero,
  createPt12Observer,
  installPt12BudgetProbe,
  uninstallPt12BudgetProbe,
} from "../../fixtures/project/text-pt12-observer.mjs";

async function acquireProject(t, criterion) {
  const catalog = await openCatalogProfile("base");
  const createProject = await loadCreateProject(
    t,
    criterion,
    () => assert.equal(catalog.version, "2.1.24"),
    () => assert.equal(catalog.version, "0"),
  );
  return {
    project: unwrapOk(createProject({ version: catalog.version })),
    version: catalog.version,
    createProject,
  };
}

function buildPt01ThroughR7(project, version) {
  bindApply(project, "buildPt01ThroughR7");
  const content = buildContentS1Only({
    id: randomUUID(),
    name: "PT01",
    version,
  });
  let r = openContent(project, content).scope;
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
  const snapshotR7 = unwrapOk(project.snapshot(savedR7));
  assertReadWhole(project, savedR7, "s1", "configuration", "AB", 7);
  assert.equal(snapshotR7.projectRevision, 7);

  const mId = newOperationId();
  const mChange = textPatch("s1", "configuration", 7, [replaceEdit(1, 2, "C")]);
  return { r, savedR7, snapshotR7, mId, mChange, content };
}

test("PT-00", async (t) => {
  const { project, version } = await acquireProject(t, "PT-00");
  const content = buildContentS1Only({
    id: randomUUID(),
    name: "PT00",
    version,
    configuration: "AB",
  });
  const { scope: r } = openContent(project, content);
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
  const { r, savedR7, snapshotR7, mId, mChange } = buildPt01ThroughR7(project, version);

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
  const r8 = readRFromApplyResult(mResult);
  assertS1Observation(project, r8, "AC", 8);
  assert.deepEqual(snapshotR7.documents, [
    { sectionId: "s1", kind: "configuration", documentRevision: 7 },
    { sectionId: "s1", kind: "events", documentRevision: 0 },
  ]);
  assertSnapshotSectionConfiguration(snapshotR7, "s1", "AB");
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
  assertFault(project.snapshot(savedR7), "stale");
});

test("PT-02", async (t) => {
  const { project, version } = await acquireProject(t, "PT-02");
  bindApply(project, "PT-02");
  const { r, mId, mChange } = buildPt01ThroughR7(project, version);
  const mFirst = applyOk(project, r, mId, mChange);
  assertApplySuccess(mFirst, {
    scopeOrR: r,
    operationId: mId,
    previous: 7,
    projectRevision: 8,
    applied: mChange,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 8 },
    ],
  });
  const r8 = readRFromApplyResult(mFirst);
  assertS1Observation(project, r8, "AC", 8);

  const repeated = applyOk(project, r8, mId, reorderChangeKeys(mChange));
  assertApplySuccess(repeated, {
    scopeOrR: r8,
    operationId: mId,
    previous: 7,
    projectRevision: 8,
    applied: mChange,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 8 },
    ],
  });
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

  const staleSession = applyScope(scopeR);
  const reopened = openContent(project, content);
  assert.equal(reopened.scope.projectRevision, 0);
  assertS1Observation(project, reopened.scope, "", 0);

  applyExpectFault(project, scopeR, mId, mChange, "stale");
  assertFault(
    project.apply({ ...staleSession, operationId: mId, change: mChange }),
    "stale",
  );

  assertFault(
    project.apply({
      projectId: randomUUID(),
      sessionId: reopened.scope.sessionId,
      operationId: newOperationId(),
      change: mChange,
    }),
    "stale",
  );
  assertS1Observation(project, reopened.scope, "", 0);
});

test("PT-04", async (t) => {
  const { project, version } = await acquireProject(t, "PT-04");
  bindApply(project, "PT-04");
  const content = buildContentS1S2({
    id: randomUUID(),
    name: "PT04",
    version,
  });
  let r = openContent(project, content).scope;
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
    assertReadWhole(project, r, "s1", "configuration", step.text, step.nextR);
    assertReadWhole(project, r, "s1", "events", "", 0);
    assertReadWhole(project, r, "s2", "configuration", "", 0);
    assertReadWhole(project, r, "s2", "events", "", 0);
    const snap = unwrapOk(project.snapshot(r));
    assertSnapshotDocuments(snap, [
      { sectionId: "s1", kind: "configuration", documentRevision: step.nextR },
      { sectionId: "s1", kind: "events", documentRevision: 0 },
      { sectionId: "s2", kind: "configuration", documentRevision: 0 },
      { sectionId: "s2", kind: "events", documentRevision: 0 },
    ]);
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
  assertReadWhole(project, scopeR, "s1", "configuration", "AB", 7);
  assertReadWhole(project, scopeR, "s1", "events", "main(", 1);
  assertReadWhole(project, scopeR, "s2", "configuration", "", 0);
  assertReadWhole(project, scopeR, "s2", "events", "", 0);
  assertSnapshotDocuments(unwrapOk(project.snapshot(scopeR)), [
    { sectionId: "s1", kind: "configuration", documentRevision: 7 },
    { sectionId: "s1", kind: "events", documentRevision: 1 },
    { sectionId: "s2", kind: "configuration", documentRevision: 0 },
    { sectionId: "s2", kind: "events", documentRevision: 0 },
  ]);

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
  assertReadWhole(project, scopeR, "s1", "configuration", "AB", 7);
  assertReadWhole(project, scopeR, "s1", "events", "main(", 1);
  assertReadWhole(project, scopeR, "s2", "configuration", "X", 1);
  assertReadWhole(project, scopeR, "s2", "events", "", 0);
  assertSnapshotDocuments(unwrapOk(project.snapshot(scopeR)), [
    { sectionId: "s1", kind: "configuration", documentRevision: 7 },
    { sectionId: "s1", kind: "events", documentRevision: 1 },
    { sectionId: "s2", kind: "configuration", documentRevision: 1 },
    { sectionId: "s2", kind: "events", documentRevision: 0 },
  ]);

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

  assertReadWhole(project, scopeR, "s1", "configuration", "AC", 8);
  assertReadWhole(project, scopeR, "s1", "events", "main(", 1);
  assertReadWhole(project, scopeR, "s2", "configuration", "X", 1);
  assertReadWhole(project, scopeR, "s2", "events", "", 0);

  const snap = unwrapOk(project.snapshot(scopeR));
  assertSnapshotDocuments(snap, [
    { sectionId: "s1", kind: "configuration", documentRevision: 8 },
    { sectionId: "s1", kind: "events", documentRevision: 1 },
    { sectionId: "s2", kind: "configuration", documentRevision: 1 },
    { sectionId: "s2", kind: "events", documentRevision: 0 },
  ]);

  applyExpectFault(
    project,
    scopeR,
    newOperationId(),
    textPatch("s1", "events", 0, [replaceEdit(0, 0, "Y")]),
    "base-mismatch",
  );
  assertReadWhole(project, scopeR, "s1", "configuration", "AC", 8);
  assertReadWhole(project, scopeR, "s1", "events", "main(", 1);
  assertReadWhole(project, scopeR, "s2", "configuration", "X", 1);
  assertReadWhole(project, scopeR, "s2", "events", "", 0);
  assertSnapshotDocuments(unwrapOk(project.snapshot(scopeR)), [
    { sectionId: "s1", kind: "configuration", documentRevision: 8 },
    { sectionId: "s1", kind: "events", documentRevision: 1 },
    { sectionId: "s2", kind: "configuration", documentRevision: 1 },
    { sectionId: "s2", kind: "events", documentRevision: 0 },
  ]);
});

test("PT-05", async (t) => {
  const { project, version } = await acquireProject(t, "PT-05");
  bindApply(project, "PT-05");
  const content = buildContentS1Only({
    id: randomUUID(),
    name: "PT05",
    version,
    configuration: "abcdef",
  });
  let r = openContent(project, content).scope;
  const change = textPatch("s1", "configuration", 0, [
    replaceEdit(0, 1, "XY"),
    replaceEdit(1, 3, ""),
    replaceEdit(4, 4, "Z"),
    replaceEdit(6, 6, "!"),
  ]);
  const opId = newOperationId();
  const result = applyOk(project, r, opId, change);
  assertApplySuccess(result, {
    scopeOrR: r,
    operationId: opId,
    previous: 0,
    projectRevision: 1,
    applied: change,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 1 },
    ],
  });
  r = readRFromApplyResult(result);
  assertS1Observation(project, r, "XYdZef!", 1);
  assert.deepEqual(result.applied.patch.edits, change.patch.edits);
});

test("PT-06", async (t) => {
  const { project, version } = await acquireProject(t, "PT-06");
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
  assertS1Observation(project, scope7, "AB", 7);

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

  const openAbcd = openContent(
    project,
    buildContentS1Only({
      id: randomUUID(),
      name: "PT06",
      version,
      configuration: "abcd",
    }),
  );

  const variants = [
    ["overlap-a", textPatch("s1", "configuration", 0, [replaceEdit(0, 2, "X"), replaceEdit(1, 3, "X")])],
    ["overlap-b", textPatch("s1", "configuration", 0, [replaceEdit(2, 3, "X"), replaceEdit(0, 1, "X")])],
    ["touching", textPatch("s1", "configuration", 0, [replaceEdit(1, 1, "X"), replaceEdit(1, 2, "X")])],
  ];

  await runVariants(t, variants, async (_name, badChange) => {
    applyExpectFault(
      project,
      openAbcd.scope,
      newOperationId(),
      badChange,
      "invalid-input",
    );
    assertS1Observation(project, openAbcd.scope, "abcd", 0);
  });

  const allowedAbcd = textPatch("s1", "configuration", 0, [replaceEdit(0, 1, "X")]);
  const fixAbcdId = newOperationId();
  const fixAbcd = applyOk(project, openAbcd.scope, fixAbcdId, allowedAbcd);
  assertApplySuccess(fixAbcd, {
    scopeOrR: openAbcd.scope,
    operationId: fixAbcdId,
    previous: 0,
    projectRevision: 1,
    applied: allowedAbcd,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 1 },
    ],
  });
  const rAbcd = readRFromApplyResult(fixAbcd);
  assertS1Observation(project, rAbcd, "Xbcd", 1);
});

test("PT-07", async (t) => {
  const { project, version } = await acquireProject(t, "PT-07");
  bindApply(project, "PT-07");
  const emoji = S9_CONFIGURATION;
  assert.equal(emoji.length, 4);
  const { scope: r } = openContent(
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
  const goodResult = applyOk(project, r, goodId, good);
  assertApplySuccess(goodResult, {
    scopeOrR: r,
    operationId: goodId,
    previous: 0,
    projectRevision: 1,
    applied: good,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 1 },
    ],
  });
  assertS1Observation(project, readRFromApplyResult(goodResult), "ACB", 1);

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

  await runVariants(t, invalidSpans, async (_name, edits) => {
    const fresh = openContent(
      project,
      buildContentS1Only({
        id: randomUUID(),
        name: "PT07-invalid",
        version,
        configuration: emoji,
      }),
    );
    applyExpectFault(
      project,
      fresh.scope,
      newOperationId(),
      textPatch("s1", "configuration", 0, edits),
      "invalid-input",
    );
    assertS1Observation(project, fresh.scope, emoji, 0);
  });
});

test("PT-08", async (t) => {
  const { project, version } = await acquireProject(t, "PT-08");
  bindApply(project, "PT-08");
  const ab = openContent(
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
  assertS1Observation(project, r, "", 1);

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

  const freshAb = openContent(
    project,
    buildContentS1Only({
      id: randomUUID(),
      name: "PT08-idempotent",
      version,
      configuration: "AB",
    }),
  );
  const noop = textPatch("s1", "configuration", 0, [
    replaceEdit(0, 1, "AB"),
    replaceEdit(1, 2, ""),
  ]);
  const noopId = newOperationId();
  const noopResult = applyOk(project, freshAb.scope, noopId, noop);
  assertApplySuccess(noopResult, {
    scopeOrR: freshAb.scope,
    operationId: noopId,
    previous: 0,
    projectRevision: 0,
    changed: false,
    applied: noop,
    documents: [],
  });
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
  bindApply(project, "PT-09");
  const { scope: r } = openContent(
    project,
    buildContentS1Only({ id: randomUUID(), name: "PT09", version, configuration: "AB" }),
  );

  const valid = textPatch("s1", "configuration", 0, [replaceEdit(0, 1, "X")]);

  const notReadyProject = unwrapOk(createProject({ version }));
  bindApply(notReadyProject, "PT-09-not-ready");
  applyExpectFault(notReadyProject, r, newOperationId(), valid, "not-ready");

  const separateCases = [
    ["unknown-id-s99", textPatch("s99", "configuration", 0, [replaceEdit(0, 0, "X")]), "unknown-id"],
    ["base-max-safe", textPatch("s1", "configuration", Number.MAX_SAFE_INTEGER, [replaceEdit(0, 0, "X")]), "base-mismatch"],
  ];

  await runVariants(t, separateCases, async (_name, change, code) => {
    applyExpectFault(project, r, newOperationId(), change, code);
    assertPt09Baseline(project, r);
  });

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

  const nullType = freshApplyBody();
  nullType.change = { type: null, patch: valid.patch };
  corruptCases.push(["null-change-type", nullType]);

  const missingSection = freshApplyBody();
  const { sectionId: _s, ...patchNoSection } = valid.patch;
  missingSection.change = { type: "text", patch: patchNoSection };
  corruptCases.push(["missing-patch-sectionId", missingSection]);

  const extraPatch = freshApplyBody();
  extraPatch.change = textPatch("s1", "configuration", 0, valid.patch.edits);
  extraPatch.change.patch.extra = 1;
  corruptCases.push(["extra-patch-field", extraPatch]);

  corruptCases.push([
    "bad-patch-kind",
    freshApplyBody(textPatch("s1", "grammar", 0, valid.patch.edits)),
  ]);

  const missingFrom = freshApplyBody();
  missingFrom.change = textPatch("s1", "configuration", 0, [{ to: 1, insert: "X" }]);
  corruptCases.push(["missing-edit-from", missingFrom]);

  const extraEdit = freshApplyBody();
  extraEdit.change = textPatch("s1", "configuration", 0, [
    { from: 0, to: 1, insert: "X", meta: 1 },
  ]);
  corruptCases.push(["extra-edit-field", extraEdit]);

  const badUuid = freshApplyBody();
  badUuid.operationId = "not-a-uuid";
  corruptCases.push(["bad-operationId", badUuid]);

  corruptCases.push([
    "null-insert",
    freshApplyBody(
      textPatch("s1", "configuration", 0, [{ from: 0, to: 0, insert: null }]),
    ),
  ]);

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

  await runVariants(t, corruptCases, async (_name, body) => {
    assertFault(project.apply(body), "invalid-input");
    assertPt09Baseline(project, r);
  });
});

test("PT-10", async (t) => {
  const { project, version } = await acquireProject(t, "PT-10");
  bindApply(project, "PT-10");
  const { r, mId, mChange } = buildPt01ThroughR7(project, version);

  const savedM = structuredClone(mChange);
  const first = applyOk(project, r, mId, mChange);
  assertApplySuccess(first, {
    scopeOrR: r,
    operationId: mId,
    previous: 7,
    projectRevision: 8,
    applied: savedM,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 8 },
    ],
  });
  const r8 = readRFromApplyResult(first);
  assertS1Observation(project, r8, "AC", 8);

  mChange.patch.edits[0].insert = "Z";

  try {
    first.applied.patch.edits[0].insert = "Z";
  } catch (error) {
    assert.ok(error instanceof TypeError);
  }
  try {
    if (first.documents.length > 0) {
      first.documents[0].documentRevision = 99;
    }
  } catch (error) {
    assert.ok(error instanceof TypeError);
  }

  const replay = applyOk(project, r8, mId, savedM);
  assertApplySuccess(replay, {
    scopeOrR: r8,
    operationId: mId,
    previous: 7,
    projectRevision: 8,
    changed: true,
    applied: savedM,
    documents: [
      { sectionId: "s1", kind: "configuration", documentRevision: 8 },
    ],
  });
  assertS1Observation(project, r8, "AC", 8);
});

test("PT-11", async (t) => {
  const { project, version } = await acquireProject(t, "PT-11");
  bindApply(project, "PT-11");
  const { r } = buildPt01ThroughR7(project, version);

  const bad = textPatch("s1", "configuration", 7, [replaceEdit(1, 3, "C")]);
  const badId = newOperationId();
  const badFirst = project.apply({ ...applyScope(r), operationId: badId, change: bad });
  assertFault(badFirst, "invalid-input");
  const badSecond = project.apply({ ...applyScope(r), operationId: badId, change: bad });
  assertFault(badSecond, "invalid-input");
  assert.deepEqual(badFirst, badSecond);
  assertS1Observation(project, r, "AB", 7);

  assert.throws(() => {
    const live = assertReadWhole(project, r, "s1", "configuration", "AB", 7);
    assert.equal(live.text, "AC");
    assert.equal(live.documentRevision, 8);
  }, { code: "ERR_ASSERTION" });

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
  assertS1Observation(project, r8, "AC", 8);
});

function assertPt12WarmObservation(project, r, s500Configuration, s500ConfigurationRev) {
  assertReadWhole(project, r, "s500", "configuration", s500Configuration, s500ConfigurationRev);
  assertReadWhole(project, r, "s500", "events", "", 0);
  const snap = unwrapOk(project.snapshot(r));
  assert.equal(snap.projectRevision, r.projectRevision);
  assert.equal(snap.documents.length, 2000);
  for (const doc of snap.documents) {
    if (doc.sectionId === "s500" && doc.kind === "configuration") {
      assert.equal(doc.documentRevision, s500ConfigurationRev);
    } else {
      assert.equal(doc.documentRevision, 0);
    }
  }
  for (let index = 1; index <= 1000; index += 1) {
    const section = snap.content.tree[index - 1];
    assert.equal(section.id, `s${index}`);
    if (index === 500) {
      assert.equal(section.configuration, s500Configuration);
      assert.equal(section.events, "");
    } else {
      assert.equal(section.configuration, "AB");
      assert.equal(section.events, "");
    }
  }
}

function warmPt12Scope(project, version) {
  const content = buildThousandSectionContent({
    id: randomUUID(),
    name: "PT12",
    version,
  });
  let r = openContent(project, content).scope;
  const warmupZ = textPatch("s500", "configuration", 0, [replaceEdit(1, 2, "Z")]);
  const w1Id = newOperationId();
  const w1 = applyOk(project, r, w1Id, warmupZ);
  assertApplySuccess(w1, {
    scopeOrR: r,
    operationId: w1Id,
    previous: 0,
    projectRevision: 1,
    applied: warmupZ,
    documents: [
      { sectionId: "s500", kind: "configuration", documentRevision: 1 },
    ],
  });
  r = readRFromApplyResult(w1);
  assertPt12WarmObservation(project, r, "AZ", 1);

  const warmupB = textPatch("s500", "configuration", 1, [replaceEdit(1, 2, "B")]);
  const w2Id = newOperationId();
  const w2 = applyOk(project, r, w2Id, warmupB);
  assertApplySuccess(w2, {
    scopeOrR: r,
    operationId: w2Id,
    previous: 1,
    projectRevision: 2,
    applied: warmupB,
    documents: [
      { sectionId: "s500", kind: "configuration", documentRevision: 2 },
    ],
  });
  r = readRFromApplyResult(w2);
  assertPt12WarmObservation(project, r, "AB", 2);
  return r;
}

function assertPt12Effect(project, afterR) {
  assertReadWhole(project, afterR, "s500", "configuration", "AC", 3);
  assertReadWhole(project, afterR, "s500", "events", "", 0);
  for (let index = 1; index <= 1000; index += 1) {
    if (index === 500) {
      continue;
    }
    assertReadWhole(project, afterR, `s${index}`, "configuration", "AB", 0);
    assertReadWhole(project, afterR, `s${index}`, "events", "", 0);
  }
  const snap = unwrapOk(project.snapshot(afterR));
  assert.equal(snap.projectRevision, 3);
  assert.equal(snap.documents.length, 2000);
  for (const doc of snap.documents) {
    if (doc.sectionId === "s500" && doc.kind === "configuration") {
      assert.equal(doc.documentRevision, 3);
    } else if (doc.sectionId === "s500" && doc.kind === "events") {
      assert.equal(doc.documentRevision, 0);
    } else {
      assert.equal(doc.documentRevision, 0);
    }
  }
}

test("PT-12", async (t) => {
  installPt12BudgetProbe();
  t.after(() => uninstallPt12BudgetProbe());

  const { project, version } = await acquireProject(t, "PT-12");
  bindApply(project, "PT-12");

  const measuredChange = textPatch("s500", "configuration", 2, [replaceEdit(1, 2, "C")]);
  const observer = createPt12Observer(project);

  await runVariants(
    t,
    [
      ["без наблюдателя", false],
      ["с наблюдателем", true],
    ],
    async (variantName, withObserver) => {
      const replayR = warmPt12Scope(project, version);
      const measuredId = newOperationId();

      const applyResult = withObserver
        ? observer.measureApply(replayR, measuredId, measuredChange)
        : project.apply({
          ...applyScope(replayR),
          operationId: measuredId,
          change: measuredChange,
        });
      const result = unwrapOk(applyResult);
      assertApplySuccess(result, {
        scopeOrR: replayR,
        operationId: measuredId,
        previous: 2,
        projectRevision: 3,
        applied: measuredChange,
        documents: [
          { sectionId: "s500", kind: "configuration", documentRevision: 3 },
        ],
      });
      const afterR = readRFromApplyResult(result);

      if (withObserver) {
        assertPt12BudgetZero(observer.readCounts(), variantName);
      }

      assertPt12Effect(project, afterR);

      observer.runPositiveControl(afterR);

      const extraTraversal = observer.runExtraTraversalProbe(afterR);
      assertPt12BudgetExceeded(extraTraversal, `${variantName}: +1 обход`, 1, 0);

      const extraCopy = observer.runExtraCopyProbe(afterR);
      assertPt12BudgetExceeded(extraCopy, `${variantName}: +1 копия`, 1, 1);
    },
  );
});