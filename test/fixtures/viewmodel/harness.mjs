import assert from "node:assert/strict";
import { compileProjectSections, createSectionRun } from "../../../src/section-compile.js";
import { VM_COMPILE_SEED } from "./expected.mjs";

export function compileViewmodelSnapshot(snapshot) {
  const compiled = compileProjectSections(snapshot, { seed: VM_COMPILE_SEED });
  assert.equal(
    compiled.ok,
    true,
    compiled.diagnostics?.map((item) => item.message).join("\n"),
  );
  return compiled;
}

export function topologyFromCompiled(compiled) {
  const editorTopo = compiled.editorTopology ?? null;
  return {
    revision: compiled.revision ?? null,
    networks: editorTopo?.networks ?? [],
    connections: editorTopo?.connections ?? [],
    combinatorIndex: compiled.combinatorIndex ?? editorTopo?.combinatorIndex ?? null,
  };
}

export async function launchViewmodelRun(snapshot, options = {}) {
  const run = createSectionRun({ seed: options.seed ?? VM_COMPILE_SEED });
  const launched = await run.launch(snapshot);
  assert.equal(launched.applied, true, launched.diagnostics?.map((item) => item.message).join("\n"));
  const compiled = compileViewmodelSnapshot(snapshot);
  if (options.step !== false) await run.step();
  return { run, compiled, publication: run.publication };
}

export function presentationInput({
  sessionId,
  snapshot,
  activeSectionId,
  runState,
  publication = null,
  tick = null,
  compiled = null,
  version = 1,
}) {
  const resolved = compiled ?? compileViewmodelSnapshot(snapshot);
  return {
    sessionId,
    version,
    activeSectionId,
    runState,
    tick: runState === "current" ? (tick ?? publication?.tick ?? null) : null,
    topology: topologyFromCompiled(resolved),
    publication: runState === "current" ? publication : null,
  };
}