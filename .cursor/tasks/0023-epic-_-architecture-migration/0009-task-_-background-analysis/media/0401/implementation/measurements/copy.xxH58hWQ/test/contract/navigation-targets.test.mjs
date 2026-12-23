/** Контракт команд навигации: payload без range и переходы NAV-05. */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import {
  applyTargetCorrespondence,
} from "../../src/modules/publications/application/identity.mjs";
import {
  runNavigationIntent,
  validateNavigationCommand,
} from "../../src/modules/navigation/application/index.mjs";
import {
  assertCommandHasNoAbsoluteRange,
  navigationCommandFromIntent,
} from "../fixtures/navigation/commands-oracle.mjs";
import {
  NAVIGATION_TARGETS_TEST_PATH,
  RUNNER_AREA,
} from "../fixtures/navigation/expected.mjs";
import {
  buildNavigationContext,
  navigationIntentPayload,
} from "../fixtures/navigation/harness.mjs";
import {
  navigationOpenPlanOracle,
  targetKeyForDevice,
} from "../fixtures/navigation/ranges-oracle.mjs";
import {
  nav01DualSectionSnapshot,
  nav05DualSectionAfterNeighbor,
  pub09AmbiguousMapping,
  pub09Baseline,
  pub09DeleteAndRecreate,
} from "../fixtures/navigation/scenarios.mjs";
import { compileProjectSections } from "../../src/section-compile.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SIDE_SECTION = "s2";

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

function openJournal() {
  const calls = [];
  return { calls, openPort(plan) { calls.push(structuredClone(plan)); } };
}

function assertSingleOpen(journal, expected) {
  assert.equal(journal.calls.length, 1);
  assert.deepEqual(journal.calls[0].range, expected.range);
  assert.equal(journal.calls[0].sectionId, expected.sectionId);
  assert.equal(journal.calls[0].view, expected.view);
  if (expected.port === null) assert.equal(journal.calls[0].port ?? null, null);
  else assert.deepEqual(journal.calls[0].port, expected.port);
}

test("реестр 0002 — navigation-targets.test.mjs зарегистрирован в области network-panel", () => {
  const entry = registryEntry(NAVIGATION_TARGETS_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${NAVIGATION_TARGETS_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA));
});

test("NAV-05.01 — dual-port до и после соседа: payload без range и по одному переходу", () => {
  const sessionId = "nav-05-dual";
  const before = buildNavigationContext(nav01DualSectionSnapshot(), sessionId);
  const afterSnapshot = nav05DualSectionAfterNeighbor(nav01DualSectionSnapshot());
  assert.ok(afterSnapshot);
  const after = buildNavigationContext(afterSnapshot, sessionId);
  const targetKey = targetKeyForDevice(before.sourceIndex, SIDE_SECTION, "A1");
  assert.ok(targetKey);

  const variants = [
    { port: null, label: "подключение" },
    { port: { direction: "out", color: "red" }, label: "red" },
    { port: { direction: "out", color: "green" }, label: "green" },
  ];

  for (const context of [before, after]) {
    for (const variant of variants) {
      const intent = navigationIntentPayload(context, {
        sectionId: SIDE_SECTION,
        view: "code",
        targetKey,
        port: variant.port,
      });
      const command = navigationCommandFromIntent(intent);
      assertCommandHasNoAbsoluteRange(command);
      const validated = validateNavigationCommand(command);
      assert.equal(validated.ok, true);

      const expected = navigationOpenPlanOracle(context.compiled, context.sourceIndex, {
        targetKey,
        port: variant.port,
      });
      assert.ok(expected?.range, variant.label);

      const journal = openJournal();
      const result = runNavigationIntent(context, intent, { openPort: journal.openPort });
      assert.equal(result.ok, true, `${variant.label} @${context.documentRevision}`);
      assertSingleOpen(journal, expected);
    }
  }
});

test("NAV-05.02 — удалённый ключ, ambiguous-target и новая одноимённая цель", () => {
  const sessionId = "nav-05-pub09";
  const baseline = pub09Baseline();
  const first = buildNavigationContext(baseline, sessionId);
  const oldKey = targetKeyForDevice(first.sourceIndex, "s1", "feed");
  assert.ok(oldKey);

  const recreated = buildNavigationContext(pub09DeleteAndRecreate(baseline), sessionId);
  const newKey = targetKeyForDevice(recreated.sourceIndex, "s1", "feed");
  assert.ok(newKey);
  assert.notEqual(newKey, oldKey);

  const journalMissing = openJournal();
  const missing = runNavigationIntent(recreated, navigationIntentPayload(recreated, {
    sectionId: "s1",
    targetKey: oldKey,
    port: null,
  }), { openPort: journalMissing.openPort });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, "missing-target");
  assert.equal(journalMissing.calls.length, 0);

  const compiled = compileProjectSections(pub09DeleteAndRecreate(baseline), { seed: 17 });
  const deviceIds = (compiled.plan?.devices ?? []).map((row) => row.id);
  applyTargetCorrespondence(
    { sessionId },
    pub09AmbiguousMapping(deviceIds),
  );
  const journalAmbiguous = openJournal();
  const ambiguous = runNavigationIntent(recreated, navigationIntentPayload(recreated, {
    sectionId: "s1",
    targetKey: oldKey,
    port: null,
  }), { openPort: journalAmbiguous.openPort });
  assert.equal(ambiguous.ok, false);
  assert.equal(ambiguous.code, "ambiguous-target");
  assert.equal(journalAmbiguous.calls.length, 0);

  const journalFresh = openJournal();
  const expected = navigationOpenPlanOracle(recreated.compiled, recreated.sourceIndex, {
    targetKey: newKey,
    port: null,
  });
  const fresh = runNavigationIntent(recreated, navigationIntentPayload(recreated, {
    sectionId: "s1",
    targetKey: newKey,
    port: null,
  }), { openPort: journalFresh.openPort });
  assert.equal(fresh.ok, true);
  assertSingleOpen(journalFresh, expected);
});