import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { ZERO_VIEW, cloneView } from "./history-expectations.mjs";

export const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);

const editorEntryAbs = path.join(repoRoot, "src/editor/index.js");
const projectEntryAbs = path.join(repoRoot, "src/project/index.js");

const CATALOG_PAIRS = {
  base: {
    main: "data/signal-catalog/2.1.24/base.json",
    qualities: "data/signal-catalog/2.1.24/base-qualities.json",
  },
};

export function assertResultShape(result) {
  assert.equal(typeof result, "object");
  assert.notEqual(result, null);
  assert.equal(typeof result.ok, "boolean");
  if (result.ok) {
    assert.equal(result.error, undefined);
    assert.ok("value" in result);
  } else {
    assert.equal(result.value, undefined);
    assert.ok(result.error);
    assert.equal(typeof result.error.code, "string");
    assert.equal(typeof result.error.retryable, "boolean");
  }
}

export function assertFault(result, code) {
  assertResultShape(result);
  assert.equal(result.ok, false);
  assert.equal(result.error?.code, code);
}

export function unwrapOk(result) {
  assertResultShape(result);
  assert.equal(result.ok, true);
  return result.value;
}

export async function loadEditorModule() {
  assert.ok(
    existsSync(editorEntryAbs),
    "публичный вход src/editor/index.js отсутствует — ожидаемый RED до 0200",
  );
  const mod = await import(pathToFileURL(editorEntryAbs).href);
  assert.equal(typeof mod.createEditor, "function");
  return mod;
}

export async function loadProjectModule() {
  assert.ok(
    existsSync(projectEntryAbs),
    "публичный вход src/project/index.js отсутствует — нужен Project из 0034",
  );
  const mod = await import(pathToFileURL(projectEntryAbs).href);
  assert.equal(typeof mod.createProject, "function");
  return mod;
}

export async function openCatalogProfile(profile = "base") {
  const href = new URL("../../../src/catalog/index.js", import.meta.url).href;
  const Catalog = (await import(href)).Catalog;
  const pair = CATALOG_PAIRS[profile];
  const main = JSON.parse(readFileSync(path.join(repoRoot, pair.main), "utf8"));
  const qualities = JSON.parse(readFileSync(path.join(repoRoot, pair.qualities), "utf8"));
  const load = async (relPath) => {
    if (relPath === pair.main) return structuredClone(main);
    if (relPath === pair.qualities) return structuredClone(qualities);
    throw new Error(`unexpected catalog path: ${relPath}`);
  };
  return unwrapOk(await Catalog.open(profile, load));
}

export function editorScopeFromSnapshot(snapshot) {
  return {
    projectId: snapshot.projectId,
    sessionId: snapshot.sessionId,
  };
}

export function readRevisionFromSnapshot(snapshot) {
  return {
    projectId: snapshot.projectId,
    sessionId: snapshot.sessionId,
    projectRevision: snapshot.projectRevision,
  };
}

export function readRevisionAfterApply(scope, applied) {
  return {
    ...scope,
    projectRevision: applied.projectRevision,
  };
}

export function projectReadRequest(readR, doc, from, to) {
  return {
    ...readR,
    sectionId: doc.sectionId,
    kind: doc.kind,
    from,
    to,
  };
}

export function findDocument(snapshot, sectionId, kind) {
  const hit = snapshot.documents.find(
    (item) => item.sectionId === sectionId && item.kind === kind,
  );
  assert.ok(hit, `документ ${sectionId}/${kind} не найден`);
  return hit;
}

export function assertReadOk(readValue, { from, to, text, length, view, doc, localSeq }) {
  assert.deepEqual(readValue.range, { from, to });
  assert.equal(readValue.text, text);
  assert.equal(readValue.length, length);
  assert.deepEqual(readValue.view, view);
  assert.deepEqual(readValue.D, doc);
  assert.equal(readValue.localSeq, localSeq);
}

export function captureTextState(descriptor) {
  const probe = unwrapOk(descriptor.read({ from: 0, to: 0 }));
  const length = probe.length;
  const full = unwrapOk(descriptor.read({ from: 0, to: length }));
  return {
    text: full.text,
    length: full.length,
    localSeq: full.localSeq,
    D: structuredClone(full.D),
    view: cloneView(full.view),
  };
}

export function undoOnce(descriptor, doc) {
  const prepared = unwrapOk(descriptor.undo(doc));
  const applied = unwrapOk(descriptor.input(prepared.edits, prepared.view, "undo"));
  return { prepared, applied };
}

export function redoOnce(descriptor, doc) {
  const prepared = unwrapOk(descriptor.redo(doc));
  const applied = unwrapOk(descriptor.input(prepared.edits, prepared.view, "redo"));
  return { prepared, applied };
}

export function assertEditorCaptureState(state, doc, { text, localSeq, view }) {
  assert.equal(state.text, text);
  assert.equal(state.localSeq, localSeq);
  assert.deepEqual(state.D, doc);
  assert.deepEqual(state.view, cloneView(view));
}

export function assertInputSuccessPayload(applied, doc, { localSeq, view }) {
  assert.deepEqual(applied.D, doc);
  assert.equal(applied.localSeq, localSeq);
  assert.deepEqual(applied.view, cloneView(view));
}

export function runUndoWithExpectations(descriptor, doc, expected) {
  const prepared = unwrapOk(descriptor.undo(doc));
  if (expected.preparedEdits !== undefined) {
    assert.deepEqual(prepared.edits, expected.preparedEdits);
  }
  assert.deepEqual(prepared.view, cloneView(expected.afterView));
  const applied = unwrapOk(descriptor.input(prepared.edits, prepared.view, "undo"));
  assertInputSuccessPayload(applied, doc, {
    localSeq: expected.localSeq,
    view: expected.afterView,
  });
  assertEditorCaptureState(captureTextState(descriptor), doc, {
    text: expected.text,
    localSeq: expected.localSeq,
    view: expected.afterView,
  });
  return { prepared, applied };
}

export function runRedoWithExpectations(descriptor, doc, expected) {
  const prepared = unwrapOk(descriptor.redo(doc));
  if (expected.preparedEdits !== undefined) {
    assert.deepEqual(prepared.edits, expected.preparedEdits);
  }
  assert.deepEqual(prepared.view, cloneView(expected.afterView));
  const applied = unwrapOk(descriptor.input(prepared.edits, prepared.view, "redo"));
  assertInputSuccessPayload(applied, doc, {
    localSeq: expected.localSeq,
    view: expected.afterView,
  });
  assertEditorCaptureState(captureTextState(descriptor), doc, {
    text: expected.text,
    localSeq: expected.localSeq,
    view: expected.afterView,
  });
  return { prepared, applied };
}

export function assertUnchangedAfterFault(before, after) {
  assert.deepEqual(after.D, before.D);
  assert.equal(after.localSeq, before.localSeq);
  assert.equal(after.text, before.text);
  assert.equal(after.length, before.length);
  assert.deepEqual(after.view, before.view);
}

export function textPatch(doc, documentRevision, edits) {
  return {
    type: "text",
    patch: {
      ...doc,
      documentRevision,
      edits,
    },
  };
}

export function newOperationId() {
  return randomUUID();
}

function buildDefaultContent(tree, catalog) {
  return {
    id: randomUUID(),
    name: "EH",
    profile: "base",
    factorioVersion: catalog.version,
    tree,
  };
}

export async function openProjectSnapshotWithBaseF(tree, content) {
  const createProject = (await loadProjectModule()).createProject;
  const catalog = await openCatalogProfile("base");
  const project = unwrapOk(createProject({ version: catalog.version }));
  assert.equal(typeof project.open, "function");
  assert.equal(typeof project.apply, "function");
  assert.equal(typeof project.read, "function");
  const resolvedContent = content ?? buildDefaultContent(tree, catalog);
  const snapshot = unwrapOk(project.open(resolvedContent));
  const scope = editorScopeFromSnapshot(snapshot);
  const readR = readRevisionFromSnapshot(snapshot);
  return { project, snapshot, scope, readR, catalog, content: resolvedContent };
}

export async function openEditorSession({ historyLimit, tree, content }) {
  const { project, snapshot, scope, readR, catalog, content: resolvedContent } =
    await openProjectSnapshotWithBaseF(tree, content);
  const editorMod = await loadEditorModule();
  const options = { scope };
  if (historyLimit !== undefined) {
    options.historyLimit = historyLimit;
  }
  const editor = unwrapOk(editorMod.createEditor(options));
  return { editor, project, snapshot, scope, readR, catalog, content: resolvedContent };
}

export function attachDescriptor(editor, snapshot, sectionId, kind, text, view) {
  const doc = findDocument(snapshot, sectionId, kind);
  const bound = view === undefined ? editor.attach(doc, text) : editor.attach(doc, text, view);
  const descriptor = unwrapOk(bound);
  return { doc, descriptor };
}

export function rejectFault(descriptor, call, code) {
  const result = call();
  assertFault(result, code);
  return result;
}