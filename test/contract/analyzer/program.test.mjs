import assert from "node:assert/strict";
import test from "node:test";
import { Engine } from "../../../src/engine/index.js";
import { EXPECTED_CONTRACT_TESTS } from "../../fixtures/runner-acceptance/expected-cleaned-suite.mjs";
import { independentDiscoveredPaths } from "../../fixtures/runner-acceptance/suite-planning.mjs";
import {
  expectedConnections, programCompileProbe, stationScenario,
} from "../../fixtures/engine-events/station.mjs";
import { buildEwStationProgram } from "../../fixtures/engine-events/ew-station-program.mjs";
import {
  EW01_SYNTAX_DOCUMENT_TEXT, buildEw01SyntaxProgram,
} from "../../fixtures/engine-events/program-ew01-syntax-sample.mjs";
import {
  assertNoCompilation, calibrateCompileObserver, watchCompilation,
} from "../../fixtures/engine-events/compile-observer.mjs";
import { assertFault, circuit, ok } from "../../fixtures/analyzer/helpers.mjs";
import { apply, deliver, edit, load, start } from "../../fixtures/analyzer/topology.mjs";
import {
  anchor, atSeven, checkReferences, checkStation, connection, east, home, inherited, invalid,
  parents, ports, receiver, replace, sender, source, station, valid, write,
} from "../../fixtures/analyzer/program.mjs";
import { checkBudget, checkMap, inspectNative, mappedWrite } from "../../fixtures/analyzer/program-native.mjs";
import { allowed, banned, declarations, syntax } from "../../fixtures/analyzer/program-language.mjs";

const assertion = { code: "ERR_ASSERTION" };
const forbidden = "forbidden-operation";
const main = (body) => "Probe { main() { " + body + " } }";

// Продолжаем независимые варианты при RED. Любое расхождение проваливает кейс.
async function cases(t, rows, action) {
  const failures = [];
  for (const [name, ...args] of rows) {
    try {
      await action(...args);
      t.diagnostic(name + " — проверено");
    } catch (error) {
      t.diagnostic(name + " — " + error.message);
      failures.push(error);
    }
  }
  if (failures.length) throw failures[0];
}

async function reject(events, token, code = forbidden, occurrence = 0) {
  await invalid(await start([home(events)]), code, token, occurrence);
}

async function uncompiled(probe, action) {
  const { matches, result } = await watchCompilation(probe, action);
  assertNoCompilation(matches, "Пользовательский код попал в компилятор V8 при анализе");
  return result;
}

test("AP-00", async () => {
  const paths = independentDiscoveredPaths().filter((p) => p.startsWith("test/contract/"));
  const file = "test/contract/analyzer/program.test.mjs";
  assert.deepEqual(EXPECTED_CONTRACT_TESTS, paths);
  const omitted = EXPECTED_CONTRACT_TESTS.filter((path) => path !== file);
  assert.deepEqual(paths.filter((path) => !omitted.includes(path)), [file]);
  assert.throws(() => assert.deepEqual(omitted, paths), assertion);

  const chain = await atSeven();
  assert.equal(await calibrateCompileObserver(), true);
  assert.deepEqual(ok(Engine.getCombinatorTypes(), "типы"), ["constant", "arithmetic", "decider", "selector", "event"]);
  assert.deepEqual(ok(Engine.getOperations("event"), "операции"), []);
  assert.deepEqual(ok(Engine.getSchema("event"), "схема"), { type: "event", variants: [{ fields: [
    { name: "id", kind: "id", required: true }, { name: "input", kind: "id[]", required: true },
    { name: "output", kind: "id[]", required: true }, { name: "entry", kind: "id", required: true },
  ] }] });
  await uncompiled(programCompileProbe(), async () => {
    const built = circuit(stationScenario(chain.facts), chain.facts);
    assert.deepEqual(ok(built.getCombinator("sender"), "EP-01"), {
      id: "sender", type: "event", entry: "Sender", input: ["R", "O", "G"], output: ["O"],
    });
    for (const [id, links] of Object.entries(expectedConnections)) {
      assert.deepEqual(ok(built.getConnections(id), id), links);
    }
    assertFault(await built.createSimulation(), "not-ready");
    assert.deepEqual(ok(built.getConnections("O"), "после отказа"), expectedConnections.O);
  });

  const ew = buildEwStationProgram();
  inspectNative(ew);
  for (const [before, after] of [
    ['deviceId: "sender"', 'deviceId: "receiver"'],
    ["main: main_sender", "main: absent"], ["init: init_receiver", "init: 0"],
    ["export const events", "main_sender(); export const events"],
  ]) {
    const bad = structuredClone(ew);
    bad.modules[0].code = bad.modules[0].code.replace(before, after);
    assert.throws(() => inspectNative(bad), assertion);
  }
  const syntax = buildEw01SyntaxProgram();
  checkBudget(inspectNative(syntax), ["for"], 3);
  for (const before of ["ctx.charge();", "ctx.charge();\n    total", "ctx.charge(); ctx.charge(); return x >"]) {
    const bad = structuredClone(syntax);
    bad.modules[0].code = bad.modules[0].code.replace(before, before.replace("ctx.charge();", "/* ctx.charge(); */"));
    assert.throws(() => checkBudget(inspectNative(bad), ["for"], 3), assertion);
  }

  const code = 'ctx.network("r.output").set({}, a + 1)';
  const row = { generated: { from: 0, to: code.length }, original: source(chain.snapshot, write) };
  const example = { modules: [{ sectionId: "s1", code, map: [row] }] };
  checkMap(chain.snapshot, example);
  mappedWrite(chain.snapshot, example, write, "s1");
  row.original.to--;
  assert.throws(() => mappedWrite(chain.snapshot, example, write, "s1"), assertion);
});

async function checkSender(fresh) {
  const chain = await atSeven();
  const analyzer = fresh ? await load(chain) : chain.analyzer;
  const view = await uncompiled("r.storage", () => valid(chain, analyzer, fresh));
  const { O, send: device } = checkStation(view);
  await checkReferences(chain, view.analysis, device, O, "out", "r.output", [1], "s1", analyzer);
  checkMap(chain.snapshot, view.program);
  mappedWrite(chain.snapshot, view.program, write, "s1");
  const { phases: [send, receive] } = inspectNative(view.program);
  assert.match(send.init, /\. n = 0\b/);
  assert.match(receive.init, /\. seen = 0\b/);
  for (const path of ["r.storage", "r.output", "g.control"]) {
    assert.ok(send.main.includes('ctx . network ( "' + path + '" )'), path);
  }
  assert.equal(send.main.match(/\. get \(/g)?.length, 3);
  assert.equal(send.main.match(/\. set \(/g)?.length, 1);
  assert.match(send.main, /"signal-A"/);
  assert.match(send.main, /"signal-C"/);
  assert.match(send.main, /\. send \( ctx \. peer \( "S\.Receiver" \)/);
  assert.match(receive.main, /ctx \. public \( "S\.Sender" , "n" \)/);
  assert.match(receive.main, /\. messages \. getAll \( \)/);
  assert.match(receive.main, /ctx \. network \( "r\.output" \)/);
}

async function checkConstructor() {
  const marker = programCompileProbe();
  await uncompiled(marker, async () => {
    const doc = 'Probe { constructor() { this.x = "' + marker + '" } main() { this.y = "' + marker + '" } }';
    const view = await valid(await start([home(doc, "")]));
    const [phase] = inspectNative(view.program).phases;
    assert.ok(phase.init.includes(marker) && phase.main.includes(marker));
  });
}

test("AP-01", async (t) => {
  await cases(t, [
    ["семь change", () => checkSender(false)],
    ["snapshot D7", () => checkSender(true)],
    ["constructor и main", checkConstructor],
  ], (run) => run());
});

test("AP-02", async (t) => {
  await cases(t, [["abstract", false], ["обычный", true]], async (ordinary) => {
    const chain = await start(parents(ordinary));
    const view = await valid(chain);
    const ids = ordinary ? ["s2", "s1"] : ["s1"];
    assert.deepEqual(view.devices.map((d) => d.type), ids.flatMap(() => ["constant", "event"]));
    assert.equal(view.networks.length, ids.length);
    assert.equal(view.program.entries.length, ids.length);
    assert.equal(new Set(view.devices.filter((d) => d.type === "constant").map((d) => d.output[0])).size, ids.length);
    for (const [i, sectionId] of ids.entries()) {
      const constant = view.devices[i * 2], device = view.devices[i * 2 + 1];
      const [networkId] = constant.output;
      assert.deepEqual(device.input, []);
      assert.deepEqual(device.output, [networkId]);
      assert.deepEqual(view.program.entries[i], {
        entry: device.entry, deviceId: device.id, sectionId, publicFields: ["inventory"],
        networks: [{ path: "g.inventory", networkId, directions: ["out"] }], peers: [],
      });
      assert.deepEqual(ok(view.built.getConnections(networkId), sectionId),
        [connection(networkId, constant, "out"), connection(networkId, device, "out")]);
      await checkReferences(chain, view.analysis, device, networkId, "out", "g.inventory", [0], "s2");
    }
    inspectNative(view.program);
  });
});

test("AP-03", async (t) => {
  await cases(t, [["D7", false], ["D8, повторы", true]], async (repeated) => {
    const chain = await atSeven();
    if (repeated) await replace(chain, station.replace(write,
      write + "\n    this.again = r.storage.get(Signal.A)\n    r.output.set(Signal.A, 99)"));
    const view = await valid(chain);
    const { R, O, G, send, receive } = checkStation(view);
    assert.equal(view.analysis.sources.length, repeated ? 10 : 8);
    await checkReferences(chain, view.analysis, send, R, "in", "r.storage", repeated ? [0, 1] : [0]);
    await checkReferences(chain, view.analysis, send, G, "in", "g.control", [0]);
    await checkReferences(chain, view.analysis, send, O, "in", "r.output", [0]);
    await checkReferences(chain, view.analysis, send, O, "out", "r.output", repeated ? [1, 2] : [1]);
    await checkReferences(chain, view.analysis, receive, O, "in", "r.output", [repeated ? 3 : 2]);
  });
});

test("AP-04", async (t) => {
  await cases(t, [
    ["нет O и восстановление", async () => {
      const chain = await atSeven();
      await deliver(chain, edit(chain, "s1", ports.replace(anchor, "")));
      await invalid(chain, "unknown-id", "r.output");
      await deliver(chain, edit(chain, "s1", ports));
      checkStation(await valid(chain));
    }],
    ["отсутствующая сеть", () => reject(station.replace("r.storage", "r.missing"), "r.missing", "unknown-id")],
    ["передача сети", () => reject(main("const net = r.storage"), "r.storage")],
    ["вычисляемая сеть", () => reject(main('const k = "storage"; this.a = r[k].get(Signal.A)'), "r[k]")],
  ], (run) => run());
});

test("AP-05", async (t) => {
  const first = sender.replace("S.Receiver", "East.Receiver");
  const next = sender.replace("S.Receiver", "West.Receiver");
  await cases(t, [
    ["East → West → удаление", async () => {
      const chain = await start([home(first), east()]);
      checkStation(await valid(chain), "East.Receiver");
      await deliver(chain, apply(chain, { type: "rename", id: "s2", name: "West" }));
      assert.equal(chain.snapshot.content.tree[0].events, first);
      await invalid(chain, "unknown-id", "East.Receiver");
      await replace(chain, next);
      checkStation(await valid(chain), "West.Receiver");
      await deliver(chain, apply(chain, { type: "remove", id: "s2" }));
      await invalid(chain, "unknown-id", "West.Receiver");
    }],
    ...["this.previous = S.Sender.old", "S.Sender.n = 10"].map((line) => [line, async () => {
      const chain = await start([home(first), east()]);
      await replace(chain, receiver.replace("this.previous = S.Sender.n", line), "s2");
      await invalid(chain, forbidden, line.includes("old") ? "S.Sender.old" : "S.Sender.n", 0, "s2");
    }]),
  ], (run) => run());
});

test("AP-06", async (t) => {
  await cases(t, declarations, reject);
});

test("AP-07", async (t) => {
  await cases(t, [
    ["локальные формы", syntax, "ap-seven-local", ["for", "while", "do"], 0],
    ["документ EW-01", EW01_SYNTAX_DOCUMENT_TEXT, " Ab ", ["for"], 3],
  ], async (text, probe, loops, handlers) => {
    const chain = await atSeven(text);
    const view = await uncompiled(probe, () => valid(chain));
    assert.deepEqual(view.devices.map((d) => d.type), ["constant", "constant", "constant", "event"]);
    const device = view.devices.at(-1);
    assert.deepEqual(view.program.entries, [{
      entry: device.entry, deviceId: device.id, sectionId: "s1", publicFields: [], networks: [], peers: [],
    }]);
    const native = inspectNative(view.program);
    checkBudget(native, loops, handlers);
    const calls = [...native.functions.keys()].filter((name) => native.phases[0].main.includes(name + " ( ctx"));
    assert.ok(calls.length >= 2, "Вызовы собственного метода и статической функции");
    if (text === EW01_SYNTAX_DOCUMENT_TEXT) {
      assert.match(native.phases[0].main, /\. filter \(.*\. map \(.*\. sort \(/);
      assert.match(native.phases[0].main, /Math \. sqrt \(/);
    }
  });
});

test("AP-08", async (t) => {
  const rows = [];
  for (const [type, setup, receiver, methods] of allowed) {
    for (const method of methods) {
      const text = main(setup + " const value = " + receiver + "." + method);
      rows.push([type + "." + method, async () => {
        const view = await valid(await start([home(text, "")]));
        assert.deepEqual(view.devices.map((d) => d.type), ["event"]);
        assert.deepEqual(view.program.entries[0].publicFields, []);
        const body = inspectNative(view.program).phases[0].main;
        const operation = method === "length" ? ". length" : ". " + method.split("(")[0] + " (";
        assert.ok(body.includes(operation), type + "." + method);
      }]);
    }
    rows.push([type + ".unknown", () => reject(main(setup + " " + receiver + ".unknown(1)"), "unknown")]);
  }
  rows.push(["стрелка в поле", () => reject(main("this.saved = x => x + 1"), "=>")]);
  rows.push(["async в map", () => reject(main("const values = [1].map(async x => x)"), "async")]);
  await cases(t, rows, (run) => run());
});

test("AP-09", async (t) => {
  await cases(t, [
    ...banned.map(([name, body, token]) => [name, () => reject(main(body), token)]),
    ["рекурсия", () => reject("Probe { main() { this.main() } }", "this.main")],
    ["взаимная рекурсия", () => reject("Probe { main() { this.work() } work() { this.main() } }", "this.main")],
    ["слова в строке и комментарии", async () => {
      const text = main('this.note = "Promise Date eval import window" // async constructor\n');
      const view = await valid(await start([home(text, "")]));
      assert.match(inspectNative(view.program).phases[0].main, /"Promise Date eval import window"/);
    }],
  ], (run) => run());
});

test("AP-10", async (t) => {
  await cases(t, [
    ["собственный ключ", async () => {
      const chain = await atSeven(station.replace("this.n++", 'const k = "a"; this.n = ({a:3})[k]'));
      const view = await valid(chain);
      checkStation(view);
      const body = inspectNative(view.program).phases[0].main;
      assert.match(body, /\[ ctx \. key \( [^;]+ , [\w$]+ \) \]/);
    }],
    ["вычисляемый адрес", async () => {
      const text = station.replace("this.n++", 'const k = "Receiver"; this.n++').replace("S.Receiver", "S[k]");
      await invalid(await atSeven(text), forbidden, "S[k]");
    }],
    ["ответ отправителю", async () => {
      const text = station.replace("this.mail = this.messages.getAll()",
        'for (const message of this.messages.getAll()) { this.send(message.from,{type:"ok"}) }');
      const view = await valid(await atSeven(text));
      checkStation(view);
      const body = inspectNative(view.program).phases[1].main;
      assert.match(body, /\. messages \. getAll \( \)/);
      assert.match(body, /\. send \( [\w$]+ \. from ,/);
    }],
    ["поддельный отправитель", () => reject(main(
      'const message = {from: 1}; this.send(message.from,{type:"ok"})'), "message.from")],
  ], (run) => run());
});

test("AP-11", async (t) => {
  const child = "Child extends Parent { main() { super.main() } }";
  await cases(t, [
    ["super.main", async () => {
      const chain = await start([home("abstract Parent { main() { this.n = 2 } }\n" + child, "")]);
      const view = await valid(chain);
      assert.deepEqual(view.devices.map((d) => d.type), ["event"]);
      inspectNative(view.program);
      await replace(chain, "abstract Parent {}\n" + child);
      await invalid(chain, "unknown-id", "super.main");
    }],
    ["нет метода у abstract", () => reject("abstract Parent {}\n" + child, "super.main", "unknown-id")],
    ["ветка if", () => reject(main("if (false) { Math.random() }"), "random")],
    ["ветка else", () => reject(main("if (true) {} else { [1].reverse() }"), "reverse")],
  ], (run) => run());
});

test("AP-12", async () => {
  const output = "r.output.set(Signal.A, this.n)";
  const initial = 'Probe { number() { return 7 } main() { this.n = this.number(); this.s = "a // b"; ' + output + ' } }';
  const decorated = initial.replace("return 7", "/* 😀 */  return   7");
  const chain = await atSeven(initial);
  const before = await valid(chain);
  checkMap(chain.snapshot, before.program);
  const first = mappedWrite(chain.snapshot, before.program, output, "s1").original;
  await replace(chain, decorated);
  const formatted = await valid(chain);
  assert.equal(formatted.schemeId, before.schemeId);
  assert.notEqual(formatted.analysis.analysisId, before.analysis.analysisId);
  checkMap(chain.snapshot, formatted.program);
  const moved = mappedWrite(chain.snapshot, formatted.program, output, "s1").original;
  assert.equal(moved.documentRevision, 8);
  assert.equal(moved.from - first.from, decorated.length - initial.length);
  assert.match(inspectNative(formatted.program).phases[0].main, /"a \/\/ b"/);

  await replace(chain, decorated.replace("return   7", "return\n7"));
  const newline = await valid(chain);
  assert.notEqual(newline.schemeId, formatted.schemeId);
  await replace(chain, decorated);
  const restored = await valid(chain);
  await replace(chain, decorated.replace("a // b", "a // c"));
  const literal = await valid(chain);
  assert.notEqual(literal.schemeId, restored.schemeId);
  assert.match(inspectNative(literal.program).phases[0].main, /"a \/\/ c"/);
});

test("AP-13", async (t) => {
  await cases(t, [
    ["S, D7", () => atSeven(), write, "s1"],
    ["наследование", () => start(parents()), inherited, "s2"],
    ["второй фрагмент", () => start([east(main('this.note = "🚉"')), home(station)]), write, "s1"],
    ["UTF-16", () => atSeven(station.replace("this.n++", 'this.note = "😀"; this.n++')), write, "s1"],
  ], async (prepare, expression, id) => {
    const chain = await prepare();
    const { program } = await valid(chain);
    checkMap(chain.snapshot, program);
    mappedWrite(chain.snapshot, program, expression, id);
    for (const change of [
      (row) => { row.original.documentRevision++; },
      (row) => { row.original.from++; row.original.to++; },
      (row) => { row.original.to--; },
      (row) => { row.generated = { from: 0, to: 1 }; },
    ]) {
      const bad = structuredClone(program);
      const row = mappedWrite(chain.snapshot, bad, expression, id);
      change(row);
      assert.deepEqual(bad.modules.map((m) => m.code), program.modules.map((m) => m.code));
      assert.throws(() => mappedWrite(chain.snapshot, bad, expression, id), assertion);
    }
  });
});

test("AP-14", async () => {
  const chain = await atSeven();
  const view = await valid(chain);
  checkStation(view);
  for (const [code, path, mutate] of [
    ["unsupported-version", "/program/version", (p) => { p.version = 2; }],
    ["invalid-input", "/devices/3/input", (p) => { p.entries[0].networks.splice(1, 1); }],
    ["invalid-input", "/program/modules/0/map/0/generated/to",
      (p) => { p.modules[0].map[0].generated.to = p.modules[0].code.length + 1; }],
  ]) {
    const copy = structuredClone(view.analysis.definition);
    mutate(copy.program);
    const failure = Engine.createCircuit(copy, chain.facts);
    assertFault(failure, code);
    assert.equal(failure.error.path, path);
    checkStation(view);
  }
});
