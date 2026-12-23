/**
 * Итог канала и вклады на границе тика (шаг 0004/0400).
 */

import { Signal } from "../../../index.js";
import { addInt32 } from "../../../int32.js";
import { buildPublicationConnections } from "./connections.mjs";
import { networkKeyId } from "./identity.mjs";

const signalA = Signal.Signals.signal_A;

function assertOrThrow(condition, message) {
  if (!condition) throw new Error(message);
}

function publicationWire(compiled, scope, name, color = "green") {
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

function engineNetwork(compiled, wire) {
  return compiled.circuit?.networks?.find((item) => item.id === wire.id) ?? null;
}

function connectionsForNetworkKey(compiled, networkKey) {
  const built = buildPublicationConnections({
    publicPlan: compiled.plan,
    portLinks: compiled.editorTopology?.ports ?? [],
  });
  return (built.connections ?? []).filter((row) => row.networkKey === networkKey);
}

function channelRow(publication, wireId, signalName, quality = "normal") {
  const network = publication.networks.find((item) => item.id === wireId);
  if (!network) return { network: null, row: null };
  const row = (network.signals ?? []).find(
    (item) => item.name === signalName && (item.quality ?? "normal") === quality,
  );
  return { network, row };
}

function measureChannelBoundary(context) {
  const {
    run,
    simulation = null,
    compiled,
    publication,
    scope = "global",
    networkName = "green_1",
    signalName = "signal-A",
    color = "green",
    readerName = "reader",
  } = context ?? {};
  assertOrThrow(run && compiled && publication, "measureChannelBoundary: неполный контекст");
  const pubNetwork = publication.networks.find((item) => (
    item.scope === "global" && item.name === networkName && item.color === color
  )) ?? publication.networks.find((item) => item.name === networkName && item.color === color);
  assertOrThrow(pubNetwork, `publication/${networkName}`);
  const wire = (compiled.plan?.wires ?? []).find((item) => item.id === pubNetwork.id)
    ?? publicationWire(compiled, scope, networkName, color);
  assertOrThrow(wire, `${scope}/${networkName}`);
  const networkKey = wire.networkKey ?? networkKeyId({
    scope: wire.scope,
    sectionId: wire.scope === "global" ? null : wire.sectionId,
    color: wire.color,
    name: wire.name,
  });
  const { row } = channelRow(publication, wire.id, signalName);
  assertOrThrow(row, `канал ${signalName}`);
  const report = run.contributors({
    networkId: wire.id,
    type: row.type,
    name: row.name,
    quality: row.quality ?? "normal",
  });
  assertOrThrow(report, "contributors");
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
    simulationTotal,
  };
}

function assertMeasuredMatchesOracle(measured, oracle) {
  assertOrThrow(measured.networkKey === oracle.networkKey, "расхождение networkKey");
  assertOrThrow(measured.connectionCount === oracle.connectionCount, "расхождение числа подключений");
  assertOrThrow(measured.contributionCount === oracle.contributionCount, "расхождение числа вкладов");
  assertOrThrow(measured.total === oracle.total, `итог ${measured.total} ≠ ${oracle.total}`);
  assertOrThrow(measured.sum === oracle.sum, `сумма вкладов ${measured.sum} ≠ ${oracle.sum}`);
  assertOrThrow(measured.rowConstant === oracle.rowConstant, "constant в публикации");
  assertOrThrow(
    measured.simulationTotal === oracle.simulationTotal,
    `Simulation ${measured.simulationTotal} ≠ ${oracle.simulationTotal}`,
  );
  assertOrThrow(
    JSON.stringify(measured.contributionValues) === JSON.stringify(oracle.contributionValues),
    "значения вкладов",
  );
  assertOrThrow(measured.readerContributes === oracle.readerContributes, "вклад читателя");
}

function assertRemovedSourceAbsent(measured, removedSourceName) {
  if (!removedSourceName) return;
  const present = measured.contributionLabels.some((label) => label.includes(removedSourceName));
  assertOrThrow(!present, "старый источник в вкладах");
}

function assertContributorStep(step, expectedTotal, expectedValues = null) {
  assertOrThrow(step && typeof step.tick === "number", "шаг contributors");
  let sum = 0;
  for (const row of step.rows ?? []) sum = addInt32(sum, row.value);
  assertOrThrow(sum === step.sum, "sum вкладов");
  assertOrThrow(step.total === expectedTotal, `итог шага ${step.total} ≠ ${expectedTotal}`);
  if (expectedValues) {
    const values = (step.rows ?? []).map((item) => item.value).sort((a, b) => a - b);
    assertOrThrow(
      JSON.stringify(values) === JSON.stringify(expectedValues),
      "вклады шага",
    );
  }
}

/**
 * @param {object} context
 */
export function publicationChannelAtBoundary(context) {
  const measured = measureChannelBoundary(context);
  assertMeasuredMatchesOracle(measured, context.oracle);
  assertOrThrow(!measured.readerContributes, "читатель не должен давать вклад");
  return measured;
}

/**
 * @param {object} context
 */
export function publicationChannelAfterPlanChange(context) {
  const measured = measureChannelBoundary({
    ...context,
    readerName: context.oracle?.removedSourceName ? "reader" : (context.readerName ?? "reader"),
  });
  assertMeasuredMatchesOracle(measured, context.oracle);
  assertOrThrow(context.oracle?.removedSourcePresent === false, "oracle: старый источник");
  assertRemovedSourceAbsent(measured, "src12");
  return measured;
}

/**
 * @param {object} context
 */
export function publicationChannelZeroEmptyOverflow(context) {
  const { zero, empty, overflow } = context ?? {};
  const zeroMeasured = measureChannelBoundary({
    run: zero.run,
    compiled: zero.compiled,
    publication: zero.publication,
    readerName: "plus",
  });
  assertMeasuredMatchesOracle(zeroMeasured, zero.oracle);

  const emptyWire = publicationWire(empty.compiled, "global", "green_1", "green");
  assertOrThrow(emptyWire, "green_1");
  const emptyNetwork = empty.publication.networks.find((item) => item.id === emptyWire.id);
  const emptyRow = emptyNetwork?.signals?.find((item) => item.name === "signal-A");
  assertOrThrow(Boolean(emptyNetwork) === empty.oracle.networkPresent, "пустая сеть");
  assertOrThrow(Boolean(emptyRow) === empty.oracle.hasSignalRow, "показания пустой сети");

  const overflowMeasured = measureChannelBoundary({
    run: overflow.run,
    simulation: overflow.simulation,
    compiled: overflow.compiled,
    publication: overflow.publication,
  });
  assertMeasuredMatchesOracle(overflowMeasured, overflow.oracle);
  assertOrThrow(overflowMeasured.total === overflow.oracle.expectsTotal, "переполнение int32");

  return { zero: zeroMeasured, overflow: overflowMeasured };
}

/**
 * @param {object} context
 */
export function publicationChannelRunHistory(context) {
  const { steps, seed, compiled } = context ?? {};
  assertOrThrow(steps && compiled, "publicationChannelRunHistory: неполный контекст");
  assertContributorStep(steps.atTwo, 1, [-1, 2]);
  assertContributorStep(steps.atOne, 7, [2, 5]);
  assertContributorStep(steps.afterReset, 7);
  assertContributorStep(steps.fresh, 7);
  assertOrThrow(steps.atTwo.tick === 2, "тик после двух шагов");
  assertOrThrow(steps.atOne.tick === 1, "тик после back");
  assertOrThrow(steps.afterReset.tick === 1, "тик после reset");
  assertOrThrow(steps.fresh.tick === 1, "тик нового прогона");
  assertOrThrow(steps.atOne.total === steps.afterReset.total, "reset воспроизводит границу");
  assertOrThrow(steps.afterReset.total === steps.fresh.total, "новый прогон без старого итога");
  assertOrThrow(seed === 1, "фиксированный seed истории (как signal-contributors)");
  assertOrThrow(compiled.ok !== false, "сборка плана для истории");
  return { ok: true };
}