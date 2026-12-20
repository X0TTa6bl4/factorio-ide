/** Эталон дельты публикации и бюджета — без publication-delta.mjs. */

import assert from "node:assert/strict";
import { createConfigurationEditor } from "../../../src/config-editor.js";
import { networkKeyId } from "./a1-oracle.mjs";
import { channelBoundaryOracle, publicationWire } from "./channel-values-oracle.mjs";
import { readPublicationMetrics } from "../../../src/modules/publications/application/publication-metrics.mjs";

export function channelQueryFromPublication(publication, networkName, color = "green") {
  const network = publication.networks.find((item) => item.name === networkName && item.color === color)
    ?? publication.networks.find((item) => item.name === networkName);
  assert.ok(network, `сеть ${networkName}`);
  const row = (network.signals ?? []).find((item) => item.name === "signal-A");
  assert.ok(row, "signal-A");
  return {
    networkId: network.id,
    type: row.type,
    name: row.name,
    quality: row.quality ?? "normal",
  };
}

export function readChannelSnapshot(run, publication, subscriberId, networkName = "green_1") {
  const query = channelQueryFromPublication(publication, networkName);
  const contributors = run.contributors(query);
  assert.ok(contributors, "contributors");
  return {
    subscriberId,
    tick: publication.tick,
    total: contributors.total,
    sum: contributors.sum,
    values: (contributors.rows ?? []).map((item) => item.value).sort((a, b) => a - b),
    labels: (contributors.rows ?? []).map((item) => item.label).sort(),
  };
}

export function repeatReadsOracle(run, publication, networkName = "green_1") {
  const subs = ["panel-a", "panel-b"];
  const reads = [];
  for (const subscriberId of subs) {
    reads.push(readChannelSnapshot(run, publication, subscriberId, networkName));
  }
  for (const subscriberId of subs) {
    reads.push(readChannelSnapshot(run, publication, subscriberId, networkName));
  }
  for (let i = 1; i < reads.length; i += 1) {
    assert.deepEqual(reads[i].values, reads[0].values, `повтор ${reads[i].subscriberId}`);
    assert.equal(reads[i].total, reads[0].total, `итог ${reads[i].subscriberId}`);
  }
  return { reads, subscriberCount: subs.length };
}

export function createPublicationOrderAcceptor(seed = { tick: 0, publicationOrder: 0 }) {
  let state = { ...seed };
  let planGeneration = 0;
  return {
    read() {
      return { ...state, planGeneration };
    },
    accept({ tick, publicationOrder }) {
      if (publicationOrder <= state.publicationOrder) {
        return { accepted: false, reason: "stale-order" };
      }
      state = { ...state, tick, publicationOrder };
      return { accepted: true, state: { ...state } };
    },
    invalidatePlan() {
      planGeneration += 1;
    },
    planGeneration() {
      return planGeneration;
    },
  };
}

export function networkKeyForName(compiled, name, color = "green", scope = "global") {
  const wire = publicationWire(compiled, scope, name, color);
  assert.ok(wire, name);
  return wire.networkKey ?? networkKeyId({
    scope: wire.scope,
    sectionId: wire.scope === "global" ? null : wire.sectionId,
    color: wire.color,
    name: wire.name,
  });
}

/** Эталон полного снимка вне измеряемого участка (тот же API, что run.publication). */
export function fullPublicationChannelOracle(run, publication, compiled, simulation, networkName) {
  return channelBoundaryOracle(run, publication, compiled, simulation, { networkName });
}

export function expectedBudgetSingleChannelStep(sourceCount = 1) {
  return {
    historyCaptures: 1,
    runtimeCapture: 1,
    publicationReads: 1,
    boundaryDiffPasses: 1,
    boundaryDiffScanned: null,
    aggregationCalls: sourceCount,
    networksProcessed: 1,
    fullPublications: 0,
    publicationPrepares: 1,
    dirtyKeyCount: 1,
  };
}

export function assertBudgetMatches(actual, expected, label = "бюджет") {
  const fields = [
    "historyCaptures",
    "runtimeCapture",
    "publicationReads",
    "boundaryDiffPasses",
    "aggregationCalls",
    "networksProcessed",
    "fullPublications",
    "publicationPrepares",
  ];
  for (const field of fields) {
    assert.equal(actual[field], expected[field], `${label}: ${field}`);
  }
  if (typeof expected.dirtyKeyCount === "number") {
    assert.equal(actual.dirtyKeys?.length ?? 0, expected.dirtyKeyCount, `${label}: dirtyKeys`);
  }
}

export function controlDoubleReadBudget(run, publication, networkName = "green_1000") {
  const query = channelQueryFromPublication(publication, networkName);
  run.contributors(query);
  run.contributors(query);
  return { publicationReads: 2, aggregationCalls: 2 };
}

export async function launchConfigEditorScenario(schemeText, { step = true, extraStep = false } = {}) {
  const editor = createConfigurationEditor({ text: schemeText });
  const launched = await editor.launch();
  assert.equal(launched.applied, true, launched.message ?? "launch config");
  if (step) {
    const stepped = await editor.step();
    assert.equal(stepped.applied, true);
  }
  if (extraStep) {
    const stepped = await editor.step();
    assert.equal(stepped.applied, true);
  }
  const publication = editor.publication();
  assert.ok(publication, "публикация config-editor");
  return {
    launchPath: "config-editor",
    editor,
    publication,
  };
}

export function channelRowConstant(publication, networkName, color = "green") {
  const network = publication.networks.find((item) => item.name === networkName && item.color === color)
    ?? publication.networks.find((item) => item.name === networkName);
  assert.ok(network, networkName);
  const row = (network.signals ?? []).find((item) => item.name === "signal-A");
  return { network, row };
}