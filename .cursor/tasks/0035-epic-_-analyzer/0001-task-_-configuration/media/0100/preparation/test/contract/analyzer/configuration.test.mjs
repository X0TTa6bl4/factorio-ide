import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  EXPECTED_CONTRACT_TESTS,
  EXPECTED_CLEANED_SUITE,
} from "../../fixtures/runner-acceptance/expected-cleaned-suite.mjs";
import {
  ANL007_CONFIGURATION,
  BASE_CONFIGURATION,
  EMPTY_SIGNALS_CONSTANT,
  SECTION_ID,
  replaceInBaseline,
  withConstPrefix,
} from "../../fixtures/analyzer/baseline.mjs";
import {
  IRON_PLATE_CHANNEL,
  MAX_I32,
  MIN_I32,
  QUALITY_RARE,
  SIGNAL_A,
  SIGNAL_B,
  WATER_BARREL_ITEM,
  WATER_BARREL_RECIPE,
  utf16Span,
  utf16SpanOccurrence,
} from "../../fixtures/analyzer/expectations.mjs";
import {
  analyzeOnChain,
  analyzeVariantFromBaseline,
  arithmeticMul,
  assertDiagnosticSource,
  assertDirectEngineReference,
  assertFault,
  assertInvalidAnalysis,
  assertInvalidVariantThenRestore,
  assertUntouchedDocumentsRevisionZero,
  assertValidAnalysisShape,
  createAnalyzerBound,
  deviceByType,
  findDiagnostic,
  importEngineModule,
  loadCreateAnalyzer,
  observeBValueTamper,
  openBaselineProject,
  openCatalog,
  readWholeConfiguration,
  scopeFromSnapshot,
  buildDirectReferenceForFacts,
  restoreAndAnalyzeBaseline,
  runCatalogRecipeIronPlateControl,
  runCatalogWaterBarrelControl,
  unwrapOk,
} from "../../fixtures/analyzer/helpers.mjs";

const ANALYZER_CONTRACT = "test/contract/analyzer/configuration.test.mjs";

test("AC-00", async (t) => {
  const catalog = await openCatalog("base");
  await runCatalogRecipeIronPlateControl(catalog);
  runCatalogWaterBarrelControl(catalog);

  const omissionContracts = EXPECTED_CONTRACT_TESTS.filter((entry) => entry !== ANALYZER_CONTRACT);
  assert.equal(omissionContracts.length, 7);
  const omissionSuite = EXPECTED_CLEANED_SUITE.filter((entry) => entry !== ANALYZER_CONTRACT);
  assert.equal(omissionSuite.length + 1, EXPECTED_CLEANED_SUITE.length);

  const chain = await openBaselineProject(t, "AC-00");
  const keptF = readWholeConfiguration(chain.project, chain.R, chain.snapshot);
  assert.equal(keptF.text, BASE_CONFIGURATION);

  const reference = buildDirectReferenceForFacts(chain.facts);
  await assertDirectEngineReference(chain.facts, reference, "AC-00");
  await observeBValueTamper(reference, chain.facts);

  const lostSnapshot = structuredClone(chain.snapshot);
  lostSnapshot.documents = lostSnapshot.documents.filter(
    (doc) => !(doc.sectionId === SECTION_ID && doc.kind === "configuration"),
  );
  assert.ok(
    !lostSnapshot.documents.some(
      (doc) => doc.sectionId === SECTION_ID && doc.kind === "configuration",
    ),
    "в копии snapshot нет configuration D",
  );
  assert.deepEqual(scopeFromSnapshot(lostSnapshot), chain.R, "R та же при потере D в копии");

  const afterLoss = readWholeConfiguration(chain.project, chain.R, chain.snapshot);
  assert.equal(afterLoss.text, BASE_CONFIGURATION, "живой project.read всё ещё отдаёт F");
  assertUntouchedDocumentsRevisionZero(chain.snapshot, false);
});

test("AC-01", async (t) => {
  const chain = await openBaselineProject(t, "AC-01");
  const { analysis } = await analyzeOnChain(chain, "AC-01");
  assertValidAnalysisShape(analysis);
  assert.equal(analysis.diagnostics.length, 0);

  const src = deviceByType(analysis.definition, "constant");
  const calc = arithmeticMul(analysis.definition);
  const redId = src.output[0];
  const greenId = calc.output[0];
  assert.equal(analysis.definition.networks.find((network) => network.id === redId)?.color, "red");
  assert.equal(analysis.definition.networks.find((network) => network.id === greenId)?.color, "green");
  assert.equal(src.enabled, true);
  assert.deepEqual(src.input, []);
  assert.deepEqual(calc.leftOperand.source, ["red"]);
  assert.deepEqual(src.signals[0].signal, SIGNAL_A);
  assert.deepEqual(calc.outputSignal, SIGNAL_B);

  const Engine = await importEngineModule();
  const circuit = unwrapOk(Engine.createCircuit(analysis.definition, chain.facts), "circuit");
  const sim = unwrapOk(await circuit.createSimulation(), "sim");
  assert.equal(unwrapOk(sim.read(redId, SIGNAL_A), "t0 A"), 10);
  assert.equal(unwrapOk(sim.read(greenId, SIGNAL_B), "t0 B"), 0);
  unwrapOk(await sim.step(), "step");
  assert.equal(unwrapOk(sim.read(greenId, SIGNAL_B), "t1 B"), 20);
  const parts = unwrapOk(sim.getContributions(greenId, SIGNAL_B), "contributions");
  assert.ok(parts.some((part) => part.deviceId === calc.id && part.value === 20));
});

test("AC-02", async (t) => {
  const anl = await analyzeVariantFromBaseline(t, "AC-02 anl007", ANL007_CONFIGURATION);
  assertValidAnalysisShape(anl.analysis);
  const src = anl.analysis.definition.devices.find((device) => device.type === "constant");
  const arith = anl.analysis.definition.devices.find((device) => device.type === "arithmetic");
  const redId = src.output[0];
  const resultId = arith.output[0];
  const controlId = arith.input.find((networkId) => networkId !== redId);
  assert.ok(controlId);
  assert.equal(anl.analysis.definition.networks.filter((network) => network.color === "green").length, 2);
  assert.equal(anl.analysis.definition.networks.find((network) => network.id === controlId)?.color, "green");
  assert.notEqual(controlId, resultId);

  const Engine = await importEngineModule();
  const sim = unwrapOk(
    await unwrapOk(Engine.createCircuit(anl.analysis.definition, anl.facts), "circuit").createSimulation(),
    "sim",
  );
  unwrapOk(await sim.step(), "step");
  assert.equal(unwrapOk(sim.read(redId, IRON_PLATE_CHANNEL), "iron"), 100);
  assert.equal(unwrapOk(sim.read(resultId, SIGNAL_A), "A=200"), 200);

  const emptyOnly = await analyzeVariantFromBaseline(t, "AC-02 empty", EMPTY_SIGNALS_CONSTANT);
  assertValidAnalysisShape(emptyOnly.analysis);
  const empty = deviceByType(emptyOnly.analysis.definition, "constant");
  assert.deepEqual(empty.signals, []);
  assert.deepEqual(empty.input, []);
  assert.deepEqual(empty.output, []);
  assert.equal(empty.enabled, true);
});

test("AC-03", async (t) => {
  const cases = [
    [replaceInBaseline("output:[r.a],", "output:[r.a]"), "invalid-syntax", "missing comma", "output:[r.a]"],
    [replaceInBaseline("Constant Src", "Constant Src {"), "invalid-syntax", "brace decl", "Constant Src {"],
    ["/* unclosed\n" + BASE_CONFIGURATION, "invalid-syntax", "comment", "/* unclosed"],
    [replaceInBaseline("constant:2", "constant:1+1"), "invalid-syntax", "expression", "1+1"],
    [
      BASE_CONFIGURATION.replace("Constant Src(", "Constant Src(unknown:1,"),
      "invalid-input",
      "unknown field",
      "unknown:1",
    ],
    [
      BASE_CONFIGURATION.replace("constant:10", "constant:10,constant:10"),
      "invalid-input",
      "duplicate field",
      "constant:10",
      1,
    ],
    [
      BASE_CONFIGURATION.replace(
        "signals:[{signal:Signal.A,constant:10}]",
        "signals:[{signal:Signal.A,constant:10,ghost:0}]",
      ),
      "invalid-input",
      "unknown signals field",
      "ghost:0",
    ],
    [
      BASE_CONFIGURATION.replace("Constant Src", "Constant Calc"),
      "duplicate-name",
      "Src to Calc",
      "Arithmetic Calc",
    ],
    [
      BASE_CONFIGURATION.replace("Constant Src", "Constant CALC"),
      "duplicate-name",
      "Src to CALC",
      "Arithmetic Calc",
    ],
  ];
  for (const [configuration, code, name, needle, occurrence] of cases) {
    await assertInvalidVariantThenRestore(
      t,
      `AC-03 ${name}`,
      configuration,
      "base",
      code,
      needle,
      occurrence,
    );
  }
});

test("AC-04", async (t) => {
  const viaK = withConstPrefix(BASE_CONFIGURATION, "const k = 2\n").replace("constant:2", "constant:k");
  const viaTwo = withConstPrefix(BASE_CONFIGURATION, "const two = 2\nconst k = two\n").replace("constant:2", "constant:k");

  for (const [label, configuration] of [
    ["k", viaK],
    ["two", viaTwo],
  ]) {
    const ok = await analyzeVariantFromBaseline(t, `AC-04 const ${label}`, configuration);
    assertValidAnalysisShape(ok.analysis);
    const greenId = arithmeticMul(ok.analysis.definition).output[0];
    const sim = unwrapOk(
      await unwrapOk(
        (await importEngineModule()).createCircuit(ok.analysis.definition, ok.facts),
        label,
      ).createSimulation(),
      label,
    );
    await sim.step();
    assert.equal(unwrapOk(sim.read(greenId, SIGNAL_B), label), 20);
  }

  const negatives = [
    [viaK.replace("const k = 2\n", ""), "unknown-id", "remove k", "constant:k"],
    [
      withConstPrefix(BASE_CONFIGURATION, "const k = 2\n").replace("constant:2", "constant:K"),
      "unknown-id",
      "case ref",
      "constant:K",
    ],
    [
      withConstPrefix(BASE_CONFIGURATION, "const k = 2\nconst k = 2\n"),
      "duplicate-name",
      "dup k",
      "const k",
      1,
    ],
    [
      withConstPrefix(BASE_CONFIGURATION.replace("constant:2", "constant:k"), "const k = z\nconst z = k\n"),
      "cyclic-reference",
      "cycle",
      "const k = z",
    ],
    [viaK.replace("constant:k", "constant:Signal.A"), "invalid-input", "signal number", "constant:Signal.A"],
    [
      withConstPrefix(viaK, "const op = 2\n").replace("operation:MUL", "operation:op"),
      "invalid-input",
      "op var",
      "operation:op",
    ],
  ];
  for (const [configuration, code, name, needle, occurrence] of negatives) {
    await assertInvalidVariantThenRestore(
      t,
      `AC-04 ${name}`,
      configuration,
      "base",
      code,
      needle,
      occurrence,
    );
  }
});

test("AC-05", async (t) => {
  const skipSource = withConstPrefix(BASE_CONFIGURATION, "const extra = 5\n").replace(",source:[r]", "");
  const emptySource = withConstPrefix(BASE_CONFIGURATION, "const extra = 5\n").replace("source:[r]", "source:[]");
  for (const [configuration, label, code, needle] of [
    [skipSource, "skip source", "unused-const", "extra"],
    [emptySource, "empty source", "empty-source", "source:[]"],
  ]) {
    const chain = await analyzeVariantFromBaseline(t, `AC-05 ${label}`, configuration);
    assertValidAnalysisShape(chain.analysis);
    assert.deepEqual(chain.analysis.diagnostics.map((item) => item.code), ["unused-const", "empty-source"]);
    const diag = findDiagnostic(chain.analysis, code);
    assert.ok(diag, label);
    assertDiagnosticSource(diag, {
      sectionId: SECTION_ID,
      kind: "configuration",
      configurationText: configuration,
      needle,
      documentRevision: chain.configurationRevision,
    });
  }

  const invalidCases = [
    [BASE_CONFIGURATION.replace("source:[r]", "source:[r,r]"), "invalid-input", "dup source", "source:[r,r]"],
    [
      BASE_CONFIGURATION.replace("constant:2", "constant:Signal.A,source:[r]"),
      "invalid-input",
      "source on number",
      "source:[r]",
    ],
    [BASE_CONFIGURATION.replace("input:[r.a]", "input:r.a"), "invalid-input", "input not array", "input:r.a"],
    [
      BASE_CONFIGURATION.replace("output:[g.b]", "output:[r.a,r.b]"),
      "invalid-input",
      "dup red ports",
      "output:[r.a,r.b]",
    ],
  ];
  for (const [configuration, code, name, needle] of invalidCases) {
    await assertInvalidVariantThenRestore(t, `AC-05 ${name}`, configuration, "base", code, needle);
  }
  const g2Configuration = BASE_CONFIGURATION.replace("g.b", "g.2");
  const g2PortSpan = utf16Span(g2Configuration, "g.2");
  await assertInvalidVariantThenRestore(
    t,
    "AC-05 g.2",
    g2Configuration,
    "base",
    "invalid-syntax",
    undefined,
    undefined,
    g2PortSpan.from + 2,
    g2PortSpan.from + 3,
  );

  const mask = BASE_CONFIGURATION.replace("source:[r]", "source:[]");
  const { analysis, facts } = await analyzeVariantFromBaseline(t, "AC-05 mask", mask);
  assertValidAnalysisShape(analysis);
  const greenId = arithmeticMul(analysis.definition).output[0];
  const sim = unwrapOk(
    await unwrapOk((await importEngineModule()).createCircuit(analysis.definition, facts), "mask").createSimulation(),
    "mask sim",
  );
  await sim.step();
  assert.equal(unwrapOk(sim.read(greenId, SIGNAL_B), "mask"), 0);
});

test("AC-06", async (t) => {
  const emojiPrefix = "// 😀\n";
  const replacements = [
    ["Signal.A", "Item.ironPlate", "item bare", "valid"],
    ["Signal.A", "Item.ironPlate.normal", "item normal", "valid"],
    ["Signal.A", "Recipe.ironPlate", "recipe", "unsupported-signal"],
    ["Signal.A", "Item.noSuchEntry", "missing", "unknown-entry"],
    ["Signal.A", "Signal.each", "each meta", "invalid-input"],
  ];
  for (const [from, to, name, kind] of replacements) {
    const configuration = emojiPrefix + BASE_CONFIGURATION.replace(from, to);
    const chain = await analyzeVariantFromBaseline(t, `AC-06 ${name}`, configuration);
    if (kind === "valid") {
      assertValidAnalysisShape(chain.analysis);
      assert.deepEqual(deviceByType(chain.analysis.definition, "constant").signals[0].signal, IRON_PLATE_CHANNEL);
    } else {
      assertInvalidAnalysis(chain.analysis);
      const diag = findDiagnostic(chain.analysis, kind);
      assert.ok(diag, name);
      const sourceNeedle =
        kind === "unknown-entry" ? to.slice(to.lastIndexOf(".") + 1) : to;
      assertDiagnosticSource(diag, {
        sectionId: SECTION_ID,
        kind: "configuration",
        configurationText: configuration,
        needle: sourceNeedle,
        documentRevision: chain.configurationRevision,
      });
      if (kind === "unknown-entry") {
        const neighborSpan = utf16Span(configuration, "Item.");
        assert.notEqual(diag.source.from, neighborSpan.from);
        assert.notEqual(diag.source.to, neighborSpan.to);
      }
    }
  }
  const typoConfiguration = emojiPrefix + BASE_CONFIGURATION.replace("Signal.A", "Item.ironPlatte");
  const typo = await analyzeVariantFromBaseline(t, "AC-06 emoji source", typoConfiguration);
  assertInvalidAnalysis(typo.analysis);
  const typoDiag = findDiagnostic(typo.analysis, "unknown-entry");
  assertDiagnosticSource(typoDiag, {
    sectionId: SECTION_ID,
    kind: "configuration",
    configurationText: typoConfiguration,
    needle: "ironPlatte",
    documentRevision: typo.configurationRevision,
  });
  const problemSpan = utf16Span(typoConfiguration, "ironPlatte");
  const neighborSpan = utf16Span(typoConfiguration, "Item.");
  assert.notEqual(typoDiag.source.from, neighborSpan.from);
  assert.notEqual(typoDiag.source.to, neighborSpan.to);
  assert.equal(typoDiag.source.from, problemSpan.from);
  assert.equal(typoDiag.source.to, problemSpan.to);
  assert.equal(utf16Span(typoConfiguration, "😀").to, utf16Span(typoConfiguration, "😀").from + 2);
});

test("AC-07", async (t) => {
  const signalsLine =
    "signals:[{signal:Item.waterBarrel,constant:2},{signal:Recipe.waterBarrel,constant:5}]";
  for (const profile of ["base", "space-age"]) {
    const configuration = BASE_CONFIGURATION.replace(
      "signals:[{signal:Signal.A,constant:10}]",
      signalsLine,
    );
    const variant = await analyzeVariantFromBaseline(t, `AC-07 ${profile}`, configuration, profile);
    assertValidAnalysisShape(variant.analysis);
    const src = deviceByType(variant.analysis.definition, "constant");
    assert.deepEqual(src.signals[0].signal, WATER_BARREL_ITEM);
    assert.deepEqual(src.signals[1].signal, WATER_BARREL_RECIPE);
    const redId = src.output[0];
    const sim = unwrapOk(
      await unwrapOk(
        (await importEngineModule()).createCircuit(variant.analysis.definition, variant.facts),
        profile,
      ).createSimulation(),
      profile,
    );
    assert.equal(unwrapOk(sim.read(redId, WATER_BARREL_ITEM), "item"), 2);
    assert.equal(unwrapOk(sim.read(redId, WATER_BARREL_RECIPE), "recipe"), 5);

    const badSeven = await analyzeVariantFromBaseline(
      t,
      `AC-07 seven ${profile}`,
      configuration.replace("constant:2", "constant:7"),
      profile,
    );
    if (badSeven.analysis.status === "valid") {
      const red7 = deviceByType(badSeven.analysis.definition, "constant").output[0];
      const sim7 = unwrapOk(
        await unwrapOk(
          (await importEngineModule()).createCircuit(badSeven.analysis.definition, badSeven.facts),
          "seven",
        ).createSimulation(),
        "seven sim",
      );
      const readItem = unwrapOk(sim7.read(red7, WATER_BARREL_ITEM), "item");
      const readRecipe = unwrapOk(sim7.read(red7, WATER_BARREL_RECIPE), "recipe");
      assert.ok(!(readItem === 2 && readRecipe === 5), "значение 7 не должно давать эталон 2/5");
    } else {
      assertInvalidAnalysis(badSeven.analysis);
    }

    const mixedConfiguration = configuration.replace("Recipe.waterBarrel", "Item.waterBarrel");
    const mixed = await analyzeVariantFromBaseline(t, `AC-07 mixed ${profile}`, mixedConfiguration, profile);
    if (mixed.analysis.status === "valid") {
      const mixedSrc = deviceByType(mixed.analysis.definition, "constant");
      const mixedRed = mixedSrc.output[0];
      const mixedSim = unwrapOk(
        await unwrapOk(
          (await importEngineModule()).createCircuit(mixed.analysis.definition, mixed.facts),
          "mixed",
        ).createSimulation(),
        "mixed sim",
      );
      const mixedItem = unwrapOk(mixedSim.read(mixedRed, WATER_BARREL_ITEM), "mixed item");
      const mixedRecipe = unwrapOk(mixedSim.read(mixedRed, WATER_BARREL_RECIPE), "mixed recipe");
      assert.ok(
        !(mixedItem === 2 && mixedRecipe === 5),
        "смешанный вход: не эталон item=2 и recipe=5 (подмена Recipe→Item не должна сохранять пару каналов исходника)",
      );
    } else {
      assertInvalidAnalysis(mixed.analysis);
    }
  }
});

test("AC-08", async (t) => {
  const qualities = ["normal", "uncommon", "rare", "epic", "legendary"];
  for (const profile of ["base", "space-age"]) {
    for (const quality of qualities) {
      const configuration = BASE_CONFIGURATION.replace("Signal.A", `Item.ironPlate.${quality}`);
      const chain = await analyzeVariantFromBaseline(t, `AC-08 ${profile} ${quality}`, configuration, profile);
      const { analysis } = chain;
      if (profile === "base" && quality !== "normal") {
        assertInvalidAnalysis(analysis);
        const qualityDiag = findDiagnostic(analysis, "unsupported-quality");
        assert.ok(qualityDiag);
        assertDiagnosticSource(qualityDiag, {
          sectionId: SECTION_ID,
          kind: "configuration",
          configurationText: configuration,
          needle: quality,
          documentRevision: chain.configurationRevision,
        });
      } else {
        assertValidAnalysisShape(analysis);
        assert.deepEqual(deviceByType(analysis.definition, "constant").signals[0].signal, {
          type: "item",
          name: "iron-plate",
          quality,
        });
      }
    }
    if (profile === "space-age") {
      const nauvis = await analyzeVariantFromBaseline(
        t,
        "AC-08 nauvis",
        BASE_CONFIGURATION.replace("Signal.A", "SpaceLocation.nauvis"),
        profile,
      );
      assert.deepEqual(deviceByType(nauvis.analysis.definition, "constant").signals[0].signal, {
        type: "space-location",
        name: "nauvis",
        quality: "normal",
      });
      const qualityRare = await analyzeVariantFromBaseline(
        t,
        "AC-08 quality rare",
        BASE_CONFIGURATION.replace("Signal.A", "Quality.rare"),
        profile,
      );
      assert.deepEqual(deviceByType(qualityRare.analysis.definition, "constant").signals[0].signal, QUALITY_RARE);
      const asteroidNeedle = "AsteroidChunk.metallic";
      const asteroidConfiguration = BASE_CONFIGURATION.replace("Signal.A", asteroidNeedle);
      const asteroid = await analyzeVariantFromBaseline(
        t,
        "AC-08 asteroid",
        asteroidConfiguration,
        profile,
      );
      assertInvalidAnalysis(asteroid.analysis);
      const asteroidDiag = findDiagnostic(asteroid.analysis, "unsupported-signal");
      assert.ok(asteroidDiag);
      assertDiagnosticSource(asteroidDiag, {
        sectionId: SECTION_ID,
        kind: "configuration",
        configurationText: asteroidConfiguration,
        needle: asteroidNeedle,
        documentRevision: asteroid.configurationRevision,
      });
    }
  }
});

test("AC-09", async (t) => {
  for (const [literal, expected] of [
    [String(MIN_I32), MIN_I32],
    [String(MAX_I32), MAX_I32],
  ]) {
    const configuration = BASE_CONFIGURATION.replace("constant:10", `constant:${literal}`);
    const chainBound = await analyzeVariantFromBaseline(t, `AC-09 ${literal}`, configuration);
    assertValidAnalysisShape(chainBound.analysis);
    const redId = deviceByType(chainBound.analysis.definition, "constant").output[0];
    const sim = unwrapOk(
      await unwrapOk(
        (await importEngineModule()).createCircuit(chainBound.analysis.definition, chainBound.facts),
        literal,
      ).createSimulation(),
      literal,
    );
    assert.equal(unwrapOk(sim.read(redId, SIGNAL_A), "t0"), expected);
    for (const doc of chainBound.snapshot.documents) {
      if (doc.kind === "events") assert.equal(doc.documentRevision, 0);
    }
  }
  for (const literal of [String(MIN_I32 - 1), String(MAX_I32 + 1), "0.5"]) {
    await assertInvalidVariantThenRestore(
      t,
      `AC-09 reject ${literal}`,
      BASE_CONFIGURATION.replace("constant:10", `constant:${literal}`),
      "base",
      "invalid-input",
      literal,
    );
  }
  const bankConfiguration = `${BASE_CONFIGURATION}
Constant Bank(output:[g.bank],sections:[{multiplier:0.5,filters:[{signal:Signal.A,min:10,max:null}]}])`;
  const bank = await analyzeVariantFromBaseline(t, "AC-09 bank", bankConfiguration);
  assertValidAnalysisShape(bank.analysis);
  const bankConstants = bank.analysis.definition.devices.filter((device) => device.type === "constant");
  assert.equal(bankConstants.length, 2);
  const src = bankConstants.find((device) => device.signals?.length && !device.sections?.length);
  const bankDevice = bankConstants.find((device) => device.sections?.length && !device.signals?.length);
  assert.ok(src);
  assert.ok(bankDevice);
  assert.equal(bankDevice.sections[0].multiplier, 0.5);
  const bankNet = bankDevice.output[0];
  const sim = unwrapOk(
    await unwrapOk(
      (await importEngineModule()).createCircuit(bank.analysis.definition, bank.facts),
      "bank",
    ).createSimulation(),
    "bank sim",
  );
  assert.equal(unwrapOk(sim.read(bankNet, SIGNAL_A), "bank A"), 5);
  const badBank = bankConfiguration.replace("multiplier:0.5", "constant:0.5");
  await assertInvalidVariantThenRestore(t, "AC-09 bank const", badBank, "base", "invalid-input", "constant:0.5");
});

test("AC-10", async (t) => {
  const chain = await openBaselineProject(t, "AC-10");
  const createAnalyzer = await loadCreateAnalyzer(t, "AC-10");
  const analyzer = unwrapOk(createAnalyzer({ catalog: chain.catalog }), "analyzer");
  assertFault(
    await analyzer.analyze(chain.R, chain.content.profile, chain.catalog.version),
    "not-ready",
    "до snapshot",
  );
  unwrapOk(analyzer.snapshot(chain.snapshot), "snapshot");
  assertFault(
    await analyzer.analyze({ ...chain.R, sessionId: randomUUID() }, chain.content.profile, chain.catalog.version),
    "stale",
    "чужая S",
  );
  assertFault(
    await analyzer.analyze({ ...chain.R, projectRevision: chain.R.projectRevision + 1 }, chain.content.profile, chain.catalog.version),
    "stale",
    "будущая r1",
  );
  assertFault(await analyzer.analyze(chain.R, "space-age", chain.catalog.version), "invalid-input", "иной профиль");
  assertFault(await analyzer.analyze(chain.R, chain.content.profile, "other"), "unsupported-version", "version other");

  const contentInfo = structuredClone(chain.content);
  contentInfo.factorioVersion = "2.0.0";
  const reopened = unwrapOk(chain.project.open(contentInfo), "open factorioVersion");
  const R2 = {
    projectId: reopened.projectId,
    sessionId: reopened.sessionId,
    projectRevision: reopened.projectRevision,
  };
  const freshAnalyzer = unwrapOk(createAnalyzer({ catalog: chain.catalog }), "fresh analyzer");
  unwrapOk(freshAnalyzer.snapshot(reopened), "snapshot новой сессии");
  const ok = unwrapOk(await freshAnalyzer.analyze(R2, chain.content.profile, chain.catalog.version), "analyze");
  assert.equal(ok.definition.profile, chain.content.profile);
  assert.equal(ok.definition.version, chain.catalog.version);
});

test("AC-11", async (t) => {
  const chain = await openBaselineProject(t, "AC-11");
  const createAnalyzer = await loadCreateAnalyzer(t, "AC-11");
  const corruptors = [
    (snapshot) => {
      snapshot.documents.pop();
      return "drop D";
    },
    (snapshot) => {
      [snapshot.documents[0], snapshot.documents[1]] = [snapshot.documents[1], snapshot.documents[0]];
      return "swap D";
    },
    (snapshot) => {
      snapshot.content.id = randomUUID();
      return "content.id";
    },
    (snapshot) => {
      snapshot.extra = true;
      return "extra field";
    },
    (snapshot) => {
      const section = snapshot.content.tree.find((node) => node.id === SECTION_ID);
      section.configuration = 1;
      return "bad configuration type";
    },
    (snapshot) => {
      snapshot.documents.push({ ...snapshot.documents[0] });
      return "dup id";
    },
  ];
  for (const corrupt of corruptors) {
    const broken = structuredClone(chain.snapshot);
    const label = corrupt(broken);
    const analyzer = unwrapOk(createAnalyzer({ catalog: chain.catalog }), label);
    assertFault(await analyzer.snapshot(broken), "invalid-input", label);
    const kept = readWholeConfiguration(chain.project, chain.R, chain.snapshot);
    assert.equal(kept.text, BASE_CONFIGURATION);
  }

  const selectorConfiguration = `${BASE_CONFIGURATION}
Selector Sel(input:[r.a],output:[g.b],operation:COUNT,sort:ASC,signal:Signal.A)`;
  const sel = await analyzeVariantFromBaseline(t, "AC-11 selector", selectorConfiguration);
  assertInvalidAnalysis(sel.analysis);
  const sortDiag = sel.analysis.diagnostics.find((item) => item.code === "invalid-input");
  assertDiagnosticSource(sortDiag, {
    sectionId: SECTION_ID,
    kind: "configuration",
    configurationText: selectorConfiguration,
    needle: "sort:ASC",
    documentRevision: sel.configurationRevision,
  });
  await restoreAndAnalyzeBaseline(sel, "AC-11 selector restore");

  const Engine = await importEngineModule();
  const badDef = {
    schemeId: randomUUID(),
    profile: sel.facts.profile,
    version: sel.facts.version,
    networks: [{ id: "red", color: "red" }, { id: "green", color: "green" }],
    devices: [
      {
        id: "Sel",
        type: "selector",
        input: ["red"],
        output: ["green"],
        operation: "COUNT",
        sort: "ASC",
        signal: SIGNAL_A,
      },
    ],
  };
  assert.equal(Engine.createCircuit(badDef, sel.facts).ok, false);
});

test("AC-12", async (t) => {
  await assertInvalidVariantThenRestore(
    t,
    "AC-12 ADD",
    BASE_CONFIGURATION.replace("operation:MUL", "operation:ADD"),
    "base",
    "invalid-input",
    "operation:ADD",
  );
  await assertInvalidVariantThenRestore(
    t,
    "AC-12 unknown",
    BASE_CONFIGURATION.replace("rightOperand:{constant:2}", "ghost:{constant:2}"),
    "base",
    "invalid-input",
    "ghost",
  );

  const channelsConfiguration = `${BASE_CONFIGURATION.replace("Signal.A", "Recipe.ironPlate")}
Constant Src2(output:[r.c],signals:[{signal:Recipe.ironPlate,constant:1}])`;
  const chain = await analyzeVariantFromBaseline(t, "AC-12 channels", channelsConfiguration);
  assertInvalidAnalysis(chain.analysis);
  const unsupported = chain.analysis.diagnostics.filter((item) => item.code === "unsupported-signal");
  assert.equal(unsupported.length, 2);
  assert.ok(unsupported[0].source.from < unsupported[1].source.from);
  assertDiagnosticSource(unsupported[0], {
    sectionId: SECTION_ID,
    kind: "configuration",
    configurationText: channelsConfiguration,
    needle: "Recipe.ironPlate",
    documentRevision: chain.configurationRevision,
  });
  assertDiagnosticSource(unsupported[1], {
    sectionId: SECTION_ID,
    kind: "configuration",
    configurationText: channelsConfiguration,
    needle: "Recipe.ironPlate",
    documentRevision: chain.configurationRevision,
    occurrence: 1,
  });

  const second = unwrapOk(
    await chain.analyzer.analyze(chain.R, chain.content.profile, chain.catalog.version),
    "second analyze",
  );
  assert.notEqual(chain.analysis.analysisId, second.analysisId);
  assert.deepEqual(chain.analysis.diagnostics, second.diagnostics);
  await restoreAndAnalyzeBaseline(chain, "AC-12 restore");
});