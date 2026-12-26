import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { readFile as readFilePromises } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  BASE_CONFIGURATION,
  BASE_DOCUMENT_ORDER,
  BASE_EVENTS,
  SECTION_ID,
  buildTree,
} from "./baseline.mjs";
import {
  BASE_ENGINE_TICK1_B,
  SIGNAL_A,
  SIGNAL_B,
  WATER_BARREL_ITEM,
  WATER_BARREL_RECIPE,
  assertUuid,
  buildDirectEngineReference,
  utf16Span,
  utf16SpanOccurrence,
} from "./expectations.mjs";

/** Корень репозитория при установке в `test/fixtures/analyzer/`. */
export const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);

const CATALOG_PAIRS = {
  base: {
    main: "data/signal-catalog/2.1.24/base.json",
    qualities: "data/signal-catalog/2.1.24/base-qualities.json",
  },
  "space-age": {
    main: "data/signal-catalog/2.1.24/space-age.json",
    qualities: "data/signal-catalog/2.1.24/space-age-qualities.json",
  },
};

export function unwrapOk(result, label) {
  assert.equal(result?.ok, true, `${label} — ${result?.error?.code ?? ""}`);
  return result.value;
}

export function assertFault(result, code, label) {
  assert.equal(result?.ok, false, label);
  assert.equal(result?.error?.code, code, label);
}

export async function importCatalogModule() {
  const mod = await import(new URL("../../../src/catalog/index.js", import.meta.url).href);
  assert.ok(mod.Catalog?.open);
  return mod.Catalog;
}

export async function importEngineModule() {
  const mod = await import(new URL("../../../src/engine/index.js", import.meta.url).href);
  assert.ok(mod.Engine);
  return mod.Engine;
}

export function makeCatalogLoader(profile, options = {}) {
  const pair = CATALOG_PAIRS[profile];
  const main = options.main ?? JSON.parse(readFileSync(path.join(repoRoot, pair.main), "utf8"));
  const qualities =
    options.qualities ?? JSON.parse(readFileSync(path.join(repoRoot, pair.qualities), "utf8"));
  return {
    async load(relPath) {
      if (relPath === pair.main) return structuredClone(main);
      if (relPath === pair.qualities) return structuredClone(qualities);
      throw new Error(`unexpected catalog path: ${relPath}`);
    },
  };
}

export async function openCatalog(profile = "base", options = {}) {
  const Catalog = await importCatalogModule();
  return unwrapOk(await Catalog.open(profile, makeCatalogLoader(profile, options).load), `Catalog.open(${profile})`);
}

export async function loadCreateProject(t, criterion, observeGood = () => {}, observeBad = () => {
  throw new Error("control");
}) {
  observeGood();
  assert.throws(() => observeBad(), { code: "ERR_ASSERTION" });
  t.diagnostic(`Контрпример выявлен — ${criterion}`);
  const entry = fileURLToPath(new URL("../../../src/project/index.js", import.meta.url));
  assert.ok(existsSync(entry), `createProject отсутствует — ${criterion}`);
  const mod = await import(pathToFileURL(entry).href);
  assert.equal(typeof mod.createProject, "function");
  return mod.createProject;
}

export async function loadCreateAnalyzer(t, criterion) {
  const entry = fileURLToPath(new URL("../../../src/analyzer/index.js", import.meta.url));
  assert.ok(existsSync(entry), `createAnalyzer отсутствует — ${criterion}`);
  const mod = await import(pathToFileURL(entry).href);
  assert.equal(typeof mod.createAnalyzer, "function", criterion);
  return mod.createAnalyzer;
}

export function buildContent({ profile, version, configuration, events = BASE_EVENTS, name = "Demo" }) {
  return {
    id: randomUUID(),
    name,
    profile,
    factorioVersion: version,
    tree: buildTree(configuration, events),
  };
}

export function scopeFromSnapshot(snapshot) {
  return {
    projectId: snapshot.projectId,
    sessionId: snapshot.sessionId,
    projectRevision: snapshot.projectRevision,
  };
}

export function configurationTextLength(snapshot) {
  const section = snapshot.content.tree.find((node) => node.id === SECTION_ID);
  assert.equal(typeof section?.configuration, "string", "configuration в content.tree");
  return section.configuration.length;
}

export function readWholeConfiguration(project, R, snapshot) {
  const to = configurationTextLength(snapshot);
  return unwrapOk(
    project.read({
      ...R,
      sectionId: SECTION_ID,
      kind: "configuration",
      from: 0,
      to,
    }),
    "read whole configuration",
  );
}

export function assertBaselineDocuments(snapshot) {
  assert.equal(snapshot.documents.length, BASE_DOCUMENT_ORDER.length);
  for (let index = 0; index < BASE_DOCUMENT_ORDER.length; index += 1) {
    assert.deepEqual(
      { sectionId: snapshot.documents[index].sectionId, kind: snapshot.documents[index].kind },
      BASE_DOCUMENT_ORDER[index],
    );
  }
}

export function assertUntouchedDocumentsRevisionZero(snapshot, touchedConfiguration = true) {
  for (const doc of snapshot.documents) {
    if (doc.kind === "events" || doc.sectionId !== SECTION_ID) {
      assert.equal(doc.documentRevision, 0, `не затронутый D ${doc.kind}`);
    } else if (!touchedConfiguration) {
      assert.equal(doc.documentRevision, 0, "configuration не менялся");
    }
  }
}

export async function openProjectWithConfiguration(
  t,
  criterion,
  configuration,
  profile = "base",
) {
  const catalog = await openCatalog(profile);
  const createProject = await loadCreateProject(t, criterion);
  const project = unwrapOk(createProject({ version: catalog.version }), "createProject");
  const content = buildContent({ profile, version: catalog.version, configuration });
  const snapshot = unwrapOk(project.open(content), "open");
  assertBaselineDocuments(snapshot);
  const R = scopeFromSnapshot(snapshot);
  const read = readWholeConfiguration(project, R, snapshot);
  assert.equal(read.text, configuration);
  return {
    catalog,
    project,
    snapshot,
    R,
    content,
    facts: unwrapOk(catalog.getEngineData(), "facts"),
    configurationRevision: read.documentRevision,
  };
}

export async function openBaselineProject(t, criterion, profile = "base") {
  const catalog = await openCatalog(profile);
  const createProject = await loadCreateProject(
    t,
    criterion,
    () => {
      assert.equal(catalog.version, "2.1.24");
      assert.equal(unwrapOk(catalog.getByKey("item", "ironPlate"), "item key").id, "item/iron-plate");
      assert.equal(unwrapOk(catalog.getByKey("recipe", "ironPlate"), "recipe key").id, "recipe/iron-plate");
      runCatalogWaterBarrelControl(catalog);
    },
    () => assert.equal(catalog.version, "0"),
  );
  const project = unwrapOk(createProject({ version: catalog.version }), "createProject");
  const content = buildContent({ profile, version: catalog.version, configuration: BASE_CONFIGURATION });
  const snapshot = unwrapOk(project.open(content), "open");
  assertBaselineDocuments(snapshot);
  const R = scopeFromSnapshot(snapshot);
  const read = readWholeConfiguration(project, R, snapshot);
  assert.equal(read.text, BASE_CONFIGURATION);
  return {
    catalog,
    project,
    snapshot,
    R,
    content,
    facts: unwrapOk(catalog.getEngineData(), "facts"),
    configurationRevision: read.documentRevision,
  };
}

export function replaceConfiguration(project, R, nextText) {
  const snapshot = unwrapOk(project.snapshot(R), "snapshot before patch");
  const read = readWholeConfiguration(project, R, snapshot);
  const applyPath = pathToFileURL(
    fileURLToPath(new URL("../../../src/project/index.js", import.meta.url)),
  );
  assert.ok(existsSync(fileURLToPath(applyPath)), "Project.apply отсутствует");
  const applied = project.apply({
    ...R,
    operationId: randomUUID(),
    change: {
      type: "text",
      patch: {
        sectionId: SECTION_ID,
        kind: "configuration",
        documentRevision: read.documentRevision,
        edits: [{ from: 0, to: read.text.length, insert: nextText }],
      },
    },
  });
  assert.equal(applied.ok, true, applied.error?.code ?? "apply");
  assert.equal(applied.value.changed, true);
  return {
    R: { ...R, projectRevision: applied.value.projectRevision },
    applied: applied.value,
    configurationRevision: applied.value.documents.find(
      (doc) => doc.sectionId === SECTION_ID && doc.kind === "configuration",
    )?.documentRevision,
  };
}

export async function createAnalyzerBound(catalog, criterion) {
  const createAnalyzer = await loadCreateAnalyzer({ diagnostic() {} }, criterion);
  return unwrapOk(createAnalyzer({ catalog }), "createAnalyzer");
}

export async function analyzeOnChain(chain, criterion) {
  const analyzer = await createAnalyzerBound(chain.catalog, criterion);
  unwrapOk(analyzer.snapshot(chain.snapshot), "analyzer.snapshot");
  const analysis = unwrapOk(
    await analyzer.analyze(chain.R, chain.content.profile, chain.catalog.version),
    "analyze",
  );
  return { analyzer, analysis };
}

async function applyConfigurationVariant(chain, configuration) {
  const replaced = replaceConfiguration(chain.project, chain.R, configuration);
  const next = {
    ...chain,
    R: replaced.R,
    configurationRevision: replaced.configurationRevision,
    snapshot: unwrapOk(chain.project.snapshot(replaced.R), "snapshot variant"),
  };
  const read = readWholeConfiguration(next.project, next.R, next.snapshot);
  assert.equal(read.text, configuration);
  return next;
}

export async function analyzeVariantFromBaseline(t, criterion, configuration, profile = "base") {
  const chain = await openBaselineProject(t, criterion, profile);
  const applied = await applyConfigurationVariant(chain, configuration);
  const { analyzer, analysis } = await analyzeOnChain(applied, criterion);
  return { ...applied, analyzer, analysis, configuration };
}

export async function applyAndAnalyzeOnChain(chain, criterion, configuration) {
  const applied = await applyConfigurationVariant(chain, configuration);
  const { analyzer, analysis } = await analyzeOnChain(applied, criterion);
  return { ...applied, analyzer, analysis, configuration };
}

export function assertInvalidAnalysis(analysis) {
  assert.equal(analysis.status, "invalid");
  assert.equal(analysis.definition, undefined);
  assert.equal(analysis.symbols, undefined);
  assert.equal(analysis.sources, undefined);
  assert.equal(analysis.schemeId, undefined);
}

export function assertValidAnalysisShape(analysis) {
  assert.equal(analysis.status, "valid");
  assertUuid(analysis.schemeId, "schemeId");
  assert.ok(analysis.definition);
  assert.ok(Array.isArray(analysis.symbols));
  assert.ok(Array.isArray(analysis.sources));
  assert.equal(analysis.definition.schemeId, analysis.schemeId);
}

export function findDiagnostic(analysis, code) {
  return analysis.diagnostics.find((item) => item.code === code);
}

export function assertDiagnosticSource(
  diagnostic,
  { sectionId, kind, configurationText, needle, documentRevision, occurrence, from, to },
) {
  assert.ok(diagnostic?.source, JSON.stringify(diagnostic));
  assert.equal(diagnostic.source.sectionId, sectionId);
  assert.equal(diagnostic.source.kind, kind);
  assert.equal(diagnostic.source.documentRevision, documentRevision);
  const span =
    from !== undefined && to !== undefined
      ? { from, to }
      : occurrence === undefined
        ? utf16Span(configurationText, needle)
        : utf16SpanOccurrence(configurationText, needle, occurrence);
  assert.equal(diagnostic.source.from, span.from, JSON.stringify(diagnostic));
  assert.equal(diagnostic.source.to, span.to, JSON.stringify(diagnostic));
}

export function singleNetworkId(definition, color) {
  const matches = definition.networks.filter((network) => network.color === color);
  assert.equal(matches.length, 1, `одна сеть ${color}`);
  return matches[0].id;
}

export function deviceByType(definition, type) {
  const items = definition.devices.filter((device) => device.type === type);
  assert.equal(items.length, 1, `одно устройство type=${type}`);
  return items[0];
}

export function arithmeticMul(definition) {
  const matches = definition.devices.filter(
    (device) => device.type === "arithmetic" && device.operation === "MUL",
  );
  assert.ok(matches.length >= 1, "ожидался arithmetic MUL");
  return matches[0];
}

export async function assertNoSimulationFromAnalysis(analysis, facts, label) {
  if (analysis.status !== "valid") {
    assertInvalidAnalysis(analysis);
    return;
  }
  const Engine = await importEngineModule();
  const circuit = unwrapOk(Engine.createCircuit(analysis.definition, facts), label);
  assert.ok(circuit);
}

export async function restoreAndAnalyzeBaseline(chain, criterion) {
  const { R } = replaceConfiguration(chain.project, chain.R, BASE_CONFIGURATION);
  const snapshot = unwrapOk(chain.project.snapshot(R), "project.snapshot after restore");
  assertUntouchedDocumentsRevisionZero(snapshot, true);
  const analyzer = await createAnalyzerBound(chain.catalog, criterion);
  unwrapOk(analyzer.snapshot(snapshot), "analyzer.snapshot restore");
  const restored = unwrapOk(
    await analyzer.analyze(R, chain.content.profile, chain.catalog.version),
    "analyze restore",
  );
  assertValidAnalysisShape(restored);
  for (const doc of snapshot.documents) {
    if (doc.kind === "events") assert.equal(doc.documentRevision, 0);
  }
  const kept = readWholeConfiguration(chain.project, R, snapshot);
  assert.equal(kept.text, BASE_CONFIGURATION);
  return { R, snapshot, analysis: restored };
}

export async function assertInvalidVariantThenRestore(
  t,
  criterion,
  configuration,
  profile = "base",
  expectedCode,
  sourceNeedle,
  sourceOccurrence,
  sourceFrom,
  sourceTo,
) {
  const chain = await analyzeVariantFromBaseline(t, criterion, configuration, profile);
  assertInvalidAnalysis(chain.analysis);
  if (expectedCode) {
    const diagnostic = findDiagnostic(chain.analysis, expectedCode);
    assert.ok(diagnostic, `${criterion}: ${expectedCode}`);
    if (sourceNeedle !== undefined) {
      assertDiagnosticSource(diagnostic, {
        sectionId: SECTION_ID,
        kind: "configuration",
        configurationText: configuration,
        needle: sourceNeedle,
        documentRevision: chain.configurationRevision,
        occurrence: sourceOccurrence,
      });
    } else if (sourceFrom !== undefined && sourceTo !== undefined) {
      assertDiagnosticSource(diagnostic, {
        sectionId: SECTION_ID,
        kind: "configuration",
        configurationText: configuration,
        documentRevision: chain.configurationRevision,
        from: sourceFrom,
        to: sourceTo,
      });
    }
  }
  for (const doc of chain.snapshot.documents) {
    if (doc.kind === "events") {
      assert.equal(doc.documentRevision, 0, "events D стартовый 0");
    }
  }
  await assertNoSimulationFromAnalysis(chain.analysis, chain.facts, criterion);
  const restored = await restoreAndAnalyzeBaseline(chain, `${criterion} restore`);
  assertUntouchedDocumentsRevisionZero(restored.snapshot, true);
  return { chain, restored };
}

export async function runCatalogRecipeIronPlateControl(catalog) {
  assertFault(
    catalog.validateSignal({ type: "recipe", name: "iron-plate", quality: "normal" }),
    "unsupported-signal",
    "Recipe.ironPlate",
  );
}

export function runCatalogWaterBarrelControl(catalog) {
  const item = unwrapOk(catalog.getByKey("item", "waterBarrel"), "item waterBarrel");
  const recipe = unwrapOk(catalog.getByKey("recipe", "waterBarrel"), "recipe waterBarrel");
  assert.notEqual(item, null, "Item.waterBarrel");
  assert.notEqual(recipe, null, "Recipe.waterBarrel");
  assert.equal(item.key, "waterBarrel", "Item.waterBarrel key");
  assert.equal(recipe.key, "waterBarrel", "Recipe.waterBarrel key");
  assert.equal(item.type, WATER_BARREL_ITEM.type, "Item.waterBarrel type");
  assert.equal(recipe.type, WATER_BARREL_RECIPE.type, "Recipe.waterBarrel type");
  assert.equal(item.name, WATER_BARREL_ITEM.name, "Item.waterBarrel name");
  assert.equal(recipe.name, WATER_BARREL_RECIPE.name, "Recipe.waterBarrel name");
  assert.equal(item.id, "item/water-barrel", "Item.waterBarrel id");
  assert.equal(recipe.id, "recipe/water-barrel", "Recipe.waterBarrel id");
  assert.equal(item.key, recipe.key, "общий ключ waterBarrel");
  assert.equal(item.name, recipe.name, "общее имя water-barrel");
  assert.notEqual(item.type, recipe.type, "каналы item и recipe различны");
  assert.notEqual(item.id, recipe.id, "разные ID каналов barrel");
  assert.equal(item.labels?.ru, "Вода (бочка)", "Item.waterBarrel label");
  assert.equal(recipe.labels?.ru, "Наполнить бочку (Вода)", "Recipe.waterBarrel label");
}

export async function assertDirectEngineReference(facts, reference, label) {
  const Engine = await importEngineModule();
  const circuit = unwrapOk(Engine.createCircuit(reference, facts), label);
  const sim = unwrapOk(await circuit.createSimulation(), label);
  const redId = reference.networks.find((network) => network.color === "red").id;
  const greenId = reference.networks.find((network) => network.color === "green").id;
  assert.equal(unwrapOk(sim.read(redId, SIGNAL_A), `${label} t0 A`), 10);
  assert.equal(unwrapOk(sim.read(greenId, SIGNAL_B), `${label} t0 B`), 0);
  unwrapOk(await sim.step(), `${label} step`);
  assert.equal(unwrapOk(sim.read(greenId, SIGNAL_B), `${label} t1 B`), BASE_ENGINE_TICK1_B);
  const parts = unwrapOk(sim.getContributions(greenId, SIGNAL_B), `${label} contributions`);
  const calc = reference.devices.find((device) => device.type === "arithmetic");
  assert.ok(parts.some((part) => part.deviceId === calc.id && part.value === BASE_ENGINE_TICK1_B), label);
}

export async function observeBValueTamper(reference, facts) {
  const tampered = structuredClone(reference);
  tampered.devices.find((device) => device.type === "arithmetic").rightOperand.constant = 10;
  const Engine = await importEngineModule();
  const circuit = unwrapOk(Engine.createCircuit(tampered, facts), "B=10");
  const sim = unwrapOk(await circuit.createSimulation(), "B=10 sim");
  await sim.step();
  const greenId = tampered.networks.find((network) => network.color === "green").id;
  assert.notEqual(unwrapOk(sim.read(greenId, SIGNAL_B), "B=10 read"), BASE_ENGINE_TICK1_B);
}

export function buildDirectReferenceForFacts(facts) {
  return buildDirectEngineReference(facts, randomUUID());
}

export function networkIdsWithGreenInput(definition) {
  const arith = definition.devices.find(
    (device) => device.type === "arithmetic" && device.input.length >= 2,
  );
  assert.ok(arith, "arithmetic с двумя входами");
  const greenInputs = definition.networks.filter(
    (network) => network.color === "green" && arith.input.includes(network.id),
  );
  return { arith, greenInputs };
}