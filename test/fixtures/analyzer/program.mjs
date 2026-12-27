import assert from "node:assert/strict";
import { SIGNAL_A, SIGNAL_C } from "../engine-events/station.mjs";
import { utf16SpanOccurrence } from "./expectations.mjs";
import { analyze, assertInvalid, assertValid, circuit, ok, revision } from "./helpers.mjs";
import { apply, deliver, load, section, start } from "./topology.mjs";

export const anchor = "Constant Anchor(output:[r.output],signals:[])";
export const ports = [
  "Constant Src(output:[r.storage],signals:[{signal:Signal.A,constant:10}])",
  anchor,
  "Constant Green(output:[g.control],signals:[{signal:Signal.C,constant:3}])",
].join("\n");

export const sender = `Sender {
  public n = 0
  main() {
    this.n++
    const a = r.storage.get(Signal.A)
    this.old = r.output.get(Signal.A)
    this.c = g.control.get(Signal.C)
    this.a = a
    r.output.set(Signal.A, a + 1)
    if (this.tick === 4) this.send(S.Receiver, {type:"sample", data:{value:a}})
  }
}`;
export const receiver = `Receiver {
  public seen = 0
  main() {
    this.seen = r.output.get(Signal.A)
    this.previous = S.Sender.n
    this.mail = this.messages.getAll()
  }
}`;
export const station = sender + "\n" + receiver;
export const write = "r.output.set(Signal.A, a + 1)";
export const inherited = "g.inventory.set(Item.ironPlate, this.inventory)";
export const inventory = "Constant(output:[g.inventory],signals:[])";
export const base = `abstract Station {
  public inventory = 0
  main() { ${inherited} }
}`;
export const loading = `Loading extends Base.Station {
  constructor() { super(); this.inventory = this.randomInt(10, 50) }
}`;

export const home = (events, configuration = ports) => ({ ...section("s1", "S", configuration), events });
export const east = (events = receiver) => ({ ...section("s2", "East", anchor), events });
export const parents = (ordinary = false) => [
  { ...section("s2", "Base", ordinary ? inventory : ""), events: ordinary ? base.replace("abstract ", "") : base },
  home(loading, inventory),
];

function eventsDocument(snapshot, sectionId) {
  const doc = snapshot.documents.find((d) => d.sectionId === sectionId && d.kind === "events");
  assert.ok(doc, sectionId);
  return doc;
}

export function source(snapshot, token, occurrence = 0, sectionId = "s1") {
  const { events } = snapshot.content.tree.find((s) => s.id === sectionId);
  return { ...eventsDocument(snapshot, sectionId), ...utf16SpanOccurrence(events, token, occurrence) };
}

export async function replace(chain, insert, sectionId = "s1") {
  const doc = eventsDocument(chain.snapshot, sectionId);
  const before = chain.snapshot.content.tree.find((s) => s.id === sectionId).events;
  const edits = [{ from: 0, to: before.length, insert }];
  const change = apply(chain, { type: "text", patch: { ...doc, edits } });
  assert.deepEqual(change.documents, [{ ...doc, documentRevision: doc.documentRevision + 1 }]);
  await deliver(chain, change);
}

export async function atSeven(events = station) {
  const chain = await start([home("")]);
  for (const text of ["A", "AB", "A", "AB", "A", "AB", events]) await replace(chain, text);
  const { snapshot, project } = chain;
  assert.equal(snapshot.projectRevision, 7);
  const doc = { sectionId: "s1", kind: "events", documentRevision: 7 };
  assert.deepEqual(eventsDocument(snapshot, "s1"), doc);
  assert.equal(snapshot.content.tree[0].events, events);
  const read = ok(project.read({ ...revision(snapshot), sectionId: "s1", kind: "events",
    from: 0, to: events.length }), "D7");
  assert.equal(read.text, events);
  assert.equal(read.documentRevision, 7);
  return chain;
}

export async function valid(chain, analyzer = chain.analyzer, requireCircuit = false) {
  const analysis = await analyze(analyzer, chain, requireCircuit);
  assert.equal(analysis.status, "valid", JSON.stringify(analysis.diagnostics));
  assertValid(analysis);
  const { definition } = analysis;
  assert.equal(definition.program.version, 1);
  const built = circuit(definition, chain.facts);
  const events = definition.devices.filter((d) => d.type === "event");
  assert.deepEqual(definition.program.entries.map(({ deviceId, entry }) => [deviceId, entry]),
    events.map(({ id, entry }) => [id, entry]));
  return { analysis, built, ...definition };
}

export async function invalid(chain, code, token, occurrence = 0, sectionId = "s1") {
  const expected = source(chain.snapshot, token, occurrence, sectionId);
  const analysis = await analyze(chain.analyzer, chain);
  assertInvalid(analysis);
  assert.ok(!Object.hasOwn(analysis, "program"));
  const error = analysis.diagnostics.find((d) => d.level === "error");
  assert.equal(error.code, code, JSON.stringify(analysis.diagnostics));
  assert.deepEqual(error.source, expected);
  const fresh = await analyze(await load(chain), chain);
  assertInvalid(fresh);
  assert.deepEqual(fresh.diagnostics, analysis.diagnostics);
}

export function connection(networkId, device, ...directions) {
  return { networkId, deviceId: device.id, directions };
}

export function checkStation(view, peer = "S.Receiver") {
  const { devices, networks, program, built } = view;
  const separate = peer !== "S.Receiver";
  const [src, output, green, send] = devices;
  const receive = devices.at(-1);
  const local = separate ? devices[4] : output;
  const [R] = src.output, [O] = output.output, [G] = green.output, [other] = local.output;
  const constant = (id, port, signals) => ({ id, type: "constant", input: [], output: [port], enabled: true, signals });
  assert.deepEqual(devices, [
    constant(src.id, R, [{ signal: SIGNAL_A, constant: 10 }]),
    constant(output.id, O, []),
    constant(green.id, G, [{ signal: SIGNAL_C, constant: 3 }]),
    { id: send.id, entry: send.entry, type: "event", input: [R, O, G], output: [O] },
    ...(separate ? [constant(local.id, other, [])] : []),
    { id: receive.id, entry: receive.entry, type: "event", input: [other], output: [] },
  ]);
  assert.equal(networks.length, separate ? 4 : 3);
  assert.equal(new Set([R, O, G, other]).size, networks.length);
  assert.deepEqual(program.entries, [
    { deviceId: send.id, entry: send.entry, sectionId: "s1", publicFields: ["n"], networks: [
      { path: "r.storage", networkId: R, directions: ["in"] },
      { path: "r.output", networkId: O, directions: ["in", "out"] },
      { path: "g.control", networkId: G, directions: ["in"] },
    ], peers: [{ path: peer, deviceId: receive.id }] },
    { deviceId: receive.id, entry: receive.entry, sectionId: separate ? "s2" : "s1", publicFields: ["seen"],
      networks: [{ path: "r.output", networkId: other, directions: ["in"] }],
      peers: [{ path: "S.Sender", deviceId: send.id }] },
  ]);
  const links = [
    [R, "red", [connection(R, src, "out"), connection(R, send, "in")]],
    [O, "red", [connection(O, output, "out"), connection(O, send, "in", "out"),
      ...(separate ? [] : [connection(O, receive, "in")])]],
    [G, "green", [connection(G, green, "out"), connection(G, send, "in")]],
  ];
  if (separate) links.push([other, "red", [connection(other, local, "out"), connection(other, receive, "in")]]);
  for (const [id, color, expected] of links) {
    assert.deepEqual(ok(built.getNetwork(id), "цвет"), { id, color });
    assert.deepEqual(ok(built.getConnections(id), "связи"), expected);
  }
  return { R, O, G, send, receive };
}

export async function checkReferences(chain, analysis, device, networkId, direction, path, occurrences, sectionId, analyzer = chain.analyzer) {
  const target = { deviceId: device.id, networkId, direction, color: path.startsWith("g.") ? "green" : "red" };
  const rows = analysis.sources.filter((row) => row.target.deviceId === device.id
    && row.target.networkId === networkId && row.target.direction === direction);
  const expected = occurrences.map((i) => ({ target, source: source(chain.snapshot, path, i, sectionId) }));
  assert.deepEqual(rows, expected);
  assert.deepEqual(ok(await analyzer.resolve(analysis.analysisId, target), "resolve"), expected[0].source);
}
