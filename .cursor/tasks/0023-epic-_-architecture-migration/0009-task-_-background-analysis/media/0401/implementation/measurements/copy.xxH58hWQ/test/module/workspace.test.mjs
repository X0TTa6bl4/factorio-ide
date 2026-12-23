import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createWorkspace } from "../../src/modules/workspace/application/index.mjs";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import {
  REV_R1,
  REV_R2,
  REV_R3,
  RUNNER_AREA,
  SAMPLE_TEXT,
  SECTION_EVENTS,
  SECTION_MAIN,
  SESSION_A,
  SESSION_B,
  WORKSPACE_TEST_PATH,
} from "../fixtures/workspace/expected.mjs";
import { createWorkspaceTestPorts } from "../fixtures/workspace/ports.mjs";
import {
  NETWORK_B_START,
  NETWORK_V10,
  NETWORK_V11,
  NETWORK_V12,
  RUN_R,
  RUN_R_NEXT,
  analysisBaseline,
} from "../fixtures/workspace/publication-expected.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

function makeWorkspace() {
  const ports = createWorkspaceTestPorts();
  const workspace = createWorkspace({
    projectPort: ports.projectPort,
    commandPort: ports.commandPort,
  });
  return { workspace, ports };
}

function makePublicationWorkspace() {
  const ports = createWorkspaceTestPorts({ publication: true });
  const workspace = createWorkspace({
    projectPort: ports.projectPort,
    commandPort: ports.commandPort,
    runPort: ports.runPort,
    analysisPort: ports.analysisPort,
    networkPort: ports.networkPort,
  });
  return { workspace, ports };
}

test("реестр 0002 — workspace.test.mjs зарегистрирован в области network-panel", () => {
  const entry = registryEntry(WORKSPACE_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${WORKSPACE_TEST_PATH}`);
  assert.ok(
    entry.areas.includes(RUNNER_AREA),
    `${WORKSPACE_TEST_PATH} должен иметь область ${RUNNER_AREA}`,
  );
});

test("WS-01.01 — два подписчика на A/r1, r2 дважды, отписка, r3", async () => {
  const { workspace, ports } = makeWorkspace();
  await workspace.openProject({ fileRef: "pilot.flg" });
  assert.equal(workspace.getSessionId(), SESSION_A);

  const first = [];
  const second = [];
  const sub1 = workspace.subscribe((snapshot) => first.push(snapshot.revision));
  const sub2 = workspace.subscribe((snapshot) => second.push(snapshot.revision));

  assert.deepEqual(first, [REV_R1]);
  assert.deepEqual(second, [REV_R1]);

  const publishCountBefore = ports.journal.publicationCalls.length;
  workspace.acceptPublication(REV_R2, { text: `${SAMPLE_TEXT}\n` });
  workspace.acceptPublication(REV_R2, { text: `${SAMPLE_TEXT}\n` });
  const publishCountAfter = ports.journal.publicationCalls.length;
  assert.equal(publishCountAfter - publishCountBefore, 1);

  sub1.unsubscribe();
  workspace.acceptPublication(REV_R3, { text: `${SAMPLE_TEXT}\n\n` });

  assert.deepEqual(first, [REV_R1, REV_R2]);
  assert.deepEqual(second, [REV_R1, REV_R2, REV_R3]);
});

test("WS-01.02 — два чтения без порта и неизменяемый снимок", async () => {
  const { workspace, ports } = makeWorkspace();
  await workspace.openProject({ fileRef: "pilot.flg" });

  const readsBefore = ports.journal.readCalls;
  const publishesBefore = ports.journal.publicationCalls.length;

  const first = workspace.readDocumentState();
  const second = workspace.readDocumentState();

  assert.equal(ports.journal.readCalls, readsBefore);
  assert.equal(ports.journal.publicationCalls.length, publishesBefore);

  first.revision = "mutated";
  first.text = "hacked";
  const inbound = { text: "via-input" };
  inbound.text = "mutated-input";

  const stored = workspace.readDocumentState();
  assert.equal(stored.revision, REV_R1);
  assert.equal(stored.text, SAMPLE_TEXT);
  assert.equal(ports.journal.publicationCalls.length, publishesBefore);
});

test("WS-02.01 — раздел сохраняет сессию, принятые open/import/clear создают новую", async () => {
  const { workspace, ports } = makeWorkspace();
  await workspace.openProject({ fileRef: "pilot.flg" });
  const initialSession = workspace.getSessionId();

  workspace.changeSection(SECTION_EVENTS);
  assert.equal(workspace.getSessionId(), initialSession);
  assert.equal(workspace.getSectionId(), SECTION_EVENTS);

  const aborted = await workspace.openProject({ fileRef: "pilot.flg", fail: true });
  assert.equal(aborted.ok, false);
  assert.equal(workspace.getSessionId(), initialSession);

  const reopened = await workspace.openProject({ fileRef: "pilot.flg" });
  assert.notEqual(reopened.sessionId, initialSession);
  assert.ok(ports.journal.releaseSession.includes(initialSession));

  const afterOpen = workspace.getSessionId();
  const imported = await workspace.importProject({ fileRef: "pilot.flg" });
  assert.notEqual(imported.sessionId, afterOpen);
  assert.ok(ports.journal.releaseSession.includes(afterOpen));

  const afterImport = workspace.getSessionId();
  const cleared = await workspace.clearProject();
  assert.notEqual(cleared.sessionId, afterImport);
  assert.ok(ports.journal.releaseSession.includes(afterImport));
});

test("WS-02.02 — после B отклонить ответ и команду A, отказ порта не меняет раздел", async () => {
  const { workspace, ports } = makeWorkspace();
  await workspace.openProject({ fileRef: "same.flg" });
  assert.equal(workspace.getSessionId(), SESSION_A);

  await workspace.openProject({ fileRef: "same.flg" });
  assert.equal(workspace.getSessionId(), SESSION_B);

  const staleDelivery = workspace.deliverPublication({
    sessionId: SESSION_A,
    revision: REV_R2,
    body: { text: "from-A" },
  });
  assert.equal(staleDelivery.accepted, false);

  const staleCommand = await workspace.runCommand({
    sessionId: SESSION_A,
    name: "navigate",
    target: "block-1",
  });
  assert.equal(staleCommand.ok, false);
  assert.equal(ports.journal.commandCalls.filter((c) => c.type === "command").length, 0);

  assert.equal(workspace.getSessionId(), SESSION_B);
  assert.equal(workspace.readDocumentState().revision, REV_R1);
  assert.equal(workspace.getSectionId(), SECTION_MAIN);

  const acceptedForB = workspace.deliverPublication({
    sessionId: SESSION_B,
    revision: REV_R2,
    body: { text: `${SAMPLE_TEXT}\n` },
  });
  assert.equal(acceptedForB.accepted, true);

  const activeCommand = await workspace.runCommand({
    sessionId: SESSION_B,
    name: "navigate",
    target: "block-2",
  });
  assert.equal(activeCommand.ok, true);
  assert.equal(ports.journal.commandCalls.filter((c) => c.type === "command").length, 1);

  const refused = await workspace.runCommand({
    sessionId: SESSION_B,
    name: "navigate",
    target: "block-3",
    failPort: true,
  });
  assert.equal(refused.ok, false);
  assert.equal(workspace.getSectionId(), SECTION_MAIN);
  assert.equal(workspace.readDocumentState().text, SAMPLE_TEXT);
});

test("WS-03.01 — R/tick2/order8: принять back 1/9 и отклонить повтор 2/8", async () => {
  const { workspace } = makePublicationWorkspace();
  await workspace.openProject({ fileRef: "run.flg" });

  workspace.establishRun({ runId: RUN_R, tick: 2, publicationOrder: 8 });
  const journalBefore = workspace.getRunJournal().length;

  assert.equal(
    workspace.acceptRunPublication({ runId: RUN_R, tick: 1, publicationOrder: 9 }).accepted,
    true,
  );
  assert.equal(
    workspace.acceptRunPublication({ runId: RUN_R, tick: 2, publicationOrder: 8 }).accepted,
    false,
  );

  assert.equal(workspace.getRunJournal().length, journalBefore + 1);
  const state = workspace.readRunState();
  assert.equal(state.tick, 1);
  assert.equal(state.publicationOrder, 9);
  assert.equal(state.runId, RUN_R);
});

test("WS-03.02 — после правки доставить 10 из R, затем новый прогон и сброс", async () => {
  const { workspace } = makePublicationWorkspace();
  await workspace.openProject({ fileRef: "run.flg" });
  workspace.establishRun({ runId: RUN_R, tick: 2, publicationOrder: 8 });
  workspace.markDocumentEdited();

  assert.equal(
    workspace.deliverRunPublication({
      runId: RUN_R,
      tick: 2,
      publicationOrder: 10,
      measurements: [42],
    }).accepted,
    false,
  );

  workspace.startNewRun({ runId: RUN_R_NEXT });
  workspace.discardCurrentRun();

  const state = workspace.readRunState();
  assert.equal(state.status, "none");
  assert.deepEqual(state.measurements, []);
  assert.equal(state.runId, RUN_R_NEXT);
});

test("WS-04.01 — несовместимый анализ при том же тексте не заменяет подтверждённый", async () => {
  const { workspace } = makePublicationWorkspace();
  await workspace.openProject({ fileRef: "analysis.flg" });

  const base = analysisBaseline();
  assert.equal(workspace.acceptAnalysisPublication(base).accepted, true);

  const variants = {
    scope: "other-scope",
    requestId: "req-2",
    generation: 2,
    treeRevision: 99,
    dependencyRevision: 99,
    sourceRevision: 99,
    expectedGraphKey: "other-graph",
    deltaBase: 7,
  };

  for (const [key, value] of Object.entries(variants)) {
    const attempt = workspace.tryAnalysisPublication({ ...base, [key]: value });
    assert.equal(attempt.accepted, false, `ожидался отказ для ${key}`);
  }

  const confirmed = workspace.readConfirmedAnalysis();
  assert.equal(confirmed.graphKey, base.graphKey);
  assert.equal(confirmed.scope, base.scope);
  assert.equal(workspace.getAnalysisJournal().filter((e) => e.type === "accept").length, 1);
});

test("WS-04.02 — ошибка порта, затем актуальный индекс при прежнем графе", async () => {
  const { workspace } = makePublicationWorkspace();
  await workspace.openProject({ fileRef: "analysis.flg" });

  const base = analysisBaseline();
  workspace.acceptAnalysisPublication(base);

  workspace.reportAnalysisPortError({ message: "analysis-failed" });
  assert.equal(workspace.readAnalysisError()?.message, "analysis-failed");

  const fresh = analysisBaseline({ index: [{ from: 6, to: 9 }] });
  assert.equal(workspace.acceptAnalysisPublication(fresh).accepted, true);
  assert.equal(workspace.readConfirmedAnalysis().graphKey, base.graphKey);
  assert.equal(workspace.getAnalysisJournal().filter((e) => e.type === "accept").length, 2);
});

test("WS-05.01 — на A/v10 две дельты, открыть B, доставить снимок и дельту A", async () => {
  const { workspace } = makePublicationWorkspace();
  await workspace.openProject({ fileRef: "same-network.flg" });
  assert.equal(workspace.getSessionId(), SESSION_A);

  workspace.acceptNetworkSnapshot({ sessionId: SESSION_A, version: NETWORK_V10, rows: ["a10"] });
  workspace.acceptNetworkPatch({ sessionId: SESSION_A, version: NETWORK_V11, rows: ["a11"] });
  workspace.acceptNetworkPatch({ sessionId: SESSION_A, version: NETWORK_V12, rows: ["a12"] });

  const networkHits = [];
  workspace.subscribeToNetworks((payload) => networkHits.push(payload));

  const resetsBefore = workspace.getLifecycleJournal().sessionResets;
  await workspace.openProject({ fileRef: "same-network.flg" });
  assert.equal(workspace.getSessionId(), SESSION_B);
  assert.equal(workspace.getLifecycleJournal().sessionResets, resetsBefore + 1);

  const afterB = networkHits.length;
  workspace.deliverNetworkSnapshot({
    sessionId: SESSION_A,
    version: NETWORK_V10,
    rows: ["late-a10"],
  });
  workspace.deliverNetworkPatch({
    sessionId: SESSION_A,
    version: NETWORK_V11,
    rows: ["late-a11"],
  });

  assert.equal(networkHits.length, afterB);
  assert.ok(!networkHits.some((row) => String(row.rows).includes("late-a")));
  assert.ok(workspace.getLifecycleJournal().cancelledSessionIds.includes(SESSION_A));
});

test("WS-05.02 — дважды доставить первый подтверждённый снимок B", async () => {
  const { workspace } = makePublicationWorkspace();
  await workspace.openProject({ fileRef: "same-network.flg" });

  const sessionHits = [];
  const subA = workspace.subscribeToNetworks((payload) => sessionHits.push(payload.version));
  const windowHits = [];
  const subWindow = workspace.subscribeWindow((payload) => windowHits.push(payload.version));

  const callsBeforeSwitch = sessionHits.length;
  await workspace.openProject({ fileRef: "same-network.flg" });
  assert.equal(workspace.getSessionId(), SESSION_B);

  workspace.deliverConfirmedNetworkSnapshot({
    sessionId: SESSION_B,
    version: NETWORK_B_START,
    rows: ["b1"],
  });
  workspace.deliverConfirmedNetworkSnapshot({
    sessionId: SESSION_B,
    version: NETWORK_B_START,
    rows: ["b1-dup"],
  });

  assert.equal(windowHits.filter((version) => version === NETWORK_B_START).length, 1);
  assert.equal(sessionHits.length, callsBeforeSwitch);
  subA.unsubscribe();
  subWindow.unsubscribe();
});