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
    const keys = Object.keys(result.error);
    assert.ok(keys.every((key) =>
      ["code", "path", "source", "deviceId", "tick", "retryable", "detail"].includes(key),
    ));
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

export async function loadCreateProject(t, criterion, observeGood, observeBad) {
  observeGood();
  assert.throws(() => observeBad(), { code: "ERR_ASSERTION" });
  t.diagnostic(`Контрпример выявлен — ${criterion}`);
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
  assert.equal(baseline.text, expected);
  return baseline;
}

export function assertFolderNodeInfo(item, { id, name, parentId, childCount }) {
  assert.equal(item.type, "folder");
  assert.equal(item.id, id);
  assert.equal(item.name, name);
  assert.equal(item.parentId, parentId);
  assert.equal(item.childCount, childCount);
  assert.equal(item.scope, undefined);
  assert.equal(item.configuration, undefined);
  assert.equal(item.events, undefined);
  assert.equal(item.children, undefined);
}

export function assertSectionNodeInfo(item, { id, name, parentId, scope }) {
  assert.equal(item.type, "section");
  assert.equal(item.id, id);
  assert.equal(item.name, name);
  assert.equal(item.parentId, parentId);
  assert.equal(item.scope, scope);
  assert.equal(item.childCount, undefined);
  assert.equal(item.configuration, undefined);
  assert.equal(item.events, undefined);
  assert.equal(item.children, undefined);
}

export function assertActiveAUnchanged(instance, R0, contentId, version, profile = "base") {
  assertSnapshotABaseline(unwrapOk(instance.snapshot(R0)), { contentId, version, profile });
  const reads = independentReadExpectations();
  const s9cfg = unwrapOk(instance.read({
    ...R0,
    sectionId: "s9",
    kind: "configuration",
    from: 0,
    to: 4,
  }));
  assert.equal(s9cfg.text, reads.s9configuration.text);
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