import assert from "node:assert/strict";
import test from "node:test";
import {
  ConfigError,
  DEFAULT_SECTION_NAME,
  Signal,
  addProjectSection,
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
  focusDraftSection,
  moveDraftNode,
  normalizeDraftSnapshot,
  renameDraftNode,
  retypeDraftSection,
} from "../../../src/project-sections.js";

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
      config: { run: { every_tick: true, input_changed: false }, state: { started: false } },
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
  tree = renameTreeNode(tree, "s1", "Северная");
  const south = addProjectSection(tree, {
    type: "global-section",
    name: "Южная",
    parentId: inner.id,
    ...southSection(),
  });
  tree = retypeTreeNode(south.tree, south.id, "section");
  tree = retypeTreeNode(tree, south.id, "global-section");
  tree = renameTreeNode(tree, south.id, "Южный контур");
  const draft = draftProject(loaded.document, (project) => { project.tree = tree; });
  const again = readProject(JSON.stringify(readProject(draft).document));
  const north = findTreeNode(again.document.tree, "s1");
  const savedSouth = findTreeNode(again.document.tree, south.id);
  const folder = findTreeNode(again.document.tree, inner.id);
  assert.equal(north.name, "Северная");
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
        { id: "s1", type: "section", name: "Северная", primary: true },
        { id: "s1", type: "global-section", name: "Копия", networks: [], groups: [], devices: [] },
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
    name: "Северная",
    parentId,
    scheme: "north-code",
    scenario: scenario("export class North {}"),
    book: northBook,
  });
  snap = renameDraftNode(snap, "s1", "Основная");
  const created = nodeByName(snap.tree, "Северная");
  snap = retypeDraftSection(snap, created.id, "global-section");
  snap = addDraftSection(snap, {
    type: "global-section",
    name: "Южная",
    parentId,
    scheme: "south-code",
    scenario: scenario("export class South {}"),
    book: southBook,
  });
  const south = nodeByName(snap.tree, "Южная");
  snap = focusDraftSection(snap, south.id);
  const file = encodeDraftFile(snap);
  const decoded = decodeDraftFile(file);
  assert.equal(decoded.ok, true);
  assert.equal(JSON.parse(file).format, DRAFT_FILE_FORMAT);
  assert.equal(decoded.snapshot.active, south.id);
  assert.equal(decoded.snapshot.scheme, "south-code");
  assert.equal(nodeByName(decoded.snapshot.tree, "Южная").type, "global-section");
  assert.equal(nodeByName(decoded.snapshot.tree, "Южная").book.blocks[0].id, "d7");
  assert.equal(nodeByName(decoded.snapshot.tree, "Южная").book.blocks[0].bindings[0].port, "green_1");
  assert.equal(nodeByName(decoded.snapshot.tree, "Северная").scheme, "north-code");
  assert.equal(nodeByName(decoded.snapshot.tree, "Северная").id, created.id);
  assert.equal(nodeByName(decoded.snapshot.tree, "Северная").book.blocks[0].source, "export class North {}");
  assert.equal(nodeByName(decoded.snapshot.tree, "Северная").book.blocks[0].bindings[0].port, "red_4");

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
  assert.equal(nodeByName(opened.tree, "Северная").scheme, "north-code");
  assert.equal(opened.book.blocks[0].source, "export class South {}");
  assert.throws(
    () => moveDraftNode(opened, nodeByName(opened.tree, "Станции").id, nodeByName(opened.tree, "Грузовые").id),
    (error) => error instanceof ConfigError && error.code === "invalid-move",
  );
});
