/**
 * Сценарии CAT-02/CAT-03 каталога: patch, журнал навигации, dual-binding (независимо от стенда).
 */

import { networkPanelFixture } from "../../../src/modules/network-presentation/fixtures/index.mjs";
import { HTML_PROBE_LITERAL } from "../network-widget/dom-oracle.mjs";
import {
  FIXTURE_SESSION,
  FIXTURE_SESSION_NEXT,
  freshOverviewSnapshot,
  oneValuePatchFromOverview,
  overviewSnapshot,
  patchRemoveContributionAndAddNeighbor,
  SIGNAL_KEY_NEIGHBOR,
  SIGNAL_KEY_PRIMARY,
} from "../network-widget/patch-oracle.mjs";

export const CAT03_EVENT_TARGET_KEY = "tgt-cat03-paired-event";
export const CAT03_JOURNAL_HTML_PROBE = HTML_PROBE_LITERAL;
export const CAT03_BINDING_OUT = "b_out";
export const CAT03_BINDING_IN = "b_in";
export const CAT03_BRAVO_SECTION = "s2";

const LOCAL_NET = "fixture-overview-local";

export {
  oneValuePatchFromOverview,
  freshOverviewSnapshot,
  patchRemoveContributionAndAddNeighbor,
  SIGNAL_KEY_PRIMARY,
  SIGNAL_KEY_NEIGHBOR,
  FIXTURE_SESSION,
  FIXTURE_SESSION_NEXT,
};

function firstLocalSignal(snap) {
  return snap.groups[0].networks[0].signals[0];
}

export function patchRemoveContributionOnly(baseVersion, version) {
  const overview = overviewSnapshot(baseVersion);
  const signal = structuredClone(firstLocalSignal(overview));
  signal.contributions = [];
  return {
    sessionId: FIXTURE_SESSION,
    baseVersion,
    version,
    operations: [{
      op: "upsert",
      path: ["groups", 0, "networks", LOCAL_NET, "signals", 0],
      value: signal,
    }],
  };
}

export function dualBindingNavigationSnapshot(version = 1) {
  const snap = networkPanelFixture("overview");
  snap.sessionId = FIXTURE_SESSION;
  snap.version = version;
  snap.tick = version;
  snap.runState = "current";
  const local = snap.groups.find((group) => group.key === "local");
  const network = local.networks[0];
  network.connections = [
    {
      blockLabel: "cat03-bind-out",
      directionLabel: "Привязка out",
      directions: ["out"],
      navigationTarget: expectedBindingOutPayload(),
    },
    {
      blockLabel: "cat03-bind-in",
      directionLabel: "Привязка in",
      directions: ["in"],
      navigationTarget: expectedBindingInPayload(),
    },
  ];
  return snap;
}

export function expectedBindingOutPayload() {
  return {
    targetKey: CAT03_EVENT_TARGET_KEY,
    sectionId: CAT03_BRAVO_SECTION,
    view: "events",
    port: { direction: "out", color: "green" },
    bindingId: CAT03_BINDING_OUT,
  };
}

export function expectedBindingInPayload() {
  return {
    targetKey: CAT03_EVENT_TARGET_KEY,
    sectionId: CAT03_BRAVO_SECTION,
    view: "events",
    port: { direction: "out", color: "red" },
    bindingId: CAT03_BINDING_IN,
  };
}

/** Текст строки журнала каталога (payload onNavigate, одна строка). */
export function formatCatalogNavigateLine(payload, { sessionId = FIXTURE_SESSION } = {}) {
  const portText = payload.port ? JSON.stringify(payload.port) : "null";
  const binding = payload.bindingId ?? "null";
  return [
    "navigate",
    `sessionId=${sessionId}`,
    `sectionId=${payload.sectionId}`,
    `view=${payload.view}`,
    `targetKey=${payload.targetKey}`,
    `port=${portText}`,
    `bindingId=${binding}`,
  ].join(" ");
}

export function expectedDualBindingJournalLines(sessionId = FIXTURE_SESSION) {
  return [
    formatCatalogNavigateLine(expectedBindingOutPayload(), { sessionId }),
    formatCatalogNavigateLine(expectedBindingInPayload(), { sessionId }),
  ];
}

/** Видимые строки журнала стенда: подпись (как текст) + пробел + navigate-строка. */
export function expectedDualBindingJournalLinesWithLabel(label, sessionId = FIXTURE_SESSION) {
  const prefix = label ? `${label} ` : "";
  return expectedDualBindingJournalLines(sessionId).map((line) => `${prefix}${line}`);
}

export function overviewPresentationAfterReset() {
  return {
    fixtureName: "overview",
    sessionId: FIXTURE_SESSION_NEXT,
    version: 1,
  };
}