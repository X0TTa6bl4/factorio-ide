/** Независимый эталон канала на границе тика — без channel-values.mjs. */

import assert from "node:assert/strict";
import { Signal } from "../../../src/index.js";
import { INT32_MAX, INT32_MIN } from "../../../src/int32.js";
import { buildPublicationConnections } from "../../../src/modules/publications/application/connections.mjs";
import { networkKeyId } from "./a1-oracle.mjs";

const signalA = Signal.Signals.signal_A;

export function publicationWire(compiled, scope, name, color = "green") {
  const wires = compiled.plan?.wires ?? [];
  if (scope === "global") {
    return wires.find((wire) => wire.scope === "global" && wire.name === name && wire.color === color)
      ?? wires.find((wire) => wire.name === name && wire.color === color)
      ?? null;
  }
  return wires.find((wire) => (
    wire.scope === scope
    && wire.name === name
    && wire.color === color
  )) ?? null;
}

export function engineNetwork(compiled, wire) {
  return compiled.circuit?.networks?.find((item) => item.id === wire.id) ?? null;
}

export function buildConnectionsBundle(compiled) {
  return {
    publicPlan: compiled.plan,
    portLinks: compiled.editorTopology?.ports ?? [],
  };
}

export function connectionsForNetworkKey(compiled, networkKey) {
  const built = buildPublicationConnections(buildConnectionsBundle(compiled));
  return (built.connections ?? []).filter((row) => row.networkKey === networkKey);
}

export function channelRowFromPublication(publication, wireId, signalName, quality = "normal") {
  const network = publication.networks.find((item) => item.id === wireId);
  assert.ok(network, `сеть ${wireId}`);
  const row = (network.signals ?? []).find(
    (item) => item.name === signalName && (item.quality ?? "normal") === quality,
  );
  return { network, row };
}

export function channelBoundaryOracle(run, publication, compiled, simulation, options = {}) {
  const {
    scope = "global",
    networkName = "green_1",
    color = "green",
    signalName = "signal-A",
    readerName = "reader",
    removedSourceName = null,
  } = options;
  const pubNetwork = publication.networks.find((item) => (
    item.scope === "global" && item.name === networkName && item.color === color
  )) ?? publication.networks.find((item) => item.name === networkName && item.color === color);
  assert.ok(pubNetwork, `publication/${networkName}`);
  const wire = (compiled.plan?.wires ?? []).find((item) => item.id === pubNetwork.id)
    ?? publicationWire(compiled, scope, networkName, color);
  assert.ok(wire, `${scope}/${networkName}`);
  const networkKey = wire.networkKey ?? networkKeyId({
    scope: wire.scope,
    sectionId: wire.scope === "global" ? null : wire.sectionId,
    color: wire.color,
    name: wire.name,
  });
  const { row } = channelRowFromPublication(publication, wire.id, signalName);
  assert.ok(row, `канал ${signalName}`);
  const report = run.contributors({
    networkId: wire.id,
    type: row.type,
    name: row.name,
    quality: row.quality ?? "normal",
  });
  assert.ok(report);
  const connections = connectionsForNetworkKey(compiled, networkKey);
  const engine = engineNetwork(compiled, wire);
  const simulationTotal = engine && simulation
    ? simulation.read(engine, signalA)
    : row.constant;

  return {
    networkKey,
    channelKey: `${row.type}\0${row.name}\0${row.quality ?? "normal"}`,
    wireId: wire.id,
    connectionCount: connections.length,
    contributionCount: report.rows.length,
    total: report.total,
    sum: report.sum,
    rowConstant: row.constant,
    contributionValues: report.rows.map((item) => item.value).sort((a, b) => a - b),
    contributionLabels: report.rows.map((item) => item.label).sort(),
    readerContributes: report.rows.some((item) => item.label.includes(readerName)),
    removedSourcePresent: removedSourceName
      ? report.rows.some((item) => item.label.includes(removedSourceName))
      : false,
    simulationTotal,
  };
}

export function channelEmptyOracle(publication, compiled) {
  const wire = publicationWire(compiled, "global", "green_1", "green");
  assert.ok(wire, "green_1");
  const network = publication.networks.find((item) => item.id === wire.id);
  const row = network?.signals?.find((item) => item.name === "signal-A");
  return {
    hasSignalRow: Boolean(row),
    networkPresent: Boolean(network),
  };
}

export function channelOverflowOracle(run, publication, compiled, simulation) {
  const base = channelBoundaryOracle(run, publication, compiled, simulation);
  return {
    ...base,
    expectsTotal: INT32_MIN,
    expectsValues: [1, INT32_MAX].sort((a, b) => a - b),
  };
}

export function engineControlOracle(simulation, compiled) {
  return {
    tick: simulation.tick,
    historyTicks: simulation.historyTicks(),
    historyLimit: simulation.historyLimit,
    seed: compiled.seed ?? null,
  };
}