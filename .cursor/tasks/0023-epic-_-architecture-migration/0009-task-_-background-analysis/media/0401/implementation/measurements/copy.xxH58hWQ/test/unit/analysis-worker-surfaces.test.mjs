/** Unit: T03 — контентные oracle поверхностей и BG-T05b idle. */

import assert from "node:assert/strict";
import test from "node:test";

import {
  isBridgeTopologyIdle,
  isTopologyIdleSnapshot,
} from "../browser/analysis-topology-readiness.mjs";
import {
  assertSurfacesAligned,
  cut0201IndependentBaselineB,
  observableAnalysisRevisions,
  splitAcceptedToken,
} from "../fixtures/analysis-worker/harness.mjs";

const WIRE_B = "red_9";
const GRAPH_A = `{"uses":["red_1"]}`;
const GRAPH_B = `{"uses":["red_9"]}`;
const ACCEPTED_A = `${GRAPH_A}\u0000src-A`;
const ACCEPTED_B = `${GRAPH_B}\u0000src-B`;
const DIAG_MARK_B = "ok||Код проверен";
const INDEX_COMB_B = "anchor:C1:1";

function syntheticSurfaces(staleConsumer = null) {
  const { graphKey, sourceRevision } = splitAcceptedToken(ACCEPTED_B);
  const surfaces = {
    accepted: ACCEPTED_B,
    acceptedGraphKey: graphKey,
    acceptedSourceRevision: sourceRevision,
    expectedWire: WIRE_B,
    journal: {
      diagnostics: { graphKey, accepted: ACCEPTED_B, content: { kind: "ok", itemsFingerprint: "", documentState: "Код проверен" } },
      panel: { graphKey, accepted: ACCEPTED_B, content: { networkFingerprint: WIRE_B } },
      index: { graphKey, accepted: ACCEPTED_B, content: { combinatorFingerprint: "anchor:C1:1", marksFingerprint: "a:C1", usedMap: true } },
      hints: { graphKey, accepted: ACCEPTED_B, content: { domOptionsFingerprint: "red_9" } },
    },
    diagnostics: {
      kind: "ok",
      summary: "Код проверен",
      items: [],
      itemFingerprint: "",
      renderStatusMark: DIAG_MARK_B,
      domDiagnosticsMark: DIAG_MARK_B,
      statusRevision: "42",
    },
    panel: {
      networks: [{ name: WIRE_B, scope: "local", id: "n1" }],
      jumps: [{ network: WIRE_B, label: "C1" }],
      networkFingerprint: WIRE_B,
    },
    index: {
      builds: "5",
      wire: WIRE_B,
      textareaWire: WIRE_B,
      constLine: 1,
      badgeOnConstant: "C1",
      badgeOnConstantLine: 1,
      badges: [{ label: "C1", top: 120, line: 1 }],
      jumps: ["C1"],
      combinatorFingerprint: "anchor:C1:1",
      idleCombinatorFingerprint: "anchor:C1:1",
      idleConstantLine: 1,
      idleConstantLabel: "C1",
      usedMap: true,
      running: true,
      domFingerprint: "5|1:C1@120",
      journalMark: `${INDEX_COMB_B}\u00005|1:C1@120`,
      bindingFingerprint: `${WIRE_B}|5|1:C1@120`,
    },
    hints: {
      open: true,
      options: [{ value: "red_9", text: "red_9" }],
      activeValue: "red_9",
      activeText: "red_9",
      optionsFingerprint: "red_9",
      journalMark: "red_9",
    },
    bridgeDiagnostics: ACCEPTED_B,
    bridgePanel: ACCEPTED_B,
    bridgeIndex: ACCEPTED_B,
  };
  surfaces.baselineB = cut0201IndependentBaselineB("red_9");

  if (staleConsumer === "diagnostics") {
    surfaces.journal.diagnostics = {
      graphKey: GRAPH_A,
      accepted: ACCEPTED_A,
      content: { kind: "ok", itemsFingerprint: "", documentState: "Код проверен" },
    };
    surfaces.diagnostics.renderStatusMark = DIAG_MARK_B;
    surfaces.diagnostics.domDiagnosticsMark = DIAG_MARK_B;
    surfaces.diagnostics.statusRevision = "99";
  } else if (staleConsumer === "panel") {
    surfaces.panel.networks = [{ name: "red_1", scope: "local", id: "n0" }];
    surfaces.panel.networkFingerprint = "red_1";
    surfaces.panel.jumps = [{ network: "red_1", label: "C1" }];
  } else if (staleConsumer === "index") {
    surfaces.index.combinatorFingerprint = "stale-anchor";
    surfaces.journal.index.content.combinatorFingerprint = "stale-anchor";
  } else if (staleConsumer === "hints") {
    surfaces.hints.options = [{ value: "red_1", text: "red_1" }];
    surfaces.hints.activeValue = "red_1";
    surfaces.hints.optionsFingerprint = "red_1";
  }
  return surfaces;
}

test("T03 — позитив B: контент согласован с wire и accepted", () => {
  const surfaces = syntheticSurfaces(null);
  assert.doesNotThrow(() => assertSurfacesAligned(surfaces, {
    baselineB: surfaces.baselineB,
    requireJournal: true,
  }));
});

test("T03 — контрпример: диагностика A с ok||Код проверен, панель и hints B", () => {
  assert.throws(
    () => assertSurfacesAligned(syntheticSurfaces("diagnostics"), {
      baselineB: syntheticSurfaces(null).baselineB,
      requireJournal: true,
    }),
    /диагностика:/,
  );
});

test("T03 — без записи renderStatus успех запрещён", () => {
  const surfaces = syntheticSurfaces(null);
  surfaces.journal.diagnostics = null;
  assert.throws(
    () => assertSurfacesAligned(surfaces, { baselineB: surfaces.baselineB, requireJournal: true }),
    /диагностика: нет записи journal/,
  );
});

test("T03 — негатив unit: панель без red_9", () => {
  assert.throws(
    () => assertSurfacesAligned(syntheticSurfaces("panel"), {
      baselineB: syntheticSurfaces(null).baselineB,
      requireJournal: true,
    }),
    /панель:/,
  );
});

test("T03 — негатив unit: пустая карта activeCombinatorIndex в journal", () => {
  const surfaces = syntheticSurfaces(null);
  surfaces.journal.index.content.combinatorFingerprint = "";
  surfaces.journal.index.content.marksFingerprint = "";
  surfaces.journal.index.content.usedMap = true;
  surfaces.index.combinatorFingerprint = "";
  surfaces.index.usedMap = true;
  surfaces.panel.jumps = [];
  surfaces.index.builds = "";
  assert.throws(
    () => assertSurfacesAligned(surfaces, {
      baselineB: surfaces.baselineB,
      requireJournal: true,
    }),
    /пустая карта activeCombinatorIndex|нет jumps|нет метки/,
  );
});

test("T03 — idle: карта combinatorIndex без run-only badge", () => {
  const surfaces = syntheticSurfaces(null);
  surfaces.journal.index.content.usedMap = false;
  surfaces.journal.index.content.combinatorFingerprint = "";
  surfaces.journal.index.content.marksFingerprint = "";
  surfaces.index.usedMap = false;
  surfaces.index.badges = [];
  surfaces.index.badgeOnConstant = "";
  surfaces.index.badgeOnConstantLine = 0;
  surfaces.index.combinatorFingerprint = "";
  surfaces.index.idleCombinatorFingerprint = "";
  surfaces.index.constLine = 1;
  assert.doesNotThrow(() => assertSurfacesAligned(surfaces, {
    baselineB: surfaces.baselineB,
    requireJournal: true,
  }));
});

test("T03 — idle: карта A при принятой B отвергается", () => {
  const surfaces = syntheticSurfaces(null);
  surfaces.journal.index = {
    graphKey: GRAPH_A,
    accepted: ACCEPTED_A,
    content: { combinatorFingerprint: "anchor:C1:1", marksFingerprint: "a:C1", usedMap: false },
  };
  surfaces.index.usedMap = false;
  surfaces.index.running = false;
  surfaces.index.badges = [];
  surfaces.index.badgeOnConstant = "";
  surfaces.index.badgeOnConstantLine = 0;
  surfaces.index.combinatorFingerprint = "anchor:C1:1";
  surfaces.index.idleCombinatorFingerprint = "anchor:C1:1";
  assert.throws(
    () => assertSurfacesAligned(surfaces, {
      baselineB: surfaces.baselineB,
      requireJournal: true,
    }),
    /индекс:/,
  );
});

test("T03 — run: неверная строка при версии карты B", () => {
  const surfaces = syntheticSurfaces(null);
  surfaces.journal.index.graphKey = surfaces.acceptedGraphKey;
  surfaces.journal.index.accepted = ACCEPTED_B;
  surfaces.journal.index.content.usedMap = true;
  surfaces.journal.index.content.combinatorFingerprint = "anchor:C1:1";
  surfaces.index.usedMap = true;
  surfaces.index.running = true;
  surfaces.index.constLine = 1;
  surfaces.index.badgeOnConstant = "C1";
  surfaces.index.badgeOnConstantLine = 7;
  surfaces.index.badges = [{ label: "C1", top: 240, line: 7 }];
  assert.throws(
    () => assertSurfacesAligned(surfaces, {
      baselineB: surfaces.baselineB,
      requireJournal: true,
    }),
    /индекс: badge не на строке Constant|индекс:/,
  );
});

test("T03 — допустимое переиспользование диагностики B при том же ok", () => {
  const surfaces = syntheticSurfaces(null);
  surfaces.diagnostics.renderStatusMark = DIAG_MARK_B;
  surfaces.diagnostics.domDiagnosticsMark = DIAG_MARK_B;
  surfaces.journal.diagnostics = {
    graphKey: surfaces.acceptedGraphKey,
    accepted: ACCEPTED_B,
    content: { kind: "ok", itemsFingerprint: "", documentState: "Код проверен" },
  };
  assert.doesNotThrow(() => assertSurfacesAligned(surfaces, {
    baselineB: surfaces.baselineB,
    requireJournal: true,
  }));
});

test("T03 — idle: planner-карта B не подтверждает индекс A", () => {
  const surfaces = syntheticSurfaces(null);
  surfaces.journal.index = {
    graphKey: GRAPH_A,
    accepted: ACCEPTED_A,
    content: { combinatorFingerprint: "", marksFingerprint: "", usedMap: false },
  };
  surfaces.index.usedMap = false;
  surfaces.index.badges = [];
  surfaces.index.badgeOnConstant = "";
  surfaces.index.combinatorFingerprint = "";
  surfaces.index.idleCombinatorFingerprint = "planner-B-C1";
  assert.throws(
    () => assertSurfacesAligned(surfaces, {
      baselineB: surfaces.baselineB,
      requireJournal: true,
    }),
    /индекс:/,
  );
});

test("T03 — run: метка C1 без строки gutter — дефект наблюдения", () => {
  const surfaces = syntheticSurfaces(null);
  surfaces.index.badges = [{ label: "C1", top: 120, line: 0 }];
  surfaces.index.badgeOnConstant = "";
  surfaces.index.badgeOnConstantLine = 0;
  assert.throws(
    () => assertSurfacesAligned(surfaces, {
      baselineB: surfaces.baselineB,
      requireJournal: true,
    }),
    /метка без сопоставления строки gutter|нет метки на строке Constant/,
  );
});

test("T03 — idle: run-only badge запрещён", () => {
  const surfaces = syntheticSurfaces(null);
  surfaces.journal.index.content.usedMap = false;
  surfaces.index.usedMap = false;
  surfaces.index.idleCombinatorFingerprint = "8:C1:1";
  surfaces.index.idleConstantLine = 1;
  surfaces.index.idleConstantLabel = "C1";
  assert.throws(
    () => assertSurfacesAligned(surfaces, {
      baselineB: surfaces.baselineB,
      requireJournal: true,
    }),
    /idle не показывает run-only badge/,
  );
});

test("T03 — негатив unit: подсказки без red_9", () => {
  assert.throws(
    () => assertSurfacesAligned(syntheticSurfaces("hints"), {
      baselineB: syntheticSurfaces(null).baselineB,
      requireJournal: true,
    }),
    /подсказки: (fingerprint не соответствует B|нет сети red_9|устаревшая сеть)/,
  );
});

test("T03 — контрпример grok-08/10: panel B, hints red_1", () => {
  const surfaces = syntheticSurfaces(null);
  surfaces.hints.options = [{ value: "red_1", text: "red_1" }];
  surfaces.hints.activeValue = "red_1";
  surfaces.hints.optionsFingerprint = "red_1";
  assert.throws(
    () => assertSurfacesAligned(surfaces, { baselineB: surfaces.baselineB, requireJournal: true }),
    /подсказки:/,
  );
});

test("T05b — waitTopologyIdle: нет моста, pending false, панель непуста", () => {
  assert.equal(
    isBridgeTopologyIdle({
      metricsPending: false,
      bridgeInstalled: false,
      bridgeReady: null,
      blocks: 4,
    }),
    false,
  );
});

test("T05b — waitTopologyIdle: pending false, isReady !== true, панель непуста", () => {
  assert.equal(
    isBridgeTopologyIdle({
      metricsPending: false,
      bridgeInstalled: true,
      bridgeReady: false,
      blocks: 4,
    }),
    false,
  );
});

test("T05b — waitTopologyIdle: pending false и bridge.isReady", () => {
  assert.equal(
    isBridgeTopologyIdle({
      metricsPending: false,
      bridgeInstalled: true,
      bridgeReady: true,
      blocks: 0,
    }),
    true,
  );
});

test("T05b — isTopologyIdleSnapshot: нет моста, pending false, панель непуста", () => {
  assert.equal(
    isTopologyIdleSnapshot({
      stepDisabled: false,
      metricsPending: false,
      bridgeInstalled: false,
      bridgeReady: null,
      blocks: 4,
    }),
    false,
  );
});

test("T05b — isTopologyIdleSnapshot: pending false, мост не готов, blocks > 0", () => {
  assert.equal(
    isTopologyIdleSnapshot({
      stepDisabled: false,
      metricsPending: false,
      bridgeInstalled: true,
      bridgeReady: false,
      blocks: 4,
    }),
    false,
  );
});

test("T03 — пустая запись wire oracle запрещает успех", () => {
  const surfaces = syntheticSurfaces(null);
  surfaces.expectedWire = "";
  surfaces.panel.networks = [];
  surfaces.baselineB = { ...surfaces.baselineB, wire: "", panelMark: "" };
  assert.throws(
    () => assertSurfacesAligned(surfaces, { baselineB: surfaces.baselineB, requireJournal: true }),
    /wire oracle: пустая|панель: пустые networks|панель: нет сети/,
  );
});

test("T05b — isTopologyIdleSnapshot: pendingTopology true не idle", () => {
  assert.equal(
    isTopologyIdleSnapshot({
      stepDisabled: false,
      metricsPending: true,
      bridgeInstalled: true,
      bridgeReady: null,
      blocks: 4,
    }),
    false,
  );
});

test("T05b — старая панель без моста не idle", () => {
  assert.equal(
    isBridgeTopologyIdle({
      metricsPending: false,
      bridgeInstalled: false,
      blocks: 4,
    }),
    false,
  );
  assert.equal(
    isTopologyIdleSnapshot({
      stepDisabled: false,
      metricsPending: false,
      bridgeInstalled: false,
      bridgeReady: false,
      blocks: 4,
    }),
    false,
  );
});

test("T05b — isTopologyIdleSnapshot: мост готов при metrics false", () => {
  assert.equal(
    isTopologyIdleSnapshot({
      stepDisabled: false,
      metricsPending: false,
      bridgeInstalled: true,
      bridgeReady: true,
      graphSettled: false,
      blocks: 2,
    }),
    true,
  );
});

test("T03 — observableAnalysisRevisions включает renderStatusMark", () => {
  const surfaces = syntheticSurfaces(null);
  const obs = observableAnalysisRevisions(surfaces);
  assert.equal(obs.diagnostics, DIAG_MARK_B);
});