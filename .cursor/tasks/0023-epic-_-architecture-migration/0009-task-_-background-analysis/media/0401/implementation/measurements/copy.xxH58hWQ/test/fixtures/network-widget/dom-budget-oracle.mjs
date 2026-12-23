/**
 * Сценарии UI-06: 1000 сетей, patch одного канала, счётчики DOM-бюджета.
 */

import assert from "node:assert/strict";
import { vm04ThousandBaseline, vm04ThousandChanged } from "../projection/incremental-scenarios.mjs";
import {
  fullPresentationSnapshot,
  incrementalDeliveryForRevision,
  withPresentationMeta,
} from "../projection/incremental-oracle.mjs";
import { launchViewmodelRun, presentationInput } from "../viewmodel/harness.mjs";
import { filterNetworkList } from "../../../ui/widgets/network-panel/filter-match.mjs";

export const UI06_SESSION = "ui06-dom-budget";
export const THOUSAND_TARGET_NETWORK = "green_1000";
export const THOUSAND_NEIGHBOR_LABELS = ["red_999", "red_998"];

export const NETWORK_WIDGET_DOM_BUDGET_STUB_MARKER = "NETWORK_WIDGET_DOM_BUDGET_STUB";

/** Ожидание инкрементального patch при 1000 сетях (без полного обхода и замены соседей). */
export function expectedPatchDomBudget() {
  return {
    fullRenderPasses: 0,
    allNetworksWalks: 0,
    networksSynced: 1,
    networkBlocksReplaced: 0,
    signalRowsUpdated: 1,
    signalRowsReplaced: 0,
  };
}

/** Ожидание пересчёта filterTerms при изменении строки поиска (одна видимая строка). */
export function expectedFilterControlBudget(comparedCount) {
  return {
    filterTermsCompared: comparedCount,
    filterInputEvents: 1,
  };
}

export function visibleSignalCount(snapshot, filterText) {
  let total = 0;
  for (const group of snapshot.groups ?? []) {
    const { networks } = filterNetworkList(group.networks ?? [], filterText);
    for (const network of networks) {
      total += network.signals?.length ?? 0;
    }
  }
  return total;
}

export function expectedFilterRecheckCount(snapshot, previousTerm, nextTerm) {
  const next = visibleSignalCount(snapshot, nextTerm);
  const prev = visibleSignalCount(snapshot, previousTerm);
  return Math.max(0, next - prev);
}

function findNetworkByLabel(snapshot, label) {
  for (const group of snapshot.groups ?? []) {
    for (const network of group.networks ?? []) {
      if (network.label === label) return network;
    }
  }
  return null;
}

export function signalKeysForNetworkLabels(snapshot, labels) {
  const keys = [];
  for (const label of labels) {
    const network = findNetworkByLabel(snapshot, label);
    assert.ok(network, `сеть ${label} в снимке`);
    const key = network.signals?.[0]?.signalKey;
    assert.ok(key, `signalKey для ${label}`);
    keys.push(key);
  }
  return keys;
}

async function presentationFromProject(projectSnap, version, sessionId) {
  const { run, compiled } = await launchViewmodelRun(projectSnap);
  const input = presentationInput({
    sessionId,
    snapshot: projectSnap,
    activeSectionId: "s1",
    runState: "current",
    publication: run.publication,
    compiled,
    version,
    tick: run.simulation.tick,
  });
  return withPresentationMeta(fullPresentationSnapshot(input), sessionId, version);
}

export async function buildThousandWidgetScenario() {
  const baseline = vm04ThousandBaseline();
  const changed = vm04ThousandChanged();
  const mountSnapshot = await presentationFromProject(baseline, 1, UI06_SESSION);
  const afterSnapshot = await presentationFromProject(changed, 2, UI06_SESSION);

  const networkCount = (mountSnapshot.groups ?? []).reduce(
    (sum, group) => sum + (group.networks?.length ?? 0),
    0,
  );
  assert.equal(networkCount, 1000, "ровно 1000 сетей в presentation");

  const delivery = incrementalDeliveryForRevision(mountSnapshot, afterSnapshot, {
    sessionId: UI06_SESSION,
    baseVersion: 1,
    version: 2,
  });
  assert.equal(delivery.type, "patch", `delivery.type=${delivery.type}`);

  const targetNet = findNetworkByLabel(afterSnapshot, THOUSAND_TARGET_NETWORK);
  assert.ok(targetNet, THOUSAND_TARGET_NETWORK);
  const expectedValue = targetNet.signals[0].value;

  return {
    mountSnapshot,
    valuePatch: delivery.patch,
    targetSignalKey: targetNet.signals[0].signalKey,
    neighborSignalKeys: signalKeysForNetworkLabels(mountSnapshot, THOUSAND_NEIGHBOR_LABELS),
    expectedDisplay: String(expectedValue),
    activeFilter: THOUSAND_TARGET_NETWORK,
    /** На pub08/1000 среди green только `green_1000`; терм `green_100` не расширяет выборку; `red` — контроль widen для UI-06.02. */
    filterWidenTerm: "red",
  };
}

export function assertDomBudgetMetrics(actual, expected) {
  assert.ok(actual && typeof actual === "object", NETWORK_WIDGET_DOM_BUDGET_STUB_MARKER);
  for (const [key, value] of Object.entries(expected)) {
    assert.equal(actual[key], value, `domBudget.${key}`);
  }
}