import assert from "node:assert/strict";
import { checkConfiguration } from "../../../src/config-check.js";
import { createConfigurationEditor } from "../../../src/config-editor.js";
import {
  compileProjectSections,
  previewSectionWires,
} from "../../../src/section-compile.js";
import { portLinksFromPrepared } from "./connections-oracle.mjs";
import {
  moveDraftNode,
  normalizeDraftSnapshot,
  removeDraftNode,
  renameDraftNode,
} from "../../../src/project-sections.js";

export function constant(name, wire, value, signal = "signal_A") {
  const port = wire.startsWith("green") ? "green_output" : "red_output";
  return `constant ${name} = new Constant({
  enabled: true,
  ${port}: ${wire},
  signals: [{ signal: Signal.Signals.${signal}, constant: ${value} }]
})`;
}

export function eventText(name) {
  return `event ${name} = new EventCombinator({
  state: {}
})`;
}

function emptyConstant(name, wire) {
  const port = wire.startsWith("green") ? "green_output" : "red_output";
  return `constant ${name} = new Constant({
  enabled: true,
  ${port}: ${wire},
  signals: []
})`;
}

export function section(spec) {
  return {
    id: spec.id,
    type: spec.type,
    name: spec.name,
    scheme: spec.scheme,
    scenario: spec.scenario ?? {
      source: "",
      everyTick: true,
      inputChanged: false,
      stateText: "{}",
      timeoutMs: "1000",
    },
    ...(spec.networks ? { networks: spec.networks } : {}),
    ...(spec.book ? { book: spec.book } : {}),
  };
}

function findNode(nodes, id) {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const nested = findNode(node.children, id);
      if (nested) return nested;
    }
  }
  return null;
}

export function project(tree, active) {
  const current = findNode(tree, active);
  const snapshot = normalizeDraftSnapshot({
    scheme: current.scheme,
    scenario: current.scenario,
    active,
    tree,
  });
  assert.ok(snapshot, "снимок разделов не собрался");
  return snapshot;
}

export function pub06Baseline() {
  return project(
    [
      section({ id: "s1", type: "section", name: "North", scheme: constant("north", "green_1", 3) }),
      section({ id: "s2", type: "section", name: "South", scheme: constant("south", "green_1", 4) }),
    ],
    "s1",
  );
}

/** Две global-кандидатуры и локальные подключения (как в section-compile #1025). */
export function pub06GlobalOwnerBaseline() {
  const tree = [
    section({ id: "s1", type: "global-section", name: "Dispatch", scheme: emptyConstant("stub", "green_1") }),
    section({ id: "s3", type: "global-section", name: "Reserve", scheme: constant("hold", "green_1", 9) }),
    section({ id: "s2", type: "section", name: "Depot", scheme: constant("depot", "green_1", 4) }),
    section({ id: "s4", type: "section", name: "Station", scheme: constant("station", "green_1", 5) }),
  ];
  const snapshot = normalizeDraftSnapshot({
    scheme: tree[2].scheme,
    scenario: tree[2].scenario,
    active: "s2",
    tree,
  });
  assert.ok(snapshot);
  return snapshot;
}

export function pub06AfterNeighborEdits(snapshot) {
  const withBlock = {
    ...snapshot,
    scheme: `${constant("prep", "green_3", 0)}\n${snapshot.scheme}`,
  };
  const normalized = normalizeDraftSnapshot(withBlock);
  assert.ok(normalized);
  return removeDraftNode(normalized, "s2");
}

export function pub06AfterOwnerShuffle(snapshot) {
  return moveDraftNode(snapshot, "s3", null, 0);
}

export function pub06AfterOwnerAndRename(snapshot) {
  const shuffled = pub06AfterOwnerShuffle(snapshot);
  const owner = findNode(shuffled.tree, "s3");
  owner.scheme = owner.scheme.replaceAll("green_1", "green_2");
  return shuffled;
}

export function producersFromSections(snapshot, seed = 11) {
  const compiled = compileProjectSections(snapshot, { seed });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("\n"));
  return {
    launchPath: "section-run",
    publicPlan: compiled.plan,
    publicNetworks: compiled.editorTopology.networks,
    outputLinks: compiled.plan.outputs ?? [],
    wireIds: compiled.plan.wires.map((wire) => wire.id),
    compiled,
  };
}

export function producersFromConfig(text) {
  const editor = createConfigurationEditor({ text });
  const index = editor.index();
  const publicPlan = {
    wires: index.networks.map((network) => ({
      id: network.id,
      name: network.name,
      color: network.color,
      scope: "local",
      sectionId: index.sectionId ?? null,
      ownerSectionId: null,
      declared: true,
      sections: [],
      engineName: network.name,
    })),
    globals: [],
    devices: index.devices,
    outputs: [],
    events: [],
  };
  return {
    launchPath: "config-editor",
    publicPlan,
    publicNetworks: publicPlan.wires,
    outputLinks: [],
    wireIds: publicPlan.wires.map((wire) => wire.id),
    editor,
  };
}

export function pub09Baseline() {
  const scheme = `${constant("feed", "green_1", 1)}
${constant("sink", "green_1", 2)}
${eventText("mark")}`;
  return project([section({ id: "s1", type: "section", name: "Hub", scheme })], "s1");
}

export function pub09InsertAndReorder(snapshot) {
  const inserted = {
    ...snapshot,
    scheme: `${constant("lead", "green_2", 5)}
${snapshot.scheme}`,
  };
  const normalized = normalizeDraftSnapshot(inserted);
  assert.ok(normalized);
  return normalized;
}

export function pub09RenameConfirmed(snapshot) {
  return {
    ...snapshot,
    scheme: snapshot.scheme.replace("constant feed", "constant feeder"),
  };
}

export function pub09DeleteAndRecreate(snapshot) {
  const stripped = {
    ...snapshot,
    scheme: snapshot.scheme.replace(`${constant("feed", "green_1", 1)}\n`, ""),
  };
  const normalized = normalizeDraftSnapshot(stripped);
  assert.ok(normalized);
  const recreated = {
    ...normalized,
    scheme: `${constant("feed", "green_1", 7)}\n${normalized.scheme}`,
  };
  return normalizeDraftSnapshot(recreated);
}

export function pub09AmbiguousMapping(deviceIds) {
  return {
    kind: "device-rebind",
    candidates: deviceIds.map((id) => ({ deviceId: id, label: "feed" })),
  };
}

export function sectionRunPublicationBundle(snapshot) {
  const preview = previewSectionWires(snapshot);
  assert.equal(preview.ok, true, preview.diagnostics.map((item) => item.message).join("\n"));
  return {
    launchPath: "section-run",
    publicPlan: preview.plan,
    publicNetworks: preview.editorTopology.networks,
    outputLinks: preview.plan.outputs ?? [],
    wireIds: preview.plan.wires.map((wire) => wire.id),
    combinatorIndex: preview.combinatorIndex,
    revision: preview.revision,
  };
}

export function arithmeticDual(name = "mux") {
  return `arithmetic ${name} = new Arithmetic({
  red_input: red_1,
  green_output: green_1,
  left_operand: { constant: 1 },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`;
}

export function pub03MultiSectionSnapshot() {
  return project(
    [
      section({
        id: "s1",
        type: "global-section",
        name: "Bus",
        scheme: constant("bus", "red_1", 9),
      }),
      section({
        id: "s2",
        type: "section",
        name: "Bravo",
        scheme: `${constant("b_hold", "green_1", 2)}\n${arithmeticDual("mux")}`,
      }),
      section({
        id: "s3",
        type: "section",
        name: "Charlie",
        scheme: constant("c_hold", "green_1", 4),
      }),
    ],
    "s2",
  );
}

export function pub03SectionProducers() {
  const snapshot = pub03MultiSectionSnapshot();
  const producers = producersFromSections(snapshot);
  producers.portLinks = producers.compiled.editorTopology?.ports ?? [];
  producers.editorTopology = producers.compiled.editorTopology;
  return producers;
}

export function pub03ConfigProducers() {
  const text = `${arithmeticDual("solo")}
${constant("lamp", "red_1", 3)}`;
  const checked = checkConfiguration(text, "base");
  assert.equal(checked.diagnostics.length, 0, checked.diagnostics.map((item) => item.message).join("\n"));
  const producers = producersFromConfig(text);
  const wires = producers.publicPlan.wires.map((wire, index) => ({
    ...wire,
    id: wire.id ?? `n${index + 1}`,
  }));
  producers.publicPlan = { ...producers.publicPlan, wires };
  producers.portLinks = portLinksFromPrepared(checked, {
    sectionId: producers.publicPlan.wires[0]?.sectionId ?? null,
    wires,
  });
  return producers;
}

export function pub03EventTargetsSnapshot() {
  const east = "export class East extends EventCombinator {\n  main() { this.state.flag = 1; }\n}\n";
  const west = "export class West extends EventCombinator {\n  main() { this.state.ready = true; }\n}\n";
  const scheme = `${constant("feed", "green_1", 1)}
${constant("drain", "red_2", 2)}
event named = new EventCombinator({ state: { armed: 1 } })
event paired = new EventCombinator({ state: { ready: false } })
`;
  const book = {
    migrated: true,
    selected: "d2",
    pending: null,
    legacy: null,
    blocks: [
      {
        id: "d2",
        name: "paired",
        source: west,
        stateEdit: null,
        bindings: [
          {
            id: "b_out",
            direction: "out",
            port: "green_1",
            networkId: "n1",
            network: "green_1",
            color: "green",
          },
          {
            id: "b_in",
            direction: "in",
            port: "red_2",
            networkId: "n2",
            network: "red_2",
            color: "red",
          },
        ],
      },
    ],
    nextBinding: 3,
    seenNetworks: [],
    choice: null,
  };
  return project(
    [
      section({
        id: "s2",
        type: "section",
        name: "Bravo",
        scheme,
        scenario: {
          source: east,
          everyTick: true,
          inputChanged: false,
          stateText: "{}",
          timeoutMs: "1000",
        },
        book,
      }),
    ],
    "s2",
  );
}

export function pub03EventTargetsProducers() {
  const producers = producersFromSections(pub03EventTargetsSnapshot());
  producers.portLinks = producers.compiled.editorTopology?.ports ?? [];
  return producers;
}

export function pub04GraphBaseline() {
  return project(
    [section({ id: "s1", type: "section", name: "Hub", scheme: constant("feed", "green_1", 1) })],
    "s1",
  );
}

export function pub04WhitespaceAndLabelRename(baseline) {
  const node = findNode(baseline.tree, "s1");
  assert.ok(node);
  const scheme = baseline.scheme
    .replace("enabled: true", "enabled:  true")
    .replace("feed", "pump");
  return project([{ ...node, scheme }], "s1");
}

export function pub04ValidPortRewire(baseline) {
  const node = findNode(baseline.tree, "s1");
  assert.ok(node);
  const scheme = constant("pump", "red_1", 1);
  return project([{ ...node, scheme }], "s1");
}

export function pub04IncompletePortDraft(baseline) {
  const node = findNode(baseline.tree, "s1");
  assert.ok(node);
  const scheme = baseline.scheme.replaceAll("green_1", "green_");
  return project([{ ...node, scheme }], "s1");
}

export function pub07DualBlockBaseline() {
  const scheme = `${constant("A1", "green_1", 1)}\n${constant("A2", "green_2", 2)}`;
  return project([section({ id: "s1", type: "section", name: "Line", scheme })], "s1");
}

export function pub07SwapConstantWires(snapshot) {
  const node = findNode(snapshot.tree, "s1");
  assert.ok(node);
  const scheme = `${constant("A1", "green_2", 1)}\n${constant("A2", "green_1", 2)}`;
  return project([{ ...node, scheme }], "s1");
}

export function pub07MoveExtraOutput(snapshot) {
  const node = findNode(snapshot.tree, "s1");
  assert.ok(node);
  const scheme = `${constant("A1", "green_2", 1)}\n${constant("A2", "green_1", 2)}\n${constant("tap", "green_1", 3)}`;
  return project([{ ...node, scheme }], "s1");
}

export function pub07EventsBindingsBaseline() {
  const west = "export class West extends EventCombinator {\n  main() { }\n}\n";
  const east = "export class East extends EventCombinator {\n  main() { }\n}\n";
  const scheme = `${constant("A1", "green_1", 1)}
${constant("A2", "green_2", 2)}
event east = new EventCombinator({ state: {} })
event west = new EventCombinator({ state: {} })
`;
  const book = {
    migrated: true,
    selected: null,
    pending: null,
    legacy: null,
    blocks: [
      {
        id: "d1",
        name: "east",
        source: east,
        bindings: [
          { id: "e_out", direction: "out", port: "green_1", networkId: "n1", network: "green_1", color: "green" },
        ],
      },
      {
        id: "d2",
        name: "west",
        source: west,
        bindings: [
          { id: "w_out", direction: "out", port: "green_2", networkId: "n2", network: "green_2", color: "green" },
        ],
      },
    ],
    nextBinding: 3,
    seenNetworks: [],
    choice: null,
  };
  return project(
    [section({ id: "s1", type: "section", name: "Line", scheme, book })],
    "s1",
  );
}

export function pub07SwapEventBindings(snapshot) {
  const node = findNode(snapshot.tree, "s1");
  assert.ok(node?.book?.blocks);
  const next = structuredClone(snapshot);
  const sectionNode = findNode(next.tree, "s1");
  const east = sectionNode.book.blocks.find((b) => b.name === "east");
  const west = sectionNode.book.blocks.find((b) => b.name === "west");
  assert.ok(east?.bindings?.[0] && west?.bindings?.[0]);
  east.bindings[0].network = "green_2";
  east.bindings[0].port = "green_2";
  east.bindings[0].color = "green";
  west.bindings[0].network = "green_1";
  west.bindings[0].port = "green_1";
  west.bindings[0].color = "green";
  return normalizeDraftSnapshot({
    scheme: sectionNode.scheme,
    scenario: sectionNode.scenario,
    active: "s1",
    tree: next.tree,
    book: sectionNode.book,
  });
}

export function pub07OwnerWithoutSavedRecord() {
  return pub06GlobalOwnerBaseline();
}

export function pub07OwnerWithSavedRecord(snapshot) {
  const saved = structuredClone(snapshot);
  const dispatch = findNode(saved.tree, "s1");
  assert.ok(dispatch);
  dispatch.networks = [{ name: "green_1", color: "green", ownerSectionId: "s1" }];
  return normalizeDraftSnapshot({
    scheme: saved.scheme,
    scenario: saved.scenario,
    active: saved.active,
    tree: saved.tree,
    book: saved.book,
  });
}

export function pub07RenameDepotBlock(snapshot) {
  const next = structuredClone(snapshot);
  const depot = findNode(next.tree, "s2");
  assert.ok(depot);
  depot.scheme = depot.scheme.replace("depot", "yard");
  return normalizeDraftSnapshot({
    scheme: depot.scheme,
    scenario: depot.scenario,
    active: next.active,
    tree: next.tree,
  });
}

function lampReader(name = "reader") {
  return `lamp ${name} = new Lamp({
  green_input: green_1,
  use_colors: false,
  condition: {
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
    operation: Lamp.Operation.GT,
    right_operand: { constant: 0 }
  }
})`;
}

/** CUT-04 / PUB-01: +12, +3, −5 на green_1, читатель, две секции, red_1 и именованное событие. */
export function pub01ArithmeticBaseline() {
  const alphaScheme = `${constant("src12", "green_1", 12)}
${constant("src3", "green_1", 3)}
${constant("trace", "red_1", 1)}
${lampReader("reader")}
${eventText("tally")}`;
  return project(
    [
      section({ id: "s1", type: "section", name: "Alpha", scheme: alphaScheme }),
      section({ id: "s2", type: "global-section", name: "Beta", scheme: constant("src5", "green_1", -5) }),
    ],
    "s1",
  );
}

export function pub01WithoutHighSource(snapshot) {
  const next = structuredClone(snapshot);
  const alpha = findNode(next.tree, "s1");
  assert.ok(alpha);
  alpha.scheme = alpha.scheme.replace(/constant src12 = new Constant\(\{[\s\S]*?\}\)\n?/, "");
  return normalizeDraftSnapshot({
    scheme: alpha.scheme,
    scenario: alpha.scenario,
    active: next.active,
    tree: next.tree,
  });
}

/** PUB-02: нулевая сумма +1/−1 (как signal-contributors zero draft). */
export function pub02ZeroSumBaseline() {
  return project(
    [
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
    ],
    "s1",
  );
}

/** Сеть без источников на green_1 — только читатель. */
export function pub02EmptyNetworkBaseline() {
  return project(
    [
      section({
        id: "s1",
        type: "global-section",
        name: "Idle",
        scheme: lampReader("gauge"),
      }),
    ],
    "s1",
  );
}

export function pub02OverflowBaseline() {
  return project(
    [
      section({
        id: "s1",
        type: "global-section",
        name: "Edge",
        scheme: `constant left = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 2147483647 }]
})
constant right = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})`,
      }),
    ],
    "s1",
  );
}

const FEED_PUB02 = `export class Feed extends EventCombinator {
  init() {
    Network.red_2.set(Signal.Signals.signal_A, 5);
  }
  main() {
    Network.red_2.set(Signal.Signals.signal_A, -1);
  }
}`;

const ROUTER_PUB02 = `export class Router extends EventCombinator {
  init() {
    Network.green_1.set(Signal.Signals.signal_C, 4);
    Network.green_4.set(Signal.Signals.signal_C, 9);
  }
  main() {}
}`;

function pub02Binding(id, port, network, color = "green") {
  return {
    id,
    direction: "out",
    port,
    networkId: `seen-${id}`,
    network,
    color,
  };
}

function pub02Book(name, source, bindings, seen = []) {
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

/** История тика: дерево как в signal-contributors.test (stations). */
export function pub02HistoryBaseline() {
  const northScheme = `constant ready_north = new Constant({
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
  const southScheme = `event feed = new EventCombinator({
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
  const deskScheme = `event router = new EventCombinator({
  state: {}
})`;
  return project(
    [
      {
        id: "f1",
        type: "folder",
        name: "Станции",
        children: [
          section({ id: "s1", type: "section", name: "North", scheme: northScheme }),
          section({
            id: "s2",
            type: "section",
            name: "South",
            scheme: southScheme,
            book: pub02Book("feed", FEED_PUB02, [pub02Binding("b1", "red_2", "red_2", "red")], [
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
            scheme: deskScheme,
            book: pub02Book("router", ROUTER_PUB02, [
              pub02Binding("b1", "north_out", "green_1"),
              pub02Binding("b2", "south_out", "green_4"),
            ], [
              { id: "seen-b1", name: "green_1", color: "green" },
              { id: "seen-b2", name: "green_4", color: "green" },
            ]),
          }),
        ],
      },
    ],
    "s1",
  );
}

const PUB08_Burst = `export class Burst extends EventCombinator {
  init() {
    Network.green_1.set(Signal.Signals.signal_A, 2);
    Network.green_1.pulse(Signal.Signals.signal_A, 3, 1);
  }
  main() {}
}`;

/** PUB-08: 1000 канонических сетей (red_1…red_999 + green_1000 с драйвером). */
export function pub08ThousandSchemeLines(driverValue = 1) {
  const lines = [];
  for (let i = 1; i <= 999; i += 1) {
    lines.push(constant(`c${i}`, `red_${i}`, 1));
  }
  lines.push(constant("driver", "green_1000", driverValue));
  return lines;
}

export function pub08ThousandSnapshot(driverValue = 1) {
  return project(
    [
      section({
        id: "s1",
        type: "global-section",
        name: "Scale",
        scheme: pub08ThousandSchemeLines(driverValue).join("\n"),
      }),
    ],
    "s1",
  );
}

export function pub08ThousandAfterChannelChange(snapshot) {
  const next = structuredClone(snapshot);
  const scale = findNode(next.tree, "s1");
  assert.ok(scale);
  scale.scheme = scale.scheme.replace(
    /constant driver = new Constant\(\{[\s\S]*?constant: 1 \}\]/,
    `constant driver = new Constant({
  enabled: true,
  green_output: green_1000,
  signals: [{ signal: Signal.Signals.signal_A, constant: 7 }]
})`,
  );
  return normalizeDraftSnapshot({
    scheme: scale.scheme,
    scenario: scale.scenario,
    active: next.active,
    tree: next.tree,
  });
}

export function pub08ThousandConfigText(driverValue = 1) {
  return pub08ThousandSchemeLines(driverValue).join("\n");
}

/** PUB-08.03: +1/−1 с нулевой суммой (база) и вариант +2/−2. */
export function pub08EqualSumBaseline() {
  return pub02ZeroSumBaseline();
}

export function pub08EqualSumVariant(snapshot) {
  const next = structuredClone(snapshot);
  const test1 = findNode(next.tree, "s1");
  const test2 = findNode(next.tree, "s2");
  assert.ok(test1 && test2);
  test1.scheme = test1.scheme.replace("constant: 1 }", "constant: 2 }");
  test2.scheme = test2.scheme.replace("constant: -1 }", "constant: -2 }");
  return normalizeDraftSnapshot({
    scheme: test1.scheme,
    scenario: test1.scenario,
    active: next.active,
    tree: next.tree,
  });
}

export function pub08PulseSnapshot() {
  return project(
    [
      section({
        id: "s1",
        type: "global-section",
        name: "Pulse",
        scheme: `event burst = new EventCombinator({
  state: {}
})`,
        book: pub02Book("burst", PUB08_Burst, [pub02Binding("b1", "kept", "green_1")], [
          { id: "seen-b1", name: "green_1", color: "green" },
        ]),
      }),
    ],
    "s1",
  );
}