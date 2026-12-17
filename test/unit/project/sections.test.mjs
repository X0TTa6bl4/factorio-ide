import assert from "node:assert/strict";
import test from "node:test";
import {
  ConfigError,
  DEFAULT_SECTION_NAME,
  Signal,
  addProjectSection,
  CONFIGURATION_EXAMPLE,
  createProjectSession,
  draftProject,
  exampleProject,
  findTreeNode,
  moveTreeNode,
  openProfile,
  projectSectionBody,
  readProject,
  renameTreeNode,
  retypeTreeNode,
} from "../../../src/index.js";
import {
  DRAFT_FILE_FORMAT,
  createDraftSession,
  decodeDraftFile,
  encodeDraftFile,
} from "../../../src/draft-store.js";
import {
  addDraftFolder,
  addDraftSection,
  addProjectFolder,
  duplicateDraftSection,
  focusDraftSection,
  moveDraftNode,
  normalizeDraftSnapshot,
  removeDraftNode,
  renameDraftNode,
  retypeDraftSection,
  sectionNameProblem,
} from "../../../src/project-sections.js";
import { resolveBlockAddress, sectionPath } from "../../../src/section-compile.js";

const signal = { kind: "signal", type: "virtual", name: "signal-A", quality: "normal" };

function scenario(source = "export class Arrival {}") {
  return {
    source,
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function bookFor(source, port = "red_1") {
  return {
    migrated: true,
    selected: "d7",
    pending: null,
    legacy: null,
    blocks: [{
      id: "d7",
      name: "clock",
      source,
      stateEdit: null,
      bindings: [{
        id: "b1",
        direction: "out",
        port,
        networkId: "n1",
        network: port,
        color: port.startsWith("green") ? "green" : "red",
      }],
    }],
    nextBinding: 2,
    seenNetworks: [{ id: "n1", name: port, color: port.startsWith("green") ? "green" : "red" }],
    choice: null,
  };
}

function nodeByName(nodes, name) {
  for (const node of nodes) {
    if (node.name === name) return node;
    if (node.children) {
      const nested = nodeByName(node.children, name);
      if (nested) return nested;
    }
  }
  return null;
}

function storageProject() {
  const profile = openProfile("base");
  return {
    format: "f-logic-project",
    version: 1,
    name: "Склад",
    profile: "base",
    gameVersion: profile.gameVersion,
    seed: 1,
    world: null,
    networks: [{ id: "n1", name: "red_bus", color: "red" }],
    groups: [],
    devices: [
      {
        id: "d1",
        name: "chest",
        kind: "storage",
        ports: { red_input: null, green_input: null, red_output: "n1", green_output: null },
        config: { enabled: true, mode: "read", contents: [{ signal, constant: 4 }] },
        source: null,
        receiver: null,
      },
      {
        id: "d2",
        name: "bulb",
        kind: "lamp",
        ports: { red_input: "n1", green_input: null, red_output: null, green_output: null },
        config: {
          use_colors: false,
          condition: {
            left_operand: { red: true, green: false, signal },
            operation: { kind: "operation", owner: "lamp", name: "GT" },
            right_operand: { constant: 0 },
          },
        },
        source: null,
        receiver: null,
      },
    ],
    scenarioState: null,
  };
}

function southSection() {
  return {
    networks: [{ id: "n1", name: "green_1", color: "green" }],
    groups: [],
    devices: [{
      id: "d7",
      name: "clock",
      kind: "event",
      ports: { red_input: null, green_input: null, red_output: null, green_output: "n1" },
      config: { state: { started: false } },
      source: "export class South {}",
      receiver: null,
      bindings: [{ id: "b1", direction: "out", port: "green_1", network: "n1", color: "green" }],
    }],
  };
}

async function trace(input) {
  const loaded = readProject(input);
  const simulation = await loaded.circuit.createSimulation();
  const network = loaded.circuit.network("red_bus");
  const bulb = loaded.circuit.devices.find((item) => loaded.circuit.deviceId(item) === "d2");
  const before = simulation.read(network, Signal.Signals.signal_A);
  const litBefore = simulation.device(bulb).state.lit;
  await simulation.step();
  return {
    before,
    after: simulation.read(network, Signal.Signals.signal_A),
    litBefore,
    litAfter: simulation.device(bulb).state.lit,
  };
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

function draftSession(local) {
  return createDraftSession({
    local,
    session: memoryStorage(),
    pathname: "/pages/configure/",
    slot: "workbench",
    pristineScenario: () => scenario(),
    schedule(fn) {
      fn();
      return 1;
    },
    cancel() {},
  });
}

test("старая схема открывается одним разделом и даёт прежний прогон", async () => {
  const legacy = storageProject();
  const direct = await trace(legacy);
  const loaded = readProject(legacy);
  const section = findTreeNode(loaded.document.tree, "s1");
  assert.equal(section.name, DEFAULT_SECTION_NAME);
  assert.equal(section.type, "section");
  assert.equal(section.primary, true);
  assert.equal(projectSectionBody(loaded.document, "s1").devices.map((item) => item.id).join(","), "d1,d2");
  const again = await trace(JSON.parse(JSON.stringify(loaded.document)));
  assert.deepEqual(again, direct);

  const session = createProjectSession(exampleProject());
  const source = session.document.devices.find((item) => item.id === "d7").source;
  assert.equal(findTreeNode(session.document.tree, "s1").name, DEFAULT_SECTION_NAME);
  assert.throws(
    () => session.replace(draftProject(session.document, (project) => { project.version = 2; })),
    (error) => error instanceof ConfigError && error.code === "unsupported-version",
  );
  assert.equal(session.document.devices.find((item) => item.id === "d7").source, source);
  assert.equal(session.circuit.networks.find((item) => item.id === "n1").name, "red_loop");
});

test("два раздела, вложенная папка и смена типа сохраняют код и привязки", () => {
  const loaded = readProject(exampleProject());
  const clock = loaded.document.devices.find((item) => item.id === "d7");
  const adder = loaded.document.devices.find((item) => item.id === "d3");
  let tree = loaded.document.tree;
  const outer = addProjectFolder(tree, { name: "Станции" });
  tree = outer.tree;
  const inner = addProjectFolder(tree, { name: "Грузовые", parentId: outer.id });
  tree = inner.tree;
  tree = moveTreeNode(tree, "s1", inner.id);
  tree = renameTreeNode(tree, "s1", "North");
  const south = addProjectSection(tree, {
    type: "global-section",
    name: "South",
    parentId: inner.id,
    ...southSection(),
  });
  tree = retypeTreeNode(south.tree, south.id, "section");
  tree = retypeTreeNode(tree, south.id, "global-section");
  tree = renameTreeNode(tree, south.id, "SouthLoop");
  const draft = draftProject(loaded.document, (project) => { project.tree = tree; });
  const again = readProject(JSON.stringify(readProject(draft).document));
  const north = findTreeNode(again.document.tree, "s1");
  const savedSouth = findTreeNode(again.document.tree, south.id);
  const folder = findTreeNode(again.document.tree, inner.id);
  assert.equal(north.name, "North");
  assert.equal(north.type, "section");
  assert.equal(north.id, "s1");
  assert.deepEqual(folder.children.map((item) => item.id), ["s1", south.id]);
  assert.equal(again.document.devices.find((item) => item.id === "d7").source, clock.source);
  assert.deepEqual(again.document.devices.find((item) => item.id === "d3").ports, adder.ports);
  assert.equal(savedSouth.type, "global-section");
  assert.equal(savedSouth.id, south.id);
  assert.equal(savedSouth.devices[0].source, "export class South {}");
  assert.equal(savedSouth.devices[0].bindings[0].port, "green_1");
  assert.equal(savedSouth.devices[0].ports.green_output, "n1");
  assert.throws(
    () => moveTreeNode(again.document.tree, outer.id, inner.id),
    (error) => error instanceof ConfigError && error.code === "invalid-move",
  );
  assert.throws(
    () => readProject(draftProject(again.document, (project) => {
      project.tree = [
        { id: "s1", type: "section", name: "North", primary: true },
        { id: "s1", type: "global-section", name: "Copy", networks: [], groups: [], devices: [] },
      ];
    })),
    (error) => error.code === "duplicate-id",
  );
});

test("черновик хранит оба типа, активный раздел и старые привязки", () => {
  const northBook = bookFor("export class North {}", "red_4");
  const southBook = bookFor("export class South {}", "green_1");
  let snap = normalizeDraftSnapshot({ scheme: "north-code", scenario: scenario("legacy"), book: northBook });
  assert.equal(snap.tree[0].name, DEFAULT_SECTION_NAME);
  assert.equal(snap.tree[0].book.blocks[0].source, "export class North {}");
  const stations = addDraftFolder(snap, { name: "Станции" });
  const nested = addDraftFolder(stations, { name: "Грузовые", parentId: nodeByName(stations.tree, "Станции").id });
  const parentId = nodeByName(nested.tree, "Грузовые").id;
  snap = addDraftSection(nested, {
    type: "section",
    name: "North",
    parentId,
    scheme: "north-code",
    scenario: scenario("export class North {}"),
    book: northBook,
  });
  snap = renameDraftNode(snap, "s1", "Primary");
  const created = nodeByName(snap.tree, "North");
  snap = retypeDraftSection(snap, created.id, "global-section");
  snap = addDraftSection(snap, {
    type: "global-section",
    name: "South",
    parentId,
    scheme: "south-code",
    scenario: scenario("export class South {}"),
    book: southBook,
  });
  const south = nodeByName(snap.tree, "South");
  snap = focusDraftSection(snap, south.id);
  const file = encodeDraftFile(snap);
  const decoded = decodeDraftFile(file);
  assert.equal(decoded.ok, true);
  assert.equal(JSON.parse(file).format, DRAFT_FILE_FORMAT);
  assert.equal(decoded.snapshot.active, south.id);
  assert.equal(decoded.snapshot.scheme, "south-code");
  assert.equal(nodeByName(decoded.snapshot.tree, "South").type, "global-section");
  assert.equal(nodeByName(decoded.snapshot.tree, "South").book.blocks[0].id, "d7");
  assert.equal(nodeByName(decoded.snapshot.tree, "South").book.blocks[0].bindings[0].port, "green_1");
  assert.equal(nodeByName(decoded.snapshot.tree, "North").scheme, "north-code");
  assert.equal(nodeByName(decoded.snapshot.tree, "North").id, created.id);
  assert.equal(nodeByName(decoded.snapshot.tree, "North").book.blocks[0].source, "export class North {}");
  assert.equal(nodeByName(decoded.snapshot.tree, "North").book.blocks[0].bindings[0].port, "red_4");

  const old = JSON.stringify({
    format: DRAFT_FILE_FORMAT,
    version: 1,
    scheme: "legacy-scheme",
    scenario: scenario("export class Legacy {}"),
    book: northBook,
  });
  const restored = decodeDraftFile(old);
  assert.equal(restored.snapshot.tree[0].name, DEFAULT_SECTION_NAME);
  assert.equal(restored.snapshot.tree[0].type, "section");
  assert.equal(restored.snapshot.scheme, "legacy-scheme");
  assert.equal(restored.snapshot.book.blocks[0].bindings[0].networkId, "n1");

  const local = memoryStorage();
  const first = draftSession(local);
  first.load();
  assert.equal(first.writeNow(decoded.snapshot).ok, true);
  const second = draftSession(local);
  const opened = second.load();
  assert.equal(opened.active, south.id);
  assert.equal(opened.scheme, "south-code");
  assert.equal(nodeByName(opened.tree, "North").scheme, "north-code");
  assert.equal(opened.book.blocks[0].source, "export class South {}");
  assert.throws(
    () => moveDraftNode(opened, nodeByName(opened.tree, "Станции").id, nodeByName(opened.tree, "Грузовые").id),
    (error) => error instanceof ConfigError && error.code === "invalid-move",
  );
});

test("удаление защищает последний раздел и непустую папку и выбирает ближайший", () => {
  let snap = normalizeDraftSnapshot({ scheme: "main", scenario: scenario("main") });
  assert.throws(
    () => removeDraftNode(snap, "s1"),
    (error) => error instanceof ConfigError && error.code === "last-section",
  );
  assert.equal(snap.tree.length, 1);
  assert.equal(snap.active, "s1");

  const stations = addDraftFolder(snap, { name: "Станции" });
  const folderId = nodeByName(stations.tree, "Станции").id;
  snap = addDraftSection(stations, {
    type: "section",
    name: "North",
    parentId: folderId,
    scheme: "north",
    scenario: scenario("north"),
  });
  const northId = nodeByName(snap.tree, "North").id;
  snap = addDraftSection(snap, {
    type: "section",
    name: "South",
    parentId: folderId,
    scheme: "south",
    scenario: scenario("south"),
  });
  const southId = nodeByName(snap.tree, "South").id;
  snap = addDraftSection(snap, {
    type: "global-section",
    name: "Tail",
    scheme: "tail",
    scenario: scenario("tail"),
  });
  const tailId = nodeByName(snap.tree, "Tail").id;

  assert.throws(
    () => removeDraftNode(snap, folderId),
    (error) => error instanceof ConfigError && error.code === "folder-not-empty",
  );
  assert.equal(nodeByName(snap.tree, "Станции").children.map((item) => item.name).join(","), "North,South");

  const withoutNorth = removeDraftNode(snap, northId);
  assert.equal(withoutNorth.active, "s1");
  assert.equal(withoutNorth.scheme, "main");
  assert.equal(nodeByName(withoutNorth.tree, "North"), null);
  assert.equal(nodeByName(withoutNorth.tree, "South").scheme, "south");
  assert.equal(nodeByName(snap.tree, "North").scheme, "north");

  const afterMain = removeDraftNode(snap, "s1");
  assert.equal(afterMain.active, northId);
  assert.equal(afterMain.scheme, "north");

  const afterNorth = removeDraftNode(focusDraftSection(snap, northId), northId);
  assert.equal(afterNorth.active, southId);
  assert.equal(afterNorth.scheme, "south");

  const afterSouth = removeDraftNode(focusDraftSection(snap, southId), southId);
  assert.equal(afterSouth.active, tailId);
  assert.equal(afterSouth.scheme, "tail");

  const afterTail = removeDraftNode(focusDraftSection(snap, tailId), tailId);
  assert.equal(afterTail.active, southId);
  assert.equal(afterTail.scheme, "south");

  const dirty = { ...focusDraftSection(snap, northId), scheme: "north-dirty" };
  const kept = removeDraftNode(dirty, southId);
  assert.equal(kept.active, northId);
  assert.equal(kept.scheme, "north-dirty");
  assert.equal(nodeByName(kept.tree, "North").scheme, "north-dirty");
  assert.equal(nodeByName(kept.tree, "South"), null);
  assert.equal(nodeByName(snap.tree, "South").scheme, "south");

  const empty = addDraftFolder(snap, { name: "Пустая" });
  const emptyId = nodeByName(empty.tree, "Пустая").id;
  const cleared = removeDraftNode(empty, emptyId);
  assert.equal(nodeByName(cleared.tree, "Пустая"), null);
  assert.equal(cleared.active, empty.active);
  assert.equal(cleared.scheme, empty.scheme);
  assert.equal(nodeByName(empty.tree, "Пустая").id, emptyId);

  assert.throws(
    () => removeDraftNode(snap, "s99"),
    (error) => error instanceof ConfigError && error.code === "missing-node",
  );
});

test("копия раздела повторяет схему и сценарий и встаёт следом под оригиналом", () => {
  const snap = addDraftSection(normalizeDraftSnapshot({ scheme: CONFIGURATION_EXAMPLE, scenario: scenario("") }), {
    name: "North",
    type: "section",
    scheme: "alpha",
    scenario: scenario("Block { main() {} }"),
    networks: [{ name: "green_ready", color: "green" }],
  });
  const source = nodeByName(snap.tree, "North");
  const copy = duplicateDraftSection(snap, source.id, "South");
  assert.notEqual(copy.active, source.id);
  const copyNode = findTreeNode(copy.tree, copy.active);
  assert.equal(copyNode.name, "South");
  assert.equal(copyNode.scheme, "alpha");
  assert.equal(copyNode.scenario.source, "Block { main() {} }");
  assert.deepEqual(copyNode.networks, [{ name: "green_ready", color: "green" }]);
  const names = [];
  const walk = (nodes) => {
    for (const node of nodes ?? []) {
      if (node.type === "section" || node.type === "global-section") names.push(node.name);
      walk(node.children);
    }
  };
  walk(copy.tree);
  assert.deepEqual(names, ["Main", "North", "South"]);
  assert.throws(
    () => duplicateDraftSection(snap, source.id, "North"),
    (error) => error instanceof ConfigError && error.code === "duplicate-name",
  );
});

test("новый проект держит таймер в основной схеме, новый раздел пуст, сохранённый исходник остаётся", () => {
  const fresh = normalizeDraftSnapshot({ scheme: CONFIGURATION_EXAMPLE, scenario: scenario("") });
  assert.equal(fresh.tree[0].name, DEFAULT_SECTION_NAME);
  assert.match(fresh.scheme, /Signal\.Signals\.signal_clock/);
  const added = addDraftSection(fresh, { name: "Workshop", type: "section" });
  assert.match(findTreeNode(added.tree, added.active).scheme, /signal_clock/);
  const extra = added.tree.find((node) => node.name === "Workshop");
  assert.equal(extra.scheme, "");
  const saved = normalizeDraftSnapshot({
    scheme: "Constant({ enabled: true, signals: [] })",
    scenario: scenario(""),
  });
  assert.equal(saved.scheme.includes("signal_clock"), false);
  assert.equal(saved.tree[0].name, DEFAULT_SECTION_NAME);
});

test("имя раздела уникально в PascalCase и адрес не зависит от папки", () => {
  const loaded = readProject(exampleProject());
  let tree = loaded.document.tree;
  assert.equal(findTreeNode(tree, "s1").name, "Main");
  assert.equal(sectionNameProblem("NorthStation", tree), null);
  assert.equal(sectionNameProblem("Test1", tree), null);
  assert.equal(sectionNameProblem("north station", tree)?.code, "invalid-name");
  assert.equal(sectionNameProblem("Северная", tree)?.code, "invalid-name");
  assert.match(sectionNameProblem("1Station", tree)?.message ?? "", /PascalCase/);

  tree = renameTreeNode(tree, "s1", "NorthStation");
  const folder = addProjectFolder(tree, { name: "Станции" });
  tree = folder.tree;
  tree = moveTreeNode(tree, "s1", folder.id);
  assert.equal(findTreeNode(tree, "s1").name, "NorthStation");
  assert.match(sectionPath(tree, "s1"), /Станции/);
  assert.doesNotMatch(sectionPath(tree, "s1"), /^NorthStation$/);

  const south = addProjectSection(tree, {
    type: "global-section",
    name: "South",
    parentId: null,
    networks: [],
    groups: [],
    devices: [],
  });
  tree = moveTreeNode(south.tree, south.id, folder.id);
  assert.throws(
    () => addProjectSection(tree, {
      type: "section",
      name: "NorthStation",
      networks: [],
      groups: [],
      devices: [],
    }),
    (error) => error instanceof ConfigError && error.code === "duplicate-name" && /NorthStation/.test(error.message),
  );
  assert.equal(renameTreeNode(tree, "s1", "NorthStation").length > 0, true);
  assert.throws(
    () => renameTreeNode(tree, south.id, "NorthStation"),
    (error) => error.code === "duplicate-name",
  );

  const snapshot = { tree, active: south.id, scheme: "", scenario: scenario() };
  const before = resolveBlockAddress(snapshot, "NorthStation.Arrivals");
  assert.deepEqual(before, { sectionId: "s1", sectionName: "NorthStation", blockName: "Arrivals" });
  const moved = moveTreeNode(tree, "s1", null);
  const afterMove = resolveBlockAddress({ ...snapshot, tree: moved, active: "s1" }, "NorthStation.Arrivals");
  assert.deepEqual(afterMove, before);
  assert.equal(findTreeNode(moved, "s1").name, "NorthStation");
  assert.equal(resolveBlockAddress(snapshot, "Missing.Arrivals"), null);
  assert.equal(resolveBlockAddress(snapshot, "NorthStation.arrivals"), null);

  const bad = draftProject(loaded.document, (project) => {
    project.tree = [
      { id: "s1", type: "section", name: "north station", primary: true },
    ];
  });
  assert.throws(
    () => readProject(bad),
    (error) => error.code === "invalid-name" && /north station/.test(error.message) && /PascalCase/.test(error.message),
  );
  const clash = draftProject(loaded.document, (project) => {
    project.tree = [
      { id: "s1", type: "section", name: "NorthStation", primary: true },
      { id: "s2", type: "global-section", name: "NorthStation", networks: [], groups: [], devices: [] },
    ];
  });
  assert.throws(
    () => readProject(clash),
    (error) => error.code === "duplicate-name" && error.message === "Раздел NorthStation уже есть в проекте.",
  );

  const duplicated = decodeDraftFile(JSON.stringify({
    format: DRAFT_FILE_FORMAT,
    version: 1,
    scheme: "kept",
    scenario: scenario(),
    active: "s1",
    tree: [
      { id: "s1", type: "section", name: "Workshop", scheme: "kept", scenario: scenario() },
      { id: "s2", type: "section", name: "Workshop", scheme: "", scenario: scenario() },
    ],
  }));
  assert.equal(duplicated.ok, false);
  assert.equal(duplicated.code, "duplicate-name");
  assert.equal(duplicated.message, "Раздел Workshop уже есть в проекте.");
  const decoded = decodeDraftFile(JSON.stringify({
    format: DRAFT_FILE_FORMAT,
    version: 1,
    scheme: "kept",
    scenario: scenario(),
    active: "s2",
    tree: [
      { id: "s1", type: "section", name: "NorthStation", scheme: "kept", scenario: scenario() },
      { id: "s2", type: "global-section", name: "north station", scheme: "", scenario: scenario() },
    ],
  }));
  assert.equal(decoded.ok, false);
  assert.equal(decoded.code, "invalid-name");
  assert.match(decoded.message, /north station/);
  assert.match(decoded.message, /PascalCase/);
});

test("ownerSectionId глобальной сети проходит нормализацию и черновик", () => {
  const scheme = "constant stub = new Constant({\n  enabled: true,\n  green_output: green_1,\n  signals: []\n})";
  const snapshot = normalizeDraftSnapshot({
    scheme,
    scenario: scenario("const link = Network.green_1;\n"),
    active: "s1",
    tree: [{
      id: "s1",
      type: "global-section",
      name: "Dispatch",
      scheme,
      scenario: scenario("const link = Network.green_1;\n"),
      networks: [{ name: "green_1", color: "green", ownerSectionId: "s1" }],
    }],
  });
  assert.ok(snapshot);
  assert.equal(findTreeNode(snapshot.tree, "s1").networks[0].ownerSectionId, "s1");
  const encoded = decodeDraftFile(encodeDraftFile(snapshot));
  assert.equal(encoded.ok, true);
  assert.equal(findTreeNode(encoded.snapshot.tree, "s1").networks[0].ownerSectionId, "s1");
});
