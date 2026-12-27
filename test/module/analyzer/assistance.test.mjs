import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { Engine } from "../../../src/engine/index.js";
import { EXPECTED_MODULE_TESTS } from "../../fixtures/runner-acceptance/expected-cleaned-suite.mjs";
import { independentDiscoveredPaths } from "../../fixtures/runner-acceptance/suite-planning.mjs";
import { SIGNAL_B, utf16SpanOccurrence } from "../../fixtures/analyzer/expectations.mjs";
import { assertFault, ok, revision, circuit, withoutSimulation } from "../../fixtures/analyzer/helpers.mjs";
import { F, G, bus, deliver, edit, start, span } from "../../fixtures/analyzer/topology.mjs";
import { home, ports, station, checkStation, valid, replace } from "../../fixtures/analyzer/program.mjs";
import { prefix, unchanged, mismatch, gap } from "../../fixtures/analyzer/assistance-prefix.mjs";
import {
  arithmetic, comparisons, marked, defaults, count, scope, documentOf, cursor,
  publish, index, attach, local, profileChain, input, complete, one, absent, inserted,
  highlight, tokenAt, format, acceptedChange,
} from "../../fixtures/analyzer/assistance.mjs";

const assertion = { code: "ERR_ASSERTION" };
const insertion = (from, insert) => ({ from, to: from, insert });
const replaceAll = (text, insert) => ({ from: 0, to: text.length, insert });

function checkPort(text, item) {
  inserted(text, item, "Arithmetic(input: [▶])");
}

function currentDocument(chain, at) {
  const { requestId, localSeq, position, ...identity } = at;
  assert.deepEqual(identity, { ...scope(chain), ...documentOf(chain) });
}

test("AH-00", async () => {
  const paths = independentDiscoveredPaths().filter((p) => p.startsWith("test/module/"));
  const file = "test/module/analyzer/assistance.test.mjs";
  assert.deepEqual(EXPECTED_MODULE_TESTS, paths);
  const omitted = EXPECTED_MODULE_TESTS.filter((p) => p !== file);
  assert.deepEqual(paths.filter((p) => !omitted.includes(p)), [file]);
  assert.throws(() => assert.deepEqual(omitted, paths), assertion);

  const chain = await start([home(station)]);
  const view = await valid(chain);
  const { send, receive } = checkStation(view);
  assert.deepEqual(view.analysis.symbols.filter((s) => s.kind === "event").map((s) => [s.name, s.id]),
    [["Sender", send.id], ["Receiver", receive.id]]);
  assert.deepEqual(view.analysis.symbols.filter((s) => s.kind === "field").map((s) => s.name), ["n", "seen"]);
  for (const [kind, text] of [["configuration", ports], ["events", station]]) {
    const doc = documentOf(chain, kind);
    assert.equal(doc.documentRevision, 0);
    const read = ok(chain.project.read({ ...revision(view.analysis), kind, sectionId: "s1", from: 0, to: text.length }), kind);
    assert.equal(read.text, text);
    assert.equal(read.documentRevision, 0);
  }
  assert.deepEqual(ok(Engine.getOperations("arithmetic"), "KA-02"), arithmetic);
  assert.deepEqual(ok(Engine.getOperations("decider"), "DC-01"), comparisons);

  const text = "Arithmetic(in)";
  const item = { replace: { from: 11, to: 13, insert: "input: []" }, caret: 19 };
  checkPort(text, item);
  assert.throws(() => checkPort(text, { ...item, caret: 20 }), assertion);
  assert.throws(() => checkPort(text, { ...item, replace: { ...item.replace, insert: "input: [" } }), assertion);
  const old = cursor(chain, 0);
  currentDocument(chain, old);
  const changed = edit(chain, "s1", ports + "\n");
  await deliver(chain, changed);
  assert.equal(documentOf(chain).documentRevision, 1);
  currentDocument(chain, cursor(chain, 0));
  assert.throws(() => currentDocument(chain, old), assertion);
});

test("AH-01", async () => {
  const chain = await start(F);
  const full = await publish(chain);
  await attach(chain, full);
  await index(chain, null);
  const first = "Arithmetic(operation:)";
  const second = "Decider(conditions:[{operation:}])";
  const text = first + "\n" + second;
  await input(chain, 1, [replaceAll(F, text)]);
  const a = cursor(chain, text.indexOf(")"), 1);
  const b = cursor(chain, text.indexOf("}"), 1);
  assert.notEqual(a.requestId, b.requestId);
  assert.equal(a.documentRevision, b.documentRevision);
  const left = await complete(chain, a);
  const right = await complete(chain, b);
  assert.deepEqual(left.map((s) => s.key).sort(), arithmetic.toSorted());
  assert.deepEqual(right.map((s) => s.key).sort(), comparisons.toSorted());
  for (const op of arithmetic) inserted(text, one(left, op), "Arithmetic(operation:" + op + "▶)\n" + second);
  for (const op of comparisons) inserted(text, one(right, op), first + "\nDecider(conditions:[{operation:" + op + "▶}])");
});

test("AH-02", async (t) => {
  for (const [sample, key, expected, used] of [
    ["Arithmetic(in▶)", "input", "Arithmetic(input: [▶])", []],
    ["Arithmetic(out▶)", "output", "Arithmetic(output: [▶])", []],
    ["Arithmetic(output:[],in▶)", "input", "Arithmetic(output:[], input: [▶])", ["output"]],
    ["Arithmetic(input:[],out▶)", "output", "Arithmetic(input:[], output: [▶])", ["input"]],
    ["Arithmetic(input:[]▶)", "output", "Arithmetic(input:[], output: [▶])", ["input"]],
    ["Arithmetic(output:[]▶)", "input", "Arithmetic(output:[], input: [▶])", ["output"]],
    ["Arithmetic(input:[], output:[]▶)", null, null, ["input", "output"]],
    ["Selector(operation:COUNT, ▶)", "signal", "Selector(operation:COUNT, signal: ▶)", ["sort", "compare", "operation"]],
  ]) {
    const { text, position } = marked(sample);
    const chain = await local(text);
    const items = await complete(chain, cursor(chain, position));
    absent(items, ...used);
    if (key) inserted(text, one(items, key), expected);
    t.diagnostic(sample);
  }
});

test("AH-03", async (t) => {
  for (const query of ["ironPlate", "IRON-PLATE", "ЖЕЛЕЗНАЯ ПЛИТА", "Iron plate"]) {
    const { text, position } = marked(count("Item." + query + "▶"));
    const chain = await local(text);
    const items = await complete(chain, cursor(chain, position));
    const item = one(items, "Item.ironPlate");
    assert.equal(item.label, "Железная плита");
    assert.deepEqual(item.category, ["intermediate-products", "raw-material"]);
    inserted(text, item, count("Item.ironPlate▶"));
    absent(items, "Recipe.ironPlate");
    t.diagnostic(query);
  }
  for (const [path, label] of [
    ["Item.waterBarrel", "Вода (бочка)"], ["Recipe.waterBarrel", "Наполнить бочку (Вода)"],
    ["Recipe.ironPlate", null],
  ]) {
    const { text, position } = marked(count(path + "▶"));
    const chain = await local(text);
    const items = await complete(chain, cursor(chain, position));
    if (label) {
      const item = one(items, path);
      assert.equal(item.label, label);
      inserted(text, item, count(path + "▶"));
      absent(items, path === "Item.waterBarrel" ? "Recipe.waterBarrel" : "Item.waterBarrel");
    } else absent(items, "Recipe.ironPlate", "Item.ironPlate");
    t.diagnostic(path);
  }
});

test("AH-04", async (t) => {
  for (const [profile, names] of [
    ["base", ["normal"]], ["space-age", ["normal", "uncommon", "rare", "epic", "legendary"]],
  ]) {
    const chain = await profileChain(profile);
    assert.deepEqual(ok(chain.catalog.getQualities(), profile).map((q) => q.name), names);
    const technical = ok(chain.catalog.getById("item/item-unknown"), profile);
    assert.equal(technical.role, "technical");
    await attach(chain, await publish(chain));
    const quality = marked(count("Item.ironPlate.▶"));
    await input(chain, 1, [replaceAll(F, quality.text)]);
    const items = await complete(chain, cursor(chain, quality.position, 1));
    assert.deepEqual(items.map((s) => s.key), names);
    for (const name of names) inserted(quality.text, one(items, name), count("Item.ironPlate." + name + "▶"));
    let previous = quality.text;
    let seq = 1;
    for (const [sample, excluded, expected] of [
      [count("Signal.each▶"), "Signal.each"],
      ["Arithmetic(leftOperand:{signal:Signal.each▶})", null, "Arithmetic(leftOperand:{signal:Signal.each▶})"],
      [count("Item." + technical.key + "▶"), "Item." + technical.key],
    ]) {
      const { text, position } = marked(sample);
      await input(chain, ++seq, [replaceAll(previous, text)]);
      const options = await complete(chain, cursor(chain, position, seq));
      if (excluded) absent(options, excluded);
      else inserted(text, one(options, "Signal.each"), expected);
      previous = text;
    }
    t.diagnostic(profile);
  }

  for (const [source, label] of [["en", "Iron plate"], ["id", "item/iron-plate"]]) {
    const chain = await profileChain("base", source);
    assert.deepEqual(ok(chain.catalog.getLabel("item/iron-plate"), "резерв"), { text: label, source });
    await attach(chain, await publish(chain));
    const { text, position } = marked(count("Item.ironPlate▶"));
    await input(chain, 1, [replaceAll(F, text)]);
    const item = one(await complete(chain, cursor(chain, position, 1)), "Item.ironPlate");
    assert.equal(item.label, label);
    inserted(text, item, count("Item.ironPlate▶"));
    t.diagnostic(source);
  }
});

test("AH-05", async (t) => {
  const chain = await start(G);
  const before = await publish(chain);
  assert.deepEqual(before.symbols.filter((s) => s.kind === "network").map((s) => s.sectionId), ["s1", "s2"]);
  async function suggest(analysis, sectionId, color, next) {
    await attach(chain, analysis);
    const base = chain.snapshot.content.tree.find((s) => s.id === sectionId).configuration;
    const prefix = base + "\nConstant(output:[" + color + ".";
    const text = prefix + "],signals:[])";
    await input(chain, 1, [insertion(base.length, text.slice(base.length))], "configuration", sectionId);
    const at = cursor(chain, prefix.length, 1, "configuration", sectionId);
    const items = await complete(chain, at, analysis.analysisId);
    inserted(text, one(items, color + "." + next), prefix + next + "▶],signals:[])");
    absent(items, color + ".n3");
    if (next === "n1") absent(items, color + ".n2");
    t.diagnostic(sectionId + " " + color + "." + next + " r" + analysis.projectRevision);
    return { items, at, text, prefix };
  }
  await suggest(before, "s1", "r", "n2");
  await suggest(before, "s1", "g", "n1");
  await suggest(before, "s3", "r", "n1");
  await suggest(before, "s3", "g", "n1");

  const change = edit(chain, "s3", bus);
  await deliver(chain, change);
  const after = await publish(chain);
  assert.deepEqual(after.symbols.filter((s) => s.kind === "network").map((s) => s.sectionId), [null]);
  await suggest(after, "s2", "r", "n2");
  const { at, text, prefix } = await suggest(after, "s4", "r", "n2");
  const own = await complete(chain, { ...at, requestId: randomUUID() }, null);
  absent(own, "r.n2");
  inserted(text, one(own, "r.n1"), prefix + "n1▶],signals:[])");
});

async function eventMenu(chain, analysisId, path, suffix = "") {
  const before = chain.snapshot.content.tree[0].events;
  const marker = "this.seen = ";
  const offset = before.indexOf(marker) + marker.length;
  assert.ok(offset >= marker.length);
  const tail = before.slice(offset);
  const insert = path + suffix + "\n    this.copy = ";
  await input(chain, 1, [insertion(offset, insert)], "events");
  const text = before.slice(0, offset) + insert + tail;
  const position = offset + path.length;
  const at = cursor(chain, position, 1, "events");
  const items = await complete(chain, at, analysisId);
  const select = (key, options = items) => inserted(text, one(options, key),
    before.slice(0, offset) + path + key + "▶" + suffix + "\n    this.copy = " + tail);
  return { items, at, select };
}

async function noSender(assistant, at, analysisId) {
  const result = await assistant.complete({ ...at, requestId: randomUUID() }, analysisId);
  if (result.ok) absent(result.value, "n", "S.Sender.n");
  else assertFault(result, "stale");
}

test("AH-06", async (t) => {
  const chain = await start([home(station)]);
  const analysis = await publish(chain);
  for (const [path, keys, hidden] of [
    ["S.Sender.", ["n"], ["old", "previous"]],
    ["this.messages.", ["getAll", "getNew", "getLast"], ["send", "get"]],
    ["r.storage.", ["get", "read", "set", "pulse", "clear"], ["send", "getAll"]],
  ]) {
    await attach(chain, analysis);
    const { items, select } = await eventMenu(chain, analysis.analysisId, path, path === "S.Sender." ? "" : "()");
    assert.deepEqual(items.map((s) => s.key).sort(), keys.toSorted());
    absent(items, ...hidden, "constructor", "charge", "key", "network", "peer", "public");
    for (const key of keys) select(key);
    t.diagnostic(path);
  }
  const withReport = station.replace("Receiver {", "Receiver {\n  report() {}");
  await replace(chain, withReport);
  const updated = await publish(chain);
  await attach(chain, updated);
  const methods = await eventMenu(chain, updated.analysisId, "this.", "()");
  methods.select("report");
  absent(methods.items, "constructor", "charge", "key", "network", "peer", "public");
  await attach(chain, updated);
  const members = await eventMenu(chain, updated.analysisId, "S.Sender.");
  members.select("n");
  await index(chain, null);
  absent(await complete(chain, { ...members.at, requestId: randomUUID() }), "n", "old", "S.Sender.n");
  await noSender(chain.assistant, members.at, updated.analysisId);
});

test("AH-07", async () => {
  const padding = "// 😀 отступ\n".repeat(100);
  const text = padding + F + "\n" + padding.trimEnd();
  assert.equal(text.split("\n").length, 202);
  const chain = await local(text);
  const [first, second] = F.split("\n");
  for (const [line, startAt, words] of [
    [second, padding.length + first.length + 1, ["Arithmetic", "input", "operation", "MUL", "outputSignal"]],
    [first, padding.length, ["Constant", "output", "signals", "constant", "10"]],
  ]) {
    const rows = await highlight(chain, cursor(chain, startAt), text, startAt, startAt + line.length);
    for (const word of words) tokenAt(rows, startAt + line.indexOf(word), word);
  }
  const cut = text.indexOf("😀") + 1;
  assertFault(await chain.assistant.highlight(cursor(chain, cut), { from: 0, to: padding.length }), "invalid-input");
  assertFault(await chain.assistant.highlight(cursor(chain, 0), { from: 0, to: cut }), "invalid-input");

  const line = '    this.note = "x // 😀" // строка';
  const events = padding + "Probe { main() {\n" + line + "\n} }\n" + padding;
  const other = await local(events, "events");
  const from = events.indexOf(line);
  const rows = await highlight(other, cursor(other, from, 0, "events"), events, from, from + line.length);
  const string = tokenAt(rows, events.indexOf('"x'), '"x // 😀"');
  const comment = tokenAt(rows, events.indexOf("// строка"), "// строка");
  assert.notEqual(string, comment);
  assert.notEqual(tokenAt(rows, events.indexOf("note"), "note"), comment);
});

test("AH-08", async () => {
  const short = "Arithmetic(operation:M)";
  const typing = await local(short);
  const items = await complete(typing, cursor(typing, short.length - 1));
  const mul = one(items, "MUL");
  inserted(short, mul, "Arithmetic(operation:MUL▶)");
  await input(typing, 1, [mul.replace]);
  const full = "Arithmetic(operation:MUL)";
  tokenAt(await highlight(typing, cursor(typing, mul.caret, 1), full), full.indexOf("MUL"), "MUL");

  const chain = await start([home(station), { ...G[1], configuration: F }]);
  const analysis = await publish(chain);
  await attach(chain, analysis);
  const members = await eventMenu(chain, analysis.analysisId, "S.Sender.");
  members.select("n");
  const warning = F.replace("source:[r]", "source:[]");
  const broken = warning.replace("],signals", "]signals");
  await withoutSimulation(chain.facts, async () => {
    for (const [seq, previous, text, level, code, token] of [
      [1, F, warning, "warning", "empty-source", "[]"],
      [2, warning, broken, "error", "invalid-syntax", "signals"],
    ]) {
      await input(chain, seq, [replaceAll(previous, text)], "configuration", "s2");
      const at = cursor(chain, text.length, seq, "configuration", "s2");
      const diagnostics = ok(await chain.assistant.validate(at), "validate");
      assert.deepEqual(diagnostics.map((d) => [d.level, d.code, d.source]), [
        [level, code, { ...documentOf(chain, "configuration", "s2"), ...utf16SpanOccurrence(text, token) }],
      ]);
      const current = await complete(chain, { ...members.at, requestId: randomUUID() }, analysis.analysisId);
      assert.deepEqual(current, members.items);
      members.select("n", current);
    }
  });
  assert.deepEqual(ok(chain.project.snapshot(revision(analysis)), "Project остался на r0"), chain.snapshot);
});

test("AH-09", async () => {
  const chain = await start([home(station)]);
  const other = await start([home(station)]);
  const analysis = await publish(chain);
  await attach(chain, analysis);
  const old = cursor(chain, 0);
  const members = await eventMenu(chain, analysis.analysisId, "S.Sender.");
  members.select("n");
  const { assistant } = chain;
  for (const [bad, code] of [
    [{ ...old, sessionId: other.snapshot.sessionId }, "stale"],
    [{ ...old, projectId: other.snapshot.projectId }, "stale"],
    [{ ...members.at, localSeq: 0 }, "stale"],
    [{ ...old, requestId: "bad" }, "invalid-input"],
    [{ ...old, sessionId: "bad" }, "invalid-input"],
    [{ ...old, position: -1 }, "invalid-input"],
    [{ ...old, position: ports.length + 1 }, "invalid-input"],
  ]) assertFault(await assistant.complete(bad, null), code);
  for (const position of [0, ports.length]) await complete(chain, cursor(chain, position));
  const changed = edit(chain, "s1", ports + "\n");
  await deliver(chain, changed);
  await acceptedChange(chain, changed);
  assertFault(await assistant.complete({ ...old, requestId: randomUUID() }, null), "stale");
  await complete(chain, cursor(chain, ports.length + 1));
  await noSender(assistant, members.at, analysis.analysisId);
  const latest = await publish(chain);
  assert.notEqual(latest.analysisId, analysis.analysisId);
  await index(chain, latest);
  const query = { ...members.at, requestId: randomUUID() };
  members.select("n", await complete(chain, query, latest.analysisId));
  await noSender(assistant, members.at, analysis.analysisId);
});

test("AH-10", async (t) => {
  for (const combined of [false, true]) {
    for (const first of [false, true]) {
      await prefix(combined, first);
      t.diagnostic((combined ? "AB" : "A, B") + " — сначала " + (first ? "settle" : "change"));
    }
  }
  await unchanged();
  await mismatch();
  await gap();
});

test("AH-11", async (t) => {
  const text = "Constant(enabled:true,signals:[])";
  const fields = "Constant(\n\tenabled: true,\n\tsignals: []\n)";
  for (const [rule, expected] of [
    [{ mode: "line" }, "Constant(enabled: true, signals: [])"],
    [{ mode: "fields" }, fields],
    [{ mode: "custom", breaks: ["signals"] }, "Constant(enabled: true,\n\tsignals: [])"],
    [null, fields],
  ]) {
    const chain = await local(text);
    assert.equal(await format(chain, text, rule ? { formats: { Constant: rule } } : defaults), expected);
    t.diagnostic(rule?.mode ?? "по умолчанию");
  }
});

async function checkOutput(chain, analysis) {
  const { definition } = analysis;
  const [, device] = definition.devices;
  assert.deepEqual(device.leftOperand.source, ["red", "green"]);
  assert.equal(device.input.length, 2);
  const [output] = device.output;
  const target = { deviceId: device.id, networkId: output, color: "green", direction: "out" };
  const source = ok(await chain.analyzer.resolve(analysis.analysisId, target), "g.b");
  assert.deepEqual(source, span(chain.snapshot, "s1", "g.b"));
  const built = circuit(definition, chain.facts);
  const sim = ok(await built.createSimulation(), "настоящая схема");
  ok(await sim.step(), "t1");
  assert.equal(ok(sim.read(output, SIGNAL_B), "B"), 20);
  assert.deepEqual(ok(sim.getContributions(output, SIGNAL_B), "Calc"), [{ deviceId: device.id, value: 20 }]);
  return source;
}

test("AH-12", async (t) => {
  const example = F.replace("input:[r.a]", "input:[r.a,g.idle]")
    .replace("source:[r]", "source:[g,r]").replace("Signal.A", "Signal.A.normal");
  for (const warning of [false, true]) {
    const text = "// сохранить 😀\n" + (warning ? "const extra = 5\n" : "") + example;
    const chain = await start(text);
    const first = await publish(chain);
    const expected = warning ? [["warning", "unused-const"]] : [];
    assert.deepEqual(first.diagnostics.map((d) => [d.level, d.code]), expected);
    const original = await checkOutput(chain, first);
    await attach(chain, first);
    const result = await format(chain, text);
    assert.ok(result.includes("[r, g]"));
    assert.ok(result.includes("Signal.A") && !result.includes(".normal"));
    assert.equal(result.split("// сохранить 😀").length, 2);
    const second = await publish(chain);
    assert.equal(second.schemeId, first.schemeId);
    assert.notEqual(second.analysisId, first.analysisId);
    assert.deepEqual(second.diagnostics.map((d) => [d.level, d.code]), expected);
    const updated = await checkOutput(chain, second);
    assert.notEqual(updated.from, original.from);
    assert.equal(updated.documentRevision, 1);
    t.diagnostic(warning ? "с предупреждением" : "без предупреждения");
  }
});

test("AH-13", async () => {
  const text = [
    "Probe {", "value(){return", "7}", "main(){", "if(true){",
    'this.s="x // y" // сохранить', "this.n=this.value()", "}", "}", "}",
  ].join("\n");
  const chain = await start([home(text, "")]);
  const first = await publish(chain);
  await attach(chain, first);
  const result = await format(chain, text, defaults, "events");
  assert.match(result, /^\tmain\(/m);
  assert.match(result, /^\t\tif\s*\(/m);
  assert.match(result, /^\t\t\tthis\.s\s*=\s*"x \/\/ y"/m);
  assert.match(result, /\/\/ сохранить/);
  assert.match(result, /\breturn[ \t]*\n\t\t7\b/);
  const second = await publish(chain);
  assert.equal(second.schemeId, first.schemeId);
  assert.notEqual(second.analysisId, first.analysisId);
  assert.deepEqual(second.definition.program.entries, first.definition.program.entries);
  const map = second.definition.program.modules[0].map;
  assert.ok(map.length && map.every(({ original }) => original.kind === "events" && original.documentRevision === 1));

  for (const [kind, broken] of [["configuration", "Constant(signals:["], ["events", "Probe { main() {"]]) {
    const bad = await local(broken, kind);
    const at = cursor(bad, broken.length, 0, kind);
    const failure = await bad.assistant.format(at, defaults);
    assertFault(failure, "invalid-syntax");
    assert.ok(!Object.hasOwn(failure, "value"));
    const rows = await highlight(bad, at, broken);
    tokenAt(rows, 0, kind === "events" ? "Probe" : "Constant");
    assert.deepEqual(ok(bad.project.snapshot(revision(bad.snapshot)), "D0"), bad.snapshot);
  }
});

test("AH-14", async (t) => {
  const chain = await local("Constant(enabled:true,signals:[])");
  for (const [name, rule] of [
    ["Unknown", { mode: "custom", breaks: ["signals"] }],
    ["Constant", { mode: "custom", breaks: ["missing"] }],
    ["Constant", { mode: "custom", breaks: ["signals", "signals"] }],
    ["Constant", { mode: "custom" }],
    ["Constant", { mode: "custom", breaks: [], extra: true }],
    ["Constant", { mode: "other", breaks: [] }],
  ]) {
    const failure = await chain.assistant.format(cursor(chain, 0), { formats: { [name]: rule } });
    assertFault(failure, "invalid-input");
    assert.ok(!Object.hasOwn(failure, "value"));
    t.diagnostic(name + " " + JSON.stringify(rule));
  }
  const manual = await local("");
  const typed = "Constant(   signals: [";
  const pasted = "{ signal:   Signal.A.normal,constant:1}])";
  await input(manual, 1, [insertion(0, typed)]);
  tokenAt(await highlight(manual, cursor(manual, typed.length, 1), typed), typed.indexOf("signals"), "signals");
  await input(manual, 2, [insertion(typed.length, pasted)]);
  const visible = typed + pasted;
  const at = cursor(manual, visible.length, 2);
  const rows = await highlight(manual, at, visible);
  for (const word of ["signals", "normal", "constant", "1"]) tokenAt(rows, visible.indexOf(word), word);
  assertFault(await manual.assistant.highlight(at, { from: 0, to: visible.length + 1 }), "invalid-input");
  assert.equal(manual.snapshot.content.tree[0].configuration, "");

  const sample = "Arithmetic(input:[])";
  const expected = "Arithmetic(input:[], output: [▶])";
  const probe = await local(sample);
  const suggestion = one(await complete(probe, cursor(probe, sample.length - 1)), "output");
  inserted(sample, suggestion, expected);
  assert.throws(() => inserted(sample, { ...suggestion, caret: suggestion.caret + 1 }, expected), assertion);
  assert.ok(suggestion.replace.insert.includes(","));
  const missing = { ...suggestion.replace, insert: suggestion.replace.insert.replace(",", "") };
  assert.throws(() => inserted(sample, { ...suggestion, replace: missing }, expected), assertion);
});
