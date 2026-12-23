/** Контракт версий и атомарности Presentation (CT-04, CT-05). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import {
  PROJECTION_VERSIONS_STUB_MARKER,
  applyPresentationDelivery,
  createPresentationConsumer,
  filterPresentationSupplierDelivery,
} from "../../src/modules/network-presentation/application/index.mjs";
import {
  PROJECTION_VERSIONS_TEST_PATH,
  RUNNER_AREA,
} from "../fixtures/projection/expected.mjs";
import {
  deliveryPatch,
  deliverySnapshot,
  patchA10to11,
  patchA10to13,
  patchA11to12,
  patchA11to13,
  patchABaseGap,
  patchBadReorder,
  patchMissingParent,
  patchRemoveAndUpsertSameKey,
  patchRemoveParentAndTouchChild,
  patchSessionBFromA,
  patchValidFirstInvalidLast,
  patchValidRemoveParent,
  childNetworkKey,
  parentNetworkKey,
  SESSION_A,
  SESSION_B,
  snapshotSessionA,
  snapshotSessionB,
  treeFixtureSnapshot,
} from "../fixtures/projection/version-scenarios.mjs";
import {
  applyOracleSequence,
  createOraclePresentationConsumer,
  oracleApplyPresentationDelivery,
  oracleFilterPresentationSupplierDelivery,
  restoreConsumer,
} from "../fixtures/projection/versions-oracle.mjs";
import {
  assertConsumerMatchesFullRevision,
  buildCt06RevisionChain,
  patchWithCorruptSignalString,
  incrementalDeliveryForRevision,
  presentationPatchOracle,
} from "../fixtures/projection/incremental-oracle.mjs";
import {
  CT06_SESSION_A,
  CT06_SESSION_B,
} from "../fixtures/projection/incremental-scenarios.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

function view(consumer) {
  return {
    ready: consumer.ready,
    sessionId: consumer.sessionId,
    version: consumer.version,
    tick: consumer.tick,
    runState: consumer.runState,
    snapshot: consumer.snapshot ? structuredClone(consumer.snapshot) : null,
    journal: [...consumer.journal],
  };
}

function assertSameStatusAndState(product, oracleConsumer, productResult, oracleResult, label) {
  assert.equal(productResult.status, oracleResult.status, `${label}: status`);
  assert.deepEqual(view(product), oracleResult.consumer, `${label}: состояние`);
}

function applyBoth(product, oracle, delivery) {
  const oracleResult = oracleApplyPresentationDelivery(oracle, delivery);
  restoreConsumer(oracle, oracleResult.consumer);
  const productResult = applyPresentationDelivery(product, delivery);
  if (productResult.consumer) {
    restoreConsumer(product, productResult.consumer);
  }
  return { oracleResult, productResult };
}

function bootstrapSessionA(oracle, product, version = 10) {
  const snap = deliverySnapshot(snapshotSessionA(version), { confirmedSession: true });
  const result = applyBoth(product, oracle, snap);
  assert.equal(result.oracleResult.status, "applied");
  assertSameStatusAndState(product, oracle, result.productResult, result.oracleResult, "bootstrap");
}

test("реестр 0002 — projection-versions.test.mjs зарегистрирован в области network-panel", () => {
  const entry = registryEntry(PROJECTION_VERSIONS_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${PROJECTION_VERSIONS_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA));
});

test("CT-04.01 — A/v10→12, повторы и поздние v10/v11 ignored", () => {
  const oracle = createOraclePresentationConsumer();
  const product = createPresentationConsumer();
  bootstrapSessionA(oracle, product, 10);

  for (const patch of [patchA10to11(), patchA11to12()]) {
    const result = applyBoth(product, oracle, deliveryPatch(patch));
    assert.equal(result.oracleResult.status, "applied");
    assertSameStatusAndState(product, oracle, result.productResult, result.oracleResult, `patch→${patch.version}`);
  }
  assert.equal(oracle.version, 12);

  const repeat = applyBoth(product, oracle, deliveryPatch(patchA11to12()));
  assert.equal(repeat.oracleResult.status, "ignored");
  assertSameStatusAndState(product, oracle, repeat.productResult, repeat.oracleResult, "повтор v12");

  const lateSnap = applyBoth(product, oracle, deliverySnapshot(snapshotSessionA(10)));
  assert.equal(lateSnap.oracleResult.status, "ignored");
  assertSameStatusAndState(product, oracle, lateSnap.productResult, lateSnap.oracleResult, "поздний snapshot v10");

  const latePatch = applyBoth(product, oracle, deliveryPatch(patchA10to11()));
  assert.equal(latePatch.oracleResult.status, "ignored");
  assertSameStatusAndState(product, oracle, latePatch.productResult, latePatch.oracleResult, "поздний patch v11");
  assert.equal(oracle.version, 12);
  assert.deepEqual(oracle.journal, product.journal);
});

test("CT-04.02 — needs-snapshot до базы и восстановление полным v13", () => {
  const oracle = createOraclePresentationConsumer();
  const product = createPresentationConsumer();

  const beforeSnap = applyBoth(product, oracle, deliveryPatch(patchA10to11()));
  assert.equal(beforeSnap.oracleResult.status, "needs-snapshot");
  assertSameStatusAndState(product, oracle, beforeSnap.productResult, beforeSnap.oracleResult, "patch до снимка");

  bootstrapSessionA(oracle, product, 12);
  const gap = applyBoth(product, oracle, deliveryPatch(patchABaseGap()));
  assert.equal(gap.oracleResult.status, "needs-snapshot");
  assert.equal(oracle.version, 12);
  assertSameStatusAndState(product, oracle, gap.productResult, gap.oracleResult, "база 11 при current 12");

  const recover = applyBoth(product, oracle, deliverySnapshot(snapshotSessionA(13)));
  assert.equal(recover.oracleResult.status, "applied");
  assert.equal(oracle.version, 13);
  assertSameStatusAndState(product, oracle, recover.productResult, recover.oracleResult, "recovery v13");

  const foreign = applyBoth(product, oracle, deliveryPatch(patchSessionBFromA()));
  assert.equal(foreign.oracleResult.status, "needs-snapshot");
  assert.equal(oracle.version, 13);
  assertSameStatusAndState(product, oracle, foreign.productResult, foreign.oracleResult, "patch сессии B");
});

test("CT-04.03 — скачок 10→13, сессия B и фильтр поставщика", () => {
  const oracle = createOraclePresentationConsumer();
  const product = createPresentationConsumer();
  bootstrapSessionA(oracle, product, 10);

  const jump = applyBoth(product, oracle, deliveryPatch(patchA10to13()));
  assert.equal(jump.oracleResult.status, "applied");
  assert.equal(oracle.version, 13);
  assertSameStatusAndState(product, oracle, jump.productResult, jump.oracleResult, "скачок 10→13");

  const unconfirmedB = applyBoth(
    product,
    oracle,
    deliverySnapshot(snapshotSessionB(1)),
  );
  assert.equal(unconfirmedB.oracleResult.status, "ignored");
  assert.equal(oracle.sessionId, SESSION_A);
  assertSameStatusAndState(product, oracle, unconfirmedB.productResult, unconfirmedB.oracleResult, "B без подтверждения");

  const confirmedB = applyBoth(
    product,
    oracle,
    deliverySnapshot(snapshotSessionB(5), { confirmedSession: true }),
  );
  assert.equal(confirmedB.oracleResult.status, "applied");
  assert.equal(oracle.sessionId, SESSION_B);
  assert.equal(oracle.version, 5);
  assertSameStatusAndState(product, oracle, confirmedB.productResult, confirmedB.oracleResult, "B подтверждена");

  const supplierLateA = deliverySnapshot(snapshotSessionA(14));
  const oracleFilter = oracleFilterPresentationSupplierDelivery(SESSION_B, supplierLateA);
  const productFilter = filterPresentationSupplierDelivery(SESSION_B, supplierLateA);
  assert.equal(oracleFilter.deliver, false);
  assert.equal(productFilter.deliver, oracleFilter.deliver);
});

function initConsumer(consumer, snap) {
  consumer.ready = true;
  consumer.sessionId = snap.sessionId;
  consumer.version = snap.version;
  consumer.tick = snap.tick;
  consumer.runState = snap.runState;
  consumer.snapshot = structuredClone(snap);
  consumer.journal = [`snapshot@${snap.version}`];
}

test("CT-05.01 — invalid пакет и конверт без частичного коммита", () => {
  const snap = treeFixtureSnapshot();
  const oracle = createOraclePresentationConsumer();
  const product = createPresentationConsumer();
  initConsumer(oracle, snap);
  initConsumer(product, snap);

  const baselineOracle = view(oracle);
  const baselineProduct = view(product);

  const badPackage = applyBoth(product, oracle, deliveryPatch(patchValidFirstInvalidLast(snap)));
  assert.equal(badPackage.oracleResult.status, "invalid");
  assert.deepEqual(view(oracle), baselineOracle);
  assertSameStatusAndState(product, oracle, badPackage.productResult, badPackage.oracleResult, "неверная последняя op");

  const corruptEnvelope = { patch: patchA11to12() };
  const corruptOracle = oracleApplyPresentationDelivery(oracle, corruptEnvelope);
  const corruptProduct = applyPresentationDelivery(product, corruptEnvelope);
  assert.equal(corruptOracle.status, "invalid");
  assert.deepEqual(view(oracle), baselineOracle);
  assert.equal(corruptProduct.status, corruptOracle.status);

  const badVersion = deliveryPatch({
    ...patchA11to12(),
    sessionId: SESSION_A,
    baseVersion: 20,
    version: 20,
  });
  const versionOracle = oracleApplyPresentationDelivery(oracle, badVersion);
  const versionProduct = applyPresentationDelivery(product, badVersion);
  assert.equal(versionOracle.status, "invalid");
  assert.deepEqual(view(oracle), baselineOracle);
  assert.equal(versionProduct.status, versionOracle.status);
});

test("CT-05.02 — конфликты invalid и допустимое удаление родителя", () => {
  const snap = treeFixtureSnapshot();
  const oracle = createOraclePresentationConsumer();
  const product = createPresentationConsumer();
  initConsumer(oracle, snap);
  initConsumer(product, snap);

  const parentKey = parentNetworkKey(snap);
  const childKey = childNetworkKey(snap);
  const conflictCases = [
    { delivery: deliveryPatch(patchRemoveAndUpsertSameKey(snap, parentKey)), label: "remove+upsert ключа" },
    { delivery: deliveryPatch(patchRemoveParentAndTouchChild(snap)), label: "remove родителя и потомок" },
    { delivery: deliveryPatch(patchMissingParent(snap)), label: "чужой родитель" },
    { delivery: deliveryPatch(patchBadReorder(snap)), label: "ошибочный порядок" },
  ];

  for (const item of conflictCases) {
    const baseline = view(oracle);
    const result = applyBoth(product, oracle, item.delivery);
    assert.equal(result.oracleResult.status, "invalid", item.label);
    assert.deepEqual(view(oracle), baseline);
    assertSameStatusAndState(product, oracle, result.productResult, result.oracleResult, item.label);
  }

  const beforeRemove = view(oracle);
  const validRemove = applyBoth(product, oracle, deliveryPatch(patchValidRemoveParent(snap)));
  assert.equal(validRemove.oracleResult.status, "applied");
  assert.ok(!oracle.snapshot.groups[0].networks.some((n) => n.networkKey === parentKey));
  assert.ok(oracle.snapshot.groups[0].networks.some((n) => n.networkKey === childKey));
  assert.notDeepEqual(view(oracle), beforeRemove);
  assertSameStatusAndState(product, oracle, validRemove.productResult, validRemove.oracleResult, "удаление родителя");
});

async function runCt06Chain(oracle, product, sessionId) {
  const revisions = await buildCt06RevisionChain(sessionId);
  const bootstrap = deliverySnapshot(revisions[0].full, { confirmedSession: true });
  const boot = applyBoth(product, oracle, bootstrap);
  assert.equal(boot.oracleResult.status, "applied");
  assertConsumerMatchesFullRevision(oracle, revisions[0].full);
  assertSameStatusAndState(product, oracle, boot.productResult, boot.oracleResult, `${sessionId}/v10`);

  let previousFull = revisions[0].full;
  for (let index = 1; index < revisions.length; index += 1) {
    const { full } = revisions[index];
    const meta = { sessionId, baseVersion: full.version - 1 };
    const step = incrementalDeliveryForRevision(previousFull, full, meta);
    const delivery = step.type === "snapshot" ? deliverySnapshot(full) : deliveryPatch(step.patch);
    const result = applyBoth(product, oracle, delivery);
    assert.equal(result.oracleResult.status, "applied", `v${full.version}`);
    assertConsumerMatchesFullRevision(oracle, full);
    const independent = await buildCt06RevisionChain(sessionId);
    assert.deepEqual(
      view(oracle).snapshot,
      independent[index].full,
      `независимый снимок v${full.version}`,
    );
    assertSameStatusAndState(
      product,
      oracle,
      result.productResult,
      result.oracleResult,
      `${sessionId}→v${full.version}`,
    );
    previousFull = full;
  }
  return revisions;
}

test("CT-06.01 — A/v10: цепочка add/remove/fix/reorder/stale/back и полный снимок", async () => {
  const oracle = createOraclePresentationConsumer();
  const product = createPresentationConsumer();
  await runCt06Chain(oracle, product, CT06_SESSION_A);
  assert.equal(oracle.sessionId, CT06_SESSION_A);
  assert.equal(oracle.version, 16);
});

test("CT-06.02 — восстановление, сессия B и контроль искажённого значения", async () => {
  const oracle = createOraclePresentationConsumer();
  const product = createPresentationConsumer();
  const revisionsA = await runCt06Chain(oracle, product, CT06_SESSION_A);
  const beforeRestore = view(oracle);
  const finalFull = revisionsA[revisionsA.length - 1].full;
  const independentFinal = (await buildCt06RevisionChain(CT06_SESSION_A)).at(-1).full;
  assert.deepEqual(beforeRestore.snapshot, independentFinal);

  const snap15 = revisionsA.find((row) => row.full.version === 15)?.full;
  assert.ok(snap15, "ожидали ревизию v15");
  initConsumer(oracle, snap15);
  initConsumer(product, snap15);
  const restore = applyBoth(product, oracle, deliverySnapshot(finalFull));
  assert.equal(restore.oracleResult.status, "applied");
  assertConsumerMatchesFullRevision(oracle, finalFull);
  assertSameStatusAndState(product, oracle, restore.productResult, restore.oracleResult, "setData A");

  const foreignPatch = deliveryPatch({
    ...presentationPatchOracle(revisionsA[0].full, revisionsA[1].full, {
      sessionId: CT06_SESSION_B,
      baseVersion: 10,
    }),
    sessionId: CT06_SESSION_B,
  });
  const stateBeforeB = {
    sessionId: oracle.sessionId,
    version: oracle.version,
    snapshot: structuredClone(oracle.snapshot),
  };
  const beforeB = applyBoth(product, oracle, foreignPatch);
  assert.equal(beforeB.oracleResult.status, "needs-snapshot");
  assert.equal(oracle.sessionId, stateBeforeB.sessionId);
  assert.equal(oracle.version, stateBeforeB.version);
  assert.deepEqual(oracle.snapshot, stateBeforeB.snapshot);

  const corruptOracle = createOraclePresentationConsumer();
  const corruptProduct = createPresentationConsumer();
  const corruptRevisions = await buildCt06RevisionChain(CT06_SESSION_A);
  const corruptBoot = applyBoth(
    corruptProduct,
    corruptOracle,
    deliverySnapshot(corruptRevisions[0].full, { confirmedSession: true }),
  );
  assert.equal(corruptBoot.oracleResult.status, "applied");
  let prevCorrupt = corruptRevisions[0].full;
  for (let index = 1; index <= 2; index += 1) {
    const { full } = corruptRevisions[index];
    const meta = { sessionId: CT06_SESSION_A, baseVersion: full.version - 1 };
    const step = incrementalDeliveryForRevision(prevCorrupt, full, meta);
    const delivery = step.type === "snapshot" ? deliverySnapshot(full) : deliveryPatch(step.patch);
    const result = applyBoth(corruptProduct, corruptOracle, delivery);
    assert.equal(result.oracleResult.status, "applied");
    prevCorrupt = full;
  }
  const validFixPatch = presentationPatchOracle(
    corruptRevisions[2].full,
    corruptRevisions[3].full,
    { sessionId: CT06_SESSION_A, baseVersion: 12 },
  );
  const corruptFix = applyBoth(
    corruptProduct,
    corruptOracle,
    deliveryPatch(patchWithCorruptSignalString(validFixPatch)),
  );
  assert.equal(corruptFix.oracleResult.status, "invalid");
  assert.equal(corruptOracle.version, 12);
  const fix = applyBoth(corruptProduct, corruptOracle, deliveryPatch(validFixPatch));
  assert.equal(fix.oracleResult.status, "applied");
  assertConsumerMatchesFullRevision(corruptOracle, corruptRevisions[3].full);

  const oracleB = createOraclePresentationConsumer();
  const productB = createPresentationConsumer();
  await runCt06Chain(oracleB, productB, CT06_SESSION_B);
  assert.equal(oracleB.sessionId, CT06_SESSION_B);
  assert.equal(oracleB.version, 16);
});

test("контроль TESTS — заглушка versions предъявляет маркер RED", () => {
  let message = "";
  try {
    applyPresentationDelivery(null, deliverySnapshot(snapshotSessionA(1)));
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  assert.equal(message, PROJECTION_VERSIONS_STUB_MARKER);
});