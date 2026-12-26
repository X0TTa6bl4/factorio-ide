import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  assertFault,
  assertFolderNodeInfo,
  assertSectionNodeInfo,
  loadCreateProject,
  openCatalogProfile,
  scopeFromSnapshot,
  unwrapOk,
} from "./document-helpers.mjs";
import {
  applyExpectFault,
  applyOk,
  applyScope,
  assertReadWhole,
  assertSnapshotDocuments,
  bindApply,
  newOperationId,
  openContent,
  readRFromApplyResult,
  replaceEdit,
  textPatch,
} from "./text-helpers.mjs";
import {
  ARCHIVE_NAME,
  DEMO_NAME_A,
  DOCUMENT_PAIRS_BASE_A_R0,
  F2_CHILDREN_A,
  OBSERVE_A_R0,
  OBSERVE_B_R1,
  OBSERVE_B_R2,
  observePr03Placement,
  ROOT_CHILDREN_A,
  S9_TEXT_CONFIGURATION_B,
  S9_TEXT_EVENTS_B,
  WAREHOUSE_NAME,
  assertContentBaseAIndependent,
  buildContentBaseA,
  documentRevisionsA,
  documentRevisionsB,
  independentReadTextsBaseA,
  independentReadTextsBaseB,
} from "./tree-expectations.mjs";

export {
  loadCreateProject,
  openCatalogProfile,
  unwrapOk,
  bindApply,
  newOperationId,
  readRFromApplyResult,
};

export async function acquireTreeProject(t, criterion) {
  const catalog = await openCatalogProfile("base");
  const createProject = await loadCreateProject(
    t,
    criterion,
    () => assert.equal(catalog.version, "2.1.24"),
    () => assert.equal(catalog.version, "0"),
  );
  const project = unwrapOk(createProject({ version: catalog.version }));
  bindApply(project, criterion);
  return { project, version: catalog.version, createProject, catalog };
}

export function openBaseA(project, { id = randomUUID(), name = DEMO_NAME_A, version, profile = "base" } = {}) {
  const content = buildContentBaseA({ id, name, profile, factorioVersion: version });
  const opened = openContent(project, content);
  assertContentBaseAIndependent(opened.snapshot.content, { profile, factorioVersion: version, name });
  assertObservedState(project, opened.scope, { ...OBSERVE_A_R0, projectName: name });
  return { ...opened, content };
}

export function buildBaseBFromA(project, scopeR) {
  const op1 = newOperationId();
  const change1 = textPatch("s9", "configuration", 0, [replaceEdit(0, 0, S9_TEXT_CONFIGURATION_B)]);
  const r1 = readRFromApplyResult(applyOk(project, scopeR, op1, change1));
  assertObservedState(project, r1, OBSERVE_B_R1);
  const op2 = newOperationId();
  const change2 = textPatch("s9", "events", 0, [replaceEdit(0, 0, S9_TEXT_EVENTS_B)]);
  const r2 = readRFromApplyResult(applyOk(project, r1, op2, change2));
  assertObservedState(project, r2, OBSERVE_B_R2);
  return { r: r2, r0: scopeR, r1 };
}

export function structuralCmd(type, baseRevision, rest) {
  return { type, baseRevision, ...rest };
}

export function applyStructuralOk(project, scopeOrR, operationId, change) {
  return unwrapOk(
    project.apply({ ...applyScope(scopeOrR), operationId, change }),
  );
}

export function applyStructuralFault(project, scopeOrR, operationId, change, code) {
  applyExpectFault(project, scopeOrR, operationId, change, code);
}

export function readR(scope) {
  return {
    projectId: scope.projectId,
    sessionId: scope.sessionId,
    projectRevision: scope.projectRevision,
  };
}

export function childrenIds(project, r, parentId) {
  const page = unwrapOk(project.children({ ...r, parentId, offset: 0, limit: 256 }));
  return page.items.map((item) => item.id);
}

export function assertChildrenOrder(project, r, parentId, expectedIds) {
  const page = unwrapOk(project.children({ ...r, parentId, offset: 0, limit: 256 }));
  assert.equal(page.total, expectedIds.length);
  assert.deepEqual(page.items.map((n) => n.id), expectedIds);
  return page;
}

export function assertRootChildren(project, r, expectedIds = ROOT_CHILDREN_A) {
  return assertChildrenOrder(project, r, null, expectedIds);
}

export function assertF2Children(project, r, expectedIds = F2_CHILDREN_A) {
  return assertChildrenOrder(project, r, "f2", expectedIds);
}

export function assertReadPair(project, r, sectionId, kind, expectedText, expectedRev) {
  assertReadWhole(project, r, sectionId, kind, expectedText, expectedRev);
}

export function assertReadsForSection(project, r, sectionSpec) {
  for (const kind of ["configuration", "events"]) {
    const spec = sectionSpec[kind];
    assertReadPair(project, r, sectionSpec.sectionId ?? inferSectionFromSpec(sectionSpec, kind), kind, spec.text, spec.revision);
  }
}

function inferSectionFromSpec(sectionSpec, kind) {
  if (sectionSpec.sectionId) return sectionSpec.sectionId;
  throw new Error("sectionId required");
}

export function assertAllReadsBaseA(project, r) {
  const texts = independentReadTextsBaseA();
  for (const sectionId of ["s1", "s9", "s4"]) {
    assertReadPair(project, r, sectionId, "configuration", texts[sectionId].configuration.text, texts[sectionId].configuration.revision);
    assertReadPair(project, r, sectionId, "events", texts[sectionId].events.text, texts[sectionId].events.revision);
  }
}

export function assertAllReadsBaseB(project, r) {
  const texts = independentReadTextsBaseB();
  for (const sectionId of ["s1", "s9", "s4"]) {
    assertReadPair(project, r, sectionId, "configuration", texts[sectionId].configuration.text, texts[sectionId].configuration.revision);
    assertReadPair(project, r, sectionId, "events", texts[sectionId].events.text, texts[sectionId].events.revision);
  }
}

export function assertSnapshotR(project, r, { projectRevision, documents }) {
  const snap = unwrapOk(project.snapshot(r));
  assert.equal(snap.projectRevision, projectRevision);
  assert.equal(snap.projectId, r.projectId);
  assert.equal(snap.sessionId, r.sessionId);
  assertSnapshotDocuments(snap, documents);
  return snap;
}

export function assertFindSection(project, r, name, expected) {
  const found = unwrapOk(project.findSection({ ...r, name }));
  if (expected === null) {
    assert.equal(found, null);
    return null;
  }
  assert.ok(found);
  assert.equal(found.id, expected.id);
  assert.equal(found.name, expected.name);
  assert.equal(found.parentId, expected.parentId);
  if (expected.scope !== undefined) {
    assert.equal(found.scope, expected.scope);
  }
  return found;
}

export function captureAllowedState(project, r) {
  const snap = unwrapOk(project.snapshot(r));
  return structuredClone(snap);
}

function walkRememberedPages(nodes, parentId, visit) {
  visit(parentId, nodes);
  for (const node of nodes) {
    if (node.type === "folder") {
      walkRememberedPages(node.children, node.id, visit);
    }
  }
}

function walkRememberedSections(nodes, visit) {
  for (const node of nodes) {
    if (node.type === "section") {
      visit(node);
    } else if (node.type === "folder") {
      walkRememberedSections(node.children, visit);
    }
  }
}

export function assertAllowedStateUnchanged(project, r, remembered) {
  const snap = unwrapOk(project.snapshot(r));
  assert.deepEqual(
    snap.documents.map(({ sectionId, kind, documentRevision }) => ({
      sectionId,
      kind,
      documentRevision,
    })),
    remembered.documents.map(({ sectionId, kind, documentRevision }) => ({
      sectionId,
      kind,
      documentRevision,
    })),
  );
  assert.equal(snap.projectRevision, remembered.projectRevision);
  assert.equal(snap.content.name, remembered.content.name);
  assert.deepEqual(snap.content.tree, remembered.content.tree);
  walkRememberedPages(remembered.content.tree, null, (parentId, nodes) => {
    const page = unwrapOk(project.children({ ...r, parentId, offset: 0, limit: 256 }));
    assert.equal(page.total, nodes.length);
    assert.deepEqual(page.items.map((item) => item.id), nodes.map((node) => node.id));
    for (let i = 0; i < nodes.length; i += 1) {
      const expected = nodes[i];
      const item = page.items[i];
      if (expected.type === "folder") {
        assertFolderNodeInfo(item, {
          id: expected.id,
          name: expected.name,
          parentId,
          childCount: expected.children.length,
        });
      } else {
        assertSectionNodeInfo(item, {
          id: expected.id,
          name: expected.name,
          parentId,
          scope: expected.scope,
        });
      }
    }
  });
  const revisionByDoc = new Map(
    remembered.documents.map((doc) => [`${doc.sectionId}:${doc.kind}`, doc.documentRevision]),
  );
  walkRememberedSections(remembered.content.tree, (section) => {
    assertReadPair(
      project,
      r,
      section.id,
      "configuration",
      section.configuration,
      revisionByDoc.get(`${section.id}:configuration`) ?? 0,
    );
    assertReadPair(
      project,
      r,
      section.id,
      "events",
      section.events,
      revisionByDoc.get(`${section.id}:events`) ?? 0,
    );
    const found = unwrapOk(project.findSection({ ...r, name: section.name }));
    assert.ok(found);
    assert.equal(found.id, section.id);
  });
}

export function assertObservedState(project, r, expected) {
  assert.equal(r.projectRevision, expected.projectRevision);
  const snap = unwrapOk(project.snapshot(r));
  assert.equal(snap.projectRevision, expected.projectRevision);
  assert.equal(snap.projectId, r.projectId);
  assert.equal(snap.sessionId, r.sessionId);
  assert.equal(snap.content.name, expected.projectName);
  assert.deepEqual(snap.content.tree, expected.tree);
  assertSnapshotDocuments(snap, expected.documents);
  for (const page of expected.pages) {
    const got = unwrapOk(project.children({
      ...r,
      parentId: page.parentId,
      offset: 0,
      limit: 256,
    }));
    assert.equal(got.total, page.items.length);
    assert.equal(got.items.length, page.items.length);
    for (let i = 0; i < page.items.length; i += 1) {
      const item = got.items[i];
      const want = page.items[i];
      if (want.type === "folder") {
        assertFolderNodeInfo(item, want);
      } else {
        assertSectionNodeInfo(item, want);
      }
    }
  }
  for (const parentId of expected.missingParents ?? []) {
    assertFault(project.children({ ...r, parentId, offset: 0, limit: 8 }), "invalid-parent");
  }
  for (const check of expected.finds) {
    assertFindSection(project, r, check.name, check.expected);
  }
  for (const section of expected.reads) {
    assertReadPair(
      project,
      r,
      section.sectionId,
      "configuration",
      section.configuration.text,
      section.configuration.revision,
    );
    assertReadPair(
      project,
      r,
      section.sectionId,
      "events",
      section.events.text,
      section.events.revision,
    );
  }
  for (const sectionId of expected.missingSections ?? []) {
    assertFault(project.read({ ...r, sectionId, kind: "configuration", from: 0, to: 0 }), "unknown-id");
    assertFault(project.read({ ...r, sectionId, kind: "events", from: 0, to: 0 }), "unknown-id");
  }
}

export function assertDocumentsLiteral(project, r, expectedDocuments) {
  assertSnapshotR(project, r, {
    projectRevision: r.projectRevision,
    documents: expectedDocuments,
  });
}

export function assertEmptySectionTexts(project, r, sectionId) {
  assertReadPair(project, r, sectionId, "configuration", "", 0);
  assertReadPair(project, r, sectionId, "events", "", 0);
}

export function observeBaseA(project, r, { projectRevision, documents, rootIds, f2Ids } = {}) {
  assertDocumentsLiteral(project, r, documents ?? documentRevisionsA(0));
  assert.equal(unwrapOk(project.snapshot(r)).projectRevision, projectRevision ?? r.projectRevision);
  assertRootChildren(project, r, rootIds ?? ROOT_CHILDREN_A);
  assertF2Children(project, r, f2Ids ?? F2_CHILDREN_A);
  assertAllReadsBaseA(project, r);
}

export function observeBaseB(project, r, { projectRevision, documents, rootIds, f2Ids } = {}) {
  assertDocumentsLiteral(project, r, documents ?? documentRevisionsB(2));
  assert.equal(unwrapOk(project.snapshot(r)).projectRevision, projectRevision ?? r.projectRevision);
  assertRootChildren(project, r, rootIds ?? ROOT_CHILDREN_A);
  assertF2Children(project, r, f2Ids ?? F2_CHILDREN_A);
  assertAllReadsBaseB(project, r);
}

export function assertPr03PlacementOk(project, r, { type, index, expectedFreeId, documents, f2Ids }) {
  assertObservedState(project, r, observePr03Placement(type, index, expectedFreeId));
  assertF2Children(project, r, f2Ids);
  assertRootChildren(project, r, ROOT_CHILDREN_A);
  assertDocumentsLiteral(project, r, documents);
  if (type === "createFolder") {
    assertFolderAt(project, r, { id: expectedFreeId, name: "X", parentId: "f2", childCount: 0 });
    assertAllReadsBaseA(project, r);
  } else if (type === "createSection") {
    assertSectionAt(project, r, "f2", { id: expectedFreeId, name: "East", scope: "local" });
    assertAllReadsBaseA(project, r);
    assertEmptySectionTexts(project, r, expectedFreeId);
  } else {
    assertSectionAt(project, r, "f2", { id: expectedFreeId, name: "CopyWest", scope: "local" });
    assertAllReadsBaseA(project, r);
    assertEmptySectionTexts(project, r, expectedFreeId);
  }
}

function childrenIdsFromTree(tree, parentId) {
  if (parentId === null) {
    return tree.map((n) => n.id);
  }
  function walk(nodes) {
    for (const node of nodes) {
      if (node.id === parentId && node.type === "folder") {
        return node.children.map((c) => c.id);
      }
      if (node.type === "folder" && node.children?.length) {
        const nested = walk(node.children);
        if (nested) return nested;
      }
    }
    return null;
  }
  return walk(tree) ?? [];
}

export function assertPostStepObservation(project, r, {
  projectRevision,
  documents,
  rootIds,
  f2Ids,
  reads,
  findChecks = [],
}) {
  assertSnapshotR(project, r, { projectRevision, documents });
  if (rootIds) assertRootChildren(project, r, rootIds);
  if (f2Ids) assertF2Children(project, r, f2Ids);
  if (reads === "A") assertAllReadsBaseA(project, r);
  else if (reads === "B") assertAllReadsBaseB(project, r);
  else if (reads) {
    for (const [sectionId, kinds] of Object.entries(reads)) {
      for (const kind of ["configuration", "events"]) {
        if (kinds[kind]) {
          assertReadPair(project, r, sectionId, kind, kinds[kind].text, kinds[kind].revision);
        }
      }
    }
  }
  for (const check of findChecks) {
    assertFindSection(project, r, check.name, check.expected);
  }
}

const PLACEMENT_CREATES = new Set(["createFolder", "createSection", "copySection"]);

/** Независимая сверка Result структурного apply (без PT-ограничения nodeId). */
export function assertStructuralApplySuccess(result, {
  scopeOrR,
  operationId,
  previous,
  projectRevision,
  changed = true,
  applied,
  documents,
  nodeId,
}) {
  assert.equal(result.projectId, scopeOrR.projectId);
  assert.equal(result.sessionId, scopeOrR.sessionId);
  assert.equal(result.operationId, operationId);
  assert.equal(result.changed, changed);
  assert.deepEqual(result.applied, applied);

  if (changed) {
    assert.equal(result.previous, previous);
    assert.equal(result.projectRevision, projectRevision);
    assert.deepEqual(
      result.documents.map(({ sectionId, kind, documentRevision }) => ({
        sectionId,
        kind,
        documentRevision,
      })),
      documents,
    );
    const createsNode = PLACEMENT_CREATES.has(applied?.type);
    if (createsNode) {
      assert.equal(typeof nodeId, "string", "ожидался nodeId при создании или копии");
      assert.equal(result.nodeId, nodeId);
    } else {
      assert.equal(result.nodeId, undefined);
    }
  } else {
    assert.equal(result.projectRevision, scopeOrR.projectRevision);
    assert.equal(result.previous, scopeOrR.projectRevision);
    assert.deepEqual(result.documents, []);
    assert.equal(result.nodeId, undefined);
  }
}

export function documentsAtR0() {
  return documentRevisionsA(0);
}

export function documentsAtB() {
  return documentRevisionsB(2);
}

export function documentPairsTemplate() {
  return DOCUMENT_PAIRS_BASE_A_R0;
}

export function folderChildCount(project, r, folderId) {
  const page = unwrapOk(project.children({ ...r, parentId: folderId, offset: 0, limit: 1 }));
  const item = page.items[0] ?? unwrapOk(project.children({ ...r, parentId: null, offset: 0, limit: 32 }))
    .items.find((n) => n.id === folderId);
  if (item && item.type === "folder") {
    return item.childCount;
  }
  const all = unwrapOk(project.children({ ...r, parentId: null, offset: 0, limit: 32 }));
  const rootFolder = all.items.find((n) => n.id === folderId);
  if (rootFolder) return rootFolder.childCount;
  const f2page = unwrapOk(project.children({ ...r, parentId: "f2", offset: 0, limit: 8 }));
  const nested = f2page.items.find((n) => n.id === folderId);
  if (nested?.type === "folder") return nested.childCount;
  const f2root = unwrapOk(project.children({ ...r, parentId: null, offset: 0, limit: 8 }))
    .items.find((n) => n.id === "f2");
  if (f2root && folderId !== "f2") {
    const inside = unwrapOk(project.children({ ...r, parentId: "f2", offset: 0, limit: 8 }));
    const target = inside.items.find((n) => n.id === folderId);
    if (target?.type === "folder") return target.childCount;
  }
  return unwrapOk(project.children({ ...r, parentId: "f2", offset: 0, limit: 8 }))
    .items.find((n) => n.id === folderId)?.childCount;
}

export function assertFolderAt(project, r, { id, name, parentId, childCount }) {
  let item;
  if (parentId === null) {
    const page = unwrapOk(project.children({ ...r, parentId: null, offset: 0, limit: 32 }));
    item = page.items.find((n) => n.id === id);
  } else {
    const page = unwrapOk(project.children({ ...r, parentId, offset: 0, limit: 32 }));
    item = page.items.find((n) => n.id === id);
  }
  assert.ok(item, id);
  assertFolderNodeInfo(item, { id, name, parentId, childCount });
}

export function assertSectionAt(project, r, parentId, { id, name, scope }) {
  const page = unwrapOk(project.children({ ...r, parentId, offset: 0, limit: 32 }));
  const item = page.items.find((n) => n.id === id);
  assert.ok(item, id);
  assertSectionNodeInfo(item, { id, name, parentId, scope });
}