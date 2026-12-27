import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  ARCHIVE_NAME,
  DEMO_NAME_A,
  DEMO_NAME_PROJECT_RENAME,
  MAIN_CONFIGURATION,
  MAIN_EVENTS,
  S9_TEXT_CONFIGURATION_B,
  S9_TEXT_EVENTS_B,
  WAREHOUSE_NAME,
  literalCorruptionControls,
  buildContentBaseA,
  DOCUMENT_PAIRS_PR01_R2,
  DOCUMENT_PAIRS_PR01_R3,
  DOCUMENT_PAIRS_PR02_R3,
  DOCUMENT_PAIRS_PR02_R4,
  DOCUMENT_PAIRS_PR02_R5,
  DOCUMENT_PAIRS_PR03_F2_INDEX_0,
  DOCUMENT_PAIRS_PR03_F2_INDEX_2,
  DOCUMENT_PAIRS_PR03_MIRROR_R1,
  DOCUMENT_PAIRS_PR04_AFTER_F6_REMOVE,
  DOCUMENT_PAIRS_PR04_AFTER_SUB,
  DOCUMENT_PAIRS_PR04_BIG_EAST,
  DOCUMENT_PAIRS_PR04_BIG_OPEN,
  DOCUMENT_PAIRS_PR09_AFTER_S9,
  DOCUMENT_PAIRS_PR09_AFTER_F6,
  DOCUMENT_PAIRS_PR09_AFTER_F2,
  DOCUMENT_PAIRS_PR09_AFTER_S4,
  DOCUMENT_PAIRS_PR14_OPEN_R0,
  DOCUMENT_PAIRS_PR14_ORDER_BROKEN,
  F2_CHILDREN_PR04_BIG,
  ROOT_CHILDREN_PR04_BIG_EAST,
  ROOT_CHILDREN_PR14_R3,
  DOCUMENT_PAIRS_PR05_MOVE1,
  DOCUMENT_PAIRS_PR05_MOVE2,
  DOCUMENT_PAIRS_PR05_MOVE3,
  DOCUMENT_PAIRS_PR05_MOVE4,
  DOCUMENT_PAIRS_PR07_ROOT_S10,
  DOCUMENT_PAIRS_PR12_R3,
  DOCUMENT_PAIRS_PR12_R4,
  DOCUMENT_PAIRS_PR14_R3_B,
  F2_CHILDREN_PR12_R4,
  F2_CHILDREN_A,
  F2_CHILDREN_AFTER_PLACE_INDEX_0,
  F2_CHILDREN_AFTER_PLACE_INDEX_2,
  ROOT_CHILDREN_A,
  OBSERVE_A_R0,
  OBSERVE_B_R2,
  OBSERVE_PR01_R1,
  OBSERVE_PR01_R2,
  OBSERVE_PR01_R3,
  OBSERVE_PR02_R3,
  OBSERVE_PR02_R4,
  OBSERVE_PR02_R5,
  OBSERVE_PR03_MIRROR,
  OBSERVE_PR04_AFTER_S9,
  OBSERVE_PR04_AFTER_NORTH,
  OBSERVE_PR04_AFTER_F6,
  OBSERVE_PR04_AFTER_SUB,
  OBSERVE_PR04_BIG_OPEN,
  OBSERVE_PR04_BIG_EAST,
  OBSERVE_SOLO_MAIN,
  OBSERVE_SOLO_F1,
  OBSERVE_PR05_MOVE1,
  OBSERVE_PR05_MOVE2,
  OBSERVE_PR05_MOVE3,
  OBSERVE_PR05_MOVE4,
  observePr06,
  observePr07RenameS4,
  observePr07NewSection,
  OBSERVE_PR08_NESTED,
  OBSERVE_PR09_AFTER_S9,
  OBSERVE_PR09_AFTER_F6,
  OBSERVE_PR09_AFTER_F2,
  OBSERVE_PR09_AFTER_S4,
  OBSERVE_PR11_R1,
  OBSERVE_PR11_R2,
  OBSERVE_PR11_R3,
  OBSERVE_PR12_R3,
  OBSERVE_PR12_R4,
  OBSERVE_PR14_R3,
  OBSERVE_PR14_OPEN_R0,
  OBSERVE_PR14_EMPTY_EVENTS,
  OBSERVE_PR14_ORDER_BROKEN,
} from "../../fixtures/project/tree-expectations.mjs";
import {
  acquireTreeProject,
  applyStructuralFault,
  applyStructuralOk,
  assertAllReadsBaseA,
  assertAllReadsBaseB,
  assertAllowedStateUnchanged,
  assertChildrenOrder,
  assertFindSection,
  assertF2Children,
  assertFolderAt,
  assertPostStepObservation,
  assertRootChildren,
  assertSectionAt,
  assertStructuralApplySuccess,
  assertDocumentsLiteral,
  assertEmptySectionTexts,
  buildBaseBFromA,
  captureAllowedState,
  documentsAtB,
  documentsAtR0,
  observeBaseA,
  observeBaseB,
  assertObservedState,
  assertPr03PlacementOk,
  newOperationId,
  openBaseA,
  readRFromApplyResult,
  structuralCmd,
  unwrapOk,
} from "../../fixtures/project/tree-helpers.mjs";
import {
  assertFault,
  runVariants,
  scopeFromSnapshot,
} from "../../fixtures/project/document-helpers.mjs";
import {
  applyOk,
  readRFromApplyResult as readRFromTextApply,
  replaceEdit,
  textPatch,
} from "../../fixtures/project/text-helpers.mjs";

test("PR-00", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-00");
  const { scope } = openBaseA(project, { version });
  assertObservedState(project, scope, OBSERVE_A_R0);
  assertPostStepObservation(project, scope, {
    projectRevision: 0,
    documents: documentsAtR0(),
    rootIds: ["s1", "f2", "s4"],
    f2Ids: ["s9", "f6"],
    reads: "A",
    findChecks: [
      { name: "North", expected: { id: "s9", name: "North", parentId: "f2", scope: "global" } },
      { name: "Main", expected: { id: "s1", name: "Main", parentId: null, scope: "local" } },
    ],
  });

  const { r: rB } = buildBaseBFromA(project, scope);
  const remembered = captureAllowedState(project, rB);
  assertObservedState(project, rB, OBSERVE_B_R2);
  assertPostStepObservation(project, rB, {
    projectRevision: 2,
    documents: documentsAtB(),
    rootIds: ["s1", "f2", "s4"],
    f2Ids: ["s9", "f6"],
    reads: "B",
  });
  assert.equal(
    unwrapOk(project.read({ ...rB, sectionId: "s1", kind: "configuration", from: 0, to: MAIN_CONFIGURATION.length })).text,
    MAIN_CONFIGURATION,
  );
  assert.equal(
    unwrapOk(project.read({ ...rB, sectionId: "s1", kind: "events", from: 0, to: MAIN_EVENTS.length })).text,
    MAIN_EVENTS,
  );

  const controls = literalCorruptionControls();
  const reordered = structuredClone(remembered);
  const tree = reordered.content.tree;
  tree.sort((a, b) => controls.rootReordered.indexOf(a.id) - controls.rootReordered.indexOf(b.id));
  assert.throws(
    () => assert.deepEqual(tree.map((n) => n.id), ["s1", "f2", "s4"]),
    { code: "ERR_ASSERTION" },
  );

  const lostEvents = structuredClone(remembered);
  lostEvents.content.tree[1].children[0].events = controls.s9EventsMissing;
  assert.notEqual(
    lostEvents.content.tree[1].children[0].events,
    S9_TEXT_EVENTS_B,
  );

  const scopeSwap = structuredClone(remembered);
  scopeSwap.content.tree[1].children[0].scope = controls.s9ScopeLocal;
  assert.throws(
    () => assert.equal(scopeSwap.content.tree[1].children[0].scope, "global"),
    { code: "ERR_ASSERTION" },
  );

  const copyTamper = structuredClone(remembered);
  copyTamper.content.tree[1].children[0].scope = "local";
  const northCopy = copyTamper.content.tree[1].children[0];
  assert.throws(
    () => {
      assert.equal(northCopy.scope, "global");
      assert.equal(northCopy.events, S9_TEXT_EVENTS_B);
    },
    { code: "ERR_ASSERTION" },
  );

  t.diagnostic("PR-00: база B через 0002; контрпример перестановки, потери events и local-копии");
});

test("PR-01", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-01");
  const { scope: r0 } = openBaseA(project, { version });
  let r = r0;
  let remembered = captureAllowedState(project, r);

  const op1 = newOperationId();
  const c1 = structuralCmd("createFolder", r.projectRevision, { name: " Полка ", parentId: null });
  const res1 = applyStructuralOk(project, r, op1, c1);
  assertStructuralApplySuccess(res1, {
    scopeOrR: r,
    operationId: op1,
    previous: 0,
    projectRevision: 1,
    applied: { ...c1, index: 3, name: " Полка " },
    documents: [],
    nodeId: "f7",
  });
  r = readRFromApplyResult(res1);
  assertObservedState(project, r, OBSERVE_PR01_R1);
  observeBaseA(project, r, { projectRevision: 1, rootIds: ["s1", "f2", "s4", "f7"] });
  assertFolderAt(project, r, { id: "f7", name: " Полка ", parentId: null, childCount: 0 });
  remembered = captureAllowedState(project, r);

  const op2 = newOperationId();
  const c2 = structuralCmd("createSection", r.projectRevision, { name: "East", parentId: "f7" });
  const res2 = applyStructuralOk(project, r, op2, c2);
  const expectedRes2 = {
    scopeOrR: r,
    operationId: op2,
    previous: 1,
    projectRevision: 2,
    applied: { ...c2, index: 0, scope: "local" },
    documents: [
      { sectionId: "s10", kind: "configuration", documentRevision: 0 },
      { sectionId: "s10", kind: "events", documentRevision: 0 },
    ],
    nodeId: "s10",
  };
  assertStructuralApplySuccess(res2, expectedRes2);
  const withInternalIndex = structuredClone(res2);
  withInternalIndex.documents[0].internalIndex = 0;
  assert.throws(
    () => assertStructuralApplySuccess(withInternalIndex, expectedRes2),
    { code: "ERR_ASSERTION" },
  );
  r = readRFromApplyResult(res2);
  assertObservedState(project, r, OBSERVE_PR01_R2);
  assertPostStepObservation(project, r, {
    projectRevision: 2,
    documents: DOCUMENT_PAIRS_PR01_R2,
    rootIds: ["s1", "f2", "s4", "f7"],
    reads: "A",
  });
  assertChildrenOrder(project, r, "f7", ["s10"]);
  assertFolderAt(project, r, { id: "f7", name: " Полка ", parentId: null, childCount: 1 });
  assertSectionAt(project, r, "f7", { id: "s10", name: "East", scope: "local" });
  assertEmptySectionTexts(project, r, "s10");
  remembered = captureAllowedState(project, r);

  const op3 = newOperationId();
  const c3 = structuralCmd("createSection", r.projectRevision, {
    name: "South",
    parentId: "f7",
    index: 0,
    scope: "global",
  });
  const res3 = applyStructuralOk(project, r, op3, c3);
  assertStructuralApplySuccess(res3, {
    scopeOrR: r,
    operationId: op3,
    previous: 2,
    projectRevision: 3,
    applied: { ...c3, index: 0, scope: "global" },
    documents: [
      { sectionId: "s11", kind: "configuration", documentRevision: 0 },
      { sectionId: "s11", kind: "events", documentRevision: 0 },
    ],
    nodeId: "s11",
  });
  r = readRFromApplyResult(res3);
  assertObservedState(project, r, OBSERVE_PR01_R3);
  assertChildrenOrder(project, r, "f7", ["s11", "s10"]);
  assertSectionAt(project, r, "f7", { id: "s11", name: "South", scope: "global" });
  assertEmptySectionTexts(project, r, "s11");
  assertPostStepObservation(project, r, {
    projectRevision: 3,
    documents: DOCUMENT_PAIRS_PR01_R3,
    rootIds: ["s1", "f2", "s4", "f7"],
    f2Ids: ["s9", "f6"],
    reads: "A",
  });
  assertEmptySectionTexts(project, r, "s10");
});

test("PR-02", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-02");
  const { scope } = openBaseA(project, { version });
  const { r: r2 } = buildBaseBFromA(project, scope);

  const op1 = newOperationId();
  const c1 = structuralCmd("copySection", r2.projectRevision, {
    id: "s9",
    name: "NorthCopy",
    parentId: null,
    index: 1,
  });
  const res1 = applyStructuralOk(project, r2, op1, c1);
  const r = readRFromApplyResult(res1);
  assertStructuralApplySuccess(res1, {
    scopeOrR: r2,
    operationId: op1,
    previous: 2,
    projectRevision: 3,
    applied: { ...c1, index: 1 },
    documents: [
      { sectionId: "s10", kind: "configuration", documentRevision: 0 },
      { sectionId: "s10", kind: "events", documentRevision: 0 },
    ],
    nodeId: "s10",
  });
  assertObservedState(project, r, OBSERVE_PR02_R3);
  assertRootChildren(project, r, ["s1", "s10", "f2", "s4"]);
  assertF2Children(project, r, ["s9", "f6"]);
  assertFindSection(project, r, "NorthCopy", { id: "s10", name: "NorthCopy", parentId: null, scope: "global" });
  assertReadsSection(project, r, "s10", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 0, 0);
  assertDocumentsLiteral(project, r, DOCUMENT_PAIRS_PR02_R3);
  assertAllReadsBaseB(project, r);

  const op2 = newOperationId();
  const c2 = textPatch("s9", "configuration", 1, [replaceEdit(0, S9_TEXT_CONFIGURATION_B.length, "X")]);
  const res2 = applyOk(project, r, op2, c2);
  const r4 = readRFromTextApply(res2);
  assert.equal(r4.projectRevision, 4);
  assertObservedState(project, r4, OBSERVE_PR02_R4);
  assertReadsSection(project, r4, "s9", "X", S9_TEXT_EVENTS_B, 2, 1);
  assertDocumentsLiteral(project, r4, DOCUMENT_PAIRS_PR02_R4);
  assertReadsSection(project, r4, "s10", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 0, 0);
  assert.equal(
    unwrapOk(project.read({ ...r4, sectionId: "s1", kind: "configuration", from: 0, to: MAIN_CONFIGURATION.length })).text,
    MAIN_CONFIGURATION,
  );
  assert.equal(
    unwrapOk(project.read({ ...r4, sectionId: "s1", kind: "events", from: 0, to: MAIN_EVENTS.length })).text,
    MAIN_EVENTS,
  );

  const op3 = newOperationId();
  const c3 = textPatch("s10", "events", 0, [replaceEdit(0, S9_TEXT_EVENTS_B.length, "Y")]);
  const res3 = applyOk(project, r4, op3, c3);
  const r5 = readRFromTextApply(res3);
  assert.equal(r5.projectRevision, 5);
  assertObservedState(project, r5, OBSERVE_PR02_R5);
  assertReadsSection(project, r5, "s10", S9_TEXT_CONFIGURATION_B, "Y", 0, 1);
  assertDocumentsLiteral(project, r5, DOCUMENT_PAIRS_PR02_R5);
  assert.equal(
    unwrapOk(project.read({ ...r5, sectionId: "s1", kind: "configuration", from: 0, to: MAIN_CONFIGURATION.length })).text,
    MAIN_CONFIGURATION,
  );
  assert.equal(
    unwrapOk(project.read({ ...r5, sectionId: "s1", kind: "events", from: 0, to: MAIN_EVENTS.length })).text,
    MAIN_EVENTS,
  );
});

test("PR-03", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-03");
  const { scope: r0 } = openBaseA(project, { version });

  const opMirror = newOperationId();
  const mirrorCmd = structuralCmd("copySection", r0.projectRevision, {
    id: "s1",
    name: "Mirror",
    parentId: "f2",
  });
  const mirrorRes = applyStructuralOk(project, r0, opMirror, mirrorCmd);
  let r = readRFromApplyResult(mirrorRes);
  assertStructuralApplySuccess(mirrorRes, {
    scopeOrR: r0,
    operationId: opMirror,
    previous: 0,
    projectRevision: 1,
    applied: { ...mirrorCmd, index: 2 },
    nodeId: "s10",
    documents: [
      { sectionId: "s10", kind: "configuration", documentRevision: 0 },
      { sectionId: "s10", kind: "events", documentRevision: 0 },
    ],
  });
  assertObservedState(project, r, OBSERVE_PR03_MIRROR);
  assertRootChildren(project, r, ROOT_CHILDREN_A);
  assertF2Children(project, r, ["s9", "f6", "s10"]);
  assertSectionAt(project, r, "f2", { id: "s10", name: "Mirror", scope: "local" });
  assertReadsSection(project, r, "s10", MAIN_CONFIGURATION, MAIN_EVENTS, 0, 0);
  assertFindSection(project, r, "North", { id: "s9", name: "North", parentId: "f2", scope: "global" });
  assertDocumentsLiteral(project, r, DOCUMENT_PAIRS_PR03_MIRROR_R1);
  assertAllReadsBaseA(project, r);
  assertReadsSection(project, r, "s10", MAIN_CONFIGURATION, MAIN_EVENTS, 0, 0);

  const indexValues = [0, 2, 3, -1, 1.5, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 1, "0"];
  const validIndexes = new Set([0, 2]);
  const commandTypes = ["createFolder", "createSection", "copySection"];

  for (const type of commandTypes) {
    const expectedFreeId = type === "createFolder" ? "f7" : "s10";
    for (const index of indexValues) {
      const fresh = openBaseA(project, { version: randomUUID() });
      const remembered = captureAllowedState(project, fresh.scope);
      const cmd = buildPr03PlacementCmd(type, index);
      if (validIndexes.has(index)) {
        const okRes = applyStructuralOk(project, fresh.scope, newOperationId(), cmd);
        assert.equal(okRes.nodeId, expectedFreeId);
        const rOk = readRFromApplyResult(okRes);
        assertPr03PlacementOk(project, rOk, {
          type,
          index,
          expectedFreeId,
          documents: pr03DocumentsFor(type, index),
          f2Ids: index === 0 ? F2_CHILDREN_AFTER_PLACE_INDEX_0[type] : F2_CHILDREN_AFTER_PLACE_INDEX_2[type],
        });
        t.diagnostic(`PR-03 ${type} index=${String(index)} OK ${expectedFreeId}`);
      } else {
        applyStructuralFault(project, fresh.scope, newOperationId(), cmd, "invalid-input");
        assertAllowedStateUnchanged(project, fresh.scope, remembered);
        const recovered = applyStructuralOk(
          project,
          fresh.scope,
          newOperationId(),
          buildPr03PlacementCmd(type, 0),
        );
        assert.equal(recovered.nodeId, expectedFreeId);
        const rRec = readRFromApplyResult(recovered);
        assertPr03PlacementOk(project, rRec, {
          type,
          index: 0,
          expectedFreeId,
          documents: pr03DocumentsFor(type, 0),
          f2Ids: F2_CHILDREN_AFTER_PLACE_INDEX_0[type],
        });
        t.diagnostic(`PR-03 ${type} index=${String(index)} reject+recover ${expectedFreeId}`);
      }
    }
  }
});

test("PR-04", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-04");
  const { scope: r0 } = openBaseA(project, { version });
  let r = r0;

  const op1 = newOperationId();
  const res1 = applyStructuralOk(project, r, op1, structuralCmd("remove", r.projectRevision, { id: "s9" }));
  r = readRFromApplyResult(res1);
  assertObservedState(project, r, OBSERVE_PR04_AFTER_S9);
  assertDocumentsLiteral(project, r, [
    { sectionId: "s1", kind: "configuration", documentRevision: 0 },
    { sectionId: "s1", kind: "events", documentRevision: 0 },
    { sectionId: "s4", kind: "configuration", documentRevision: 0 },
    { sectionId: "s4", kind: "events", documentRevision: 0 },
  ]);
  assertRootChildren(project, r, ROOT_CHILDREN_A);
  assertF2Children(project, r, ["f6"]);
  assertFolderAt(project, r, { id: "f6", name: ARCHIVE_NAME, parentId: "f2", childCount: 0 });
  assert.equal(unwrapOk(project.findSection({ ...r, name: "North" })), null);
  assertEqualMainConfiguration(project, r);
  assertEqualMainEvents(project, r);
  assertEmptySectionTexts(project, r, "s4");
  const rememberedAfterRemoveS9 = captureAllowedState(project, r);
  applyStructuralFault(
    project,
    r,
    newOperationId(),
    structuralCmd("remove", r.projectRevision, { id: "s9" }),
    "unknown-id",
  );
  assertAllowedStateUnchanged(project, r, rememberedAfterRemoveS9);

  const op2 = newOperationId();
  const res2 = applyStructuralOk(project, r, op2, structuralCmd("createSection", r.projectRevision, {
    name: "North",
    parentId: null,
  }));
  r = readRFromApplyResult(res2);
  assertObservedState(project, r, OBSERVE_PR04_AFTER_NORTH);
  assertFindSection(project, r, "North", { id: "s10", name: "North", parentId: null, scope: "local" });
  assertDocumentsLiteral(project, r, [
    { sectionId: "s1", kind: "configuration", documentRevision: 0 },
    { sectionId: "s1", kind: "events", documentRevision: 0 },
    { sectionId: "s4", kind: "configuration", documentRevision: 0 },
    { sectionId: "s4", kind: "events", documentRevision: 0 },
    { sectionId: "s10", kind: "configuration", documentRevision: 0 },
    { sectionId: "s10", kind: "events", documentRevision: 0 },
  ]);
  assertRootChildren(project, r, ["s1", "f2", "s4", "s10"]);
  assertF2Children(project, r, ["f6"]);
  assertEmptySectionTexts(project, r, "s10");
  const rememberedAfterNorth = captureAllowedState(project, r);
  assertFault(project.findSection({ ...r0, name: "North" }), "stale");
  assertAllowedStateUnchanged(project, r, rememberedAfterNorth);

  const op3 = newOperationId();
  applyStructuralFault(project, r0, op3, structuralCmd("remove", r0.projectRevision, { id: "s9" }), "base-mismatch");
  assertAllowedStateUnchanged(project, r, rememberedAfterNorth);

  const op4 = newOperationId();
  r = readRFromApplyResult(
    applyStructuralOk(project, r, op4, structuralCmd("remove", r.projectRevision, { id: "f6" })),
  );
  assertObservedState(project, r, OBSERVE_PR04_AFTER_F6);
  assertDocumentsLiteral(project, r, DOCUMENT_PAIRS_PR04_AFTER_F6_REMOVE);
  assertRootChildren(project, r, ["s1", "f2", "s4", "s10"]);
  assertF2Children(project, r, []);
  assert.equal(unwrapOk(project.children({ ...r, parentId: "f2", offset: 0, limit: 8 })).items.length, 0);
  assertEqualMainConfiguration(project, r);
  assertEqualMainEvents(project, r);
  assertEmptySectionTexts(project, r, "s4");
  assertEmptySectionTexts(project, r, "s10");
  const op5 = newOperationId();
  r = readRFromApplyResult(
    applyStructuralOk(project, r, op5, structuralCmd("createFolder", r.projectRevision, { name: "Sub", parentId: "f2" })),
  );
  assertObservedState(project, r, OBSERVE_PR04_AFTER_SUB);
  assertFindSection(project, r, ARCHIVE_NAME, null);
  assertF2Children(project, r, ["f7"]);
  assertFolderAt(project, r, { id: "f7", name: "Sub", parentId: "f2", childCount: 0 });
  assertDocumentsLiteral(project, r, DOCUMENT_PAIRS_PR04_AFTER_SUB);
  assertRootChildren(project, r, ["s1", "f2", "s4", "s10"]);
  assertEqualMainConfiguration(project, r);
  assertEqualMainEvents(project, r);
  assertEmptySectionTexts(project, r, "s4");
  assertEmptySectionTexts(project, r, "s10");

  const bigId = openBaseA(project, {
    version,
    id: randomUUID(),
  });
  bigId.content.tree[1].children[0].id = "s9007199254740992";
  const bigOpen = unwrapOk(project.open(bigId.content));
  const rBig = scopeFromSnapshot(bigOpen);
  assertObservedState(project, rBig, OBSERVE_PR04_BIG_OPEN);
  assertDocumentsLiteral(project, rBig, DOCUMENT_PAIRS_PR04_BIG_OPEN);
  assertRootChildren(project, rBig, ROOT_CHILDREN_A);
  assertF2Children(project, rBig, F2_CHILDREN_PR04_BIG);
  assert.equal(unwrapOk(project.children({ ...rBig, parentId: "f2", offset: 0, limit: 8 })).items.length, 2);
  const opEast = newOperationId();
  const eastRes = applyStructuralOk(
    project,
    rBig,
    opEast,
    structuralCmd("createSection", rBig.projectRevision, { name: "East", parentId: null }),
  );
  const rBigEast = readRFromApplyResult(eastRes);
  assertObservedState(project, rBigEast, OBSERVE_PR04_BIG_EAST);
  assert.equal(eastRes.nodeId, "s9007199254740993");
  assertFindSection(project, rBigEast, "East", { id: "s9007199254740993", name: "East", parentId: null, scope: "local" });
  assertDocumentsLiteral(project, rBigEast, DOCUMENT_PAIRS_PR04_BIG_EAST);
  assertRootChildren(project, rBigEast, ROOT_CHILDREN_PR04_BIG_EAST);
  assertF2Children(project, rBigEast, F2_CHILDREN_PR04_BIG);
  assertEmptySectionTexts(project, rBigEast, "s9007199254740993");
  assertEqualMainConfiguration(project, rBigEast);
  assertEqualMainEvents(project, rBigEast);
  assertReadsSection(project, rBigEast, "s9007199254740992", "", "", 0, 0);
  assertEmptySectionTexts(project, rBigEast, "s4");

  const { createProject, catalog } = await acquireTreeProject(t, "PR-04-solo");
  const solo = unwrapOk(createProject({ version: catalog.version }));
  const soloContent = buildContentBaseA({
    id: randomUUID(),
    name: DEMO_NAME_A,
    profile: "base",
    factorioVersion: version,
  });
  soloContent.tree = [soloContent.tree[0]];
  const soloScope = scopeFromSnapshot(unwrapOk(solo.open(soloContent)));
  assertObservedState(solo, soloScope, OBSERVE_SOLO_MAIN);
  const opFolder = newOperationId();
  const fRes = applyStructuralOk(
    solo,
    soloScope,
    opFolder,
    structuralCmd("createFolder", 0, { name: "First", parentId: null }),
  );
  const rSolo = readRFromApplyResult(fRes);
  assertObservedState(solo, rSolo, OBSERVE_SOLO_F1);
  assert.equal(fRes.nodeId, "f1");
  assertRootChildren(solo, rSolo, ["s1", "f1"]);
  assertFolderAt(solo, rSolo, { id: "f1", name: "First", parentId: null, childCount: 0 });
  assertDocumentsLiteral(solo, rSolo, [
    { sectionId: "s1", kind: "configuration", documentRevision: 0 },
    { sectionId: "s1", kind: "events", documentRevision: 0 },
  ]);
  assertEqualMainConfiguration(solo, rSolo);
  assertEqualMainEvents(solo, rSolo);

});

test("PR-05", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-05");
  const { scope } = openBaseA(project, { version });
  const { r: r2 } = buildBaseBFromA(project, scope);
  let r = r2;

  const sequences = [
    { cmd: structuralCmd("move", r.projectRevision, { id: "s1", parentId: null, index: 2 }), root: ["f2", "s4", "s1"] },
  ];
  r = readRFromApplyResult(applyStructuralOk(project, r, newOperationId(), sequences[0].cmd));
  assertObservedState(project, r, OBSERVE_PR05_MOVE1);
  observePr05Move(project, r, {
    rootIds: ["f2", "s4", "s1"],
    f2Ids: ["s9", "f6"],
    documents: DOCUMENT_PAIRS_PR05_MOVE1,
  });

  r = readRFromApplyResult(
    applyStructuralOk(project, r, newOperationId(), structuralCmd("move", r.projectRevision, { id: "s1", parentId: null, index: 0 })),
  );
  assertObservedState(project, r, OBSERVE_PR05_MOVE2);
  observePr05Move(project, r, {
    rootIds: ["s1", "f2", "s4"],
    f2Ids: ["s9", "f6"],
    documents: DOCUMENT_PAIRS_PR05_MOVE2,
  });

  r = readRFromApplyResult(
    applyStructuralOk(project, r, newOperationId(), structuralCmd("move", r.projectRevision, { id: "f2", parentId: null })),
  );
  assertObservedState(project, r, OBSERVE_PR05_MOVE3);
  observePr05Move(project, r, {
    rootIds: ["s1", "s4", "f2"],
    f2Ids: ["s9", "f6"],
    documents: DOCUMENT_PAIRS_PR05_MOVE3,
  });

  r = readRFromApplyResult(
    applyStructuralOk(project, r, newOperationId(), structuralCmd("move", r.projectRevision, { id: "s9", parentId: null, index: 1 })),
  );
  assertObservedState(project, r, OBSERVE_PR05_MOVE4);
  observePr05Move(project, r, {
    rootIds: ["s1", "s9", "s4", "f2"],
    f2Ids: ["f6"],
    documents: DOCUMENT_PAIRS_PR05_MOVE4,
  });

  const freshB = openBaseA(project, { version: randomUUID() });
  const { r: r2b } = buildBaseBFromA(project, freshB.scope);
  const remembered = captureAllowedState(project, r2b);
  applyStructuralFault(
    project,
    r2b,
    newOperationId(),
    structuralCmd("move", r2b.projectRevision, { id: "s1", parentId: null, index: 3 }),
    "invalid-input",
  );
  assertAllowedStateUnchanged(project, r2b, remembered);
});

test("PR-06", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-06");
  const { scope } = openBaseA(project, { version });
  const { r: r2 } = buildBaseBFromA(project, scope);
  const projectId = r2.projectId;
  const sessionId = r2.sessionId;
  let r = r2;
  assertObservedState(project, r2, observePr06({
    projectRevision: 2,
    projectName: DEMO_NAME_A,
    folderName: WAREHOUSE_NAME,
    northName: "North",
    northScope: "global",
  }));
  assertPr06Snapshot(project, r2, { projectRevision: 2, projectName: DEMO_NAME_A, folderName: WAREHOUSE_NAME, findNorth: true, northScope: "global" });

  r = readRFromApplyResult(
    applyStructuralOk(project, r, newOperationId(), structuralCmd("rename", r.projectRevision, { id: "f2", name: " Запас " })),
  );
  assertObservedState(project, r, observePr06({
    projectRevision: 3,
    projectName: DEMO_NAME_A,
    folderName: " Запас ",
    northName: "North",
    northScope: "global",
  }));
  assertPr06Snapshot(project, r, { projectRevision: 3, projectName: DEMO_NAME_A, folderName: " Запас ", findNorth: true, northScope: "global" });

  r = readRFromApplyResult(
    applyStructuralOk(project, r, newOperationId(), structuralCmd("rename", r.projectRevision, { id: "s9", name: "NORTH" })),
  );
  assertObservedState(project, r, observePr06({
    projectRevision: 4,
    projectName: DEMO_NAME_A,
    folderName: " Запас ",
    northName: "NORTH",
    northScope: "global",
  }));
  assertPr06Snapshot(project, r, { projectRevision: 4, projectName: DEMO_NAME_A, folderName: " Запас ", findNorth: false, findNorthName: "NORTH", northScope: "global" });

  r = readRFromApplyResult(
    applyStructuralOk(project, r, newOperationId(), structuralCmd("setScope", r.projectRevision, { id: "s9", scope: "local" })),
  );
  assertObservedState(project, r, observePr06({
    projectRevision: 5,
    projectName: DEMO_NAME_A,
    folderName: " Запас ",
    northName: "NORTH",
    northScope: "local",
  }));
  assertPr06Snapshot(project, r, { projectRevision: 5, projectName: DEMO_NAME_A, folderName: " Запас ", findNorth: false, findNorthName: "NORTH", northScope: "local" });

  r = readRFromApplyResult(
    applyStructuralOk(project, r, newOperationId(), structuralCmd("setScope", r.projectRevision, { id: "s9", scope: "global" })),
  );
  assertObservedState(project, r, observePr06({
    projectRevision: 6,
    projectName: DEMO_NAME_A,
    folderName: " Запас ",
    northName: "NORTH",
    northScope: "global",
  }));
  assertPr06Snapshot(project, r, { projectRevision: 6, projectName: DEMO_NAME_A, folderName: " Запас ", findNorth: false, findNorthName: "NORTH", northScope: "global" });

  r = readRFromApplyResult(
    applyStructuralOk(project, r, newOperationId(), structuralCmd("renameProject", r.projectRevision, { name: DEMO_NAME_PROJECT_RENAME })),
  );
  assertObservedState(project, r, observePr06({
    projectRevision: 7,
    projectName: DEMO_NAME_PROJECT_RENAME,
    folderName: " Запас ",
    northName: "NORTH",
    northScope: "global",
  }));
  assertPr06Snapshot(project, r, {
    projectRevision: 7,
    projectName: DEMO_NAME_PROJECT_RENAME,
    folderName: " Запас ",
    findNorth: false,
    findNorthName: "NORTH",
    northScope: "global",
  });
  assert.equal(r.projectId, projectId);
  assert.equal(r.sessionId, sessionId);
});

test("PR-07", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-07");

  const sectionCommands = [
    ["createSection", (name) => structuralCmd("createSection", 0, { name, parentId: null })],
    ["copySection", (name) => structuralCmd("copySection", 0, { id: "s4", name, parentId: null })],
    ["rename s4", (name) => structuralCmd("rename", 0, { id: "s4", name })],
  ];
  for (const [opLabel, buildCmd] of sectionCommands) {
    for (const [variant, name, code] of [
      ["North", "North", "duplicate-name"],
      ["NORTH", "NORTH", "duplicate-name"],
      ["a", "a", "invalid-name"],
      ["empty", "", "invalid-name"],
      ["121", `A${"1".repeat(120)}`, "invalid-name"],
    ]) {
      const fresh = openBaseA(project, { version: randomUUID() });
      const remembered = captureAllowedState(project, fresh.scope);
      applyStructuralFault(project, fresh.scope, newOperationId(), buildCmd(name), code);
      assertAllowedStateUnchanged(project, fresh.scope, remembered);
      assert.equal(fresh.scope.projectRevision, 0);
      if (opLabel !== "rename s4") {
        const recovered = applyStructuralOk(project, fresh.scope, newOperationId(), buildCmd("A"));
        assert.equal(recovered.nodeId, "s10");
        assertFindSection(project, { ...fresh.scope, projectRevision: 1 }, "A", {
          id: "s10", name: "A", parentId: null, scope: "local",
        });
      }
      t.diagnostic(`PR-07 ${opLabel} ${variant} → ${code}`);
    }
    for (const name of ["A", `A${"1".repeat(119)}`]) {
      const fresh = openBaseA(project, { version: randomUUID() });
      const res = applyStructuralOk(project, fresh.scope, newOperationId(), buildCmd(name));
      const rOk = readRFromApplyResult(res);
      assert.equal(res.applied.name, name);
      if (opLabel === "rename s4") {
        assertObservedState(project, rOk, observePr07RenameS4(name));
        assertFindSection(project, rOk, name, { id: "s4", name, parentId: null, scope: "local" });
        assertDocumentsLiteral(project, rOk, documentsAtR0());
        assertAllReadsBaseA(project, rOk);
        assertRootChildren(project, rOk, ROOT_CHILDREN_A);
        assertF2Children(project, rOk, F2_CHILDREN_A);
      } else {
        assert.equal(res.nodeId, "s10");
        assertObservedState(project, rOk, observePr07NewSection(name, opLabel === "copySection"));
        assertFindSection(project, rOk, name, { id: "s10", name, parentId: null, scope: "local" });
        assertDocumentsLiteral(project, rOk, DOCUMENT_PAIRS_PR07_ROOT_S10);
        assertAllReadsBaseA(project, rOk);
        assertRootChildren(project, rOk, [...ROOT_CHILDREN_A, "s10"]);
        assertF2Children(project, rOk, F2_CHILDREN_A);
        assertEmptySectionTexts(project, rOk, "s10");
      }
      t.diagnostic(`PR-07 ${opLabel} valid len=${name.length}`);
    }
  }

  const whitespaceFolderCases = [
    ["createFolder", structuralCmd("createFolder", 0, { name: "  \t", parentId: null })],
    ["rename f2", structuralCmd("rename", 0, { id: "f2", name: "   " })],
    ["renameProject", structuralCmd("renameProject", 0, { name: "  " })],
  ];
  for (const [label, cmd] of whitespaceFolderCases) {
    const fresh = openBaseA(project, { version: randomUUID() });
    const remembered = captureAllowedState(project, fresh.scope);
    applyStructuralFault(project, fresh.scope, newOperationId(), cmd, "invalid-name");
    assertAllowedStateUnchanged(project, fresh.scope, remembered);
    assert.equal(fresh.scope.projectRevision, 0);
    if (label === "createFolder") {
      const valid = structuralCmd("createFolder", 0, { name: "Nested", parentId: "f6" });
      const recovered = applyStructuralOk(project, fresh.scope, newOperationId(), valid);
      assert.equal(recovered.nodeId, "f7");
      assertObservedState(project, { ...fresh.scope, projectRevision: 1 }, OBSERVE_PR08_NESTED);
    }
    t.diagnostic(`PR-07 ${label} whitespace → invalid-name`);
  }
});

test("PR-08", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-08");
  const { scope: r0 } = openBaseA(project, { version });
  const remembered = captureAllowedState(project, r0);

  applyStructuralFault(
    project,
    r0,
    newOperationId(),
    structuralCmd("move", 0, { id: "f2", parentId: "f2" }),
    "invalid-parent",
  );
  assertAllowedStateUnchanged(project, r0, remembered);
  applyStructuralFault(
    project,
    r0,
    newOperationId(),
    structuralCmd("move", 0, { id: "f2", parentId: "f6" }),
    "invalid-parent",
  );
  assertAllowedStateUnchanged(project, r0, remembered);

  const placementBuilders = [
    ["createFolder", (parentId) => structuralCmd("createFolder", 0, { name: "X", parentId }), "f7"],
    ["createSection", (parentId) => structuralCmd("createSection", 0, { name: "East", parentId }), "s10"],
    ["copySection", (parentId) => structuralCmd("copySection", 0, { id: "s4", name: "CopyW", parentId }), "s10"],
    ["move", (parentId) => structuralCmd("move", 0, { id: "s4", parentId, index: 0 })],
  ];
  for (const [label, build, firstFreeId] of placementBuilders) {
    for (const parentId of ["f99", "s1"]) {
      const fresh = openBaseA(project, { version: randomUUID() });
      const mem = captureAllowedState(project, fresh.scope);
      applyStructuralFault(project, fresh.scope, newOperationId(), build(parentId), "invalid-parent");
      assertAllowedStateUnchanged(project, fresh.scope, mem);
      if (firstFreeId) {
        const recovered = applyStructuralOk(project, fresh.scope, newOperationId(), build("f6"));
        const assertFirstFreeId = (result) => assert.equal(result.nodeId, firstFreeId);
        assertFirstFreeId(recovered);
        assertChildrenOrder(project, { ...fresh.scope, projectRevision: 1 }, "f6", [firstFreeId]);
        if (label === "createFolder" && parentId === "f99") {
          assert.throws(
            () => assertFirstFreeId({ ...recovered, nodeId: "f8" }),
            { code: "ERR_ASSERTION" },
          );
        }
      }
      t.diagnostic(`PR-08 ${label} parent=${parentId} → invalid-parent`);
    }
  }

  const nested = openBaseA(project, { version: randomUUID() });
  const nestedCmd = structuralCmd("createFolder", 0, { name: "Nested", parentId: "f6" });
  const nestedOperationId = newOperationId();
  const nestedRes = applyStructuralOk(project, nested.scope, nestedOperationId, nestedCmd);
  const expectedNested = {
    scopeOrR: nested.scope,
    operationId: nestedOperationId,
    previous: 0,
    projectRevision: 1,
    applied: { ...nestedCmd, index: 0 },
    documents: [],
    nodeId: "f7",
  };
  assertStructuralApplySuccess(nestedRes, expectedNested);
  const unrelatedOperationId = newOperationId();
  assert.throws(
    () => assertStructuralApplySuccess({ ...nestedRes, operationId: unrelatedOperationId }, expectedNested),
    { code: "ERR_ASSERTION" },
  );
  const rNested = readRFromApplyResult(nestedRes);
  assertObservedState(project, rNested, OBSERVE_PR08_NESTED);
  assertFolderAt(project, rNested, { id: "f7", name: "Nested", parentId: "f6", childCount: 0 });
  assertFolderAt(project, rNested, { id: "f6", name: ARCHIVE_NAME, parentId: "f2", childCount: 1 });
  observeBaseA(project, rNested, { projectRevision: 1 });
  assertChildrenOrder(project, rNested, "f6", ["f7"]);
});

test("PR-09", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-09");
  const { scope } = openBaseA(project, { version });
  const { r: r2 } = buildBaseBFromA(project, scope);
  let remembered = captureAllowedState(project, r2);

  applyStructuralFault(
    project,
    r2,
    newOperationId(),
    structuralCmd("remove", r2.projectRevision, { id: "f2" }),
    "nonempty-folder",
  );
  assertAllowedStateUnchanged(project, r2, remembered);

  let r = readRFromApplyResult(
    applyStructuralOk(project, r2, newOperationId(), structuralCmd("remove", r2.projectRevision, { id: "s9" })),
  );
  assertObservedState(project, r, OBSERVE_PR09_AFTER_S9);
  assert.equal(r.projectRevision, 3);
  assert.equal(unwrapOk(project.findSection({ ...r, name: "North" })), null);
  assertFault(
    project.read({ ...r, sectionId: "s9", kind: "configuration", from: 0, to: 0 }),
    "unknown-id",
  );
  assertFault(project.read({ ...r, sectionId: "s9", kind: "events", from: 0, to: 0 }), "unknown-id");
  assert.equal(
    unwrapOk(project.read({ ...r, sectionId: "s1", kind: "configuration", from: 0, to: MAIN_CONFIGURATION.length })).text,
    MAIN_CONFIGURATION,
  );
  assert.equal(
    unwrapOk(project.read({ ...r, sectionId: "s1", kind: "events", from: 0, to: MAIN_EVENTS.length })).text,
    MAIN_EVENTS,
  );
  assertDocumentsLiteral(project, r, DOCUMENT_PAIRS_PR09_AFTER_S9);
  assertRootChildren(project, r, ROOT_CHILDREN_A);
  assertF2Children(project, r, ["f6"]);
  assert.equal(unwrapOk(project.children({ ...r, parentId: "f2", offset: 0, limit: 8 })).items.length, 1);
  assertFolderAt(project, r, { id: "f6", name: ARCHIVE_NAME, parentId: "f2", childCount: 0 });

  const rememberedAfterS9 = captureAllowedState(project, r);
  applyStructuralFault(
    project,
    r,
    newOperationId(),
    structuralCmd("remove", r.projectRevision, { id: "f2" }),
    "nonempty-folder",
  );
  assertAllowedStateUnchanged(project, r, rememberedAfterS9);

  r = readRFromApplyResult(
    applyStructuralOk(project, r, newOperationId(), structuralCmd("remove", r.projectRevision, { id: "f6" })),
  );
  assertObservedState(project, r, OBSERVE_PR09_AFTER_F6);
  assert.equal(r.projectRevision, 4);
  assertDocumentsLiteral(project, r, DOCUMENT_PAIRS_PR09_AFTER_F6);
  assertRootChildren(project, r, ROOT_CHILDREN_A);
  assertF2Children(project, r, []);
  assertFolderAt(project, r, { id: "f2", name: WAREHOUSE_NAME, parentId: null, childCount: 0 });
  assert.equal(unwrapOk(project.findSection({ ...r, name: "North" })), null);
  assertFindSection(project, r, "Main", { id: "s1", name: "Main", parentId: null, scope: "local" });
  assertFindSection(project, r, "West", { id: "s4", name: "West", parentId: null, scope: "local" });
  assertEqualMainConfiguration(project, r);
  assertEqualMainEvents(project, r);
  assertEmptySectionTexts(project, r, "s4");
  assertFault(project.children({ ...r, parentId: "f6", offset: 0, limit: 8 }), "invalid-parent");

  r = readRFromApplyResult(
    applyStructuralOk(project, r, newOperationId(), structuralCmd("remove", r.projectRevision, { id: "f2" })),
  );
  assertObservedState(project, r, OBSERVE_PR09_AFTER_F2);
  assert.equal(r.projectRevision, 5);
  assertDocumentsLiteral(project, r, DOCUMENT_PAIRS_PR09_AFTER_F2);
  assertRootChildren(project, r, ["s1", "s4"]);
  assert.equal(unwrapOk(project.findSection({ ...r, name: "North" })), null);
  assertFindSection(project, r, "Main", { id: "s1", name: "Main", parentId: null, scope: "local" });
  assertFindSection(project, r, "West", { id: "s4", name: "West", parentId: null, scope: "local" });
  assertEqualMainConfiguration(project, r);
  assertEqualMainEvents(project, r);
  assertEmptySectionTexts(project, r, "s4");
  assertFault(project.children({ ...r, parentId: "f2", offset: 0, limit: 8 }), "invalid-parent");

  r = readRFromApplyResult(
    applyStructuralOk(project, r, newOperationId(), structuralCmd("remove", r.projectRevision, { id: "s4" })),
  );
  assertObservedState(project, r, OBSERVE_PR09_AFTER_S4);
  assert.equal(r.projectRevision, 6);
  assertDocumentsLiteral(project, r, DOCUMENT_PAIRS_PR09_AFTER_S4);
  assertRootChildren(project, r, ["s1"]);
  assert.equal(unwrapOk(project.findSection({ ...r, name: "North" })), null);
  assert.equal(unwrapOk(project.findSection({ ...r, name: "West" })), null);
  assertFindSection(project, r, "Main", { id: "s1", name: "Main", parentId: null, scope: "local" });
  assertEqualMainConfiguration(project, r);
  assertEqualMainEvents(project, r);
  assertFault(project.read({ ...r, sectionId: "s4", kind: "configuration", from: 0, to: 0 }), "unknown-id");
  assertFault(project.read({ ...r, sectionId: "s4", kind: "events", from: 0, to: 0 }), "unknown-id");

  remembered = captureAllowedState(project, r);
  applyStructuralFault(
    project,
    r,
    newOperationId(),
    structuralCmd("remove", r.projectRevision, { id: "s1" }),
    "last-section",
  );
  assertAllowedStateUnchanged(project, r, remembered);
});

test("PR-10", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-10");
  const { scope } = openBaseA(project, { version });
  const { r: r2 } = buildBaseBFromA(project, scope);
  const remembered = captureAllowedState(project, r2);

  const identityCases = [
    structuralCmd("rename", 2, { id: "s1", name: "Main" }),
    structuralCmd("setScope", 2, { id: "s9", scope: "global" }),
    structuralCmd("move", 2, { id: "s9", parentId: "f2", index: 0 }),
    structuralCmd("move", 2, { id: "s4", parentId: null }),
    structuralCmd("renameProject", 2, { name: DEMO_NAME_A }),
  ];
  for (const cmd of identityCases) {
    const operationId = newOperationId();
    const res = applyStructuralOk(project, r2, operationId, cmd);
    assertStructuralApplySuccess(res, {
      scopeOrR: r2,
      operationId,
      previous: 2,
      projectRevision: 2,
      changed: false,
      applied: cmd.type === "move" && cmd.id === "s4" ? { ...cmd, index: 2 } : cmd,
      documents: [],
    });
    assertObservedState(project, r2, OBSERVE_B_R2);
    assertAllowedStateUnchanged(project, r2, remembered);
    assertAllReadsBaseB(project, r2);
    assertF2Children(project, r2, F2_CHILDREN_A);
  }
});

test("PR-11", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-11");
  const { scope: r0 } = openBaseA(project, { version });

  const preparedRename = structuralCmd("rename", 0, { id: "s9", name: "East" });
  const textFirst = textPatch("s1", "configuration", 0, [replaceEdit(0, 0, "Z")]);
  const r1 = readRFromTextApply(applyOk(project, r0, newOperationId(), textFirst));
  assertObservedState(project, r1, OBSERVE_PR11_R1);
  const rememberedR1 = captureAllowedState(project, r1);

  applyStructuralFault(project, r1, newOperationId(), preparedRename, "base-mismatch");
  assertObservedState(project, r1, OBSERVE_PR11_R1);
  assertAllowedStateUnchanged(project, r1, rememberedR1);
  assert.equal(
    unwrapOk(project.read({ ...r1, sectionId: "s1", kind: "configuration", from: 0, to: 1 })).documentRevision,
    1,
  );
  assertFindSection(project, r1, "North", { id: "s9", name: "North", parentId: "f2", scope: "global" });
  const eastLookup = project.findSection({ ...r1, name: "East" });
  const expectedEastLookup = { ok: true, value: null };
  assert.deepEqual(eastLookup, expectedEastLookup);
  const eastWithStaleIndex = {
    ...eastLookup,
    value: { id: "s9", type: "section", name: "East", parentId: "f2", scope: "global" },
  };
  assert.throws(
    () => assert.deepEqual(eastWithStaleIndex, expectedEastLookup),
    { code: "ERR_ASSERTION" },
  );
  assertDocumentsLiteral(project, r1, [
    { sectionId: "s1", kind: "configuration", documentRevision: 1 },
    { sectionId: "s1", kind: "events", documentRevision: 0 },
    { sectionId: "s9", kind: "configuration", documentRevision: 0 },
    { sectionId: "s9", kind: "events", documentRevision: 0 },
    { sectionId: "s4", kind: "configuration", documentRevision: 0 },
    { sectionId: "s4", kind: "events", documentRevision: 0 },
  ]);

  const r2 = readRFromApplyResult(
    applyStructuralOk(project, r1, newOperationId(), structuralCmd("rename", 1, { id: "s9", name: "East" })),
  );
  assertObservedState(project, r2, OBSERVE_PR11_R2);
  assertFindSection(project, r2, "East", { id: "s9", name: "East", parentId: "f2", scope: "global" });
  assertDocumentsLiteral(project, r2, [
    { sectionId: "s1", kind: "configuration", documentRevision: 1 },
    { sectionId: "s1", kind: "events", documentRevision: 0 },
    { sectionId: "s9", kind: "configuration", documentRevision: 0 },
    { sectionId: "s9", kind: "events", documentRevision: 0 },
    { sectionId: "s4", kind: "configuration", documentRevision: 0 },
    { sectionId: "s4", kind: "events", documentRevision: 0 },
  ]);
  assert.equal(unwrapOk(project.read({ ...r2, sectionId: "s1", kind: "configuration", from: 0, to: 1 })).text, "Z");
  assertEqualMainEvents(project, r2);

  const eventsPatch = textPatch("s9", "events", 0, [replaceEdit(0, 0, "!")]);
  const r3 = readRFromTextApply(applyOk(project, r2, newOperationId(), eventsPatch));
  assertObservedState(project, r3, OBSERVE_PR11_R3);
  assert.equal(r3.projectRevision, 3);
  assert.equal(
    unwrapOk(project.read({ ...r3, sectionId: "s9", kind: "events", from: 0, to: 1 })).text,
    "!",
  );
  assert.equal(
    unwrapOk(project.read({ ...r3, sectionId: "s9", kind: "events", from: 0, to: 1 })).documentRevision,
    1,
  );
  assertDocumentsLiteral(project, r3, [
    { sectionId: "s1", kind: "configuration", documentRevision: 1 },
    { sectionId: "s1", kind: "events", documentRevision: 0 },
    { sectionId: "s9", kind: "configuration", documentRevision: 0 },
    { sectionId: "s9", kind: "events", documentRevision: 1 },
    { sectionId: "s4", kind: "configuration", documentRevision: 0 },
    { sectionId: "s4", kind: "events", documentRevision: 0 },
  ]);
});

test("PR-12", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-12");
  const { scope } = openBaseA(project, { version });
  const { r: r2 } = buildBaseBFromA(project, scope);

  const baseCmd = {
    type: "copySection",
    baseRevision: 2,
    id: "s9",
    name: "East",
    parentId: "f2",
    index: 2,
  };
  const opA = newOperationId();
  const resA = applyStructuralOk(project, r2, opA, baseCmd);
  assertStructuralApplySuccess(resA, {
    scopeOrR: r2,
    operationId: opA,
    previous: 2,
    projectRevision: 3,
    nodeId: "s10",
    applied: { ...baseCmd },
    documents: [
      { sectionId: "s10", kind: "configuration", documentRevision: 0 },
      { sectionId: "s10", kind: "events", documentRevision: 0 },
    ],
  });
  const r3 = readRFromApplyResult(resA);
  assertObservedState(project, r3, OBSERVE_PR12_R3);
  assertRootChildren(project, r3, ROOT_CHILDREN_A);
  assertF2Children(project, r3, ["s9", "f6", "s10"]);
  assertSectionAt(project, r3, "f2", { id: "s10", name: "East", scope: "global" });
  assertDocumentsLiteral(project, r3, DOCUMENT_PAIRS_PR12_R3);
  assertReadsSection(project, r3, "s10", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 0, 0);
  assertReadsSection(project, r3, "s9", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 1, 1);
  assertEqualMainConfiguration(project, r3);
  assertEqualMainEvents(project, r3);

  const reordered = { index: 2, id: "s9", parentId: "f2", name: "East", baseRevision: 2, type: "copySection" };
  const resRepeat = applyStructuralOk(project, r2, opA, reordered);
  assert.equal(resRepeat.previous, 2);
  assert.equal(resRepeat.projectRevision, 3);
  assertObservedState(project, r3, OBSERVE_PR12_R3);
  assertDocumentsLiteral(project, r3, DOCUMENT_PAIRS_PR12_R3);
  const rememberedR3 = captureAllowedState(project, r3);
  const tamper = structuralCmd("copySection", 2, { id: "s9", name: "South", parentId: "f2", index: 2 });
  applyStructuralFault(project, r3, opA, tamper, "invalid-input");
  assertAllowedStateUnchanged(project, r3, rememberedR3);

  applyStructuralFault(project, r3, newOperationId(), baseCmd, "base-mismatch");
  assertAllowedStateUnchanged(project, r3, rememberedR3);

  const southNew = structuralCmd("copySection", 3, { id: "s9", name: "South", parentId: "f2", index: 2 });
  const resSouth = applyStructuralOk(project, r3, newOperationId(), southNew);
  assert.equal(resSouth.nodeId, "s11");
  const r4 = readRFromApplyResult(resSouth);
  assert.equal(r4.projectRevision, 4);
  assertObservedState(project, r4, OBSERVE_PR12_R4);
  assertRootChildren(project, r4, ROOT_CHILDREN_A);
  assertF2Children(project, r4, F2_CHILDREN_PR12_R4);
  assertSectionAt(project, r4, "f2", { id: "s11", name: "South", scope: "global" });
  assertDocumentsLiteral(project, r4, DOCUMENT_PAIRS_PR12_R4);
  assertReadsSection(project, r4, "s11", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 0, 0);
  assertReadsSection(project, r4, "s10", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 0, 0);
  assertReadsSection(project, r4, "s9", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 1, 1);
  assertEqualMainConfiguration(project, r4);
  assertEqualMainEvents(project, r4);

  const rememberedR4 = captureAllowedState(project, r4);
  applyStructuralFault(
    project,
    r4,
    newOperationId(),
    structuralCmd("copySection", 3, { id: "s9", name: "South2", parentId: "f2" }),
    "base-mismatch",
  );
  assertAllowedStateUnchanged(project, r4, rememberedR4);
});

test("PR-13", async (t) => {
  const { project, version } = await acquireTreeProject(t, "PR-13");
  const commands = [
    ["createFolder", structuralCmd("createFolder", 0, { name: "East", parentId: null })],
    ["createSection", structuralCmd("createSection", 0, { name: "East", parentId: null, scope: "global" })],
    ["copySection", structuralCmd("copySection", 0, { id: "s9", name: "East", parentId: null })],
    ["move", structuralCmd("move", 0, { id: "s4", parentId: null, index: 0 })],
    ["rename", structuralCmd("rename", 0, { id: "s1", name: "East" })],
    ["remove", structuralCmd("remove", 0, { id: "s4" })],
    ["setScope", structuralCmd("setScope", 0, { id: "s1", scope: "global" })],
    ["renameProject", structuralCmd("renameProject", 0, { name: "NewName" })],
  ];

  await runVariants(t, commands, async (name, goodCmd) => {
    const fresh = openBaseA(project, { version: randomUUID() });
    const remembered = captureAllowedState(project, fresh.scope);

    const missingField = structuredClone(goodCmd);
    if (goodCmd.type === "createFolder") delete missingField.name;
    else if (goodCmd.type === "renameProject") delete missingField.name;
    else if (goodCmd.type === "setScope") delete missingField.scope;
    else if (goodCmd.type === "createSection") delete missingField.name;
    else delete missingField.id;
    applyStructuralFault(project, fresh.scope, newOperationId(), missingField, "invalid-input");
    assertAllowedStateUnchanged(project, fresh.scope, remembered);

    const unknown = structuredClone(goodCmd);
    if ("id" in unknown) unknown.id = "s99";
    if (unknown.id) {
      applyStructuralFault(project, fresh.scope, newOperationId(), unknown, "unknown-id");
      assertAllowedStateUnchanged(project, fresh.scope, remembered);
    }

    for (const badBase of [-1, 1.5, "0", Number.MAX_SAFE_INTEGER + 1]) {
      const corrupt = structuredClone(goodCmd);
      corrupt.baseRevision = badBase;
      applyStructuralFault(project, fresh.scope, newOperationId(), corrupt, "invalid-input");
      assertAllowedStateUnchanged(project, fresh.scope, remembered);
    }
    for (const futureBase of [1, Number.MAX_SAFE_INTEGER]) {
      const mismatch = structuredClone(goodCmd);
      mismatch.baseRevision = futureBase;
      applyStructuralFault(project, fresh.scope, newOperationId(), mismatch, "base-mismatch");
      assertAllowedStateUnchanged(project, fresh.scope, remembered);
    }

    if (goodCmd.type === "setScope") {
      const folderTarget = structuralCmd("setScope", 0, { id: "f2", scope: "global" });
      applyStructuralFault(project, fresh.scope, newOperationId(), folderTarget, "invalid-input");
      assertAllowedStateUnchanged(project, fresh.scope, remembered);
      const privateScope = structuralCmd("setScope", 0, { id: "s1", scope: "private" });
      applyStructuralFault(project, fresh.scope, newOperationId(), privateScope, "invalid-input");
      assertAllowedStateUnchanged(project, fresh.scope, remembered);
    }
    if (goodCmd.type === "createSection") {
      const folderParent = structuralCmd("createSection", 0, { name: "East", parentId: "f2", scope: "private" });
      applyStructuralFault(project, fresh.scope, newOperationId(), folderParent, "invalid-input");
      assertAllowedStateUnchanged(project, fresh.scope, remembered);
    }
    if (goodCmd.type === "copySection") {
      const folderCopy = structuralCmd("copySection", 0, { id: "f2", name: "East", parentId: null });
      applyStructuralFault(project, fresh.scope, newOperationId(), folderCopy, "invalid-input");
      assertAllowedStateUnchanged(project, fresh.scope, remembered);
    }

    const extra = structuredClone(goodCmd);
    extra.unknownField = true;
    applyStructuralFault(project, fresh.scope, newOperationId(), extra, "invalid-input");
    assertAllowedStateUnchanged(project, fresh.scope, remembered);
    t.diagnostic(`PR-13 variant ${name}`);
  });
});

test("PR-14", async (t) => {
  const { project, version, createProject } = await acquireTreeProject(t, "PR-14");
  const { scope } = openBaseA(project, { version });
  const { r: r2 } = buildBaseBFromA(project, scope);

  let r = readRFromApplyResult(
    applyStructuralOk(project, r2, newOperationId(), structuralCmd("move", 2, { id: "f2", parentId: null, index: 0 })),
  );
  assert.equal(r.projectRevision, 3);
  assertObservedState(project, r, OBSERVE_PR14_R3);
  const snapR3 = unwrapOk(project.snapshot(r));
  assertRootChildren(project, r, ["f2", "s1", "s4"]);
  assertF2Children(project, r, ["s9", "f6"]);
  assertDocumentsLiteral(project, r, DOCUMENT_PAIRS_PR14_R3_B);

  const second = unwrapOk(createProject({ version }));
  const reopened = unwrapOk(second.open(snapR3.content));
  assert.notEqual(reopened.sessionId, r.sessionId);
  assert.equal(reopened.projectId, r.projectId);
  assert.equal(reopened.projectRevision, 0);
  const rNew = scopeFromSnapshot(reopened);
  assertObservedState(second, rNew, OBSERVE_PR14_OPEN_R0);
  assertDocumentsLiteral(second, rNew, DOCUMENT_PAIRS_PR14_OPEN_R0);
  assertRootChildren(second, rNew, ROOT_CHILDREN_PR14_R3);
  assertF2Children(second, rNew, F2_CHILDREN_A);
  assert.equal(
    unwrapOk(second.read({ ...rNew, sectionId: "s9", kind: "configuration", from: 0, to: S9_TEXT_CONFIGURATION_B.length })).text,
    S9_TEXT_CONFIGURATION_B,
  );
  assert.equal(
    unwrapOk(second.read({ ...rNew, sectionId: "s9", kind: "events", from: 0, to: S9_TEXT_EVENTS_B.length })).text,
    S9_TEXT_EVENTS_B,
  );
  assertEqualMainConfiguration(second, rNew);
  assertEqualMainEvents(second, rNew);
  assert.equal(unwrapOk(second.read({ ...rNew, sectionId: "s4", kind: "configuration", from: 0, to: 0 })).text, "");
  assert.equal(unwrapOk(second.read({ ...rNew, sectionId: "s4", kind: "events", from: 0, to: 0 })).text, "");

  const missingField = structuredClone(snapR3.content);
  const s9BeforeDelete = findTreeSection(missingField, "s9");
  assert.ok(s9BeforeDelete);
  assert.ok(Object.hasOwn(s9BeforeDelete, "events"));
  deleteTreeSectionField(missingField, "s9", "events");
  const s9AfterDelete = findTreeSection(missingField, "s9");
  assert.ok(s9AfterDelete);
  assert.equal(Object.hasOwn(s9AfterDelete, "events"), false);
  assertFault(second.open(missingField), "invalid-input");
  assertObservedState(second, rNew, OBSERVE_PR14_OPEN_R0);

  const emptyEventsContent = structuredClone(snapR3.content);
  setTreeSectionField(emptyEventsContent, "s9", "events", "");
  const openedEmptyEvents = unwrapOk(second.open(emptyEventsContent));
  const rEmpty = scopeFromSnapshot(openedEmptyEvents);
  assertObservedState(second, rEmpty, OBSERVE_PR14_EMPTY_EVENTS);
  const readEmptyEvents = unwrapOk(
    second.read({
      ...rEmpty,
      sectionId: "s9",
      kind: "events",
      from: 0,
      to: 0,
    }),
  );
  assert.equal(readEmptyEvents.text, "");
  assert.equal(readEmptyEvents.from, 0);
  assert.equal(readEmptyEvents.to, 0);
  assert.equal(S9_TEXT_EVENTS_B, "main(");
  assert.notEqual(readEmptyEvents.text, S9_TEXT_EVENTS_B);
  assert.throws(
    () => assert.equal(readEmptyEvents.text, S9_TEXT_EVENTS_B),
    { code: "ERR_ASSERTION" },
  );

  const orderBroken = structuredClone(snapR3.content);
  orderBroken.tree = [orderBroken.tree[2], orderBroken.tree[0], orderBroken.tree[1]];
  const openedBad = unwrapOk(second.open(orderBroken));
  const rOrderBroken = scopeFromSnapshot(openedBad);
  assertObservedState(second, rOrderBroken, OBSERVE_PR14_ORDER_BROKEN);
  assertDocumentsLiteral(second, rOrderBroken, DOCUMENT_PAIRS_PR14_ORDER_BROKEN);
});

function assertEqualMainConfiguration(project, r) {
  assert.equal(
    unwrapOk(project.read({ ...r, sectionId: "s1", kind: "configuration", from: 0, to: MAIN_CONFIGURATION.length })).text,
    MAIN_CONFIGURATION,
  );
}

function assertEqualMainEvents(project, r) {
  assert.equal(
    unwrapOk(project.read({ ...r, sectionId: "s1", kind: "events", from: 0, to: MAIN_EVENTS.length })).text,
    MAIN_EVENTS,
  );
}

function assertReadsSection(project, r, sectionId, cfg, evt, cfgRev, evtRev) {
  assert.equal(
    unwrapOk(project.read({ ...r, sectionId, kind: "configuration", from: 0, to: cfg.length })).text,
    cfg,
  );
  assert.equal(
    unwrapOk(project.read({ ...r, sectionId, kind: "configuration", from: 0, to: cfg.length })).documentRevision,
    cfgRev,
  );
  assert.equal(
    unwrapOk(project.read({ ...r, sectionId, kind: "events", from: 0, to: evt.length })).text,
    evt,
  );
  assert.equal(
    unwrapOk(project.read({ ...r, sectionId, kind: "events", from: 0, to: evt.length })).documentRevision,
    evtRev,
  );
}

function assertSnapshotDocumentsLocal(project, r, expected) {
  const snap = unwrapOk(project.snapshot(r));
  assert.equal(snap.documents.length, expected.length);
  for (let i = 0; i < expected.length; i += 1) {
    assert.deepEqual(snap.documents[i], expected[i]);
  }
}

function pr03DocumentsFor(type, index) {
  if (type === "createFolder") {
    return documentsAtR0();
  }
  return index === 0 ? DOCUMENT_PAIRS_PR03_F2_INDEX_0 : DOCUMENT_PAIRS_PR03_F2_INDEX_2;
}

function observePr05Move(project, r, { rootIds, f2Ids, documents }) {
  assertDocumentsLiteral(project, r, documents);
  assertRootChildren(project, r, rootIds);
  assertF2Children(project, r, f2Ids);
  assertFindSection(project, r, "North", {
    id: "s9",
    name: "North",
    parentId: f2Ids.includes("s9") ? "f2" : null,
    scope: "global",
  });
  assertAllReadsBaseB(project, r);
}

function buildPr03PlacementCmd(type, index) {
  if (type === "createFolder") {
    return structuralCmd("createFolder", 0, { name: "X", parentId: "f2", index });
  }
  if (type === "createSection") {
    return structuralCmd("createSection", 0, { name: "East", parentId: "f2", index });
  }
  return structuralCmd("copySection", 0, { id: "s4", name: "CopyWest", parentId: "f2", index });
}

function assertPr06Snapshot(project, r, {
  projectRevision,
  projectName,
  folderName,
  findNorth,
  findNorthName = "NORTH",
  northScope,
}) {
  assert.equal(r.projectRevision, projectRevision);
  const snap = unwrapOk(project.snapshot(r));
  assert.equal(snap.projectRevision, projectRevision);
  assert.equal(snap.content.name, projectName);
  assert.equal(snap.content.id, r.projectId);
  assertSnapshotDocumentsLocal(project, r, documentsAtB());
  assertAllReadsBaseB(project, r);
  assertRootChildren(project, r, ["s1", "f2", "s4"]);
  assertF2Children(project, r, ["s9", "f6"]);
  assertFolderAt(project, r, { id: "f2", name: folderName, parentId: null, childCount: 2 });
  if (findNorth) {
    assertFindSection(project, r, "North", { id: "s9", name: "North", parentId: "f2", scope: northScope });
  } else {
    assertFindSection(project, r, "North", null);
    assertFindSection(project, r, findNorthName, { id: "s9", name: findNorthName, parentId: "f2", scope: northScope });
  }
  assert.equal(
    unwrapOk(project.read({ ...r, sectionId: "s1", kind: "configuration", from: 0, to: MAIN_CONFIGURATION.length })).text,
    MAIN_CONFIGURATION,
  );
  assert.equal(
    unwrapOk(project.read({ ...r, sectionId: "s1", kind: "events", from: 0, to: MAIN_EVENTS.length })).text,
    MAIN_EVENTS,
  );
}

function findTreeSection(content, sectionId) {
  for (const node of content.tree) {
    if (node.type === "folder" && Array.isArray(node.children)) {
      const section = node.children.find((child) => child.type === "section" && child.id === sectionId);
      if (section) {
        return section;
      }
    }
    if (node.type === "section" && node.id === sectionId) {
      return node;
    }
  }
  return null;
}

function setTreeSectionField(content, sectionId, field, value) {
  const section = findTreeSection(content, sectionId);
  if (!section) {
    throw new Error(`раздел ${sectionId} не найден в контрольной копии`);
  }
  section[field] = value;
}

function deleteTreeSectionField(content, sectionId, field) {
  const section = findTreeSection(content, sectionId);
  if (!section) {
    throw new Error(`раздел ${sectionId} не найден в контрольной копии`);
  }
  delete section[field];
}
