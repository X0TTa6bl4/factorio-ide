/**
 * Сценарии patch/setData для UI-02, UI-03, UI-07 (ожидания отдельно от виджета).
 */

import { networkPanelFixture } from "../../../src/modules/network-presentation/fixtures/index.mjs";
import {
  patchBadReorder,
  patchMissingParent,
  patchRemoveAndUpsertSameKey,
  patchRemoveParentAndTouchChild,
  patchValidFirstInvalidLast,
  parentNetworkKey,
} from "../projection/version-scenarios.mjs";

export const FIXTURE_SESSION = "fixture-presentation-session";
export const FIXTURE_SESSION_NEXT = "fixture-presentation-session-b";

const LOCAL_NET = "fixture-overview-local";

export function overviewSnapshot(version = 1) {
  const snap = networkPanelFixture("overview");
  snap.sessionId = FIXTURE_SESSION;
  snap.version = version;
  snap.tick = version;
  snap.runState = "current";
  snap.groups[0].networks[0].signals[0].value = version <= 1 ? 3 : version;
  return snap;
}

export function overviewWithTwinLocal(version) {
  const snap = overviewSnapshot(version);
  const extra = structuredClone(networkPanelFixture("add-remove").groups[0].networks[1]);
  snap.groups[0].networks.push(extra);
  return snap;
}

function firstLocalSignal(snap) {
  return snap.groups[0].networks[0].signals[0];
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

export function freshOverviewSnapshot(version, value) {
  const snap = overviewSnapshot(version);
  snap.groups[0].networks[0].signals[0].value = value;
  return snap;
}

export function oneValuePatchFromOverview(baseVersion, version) {
  return patchOverviewSignalValue(baseVersion, version, 7);
}

export function snapshotV2WithNavigation() {
  const snap = networkPanelFixture("add-remove");
  snap.sessionId = FIXTURE_SESSION;
  const net = snap.groups[0].networks[0];
  net.connections = [{
    blockLabel: "jump-src",
    directionLabel: "Вход green_1",
    directions: ["in"],
    navigationTarget: {
      targetKey: "tgt-ui03-jump",
      sectionId: "s1",
      view: "code",
      port: null,
      bindingId: null,
    },
  }];
  return snap;
}

export function snapshotV3WithUpdatedJump() {
  const snap = snapshotV2WithNavigation();
  snap.version = 3;
  snap.tick = 3;
  snap.groups[0].networks[0].connections[0].blockLabel = "jump-src-v3";
  snap.groups[0].networks[0].connections[0].navigationTarget = {
    targetKey: "tgt-ui03-jump-v3",
    sectionId: "s1",
    view: "code",
    port: { direction: "in", color: "green" },
    bindingId: null,
  };
  return snap;
}

export function patchBaseGapAtV2() {
  return patchOverviewSignalValue(1, 3, 9);
}

export function patchForeignSessionAtV2() {
  return patchOverviewSignalValue(2, 3, 9, FIXTURE_SESSION_NEXT);
}

export function invalidPatchBadSignalField() {
  return {
    sessionId: FIXTURE_SESSION,
    baseVersion: 2,
    version: 3,
    operations: [{
      op: "upsert",
      path: ["groups", 0, "networks", "fixture-add", "signals", 0],
      value: "not-a-signal",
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

export function patchV10to11() {
  return patchOverviewSignalValue(10, 11, 11);
}

export function patchV11to12() {
  return patchOverviewSignalValue(11, 12, 12);
}

export function ct05InvalidPackages(snap) {
  const parent = parentNetworkKey(snap);
  return [
    patchValidFirstInvalidLast(snap),
    patchRemoveAndUpsertSameKey(snap, parent),
    patchRemoveParentAndTouchChild(snap),
    patchMissingParent(snap),
    patchBadReorder(snap),
  ];
}

export function nextSessionSnapshot() {
  return networkPanelFixture("next-session");
}

export const SIGNAL_KEY_PRIMARY = '["w1","item","green_1","normal"]';
export const SIGNAL_KEY_NEIGHBOR = '["w1","item","copper_1","normal"]';