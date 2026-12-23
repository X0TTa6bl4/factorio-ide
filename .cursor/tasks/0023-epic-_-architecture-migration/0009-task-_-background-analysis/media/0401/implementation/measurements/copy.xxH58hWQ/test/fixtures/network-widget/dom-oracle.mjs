/**
 * Независимые ожидания DOM панели «Сети» для UI-01 (эталон 0020/0008, network-panel.js).
 */

import { networkPanelFixture } from "../../../src/modules/network-presentation/fixtures/index.mjs";

const HTML_PROBE = '<img src=x onerror="1">evil';

export function fixtureSnapshot(name) {
  return structuredClone(networkPanelFixture(name));
}

export function longLabelsSnapshotWithHtml() {
  const snapshot = fixtureSnapshot("long-labels");
  const localNet = snapshot.groups.find((group) => group.key === "local")?.networks?.[0];
  if (localNet?.connections?.[0]) {
    localNet.connections[0].blockLabel = HTML_PROBE;
  }
  if (localNet?.signals?.[0]) {
    localNet.signals[0].name = "<script>alert(1)</script>";
    localNet.signals[0].label = `item · ${localNet.signals[0].name}`;
    localNet.signals[0].filterTerms = {
      ...localNet.signals[0].filterTerms,
      name: localNet.signals[0].name.toLowerCase(),
      label: localNet.signals[0].label.toLowerCase(),
    };
  }
  return snapshot;
}

export function expectedTenByTenCounts() {
  return { connections: 10, signals: 10 };
}

export const HTML_PROBE_LITERAL = HTML_PROBE;