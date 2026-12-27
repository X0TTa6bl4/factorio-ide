import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { EXPECTED_CONTRACT_TESTS } from "../../fixtures/runner-acceptance/expected-cleaned-suite.mjs";
import { independentDiscoveredPaths } from "../../fixtures/runner-acceptance/suite-planning.mjs";
import { SIGNAL_A } from "../../fixtures/analyzer/expectations.mjs";
import {
  ok, assertFault, revision, analyze, receiveSnapshot, circuit, checkF,
} from "../../fixtures/analyzer/helpers.mjs";
import {
  G, F, west, east, bus, selector, projectFor, start, apply, edit, deliver, span,
  out, input, net, local, shared, pair, checkConnections, checkAmounts, checkSource,
  inspectGraph, verify, verifyInvalid, resolveAll,
} from "../../fixtures/analyzer/topology.mjs";

const assertion = { code: "ERR_ASSERTION" };
const two = ["constant", "constant"];
const three = [...two, "constant"];
const typesF = ["constant", "arithmetic"];
const tickF = { network: 1, total: 20, parts: [[1, 20]] };
const [src, calc] = F.split("\n");

function disjoint(before, after) {
  for (const id of after) assert.ok(!before.includes(id), "Повторно использован ID " + id);
}

function sameIds(a, b) {
  assert.deepEqual(a.deviceIds, b.deviceIds);
  assert.deepEqual(a.ids, b.ids);
}

// Ошибка одного читателя при неизменной метке R. Для старой ссылки
// сохраняем прежнюю Net, чтобы Engine мог реально построить ошибочную схему.
async function staleEast(analysis, previous, facts) {
  const copy = structuredClone(analysis);
  const { devices, networks } = copy.definition;
  const current = devices[0].output[0];
  devices[1].output = [previous.id];
  networks.push(previous);
  assert.deepEqual(revision(copy), revision(analysis));
  assert.equal(copy.schemeId, analysis.schemeId);
  const built = circuit(copy.definition, facts);
  const sim = ok(await built.createSimulation(), "контроль устаревшей связи");
  const [expected] = shared(out(2, "s3"));
  assert.equal(ok(sim.read(current, SIGNAL_A), "отделён East"), 2);
  assert.equal(ok(sim.read(previous.id, SIGNAL_A), "локальный East"), 5);
  assert.throws(() => checkConnections(built, devices, current, expected.links), assertion);
  assert.throws(() => checkAmounts(sim, devices, current, expected), assertion);
}

test("AN-00", async () => {
  const paths = independentDiscoveredPaths().filter((file) => file.startsWith("test/contract/"));
  const file = "test/contract/analyzer/topology.test.mjs";
  assert.deepEqual(EXPECTED_CONTRACT_TESTS, paths);
  const omitted = EXPECTED_CONTRACT_TESTS.filter((path) => path !== file);
  assert.deepEqual(paths.filter((path) => !omitted.includes(path)), [file]);
  assert.throws(() => assert.deepEqual(omitted, paths), assertion);

  const chain = await start(F);
  const analysis = await analyze(chain.analyzer, chain, true);
  await checkF(analysis.definition, chain.facts);
  const view = await inspectGraph(chain, analysis, pair(), typesF, tickF);
  const lost = structuredClone(analysis);
  lost.definition.devices[1].input = [];
  assert.deepEqual(revision(lost), revision(analysis));
  assert.equal(lost.schemeId, analysis.schemeId);
  await assert.rejects(() => inspectGraph(chain, lost, pair(), typesF, tickF), assertion);
  const shifted = structuredClone(analysis);
  shifted.sources[1].source = shifted.sources[0].source;
  await assert.rejects(() => inspectGraph(chain, shifted, pair(), typesF, tickF), assertion);
  assert.throws(() => sameIds(view, { ...view, ids: view.ids.toReversed() }), assertion);
  assert.throws(() => disjoint(view.deviceIds, view.deviceIds), assertion);

  const first = await projectFor(G);
  const second = await projectFor(G);
  assert.notEqual(first.snapshot.sessionId, second.snapshot.sessionId);
  const before = first.snapshot;
  const initial = second.snapshot;
  const accepted = edit(second, "s3", bus);
  const after = second.snapshot;
  assert.equal(before.projectRevision, 0);
  assert.equal(initial.projectRevision, 0);
  assert.equal(initial.content.tree[2].configuration, "");
  assert.equal(initial.sessionId, after.sessionId);
  assert.deepEqual(before.content.tree.map((s) => s.configuration), [west, east, "", ""]);
  assert.equal(after.projectRevision, 1);
  assert.deepEqual(after.content.tree.map((s) => s.configuration), [west, east, bus, ""]);
  assert.equal(accepted.documents[0].documentRevision, 1);
  assert.deepEqual(first.snapshot, ok(first.project.snapshot(revision(before)), "сохранение r0"));
  for (const code of ["stale", "unknown-id", "base-mismatch", "invalid-input"]) {
    assert.throws(() => assertFault({ ok: true, value: null }, code), assertion);
    assert.throws(() => assertFault({ ok: false, error: { code: "other" } }, code), assertion);
  }

  const direct = {
    schemeId: randomUUID(), profile: "base", version: chain.catalog.version,
    networks: [{ id: "shared", color: "red" }],
    devices: [
      { id: "west", type: "constant", enabled: true, input: [], output: ["shared"], signals: [{ signal: SIGNAL_A, constant: 2 }] },
      { id: "east", type: "constant", enabled: true, input: [], output: ["shared"], signals: [{ signal: SIGNAL_A, constant: 5 }] },
      { id: "bus", type: "constant", enabled: true, input: [], output: ["shared"], signals: [] },
    ],
  };
  const built = circuit(direct, chain.facts);
  const sim = ok(await built.createSimulation(), "реальная сумма 7");
  const [expected] = shared(out(2, "s3"));
  checkConnections(built, direct.devices, "shared", expected.links);
  checkAmounts(sim, direct.devices, "shared", expected);
  assert.throws(() => checkConnections(built, direct.devices, "shared", shared(input(2, "s3"))[0].links), assertion);
  assert.throws(() => checkAmounts(sim, direct.devices, "shared", { ...expected, links: expected.links.toReversed() }), assertion);
  await staleEast({ ...revision(after), schemeId: direct.schemeId, definition: direct },
    { id: "old-east", color: "red" }, chain.facts);
});

test("AN-01", async () => {
  const chain = await start();
  const before = await verify(chain, local());
  await deliver(chain, edit(chain, "s3", bus));
  const joined = await verify(chain, shared(out(2, "s3")), three);
  disjoint(before.ids, joined.ids);
  await deliver(chain, edit(chain, "s4", bus));
  const both = await verify(chain, shared(out(2, "s3"), out(3, "s4")), [...three, "constant"]);
  assert.deepEqual(both.ids, joined.ids);
  await deliver(chain, edit(chain, "s3", ""));
  const spare = await verify(chain, shared(out(2, "s4")), three);
  assert.deepEqual(spare.ids, joined.ids);
  await deliver(chain, edit(chain, "s4", ""));
  const split = await verify(chain, local());
  disjoint([...before.ids, ...joined.ids], split.ids);
  assert.deepEqual([before, joined, both, spare, split].map((v) => v.projectRevision), [0, 1, 2, 3, 4]);
});

test("AN-02", async () => {
  const chain = await start();
  await verify(chain, local());
  const types = [...two, "selector"];
  await deliver(chain, edit(chain, "s3", selector));
  await verify(chain, shared(input(2, "s3")), types);
  await deliver(chain, apply(chain, { type: "setScope", id: "s3", scope: "local" }));
  await verify(chain, [...local(), net("r.n1", "s3", 0, input(2, "s3"))], types);
});

test("AN-03", async () => {
  const chain = await start();
  const colors = west.replace("r.n1", "g.n1,r.n1");
  const mixed = [net("g.n1", null, 2, out(0, "s1", 2), out(2, "s3")), ...local()];
  await verify(chain, local());
  await deliver(chain, edit(chain, "s1", colors));
  const separate = await verify(chain, [net("g.n1", "s1", 2, out(0, "s1", 2)), ...local()]);
  assert.deepEqual(separate.definition.devices[0].output, [separate.ids[1], separate.ids[0]]);
  await deliver(chain, edit(chain, "s3", bus.replace("r.n1", "g.n1")));
  const joined = await verify(chain, mixed, three);
  assert.deepEqual(joined.definition.devices[0].output, [joined.ids[1], joined.ids[0]]);
  assert.deepEqual(joined.ids.slice(1), separate.ids.slice(1));
  disjoint(separate.ids, [joined.ids[0]]);
  for (const [text, code, token, occurrence] of [
    [colors + "\nConstant(output:[r.N1],signals:[])", "duplicate-name", "r.N1", 0],
    [west.replace("r.n1", "r.n1,r.n1"), "invalid-input", "r.n1", 1],
    [west.replace("r.n1", "r.n1,r.n2"), "invalid-input", "r.n2", 0],
  ]) {
    await deliver(chain, edit(chain, "s1", text));
    await verifyInvalid(chain, code, span(chain.snapshot, "s1", token, occurrence));
    await deliver(chain, edit(chain, "s1", colors));
    sameIds(joined, await verify(chain, mixed, three));
  }
});

test("AN-04", async () => {
  const chain = await start();
  await verify(chain, local());
  const copy = apply(chain, { type: "copySection", id: "s1", name: "North", parentId: null });
  const north = copy.nodeId;
  assert.equal(north, "s5");
  await deliver(chain, copy);
  await verify(chain, [...local(), net("r.n1", north, 2, out(2, north, 2))], three);
  await deliver(chain, apply(chain, { type: "setScope", id: north, scope: "global" }));
  const joined = await verify(chain, [
    net("r.n1", null, 9, out(0, "s1", 2), out(1, "s2", 5), out(2, north, 2)),
  ], three);
  await deliver(chain, apply(chain, { type: "move", id: north, parentId: null, index: 0 }));
  const moved = await verify(chain, [
    net("r.n1", null, 9, out(0, north, 2), out(1, "s1", 2), out(2, "s2", 5)),
  ], three);
  assert.deepEqual(moved.ids, joined.ids);
  assert.deepEqual(moved.deviceIds, [joined.deviceIds[2], joined.deviceIds[0], joined.deviceIds[1]]);
  await deliver(chain, apply(chain, { type: "remove", id: north }));
  await verify(chain, local());
});

test("AN-05", async () => {
  const chain = await start(F);
  const first = await verify(chain, pair(), typesF, tickF);
  const [output, inlet] = first.sources;
  assert.throws(() => checkSource(output.source, inlet.source), assertion);
  await resolveAll(chain, first);
  for (const patch of [
    { color: "green" }, { direction: "in" }, { deviceId: first.deviceIds[1] }, { networkId: first.ids[1] },
  ]) {
    const wrong = { ...output.target, ...patch };
    assertFault(await chain.analyzer.resolve(first.analysisId, wrong), "unknown-id");
  }
  const second = await verify(chain, pair(), typesF, tickF);
  assertFault(await chain.analyzer.resolve(first.analysisId, output.target), "stale");
  await resolveAll(chain, second);
});

test("AN-06", async () => {
  const chain = await start(F);
  const before = await verify(chain, pair(), typesF, tickF);
  const pretty = "// 😀\n" + F.replace("Src(", "Src(   ").replace("Signal.A,", "Signal.A.normal,");
  await deliver(chain, edit(chain, "s1", pretty));
  const formatted = await verify(chain, pair(), typesF, tickF);
  assert.equal(formatted.schemeId, before.schemeId);
  sameIds(before, formatted);
  assert.equal(formatted.projectRevision, 1);
  assert.equal(formatted.sources[0].source.documentRevision, 1);
  assert.ok(formatted.sources[0].source.from > before.sources[0].source.from);
  await resolveAll(chain, formatted);
  const index = pretty.indexOf("10");
  await deliver(chain, edit(chain, "s1", "12", index, index + 2));
  const changed = await verify(chain, pair(12), typesF, { network: 1, total: 24, parts: [[1, 24]] });
  sameIds(formatted, changed);
  assert.notEqual(changed.schemeId, formatted.schemeId);
  await resolveAll(chain, changed);
});

test("AN-07", async () => {
  const chain = await start(F);
  const before = await verify(chain, pair(), typesF, tickF);
  await deliver(chain, edit(chain, "s1", F.replace("g.b", "g.")));
  const broken = await verifyInvalid(chain, "invalid-syntax");
  const target = before.sources[2].target;
  assertFault(await chain.analyzer.resolve(before.analysisId, target), "stale");
  const unavailable = await chain.analyzer.resolve(broken.analysisId, target);
  assert.equal(unavailable.ok, false);
  assert.ok(["stale", "unknown-id"].includes(unavailable.error.code));
  await deliver(chain, edit(chain, "s1", F));
  const restored = await verify(chain, pair(), typesF, tickF);
  sameIds(before, restored);
  assert.equal(restored.schemeId, before.schemeId);
  await resolveAll(chain, restored);
  await deliver(chain, edit(chain, "s1", src));
  const alone = await verify(chain, [net("r.a", "s1", 10, out(0, "s1", 10))], ["constant"]);
  assert.equal(alone.ids[0], before.ids[0]);
  assertFault(await chain.analyzer.resolve(alone.analysisId, target), "unknown-id");
  await deliver(chain, edit(chain, "s1", F));
  const back = await verify(chain, pair(), typesF, tickF);
  assert.equal(back.ids[0], before.ids[0]);
  assert.equal(back.deviceIds[0], before.deviceIds[0]);
  assert.notEqual(back.ids[1], before.ids[1]);
  assert.notEqual(back.deviceIds[1], before.deviceIds[1]);
  assertFault(await chain.analyzer.resolve(back.analysisId, target), "unknown-id");

  for (const [text, type] of [
    [F.replace("Calc(", "Other("), "arithmetic"],
    [src + "\nSelector Calc(input:[r.a],output:[g.b],operation:COUNT,signal:Signal.B)", "selector"],
  ]) {
    const separate = await start(F);
    const original = await verify(separate, pair(), typesF, tickF);
    await deliver(separate, edit(separate, "s1", text));
    const changed = await verify(separate, pair(), ["constant", type]);
    assert.deepEqual(changed.ids, original.ids);
    assert.equal(changed.deviceIds[0], original.deviceIds[0]);
    assert.notEqual(changed.deviceIds[1], original.deviceIds[1]);
    await resolveAll(separate, changed);
  }
});

test("AN-08", async () => {
  const anonymous = calc.replace(" Calc", "");
  const chain = await start(F);
  await verify(chain, pair(), typesF, tickF);
  await deliver(chain, edit(chain, "s1", src + "\n" + anonymous));
  const unnamed = await verify(chain, pair(), typesF, tickF);
  const startBlock = src.length + 1;
  await deliver(chain, edit(chain, "s1", "Constant(signals:[])\n", startBlock, startBlock));
  const inserted = await verify(chain, [
    net("r.a", "s1", 10, out(0, "s1", 10), input(2, "s1", 1)),
    net("g.b", "s1", 0, out(2, "s1")),
  ], [...two, "arithmetic"], { network: 1, total: 20, parts: [[2, 20]] });
  assert.equal(inserted.deviceIds[2], unnamed.deviceIds[1]);
  await resolveAll(chain, inserted);

  const duplicates = [
    net("r.a", "s1", 10, out(0, "s1", 10), input(1, "s1", 1), input(2, "s1", 2)),
    net("g.b", "s1", 0, out(1, "s1"), out(2, "s1", 0, 1)),
  ];
  const doubled = { network: 1, total: 40, parts: [[1, 20], [2, 20]] };
  const left = "// L\n" + anonymous;
  const right = "// R\n" + anonymous;
  const blocks = left + "\n" + right;
  for (const swap of [false, true]) {
    const separate = await start(src + "\n" + blocks);
    const types = [...typesF, "arithmetic"];
    const before = await verify(separate, duplicates, types, doubled);
    const replacement = swap ? right + "\n" + left : blocks.replaceAll("input:", "input:  ");
    await deliver(separate, edit(separate, "s1", replacement, startBlock, startBlock + blocks.length));
    const after = await verify(separate, duplicates, types, doubled);
    await resolveAll(separate, after);
    if (swap) {
      disjoint(before.deviceIds.slice(1), after.deviceIds.slice(1));
      for (const { target } of before.sources.slice(1)) {
        assertFault(await separate.analyzer.resolve(before.analysisId, target), "stale");
        assertFault(await separate.analyzer.resolve(after.analysisId, target), "unknown-id");
      }
    } else {
      sameIds(before, after);
      assert.equal(before.schemeId, after.schemeId);
    }
  }
});

test("AN-09", async () => {
  const one = west.replace("Src", "One").replace("r.n1", "r.x");
  const twoText = east.replace("Src", "Two").replace("r.n1", "r.y");
  const chain = await start(one + "\n" + twoText);
  const before = await verify(chain, [
    net("r.x", "s1", 2, out(0, "s1", 2)), net("r.y", "s1", 5, out(1, "s1", 5)),
  ]);
  await resolveAll(chain, before);
  const oneY = one.replace("r.x", "r.y");
  const twoX = twoText.replace("r.y", "r.x");
  await deliver(chain, edit(chain, "s1", oneY + "\n" + twoX));
  const switched = await verify(chain, [
    net("r.y", "s1", 2, out(0, "s1", 2)), net("r.x", "s1", 5, out(1, "s1", 5)),
  ]);
  assert.deepEqual(switched.ids, before.ids.toReversed());
  assert.deepEqual(switched.deviceIds, before.deviceIds);
  assert.notEqual(switched.schemeId, before.schemeId);
  await resolveAll(chain, switched);
  await deliver(chain, edit(chain, "s1", twoX + "\n" + oneY));
  const moved = await verify(chain, [
    net("r.x", "s1", 5, out(0, "s1", 5)), net("r.y", "s1", 2, out(1, "s1", 2)),
  ]);
  assert.deepEqual(moved.ids, before.ids);
  assert.deepEqual(moved.deviceIds, before.deviceIds.toReversed());
  assert.notEqual(moved.schemeId, switched.schemeId);
  await resolveAll(chain, moved);
});

test("AN-10", async () => {
  const chain = await start();
  const r0 = { ...chain };
  const before = await verify(r0, local());
  edit(chain, "s1", west.replace(":2", ":3"));
  const second = edit(chain, "s2", east.replace(":5", ":6"));
  assert.equal(second.previous, 1);
  assertFault(await chain.analyzer.change(second), "base-mismatch");
  const retained = await verify(r0, local());
  sameIds(before, retained);
  assert.equal(retained.schemeId, before.schemeId);

  await receiveSnapshot(chain.analyzer, chain.snapshot);
  const recovered = await verify(chain, local(3, 6));
  assert.equal(recovered.projectRevision, 2);
  assertFault(await chain.analyzer.snapshot(r0.snapshot), "stale");
  const stillCurrent = await verify(chain, local(3, 6));
  sameIds(recovered, stillCurrent);
  await deliver(chain, edit(chain, "s2", east.replace(":5", ":7")));
  const last = await verify(chain, local(3, 7));
  assert.equal(last.projectRevision, 3);
});

test("AN-11", async () => {
  const chain = await start();
  const r0 = { ...chain };
  const before = await verify(r0, local());
  const change = edit(chain, "s1", west.replace(":2", ":3"));
  for (const [code, breakInput] of [
    ["stale", (c) => { c.sessionId = randomUUID(); }],
    ["invalid-input", (c) => { delete c.documents; }],
    ["invalid-input", (c) => { c.documents = []; }],
    ["invalid-input", (c) => { c.documents[0].documentRevision = 2; }],
    ["invalid-input", (c) => { c.projectRevision = 2; }],
  ]) {
    const damaged = structuredClone(change);
    breakInput(damaged);
    assert.notDeepEqual(damaged, change);
    assertFault(await chain.analyzer.change(damaged), code);
    const retained = await verify(r0, local());
    sameIds(before, retained);
    assert.equal(retained.schemeId, before.schemeId);
  }
  await deliver(chain, change);
  await deliver(chain, structuredClone(change));
  const after = await verify(chain, local(3, 5));
  assert.equal(after.projectRevision, 1);
  assert.deepEqual(after.sources.map((entry) => entry.source.documentRevision), [1, 0]);
  sameIds(before, after);
});

test("AN-12", async () => {
  const chain = await start();
  const before = await verify(chain, local());
  await deliver(chain, apply(chain, { type: "rename", id: "s1", name: "North" }));
  const renamed = await verify(chain, local());
  sameIds(before, renamed);
  const eastNet = renamed.definition.networks.find((n) => n.id === renamed.ids[1]);
  await deliver(chain, edit(chain, "s3", bus));
  const joined = await verify(chain, shared(out(2, "s3")), three);
  disjoint(renamed.ids, joined.ids);
  await staleEast(joined, eastNet, chain.facts);
  await resolveAll(chain, joined);
});
