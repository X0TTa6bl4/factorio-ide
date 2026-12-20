import {
  constant,
  project,
  pub06AfterNeighborEdits,
  pub06AfterOwnerShuffle,
  pub06GlobalOwnerBaseline,
  pub08ThousandSnapshot,
  section,
} from "../publications/scenarios.mjs";

export const CT06_SESSION_A = "ct06-session-a";
export const CT06_SESSION_B = "ct06-session-b";

export function vm03TwoNetworkSnapshot(leftValue = 1, rightValue = 2, extraMid = false) {
  const lines = [
    constant("left", "green_1", leftValue),
    constant("right", "green_2", rightValue),
  ];
  if (extraMid) {
    lines.splice(1, 0, constant("mid", "green_2", 5));
  }
  return project(
    [section({ id: "s1", type: "global-section", name: "Pair", scheme: lines.join("\n") })],
    "s1",
  );
}

export function vm03TwoNetworkNeighborOnly(extraMid) {
  if (extraMid) {
    return vm03TwoNetworkSnapshot(1, 2, true);
  }
  return vm03TwoNetworkSnapshot(1, 2, false);
}

/** Та же пара green_1/green_2 (1/2), добавлен red_1 — для VM-03.02. */
export function vm03WithExtraNetworkSnapshot() {
  return project(
    [
      section({
        id: "s1",
        type: "global-section",
        name: "Pair",
        scheme: [
          constant("left", "green_1", 1),
          constant("right", "green_2", 2),
          constant("extra", "red_1", 3),
        ].join("\n"),
      }),
    ],
    "s1",
  );
}

export function vm04ThousandBaseline() {
  return pub08ThousandSnapshot(1);
}

export function vm04ThousandChanged() {
  return pub08ThousandSnapshot(7);
}

export function vm04StructureBaseline() {
  return pub06GlobalOwnerBaseline();
}

export function vm04StructureAfterNeighbor() {
  return pub06AfterNeighborEdits(pub06GlobalOwnerBaseline());
}

export function vm04StructureAfterOwner() {
  return pub06AfterOwnerShuffle(pub06GlobalOwnerBaseline());
}

export function ct06BaselineSnapshot() {
  return vm03TwoNetworkSnapshot(10, 20);
}

export function ct06AddedSnapshot() {
  return project(
    [
      section({
        id: "s1",
        type: "global-section",
        name: "Seq",
        scheme: [
          constant("left", "green_1", 10),
          constant("right", "green_2", 20),
          constant("extra", "red_1", 3),
        ].join("\n"),
      }),
    ],
    "s1",
  );
}

export function ct06RemovedSnapshot() {
  return vm03TwoNetworkSnapshot(10, 20);
}

export function ct06FixedSnapshot() {
  return vm03TwoNetworkSnapshot(11, 20);
}

export function ct06ReorderedSnapshot() {
  return project(
    [
      section({
        id: "s1",
        type: "global-section",
        name: "Seq",
        scheme: [
          constant("right", "green_2", 20),
          constant("left", "green_1", 11),
        ].join("\n"),
      }),
    ],
    "s1",
  );
}

/** Версии 10…16 для CT-06: add/remove/fix/reorder/stale/back. */
export function ct06RevisionPlan() {
  return [
    { version: 10, projectSnapshot: ct06BaselineSnapshot },
    { version: 11, projectSnapshot: ct06AddedSnapshot },
    { version: 12, projectSnapshot: ct06RemovedSnapshot },
    { version: 13, projectSnapshot: ct06FixedSnapshot },
    { version: 14, projectSnapshot: ct06ReorderedSnapshot },
    { version: 15, projectSnapshot: ct06ReorderedSnapshot, runState: "stale" },
    { version: 16, projectSnapshot: ct06ReorderedSnapshot, back: true },
  ];
}