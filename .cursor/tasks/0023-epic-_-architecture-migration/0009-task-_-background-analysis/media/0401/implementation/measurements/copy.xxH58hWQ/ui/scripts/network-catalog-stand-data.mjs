/**
 * Снимки и patch для стенда каталога (согласовано с test/fixtures/network-catalog/actions-oracle.mjs).
 */

import { networkPanelFixture } from "/src/modules/network-presentation/fixtures/index.mjs";

export const FIXTURE_SESSION = "fixture-presentation-session";
export const FIXTURE_SESSION_NEXT = "fixture-presentation-session-b";
const LOCAL_NET = "fixture-overview-local";
const SIGNAL_KEY_PRIMARY = '["w1","item","green_1","normal"]';

export const CAT03_EVENT_TARGET_KEY = "tgt-cat03-paired-event";
export const CAT03_BINDING_OUT = "b_out";
export const CAT03_BINDING_IN = "b_in";
export const CAT03_BRAVO_SECTION = "s2";

function firstLocalSignal(snap) {
  return snap.groups[0].networks[0].signals[0];
}

export function overviewSnapshot(version = 1) {
  const snap = networkPanelFixture("overview");
  snap.sessionId = FIXTURE_SESSION;
  snap.version = version;
  snap.tick = version;
  snap.runState = "current";
  snap.groups[0].networks[0].signals[0].value = version <= 1 ? 3 : version;
  return snap;
}

export function freshOverviewSnapshot(version, value) {
  const snap = overviewSnapshot(version);
  snap.groups[0].networks[0].signals[0].value = value;
  return snap;
}

export function patchOverviewSignalValue(baseVersion, version, value, sessionId = FIXTURE_SESSION) {
  const template = firstLocalSignal(overviewSnapshot(baseVersion));
  return {
    sessionId,
    baseVersion,
    version,
    runState: "current",
    tick: version,
    operations: [{
      op: "upsert",
      path: ["groups", 0, "networks", LOCAL_NET, "signals", 0],
      value: { ...structuredClone(template), value },
    }],
  };
}

export function oneValuePatchFromOverview(baseVersion, version) {
  return patchOverviewSignalValue(baseVersion, version, 7);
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

export function patchRemoveContributionAndAddNeighbor(baseVersion, version) {
  const overview = overviewSnapshot(baseVersion);
  const signal = structuredClone(firstLocalSignal(overview));
  signal.contributions = [];
  const neighbor = structuredClone(networkPanelFixture("add-remove").groups[0].networks[1]);
  return {
    sessionId: FIXTURE_SESSION,
    baseVersion,
    version,
    operations: [
      {
        op: "upsert",
        path: ["groups", 0, "networks", LOCAL_NET, "signals", 0],
        value: signal,
      },
      {
        op: "upsert",
        path: ["groups", 0, "networks", neighbor.networkKey],
        value: neighbor,
      },
    ],
  };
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

export function primarySignalKey() {
  return SIGNAL_KEY_PRIMARY;
}