import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { Engine } from "../../../src/engine/index.js";
import { independentDiscoveredPaths } from "../../fixtures/runner-acceptance/suite-planning.mjs";
import { EXPECTED_CONTRACT_TESTS } from "../../fixtures/runner-acceptance/expected-cleaned-suite.mjs";
import { BASE_CONFIGURATION as F, ANL007_CONFIGURATION, SECTION_ID } from "../../fixtures/analyzer/baseline.mjs";
import {
  buildDirectEngineReference, SIGNAL_A, SIGNAL_B, IRON_PLATE_CHANNEL, WATER_BARREL_ITEM,
  WATER_BARREL_RECIPE, QUALITY_RARE, MIN_I32, MAX_I32, utf16SpanOccurrence,
} from "../../fixtures/analyzer/expectations.mjs";
import {
  ok, assertFault, openProject, revision, replaceText, assertSnapshot, createAnalyzer, variants,
  receiveSnapshot, circuit, simulation, checkF, assertValid, assertInvalid, analyze, restoreF,
  withoutSimulation,
} from "../../fixtures/analyzer/helpers.mjs";

const assertion = { code: "ERR_ASSERTION" };
const testPath = "test/contract/analyzer/configuration.test.mjs";
const srcLine = F.split("\n")[0];
const replace = (a, b) => F.replace(a, b);
const srcText = (signal, value = 10) => srcLine.replace("Signal.A", signal).replace("constant:10", "constant:" + value);

// Аннотация указывает токен в независимом исходнике. Контекст различает повторяющиеся литералы.
function at(text, token, context = token, occurrence = 0) {
  const span = utf16SpanOccurrence(text, context, occurrence);
  const offset = context.indexOf(token);
  assert.ok(offset >= 0);
  return { from: span.from + offset, to: span.from + offset + token.length };
}

function expectedDiagnostic(text, code, token, context, occurrence = 0, level = "error") {
  return { code, level, source: { sectionId: SECTION_ID, kind: "configuration", documentRevision: 1,
    ...at(text, token, context, occurrence) } };
}

function checkDiagnostics(analysis, expected) {
  assert.deepEqual(analysis.diagnostics.map(({ code, level, source }) => ({ code, level, source })), expected);
}

// Контроли используют явно сконструированные наблюдения. Только ветка после createAnalyzer
// получает продуктовую публикацию, и обе ветки проходят один и тот же оракул.
async function invalidCase(chain, text, expected, repeat = false) {
  const good = { status: "invalid", diagnostics: expected.map((d) => ({ ...d, message: "Диагностика" })) };
  function inspect(analysis) {
    assertInvalid(analysis);
    checkDiagnostics(analysis, expected);
  }
  inspect(good);
  for (const field of ["schemeId", "symbols", "sources", "definition"]) {
    assert.throws(() => inspect({ ...good, [field]: [] }), assertion);
  }
  for (let i = 0; i < expected.length; i++) {
    const moved = structuredClone(good);
    moved.diagnostics[i].source.from++;
    assert.throws(() => inspect(moved), assertion);
    const missing = structuredClone(good);
    missing.diagnostics.splice(i, 1);
    assert.throws(() => inspect(missing), assertion);
    const wrongCode = structuredClone(good);
    wrongCode.diagnostics[i].code = "other";
    assert.throws(() => inspect(wrongCode), assertion);
  }

  // Две разные позиции должны отличаться даже при совпадающих кодах.
  if (repeat) {
    assert.throws(() => inspect({ ...good, diagnostics: [...good.diagnostics].reverse() }), assertion);
    const first = { ...good, analysisId: randomUUID() };
    const next = { ...good, analysisId: randomUUID() };
    verifyRepeat(first, next);
    assert.throws(() => verifyRepeat(first, first), assertion);
    assert.throws(() => verifyRepeat(first, { ...next, diagnostics: [] }), assertion);
  }
  replaceText(chain, text);
  const analyzer = await createAnalyzer(chain);
  await receiveSnapshot(analyzer, chain.snapshot);
  const first = await analyze(analyzer, chain);
  inspect(first);
  if (repeat) verifyRepeat(first, await analyze(analyzer, chain));
  await restoreF(analyzer, chain);
}

function verifyRepeat(first, next) {
  assert.notEqual(first.analysisId, next.analysisId);
  assertInvalid(next);
  assert.deepEqual(next.diagnostics, first.diagnostics);
}

function invalid(label, text, code, token, context = token, occurrence = 0, profile = "base") {
  return [label, async () => invalidCase(await openProject(profile), text,
    [expectedDiagnostic(text, code, token, context, occurrence)])];
}

function valid(label, text, { reference = buildDirectEngineReference, change, alsoChange = [], inspect, warnings = [], profile = "base" }) {
  return [label, async () => {
    const chain = await openProject(profile);
    const direct = reference(chain.facts);
    await inspect(direct, chain.facts);
    for (const mutate of [change, ...alsoChange]) {
      const damaged = structuredClone(direct);
      mutate(damaged);
      await assert.rejects(async () => inspect(damaged, chain.facts), assertion);
    }
    const sample = { status: "valid", schemeId: direct.schemeId, definition: direct, symbols: [], sources: [], diagnostics: [] };
    assertValid(sample);
    assert.throws(() => assertValid({ ...sample, schemeId: randomUUID() }), assertion);
    if (warnings.length) {
      checkDiagnostics({ diagnostics: warnings }, warnings);
      assert.throws(() => checkDiagnostics({ diagnostics: [...warnings].reverse() }, warnings), assertion);
      assert.throws(() => checkDiagnostics({ diagnostics: warnings.slice(1) }, warnings), assertion);
    }
    if (text !== F) replaceText(chain, text);
    const analyzer = await createAnalyzer(chain);
    await receiveSnapshot(analyzer, chain.snapshot);
    const result = await analyze(analyzer, chain, true);
    assertValid(result);
    checkDiagnostics(result, warnings);
    await inspect(result.definition, chain.facts);
  }];
}

function run(t, cases) {
  return variants(t, cases, (_label, action) => action());
}

const wrongMultiplier = (d) => { d.devices[1].rightOperand.constant = 1; };

async function readB(definition, facts) {
  const sim = await simulation(definition, facts);
  ok(await sim.step(), "step");
  return ok(sim.read(definition.devices[1].output[0], SIGNAL_B), "t1 B");
}

function countCase(label, text, counts, profile = "base") {
  const reference = (facts) => {
    const d = buildDirectEngineReference(facts);
    d.networks = [d.networks[0]];
    d.devices = [d.devices[0]];
    d.devices[0].signals = structuredClone(counts);
    return d;
  };
  return valid(label, text, {
    reference, profile,
    change(d) { d.devices[0].signals[0].constant = counts[0].constant === 7 ? 2 : 7; },
    async inspect(d, facts) {
      assert.equal(d.devices.length, 1);
      const [src] = d.devices;
      assert.equal(src.type, "constant");
      assert.deepEqual(src.signals, counts);
      const sim = await simulation(d, facts);
      assert.equal(ok(sim.getSignals(src.output[0]), "все каналы t0").length, counts.length);
      for (const { signal, constant } of counts) {
        assert.equal(ok(sim.read(src.output[0], signal), "количество t0"), constant);
      }
    },
  });
}

const count = (signal, constant) => ({ signal, constant });

test("AC-00", async (t) => {
  const walked = independentDiscoveredPaths().filter((p) => p.startsWith("test/contract/"));
  assert.deepEqual(EXPECTED_CONTRACT_TESTS, walked);
  const omitted = EXPECTED_CONTRACT_TESTS.filter((p) => p !== testPath);
  assert.deepEqual(walked.filter((p) => !omitted.includes(p)), [testPath]);
  assert.throws(() => assert.deepEqual(omitted, walked), assertion);

  const chain = await openProject();
  const { project, catalog, snapshot, facts } = chain;
  assert.equal(catalog.version, "2.1.24");
  for (const [type, label] of [["item", "Вода (бочка)"], ["recipe", "Наполнить бочку (Вода)"]]) {
    const entry = ok(catalog.getByKey(type, "waterBarrel"), "getByKey " + type);
    assert.deepEqual([entry.type, entry.name, entry.key, entry.id, entry.labels.ru],
      [type, "water-barrel", "waterBarrel", type + "/water-barrel", label]);
  }
  const recipe = ok(catalog.getByKey("recipe", "ironPlate"), "Recipe.ironPlate");
  assert.equal(recipe.id, "recipe/iron-plate");
  assertFault(catalog.validateSignal({ type: "recipe", name: "iron-plate", quality: "normal" }), "unsupported-signal");

  const R = revision(snapshot);
  assertSnapshot(snapshot, F, 0);
  const lost = structuredClone(snapshot);
  lost.documents.shift();
  assert.deepEqual(revision(lost), R);
  assert.throws(() => assertSnapshot(lost, F, 0), assertion);
  const read = ok(project.read({ ...R, sectionId: SECTION_ID, kind: "configuration", from: 0, to: F.length }), "F");
  assert.equal(read.text, F);
  assert.equal(read.documentRevision, 0);
  const direct = buildDirectEngineReference(facts);
  await checkF(direct, facts);
  const damaged = structuredClone(direct);
  wrongMultiplier(damaged);
  assert.equal(await readB(direct, facts), 20);
  const wrong = await readB(damaged, facts);
  assert.equal(wrong, 10);
  assert.throws(() => assert.equal(wrong, 20), assertion);

  const publication = { ok: true, value: {
    ...R, analysisId: randomUUID(), status: "valid", diagnostics: [],
    schemeId: direct.schemeId, definition: direct, symbols: [], sources: [],
  } };
  const observe = (action) => withoutSimulation(facts, action, true);
  await observe(() => {
    circuit(direct, facts);
    return publication;
  });
  await assert.rejects(() => observe(() => publication),
    { code: "ERR_ASSERTION", message: /Analyzer не вызвал Engine.createCircuit/ });
  for (const [definition, input] of [[damaged, facts], [direct, { ...facts, signals: facts.signals.slice(1) }]]) {
    await assert.rejects(() => observe(() => {
      Engine.createCircuit(definition, input);
      return publication;
    }), { code: "ERR_ASSERTION", message: /не получил опубликованную Definition и полные Facts/ });
  }
  await assert.rejects(() => observe(async () => {
    await simulation(direct, facts);
    return publication;
  }),
    { code: "ERR_ASSERTION", message: /Analyzer запустил Simulation/ });
  t.diagnostic("Наблюдатель различил настоящий вызов, его отсутствие, другую Definition и неполные Facts");
  t.diagnostic("Обход обнаружил пропуск файла, потеря D при той же R обнаружена, B=10 и запуск Simulation обнаружены");
});

test("AC-01", async (t) => {
  await run(t, [valid("F / r0", F, { change: wrongMultiplier, inspect: checkF })]);
});

test("AC-02", async (t) => {
  function anlReference(facts) {
    const d = buildDirectEngineReference(facts);
    d.networks.push({ id: "control", color: "green" });
    const [src, calc] = d.devices;
    src.signals = [count(IRON_PLATE_CHANNEL, 100)];
    calc.input.push("control");
    calc.leftOperand.signal = IRON_PLATE_CHANNEL;
    calc.outputSignal = SIGNAL_A;
    return d;
  }
  async function inspectAnl(d, facts) {
    assert.equal(d.devices.length, 2);
    assert.equal(d.networks.length, 3);
    const [src, calc] = d.devices;
    const [red] = src.output;
    const [out] = calc.output;
    const control = calc.input.find((id) => id !== red);
    assert.ok(control && control !== out);
    const built = circuit(d, facts);
    assert.equal(ok(built.getNetwork(control), "control").color, "green");
    assert.deepEqual(ok(built.getConnections(control), "g.control"), [
      { networkId: control, deviceId: calc.id, directions: ["in"] },
    ]);
    const sim = ok(await built.createSimulation(), "simulation");
    ok(await sim.step(), "step");
    assert.equal(ok(sim.read(red, IRON_PLATE_CHANNEL), "iron"), 100);
    assert.equal(ok(sim.read(out, SIGNAL_A), "out"), 200);
  }
  const literal = ANL007_CONFIGURATION.replace("// Две локальные константы\n", "")
    .replace(" /* сигнал */", "").replace("Src_1(", "Source(").replace("100 }],", "100 }]");
  await run(t, [
    ...[["ANL-007 дословно", literal], ["комментарии, Src_1, конечная запятая", ANL007_CONFIGURATION]]
      .map(([label, text]) => valid(label, text, { reference: anlReference, change: wrongMultiplier, inspect: inspectAnl })),
    valid("пустой Constant", "Constant(signals:[])", {
      reference(facts) {
        const d = buildDirectEngineReference(facts);
        d.networks = [];
        d.devices = [{ ...d.devices[0], output: [], signals: [] }];
        return d;
      },
      change(d) { d.devices[0].enabled = false; },
      async inspect(d, facts) {
        assert.equal(d.devices.length, 1);
        const [src] = d.devices;
        assert.deepEqual(src, { id: src.id, type: "constant", signals: [], input: [], output: [], enabled: true });
        circuit(d, facts);
      },
    }),
  ]);
});

test("AC-03", async (t) => {
  const braces = F.replace("Constant Src(", "Constant Src{").replace("}])", "}]}");
  await run(t, [
    invalid("пропущена запятая", replace("],signals", "]signals"), "invalid-syntax", "signals"),
    invalid("фигурные скобки объявления", braces, "invalid-syntax", "{", "Src{"),
    invalid("незакрытый комментарий", F + "\n/*", "invalid-syntax", "/*"),
    invalid("выражение", replace("constant:2", "constant:1+1"), "invalid-syntax", "+"),
    invalid("повтор поля", replace("constant:10", "constant:10,constant:10"), "invalid-input", "constant", "constant:10", 1),
    invalid("лишнее поле", replace("constant:10", "constant:10,ghost:0"), "invalid-input", "ghost"),
    ...["Calc", "CALC"].map((name) => invalid("коллизия " + name, replace("Src(", name + "("),
      "duplicate-name", "Calc", "Arithmetic Calc")),
  ]);
});

test("AC-04", async (t) => {
  const via = replace("constant:2", "constant:k");
  const k = "const k = 2\n";
  const positive = { change: wrongMultiplier, inspect: checkF };
  await run(t, [
    valid("ссылка k", k + via, positive),
    valid("цепочка k→z", "const z = 2\nconst k = z\n" + via, positive),
    invalid("нет k", via, "unknown-id", "k", "constant:k"),
    invalid("регистр K", k + via.replace("constant:k", "constant:K"), "unknown-id", "K"),
    invalid("повтор k", k + k + via, "duplicate-name", "k", "const k", 1),
    invalid("цикл k→z→k", "const k = z\nconst z = k\n" + via, "cyclic-reference", "k", "= k"),
    invalid("сигнал вместо числа", "const k = Signal.A\n" + via, "invalid-input", "k", "constant:k"),
    invalid("операция через переменную", "const op = 2\n" + replace("operation:MUL", "operation:op"),
      "invalid-input", "op", ":op"),
  ]);
});

test("AC-05", async (t) => {
  const masks = [["source пропущен", ",source:[r]", ""], ["пустой source", "source:[r]", "source:[]"]];
  const cases = masks.map(([label, old, replacement]) => {
    const text = "const extra = 5\n" + replace(old, replacement);
    const anchor = replacement ? "[]" : "Signal.A";
    const context = replacement || "{signal:Signal.A}";
    const warnings = [
      expectedDiagnostic(text, "unused-const", "extra", "const extra", 0, "warning"),
      expectedDiagnostic(text, "empty-source", anchor, context, 0, "warning"),
    ];
    return valid(label, text, {
      warnings,
      reference(facts) {
        const d = buildDirectEngineReference(facts);
        d.devices[1].leftOperand.source = [];
        return d;
      },
      change(d) { d.devices[1].leftOperand.source = ["red"]; },
      async inspect(d, facts) {
        const calc = d.devices[1];
        assert.deepEqual(calc.leftOperand.source, []);
        const sim = await simulation(d, facts);
        ok(await sim.step(), "step");
        assert.equal(ok(sim.read(calc.output[0], SIGNAL_B), "маска B"), 0);
      },
    });
  });
  await run(t, [...cases,
    invalid("повтор цвета", replace("source:[r]", "source:[r,r]"), "invalid-input", "r", "r]"),
    invalid("source у числа", replace("constant:2", "constant:2,source:[r]"), "invalid-input", "source", "constant:2,source"),
    invalid("input не массив", replace("input:[r.a]", "input:r.a"), "invalid-input", "r.a", "input:r.a"),
    invalid("два красных порта", replace("output:[g.b]", "output:[r.a,r.b]"), "invalid-input", "r.b"),
    invalid("g.2", replace("g.b", "g.2"), "invalid-syntax", "2", "g.2"),
  ]);
});

test("AC-06", async (t) => {
  const withEmoji = (signal) => "// 😀\n" + srcText(signal);
  const rows = ["Item.ironPlate", "Item.ironPlate.normal"].map((name) =>
    countCase(name, withEmoji(name), [count(IRON_PLATE_CHANNEL, 10)]));
  for (const [literal, code, token] of [
    ["Recipe.ironPlate", "unsupported-signal", "Recipe.ironPlate"],
    ["Item.noSuchEntry", "unknown-entry", "noSuchEntry"],
    ["Item.ironPlatte", "unknown-entry", "ironPlatte"],
    ["Signal.each", "invalid-input", "Signal.each"],
  ]) {
    const text = withEmoji(literal);
    const diag = expectedDiagnostic(text, code, token);
    if (code === "unknown-entry") {
      const misplaced = structuredClone(diag);
      Object.assign(misplaced.source, at(text, "Item."));
      assert.throws(() => checkDiagnostics({ diagnostics: [misplaced] }, [diag]), assertion);
      const codePointPosition = Array.from(text.slice(0, diag.source.from)).length;
      assert.equal(codePointPosition + 1, diag.source.from);
    }
    rows.push(invalid(literal, text, code, token));
  }
  await run(t, rows);
});

test("AC-07", async (t) => {
  const text = "Constant Src(output:[r.a],signals:[{signal:Item.waterBarrel,constant:2},{signal:Recipe.waterBarrel,constant:5}])";
  await run(t, ["base", "space-age"].map((profile) => valid(profile + " / waterBarrel", text, {
    profile,
    reference(facts) {
      const d = buildDirectEngineReference(facts);
      d.devices = [d.devices[0]];
      d.networks = [d.networks[0]];
      d.devices[0].signals = [count(WATER_BARREL_ITEM, 2), count(WATER_BARREL_RECIPE, 5)];
      return d;
    },
    change(d) { d.devices[0].signals = [count(WATER_BARREL_ITEM, 7)]; },
    alsoChange: [(d) => { d.devices[0].signals[1].signal = WATER_BARREL_ITEM; }],
    async inspect(d, facts) {
      const [src] = d.devices;
      const sim = await simulation(d, facts);
      const [red] = src.output;
      assert.deepEqual([ok(sim.read(red, WATER_BARREL_ITEM), "item"), ok(sim.read(red, WATER_BARREL_RECIPE), "recipe")], [2, 5]);
      assert.deepEqual(src.signals, [count(WATER_BARREL_ITEM, 2), count(WATER_BARREL_RECIPE, 5)]);
    },
  })));
});

test("AC-08", async (t) => {
  const rows = [];
  for (const profile of ["base", "space-age"]) {
    for (const quality of ["normal", "uncommon", "rare", "epic", "legendary"]) {
      const text = srcText("Item.ironPlate." + quality);
      const label = profile + " / " + quality;
      rows.push(profile === "base" && quality !== "normal"
        ? invalid(label, text, "unsupported-quality", quality, quality, 0, profile)
        : countCase(label, text, [count({ ...IRON_PLATE_CHANNEL, quality }, 10)], profile));
    }
  }
  for (const [literal, signal] of [
    ["SpaceLocation.nauvis", { type: "space-location", name: "nauvis", quality: "normal" }],
    ["Quality.rare", QUALITY_RARE],
  ]) rows.push(countCase(literal, srcText(literal), [count(signal, 10)], "space-age"));
  const chain = await openProject("space-age");
  const asteroid = ok(chain.catalog.getByKey("asteroid-chunk", "metallic"), "metallic");
  assert.equal(asteroid.id, "asteroid-chunk/metallic-asteroid-chunk");
  assertFault(chain.catalog.validateSignal({ type: asteroid.type, name: asteroid.name, quality: "normal" }), "unsupported-signal");
  assert.deepEqual(ok(chain.catalog.validateSignal({ type: "item", name: asteroid.name, quality: "normal" }), "предмет с тем же именем"),
    { type: "item", name: "metallic-asteroid-chunk", quality: "normal" });
  rows.push(invalid("AsteroidChunk.metallic", srcText("AsteroidChunk.metallic"), "unsupported-signal",
    "AsteroidChunk.metallic", "AsteroidChunk.metallic", 0, "space-age"));
  await run(t, rows);
});

test("AC-09", async (t) => {
  const rows = [MIN_I32, MAX_I32].map((v) =>
    countCase("граница " + v, srcText("Signal.A", v), [count(SIGNAL_A, v)]));
  for (const v of [MIN_I32 - 1, MAX_I32 + 1, 0.5]) {
    rows.push(invalid("вне i32 " + v, srcText("Signal.A", v), "invalid-input", String(v)));
  }
  const bank = "Constant Bank(output:[g.bank],sections:[{active:true,multiplier:0.5,filters:[{signal:Signal.A,min:10,max:null}]}])";
  rows.push(valid("дробный множитель Bank", bank, {
    reference(facts) {
      const d = buildDirectEngineReference(facts);
      d.networks = [d.networks[1]];
      d.devices = [{ id: "bank", type: "constant", enabled: true, input: [], output: ["direct-green"],
        sections: [{ active: true, multiplier: 0.5, filters: [{ signal: SIGNAL_A, min: 10, max: null }] }] }];
      return d;
    },
    change(d) { d.devices[0].sections[0].multiplier = 1; },
    async inspect(d, facts) {
      const [device] = d.devices;
      const sim = await simulation(d, facts);
      assert.equal(ok(sim.read(device.output[0], SIGNAL_A), "Bank A"), 5);
      assert.deepEqual(device.sections, [
        { active: true, multiplier: 0.5, filters: [{ signal: SIGNAL_A, min: 10, max: null }] },
      ]);
    },
  }));
  await run(t, rows);
});

test("AC-10", async (t) => {
  const faults = [
    ["до snapshot", "not-ready", false, (r, p, v) => [r, p, v]],
    ["чужая S", "stale", true, (r, p, v) => [{ ...r, sessionId: randomUUID() }, p, v]],
    ["будущая R", "stale", true, (r, p, v) => [{ ...r, projectRevision: 1 }, p, v]],
    ["иной профиль", "invalid-input", true, (r, _p, v) => [r, "space-age", v]],
    ["иная версия", "unsupported-version", true, (r, p) => [r, p, "other"]],
  ];
  const rows = faults.map(([label, code, receive, argumentsFor]) => [label, async () => {
    const chain = await openProject();
    assertFault({ ok: false, error: { code } }, code);
    assert.throws(() => assertFault({ ok: false, error: { code: "other" } }, code), assertion);
    assert.throws(() => assertFault({ ok: true, value: null }, code), assertion);
    const analyzer = await createAnalyzer(chain);
    if (receive) await receiveSnapshot(analyzer, chain.snapshot);
    const args = argumentsFor(revision(chain.snapshot), chain.catalog.profile, chain.catalog.version);
    assertFault(await withoutSimulation(chain.facts, () => analyzer.analyze(...args)), code);
    await receiveSnapshot(analyzer, chain.snapshot);
    const restored = await analyze(analyzer, chain, true);
    assertValid(restored);
    await checkF(restored.definition, chain.facts);
  }]);
  rows.push(["информационная версия файла 2.0.0", async () => {
    const chain = await openProject("base", "2.0.0");
    assert.equal(chain.snapshot.content.factorioVersion, "2.0.0");
    const checkVersion = (d) => {
      assert.equal(d.profile, "base");
      assert.equal(d.version, chain.catalog.version);
    };
    const ref = buildDirectEngineReference(chain.facts);
    checkVersion(ref);
    assert.throws(() => checkVersion({ ...ref, version: "2.0.0" }), assertion);
    const analyzer = await createAnalyzer(chain);
    await receiveSnapshot(analyzer, chain.snapshot);
    const result = await analyze(analyzer, chain, true);
    assertValid(result);
    checkVersion(result.definition);
    await checkF(result.definition, chain.facts);
  }]);
  await run(t, rows);
});

test("AC-11", async (t) => {
  const corruptors = [
    ["отсутствует D событий", (s) => s.documents.pop()],
    ["переставлены D", (s) => s.documents.reverse()],
    ["чужой P в Content", (s) => { s.content.id = randomUUID(); }],
    ["лишнее поле", (s) => { s.extra = 1; }],
    ["тип текста", (s) => { s.content.tree[0].configuration = 1; }],
    ["повтор ID в дереве", (s) => s.content.tree.push(structuredClone(s.content.tree[0]))],
  ];
  const rows = corruptors.map(([label, corrupt]) => [label, async () => {
    const chain = await openProject();
    const broken = structuredClone(chain.snapshot);
    corrupt(broken);
    assert.notDeepEqual(broken, chain.snapshot);
    const assertRejected = (result) => assertFault(result, "invalid-input");
    assertRejected({ ok: false, error: { code: "invalid-input" } });
    assert.throws(() => assertRejected({ ok: true, value: null }), assertion);
    const analyzer = await createAnalyzer(chain);
    await receiveSnapshot(analyzer, chain.snapshot);
    assertRejected(await analyzer.snapshot(broken));
    const retained = await analyze(analyzer, chain, true);
    assertValid(retained);
    assert.deepEqual(retained.diagnostics, []);
    await checkF(retained.definition, chain.facts);
  }]);
  for (const foreign of [false, true]) {
    rows.push([foreign ? "snapshot чужой S при тех же P и r1" : "snapshot r0 после r1", async () => {
      const chain = await openProject();
      const initial = chain.snapshot;
      replaceText(chain, replace("constant:2", "constant:3"));
      let rejected = initial;
      if (foreign) {
        const other = await openProject();
        other.snapshot = ok(other.project.open(initial.content), "повторное открытие того же проекта");
        replaceText(other, replace("constant:2", "constant:4"));
        rejected = other.snapshot;
        assert.equal(rejected.projectId, chain.snapshot.projectId);
        assert.notEqual(rejected.sessionId, chain.snapshot.sessionId);
        assert.equal(rejected.projectRevision, chain.snapshot.projectRevision);
      }

      const expectCurrent = async (definition) => {
        assert.equal(await readB(definition, chain.facts), 30);
      };
      const ref = buildDirectEngineReference(chain.facts);
      ref.devices[1].rightOperand.constant = 3;
      await expectCurrent(ref);
      ref.devices[1].rightOperand.constant = foreign ? 4 : 2;
      await assert.rejects(() => expectCurrent(ref), assertion);
      assert.throws(() => assertFault({ ok: true, value: null }, "stale"), assertion);

      const analyzer = await createAnalyzer(chain);
      await receiveSnapshot(analyzer, initial);
      await receiveSnapshot(analyzer, chain.snapshot);
      assertFault(await analyzer.snapshot(rejected), "stale");
      const retained = await analyze(analyzer, chain, true);
      assertValid(retained);
      assert.deepEqual(retained.diagnostics, []);
      await expectCurrent(retained.definition);
    }]);
  }
  const chain = await openProject();
  const ref = buildDirectEngineReference(chain.facts);
  ref.devices[1] = { id: "sel", type: "selector", input: ["direct-red"], output: ["direct-green"], operation: "COUNT", signal: SIGNAL_A };
  circuit(ref, chain.facts);
  ref.devices[1].sort = "ASC";
  const refused = Engine.createCircuit(ref, chain.facts);
  assertFault(refused, "invalid-input");
  assert.equal(refused.error.path, "/devices/1/sort");
  const selector = srcLine + "\nSelector Sel(input:[r.a],output:[g.b],operation:COUNT,signal:Signal.A,sort:ASC)";
  rows.push(invalid("лишний sort в COUNT", selector, "invalid-input", "sort"));
  await run(t, rows);
});

test("AC-12", async (t) => {
  const text = srcLine.replace("Signal.A", "Recipe.ironPlate") + "\n" +
    "Constant Src2(output:[g.b],signals:[{signal:Recipe.ironPlate,constant:5}])";
  await run(t, [
    invalid("неканоническая ADD", replace("operation:MUL", "operation:ADD"), "invalid-input", "ADD"),
    invalid("неизвестное поле", replace("rightOperand", "ghost"), "invalid-input", "ghost"),
    ["две ошибки и повторная публикация", async () => {
      const expected = [0, 1].map((i) => expectedDiagnostic(text, "unsupported-signal", "Recipe.ironPlate", "Recipe.ironPlate", i));
      await invalidCase(await openProject(), text, expected, true);
    }],
  ]);
});
