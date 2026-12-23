/**
 * Сценарии UI-04: два экземпляра, NAV-05 команды red/green.
 */

import { networkPanelFixture } from "../../../src/modules/network-presentation/fixtures/index.mjs";
import { FIXTURE_SESSION, patchOverviewSignalValue } from "./patch-oracle.mjs";

export const UI04_TARGET_KEY = "tgt-ui04-dual-combinator";
const SIDE_SECTION = "s2";

export function expectedNavigationRed() {
  return {
    targetKey: UI04_TARGET_KEY,
    sectionId: SIDE_SECTION,
    view: "code",
    port: { direction: "out", color: "red" },
    bindingId: null,
  };
}

export function expectedNavigationGreen() {
  return {
    targetKey: UI04_TARGET_KEY,
    sectionId: SIDE_SECTION,
    view: "code",
    port: { direction: "out", color: "green" },
    bindingId: null,
  };
}

export function dualColorNavigationSnapshot(version = 1) {
  const snap = networkPanelFixture("overview");
  snap.sessionId = FIXTURE_SESSION;
  snap.version = version;
  snap.tick = version;
  snap.runState = "current";
  const local = snap.groups.find((group) => group.key === "local");
  const network = local.networks[0];
  network.connections = [
    {
      blockLabel: "A1-red",
      directionLabel: "Выход red_1",
      directions: ["out"],
      navigationTarget: { ...expectedNavigationRed() },
    },
    {
      blockLabel: "A1-green",
      directionLabel: "Выход green_1",
      directions: ["out"],
      navigationTarget: { ...expectedNavigationGreen() },
    },
  ];
  return snap;
}

export function dualColorNavigationPatch(baseVersion, version) {
  return patchOverviewSignalValue(baseVersion, version, 9);
}