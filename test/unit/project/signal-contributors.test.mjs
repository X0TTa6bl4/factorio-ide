/** Вклады выходов в опубликованный канал: знак, импульс, int32 и чужая сеть. */

import assert from "node:assert/strict";
import test from "node:test";

import { INT32_MAX, INT32_MIN, addInt32 } from "../../../src/int32.js";
import { createSectionRun } from "../../../src/section-compile.js";
import { normalizeDraftSnapshot } from "../../../src/project-sections.js";

function scenario(source = "") {
  return {
    source,
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function book(name, source, bindings, seen = []) {
  return {
    migrated: true,
    selected: "block",
    pending: null,
    legacy: null,
    blocks: [{
      id: "block",
      name,
      source,
      stateEdit: null,
      bindings,
    }],
    nextBinding: bindings.length + 1,
    seenNetworks: seen,
    choice: null,
  };
}

function binding(id, port, network, color = "green") {
  return {
    id,
    direction: "out",
    port,
    networkId: `seen-${id}`,
    network,
    color,
  };
}

function section(spec) {
  const node = {
    id: spec.id,
    type: spec.type,
    name: spec.name,
    scheme: spec.scheme,
    scenario: spec.scenario ?? scenario(),
  };
  if (spec.book) node.book = spec.book;
  return node;
}

function project(tree, active) {
  const current = find(tree, active);
  const snapshot = {
    scheme: current.scheme,
    scenario: current.scenario,
    active,
    tree,
  };
  if (current.book) snapshot.book = current.book;
  const normalized = normalizeDraftSnapshot(snapshot);
  assert.ok(normalized, "снимок разделов не собрался");
  return normalized;
}

function find(nodes, id) {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const nested = find(node.children, id);
      if (nested) return nested;
    }
  }
  return null;
}

const FEED = `export class Feed extends EventCombinator {
  init() {
    this.setOutput({
      network: "red_2",
      signals: [{ signal: Signal.Signals.signal_A, constant: 5 }]
    });
  }
  main() {
    this.setOutput({
      network: "red_2",
      signals: [{ signal: Signal.Signals.signal_A, constant: -1 }]
    });
  }
}`;

const ROUTER = `export class Router extends EventCombinator {
  init() {
    this.setOutput({
      network: "north_out",
      signals: [{ signal: Signal.Signals.signal_C, constant: 4 }]
    });
    this.setOutput({
      network: "south_out",
      signals: [{ signal: Signal.Signals.signal_C, constant: 9 }]
    });
  }
  main() {}
}`;

const BURST = `export class Burst extends EventCombinator {
  init() {
    this.setOutput({
      network: "kept",
      signals: [{ signal: Signal.Signals.signal_A, constant: 2 }]
    });
    this.pulse({
      network: "kept",
      signals: [{ signal: Signal.Signals.signal_A, constant: 3 }]
    }, 1);
  }
  main() {}
}`;

function northScheme() {
  return `constant ready_north = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 2 }]
})
Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_B, constant: 3 }]
})
constant marker = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_B, constant: 4 }]
})
lamp watch = new Lamp({
  green_input: green_1,
  use_colors: false,
  condition: {
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
    operation: Lamp.Operation.GT,
    right_operand: { constant: 0 }
  }
})`;
}

function southScheme() {
  return `event feed = new EventCombinator({
  run: { every_tick: true, input_changed: false },
  state: {}
})
arithmetic dispatch = new Arithmetic({
  red_input: red_2,
  green_output: green_1,
  red_output: red_9,
  left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`;
}

function deskScheme() {
  return `event router = new EventCombinator({
  run: { every_tick: true, input_changed: false },
  state: {}
})`;
}

function stations() {
  return project([
    {
      id: "f1",
      type: "folder",
      name: "Станции",
      children: [
        section({ id: "s1", type: "section", name: "North", scheme: northScheme() }),
        section({
          id: "s2",
          type: "section",
          name: "South",
          scheme: southScheme(),
          book: book("feed", FEED, [binding("b1", "red_2", "red_2", "red")], [
            { id: "seen-b1", name: "red_2", color: "red" },
          ]),
        }),
      ],
    },
    {
      id: "f2",
      type: "folder",
      name: "Управление",
      children: [
        section({
          id: "s3",
          type: "global-section",
          name: "Dispatch",
          scheme: deskScheme(),
          book: book("router", ROUTER, [
            binding("b1", "north_out", "green_1"),
            binding("b2", "south_out", "green_4"),
          ], [
            { id: "seen-b1", name: "green_1", color: "green" },
            { id: "seen-b2", name: "green_4", color: "green" },
          ]),
        }),
      ],
    },
  ], "s1");
}

function channel(publication, name, signal) {
  const network = publication.networks.find((item) => item.scope === "global" && item.name === name)
    ?? publication.networks.find((item) => item.name === name);
  assert.ok(network, name);
  const row = network.signals.find((item) => item.name === signal);
  return { network, row };
}

function faces(report) {
  return report.rows.map((row) => ({
    path: row.path,
    label: row.label,
    port: row.port,
    value: row.value,
  }));
}

async function launched(snapshot, options = {}) {
  const run = createSectionRun({ seed: 1, ...options });
  const result = await run.launch(snapshot);
  assert.equal(result.applied, true, (result.diagnostics ?? []).map((item) => item.message).join("\n") || result.message || "");
  return { run, publication: result.publication };
}

test("глобальный signal-A собирает выходы +2 и +5 и не берёт чтение или красный провод", async () => {
  const { run, publication } = await launched(stations());
  await run.step();
  const { network, row } = channel(run.publication, "green_1", "signal-A");
  const report = run.contributors({
    networkId: network.id,
    type: row.type,
    name: row.name,
    quality: row.quality,
  });
  assert.equal(report.tick, 1);
  assert.equal(report.total, 7);
  assert.equal(report.sum, report.total);
  assert.equal(row.constant, 7);
  assert.deepEqual(row.sources, report.rows);
  assert.deepEqual(faces(report), [
    { path: "Станции / North", label: "North.C1", port: "green_output", value: 2 },
    { path: "Станции / South", label: "South.A1", port: "green_output", value: 5 },
  ]);
  assert.equal(report.rows.some((item) => item.label.includes("watch")), false);
  assert.equal(report.rows.some((item) => item.port === "red_output"), false);
  assert.equal(publication.tick, 0);

  const red = run.publication.networks.find((item) => item.name === "red_9");
  const redSignal = red.signals.find((item) => item.name === "signal-A");
  const redReport = run.contributors({
    networkId: red.id,
    type: redSignal.type,
    name: redSignal.name,
    quality: redSignal.quality,
  });
  assert.deepEqual(faces(redReport), [
    { path: "Станции / South", label: "South.A1", port: "red_output", value: 5 },
  ]);
  assert.equal(redReport.sum, redSignal.constant);

  const wrong = run.contributors({
    networkId: network.id,
    type: row.type,
    name: row.name,
    quality: "legendary",
  });
  assert.deepEqual(wrong.rows, []);
  assert.equal(wrong.total, 0);
  assert.equal(wrong.sum, 0);
});

test("шаг меняет вклад +5 на −1, шаг назад и новый запуск возвращают 7", async () => {
  const { run } = await launched(stations());
  await run.step();
  await run.step();
  const { network, row } = channel(run.publication, "green_1", "signal-A");
  const query = { networkId: network.id, type: row.type, name: row.name, quality: row.quality };
  const changed = run.contributors(query);
  assert.equal(changed.tick, 2);
  assert.equal(changed.total, 1);
  assert.equal(changed.sum, 1);
  assert.deepEqual(faces(changed), [
    { path: "Станции / North", label: "North.C1", port: "green_output", value: 2 },
    { path: "Станции / South", label: "South.A1", port: "green_output", value: -1 },
  ]);

  await run.back();
  const restored = run.contributors(query);
  assert.equal(restored.tick, 1);
  assert.equal(restored.total, 7);
  assert.equal(restored.sum, 7);
  assert.deepEqual(faces(restored).map((item) => item.value), [2, 5]);

  await run.reset();
  await run.step();
  const again = run.contributors(query);
  assert.equal(again.tick, 1);
  assert.equal(again.total, 7);
  assert.equal(again.sum, 7);
  assert.deepEqual(faces(again).map((item) => item.value), [2, 5]);
});

test("два Constant различимы, именованный выход события указывает свою привязку", async () => {
  const { run } = await launched(stations());
  const green = channel(run.publication, "green_1", "signal-B");
  const sameType = run.contributors({
    networkId: green.network.id,
    type: green.row.type,
    name: green.row.name,
    quality: green.row.quality,
  });
  assert.equal(sameType.sum, sameType.total);
  assert.equal(sameType.total, 7);
  assert.equal(sameType.rows.length, 2);
  assert.deepEqual(sameType.rows.map((row) => row.label), ["North.C2", "North.C3"]);
  assert.equal(sameType.rows.some((row) => row.name === "marker"), true);
  assert.equal(sameType.rows.some((row) => row.name === null), true);

  const routed = channel(run.publication, "green_1", "signal-C");
  const eventRow = run.contributors({
    networkId: routed.network.id,
    type: routed.row.type,
    name: routed.row.name,
    quality: routed.row.quality,
  });
  assert.deepEqual(faces(eventRow), [
    { path: "Управление / Dispatch", label: "router · EventCombinator", port: "north_out", value: 4 },
  ]);
  assert.equal(eventRow.rows.some((row) => row.port === "south_out"), false);
  const other = run.publication.networks.find((item) => item.name === "green_4");
  const spare = other.signals.find((item) => item.name === "signal-C");
  const spareReport = run.contributors({
    networkId: other.id,
    type: spare.type,
    name: spare.name,
    quality: spare.quality,
  });
  assert.equal(spareReport.rows[0].port, "south_out");
  assert.equal(spareReport.rows[0].value, 9);
});

test("одноимённые локальные сети не смешиваются", async () => {
  const snapshot = project([
    section({
      id: "s1",
      type: "section",
      name: "North",
      scheme: `constant north = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 3 }]
})`,
    }),
    section({
      id: "s2",
      type: "section",
      name: "South",
      scheme: `constant south = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 4 }]
})`,
    }),
  ], "s1");
  const { run } = await launched(snapshot);
  const north = run.publication.networks.find((item) => item.sectionId === "s1" && item.name === "green_1");
  const south = run.publication.networks.find((item) => item.sectionId === "s2" && item.name === "green_1");
  assert.notEqual(north.id, south.id);
  const signal = north.signals.find((item) => item.name === "signal-A");
  const report = run.contributors({
    networkId: north.id,
    type: signal.type,
    name: signal.name,
    quality: signal.quality,
  });
  assert.deepEqual(faces(report), [
    { path: "North", label: "North.C1", port: "green_output", value: 3 },
  ]);
  assert.equal(report.sum, 3);
});

test("удерживаемый выход и импульс складываются, переполнение остаётся int32", async () => {
  const burst = project([
    section({
      id: "s1",
      type: "global-section",
      name: "Line",
      scheme: `event burst = new EventCombinator({
  run: { every_tick: true, input_changed: false },
  state: {}
})`,
      book: book("burst", BURST, [binding("b1", "kept", "green_1")]),
    }),
  ], "s1");
  const pulsed = await launched(burst);
  const first = channel(pulsed.run.publication, "green_1", "signal-A");
  const held = pulsed.run.contributors({
    networkId: first.network.id,
    type: first.row.type,
    name: first.row.name,
    quality: first.row.quality,
  });
  assert.equal(held.total, 5);
  assert.equal(held.sum, 5);
  assert.equal(held.rows[0].port, "kept");
  await pulsed.run.step();
  const faded = pulsed.run.contributors({
    networkId: first.network.id,
    type: first.row.type,
    name: first.row.name,
    quality: first.row.quality,
  });
  assert.equal(faded.tick, 1);
  assert.equal(faded.total, 2);
  assert.equal(faded.sum, 2);

  const wrapped = project([
    section({
      id: "s1",
      type: "global-section",
      name: "Edge",
      scheme: `constant left = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: ${INT32_MAX} }]
})
constant right = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})`,
    }),
  ], "s1");
  const overflow = await launched(wrapped);
  const edge = channel(overflow.run.publication, "green_1", "signal-A");
  const report = overflow.run.contributors({
    networkId: edge.network.id,
    type: edge.row.type,
    name: edge.row.name,
    quality: edge.row.quality,
  });
  assert.equal(edge.row.constant, INT32_MIN);
  assert.equal(report.total, INT32_MIN);
  assert.equal(report.sum, INT32_MIN);
  assert.deepEqual(report.rows.map((row) => row.value).sort((left, right) => left - right), [1, INT32_MAX]);
});

function sourceSum(signal) {
  let sum = 0;
  for (const row of signal.sources ?? []) sum = addInt32(sum, row.value);
  return sum;
}

function findSignal(publication, predicate) {
  const network = publication.networks.find(predicate);
  assert.ok(network, "сеть не найдена");
  return network;
}

function signalOn(network, name, quality = "normal") {
  return network.signals.find((item) => item.name === name && item.quality === quality) ?? null;
}

test("общая сеть хранит итог 0 и вклады Test1.A1 и Test2.D2 на одной границе", async () => {
  const snapshot = project([
    {
      id: "f1",
      type: "folder",
      name: "Yard",
      children: [
        section({
          id: "s1",
          type: "section",
          name: "Test1",
          scheme: `arithmetic plus = new Arithmetic({
  green_output: green_1,
  left_operand: { constant: 1 },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`,
        }),
        section({
          id: "s2",
          type: "global-section",
          name: "Test2",
          scheme: `constant seed = new Constant({
  enabled: true,
  green_output: green_9,
  signals: [{ signal: Signal.Signals.signal_B, constant: 1 }]
})
decider minus = new Decider({
  green_input: green_9,
  green_output: green_1,
  conditions: [{
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_B },
    operation: Decider.Operation.GT,
    right_operand: { constant: 0 }
  }],
  when_true: [{ signal: Signal.Signals.signal_A, constant: -1 }]
})`,
        }),
      ],
    },
  ], "s1");
  const { run } = await launched(snapshot);
  const before = findSignal(run.publication, (item) => item.scope === "global" && item.name === "green_1");
  assert.equal(signalOn(before, "signal-A"), null);
  await run.step();
  const held = run.publication;
  const network = findSignal(held, (item) => item.scope === "global" && item.name === "green_1");
  const row = signalOn(network, "signal-A");
  assert.equal(held.tick, 1);
  assert.equal(row.constant, 0);
  assert.equal(sourceSum(row), 0);
  assert.deepEqual(row.sources.map((item) => ({ label: item.label, port: item.port, value: item.value })), [
    { label: "Test1.A1", port: "green_output", value: 1 },
    { label: "Test2.D2", port: "green_output", value: -1 },
  ]);
  assert.equal(row.sources.every((item) => item.path.startsWith("Yard / ")), true);
  assert.equal(row.sources.every((item) => item.label.includes("Yard") === false), true);
  const rare = signalOn(network, "signal-A", "rare");
  assert.equal(rare, null);
  const report = run.contributors({
    networkId: network.id,
    type: row.type,
    name: row.name,
    quality: row.quality,
  });
  assert.equal(report.tick, held.tick);
  assert.equal(report.total, row.constant);
  assert.deepEqual(report.rows, row.sources);

  await run.step();
  assert.equal(held.tick, 1);
  assert.equal(signalOn(findSignal(held, (item) => item.id === network.id), "signal-A").constant, 0);
  const later = findSignal(run.publication, (item) => item.id === network.id);
  assert.equal(run.publication.tick, 2);
  assert.equal(signalOn(later, "signal-A").constant, 0);
  run.retire();
  assert.equal(run.publication, null);
  assert.equal(run.combinatorIndex, null);
});

test("качество и одноимённые сети не смешивают вклады", async () => {
  const shared = project([
    section({
      id: "s1",
      type: "section",
      name: "Qual1",
      scheme: `constant both = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [
    { signal: Signal.Intermediate.iron_plate, constant: 1 },
    { signal: Signal.Intermediate.iron_plate.withQuality(Quality.RARE), constant: 1 }
  ]
})`,
    }),
    section({
      id: "s2",
      type: "global-section",
      name: "Qual2",
      scheme: `constant rare = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Intermediate.iron_plate.withQuality(Quality.RARE), constant: -1 }]
})`,
    }),
  ], "s1");
  const qualities = await launched(shared, { profile: "space-age" });
  const global = findSignal(qualities.run.publication, (item) => item.scope === "global" && item.name === "green_1");
  const normal = signalOn(global, "iron-plate", "normal");
  const rare = signalOn(global, "iron-plate", "rare");
  assert.equal(normal.constant, 1);
  assert.deepEqual(normal.sources.map((item) => item.label), ["Qual1.C1"]);
  assert.equal(rare.constant, 0);
  assert.equal(sourceSum(rare), 0);
  assert.deepEqual(rare.sources.map((item) => ({ label: item.label, value: item.value })), [
    { label: "Qual1.C1", value: 1 },
    { label: "Qual2.C1", value: -1 },
  ]);

  const locals = project([
    section({
      id: "s1",
      type: "section",
      name: "Alpha",
      scheme: `constant up = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})
constant down = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: -1 }]
})`,
    }),
    section({
      id: "s2",
      type: "section",
      name: "Beta",
      scheme: `constant only = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 4 }]
})`,
    }),
  ], "s1");
  const split = await launched(locals);
  const alpha = findSignal(split.run.publication, (item) => item.sectionId === "s1" && item.name === "green_1");
  const beta = findSignal(split.run.publication, (item) => item.sectionId === "s2" && item.name === "green_1");
  assert.notEqual(alpha.id, beta.id);
  const cancelled = signalOn(alpha, "signal-A");
  assert.equal(cancelled.constant, 0);
  assert.deepEqual(cancelled.sources.map((item) => ({ label: item.label, value: item.value })), [
    { label: "Alpha.C1", value: 1 },
    { label: "Alpha.C2", value: -1 },
  ]);
  const kept = signalOn(beta, "signal-A");
  assert.equal(kept.constant, 4);
  assert.deepEqual(kept.sources.map((item) => item.label), ["Beta.C1"]);
  assert.equal(kept.sources.some((item) => item.label.startsWith("Alpha")), false);
});

test("снятый вклад исчезает, адрес блока и второй выход остаются на своей границе", async () => {
  const snapshot = project([
    section({
      id: "s1",
      type: "global-section",
      name: "Hold",
      scheme: `constant side = new Constant({
  enabled: true,
  green_output: green_2,
  signals: [{ signal: Signal.Signals.signal_C, constant: 1 }]
})
constant base = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_B, constant: 2 }]
})
arithmetic twin = new Arithmetic({
  red_output: red_1,
  green_output: green_3,
  left_operand: { constant: 3 },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`,
      scenario: scenario(`Pulse {
  before() {
    if (this.tick === 1) {
      Network.green_1.set(Signal.Signals.signal_A, 5);
      Network.green_2.set(Signal.Signals.signal_A, 8);
    }
    if (this.tick === 2) Network.green_1.set(Signal.Signals.signal_A, 0);
  }
}`),
    }),
  ], "s1");
  const { run } = await launched(snapshot);
  const quiet = findSignal(run.publication, (item) => item.name === "green_1");
  assert.equal(signalOn(quiet, "signal-A"), null);
  await run.step();
  const arithmetic = run.publication;
  assert.equal(arithmetic.tick, 1);
  assert.equal(signalOn(findSignal(arithmetic, (item) => item.name === "green_1"), "signal-A"), null);
  assert.equal(signalOn(findSignal(arithmetic, (item) => item.name === "green_3"), "signal-A").sources[0].port, "green_output");
  assert.equal(signalOn(findSignal(arithmetic, (item) => item.name === "red_1"), "signal-A").sources[0].port, "red_output");
  assert.equal(signalOn(findSignal(arithmetic, (item) => item.name === "green_3"), "signal-A").sources[0].label, "Hold.A3");
  await run.step();
  const first = run.publication;
  const green = findSignal(first, (item) => item.name === "green_1");
  const other = findSignal(first, (item) => item.name === "green_2");
  const added = signalOn(green, "signal-A");
  const copied = signalOn(other, "signal-A");
  assert.equal(first.tick, 2);
  assert.equal(added.constant, 5);
  assert.deepEqual(added.sources.map((item) => ({ label: item.label, port: item.port, value: item.value })), [
    { label: "Hold.Pulse", port: "green_1", value: 5 },
  ]);
  assert.equal(copied.constant, 8);
  assert.deepEqual(copied.sources.map((item) => ({ label: item.label, port: item.port, value: item.value })), [
    { label: "Hold.Pulse", port: "green_2", value: 8 },
  ]);
  assert.equal(added.sources[0].deviceId, copied.sources[0].deviceId);
  assert.deepEqual(added.sources[0].address, { sectionName: "Hold", blockName: "Pulse" });
  assert.deepEqual(copied.sources[0].address, added.sources[0].address);
  assert.deepEqual(added.sources[0].range, copied.sources[0].range);
  assert.equal(snapshot.scenario.source.slice(added.sources[0].range.start, added.sources[0].range.end), "Pulse");
  assert.equal(arithmetic.tick, 1);

  await run.step();
  const second = run.publication;
  assert.equal(first.tick, 2);
  assert.equal(signalOn(findSignal(first, (item) => item.name === "green_1"), "signal-A").constant, 5);
  assert.equal(second.tick, 3);
  assert.equal(signalOn(findSignal(second, (item) => item.name === "green_1"), "signal-A"), null);
  assert.equal(signalOn(findSignal(second, (item) => item.name === "green_2"), "signal-A").constant, 8);
  assert.equal(signalOn(findSignal(second, (item) => item.name === "green_3"), "signal-A").sources[0].label, "Hold.A3");

  await run.back();
  const restored = findSignal(run.publication, (item) => item.name === "green_1");
  assert.equal(run.publication.tick, 2);
  assert.equal(signalOn(restored, "signal-A").constant, 5);
  assert.equal(signalOn(restored, "signal-A").sources[0].label, "Hold.Pulse");
  run.retire();
  assert.equal(run.publication, null);
});
