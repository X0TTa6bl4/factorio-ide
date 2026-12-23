import assert from "node:assert/strict";
import { buildPublicationConnections } from "../../../src/modules/publications/application/connections.mjs";
import { buildNetworkPanelSnapshot } from "../../../src/modules/network-presentation/application/index.mjs";
import {
  pub03ConfigProducers,
  pub03MultiSectionSnapshot,
} from "../publications/scenarios.mjs";
import { launchViewmodelRun, presentationInput } from "../viewmodel/harness.mjs";
import {
  CT_LIVE_SESSION_CONFIG,
  CT_LIVE_SESSION_SECTION,
} from "./expected.mjs";

export async function livePresentationSnapshotSectionRun() {
  const snapshot = pub03MultiSectionSnapshot();
  const { compiled, publication } = await launchViewmodelRun(snapshot);
  const input = presentationInput({
    sessionId: CT_LIVE_SESSION_SECTION,
    snapshot,
    activeSectionId: "s2",
    runState: "current",
    publication,
    compiled,
  });
  return buildNetworkPanelSnapshot(input);
}

export function livePresentationSnapshotConfigEditor() {
  const producers = pub03ConfigProducers();
  const { networks, connections } = buildPublicationConnections(producers);
  const activeSectionId = producers.publicPlan.wires[0]?.sectionId ?? "base";
  const compiled = {
    ok: true,
    revision: "config-editor-fixture",
    editorTopology: { networks, connections },
    combinatorIndex: producers.combinatorIndex ?? null,
  };
  const input = presentationInput({
    sessionId: CT_LIVE_SESSION_CONFIG,
    snapshot: { sections: [] },
    activeSectionId,
    runState: "none",
    publication: null,
    compiled,
  });
  assert.equal(producers.launchPath, "config-editor");
  return buildNetworkPanelSnapshot(input);
}