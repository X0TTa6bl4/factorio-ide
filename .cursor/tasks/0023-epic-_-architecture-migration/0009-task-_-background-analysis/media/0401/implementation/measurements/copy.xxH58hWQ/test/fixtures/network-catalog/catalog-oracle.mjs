/**
 * Независимые ожидания DOM каталога панели «Сети» (CAT-01, фикстуры 0006).
 */

import { networkPanelFixture } from "../../../src/modules/network-presentation/fixtures/index.mjs";
import { expectedTenByTenCounts } from "../network-widget/dom-oracle.mjs";

export function overviewPresentationKeys() {
  const snap = networkPanelFixture("overview");
  const local = snap.groups.find((group) => group.key === "local")?.networks?.[0];
  const globalNet = snap.groups.find((group) => group.key === "global")?.networks?.[0];
  return {
    localNetworkKey: local?.networkKey ?? null,
    globalNetworkKey: globalNet?.networkKey ?? null,
    localLabel: local?.label ?? null,
    globalLabel: globalNet?.label ?? null,
  };
}

export function expectedDomCountsForFixture(name) {
  switch (name) {
    case "empty":
      return {
        localNetworkBlocks: 0,
        connectionRows: 0,
        signalRows: 0,
      };
    case "no-signals": {
      const snap = networkPanelFixture("no-signals");
      const signals = snap.groups[0]?.networks?.[0]?.signals ?? [];
      return {
        localNetworkBlocks: 1,
        connectionRows: snap.groups[0]?.networks?.[0]?.connections?.length ?? 0,
        signalRows: signals.length,
        expectsEmptySignalPlaceholder: true,
      };
    }
    case "zero-total":
      return {
        localNetworkBlocks: 1,
        firstValueText: "0",
        expectsSignedContributions: true,
      };
    case "ten-by-ten": {
      const counts = expectedTenByTenCounts();
      return {
        localNetworkBlocks: 1,
        connectionRows: counts.connections,
        signalRows: counts.signals,
      };
    }
    case "long-labels": {
      const snap = networkPanelFixture("long-labels");
      const net = snap.groups[0]?.networks?.[0];
      const minBlockLabelLength = net?.connections?.[0]?.blockLabel?.length ?? 0;
      const minSignalNameLength = net?.signals?.[0]?.name?.length ?? 0;
      return {
        localNetworkBlocks: 1,
        minBlockLabelLength,
        minSignalNameLength,
      };
    }
    case "overview": {
      const snap = networkPanelFixture("overview");
      return {
        groupCount: snap.groups.length,
        localNetworkBlocks: snap.groups.find((g) => g.key === "local")?.networks?.length ?? 0,
        globalNetworkBlocks: snap.groups.find((g) => g.key === "global")?.networks?.length ?? 0,
        overviewLabel: snap.groups.find((g) => g.key === "local")?.networks?.[0]?.label ?? null,
      };
    }
    default:
      throw new Error(`catalog-oracle: неизвестная фикстура ${name}`);
  }
}