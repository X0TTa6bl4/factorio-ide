import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { Session } from "node:inspector/promises";
import { isDeepStrictEqual } from "node:util";
import { Catalog } from "../../../src/catalog/index.js";
import { Engine } from "../../../src/engine/index.js";
import { createProject } from "../../../src/project/index.js";
import { BASE_CONFIGURATION, BASE_DOCUMENT_ORDER, SECTION_ID } from "./baseline.mjs";
import { assertUuid, buildDirectEngineReference, SIGNAL_A, SIGNAL_B } from "./expectations.mjs";

const analyzerEntry = new URL("../../../src/analyzer/index.js", import.meta.url);
const simulationEntry = new URL("../../../src/engine/simulation.js", import.meta.url).href;
const root = new URL("../../../", import.meta.url);
const catalogs = new Map();

export function ok(result, label) {
  assert.equal(result?.ok, true, label + " " + JSON.stringify(result?.error));
  return result.value;
}

export function assertFault(result, code) {
  assert.equal(result?.ok, false);
  assert.equal(result.error.code, code);
}

export async function openProject(profile = "base", fileVersion) {
  if (!catalogs.has(profile)) {
    catalogs.set(profile, Catalog.open(profile, async (file) =>
      JSON.parse(await readFile(new URL(file, root), "utf8"))));
  }
  const catalog = ok(await catalogs.get(profile), "Catalog.open");
  const project = ok(createProject({ version: catalog.version }), "createProject");
  const content = structuredClone(ok(project.create({ name: "Analyzer F" }), "project.create"));
  content.profile = profile;
  content.factorioVersion = fileVersion ?? catalog.version;
  content.tree[0].configuration = BASE_CONFIGURATION;
  const snapshot = ok(project.open(content), "project.open");
  assert.deepEqual(snapshot.documents, BASE_DOCUMENT_ORDER.map((doc) => ({ ...doc, documentRevision: 0 })));
  assert.equal(snapshot.projectRevision, 0);
  assertUuid(snapshot.projectId);
  assertUuid(snapshot.sessionId);
  const facts = ok(catalog.getEngineData(), "Catalog.getEngineData");
  return { project, catalog, snapshot, facts };
}

export function revision({ projectId, sessionId, projectRevision }) {
  return { projectId, sessionId, projectRevision };
}

export function assertSnapshot(snapshot, text, rev) {
  assert.deepEqual(snapshot.documents, [
    { sectionId: SECTION_ID, kind: "configuration", documentRevision: rev },
    { sectionId: SECTION_ID, kind: "events", documentRevision: 0 },
  ]);
  assert.equal(snapshot.content.tree[0].configuration, text);
  assert.equal(snapshot.content.tree[0].events, "");
}

export function replaceText(chain, text) {
  const { project, snapshot } = chain;
  const { projectId, sessionId } = snapshot;
  const doc = snapshot.documents[0];
  const previous = snapshot.content.tree[0].configuration;
  const operationId = randomUUID();
  const change = { type: "text", patch: { ...doc, edits: [{ from: 0, to: previous.length, insert: text }] } };
  const applied = ok(project.apply({ projectId, sessionId, operationId, change }), "Project.apply");
  assert.equal(applied.operationId, operationId);
  assert.equal(applied.changed, true);
  assert.equal(applied.projectRevision, snapshot.projectRevision + 1);
  chain.snapshot = ok(project.snapshot(revision(applied)), "Project.snapshot");
  assertSnapshot(chain.snapshot, text, doc.documentRevision + 1);
  const read = ok(project.read({ ...revision(applied), sectionId: SECTION_ID, kind: "configuration", from: 0, to: text.length }), "Project.read");
  assert.equal(read.text, text);
  assert.equal(read.documentRevision, doc.documentRevision + 1);
}

export async function createAnalyzer(chain) {
  if (!existsSync(analyzerEntry)) {
    const error = new Error("Отсутствует src/analyzer/index.js");
    error.code = "MISSING_ANALYZER_ENTRY";
    throw error;
  }
  const { createAnalyzer } = await import(analyzerEntry.href);
  assert.equal(typeof createAnalyzer, "function");
  return ok(createAnalyzer({ catalog: chain.catalog }), "createAnalyzer");
}

// Каждый вариант получает свой Project и проходит свои контроли даже до появления Analyzer.
export async function variants(t, rows, run) {
  const missing = [];
  for (const row of rows) {
    const label = row[0];
    try {
      await run(...row);
      t.diagnostic(label + " — проверка завершена");
    } catch (err) {
      if (err.code !== "MISSING_ANALYZER_ENTRY") throw err;
      missing.push(label);
      t.diagnostic(label + " — контроль пройден, отсутствует src/analyzer/index.js");
    }
  }
  assert.equal(missing.length, 0, "Отсутствует src/analyzer/index.js: " + missing.join(", "));
}

export async function receiveSnapshot(analyzer, snapshot) {
  assert.equal(ok(await analyzer.snapshot(snapshot), "Analyzer.snapshot"), null);
}

export function circuit(definition, facts) {
  return ok(Engine.createCircuit(definition, facts), "Engine.createCircuit");
}

export async function simulation(definition, facts) {
  return ok(await circuit(definition, facts).createSimulation(), "Circuit.createSimulation");
}

export async function checkF(definition, facts) {
  assert.equal(definition.networks.length, 2);
  assert.equal(definition.devices.length, 2);
  const [src, calc] = definition.devices;
  const [red] = src.output;
  const [green] = calc.output;
  assert.notEqual(red, green);
  const reference = buildDirectEngineReference(facts, definition.schemeId);
  const [wantSrc, wantCalc] = reference.devices;
  assert.deepEqual(src, { ...wantSrc, id: src.id, output: [red] });
  assert.deepEqual(calc, { ...wantCalc, id: calc.id, input: [red], output: [green] });
  assert.deepEqual(definition.networks.find((net) => net.id === red), { id: red, color: "red" });
  assert.deepEqual(definition.networks.find((net) => net.id === green), { id: green, color: "green" });
  const built = circuit(definition, facts);
  assert.deepEqual(ok(built.getConnections(red), "r.a"), [
    { networkId: red, deviceId: src.id, directions: ["out"] },
    { networkId: red, deviceId: calc.id, directions: ["in"] },
  ]);
  assert.deepEqual(ok(built.getConnections(green), "g.b"), [
    { networkId: green, deviceId: calc.id, directions: ["out"] },
  ]);
  const sim = ok(await built.createSimulation(), "simulation");
  assert.equal(ok(sim.read(red, SIGNAL_A), "t0 A"), 10);
  assert.equal(ok(sim.read(green, SIGNAL_B), "t0 B"), 0);
  ok(await sim.step(), "step");
  assert.equal(ok(sim.read(green, SIGNAL_B), "t1 B"), 20);
  assert.deepEqual(ok(sim.getContributions(green, SIGNAL_B), "B от Calc"), [{ deviceId: calc.id, value: 20 }]);
}

export function assertPublication(analysis, snapshot) {
  assert.deepEqual(revision(analysis), revision(snapshot));
  assertUuid(analysis.analysisId);
  assert.ok(Array.isArray(analysis.diagnostics));
  for (const diagnostic of analysis.diagnostics) {
    assert.ok(["error", "warning", "info"].includes(diagnostic.level));
    assert.equal(typeof diagnostic.message, "string");
    assert.ok(diagnostic.message.trim());
  }
}

export function assertValid(analysis) {
  assert.equal(analysis.status, "valid");
  assertUuid(analysis.schemeId);
  assert.equal(analysis.definition.schemeId, analysis.schemeId);
  assert.ok(Array.isArray(analysis.symbols));
  assert.ok(Array.isArray(analysis.sources));
  assert.ok(analysis.diagnostics.every((d) => d.level !== "error"));
}

export function assertInvalid(analysis) {
  assert.equal(analysis.status, "invalid");
  for (const field of ["schemeId", "definition", "symbols", "sources"]) {
    assert.ok(!Object.hasOwn(analysis, field), "Частичная публикация " + field);
  }
  assert.ok(analysis.diagnostics.some((d) => d.level === "error"));
}

function startsIn(coverage) {
  const script = coverage.result.find((script) => script.url === simulationEntry);
  const start = script?.functions.find((fn) => fn.functionName === "createSimulation");
  return start?.ranges[0].count ?? 0;
}

// Условная точка останова записывает аргументы настоящего метода и сразу продолжает выполнение.
async function watchCircuit(session, key, calls) {
  globalThis[key] = {
    method: Engine.createCircuit,
    record(definition, facts) { calls.push(structuredClone({ definition, facts })); },
  };
  await session.post("Debugger.enable");
  const access = "globalThis[" + JSON.stringify(key) + "]";
  const { result } = await session.post("Runtime.evaluate", { expression: access + ".method" });
  await session.post("Debugger.setBreakpointOnFunctionCall", {
    objectId: result.objectId,
    condition: "(" + access + ".record(arguments[0], arguments[1]), false)",
  });
}

// Калибровка и вызовы эталонов снаружи action исключаются из окна наблюдения.
export async function withoutSimulation(facts, action, requireCircuit = false) {
  const session = new Session();
  const key = "analyzer-test-" + randomUUID();
  const calls = [];
  session.connect();
  try {
    if (requireCircuit) await watchCircuit(session, key, calls);
    await session.post("Profiler.enable");
    await session.post("Profiler.startPreciseCoverage", { callCount: true, detailed: false });
    const calibration = buildDirectEngineReference(facts);
    await simulation(calibration, facts);
    if (requireCircuit) {
      assert.deepEqual(calls, [{ definition: calibration, facts }], "калибровка Engine.createCircuit");
      calls.length = 0;
    }
    assert.equal(startsIn(await session.post("Profiler.takePreciseCoverage")), 1, "положительный контроль запуска");
    const result = await action();
    assert.equal(startsIn(await session.post("Profiler.takePreciseCoverage")), 0, "Analyzer запустил Simulation");
    if (requireCircuit) {
      assert.ok(calls.length > 0, "Analyzer не вызвал Engine.createCircuit");
      const publication = ok(result, "Analyzer.analyze");
      assert.ok(calls.some((call) => isDeepStrictEqual(call, { definition: publication.definition, facts })),
        "Engine.createCircuit не получил опубликованную Definition и полные Facts");
    }
    return result;
  } finally {
    session.disconnect();
    delete globalThis[key];
  }
}

export async function analyze(analyzer, chain, requireCircuit = false) {
  const { snapshot, catalog } = chain;
  const analysis = ok(await withoutSimulation(chain.facts, () =>
    analyzer.analyze(revision(snapshot), catalog.profile, catalog.version), requireCircuit), "Analyzer.analyze");
  assertPublication(analysis, snapshot);
  return analysis;
}

export async function restoreF(analyzer, chain) {
  replaceText(chain, BASE_CONFIGURATION);
  await receiveSnapshot(analyzer, chain.snapshot);
  const restored = await analyze(analyzer, chain, true);
  assertValid(restored);
  assert.deepEqual(restored.diagnostics, []);
  await checkF(restored.definition, chain.facts);
}
