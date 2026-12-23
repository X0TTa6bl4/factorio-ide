/**
 * Patch и константы для UI-08 (фокус и focusOwner).
 */

import { overviewSnapshot } from "./patch-oracle.mjs";

const LOCAL_NET = "fixture-overview-local";

export function patchRemoveCopperSignal(baseVersion, version) {
  const overview = overviewSnapshot(baseVersion);
  const remaining = structuredClone(overview.groups[0].networks[0].signals[0]);
  return {
    sessionId: overview.sessionId,
    baseVersion,
    version,
    runState: "current",
    tick: version,
    operations: [{
      op: "upsert",
      path: ["groups", 0, "networks", LOCAL_NET, "signals"],
      value: [remaining],
    }],
  };
}

export function patchRemoveLocalNetwork(baseVersion, version) {
  return {
    sessionId: overviewSnapshot(baseVersion).sessionId,
    baseVersion,
    version,
    runState: "current",
    tick: version,
    operations: [{
      op: "remove",
      path: ["groups", 0, "networks", LOCAL_NET],
    }],
  };
}