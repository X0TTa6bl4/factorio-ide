/** Вклады выходов в опубликованный канал: знак, импульс, int32 и чужая сеть. */

import assert from "node:assert/strict";
import test from "node:test";

import { INT32_MAX, INT32_MIN } from "../../../src/int32.js";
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
        section({ id: "s1", type: "section", name: "Северная", scheme: northScheme() }),
        section({
          id: "s2",
          type: "section",
          name: "Южная",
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
          name: "Диспетчерская",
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

async function launched(snapshot) {
  const run = createSectionRun({ seed: 1 });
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
  assert.deepEqual(faces(report), [
    { path: "Станции / Северная", label: "ready_north · Constant", port: "green_output", value: 2 },
    { path: "Станции / Южная", label: "dispatch · Arithmetic", port: "green_output", value: 5 },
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
    { path: "Станции / Южная", label: "dispatch · Arithmetic", port: "red_output", value: 5 },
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
    { path: "Станции / Северная", label: "ready_north · Constant", port: "green_output", value: 2 },
    { path: "Станции / Южная", label: "dispatch · Arithmetic", port: "green_output", value: -1 },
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
  assert.equal(new Set(sameType.rows.map((row) => row.label)).size, 2);
  assert.equal(sameType.rows.every((row) => row.label.includes("Constant")), true);
  assert.equal(sameType.rows.some((row) => row.label.startsWith("marker ·")), true);
  assert.equal(sameType.rows.some((row) => row.name === null && row.label.endsWith(row.deviceId)), true);

  const routed = channel(run.publication, "green_1", "signal-C");
  const eventRow = run.contributors({
    networkId: routed.network.id,
    type: routed.row.type,
    name: routed.row.name,
    quality: routed.row.quality,
  });
  assert.deepEqual(faces(eventRow), [
    { path: "Управление / Диспетчерская", label: "router · EventCombinator", port: "north_out", value: 4 },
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
      name: "Северная",
      scheme: `constant north = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 3 }]
})`,
    }),
    section({
      id: "s2",
      type: "section",
      name: "Южная",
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
    { path: "Северная", label: "north · Constant", port: "green_output", value: 3 },
  ]);
  assert.equal(report.sum, 3);
});

test("удерживаемый выход и импульс складываются, переполнение остаётся int32", async () => {
  const burst = project([
    section({
      id: "s1",
      type: "global-section",
      name: "Линия",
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
      name: "Край",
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
