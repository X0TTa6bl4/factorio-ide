import assert from "node:assert/strict";
import { compileProjectSections } from "../../../src/section-compile.js";
import { buildSourceTargetIndex } from "../../../src/modules/publications/application/identity.mjs";

const COMPILE_SEED = 17;

export function compileNavigationSnapshot(snapshot) {
  const compiled = compileProjectSections(snapshot, { seed: COMPILE_SEED });
  assert.equal(
    compiled.ok,
    true,
    compiled.diagnostics?.map((item) => item.message).join("\n"),
  );
  return compiled;
}

export function buildNavigationContext(snapshot, sessionId) {
  const compiled = compileNavigationSnapshot(snapshot);
  const sourceIndex = buildSourceTargetIndex(compiled, { sessionId });
  return {
    sessionId,
    snapshot,
    compiled,
    sourceIndex,
    indexRevision: sourceIndex.revision ?? compiled.combinatorIndex?.revision ?? null,
    documentRevision: compiled.revision ?? null,
  };
}

/**
 * @param {ReturnType<buildNavigationContext>} context
 * @param {{ sectionId: string, view?: "code"|"events", targetKey: string, port?: object|null }} intent
 * @param {{ acceptedIndexRevision?: string|null, documentRevision?: string|null, documentState?: object }} options
 */
export function navigationIntentPayload(context, intent, options = {}) {
  return {
    sessionId: context.sessionId,
    sectionId: intent.sectionId,
    view: intent.view ?? "code",
    targetKey: intent.targetKey,
    port: intent.port ?? null,
    bindingId: intent.bindingId ?? null,
    indexRevision: context.indexRevision,
    acceptedIndexRevision: options.acceptedIndexRevision ?? context.indexRevision,
    documentRevision: options.documentRevision ?? context.documentRevision,
    documentState: options.documentState ?? null,
  };
}