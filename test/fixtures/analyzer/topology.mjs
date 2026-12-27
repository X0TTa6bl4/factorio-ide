import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { BASE_CONFIGURATION } from "./baseline.mjs";
import { SIGNAL_A, SIGNAL_B, utf16SpanOccurrence } from "./expectations.mjs";
import {
  openProject, ok, revision, createAnalyzer, receiveSnapshot, analyze, assertValid, assertInvalid, circuit,
} from "./helpers.mjs";

export const west = "Constant Src(output:[r.n1],signals:[{signal:Signal.A,constant:2}])";
export const east = "Constant Src(output:[r.n1],signals:[{signal:Signal.A,constant:5}])";
export const bus = "Constant(output:[r.n1],signals:[])";
export const selector = "Selector(input:[r.n1],operation:COUNT,signal:Signal.Z)";

export function section(id, name, configuration, scope = "local") {
  return { id, name, type: "section", scope, configuration, events: "" };
}

export const G = [
  section("s1", "West", west), section("s2", "East", east),
  section("s3", "Bus", "", "global"), section("s4", "Spare", "", "global"),
];

export async function projectFor(input = G) {
  const chain = await openProject();
  const tree = typeof input === "string" ? [section("s1", "Main", input)] : input;
  const content = { ...chain.snapshot.content, tree: structuredClone(tree) };
  chain.snapshot = ok(chain.project.open(content), "Project.open");
  assert.equal(chain.snapshot.projectRevision, 0);
  assert.deepEqual(chain.snapshot.content.tree, tree);
  return chain;
}

export function apply(chain, change) {
  const { projectId, sessionId, projectRevision } = chain.snapshot;
  const operationId = randomUUID();
  const request = change.type === "text" ? change : { ...change, baseRevision: projectRevision };
  const accepted = ok(chain.project.apply({ projectId, sessionId, operationId, change: request }), "Project.apply");
  assert.equal(accepted.changed, true);
  assert.equal(accepted.operationId, operationId);
  assert.equal(accepted.previous, projectRevision);
  assert.equal(accepted.projectRevision, projectRevision + 1);
  chain.snapshot = ok(chain.project.snapshot(revision(accepted)), "Project.snapshot");
  return accepted;
}

export function edit(chain, sectionId, insert, from = 0, to) {
  const { content, documents } = chain.snapshot;
  const { configuration } = content.tree.find((s) => s.id === sectionId);
  const doc = documents.find((d) => d.sectionId === sectionId && d.kind === "configuration");
  const edits = [{ from, to: to ?? configuration.length, insert }];
  const accepted = apply(chain, { type: "text", patch: { ...doc, edits } });
  assert.deepEqual(accepted.documents, [{ ...doc, documentRevision: doc.documentRevision + 1 }]);
  return accepted;
}

export async function load(chain) {
  const analyzer = await createAnalyzer(chain);
  await receiveSnapshot(analyzer, chain.snapshot);
  return analyzer;
}

export async function start(input = G) {
  const chain = await projectFor(input);
  chain.analyzer = await load(chain);
  return chain;
}

export async function deliver(chain, change) {
  assert.equal(typeof chain.analyzer.change, "function", "Отсутствует Analyzer.change");
  assert.equal(ok(await chain.analyzer.change(change), "Analyzer.change"), null);
}

export function span(snapshot, sectionId, text, occurrence = 0) {
  const section = snapshot.content.tree.find((s) => s.id === sectionId);
  const doc = snapshot.documents.find((d) => d.sectionId === sectionId && d.kind === "configuration");
  return { ...doc, ...utf16SpanOccurrence(section.configuration, text, occurrence) };
}

// Явные ожидания по порядковым номерам объявлений в исходнике.
// Суммы не вычисляются по вкладам. Номер вхождения задаётся в пределах одного документа.
export const out = (index, sectionId, value = 0, occurrence = 0) => ({ index, sectionId, value, occurrence, direction: "out" });
export const input = (index, sectionId, occurrence = 0) => ({ index, sectionId, occurrence, direction: "in" });
export const net = (token, scope, total, ...links) => ({ token, scope, total, links });
export const local = (a = 2, b = 5) => [
  net("r.n1", "s1", a, out(0, "s1", a)), net("r.n1", "s2", b, out(1, "s2", b)),
];
export const shared = (...extra) => [
  net("r.n1", null, 7, out(0, "s1", 2), out(1, "s2", 5), ...extra),
];
export const F = BASE_CONFIGURATION;
export const pair = (a = 10) => [
  net("r.a", "s1", a, out(0, "s1", a), input(1, "s1", 1)),
  net("g.b", "s1", 0, out(1, "s1")),
];

export function checkConnections(built, devices, networkId, links) {
  assert.deepEqual(ok(built.getConnections(networkId), "getConnections"), links.map(({ index, direction }) => ({
    networkId, deviceId: devices[index].id, directions: [direction],
  })));
}

export function checkAmounts(sim, devices, networkId, expected) {
  assert.equal(ok(sim.read(networkId, SIGNAL_A), "A на t0"), expected.total);
  const contributions = expected.links.filter((link) => link.value).map(({ index, value }) => ({
    deviceId: devices[index].id, value,
  }));
  assert.deepEqual(ok(sim.getContributions(networkId, SIGNAL_A), "вклады A"), contributions);
}

export function checkSource(actual, expected) {
  assert.deepEqual(actual, expected);
}

export async function inspectGraph(chain, analysis, expected, types, tick) {
  assertValid(analysis);
  assert.deepEqual(analysis.diagnostics, []);
  const { devices, networks } = analysis.definition;
  assert.deepEqual(devices.map((d) => d.type), types);
  assert.equal(networks.length, expected.length);
  const built = circuit(analysis.definition, chain.facts);
  const sim = ok(await built.createSimulation(), "createSimulation");
  const symbols = analysis.symbols.filter((s) => s.kind === "network");
  assert.equal(symbols.length, expected.length);
  const order = chain.snapshot.content.tree.map((s) => s.id);
  const bySource = (a, b) => order.indexOf(a.source.sectionId) - order.indexOf(b.source.sectionId)
    || a.source.from - b.source.from;
  assert.deepEqual(analysis.symbols, analysis.symbols.toSorted(bySource));
  const addresses = [];
  const ids = [];
  for (const [index, row] of expected.entries()) {
    const color = row.token.startsWith("r.") ? "red" : "green";
    const symbol = symbols[index];
    const id = symbol.id;
    ids.push(id);
    assert.equal(symbol.sectionId, row.scope);
    assert.equal(symbol.name, row.token.slice(2));
    assert.deepEqual(ok(built.getNetwork(id), "сеть символа"), { id, color });
    const [first] = row.links;
    checkSource(symbol.source, span(chain.snapshot, first.sectionId, row.token, first.occurrence));
    checkConnections(built, devices, id, row.links);
    checkAmounts(sim, devices, id, row);
    assert.equal(ok(sim.read(id, SIGNAL_B), "B на t0"), 0);
    for (const link of row.links) {
      const target = { deviceId: devices[link.index].id, networkId: id, direction: link.direction, color };
      addresses.push({ target, source: span(chain.snapshot, link.sectionId, row.token, link.occurrence) });
    }
  }
  assert.equal(new Set(ids).size, expected.length);
  addresses.sort(bySource);
  assert.deepEqual(analysis.sources, addresses);
  if (tick) {
    ok(await sim.step(), "step");
    const networkId = ids[tick.network];
    assert.equal(ok(sim.read(networkId, SIGNAL_B), "B на t1"), tick.total);
    assert.deepEqual(ok(sim.getContributions(networkId, SIGNAL_B), "вклады B"),
      tick.parts.map(([i, value]) => ({ deviceId: devices[i].id, value })));
  }
  return { ...analysis, ids, deviceIds: devices.map((device) => device.id) };
}

// Для сопоставления двух независимо выделенных наборов ID используем номера
// объявлений и сетей из проверенных выше ожиданий. В Engine передаётся исходный DTO.
function deviceData(view) {
  return view.definition.devices.map(({ id, input, output, ...params }) => ({
    params, input: input.map((net) => view.ids.indexOf(net)), output: output.map((net) => view.ids.indexOf(net)),
  }));
}

export async function verify(chain, expected, types = ["constant", "constant"], tick) {
  const current = await analyze(chain.analyzer, chain, true);
  const view = await inspectGraph(chain, current, expected, types, tick);
  const fresh = await load(chain);
  const other = await inspectGraph(chain, await analyze(fresh, chain, true), expected, types, tick);
  assert.deepEqual(deviceData(view), deviceData(other));
  if (chain.last) assert.notEqual(view.analysisId, chain.last.analysisId);
  chain.last = view;
  return view;
}

export async function verifyInvalid(chain, code, source) {
  const current = await analyze(chain.analyzer, chain);
  assertInvalid(current);
  assert.equal(current.diagnostics[0].code, code);
  if (source) checkSource(current.diagnostics[0].source, source);
  const other = await analyze(await load(chain), chain);
  assertInvalid(other);
  assert.deepEqual(current.diagnostics, other.diagnostics);
  return current;
}

export async function resolveAll(chain, view) {
  assert.equal(typeof chain.analyzer.resolve, "function", "Отсутствует Analyzer.resolve");
  for (const { target, source } of view.sources) {
    checkSource(ok(await chain.analyzer.resolve(view.analysisId, target), "resolve"), source);
  }
}
