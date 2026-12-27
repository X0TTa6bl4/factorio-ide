import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  assertFault,
  scopeFromSnapshot,
  unwrapOk,
} from "./document-helpers.mjs";
import { assertUuid } from "./document-expectations.mjs";

/** Независимые ожидания PT: не выводить из ответа apply/read. */

export function bindApply(project, criterion) {
  if (typeof project.apply !== "function") {
    assert.fail(
      `отсутствует публичный apply — ${criterion} (требуется реализация 0002/0200)`,
    );
  }
  return project.apply.bind(project);
}

/** Scope для apply: только projectId и sessionId (без projectRevision). */
export function applyScope(scopeOrR) {
  return {
    projectId: scopeOrR.projectId,
    sessionId: scopeOrR.sessionId,
  };
}

/** R для read и snapshot после перехода. */
export function readRFromApplyResult(result) {
  return {
    projectId: result.projectId,
    sessionId: result.sessionId,
    projectRevision: result.projectRevision,
  };
}

export function buildContentS1Only({ id, name, version, configuration = "", events = "" }) {
  return {
    id,
    name,
    profile: "base",
    factorioVersion: version,
    tree: [
      {
        id: "s1",
        type: "section",
        name: "Main",
        scope: "local",
        configuration,
        events,
      },
    ],
  };
}

export function buildContentS1S2({ id, name, version, s1 = {}, s2 = {} }) {
  const main = {
    id: "s1",
    type: "section",
    name: "Main",
    scope: "local",
    configuration: "",
    events: "",
    ...s1,
  };
  const east = {
    id: "s2",
    type: "section",
    name: "East",
    scope: "local",
    configuration: "",
    events: "",
    ...s2,
  };
  return {
    id,
    name,
    profile: "base",
    factorioVersion: version,
    tree: [main, east],
  };
}

export function buildThousandSectionContent({ id, name, version }) {
  const tree = [];
  for (let index = 1; index <= 1000; index += 1) {
    tree.push({
      id: `s${index}`,
      type: "section",
      name: `S${index}`,
      scope: "local",
      configuration: "AB",
      events: "",
    });
  }
  return {
    id,
    name,
    profile: "base",
    factorioVersion: version,
    tree,
  };
}

export function openContent(project, content) {
  const snapshot = unwrapOk(project.open(content));
  return { snapshot, scope: scopeFromSnapshot(snapshot) };
}

export function textPatch(sectionId, kind, documentRevision, edits) {
  return {
    type: "text",
    patch: {
      sectionId,
      kind,
      documentRevision,
      edits,
    },
  };
}

export function replaceEdit(from, to, insert) {
  return { from, to, insert };
}

export function applyOk(project, scopeOrR, operationId, change) {
  return unwrapOk(
    project.apply({ ...applyScope(scopeOrR), operationId, change }),
  );
}

export function applyExpectFault(project, scopeOrR, operationId, change, code) {
  assertFault(
    project.apply({ ...applyScope(scopeOrR), operationId, change }),
    code,
  );
}

export function readSpan(project, r, sectionId, kind, from, to) {
  return unwrapOk(
    project.read({ ...r, sectionId, kind, from, to }),
  );
}

export function readWhole(project, r, sectionId, kind, text) {
  return readSpan(project, r, sectionId, kind, 0, text.length);
}

export function expectedRead(sectionId, kind, text, documentRevision) {
  return { sectionId, kind, from: 0, to: text.length, text, documentRevision };
}

export function assertReadValue(actual, expected) {
  assert.deepEqual(actual, expected, "точный DTO read");
}

export function assertReadWhole(project, r, sectionId, kind, text, documentRevision) {
  const expected = expectedRead(sectionId, kind, text, documentRevision);
  const read = readWhole(project, r, sectionId, kind, text);
  assertReadValue(read, expected);
  return read;
}

export function assertSnapshotDocuments(snapshot, expectedPairs) {
  assert.equal(snapshot.documents.length, expectedPairs.length);
  for (let index = 0; index < expectedPairs.length; index += 1) {
    const { sectionId, kind, documentRevision } = expectedPairs[index];
    assert.deepEqual(snapshot.documents[index], {
      sectionId,
      kind,
      documentRevision,
    });
  }
}

const initialContent = new WeakMap();

export function openText(project, content) {
  initialContent.set(project, structuredClone(content));
  const { snapshot, scope } = openContent(project, content);
  assert.equal(scope.projectId, initialContent.get(project).id);
  assertUuid(scope.sessionId);
  assert.equal(scope.projectRevision, 0);
  assertSnapshotValue(snapshot, expectedSnapshot(project, scope));
  return { snapshot, scope };
}

export function expectedSnapshot(project, r, changes = []) {
  const content = structuredClone(initialContent.get(project));
  const changedDocuments = new Map(changes.map((doc) => [`${doc.sectionId}:${doc.kind}`, doc]));
  const documents = [];
  // Все текстовые фикстуры PT содержат плоское дерево разделов.
  for (const section of content.tree) {
    for (const kind of ["configuration", "events"]) {
      const document = changedDocuments.get(`${section.id}:${kind}`);
      if (document) {
        section[kind] = document.text;
      }
      documents.push({
        sectionId: section.id,
        kind,
        documentRevision: document?.documentRevision ?? 0,
      });
    }
  }
  return { ...r, content, documents };
}

export function assertSnapshotValue(actual, expected) {
  assert.deepEqual(actual, expected, "точный DTO snapshot");
}

export function assertTextObservation(project, r, changes = []) {
  const expected = expectedSnapshot(project, r, changes);
  const snapshot = unwrapOk(project.snapshot(r));
  assertSnapshotValue(snapshot, expected);
  const reads = [];
  for (const [index, section] of expected.content.tree.entries()) {
    for (const [kindIndex, kind] of ["configuration", "events"].entries()) {
      const { documentRevision } = expected.documents[index * 2 + kindIndex];
      const text = section[kind];
      reads.push(assertReadWhole(project, r, section.id, kind, text, documentRevision));
      // Совпадающий префикс сам по себе не доказывает длину документа.
      assertFault(project.read({ ...r, sectionId: section.id, kind, from: 0, to: text.length + 1 }),
        "invalid-input");
    }
  }
  return { snapshot, reads };
}

export function observedDocument(sectionId, kind, text, documentRevision) {
  return { sectionId, kind, text, documentRevision };
}

export function assertS1Observation(project, r, configuration, configurationRev) {
  return assertTextObservation(project, r, [
    observedDocument("s1", "configuration", configuration, configurationRev),
  ]);
}

export function expectedApplyValue({
  scopeOrR,
  operationId,
  previous,
  projectRevision,
  changed = true,
  applied,
  documents,
}) {
  return {
    ...applyScope(scopeOrR), operationId, previous, projectRevision, changed, applied, documents,
  };
}

export function assertApplySuccess(result, expectation) {
  assert.deepEqual(result, expectedApplyValue(expectation), "точный DTO apply");
}

export function assertReadDtoSensitivity(reference) {
  assert.deepEqual(structuredClone(reference), reference);
  const tamperText = structuredClone(reference);
  tamperText.text = `${reference.text}Z`;
  assert.throws(() => assert.deepEqual(tamperText, reference), {
    code: "ERR_ASSERTION",
  });
  const tamperRev = structuredClone(reference);
  tamperRev.documentRevision = (reference.documentRevision ?? 0) + 1;
  assert.throws(() => assert.deepEqual(tamperRev, reference), {
    code: "ERR_ASSERTION",
  });
}

export function reorderChangeKeys(change) {
  if (change.type !== "text") {
    return change;
  }
  const { patch } = change;
  const edits = patch.edits.map((edit) => {
    const keys = Object.keys(edit).sort((a, b) => b.localeCompare(a, "en"));
    /** @type {Record<string, unknown>} */
    const reordered = {};
    for (const key of keys) {
      reordered[key] = edit[key];
    }
    return reordered;
  });
  return {
    patch: {
      edits,
      documentRevision: patch.documentRevision,
      kind: patch.kind,
      sectionId: patch.sectionId,
    },
    type: change.type,
  };
}

export function newOperationId() {
  return randomUUID();
}