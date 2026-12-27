import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFileSync } from "node:fs";
import { readFile as readFilePromises } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEMO_NAME_A,
  DOCUMENT_ORDER_IDS,
  S9_CONFIGURATION,
  buildContentTemplate,
  assertUuid,
  assertSnapshotABaseline,
  assertContentClosed,
  independentChildrenF2Page,
  independentReadExpectations,
} from "./document-expectations.mjs";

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

const RESULT_TOP_KEYS_OK = ["ok", "value"];
const RESULT_TOP_KEYS_FAIL = ["error", "ok"];
const FAULT_KEYS = ["code", "path", "source", "deviceId", "tick", "retryable", "detail"];

export function assertClosedKeys(record, allowed) {
  const keys = Object.keys(record).sort((a, b) => a.localeCompare(b, "en"));
  const expected = [...allowed].sort((a, b) => a.localeCompare(b, "en"));
  assert.deepEqual(keys, expected);
}

export function assertResultShape(result) {
  assert.equal(typeof result, "object");
  assert.notEqual(result, null);
  assert.equal(typeof result.ok, "boolean");
  if (result.ok) {
    assertClosedKeys(result, RESULT_TOP_KEYS_OK);
    assert.equal(result.error, undefined);
  } else {
    assertClosedKeys(result, RESULT_TOP_KEYS_FAIL);
    assert.equal(result.value, undefined);
    assert.ok(result.error);
    assert.equal(typeof result.error.code, "string");
    assert.equal(typeof result.error.retryable, "boolean");
    const keys = Object.keys(result.error);
    assert.ok(keys.every((key) => FAULT_KEYS.includes(key)));
  }
}

export function assertReadResult(actual, expected) {
  assertClosedKeys(actual, [
    "documentRevision",
    "from",
    "kind",
    "sectionId",
    "text",
    "to",
  ]);
  assert.deepEqual(actual, expected);
}

export function assertNodeInfoClosed(item) {
  const base = ["id", "name", "parentId", "type"];
  const allowed =
    item.type === "folder" ? [...base, "childCount"] : [...base, "scope"];
  assertClosedKeys(item, allowed);
}

/** Должны бросить AssertionError, если наблюдатель чувствителен. Сценарные — через loadCreateProject(..., scenarioCounterexample). */
export function counterexampleFaultCodeMismatch() {
  assertFault({ ok: false, error: { code: "not-ready", retryable: false } }, "invalid-input");
}

export function counterexampleReadAddressPoisoned() {
  const expected = {
    sectionId: "s9",
    kind: "configuration",
    documentRevision: 0,
    from: 0,
    to: 4,
    text: S9_CONFIGURATION,
  };
  const poisoned = { ...expected, sectionId: "s1", kind: "code" };
  assertReadResult(poisoned, expected);
}

export function counterexampleDuplicateIdAccepted() {
  assertFault({ ok: true, value: { sessionId: "leak" } }, "duplicate-id");
}

export function counterexampleStaleMislabeled() {
  assertFault({ ok: false, error: { code: "stale", retryable: false } }, "invalid-input");
}

export function counterexampleReadKindOnBaseline(baselineRead) {
  const poisoned = structuredClone(baselineRead);
  poisoned.kind = "code";
  assertReadResult(poisoned, baselineRead);
}

export function counterexampleChildrenPagePoisoned() {
  const expected = independentChildrenF2Page(2);
  const poisoned = structuredClone(expected);
  poisoned.items[0].internalIndex = 0;
  assertChildrenPage(poisoned, expected);
}

export function counterexampleSnapshotContentExtra() {
  const poisoned = structuredClone(
    buildContentTemplate({
      id: "00000000-0000-4000-8000-00000000a001",
      name: DEMO_NAME_A,
      profile: "base",
      factorioVersion: "2.1.24",
    }),
  );
  poisoned.internalIndex = 1;
  assertContentClosed(poisoned);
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

export async function importCatalog() {
  const href = new URL("../../../src/catalog/index.js", import.meta.url).href;
  const mod = await import(href);
  assert.ok(mod.Catalog?.open, "ожидался Catalog.open");
  return mod.Catalog;
}

export function makeCatalogLoader(profile, options = {}) {
  const pair = CATALOG_PAIRS[profile];
  const main = options.main ?? JSON.parse(readFileSync(path.join(repoRoot, pair.main), "utf8"));
  const qualities =
    options.qualities ?? JSON.parse(readFileSync(path.join(repoRoot, pair.qualities), "utf8"));
  async function load(relPath) {
    if (relPath === pair.main) return structuredClone(main);
    if (relPath === pair.qualities) return structuredClone(qualities);
    throw new Error(`unexpected catalog path: ${relPath}`);
  }
  return { load, pair, main, qualities };
}

export async function openCatalogProfile(profile, options = {}) {
  const Catalog = await importCatalog();
  const { load } = makeCatalogLoader(profile, options);
  return unwrapOk(await Catalog.open(profile, load));
}

export async function loadCreateProject(t, criterion, observeGood, scenarioCounterexample) {
  observeGood();
  assert.throws(
    () => assertResultShape({ ok: true, value: {}, leaked: true }),
    { code: "ERR_ASSERTION" },
    `оболочка Result нечувствительна — ${criterion}`,
  );
  if (scenarioCounterexample !== undefined) {
    assert.throws(
      () => scenarioCounterexample(),
      { code: "ERR_ASSERTION" },
      `наблюдатель сценария не отверг контрпример — ${criterion}`,
    );
    t.diagnostic(`Контрпример сценария — ${criterion}`);
  }
  const entry = fileURLToPath(new URL("../../../src/project/index.js", import.meta.url));
  assert.ok(existsSync(entry), `createProject отсутствует — ${criterion}`);
  const mod = await import(pathToImportHref(entry));
  assert.equal(typeof mod.createProject, "function");
  return mod.createProject;
}

function pathToImportHref(absolute) {
  return pathToFileURL(absolute).href;
}

import { pathToFileURL } from "node:url";

export async function openSessionA(instance, contentId, version, profile = "base") {
  const content = buildContentTemplate({
    id: contentId,
    name: DEMO_NAME_A,
    profile,
    factorioVersion: version,
  });
  const opened = instance.open(content);
  const snapshot = unwrapOk(opened);
  assertUuid(snapshot.projectId);
  assertUuid(snapshot.sessionId);
  assert.equal(snapshot.projectId, contentId);
  assert.equal(snapshot.projectRevision, 0);
  assertDocumentsIndependently(snapshot);
  return { snapshot, content, R0: scopeFromSnapshot(snapshot) };
}

export function scopeFromSnapshot(snapshot) {
  return {
    projectId: snapshot.projectId,
    sessionId: snapshot.sessionId,
    projectRevision: snapshot.projectRevision,
  };
}

export function assertDocumentsIndependently(snapshot) {
  assert.equal(snapshot.documents.length, DOCUMENT_ORDER_IDS.length);
  for (let index = 0; index < DOCUMENT_ORDER_IDS.length; index += 1) {
    assert.deepEqual(
      { sectionId: snapshot.documents[index].sectionId, kind: snapshot.documents[index].kind },
      DOCUMENT_ORDER_IDS[index],
    );
    assert.equal(snapshot.documents[index].documentRevision, 0);
  }
}

export function assertBaselineS9Configuration(instance, R0, expected = S9_CONFIGURATION) {
  const baseline = unwrapOk(instance.read({
    ...R0,
    sectionId: "s9",
    kind: "configuration",
    from: 0,
    to: 4,
  }));
  assertReadResult(baseline, {
    sectionId: "s9",
    kind: "configuration",
    documentRevision: 0,
    from: 0,
    to: 4,
    text: expected,
  });
  return baseline;
}

export function assertFolderNodeInfo(item, { id, name, parentId, childCount }) {
  assertNodeInfoClosed(item);
  assert.equal(item.type, "folder");
  assert.equal(item.id, id);
  assert.equal(item.name, name);
  assert.equal(item.parentId, parentId);
  assert.equal(item.childCount, childCount);
}

export function assertSectionNodeInfo(item, { id, name, parentId, scope }) {
  assertNodeInfoClosed(item);
  assert.equal(item.type, "section");
  assert.equal(item.id, id);
  assert.equal(item.name, name);
  assert.equal(item.parentId, parentId);
  assert.equal(item.scope, scope);
}

export function assertChildrenPage(page, expected) {
  assertClosedKeys(page, ["items", "total"]);
  assert.equal(page.total, expected.total);
  assert.equal(page.items.length, expected.items.length);
  for (let index = 0; index < expected.items.length; index += 1) {
    const item = page.items[index];
    const exp = expected.items[index];
    if (exp.type === "folder") {
      assertFolderNodeInfo(item, exp);
    } else {
      assertSectionNodeInfo(item, exp);
    }
    assert.deepEqual(item, exp);
  }
}

export function assertActiveAUnchanged(instance, R0, contentId, version, profile = "base") {
  const snap = unwrapOk(instance.snapshot(R0));
  assertSnapshotABaseline(snap, {
    contentId,
    version,
    profile,
    sessionId: R0.sessionId,
  });
  const reads = independentReadExpectations();
  const s9cfg = unwrapOk(instance.read({
    ...R0,
    sectionId: "s9",
    kind: "configuration",
    from: 0,
    to: 4,
  }));
  assertReadResult(s9cfg, {
    sectionId: "s9",
    kind: "configuration",
    documentRevision: 0,
    from: reads.s9configuration.from,
    to: reads.s9configuration.to,
    text: reads.s9configuration.text,
  });
}

export function baseReadS9Configuration(R0, overrides = {}) {
  return {
    projectId: R0.projectId,
    sessionId: R0.sessionId,
    projectRevision: R0.projectRevision,
    sectionId: "s9",
    kind: "configuration",
    from: 0,
    to: 4,
    ...overrides,
  };
}

export async function runVariants(t, cases, run) {
  assert.ok(cases.length > 0);
  const failures = [];
  for (const item of cases) {
    const name = item[0];
    const args = item.slice(1);
    try {
      await run(name, ...args);
      t.diagnostic(`${t.name} PASS ${name}`);
    } catch (error) {
      t.diagnostic(`${t.name} FAIL ${name} — ${error.message}`);
      failures.push(error);
    }
  }
  if (failures.length > 0) throw failures[0];
}

export async function readJson(rel) {
  return JSON.parse(await readFilePromises(path.join(repoRoot, rel), "utf8"));
}