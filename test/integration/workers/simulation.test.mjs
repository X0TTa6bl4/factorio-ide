import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Catalog } from "../../../src/catalog/index.js";
import { Engine } from "../../../src/engine/index.js";
import { runBrowser } from "../../fixtures/workers/browser.mjs";
import { definition, id, signal } from "../../fixtures/workers/simulation-inputs.mjs";
import { monitor } from "../../fixtures/workers/simulation-monitor.mjs";
import { N } from "../../fixtures/workers/summation.mjs";

const root = new URL("../../../", import.meta.url);
const entry = "/src/application/simulation-worker.js";
const files = [
  ...["simulation-inputs", "simulation-page", "simulation-role", "summation"]
    .map((name) => "/test/fixtures/workers/" + name + ".mjs"),
  ...["index", "channels", "profile"].map((name) => "/src/catalog/" + name + ".js"),
  ...["index", "circuit", "event-program", "event-runtime", "event-context", "event-data", "simulation", "networks", "validation", "arithmetic", "decider", "selector", "random"]
    .map((name) => "/src/engine/" + name + ".js"),
];
const profiles = ["base", "space-age"];
const part = (deviceId, value) => ({ deviceId, value });
const e02 = [[10, 0, 0], [10, 20, 5], [10, 20, 25], [part("add", 25)]];
const reverse = [e02[2], e02[3]];
const sub = [8, [part("mul", 8)]];
const loop = [[
  [[1, [part("X", 1)]], [0, []], [-1, [part("Y", -1)]]],
  [[2, [part("X", 2)]], [0, [part("P", 1), part("N", -1)]], [0, []]],
  [[3, [part("X", 3)]], [0, [part("P", 2), part("N", -2)]], [1, [part("Y", 1)]]],
], 3];

function value(result) {
  assert.equal(result.ok, true, JSON.stringify(result.error));
  return result.value;
}

// Публичный путь в Node. Прогон не разделяет данные или идентификаторы с Worker.
async function direct(profile, shape) {
  const load = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
  const facts = value(value(await Catalog.open(profile, load)).getEngineData());
  const source = definition(shape, profile, id());
  assert.deepEqual([facts.profile, facts.version], [profile, source.version]);
  const circuit = value(Engine.createCircuit(source, facts));
  const simulation = value(await circuit.createSimulation());
  const read = (net, letter) => value(simulation.read(net, signal(letter)));
  const parts = (net, letter) => value(simulation.getContributions(net, signal(letter)));
  const snapshot = () => [read("n1", "A"), read("n2", "B"), read("n3", "C")];
  let previous;
  async function step(tick, count = 1) {
    const next = value(await simulation.step(count));
    assert.deepEqual([next.completed, next.tick, next.stop], [count, tick, "done"]);
    assert.match(next.runId, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
    assert.ok(Number.isSafeInteger(next.version) && next.version >= 0);
    if (previous) {
      assert.equal(next.runId, previous.runId);
      assert.ok(next.version > previous.version);
    }
    previous = next;
  }
  if (shape === "SUB") {
    assert.deepEqual([read("n1", "A"), read("n2", "B")], [10, 0]);
    await step(1);
    return [read("n2", "B"), parts("n2", "B")];
  }
  if (shape === "reverse") {
    await step(2, 2);
    return [snapshot(), parts("n3", "C")];
  }
  if (shape === "loop") {
    const frames = [];
    for (let i = 1; i <= 3; i++) {
      await step(i);
      frames.push([["R", "X"], ["G", "Z"], ["H", "Y"]].map(([net, ch]) =>
        [read(net, ch), parts(net, ch)]));
    }
    return [frames, value(simulation.getDeviceState("X")).tick];
  }
  const t0 = snapshot();
  await step(1);
  const t1 = snapshot();
  await step(2);
  return [t0, t1, snapshot(), parts("n3", "C")];
}

function swapped(frames) {
  const result = structuredClone(frames);
  [result[1][2], result[2][2]] = [result[2][2], result[1][2]];
  return result;
}

async function cases(t, rows) {
  const control = t.name === "WS-00";
  const variants = [];
  for (const row of rows) {
    const { catalog = "base", prefix = "/factorio-ide", shape = "E02", change, expected, wrong } = row;
    const path = prefix + "/data/signal-catalog/2.1.24/" + catalog;
    const verify = (result) => assert.deepEqual(result, expected);
    verify(expected);
    assert.throws(() => verify(wrong), { code: "ERR_ASSERTION" });
    t.diagnostic("Отвергнут контрпример " + JSON.stringify(wrong) + ", ожидается " + JSON.stringify(expected));
    const data = path.slice(prefix.length);
    const extras = control ? files : [
      ...files, entry, "/src/application/event-port.js", "/src/engine/event-turn.js",
      data + ".json", data + "-qualities.json",
    ];
    const name = [catalog, prefix + "/", shape, change, row.sabotage && "подмена"].filter(Boolean).join(" ");
    for (const mode of ["atomic", "cooperative"]) {
      variants.push({ ...row, test: t.name, name, mode, shape, catalog, prefix, extras });
    }
  }
  await runBrowser(t, variants, async (page, variant) => {
    const { expected, wrong, reference, ...input } = variant;
    const verifyPage = await monitor(page, input);
    const missing = !control && !existsSync(new URL(entry.slice(1), root));
    let actual;
    try {
      actual = await page.evaluate(async (setup) => {
        const { run } = await import("./simulation-page.mjs");
        return run(setup);
      }, { ...input, missing });
    } finally {
      await verifyPage();
    }
    assert.ok(!actual.missing, "Analysis готова, отсутствует рабочая точка " + entry +
      " для проверки " + JSON.stringify(expected));
    const verify = (result) => assert.deepEqual(result, expected);
    if (input.sabotage) {
      const altered = structuredClone(expected);
      altered[1][2] = 25;
      assert.deepEqual(actual.outcome, altered);
      assert.throws(() => verify(actual.outcome), { code: "ERR_ASSERTION" });
    } else {
      verify(actual.outcome);
      if (reference) assert.deepEqual(actual.outcome, reference);
    }
    return actual;
  });
}

test("WS-00", async (t) => {
  const rows = [];
  for (const catalog of profiles) {
    for (const [shape, expected] of [["E02", e02], ["reverse", reverse], ["SUB", sub], ["loop", loop]]) {
      const result = await direct(catalog, shape);
      assert.deepEqual(result, expected);
      if (shape === "E02") {
        assert.throws(() => assert.deepEqual(swapped(result), expected), { code: "ERR_ASSERTION" });
        t.diagnostic(catalog + " — перестановка 5 и 25 обнаружена");
      }
      t.diagnostic(catalog + " " + shape + " direct " + JSON.stringify(result));
      rows.push({ catalog, shape, expected: [2, 1], wrong: [2, 0] });
    }
  }
  await cases(t, rows);
});

test("WS-01", async (t) => {
  const rows = [];
  for (const catalog of profiles) {
    for (const prefix of ["", "/factorio-ide"]) {
      const data = prefix + "/data/signal-catalog/2.1.24/" + catalog;
      const pair = [data + ".json", data + "-qualities.json"];
      rows.push({ catalog, prefix, expected: [0, 0, pair, 1], wrong: [1, 0, pair, 1] });
    }
  }
  await cases(t, rows);
});

test("WS-02", async (t) => {
  const rows = [];
  for (const catalog of profiles) {
    const reference = await direct(catalog, "E02");
    rows.push({ catalog, reference, expected: e02, wrong: swapped(reference) });
  }
  await cases(t, [...rows, { ...rows[0], sabotage: true }]);
});

test("WS-03", async (t) => {
  const rows = [];
  for (const catalog of profiles) {
    rows.push({ catalog, shape: "reverse", reference: await direct(catalog, "reverse"),
      expected: reverse, wrong: [[10, 20, 5], [part("add", 5)]] });
    rows.push({ catalog, shape: "SUB", reference: await direct(catalog, "SUB"),
      expected: sub, wrong: [20, [part("mul", 20)]] });
  }
  await cases(t, rows);
});

test("WS-04", async (t) => {
  const wrong = structuredClone(loop);
  wrong[0][2][1] = wrong[0][1][1];
  await cases(t, [{ shape: "loop", reference: await direct("base", "loop"), expected: loop, wrong }]);
});

test("WS-05", async (t) => {
  await cases(t, ["output", "version"].map((change) => {
    const code = change === "output" ? "invalid-input" : "unsupported-version";
    return { shape: "guard", change, expected: [code, 5, 25], wrong: [code, 0, 5] };
  }));
});

test("WS-06", async (t) => {
  await cases(t, ["schemeId", "scope", "client", "analysis"].map((change) => ({
    change, expected: [change === "analysis" ? "stale" : "invalid-input", 5, 1], wrong: ["ok", 5, 1],
  })));
});

test("WS-07", async (t) => {
  const errors = ["invalid-input", "gap", "unknown-id", "busy"];
  await cases(t, [{ expected: [...errors, 2, 25, 2], wrong: [...errors, 3, 25, 3] }]);
});

test("WS-08", async (t) => {
  await cases(t, [{ expected: [25, "not-ready", true, 8], wrong: [5, "not-ready", true, 8] }]);
});

test("WS-09", async (t) => {
  await cases(t, [{ expected: [1, 1, 5, 1, ["AC"], 1, 1, N + 1, true],
    wrong: [1, 1, 5, 1, ["AB"], 1, 1, N + 1, true] }]);
});

test("WS-10", async (t) => {
  await cases(t, [{ expected: [0, 0, true, 5], wrong: [0, 5, true, 5] }]);
});

test("WS-11", async (t) => {
  await cases(t, [
    { change: "step", expected: [1, 3, 0, true, 5, 7, 4], wrong: [1, 3, 25, true, 5, 7, 4] },
    { change: "empty", expected: [1, 3, 0, true, 5, null, 3], wrong: [1, 3, 0, true, 5, 7, 3] },
    { change: "equivalent", expected: [1, 3, 0, true, 5, 8, 5], wrong: [1, 3, 0, true, 5, 7, 5] },
  ]);
});
