/** Контракт схемы Presentation и целей навигации (CT-01 … CT-03). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import {
  NETWORK_PANEL_FIXTURE_NAMES,
  networkPanelFixture,
} from "../../src/modules/network-presentation/fixtures/index.mjs";
import {
  PROJECTION_SCHEMA_STUB_MARKER,
  validatePresentationNavigationTarget,
  validatePresentationPatch,
  validatePresentationSnapshot,
} from "../../src/modules/network-presentation/application/index.mjs";
import { assertCommandHasNoAbsoluteRange } from "../fixtures/navigation/commands-oracle.mjs";
import { validateNavigationCommand } from "../../src/modules/navigation/application/index.mjs";
import {
  PROJECTION_SCHEMA_TEST_PATH,
  RUNNER_AREA,
} from "../fixtures/projection/expected.mjs";
import {
  livePresentationSnapshotConfigEditor,
  livePresentationSnapshotSectionRun,
} from "../fixtures/projection/harness.mjs";
import {
  corruptSnapshotField,
  oracleValidatePresentationNavigationTarget,
  oracleValidatePresentationPatch,
  oracleValidatePresentationSnapshot,
} from "../fixtures/projection/schema-oracle.mjs";
import {
  fixturePresentationTargets,
  livePresentationTargets,
} from "../fixtures/projection/targets.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

function assertConsumerAcceptsSnapshot(snapshot, label) {
  const oracle = oracleValidatePresentationSnapshot(snapshot);
  assert.equal(oracle.ok, true, `${label}: эталон должен принять снимок`);
  const product = validatePresentationSnapshot(snapshot);
  assert.deepEqual(product, { ok: true }, `${label}: потребитель presentation`);
}

function assertConsumerRejectsSnapshot(snapshot, expected, label) {
  const oracle = oracleValidatePresentationSnapshot(snapshot);
  assert.equal(oracle.ok, false, `${label}: эталон должен отвергнуть`);
  assert.equal(oracle.status, expected.status);
  assert.equal(oracle.field, expected.field);
  const product = validatePresentationSnapshot(snapshot);
  assert.equal(product.ok, false);
  assert.equal(product.status, expected.status);
  assert.equal(product.field, expected.field);
}

function assertConsumerPatch(patch, context, expected, label) {
  const oracle = oracleValidatePresentationPatch(patch, context);
  assert.equal(oracle.ok, false, `${label}: эталон отвергает patch`);
  assert.equal(oracle.status, expected.status);
  assert.equal(oracle.field, expected.field);
  const product = validatePresentationPatch(patch, context);
  assert.equal(product.ok, false);
  assert.equal(product.status, expected.status);
  assert.equal(product.field, expected.field);
}

function assertConsumerAcceptsTarget(target, context, label) {
  const oracle = oracleValidatePresentationNavigationTarget(target, context);
  assert.equal(oracle.ok, true, `${label}: эталон`);
  const product = validatePresentationNavigationTarget(target);
  assert.deepEqual(product, { ok: true }, `${label}: потребитель`);
}

function assertConsumerRejectsTarget(target, context, expectedField, label) {
  const oracle = oracleValidatePresentationNavigationTarget(target, context);
  assert.equal(oracle.ok, false, `${label}: эталон`);
  assert.equal(oracle.field, expectedField);
  const product = validatePresentationNavigationTarget(target);
  assert.equal(product.ok, false);
  assert.equal(product.field, expectedField);
}

test("реестр 0002 — projection-schema.test.mjs зарегистрирован в области network-panel", () => {
  const entry = registryEntry(PROJECTION_SCHEMA_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${PROJECTION_SCHEMA_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA));
});

test("CT-01.01 — оба производителя и десять fixtures: единый потребитель и независимые копии", async () => {
  const sectionSnapshot = await livePresentationSnapshotSectionRun();
  const configSnapshot = livePresentationSnapshotConfigEditor();
  assertConsumerAcceptsSnapshot(sectionSnapshot, "section-run");
  assertConsumerAcceptsSnapshot(configSnapshot, "config-editor");

  assert.equal(NETWORK_PANEL_FIXTURE_NAMES.length, 10);
  for (const name of NETWORK_PANEL_FIXTURE_NAMES) {
    const first = networkPanelFixture(name);
    const second = networkPanelFixture(name);
    if (first.groups[0]?.networks?.[0]) {
      first.groups[0].networks[0].label = "mutated-copy";
      assert.notEqual(second.groups[0].networks[0].label, "mutated-copy", `копия ${name}`);
    } else {
      first.version = 99;
      assert.notEqual(second.version, 99, `копия ${name}`);
    }
    assertConsumerAcceptsSnapshot(second, `fixture:${name}`);
  }
});

test("CT-01.02 — неверное направление, чужой родитель, дубль ключа и разрыв базы", () => {
  const base = networkPanelFixture("overview");
  const badDirection = corruptSnapshotField(base, (snap) => {
    snap.groups[0].networks[0].connections[0].directions = ["sideways"];
  });
  assertConsumerRejectsSnapshot(badDirection, {
    status: "invalid",
    field: "groups[0].networks[0].connections[0].directions[0]",
  }, "направление");

  const duplicateKey = corruptSnapshotField(base, (snap) => {
    const clone = structuredClone(snap.groups[0].networks[0]);
    snap.groups[0].networks.push(clone);
  });
  assertConsumerRejectsSnapshot(duplicateKey, {
    status: "invalid",
    field: "groups[0].networks[1].networkKey",
  }, "дубль networkKey");

  const patchContext = { sessionId: base.sessionId, currentVersion: 11, groupCount: base.groups.length };
  const foreignParent = {
    sessionId: base.sessionId,
    baseVersion: 11,
    version: 12,
    operations: [{ op: "upsert", path: ["groups", 9, "networks", "ghost"], value: {} }],
  };
  assertConsumerPatch(foreignParent, patchContext, {
    status: "invalid",
    field: "operations[0].path",
  }, "чужой родитель");

  const duplicateOp = {
    sessionId: base.sessionId,
    baseVersion: 11,
    version: 12,
    operations: [
      { op: "upsert", path: ["groups", 0, "networks", "k1"], value: {} },
      { op: "upsert", path: ["groups", 0, "networks", "k1"], value: {} },
    ],
  };
  assertConsumerPatch(duplicateOp, patchContext, {
    status: "invalid",
    field: "operations[1].path",
  }, "дубль операции");

  const baseGap = {
    sessionId: base.sessionId,
    baseVersion: 10,
    version: 12,
    operations: [{ op: "upsert", path: ["groups", 0, "networks", "k2"], value: {} }],
  };
  assertConsumerPatch(baseGap, patchContext, {
    status: "needs-snapshot",
    field: "baseVersion",
  }, "пропуск базы");
});

test("CT-02.01 — цели подключения, выхода, события и привязки без абсолютного диапазона", () => {
  const fixture = fixturePresentationTargets();
  const live = livePresentationTargets();
  const cases = [
    { target: fixture.connection, context: { sessionId: "fixture-presentation-session", kind: "connection" }, label: "fixture-connection" },
    { target: fixture.output, context: { sessionId: "fixture-presentation-session", kind: "output" }, label: "fixture-output" },
    { target: fixture.event, context: { sessionId: "fixture-presentation-session", kind: "event" }, label: "fixture-event" },
    {
      target: fixture.binding,
      context: {
        sessionId: "fixture-presentation-session",
        kind: "binding",
        validBindingIds: ["b_out"],
      },
      label: "fixture-binding",
    },
    { target: live.connection, context: { sessionId: "ct-live-nav-targets", kind: "connection" }, label: "live-connection" },
    { target: live.output, context: { sessionId: "ct-live-nav-targets", kind: "output" }, label: "live-output" },
    { target: live.event, context: { sessionId: "ct-live-nav-targets", kind: "event" }, label: "live-event" },
    {
      target: live.binding,
      context: {
        sessionId: "ct-live-nav-targets",
        kind: "binding",
        validBindingIds: ["b_out"],
      },
      label: "live-binding",
    },
  ];

  for (const item of cases) {
    assertConsumerAcceptsTarget(item.target, item.context, item.label);
    const command = item.label.startsWith("live-")
      ? live.intentFromTarget(item.target)
      : {
        sessionId: item.context.sessionId,
        sectionId: item.target.sectionId,
        view: item.target.view,
        targetKey: item.target.targetKey,
        port: item.target.port ?? null,
        bindingId: item.target.bindingId ?? null,
      };
    assertCommandHasNoAbsoluteRange(command);
    const nav = validateNavigationCommand({
      sessionId: command.sessionId,
      sectionId: command.sectionId,
      view: command.view,
      targetKey: command.targetKey,
      port: command.port,
      bindingId: command.bindingId,
    });
    assert.equal(nav.ok, true, item.label);
    if (item.target.kind !== "binding") {
      assert.equal(item.target.bindingId ?? null, null, `${item.label}: bindingId только у привязки`);
    } else {
      assert.ok(item.target.bindingId, item.label);
    }
  }
  assert.ok(live.eventPlan?.range);
  assert.ok(live.outputPlan?.range);
});

test("CT-02.02 — dual-port без цвета и подмена bindingId отклонены; подключение без порта допустимо", () => {
  const live = livePresentationTargets();
  const noColor = structuredClone(live.output);
  noColor.port = { direction: "out" };
  assertConsumerRejectsTarget(
    noColor,
    { sessionId: "ct-live-nav-targets", kind: "output" },
    "target.port.color",
    "dual-port без цвета",
  );

  const badBinding = structuredClone(live.binding);
  badBinding.bindingId = "missing-binding";
  assertConsumerRejectsTarget(
    badBinding,
    {
      sessionId: "ct-live-nav-targets",
      kind: "binding",
      validBindingIds: ["b_out"],
    },
    "target.bindingId",
    "подмена bindingId",
  );

  assertConsumerAcceptsTarget(
    live.connection,
    { sessionId: "ct-live-nav-targets", kind: "connection" },
    "подключение без порта",
  );
});

test("CT-03.01 — живые производители: переименование, direction и тип значения", async () => {
  const producers = [
    { label: "section-run", snapshot: await livePresentationSnapshotSectionRun() },
    { label: "config-editor", snapshot: livePresentationSnapshotConfigEditor() },
  ];

  for (const row of producers) {
    assertConsumerAcceptsSnapshot(row.snapshot, `${row.label}: исходный`);

    const renamed = structuredClone(row.snapshot);
    renamed.sessionID = renamed.sessionId;
    delete renamed.sessionId;
    assertConsumerRejectsSnapshot(renamed, { status: "invalid", field: "sessionId" }, `${row.label}: sessionId`);

    const noDirection = structuredClone(row.snapshot);
    const net = noDirection.groups?.[0]?.networks?.[0];
    if (net?.connections?.[0]) {
      net.connections[0].directions = [];
      assertConsumerRejectsSnapshot(noDirection, {
        status: "invalid",
        field: "groups[0].networks[0].connections[0].directions",
      }, `${row.label}: directions`);
    }

    const stringValue = structuredClone(row.snapshot);
    const sig = stringValue.groups?.[0]?.networks?.[0]?.signals?.[0];
    if (sig) {
      sig.value = "1";
      assertConsumerRejectsSnapshot(stringValue, {
        status: "invalid",
        field: "groups[0].networks[0].signals[0].value",
      }, `${row.label}: value`);
    }
  }
});

test("CT-03.02 — испорченная копия fixture отвергается тем же потребителем", () => {
  const valid = networkPanelFixture("one-value");
  assertConsumerAcceptsSnapshot(valid, "fixture one-value");

  const corrupted = corruptSnapshotField(valid, (snap) => {
    snap.version = "two";
  });
  assertConsumerRejectsSnapshot(corrupted, {
    status: "invalid",
    field: "version",
  }, "fixture version string");
});

test("контроль TESTS — заглушка schema предъявляет маркер RED", () => {
  let message = "";
  try {
    validatePresentationSnapshot({});
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  assert.equal(message, PROJECTION_SCHEMA_STUB_MARKER);
});