/** Module: контроллер фонового анализа — CUT-01 (0009/0100). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  ANALYSIS_CONTROLLER_STUB_MARKER,
  ANALYSIS_CONTROLLER_TEST_PATH,
  HEAVY_DEBOUNCE_MS,
  REV_GRAPH_C,
  RUNNER_AREA,
  SECTION_B,
  SECTION_C,
  SESSION_BETA,
} from "../fixtures/analysis-controller/expected.mjs";
import { createFakeClock } from "../fixtures/analysis-controller/clock.mjs";
import {
  confirmGraphA,
  createControllerHarness,
  graphChangingEdit,
} from "../fixtures/analysis-controller/harness.mjs";
import { createAnalysisController } from "../../src/modules/analysis-controller/application/index.mjs";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

test("реестр 0002 — analysis-controller.test.mjs в области network-panel", () => {
  const entry = registryEntry(ANALYSIS_CONTROLLER_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${ANALYSIS_CONTROLLER_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA));
  assert.equal(entry.executionProfile, "default");
  assert.equal(entry.level, "module");
});

test("контроль заглушки — createAnalysisController бросает ANALYSIS_CONTROLLER_STUB_MARKER", () => {
  assert.throws(
    () => createAnalysisController({}),
    (error) => error instanceof Error && error.message === ANALYSIS_CONTROLLER_STUB_MARKER,
  );
});

test("CUT-01.01 — подтвердить A, B в 0 и C в 600; 1599 без heavy, 1600 один heavy; пробел сдвигает срок", async () => {
  const { controller, clock, transport } = createControllerHarness();
  await confirmGraphA(controller, 0);
  graphChangingEdit(controller, {
    sectionId: SECTION_B,
    label: "B",
    at: 0,
    sourceRevision: "src-b",
    graphKey: "graph-b",
  });
  graphChangingEdit(controller, {
    sectionId: SECTION_C,
    label: "C",
    at: 600,
    sourceRevision: "src-c",
    graphKey: REV_GRAPH_C,
  });

  assert.equal(transport.count("local"), 2, "по локальной проверке на каждое изменение");
  assert.equal(controller.readTelemetry().heavyDueAt, 600 + HEAVY_DEBOUNCE_MS);

  clock.set(1599);
  controller.flushDueTimers({ at: 1599 });
  assert.equal(transport.count("heavy"), 0, "до 1600 тяжёлых 0");

  clock.set(1600);
  await controller.flushDueTimers({ at: 1600 });
  assert.equal(transport.count("heavy"), 1, "по сроку одна тяжёлая для C");
  assert.equal(transport.lastHeavyPayload()?.revision?.graphKey, REV_GRAPH_C);

  const spaced = createControllerHarness();
  await confirmGraphA(spaced.controller, 0);
  graphChangingEdit(spaced.controller, {
    sectionId: SECTION_C,
    label: "C",
    at: 600,
    sourceRevision: "src-c",
    graphKey: REV_GRAPH_C,
  });
  spaced.controller.notifyInput({
    at: 700,
    label: "space",
    sectionId: SECTION_C,
    sourceRevision: "src-c-space",
    graphKey: REV_GRAPH_C,
    graphChanged: false,
    text: " ",
    revision: {
      sessionId: "session-alpha",
      sectionId: SECTION_C,
      sourceRevision: "src-c-space",
      treeRevision: "tree-1",
      dependencyRevision: "dep-1",
      graphKey: REV_GRAPH_C,
    },
  });
  assert.equal(spaced.controller.readTelemetry().heavyDueAt, 1700);

  spaced.clock.set(1699);
  spaced.controller.flushDueTimers({ at: 1699 });
  assert.equal(spaced.transport.count("heavy"), 0);
  spaced.clock.set(1700);
  await spaced.controller.flushDueTimers({ at: 1700 });
  assert.equal(spaced.transport.count("heavy"), 1);
});

test("CUT-01.02 — откат до срока отменяет heavy; позднее подтверждение — один расчёт актуального", async () => {
  const revertCase = createControllerHarness();
  await confirmGraphA(revertCase.controller, 0);
  graphChangingEdit(revertCase.controller, {
    sectionId: SECTION_B,
    label: "B",
    at: 0,
    sourceRevision: "src-b",
    graphKey: "graph-b",
  });
  revertCase.controller.revertToConfirmedGraph({ at: 400 });
  assert.equal(revertCase.controller.readTelemetry().heavyDueAt, null);
  revertCase.clock.advance(2500);
  await revertCase.controller.flushDueTimers({ at: revertCase.clock.now() });
  assert.equal(revertCase.transport.count("heavy"), 0, "откат отменяет тяжёлый запрос");

  const lateCase = createControllerHarness();
  await confirmGraphA(lateCase.controller, 0);
  graphChangingEdit(lateCase.controller, {
    sectionId: SECTION_B,
    label: "B",
    at: 0,
    sourceRevision: "src-b",
    graphKey: "graph-b",
  });
  graphChangingEdit(lateCase.controller, {
    sectionId: SECTION_C,
    label: "C",
    at: 600,
    sourceRevision: "src-c",
    graphKey: REV_GRAPH_C,
  });
  lateCase.clock.set(1600);
  await lateCase.controller.flushDueTimers({ at: 1600 });
  assert.equal(lateCase.transport.count("heavy"), 1);
  const firstId = [...lateCase.transport.journal].reverse().find((e) => e.kind === "heavy")?.id;
  assert.ok(firstId);

  graphChangingEdit(lateCase.controller, {
    sectionId: SECTION_C,
    label: "C2",
    at: 1650,
    sourceRevision: "src-c2",
    graphKey: "graph-c2",
  });
  lateCase.clock.set(2650);
  await lateCase.controller.flushDueTimers({ at: 2650 });
  assert.equal(lateCase.transport.count("heavy"), 2, "второй heavy только для актуального запроса");

  await lateCase.transport.resolveHeavy(firstId, {
    ok: true,
    revision: { graphKey: "graph-b-stale" },
    requestId: "stale",
  });
  const telemetry = lateCase.controller.readTelemetry();
  assert.notEqual(telemetry.publishedGraphKey, "graph-b-stale", "поздний ответ не применяется");
  assert.equal(telemetry.publishedGraphKey, "graph-c2");
});

test("CUT-01.03 — явный шаг до срока; смена раздела при pending; dispose", async () => {
  const stepCase = createControllerHarness();
  await confirmGraphA(stepCase.controller, 0);
  graphChangingEdit(stepCase.controller, {
    sectionId: SECTION_C,
    label: "C",
    at: 600,
    sourceRevision: "src-c",
    graphKey: REV_GRAPH_C,
  });
  await stepCase.controller.runExplicitInspect({ at: 800 });
  assert.equal(stepCase.transport.count("heavy"), 1, "явный шаг получает план один раз");
  stepCase.clock.set(2000);
  await stepCase.controller.flushDueTimers({ at: 2000 });
  assert.equal(stepCase.transport.count("heavy"), 1, "дебаунс не дублирует после явного шага");

  const sectionCase = createControllerHarness();
  await confirmGraphA(sectionCase.controller, 0);
  sectionCase.controller.setActiveSection(SECTION_B);
  graphChangingEdit(sectionCase.controller, {
    sectionId: SECTION_B,
    label: "B",
    at: 0,
    sourceRevision: "src-b",
    graphKey: "graph-b",
  });
  sectionCase.clock.set(1000);
  await sectionCase.controller.flushDueTimers({ at: 1000 });
  const heavyId = [...sectionCase.transport.journal].reverse().find((e) => e.kind === "heavy")?.id;
  sectionCase.controller.setActiveSection(SECTION_C);
  await sectionCase.transport.resolveHeavy(heavyId, {
    ok: true,
    revision: { graphKey: "graph-b", sectionId: SECTION_B },
    requestId: "for-b",
  });
  assert.equal(sectionCase.controller.readTelemetry().activeSectionId, SECTION_C);
  assert.notEqual(sectionCase.controller.readTelemetry().publishedSectionId, SECTION_C);

  const disposeCase = createControllerHarness();
  await confirmGraphA(disposeCase.controller, 0);
  graphChangingEdit(disposeCase.controller, {
    sectionId: SECTION_C,
    label: "C",
    at: 0,
    sourceRevision: "src-c",
    graphKey: REV_GRAPH_C,
  });
  assert.ok(disposeCase.clock.pendingTimerCount() > 0 || disposeCase.controller.readTelemetry().heavyDueAt != null);
  disposeCase.controller.dispose();
  assert.equal(disposeCase.clock.pendingTimerCount(), 0);
  assert.equal(disposeCase.controller.readTelemetry().disposed, true);
  assert.equal(disposeCase.transport.pendingHeavyCount(), 0);

  disposeCase.controller.notifyInput({
    at: 50,
    label: "after-dispose",
    sectionId: SECTION_C,
    sourceRevision: "src-after",
    graphKey: "graph-after",
    graphChanged: true,
    text: "// after",
    revision: {
      sessionId: SESSION_BETA,
      sectionId: SECTION_C,
      sourceRevision: "src-after",
      treeRevision: "tree-1",
      dependencyRevision: "dep-1",
      graphKey: "graph-after",
    },
  });
  assert.equal(disposeCase.transport.count("local"), 1, "после dispose новые вводы не обслуживаются");
});