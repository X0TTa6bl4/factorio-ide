import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  assertFault,
  scopeFromSnapshot,
  unwrapOk,
} from "./document-helpers.mjs";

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

export function assertReadWhole(project, r, sectionId, kind, expectedText, expectedRevision) {
  const read = readWhole(project, r, sectionId, kind, expectedText);
  assert.equal(read.text, expectedText);
  assert.equal(read.documentRevision, expectedRevision);
  assert.equal(read.from, 0);
  assert.equal(read.to, expectedText.length);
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

export function assertSnapshotSectionConfiguration(snapshot, sectionId, expectedText) {
  function findSection(nodes) {
    for (const node of nodes) {
      if (node.type === "section" && node.id === sectionId) {
        return node;
      }
      if (node.type === "folder" && Array.isArray(node.children)) {
        const nested = findSection(node.children);
        if (nested) {
          return nested;
        }
      }
    }
    return null;
  }
  const section = findSection(snapshot.content.tree);
  assert.ok(section, `раздел ${sectionId} не найден в сохранённом снимке`);
  assert.equal(section.configuration, expectedText);
}

export function assertS1Observation(project, r, configuration, configurationRev, eventsRev = 0) {
  assertReadWhole(project, r, "s1", "configuration", configuration, configurationRev);
  assertReadWhole(project, r, "s1", "events", "", eventsRev);
  const snap = unwrapOk(project.snapshot(r));
  assert.equal(snap.projectRevision, r.projectRevision);
  assertSnapshotDocuments(snap, [
    { sectionId: "s1", kind: "configuration", documentRevision: configurationRev },
    { sectionId: "s1", kind: "events", documentRevision: eventsRev },
  ]);
}

export function assertApplySuccess(result, {
  scopeOrR,
  operationId,
  previous,
  projectRevision,
  changed = true,
  applied,
  documents,
}) {
  assert.equal(result.projectId, scopeOrR.projectId);
  assert.equal(result.sessionId, scopeOrR.sessionId);
  assert.equal(result.projectRevision, projectRevision);
  assert.equal(result.operationId, operationId);
  assert.equal(result.previous, previous);
  assert.equal(result.changed, changed);
  assert.deepEqual(result.applied, applied);
  if (changed) {
    assert.deepEqual(
      result.documents.map(({ sectionId, kind, documentRevision }) => ({
        sectionId,
        kind,
        documentRevision,
      })),
      documents,
    );
    assert.equal(result.nodeId, undefined);
  } else {
    assert.deepEqual(result.documents, []);
    assert.equal(result.projectRevision, scopeOrR.projectRevision);
    assert.equal(result.previous, scopeOrR.projectRevision);
  }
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