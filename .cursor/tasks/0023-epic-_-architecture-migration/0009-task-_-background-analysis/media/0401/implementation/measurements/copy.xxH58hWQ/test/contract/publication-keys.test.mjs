/** Контракт канонических ключей сетей (A1) в публикациях. */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import { publicationNavigationTargets } from "../../src/modules/publications/application/connections.mjs";
import {
  buildSourceTargetIndex,
  normalizePublicationIdentity,
} from "../../src/modules/publications/application/identity.mjs";
import { navigationTargetsOracle } from "../fixtures/publications/connections-oracle.mjs";
import {
  networkKeysFromOutputLinks,
  networkKeysFromPlan,
  networkKeysFromTopologyNetworks,
  networkKeyId,
  canonicalNetworkKeyA1,
  stableKeysForWires,
} from "../fixtures/publications/a1-oracle.mjs";
import {
  PUBLICATION_KEYS_TEST_PATH,
  PUBLICATIONS_TEST_PATH,
  RUNNER_AREA,
} from "../fixtures/publications/expected.mjs";
import {
  constant,
  producersFromConfig,
  producersFromSections,
  pub06AfterNeighborEdits,
  pub06AfterOwnerAndRename,
  pub06AfterOwnerShuffle,
  pub06Baseline,
  pub06GlobalOwnerBaseline,
  pub03EventTargetsProducers,
} from "../fixtures/publications/scenarios.mjs";
import { compareWirePlans } from "../../src/section-compile.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

function assertNormalizedMatchesOracle(normalized, producers, baselineKeys) {
  const oraclePlan = networkKeysFromPlan(producers.publicPlan);
  const oracleTopology = networkKeysFromTopologyNetworks(producers.publicNetworks);
  const oracleLinks = networkKeysFromOutputLinks(producers.outputLinks, producers.publicPlan);

  for (const wire of normalized.planWires) {
    assert.ok(wire.networkKey, "у провода плана должен быть networkKey");
    assert.equal(wire.networkKey, oraclePlan.get(wire.id));
    if (baselineKeys?.has(wire.id)) {
      assert.equal(wire.networkKey, baselineKeys.get(wire.id));
    }
  }
  for (const row of normalized.topologyNetworks) {
    assert.ok(row.networkKey);
    const expected = oracleTopology.find((item) => item.internalId === row.internalId);
    assert.ok(expected);
    assert.equal(row.networkKey, expected.networkKey);
  }
  for (const link of normalized.outputLinks) {
    assert.ok(link.networkKey);
    const expected = oracleLinks.find((item) => item.networkId === link.networkId);
    assert.ok(expected);
    assert.equal(link.networkKey, expected.networkKey);
  }
}

test("реестр 0002 — publication-keys и publications в области network-panel", () => {
  for (const testPath of [PUBLICATION_KEYS_TEST_PATH, PUBLICATIONS_TEST_PATH]) {
    const entry = registryEntry(testPath);
    assert.ok(entry, `нет записи реестра для ${testPath}`);
    assert.ok(
      entry.areas.includes(RUNNER_AREA),
      `${testPath} должен иметь область ${RUNNER_AREA}`,
    );
  }
});

test("PUB-03.03 — именованное событие и явные привязки: цели навигации без wire.id", () => {
  const producers = pub03EventTargetsProducers();
  assert.equal(producers.compiled.ok, true, producers.compiled.diagnostics?.map((item) => item.message).join("\n"));
  const sourceIndex = buildSourceTargetIndex(producers.compiled, { sessionId: "pub-03-nav" });
  const bundle = {
    launchPath: producers.launchPath,
    publicPlan: producers.publicPlan,
    outputLinks: producers.outputLinks,
  };
  const targets = publicationNavigationTargets(bundle, sourceIndex);
  const oracle = navigationTargetsOracle(producers.publicPlan, producers.outputLinks, sourceIndex);

  const stripWire = (rows) => rows.map((row) => ({
    targetKey: row.targetKey,
    sectionId: row.sectionId,
    name: row.name,
    kind: row.kind,
    color: row.color,
    networkKey: row.networkKey,
    view: row.view,
    bindingId: row.bindingId ?? null,
  }));
  assert.deepEqual(stripWire(targets), stripWire(oracle));

  for (const row of targets) {
    assert.equal("wireId" in row, false);
    assert.equal("networkId" in row, false);
  }

  const named = targets.filter((row) => row.name === "named");
  const paired = targets.filter((row) => row.name === "paired");
  assert.ok(named.length >= 1);
  assert.ok(paired.length >= 2);
  for (const row of named) {
    assert.equal(row.bindingId, null);
  }
  assert.ok(paired.some((row) => row.bindingId === "b_out" && row.color === "green"));
  assert.ok(paired.some((row) => row.bindingId === "b_in" && row.color === "red"));
});

test("PUB-06.01 — вставка сети и сосед меняют n*, ключи неизменившихся сетей прежние", () => {
  const baseline = pub06Baseline();
  const before = producersFromSections(baseline);
  const baselineKeys = networkKeysFromPlan(before.publicPlan);

  const afterSnapshot = pub06AfterNeighborEdits(baseline);
  const after = producersFromSections(afterSnapshot);

  const northBefore = before.publicPlan.wires.find((w) => w.sectionId === "s1" && w.name === "green_1");
  const northAfter = after.publicPlan.wires.find((w) => w.sectionId === "s1" && w.name === "green_1");
  const southBefore = before.publicPlan.wires.find((w) => w.sectionId === "s2");
  assert.ok(northBefore && northAfter && southBefore);
  assert.equal(after.publicPlan.wires.some((w) => w.sectionId === "s2"), false);
  assert.ok(after.publicPlan.wires.some((w) => w.name === "green_3"));
  assert.notEqual(southBefore.id, northAfter.id, "внутренние n* перераспределены после правок");

  const stable = stableKeysForWires(after.publicPlan, { s1: ["green_1"] });
  assert.equal(stable.get("s1:green_1"), baselineKeys.get(northBefore.id));

  const sectionBundle = normalizePublicationIdentity({
    publicPlan: after.publicPlan,
    publicNetworks: after.publicNetworks,
    outputLinks: after.outputLinks,
    launchPath: after.launchPath,
  });
  const configText = `${constant("solo", "green_1", 1)}`;
  const configProducers = producersFromConfig(configText);
  const configBundle = normalizePublicationIdentity({
    publicPlan: configProducers.publicPlan,
    publicNetworks: configProducers.publicNetworks,
    outputLinks: configProducers.outputLinks,
    launchPath: configProducers.launchPath,
  });

  assertNormalizedMatchesOracle(sectionBundle, after, baselineKeys);
  assertNormalizedMatchesOracle(configBundle, configProducers, null);
});

test("PUB-06.02 — смена владельца global и переименование: owner отдельно, rename remove/upsert", () => {
  const baseline = pub06GlobalOwnerBaseline();
  const before = producersFromSections(baseline);
  const globalBefore = before.publicPlan.wires.find((w) => w.scope === "global" && w.name === "green_1");
  assert.ok(globalBefore);
  const keyBefore = networkKeyId(canonicalNetworkKeyA1(globalBefore));

  const shuffled = pub06AfterOwnerShuffle(baseline);
  const mid = producersFromSections(shuffled);
  const globalMid = mid.publicPlan.wires.find((w) => w.scope === "global" && w.name === "green_1");
  assert.ok(globalMid);
  assert.equal(networkKeyId(canonicalNetworkKeyA1(globalMid)), keyBefore);
  assert.notEqual(globalMid.ownerSectionId, globalBefore.ownerSectionId);

  const normalizedOwner = normalizePublicationIdentity({
    publicPlan: mid.publicPlan,
    publicNetworks: mid.publicNetworks,
    outputLinks: mid.outputLinks,
    launchPath: mid.launchPath,
  });
  const ownerRow = normalizedOwner.planWires.find((w) => w.scope === "global" && w.name === "green_1");
  assert.ok(ownerRow);
  assert.equal(ownerRow.networkKey, keyBefore);
  assert.equal(ownerRow.ownerSectionId, globalMid.ownerSectionId);

  const mutated = pub06AfterOwnerAndRename(baseline);
  const after = producersFromSections(mutated);
  const globalAfter = after.publicPlan.wires.find((w) => w.scope === "global" && w.name === "green_2");
  assert.ok(globalAfter);
  assert.notEqual(networkKeyId(canonicalNetworkKeyA1(globalAfter)), keyBefore);

  const normalized = normalizePublicationIdentity({
    publicPlan: after.publicPlan,
    publicNetworks: after.publicNetworks,
    outputLinks: after.outputLinks,
    launchPath: after.launchPath,
  });
  const globalRow = normalized.planWires.find((w) => w.name === "green_2" && w.scope === "global");
  assert.ok(globalRow?.networkKey);

  const diff = compareWirePlans(before.publicPlan, after.publicPlan);
  const renamedFrom = diff.find((item) => item.kind === "removed" && item.wire.name === "green_1" && item.wire.scope === "global");
  const renamedTo = diff.find((item) => item.kind === "added" && item.wire.name === "green_2");
  assert.ok(renamedFrom, "переименование даёт удаление старого ключа");
  assert.ok(renamedTo, "переименование даёт добавление нового ключа");
});