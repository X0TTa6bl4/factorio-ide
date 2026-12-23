import { networkPanelFixture } from "../../../src/modules/network-presentation/fixtures/index.mjs";

export const SESSION_A = "ct04-session-a";
export const SESSION_B = "ct04-session-b";

function withVersion(sessionId, version, mutate) {
  const snap = networkPanelFixture("one-value");
  snap.sessionId = sessionId;
  snap.version = version;
  snap.runState = "current";
  snap.tick = version;
  const net = snap.groups[0].networks[0];
  net.signals[0].value = version;
  if (mutate) mutate(snap, net);
  return snap;
}

export function snapshotSessionA(version) {
  return withVersion(SESSION_A, version);
}

export function snapshotSessionB(version) {
  return withVersion(SESSION_B, version, (snap) => {
    snap.groups[0].networks[0].networkKey = "fixture-session-b-net";
    snap.groups[0].networks[0].label = "session-b";
  });
}

function signalValuePatch(sessionId, baseVersion, version, value) {
  const networkKey = sessionId === SESSION_B ? "fixture-session-b-net" : "fixture-net-green-s1";
  return {
    sessionId,
    baseVersion,
    version,
    runState: "current",
    tick: version,
    operations: [{
      op: "upsert",
      path: ["groups", 0, "networks", networkKey, "signals", 0],
      value: {
        signalKey: '["w1","item","green_1","normal"]',
        type: "item",
        name: "green_1",
        quality: "normal",
        label: "item · green_1",
        value,
        filterTerms: {
          name: "green_1",
          type: "item",
          quality: "normal",
          label: "item · green_1",
        },
        contributions: [],
      },
    }],
  };
}

export function patchA10to11() {
  return signalValuePatch(SESSION_A, 10, 11, 11);
}

export function patchA11to12() {
  return signalValuePatch(SESSION_A, 11, 12, 12);
}

export function patchA10to13() {
  return signalValuePatch(SESSION_A, 10, 13, 13);
}

export function patchA11to13() {
  return signalValuePatch(SESSION_A, 11, 13, 13);
}

export function patchABaseGap() {
  return signalValuePatch(SESSION_A, 11, 13, 13);
}

export function patchSessionBFromA() {
  return signalValuePatch(SESSION_B, 12, 13, 99);
}

export function deliverySnapshot(snapshot, options = {}) {
  return { type: "snapshot", snapshot, meta: options };
}

export function deliveryPatch(patch) {
  return { type: "patch", patch };
}

export function treeFixtureSnapshot() {
  const snap = networkPanelFixture("add-remove");
  snap.sessionId = SESSION_A;
  snap.version = 20;
  snap.runState = "current";
  snap.tick = 20;
  return snap;
}

export function parentNetworkKey(snap) {
  return snap.groups[0].networks[0].networkKey;
}

export function childNetworkKey(snap) {
  return snap.groups[0].networks[1].networkKey;
}

export function patchRemoveNetwork(sessionId, baseVersion, version, networkKey) {
  return {
    sessionId,
    baseVersion,
    version,
    operations: [{
      op: "remove",
      path: ["groups", 0, "networks", networkKey],
    }],
  };
}

export function patchRemoveParentAndTouchChild(snap) {
  const parent = parentNetworkKey(snap);
  const child = childNetworkKey(snap);
  return {
    sessionId: snap.sessionId,
    baseVersion: snap.version,
    version: snap.version + 1,
    operations: [
      { op: "remove", path: ["groups", 0, "networks", parent] },
      {
        op: "upsert",
        path: ["groups", 0, "networks", child, "signals", 0],
        value: { value: 1 },
      },
    ],
  };
}

export function patchRemoveAndUpsertSameKey(snap, networkKey) {
  return {
    sessionId: snap.sessionId,
    baseVersion: snap.version,
    version: snap.version + 1,
    operations: [
      { op: "remove", path: ["groups", 0, "networks", networkKey] },
      {
        op: "upsert",
        path: ["groups", 0, "networks", networkKey],
        value: structuredClone(snap.groups[0].networks.find((n) => n.networkKey === networkKey)),
      },
    ],
  };
}

export function patchMissingParent(snap) {
  return {
    sessionId: snap.sessionId,
    baseVersion: snap.version,
    version: snap.version + 1,
    operations: [{
      op: "upsert",
      path: ["groups", 9, "networks", "ghost", "signals", 0],
      value: { value: 1 },
    }],
  };
}

export function patchBadReorder(snap) {
  const keys = snap.groups[0].networks.map((n) => n.networkKey);
  return {
    sessionId: snap.sessionId,
    baseVersion: snap.version,
    version: snap.version + 1,
    operations: [{
      op: "reorder",
      path: ["groups", 0, "networks"],
      order: [...keys].reverse().concat(keys[0]),
    }],
  };
}

export function patchValidFirstInvalidLast(snap) {
  const networkKey = parentNetworkKey(snap);
  return {
    sessionId: snap.sessionId,
    baseVersion: snap.version,
    version: snap.version + 1,
    operations: [
      {
        op: "upsert",
        path: ["groups", 0, "networks", networkKey, "signals", 0],
        value: {
          ...structuredClone(snap.groups[0].networks[0].signals[0]),
          value: 50,
        },
      },
      {
        op: "upsert",
        path: ["groups", 0, "networks", networkKey, "signals", 0],
        value: "not-a-signal",
      },
    ],
  };
}

export function patchValidRemoveParent(snap) {
  return patchRemoveNetwork(
    snap.sessionId,
    snap.version,
    snap.version + 1,
    parentNetworkKey(snap),
  );
}