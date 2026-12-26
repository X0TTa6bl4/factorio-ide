import assert from "node:assert/strict";

/** Независимые ожидания PR-0003: не выводить из ответа продукта. */

export const DEMO_NAME_A = " Демо ";
export const DEMO_NAME_PROJECT_RENAME = " Проект ";
export const WAREHOUSE_NAME = " Склад ";
export const ARCHIVE_NAME = "Архив";

export const MAIN_CONFIGURATION = "North";
export const MAIN_EVENTS = "North.main(";

export const S9_TEXT_CONFIGURATION_A = "";
export const S9_TEXT_EVENTS_A = "";

export const S9_TEXT_CONFIGURATION_B = "Constant({";
export const S9_TEXT_EVENTS_B = "main(";

export const WEST_NAME = "West";

/** Порядок D в snapshot: обход дерева 0003 A/B, сначала configuration. */
export const DOCUMENT_PAIRS_BASE_A_R0 = [
  { sectionId: "s1", kind: "configuration" },
  { sectionId: "s1", kind: "events" },
  { sectionId: "s9", kind: "configuration" },
  { sectionId: "s9", kind: "events" },
  { sectionId: "s4", kind: "configuration" },
  { sectionId: "s4", kind: "events" },
];

/** После move(f2,null,0) в PR-14: корень [f2,s1,s4], обход s9,s1,s4. */
export const DOCUMENT_PAIRS_PR14_R3_B = [
  { sectionId: "s9", kind: "configuration", documentRevision: 1 },
  { sectionId: "s9", kind: "events", documentRevision: 1 },
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

/** PR-01 r2: s1,s9,s4,s10. */
export const DOCUMENT_PAIRS_PR01_R2 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 0 },
  { sectionId: "s9", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 0 },
];

/** PR-01 r3: f7 содержит s11,s10 — в обходе после s4 идут s11,s10. */
export const DOCUMENT_PAIRS_PR01_R3 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 0 },
  { sectionId: "s9", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
  { sectionId: "s11", kind: "configuration", documentRevision: 0 },
  { sectionId: "s11", kind: "events", documentRevision: 0 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 0 },
];

/** PR-02 r3: s1,s10,s9,s4; B-ревизии у s9, нули у s10. */
export const DOCUMENT_PAIRS_PR02_R3 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 1 },
  { sectionId: "s9", kind: "events", documentRevision: 1 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

export const DOCUMENT_PAIRS_PR02_R4 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 2 },
  { sectionId: "s9", kind: "events", documentRevision: 1 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

export const DOCUMENT_PAIRS_PR02_R5 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 1 },
  { sectionId: "s9", kind: "configuration", documentRevision: 2 },
  { sectionId: "s9", kind: "events", documentRevision: 1 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

/** PR-03 Mirror r1: s1,s9,s4,s10. */
/** PR-12 r3: копия в f2, обход s1,s9,s10,s4. */
export const DOCUMENT_PAIRS_PR12_R3 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 1 },
  { sectionId: "s9", kind: "events", documentRevision: 1 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

/** PR-03 f2 index 2 и Mirror: s1,s9,s10,s4. */
export const DOCUMENT_PAIRS_PR03_F2_INDEX_2 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 0 },
  { sectionId: "s9", kind: "events", documentRevision: 0 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

/** PR-03 f2 index 0 (section/copy): s1,s10,s9,s4. */
export const DOCUMENT_PAIRS_PR03_F2_INDEX_0 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 0 },
  { sectionId: "s9", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

/** Алиас Mirror r1 = index 2 в f2. */
export const DOCUMENT_PAIRS_PR03_MIRROR_R1 = DOCUMENT_PAIRS_PR03_F2_INDEX_2;

/** PR-07 раздел в конце корня: s1,s9,s4,s10. */
export const DOCUMENT_PAIRS_PR07_ROOT_S10 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 0 },
  { sectionId: "s9", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 0 },
];

const B_S9 = { configuration: 1, events: 1 };
const B_S1S4 = { configuration: 0, events: 0 };

/** PR-05 после move1: корень f2,s4,s1 → s9,s4,s1. */
export const DOCUMENT_PAIRS_PR05_MOVE1 = [
  { sectionId: "s9", kind: "configuration", documentRevision: B_S9.configuration },
  { sectionId: "s9", kind: "events", documentRevision: B_S9.events },
  { sectionId: "s4", kind: "configuration", documentRevision: B_S1S4.configuration },
  { sectionId: "s4", kind: "events", documentRevision: B_S1S4.events },
  { sectionId: "s1", kind: "configuration", documentRevision: B_S1S4.configuration },
  { sectionId: "s1", kind: "events", documentRevision: B_S1S4.events },
];

/** PR-05 после move2: s1,s9,s4 (база B). */
export const DOCUMENT_PAIRS_PR05_MOVE2 = [
  { sectionId: "s1", kind: "configuration", documentRevision: B_S1S4.configuration },
  { sectionId: "s1", kind: "events", documentRevision: B_S1S4.events },
  { sectionId: "s9", kind: "configuration", documentRevision: B_S9.configuration },
  { sectionId: "s9", kind: "events", documentRevision: B_S9.events },
  { sectionId: "s4", kind: "configuration", documentRevision: B_S1S4.configuration },
  { sectionId: "s4", kind: "events", documentRevision: B_S1S4.events },
];

/** PR-05 после move3: s1,s4,f2 → s1,s4,s9. */
export const DOCUMENT_PAIRS_PR05_MOVE3 = [
  { sectionId: "s1", kind: "configuration", documentRevision: B_S1S4.configuration },
  { sectionId: "s1", kind: "events", documentRevision: B_S1S4.events },
  { sectionId: "s4", kind: "configuration", documentRevision: B_S1S4.configuration },
  { sectionId: "s4", kind: "events", documentRevision: B_S1S4.events },
  { sectionId: "s9", kind: "configuration", documentRevision: B_S9.configuration },
  { sectionId: "s9", kind: "events", documentRevision: B_S9.events },
];

/** PR-05 после move4: s1,s9,s4. */
export const DOCUMENT_PAIRS_PR05_MOVE4 = DOCUMENT_PAIRS_PR05_MOVE2;

/** PR-12 r4 South: s1,s9,s11,s10,s4 на B-ревизиях s9. */
export const DOCUMENT_PAIRS_PR12_R4 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 1 },
  { sectionId: "s9", kind: "events", documentRevision: 1 },
  { sectionId: "s11", kind: "configuration", documentRevision: 0 },
  { sectionId: "s11", kind: "events", documentRevision: 0 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

export const F2_CHILDREN_PR12_R4 = ["s9", "f6", "s11", "s10"];

/** PR-04 после remove f6, до Sub: корень [s1,f2,s4,s10], f2 пустой; обход s1,s4,s10. */
export const DOCUMENT_PAIRS_PR04_AFTER_F6_REMOVE = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 0 },
];

/** PR-04 big-open A: корень [s1,f2,s4], f2 [s9007199254740992,f6]; обход s1,big,s4. */
export const DOCUMENT_PAIRS_PR04_BIG_OPEN = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s9007199254740992", kind: "configuration", documentRevision: 0 },
  { sectionId: "s9007199254740992", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

/** PR-04 после East в big-open: обход s1,big,s4,s9007199254740993. */
export const DOCUMENT_PAIRS_PR04_BIG_EAST = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s9007199254740992", kind: "configuration", documentRevision: 0 },
  { sectionId: "s9007199254740992", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
  { sectionId: "s9007199254740993", kind: "configuration", documentRevision: 0 },
  { sectionId: "s9007199254740993", kind: "events", documentRevision: 0 },
];

export const ROOT_CHILDREN_PR04_BIG_EAST = ["s1", "f2", "s4", "s9007199254740993"];
export const F2_CHILDREN_PR04_BIG = ["s9007199254740992", "f6"];

/** PR-09 после remove s9 на B: обход s1,s4; D s1=0, s4=0. */
export const DOCUMENT_PAIRS_PR09_AFTER_S9 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

/** PR-09 после remove f6: f2 пустая, обход s1,s4. */
export const DOCUMENT_PAIRS_PR09_AFTER_F6 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

/** PR-09 после remove f2: корень [s1,s4], обход s1,s4. */
export const DOCUMENT_PAIRS_PR09_AFTER_F2 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

/** PR-09 после remove s4: остаётся только Main. */
export const DOCUMENT_PAIRS_PR09_AFTER_S4 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
];

/** PR-14 после open(snapshot r3): обход s9,s1,s4; все D=0. */
export const DOCUMENT_PAIRS_PR14_OPEN_R0 = [
  { sectionId: "s9", kind: "configuration", documentRevision: 0 },
  { sectionId: "s9", kind: "events", documentRevision: 0 },
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

export const ROOT_CHILDREN_PR14_R3 = ["f2", "s1", "s4"];

/** PR-14 orderBroken: корень [s4,f2,s1]; обход s4,s9,s1. */
export const DOCUMENT_PAIRS_PR14_ORDER_BROKEN = [
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 0 },
  { sectionId: "s9", kind: "events", documentRevision: 0 },
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
];

/** PR-04 после Sub в f2: s1,s4,s10. */
export const DOCUMENT_PAIRS_PR04_AFTER_SUB = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 0 },
];

/** PR-03 index 0 и 2 в f2. */
export const F2_CHILDREN_AFTER_PLACE_INDEX_0 = {
  createFolder: ["f7", "s9", "f6"],
  createSection: ["s10", "s9", "f6"],
  copySection: ["s10", "s9", "f6"],
};
export const F2_CHILDREN_AFTER_PLACE_INDEX_2 = {
  createFolder: ["s9", "f6", "f7"],
  createSection: ["s9", "f6", "s10"],
  copySection: ["s9", "f6", "s10"],
};

export const ROOT_CHILDREN_A = ["s1", "f2", "s4"];
export const F2_CHILDREN_A = ["s9", "f6"];

export function revisionsFromPairs(pairs, revisionByKey) {
  return pairs.map(({ sectionId, kind }) => ({
    sectionId,
    kind,
    documentRevision: revisionByKey[`${sectionId}:${kind}`] ?? 0,
  }));
}

export function documentRevisionsA(r = 0) {
  const map = {
    "s9:configuration": 0,
    "s9:events": 0,
    "s1:configuration": 0,
    "s1:events": 0,
    "s4:configuration": 0,
    "s4:events": 0,
  };
  return revisionsFromPairs(DOCUMENT_PAIRS_BASE_A_R0, map);
}

export function documentRevisionsB(r = 2) {
  const map = {
    "s9:configuration": 1,
    "s9:events": 1,
    "s1:configuration": 0,
    "s1:events": 0,
    "s4:configuration": 0,
    "s4:events": 0,
  };
  return revisionsFromPairs(DOCUMENT_PAIRS_BASE_A_R0, map);
}

export function independentReadTextsBaseA() {
  return {
    s1: {
      configuration: { text: MAIN_CONFIGURATION, revision: 0 },
      events: { text: MAIN_EVENTS, revision: 0 },
    },
    s9: {
      configuration: { text: S9_TEXT_CONFIGURATION_A, revision: 0 },
      events: { text: S9_TEXT_EVENTS_A, revision: 0 },
    },
    s4: {
      configuration: { text: "", revision: 0 },
      events: { text: "", revision: 0 },
    },
  };
}

export function independentReadTextsBaseB() {
  return {
    s1: {
      configuration: { text: MAIN_CONFIGURATION, revision: 0 },
      events: { text: MAIN_EVENTS, revision: 0 },
    },
    s9: {
      configuration: { text: S9_TEXT_CONFIGURATION_B, revision: 1 },
      events: { text: S9_TEXT_EVENTS_B, revision: 1 },
    },
    s4: {
      configuration: { text: "", revision: 0 },
      events: { text: "", revision: 0 },
    },
  };
}

export function buildTreeBaseA() {
  return [
    {
      id: "s1",
      type: "section",
      name: "Main",
      scope: "local",
      configuration: MAIN_CONFIGURATION,
      events: MAIN_EVENTS,
    },
    {
      id: "f2",
      type: "folder",
      name: WAREHOUSE_NAME,
      children: [
        {
          id: "s9",
          type: "section",
          name: "North",
          scope: "global",
          configuration: S9_TEXT_CONFIGURATION_A,
          events: S9_TEXT_EVENTS_A,
        },
        {
          id: "f6",
          type: "folder",
          name: ARCHIVE_NAME,
          children: [],
        },
      ],
    },
    {
      id: "s4",
      type: "section",
      name: WEST_NAME,
      scope: "local",
      configuration: "",
      events: "",
    },
  ];
}

export function buildContentBaseA({ id, name, profile, factorioVersion }) {
  return {
    id,
    name,
    profile,
    factorioVersion,
    tree: buildTreeBaseA(),
  };
}

export function assertContentBaseAIndependent(content, { profile, factorioVersion, name = DEMO_NAME_A }) {
  assert.equal(content.name, name);
  assert.equal(content.profile, profile);
  assert.equal(content.factorioVersion, factorioVersion);
  assert.deepEqual(content.tree, buildTreeBaseA());
}

export function literalCorruptionControls() {
  return {
    rootReordered: ["s4", "f2", "s1"],
    s9EventsMissing: "",
    s9ScopeLocal: "local",
  };
}

function sectionNode(id, name, scope, configuration, events) {
  return { id, type: "section", name, scope, configuration, events };
}

function folderNode(id, name, children) {
  return { id, type: "folder", name, children };
}

function sectionInfo(id, name, parentId, scope) {
  return { id, type: "section", name, parentId, scope };
}

function folderInfo(id, name, parentId, childCount) {
  return { id, type: "folder", name, parentId, childCount };
}

function findHit(name, id, parentId, scope) {
  return { name, expected: { id, name, parentId, scope } };
}

function findMiss(name) {
  return { name, expected: null };
}

function readPair(sectionId, configuration, events, cfgRev, evtRev) {
  return {
    sectionId,
    configuration: { text: configuration, revision: cfgRev },
    events: { text: events, revision: evtRev },
  };
}

const READ_MAIN_A = readPair("s1", MAIN_CONFIGURATION, MAIN_EVENTS, 0, 0);
const READ_S9_A = readPair("s9", S9_TEXT_CONFIGURATION_A, S9_TEXT_EVENTS_A, 0, 0);
const READ_S9_B = readPair("s9", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 1, 1);
const READ_WEST = readPair("s4", "", "", 0, 0);
const FIND_MAIN = findHit("Main", "s1", null, "local");
const FIND_NORTH = findHit("North", "s9", "f2", "global");
const FIND_WEST = findHit("West", "s4", null, "local");

export const TREE_BASE_A = buildTreeBaseA();

export const TREE_BASE_B = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, [
    sectionNode("s9", "North", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
    folderNode("f6", ARCHIVE_NAME, []),
  ]),
  sectionNode("s4", "West", "local", "", ""),
];

export const TREE_BASE_B_R1 = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, [
    sectionNode("s9", "North", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_A),
    folderNode("f6", ARCHIVE_NAME, []),
  ]),
  sectionNode("s4", "West", "local", "", ""),
];

export const DOCUMENT_PAIRS_B_R1 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 1 },
  { sectionId: "s9", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

const PAGE_F2_A = {
  parentId: "f2",
  items: [
    sectionInfo("s9", "North", "f2", "global"),
    folderInfo("f6", ARCHIVE_NAME, "f2", 0),
  ],
};
const PAGE_F6_EMPTY = { parentId: "f6", items: [] };
const PAGE_ROOT_A = {
  parentId: null,
  items: [
    sectionInfo("s1", "Main", null, "local"),
    folderInfo("f2", WAREHOUSE_NAME, null, 2),
    sectionInfo("s4", "West", null, "local"),
  ],
};

export const OBSERVE_A_R0 = {
  projectRevision: 0,
  projectName: DEMO_NAME_A,
  tree: TREE_BASE_A,
  documents: documentRevisionsA(0),
  pages: [PAGE_ROOT_A, PAGE_F2_A, PAGE_F6_EMPTY],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST],
  reads: [READ_MAIN_A, READ_S9_A, READ_WEST],
};

export const OBSERVE_B_R1 = {
  projectRevision: 1,
  projectName: DEMO_NAME_A,
  tree: TREE_BASE_B_R1,
  documents: DOCUMENT_PAIRS_B_R1,
  pages: [PAGE_ROOT_A, PAGE_F2_A, PAGE_F6_EMPTY],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST],
  reads: [READ_MAIN_A, readPair("s9", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_A, 1, 0), READ_WEST],
};

export const OBSERVE_B_R2 = {
  projectRevision: 2,
  projectName: DEMO_NAME_A,
  tree: TREE_BASE_B,
  documents: documentRevisionsB(2),
  pages: [PAGE_ROOT_A, PAGE_F2_A, PAGE_F6_EMPTY],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST],
  reads: [READ_MAIN_A, READ_S9_B, READ_WEST],
};

export const TREE_PR01_R1 = [
  ...TREE_BASE_A,
  folderNode("f7", " Полка ", []),
];

export const TREE_PR01_R2 = [
  ...TREE_BASE_A,
  folderNode("f7", " Полка ", [
    sectionNode("s10", "East", "local", "", ""),
  ]),
];

export const TREE_PR01_R3 = [
  ...TREE_BASE_A,
  folderNode("f7", " Полка ", [
    sectionNode("s11", "South", "global", "", ""),
    sectionNode("s10", "East", "local", "", ""),
  ]),
];

export const OBSERVE_PR01_R1 = {
  projectRevision: 1,
  projectName: DEMO_NAME_A,
  tree: TREE_PR01_R1,
  documents: documentRevisionsA(0),
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 2),
        sectionInfo("s4", "West", null, "local"),
        folderInfo("f7", " Полка ", null, 0),
      ],
    },
    PAGE_F2_A,
    PAGE_F6_EMPTY,
    { parentId: "f7", items: [] },
  ],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST],
  reads: [READ_MAIN_A, READ_S9_A, READ_WEST],
};

export const OBSERVE_PR01_R2 = {
  projectRevision: 2,
  projectName: DEMO_NAME_A,
  tree: TREE_PR01_R2,
  documents: DOCUMENT_PAIRS_PR01_R2,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 2),
        sectionInfo("s4", "West", null, "local"),
        folderInfo("f7", " Полка ", null, 1),
      ],
    },
    PAGE_F2_A,
    PAGE_F6_EMPTY,
    { parentId: "f7", items: [sectionInfo("s10", "East", "f7", "local")] },
  ],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST, findHit("East", "s10", "f7", "local")],
  reads: [READ_MAIN_A, READ_S9_A, READ_WEST, readPair("s10", "", "", 0, 0)],
};

export const OBSERVE_PR01_R3 = {
  projectRevision: 3,
  projectName: DEMO_NAME_A,
  tree: TREE_PR01_R3,
  documents: DOCUMENT_PAIRS_PR01_R3,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 2),
        sectionInfo("s4", "West", null, "local"),
        folderInfo("f7", " Полка ", null, 2),
      ],
    },
    PAGE_F2_A,
    PAGE_F6_EMPTY,
    {
      parentId: "f7",
      items: [
        sectionInfo("s11", "South", "f7", "global"),
        sectionInfo("s10", "East", "f7", "local"),
      ],
    },
  ],
  finds: [
    FIND_MAIN,
    FIND_NORTH,
    FIND_WEST,
    findHit("East", "s10", "f7", "local"),
    findHit("South", "s11", "f7", "global"),
  ],
  reads: [READ_MAIN_A, READ_S9_A, READ_WEST, readPair("s10", "", "", 0, 0), readPair("s11", "", "", 0, 0)],
};

export const TREE_PR02_R3 = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  sectionNode("s10", "NorthCopy", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
  folderNode("f2", WAREHOUSE_NAME, [
    sectionNode("s9", "North", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
    folderNode("f6", ARCHIVE_NAME, []),
  ]),
  sectionNode("s4", "West", "local", "", ""),
];

export const TREE_PR02_R4 = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  sectionNode("s10", "NorthCopy", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
  folderNode("f2", WAREHOUSE_NAME, [
    sectionNode("s9", "North", "global", "X", S9_TEXT_EVENTS_B),
    folderNode("f6", ARCHIVE_NAME, []),
  ]),
  sectionNode("s4", "West", "local", "", ""),
];

export const TREE_PR02_R5 = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  sectionNode("s10", "NorthCopy", "global", S9_TEXT_CONFIGURATION_B, "Y"),
  folderNode("f2", WAREHOUSE_NAME, [
    sectionNode("s9", "North", "global", "X", S9_TEXT_EVENTS_B),
    folderNode("f6", ARCHIVE_NAME, []),
  ]),
  sectionNode("s4", "West", "local", "", ""),
];

const PAGE_ROOT_PR02 = {
  parentId: null,
  items: [
    sectionInfo("s1", "Main", null, "local"),
    sectionInfo("s10", "NorthCopy", null, "global"),
    folderInfo("f2", WAREHOUSE_NAME, null, 2),
    sectionInfo("s4", "West", null, "local"),
  ],
};

export const OBSERVE_PR02_R3 = {
  projectRevision: 3,
  projectName: DEMO_NAME_A,
  tree: TREE_PR02_R3,
  documents: DOCUMENT_PAIRS_PR02_R3,
  pages: [PAGE_ROOT_PR02, PAGE_F2_A, PAGE_F6_EMPTY],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST, findHit("NorthCopy", "s10", null, "global")],
  reads: [READ_MAIN_A, READ_S9_B, READ_WEST, readPair("s10", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 0, 0)],
};

export const OBSERVE_PR02_R4 = {
  projectRevision: 4,
  projectName: DEMO_NAME_A,
  tree: TREE_PR02_R4,
  documents: DOCUMENT_PAIRS_PR02_R4,
  pages: [PAGE_ROOT_PR02, PAGE_F2_A, PAGE_F6_EMPTY],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST, findHit("NorthCopy", "s10", null, "global")],
  reads: [READ_MAIN_A, readPair("s9", "X", S9_TEXT_EVENTS_B, 2, 1), READ_WEST, readPair("s10", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 0, 0)],
};

export const OBSERVE_PR02_R5 = {
  projectRevision: 5,
  projectName: DEMO_NAME_A,
  tree: TREE_PR02_R5,
  documents: DOCUMENT_PAIRS_PR02_R5,
  pages: [PAGE_ROOT_PR02, PAGE_F2_A, PAGE_F6_EMPTY],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST, findHit("NorthCopy", "s10", null, "global")],
  reads: [READ_MAIN_A, readPair("s9", "X", S9_TEXT_EVENTS_B, 2, 1), READ_WEST, readPair("s10", S9_TEXT_CONFIGURATION_B, "Y", 0, 1)],
};

export const TREE_PR03_MIRROR = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, [
    sectionNode("s9", "North", "global", "", ""),
    folderNode("f6", ARCHIVE_NAME, []),
    sectionNode("s10", "Mirror", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  ]),
  sectionNode("s4", "West", "local", "", ""),
];

export const OBSERVE_PR03_MIRROR = {
  projectRevision: 1,
  projectName: DEMO_NAME_A,
  tree: TREE_PR03_MIRROR,
  documents: DOCUMENT_PAIRS_PR03_MIRROR_R1,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 3),
        sectionInfo("s4", "West", null, "local"),
      ],
    },
    {
      parentId: "f2",
      items: [
        sectionInfo("s9", "North", "f2", "global"),
        folderInfo("f6", ARCHIVE_NAME, "f2", 0),
        sectionInfo("s10", "Mirror", "f2", "local"),
      ],
    },
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST, findHit("Mirror", "s10", "f2", "local")],
  reads: [READ_MAIN_A, READ_S9_A, READ_WEST, readPair("s10", MAIN_CONFIGURATION, MAIN_EVENTS, 0, 0)],
};

export function observePr03Placement(type, index, expectedFreeId) {
  const f2Children = index === 0 ? F2_CHILDREN_AFTER_PLACE_INDEX_0[type] : F2_CHILDREN_AFTER_PLACE_INDEX_2[type];
  const placed = type === "createFolder"
    ? folderNode(expectedFreeId, "X", [])
    : type === "createSection"
      ? sectionNode(expectedFreeId, "East", "local", "", "")
      : sectionNode(expectedFreeId, "CopyWest", "local", "", "");
  const f2Nodes = [];
  for (const id of f2Children) {
    if (id === "s9") f2Nodes.push(sectionNode("s9", "North", "global", "", ""));
    else if (id === "f6") f2Nodes.push(folderNode("f6", ARCHIVE_NAME, []));
    else f2Nodes.push(placed);
  }
  const f2Items = f2Children.map((id) => {
    if (id === "s9") return sectionInfo("s9", "North", "f2", "global");
    if (id === "f6") return folderInfo("f6", ARCHIVE_NAME, "f2", 0);
    if (type === "createFolder") return folderInfo(expectedFreeId, "X", "f2", 0);
    if (type === "createSection") return sectionInfo(expectedFreeId, "East", "f2", "local");
    return sectionInfo(expectedFreeId, "CopyWest", "f2", "local");
  });
  const documents = type === "createFolder"
    ? documentRevisionsA(0)
    : index === 0 ? DOCUMENT_PAIRS_PR03_F2_INDEX_0 : DOCUMENT_PAIRS_PR03_F2_INDEX_2;
  const finds = [FIND_MAIN, FIND_NORTH, FIND_WEST];
  const reads = [READ_MAIN_A, READ_S9_A, READ_WEST];
  const pages = [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 3),
        sectionInfo("s4", "West", null, "local"),
      ],
    },
    { parentId: "f2", items: f2Items },
    PAGE_F6_EMPTY,
  ];
  if (type === "createFolder") {
    pages.push({ parentId: expectedFreeId, items: [] });
  } else if (type === "createSection") {
    finds.push(findHit("East", expectedFreeId, "f2", "local"));
    reads.push(readPair(expectedFreeId, "", "", 0, 0));
  } else {
    finds.push(findHit("CopyWest", expectedFreeId, "f2", "local"));
    reads.push(readPair(expectedFreeId, "", "", 0, 0));
  }
  return {
    projectRevision: 1,
    projectName: DEMO_NAME_A,
    tree: [
      sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
      folderNode("f2", WAREHOUSE_NAME, f2Nodes),
      sectionNode("s4", "West", "local", "", ""),
    ],
    documents,
    pages,
    finds,
    reads,
  };
}

export const DOCUMENT_PAIRS_PR04_AFTER_S9 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

export const DOCUMENT_PAIRS_PR04_AFTER_NORTH = [
  { sectionId: "s1", kind: "configuration", documentRevision: 0 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
  { sectionId: "s10", kind: "configuration", documentRevision: 0 },
  { sectionId: "s10", kind: "events", documentRevision: 0 },
];

export const TREE_PR04_AFTER_S9 = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, [folderNode("f6", ARCHIVE_NAME, [])]),
  sectionNode("s4", "West", "local", "", ""),
];

export const TREE_PR04_AFTER_NORTH = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, [folderNode("f6", ARCHIVE_NAME, [])]),
  sectionNode("s4", "West", "local", "", ""),
  sectionNode("s10", "North", "local", "", ""),
];

export const TREE_PR04_AFTER_F6 = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, []),
  sectionNode("s4", "West", "local", "", ""),
  sectionNode("s10", "North", "local", "", ""),
];

export const TREE_PR04_AFTER_SUB = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, [folderNode("f7", "Sub", [])]),
  sectionNode("s4", "West", "local", "", ""),
  sectionNode("s10", "North", "local", "", ""),
];

export const OBSERVE_PR04_AFTER_S9 = {
  projectRevision: 1,
  projectName: DEMO_NAME_A,
  tree: TREE_PR04_AFTER_S9,
  documents: DOCUMENT_PAIRS_PR04_AFTER_S9,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 1),
        sectionInfo("s4", "West", null, "local"),
      ],
    },
    { parentId: "f2", items: [folderInfo("f6", ARCHIVE_NAME, "f2", 0)] },
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, findMiss("North"), FIND_WEST],
  reads: [READ_MAIN_A, READ_WEST],
  missingSections: ["s9"],
};

export const OBSERVE_PR04_AFTER_NORTH = {
  projectRevision: 2,
  projectName: DEMO_NAME_A,
  tree: TREE_PR04_AFTER_NORTH,
  documents: DOCUMENT_PAIRS_PR04_AFTER_NORTH,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 1),
        sectionInfo("s4", "West", null, "local"),
        sectionInfo("s10", "North", null, "local"),
      ],
    },
    { parentId: "f2", items: [folderInfo("f6", ARCHIVE_NAME, "f2", 0)] },
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, findHit("North", "s10", null, "local"), FIND_WEST],
  reads: [READ_MAIN_A, READ_WEST, readPair("s10", "", "", 0, 0)],
  missingSections: ["s9"],
};

export const OBSERVE_PR04_AFTER_F6 = {
  projectRevision: 3,
  projectName: DEMO_NAME_A,
  tree: TREE_PR04_AFTER_F6,
  documents: DOCUMENT_PAIRS_PR04_AFTER_F6_REMOVE,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 0),
        sectionInfo("s4", "West", null, "local"),
        sectionInfo("s10", "North", null, "local"),
      ],
    },
    { parentId: "f2", items: [] },
  ],
  finds: [FIND_MAIN, findHit("North", "s10", null, "local"), FIND_WEST],
  reads: [READ_MAIN_A, READ_WEST, readPair("s10", "", "", 0, 0)],
  missingParents: ["f6"],
  missingSections: ["s9"],
};

export const OBSERVE_PR04_AFTER_SUB = {
  projectRevision: 4,
  projectName: DEMO_NAME_A,
  tree: TREE_PR04_AFTER_SUB,
  documents: DOCUMENT_PAIRS_PR04_AFTER_SUB,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 1),
        sectionInfo("s4", "West", null, "local"),
        sectionInfo("s10", "North", null, "local"),
      ],
    },
    { parentId: "f2", items: [folderInfo("f7", "Sub", "f2", 0)] },
    { parentId: "f7", items: [] },
  ],
  finds: [FIND_MAIN, findHit("North", "s10", null, "local"), FIND_WEST],
  reads: [READ_MAIN_A, READ_WEST, readPair("s10", "", "", 0, 0)],
  missingParents: ["f6"],
  missingSections: ["s9"],
};

export const TREE_PR04_BIG_OPEN = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, [
    sectionNode("s9007199254740992", "North", "global", "", ""),
    folderNode("f6", ARCHIVE_NAME, []),
  ]),
  sectionNode("s4", "West", "local", "", ""),
];

export const TREE_PR04_BIG_EAST = [
  ...TREE_PR04_BIG_OPEN,
  sectionNode("s9007199254740993", "East", "local", "", ""),
];

export const OBSERVE_PR04_BIG_OPEN = {
  projectRevision: 0,
  projectName: DEMO_NAME_A,
  tree: TREE_PR04_BIG_OPEN,
  documents: DOCUMENT_PAIRS_PR04_BIG_OPEN,
  pages: [
    PAGE_ROOT_A,
    {
      parentId: "f2",
      items: [
        sectionInfo("s9007199254740992", "North", "f2", "global"),
        folderInfo("f6", ARCHIVE_NAME, "f2", 0),
      ],
    },
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, findHit("North", "s9007199254740992", "f2", "global"), FIND_WEST],
  reads: [READ_MAIN_A, readPair("s9007199254740992", "", "", 0, 0), READ_WEST],
};

export const OBSERVE_PR04_BIG_EAST = {
  projectRevision: 1,
  projectName: DEMO_NAME_A,
  tree: TREE_PR04_BIG_EAST,
  documents: DOCUMENT_PAIRS_PR04_BIG_EAST,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 2),
        sectionInfo("s4", "West", null, "local"),
        sectionInfo("s9007199254740993", "East", null, "local"),
      ],
    },
    {
      parentId: "f2",
      items: [
        sectionInfo("s9007199254740992", "North", "f2", "global"),
        folderInfo("f6", ARCHIVE_NAME, "f2", 0),
      ],
    },
    PAGE_F6_EMPTY,
  ],
  finds: [
    FIND_MAIN,
    findHit("North", "s9007199254740992", "f2", "global"),
    FIND_WEST,
    findHit("East", "s9007199254740993", null, "local"),
  ],
  reads: [
    READ_MAIN_A,
    readPair("s9007199254740992", "", "", 0, 0),
    READ_WEST,
    readPair("s9007199254740993", "", "", 0, 0),
  ],
};

export const TREE_SOLO_MAIN = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
];

export const OBSERVE_SOLO_MAIN = {
  projectRevision: 0,
  projectName: DEMO_NAME_A,
  tree: TREE_SOLO_MAIN,
  documents: [
    { sectionId: "s1", kind: "configuration", documentRevision: 0 },
    { sectionId: "s1", kind: "events", documentRevision: 0 },
  ],
  pages: [{ parentId: null, items: [sectionInfo("s1", "Main", null, "local")] }],
  finds: [FIND_MAIN, findMiss("North"), findMiss("West")],
  reads: [READ_MAIN_A],
};

export const OBSERVE_SOLO_F1 = {
  projectRevision: 1,
  projectName: DEMO_NAME_A,
  tree: [
    sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
    folderNode("f1", "First", []),
  ],
  documents: [
    { sectionId: "s1", kind: "configuration", documentRevision: 0 },
    { sectionId: "s1", kind: "events", documentRevision: 0 },
  ],
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f1", "First", null, 0),
      ],
    },
    { parentId: "f1", items: [] },
  ],
  finds: [FIND_MAIN, findMiss("North"), findMiss("West")],
  reads: [READ_MAIN_A],
};

export const OBSERVE_PR05_MOVE1 = {
  projectRevision: 3,
  projectName: DEMO_NAME_A,
  tree: [
    folderNode("f2", WAREHOUSE_NAME, [
      sectionNode("s9", "North", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
      folderNode("f6", ARCHIVE_NAME, []),
    ]),
    sectionNode("s4", "West", "local", "", ""),
    sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  ],
  documents: DOCUMENT_PAIRS_PR05_MOVE1,
  pages: [
    {
      parentId: null,
      items: [
        folderInfo("f2", WAREHOUSE_NAME, null, 2),
        sectionInfo("s4", "West", null, "local"),
        sectionInfo("s1", "Main", null, "local"),
      ],
    },
    PAGE_F2_A,
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST],
  reads: [READ_MAIN_A, READ_S9_B, READ_WEST],
};

export const OBSERVE_PR05_MOVE2 = {
  ...OBSERVE_B_R2,
  projectRevision: 4,
  documents: DOCUMENT_PAIRS_PR05_MOVE2,
};

export const OBSERVE_PR05_MOVE3 = {
  projectRevision: 5,
  projectName: DEMO_NAME_A,
  tree: [
    sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
    sectionNode("s4", "West", "local", "", ""),
    folderNode("f2", WAREHOUSE_NAME, [
      sectionNode("s9", "North", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
      folderNode("f6", ARCHIVE_NAME, []),
    ]),
  ],
  documents: DOCUMENT_PAIRS_PR05_MOVE3,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        sectionInfo("s4", "West", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 2),
      ],
    },
    PAGE_F2_A,
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST],
  reads: [READ_MAIN_A, READ_S9_B, READ_WEST],
};

export const OBSERVE_PR05_MOVE4 = {
  projectRevision: 6,
  projectName: DEMO_NAME_A,
  tree: [
    sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
    sectionNode("s9", "North", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
    sectionNode("s4", "West", "local", "", ""),
    folderNode("f2", WAREHOUSE_NAME, [folderNode("f6", ARCHIVE_NAME, [])]),
  ],
  documents: DOCUMENT_PAIRS_PR05_MOVE4,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        sectionInfo("s9", "North", null, "global"),
        sectionInfo("s4", "West", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 1),
      ],
    },
    { parentId: "f2", items: [folderInfo("f6", ARCHIVE_NAME, "f2", 0)] },
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, findHit("North", "s9", null, "global"), FIND_WEST],
  reads: [READ_MAIN_A, READ_S9_B, READ_WEST],
};

export function observePr06({
  projectRevision,
  projectName,
  folderName,
  northName,
  northScope,
}) {
  const findNorth = northName === "North";
  return {
    projectRevision,
    projectName,
    tree: [
      sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
      folderNode("f2", folderName, [
        sectionNode("s9", northName, northScope, S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
        folderNode("f6", ARCHIVE_NAME, []),
      ]),
      sectionNode("s4", "West", "local", "", ""),
    ],
    documents: documentRevisionsB(2),
    pages: [
      {
        parentId: null,
        items: [
          sectionInfo("s1", "Main", null, "local"),
          folderInfo("f2", folderName, null, 2),
          sectionInfo("s4", "West", null, "local"),
        ],
      },
      {
        parentId: "f2",
        items: [
          sectionInfo("s9", northName, "f2", northScope),
          folderInfo("f6", ARCHIVE_NAME, "f2", 0),
        ],
      },
      PAGE_F6_EMPTY,
    ],
    finds: [
      FIND_MAIN,
      FIND_WEST,
      findNorth ? findHit("North", "s9", "f2", northScope) : findMiss("North"),
      ...(findNorth ? [] : [findHit(northName, "s9", "f2", northScope)]),
    ],
    reads: [READ_MAIN_A, READ_S9_B, READ_WEST],
  };
}

export function observePr07RenameS4(name) {
  return {
    projectRevision: 1,
    projectName: DEMO_NAME_A,
    tree: [
      sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
      folderNode("f2", WAREHOUSE_NAME, [
        sectionNode("s9", "North", "global", "", ""),
        folderNode("f6", ARCHIVE_NAME, []),
      ]),
      sectionNode("s4", name, "local", "", ""),
    ],
    documents: documentRevisionsA(0),
    pages: [
      {
        parentId: null,
        items: [
          sectionInfo("s1", "Main", null, "local"),
          folderInfo("f2", WAREHOUSE_NAME, null, 2),
          sectionInfo("s4", name, null, "local"),
        ],
      },
      PAGE_F2_A,
      PAGE_F6_EMPTY,
    ],
    finds: [FIND_MAIN, FIND_NORTH, findMiss("West"), findHit(name, "s4", null, "local")],
    reads: [READ_MAIN_A, READ_S9_A, READ_WEST],
  };
}

export function observePr07NewSection(name, copied) {
  return {
    projectRevision: 1,
    projectName: DEMO_NAME_A,
    tree: [
      ...TREE_BASE_A,
      sectionNode("s10", name, "local", "", ""),
    ],
    documents: DOCUMENT_PAIRS_PR07_ROOT_S10,
    pages: [
      {
        parentId: null,
        items: [
          sectionInfo("s1", "Main", null, "local"),
          folderInfo("f2", WAREHOUSE_NAME, null, 2),
          sectionInfo("s4", "West", null, "local"),
          sectionInfo("s10", name, null, "local"),
        ],
      },
      PAGE_F2_A,
      PAGE_F6_EMPTY,
    ],
    finds: [FIND_MAIN, FIND_NORTH, FIND_WEST, findHit(name, "s10", null, "local")],
    reads: [READ_MAIN_A, READ_S9_A, READ_WEST, readPair("s10", "", "", 0, 0)],
  };
}

export const OBSERVE_PR08_NESTED = {
  projectRevision: 1,
  projectName: DEMO_NAME_A,
  tree: [
    sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
    folderNode("f2", WAREHOUSE_NAME, [
      sectionNode("s9", "North", "global", "", ""),
      folderNode("f6", ARCHIVE_NAME, [folderNode("f7", "Nested", [])]),
    ]),
    sectionNode("s4", "West", "local", "", ""),
  ],
  documents: documentRevisionsA(0),
  pages: [
    PAGE_ROOT_A,
    {
      parentId: "f2",
      items: [
        sectionInfo("s9", "North", "f2", "global"),
        folderInfo("f6", ARCHIVE_NAME, "f2", 1),
      ],
    },
    { parentId: "f6", items: [folderInfo("f7", "Nested", "f6", 0)] },
    { parentId: "f7", items: [] },
  ],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST],
  reads: [READ_MAIN_A, READ_S9_A, READ_WEST],
};

export const TREE_PR09_AFTER_S9 = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, [folderNode("f6", ARCHIVE_NAME, [])]),
  sectionNode("s4", "West", "local", "", ""),
];

export const OBSERVE_PR09_AFTER_S9 = {
  projectRevision: 3,
  projectName: DEMO_NAME_A,
  tree: TREE_PR09_AFTER_S9,
  documents: DOCUMENT_PAIRS_PR09_AFTER_S9,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 1),
        sectionInfo("s4", "West", null, "local"),
      ],
    },
    { parentId: "f2", items: [folderInfo("f6", ARCHIVE_NAME, "f2", 0)] },
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, findMiss("North"), FIND_WEST],
  reads: [READ_MAIN_A, READ_WEST],
  missingSections: ["s9"],
};

export const OBSERVE_PR09_AFTER_F6 = {
  projectRevision: 4,
  projectName: DEMO_NAME_A,
  tree: [
    sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
    folderNode("f2", WAREHOUSE_NAME, []),
    sectionNode("s4", "West", "local", "", ""),
  ],
  documents: DOCUMENT_PAIRS_PR09_AFTER_F6,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 0),
        sectionInfo("s4", "West", null, "local"),
      ],
    },
    { parentId: "f2", items: [] },
  ],
  finds: [FIND_MAIN, findMiss("North"), FIND_WEST],
  reads: [READ_MAIN_A, READ_WEST],
  missingParents: ["f6"],
  missingSections: ["s9"],
};

export const OBSERVE_PR09_AFTER_F2 = {
  projectRevision: 5,
  projectName: DEMO_NAME_A,
  tree: [
    sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
    sectionNode("s4", "West", "local", "", ""),
  ],
  documents: DOCUMENT_PAIRS_PR09_AFTER_F2,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        sectionInfo("s4", "West", null, "local"),
      ],
    },
  ],
  finds: [FIND_MAIN, findMiss("North"), FIND_WEST],
  reads: [READ_MAIN_A, READ_WEST],
  missingParents: ["f2", "f6"],
  missingSections: ["s9"],
};

export const OBSERVE_PR09_AFTER_S4 = {
  projectRevision: 6,
  projectName: DEMO_NAME_A,
  tree: [sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS)],
  documents: DOCUMENT_PAIRS_PR09_AFTER_S4,
  pages: [{ parentId: null, items: [sectionInfo("s1", "Main", null, "local")] }],
  finds: [FIND_MAIN, findMiss("North"), findMiss("West")],
  reads: [READ_MAIN_A],
  missingParents: ["f2", "f6"],
  missingSections: ["s9", "s4"],
};

export const TREE_PR11_R1 = [
  sectionNode("s1", "Main", "local", "ZNorth", MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, [
    sectionNode("s9", "North", "global", "", ""),
    folderNode("f6", ARCHIVE_NAME, []),
  ]),
  sectionNode("s4", "West", "local", "", ""),
];

export const DOCUMENT_PAIRS_PR11_R1 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 1 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 0 },
  { sectionId: "s9", kind: "events", documentRevision: 0 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

export const OBSERVE_PR11_R1 = {
  projectRevision: 1,
  projectName: DEMO_NAME_A,
  tree: TREE_PR11_R1,
  documents: DOCUMENT_PAIRS_PR11_R1,
  pages: [PAGE_ROOT_A, PAGE_F2_A, PAGE_F6_EMPTY],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST],
  reads: [readPair("s1", "ZNorth", MAIN_EVENTS, 1, 0), READ_S9_A, READ_WEST],
};

export const TREE_PR11_R2 = [
  sectionNode("s1", "Main", "local", "ZNorth", MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, [
    sectionNode("s9", "East", "global", "", ""),
    folderNode("f6", ARCHIVE_NAME, []),
  ]),
  sectionNode("s4", "West", "local", "", ""),
];

export const OBSERVE_PR11_R2 = {
  projectRevision: 2,
  projectName: DEMO_NAME_A,
  tree: TREE_PR11_R2,
  documents: DOCUMENT_PAIRS_PR11_R1,
  pages: [
    PAGE_ROOT_A,
    {
      parentId: "f2",
      items: [
        sectionInfo("s9", "East", "f2", "global"),
        folderInfo("f6", ARCHIVE_NAME, "f2", 0),
      ],
    },
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, findMiss("North"), FIND_WEST, findHit("East", "s9", "f2", "global")],
  reads: [readPair("s1", "ZNorth", MAIN_EVENTS, 1, 0), READ_S9_A, READ_WEST],
};

export const DOCUMENT_PAIRS_PR11_R3 = [
  { sectionId: "s1", kind: "configuration", documentRevision: 1 },
  { sectionId: "s1", kind: "events", documentRevision: 0 },
  { sectionId: "s9", kind: "configuration", documentRevision: 0 },
  { sectionId: "s9", kind: "events", documentRevision: 1 },
  { sectionId: "s4", kind: "configuration", documentRevision: 0 },
  { sectionId: "s4", kind: "events", documentRevision: 0 },
];

export const OBSERVE_PR11_R3 = {
  projectRevision: 3,
  projectName: DEMO_NAME_A,
  tree: [
    sectionNode("s1", "Main", "local", "ZNorth", MAIN_EVENTS),
    folderNode("f2", WAREHOUSE_NAME, [
      sectionNode("s9", "East", "global", "", "!"),
      folderNode("f6", ARCHIVE_NAME, []),
    ]),
    sectionNode("s4", "West", "local", "", ""),
  ],
  documents: DOCUMENT_PAIRS_PR11_R3,
  pages: [
    PAGE_ROOT_A,
    {
      parentId: "f2",
      items: [
        sectionInfo("s9", "East", "f2", "global"),
        folderInfo("f6", ARCHIVE_NAME, "f2", 0),
      ],
    },
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, findMiss("North"), FIND_WEST, findHit("East", "s9", "f2", "global")],
  reads: [readPair("s1", "ZNorth", MAIN_EVENTS, 1, 0), readPair("s9", "", "!", 0, 1), READ_WEST],
};

export const TREE_PR12_R3 = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, [
    sectionNode("s9", "North", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
    folderNode("f6", ARCHIVE_NAME, []),
    sectionNode("s10", "East", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
  ]),
  sectionNode("s4", "West", "local", "", ""),
];

export const TREE_PR12_R4 = [
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  folderNode("f2", WAREHOUSE_NAME, [
    sectionNode("s9", "North", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
    folderNode("f6", ARCHIVE_NAME, []),
    sectionNode("s11", "South", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
    sectionNode("s10", "East", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
  ]),
  sectionNode("s4", "West", "local", "", ""),
];

export const OBSERVE_PR12_R3 = {
  projectRevision: 3,
  projectName: DEMO_NAME_A,
  tree: TREE_PR12_R3,
  documents: DOCUMENT_PAIRS_PR12_R3,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 3),
        sectionInfo("s4", "West", null, "local"),
      ],
    },
    {
      parentId: "f2",
      items: [
        sectionInfo("s9", "North", "f2", "global"),
        folderInfo("f6", ARCHIVE_NAME, "f2", 0),
        sectionInfo("s10", "East", "f2", "global"),
      ],
    },
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST, findHit("East", "s10", "f2", "global")],
  reads: [READ_MAIN_A, READ_S9_B, READ_WEST, readPair("s10", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 0, 0)],
};

export const OBSERVE_PR12_R4 = {
  projectRevision: 4,
  projectName: DEMO_NAME_A,
  tree: TREE_PR12_R4,
  documents: DOCUMENT_PAIRS_PR12_R4,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s1", "Main", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 4),
        sectionInfo("s4", "West", null, "local"),
      ],
    },
    {
      parentId: "f2",
      items: [
        sectionInfo("s9", "North", "f2", "global"),
        folderInfo("f6", ARCHIVE_NAME, "f2", 0),
        sectionInfo("s11", "South", "f2", "global"),
        sectionInfo("s10", "East", "f2", "global"),
      ],
    },
    PAGE_F6_EMPTY,
  ],
  finds: [
    FIND_MAIN,
    FIND_NORTH,
    FIND_WEST,
    findHit("East", "s10", "f2", "global"),
    findHit("South", "s11", "f2", "global"),
  ],
  reads: [
    READ_MAIN_A,
    READ_S9_B,
    READ_WEST,
    readPair("s10", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 0, 0),
    readPair("s11", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 0, 0),
  ],
};

export const TREE_PR14_R3 = [
  folderNode("f2", WAREHOUSE_NAME, [
    sectionNode("s9", "North", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
    folderNode("f6", ARCHIVE_NAME, []),
  ]),
  sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  sectionNode("s4", "West", "local", "", ""),
];

export const OBSERVE_PR14_R3 = {
  projectRevision: 3,
  projectName: DEMO_NAME_A,
  tree: TREE_PR14_R3,
  documents: DOCUMENT_PAIRS_PR14_R3_B,
  pages: [
    {
      parentId: null,
      items: [
        folderInfo("f2", WAREHOUSE_NAME, null, 2),
        sectionInfo("s1", "Main", null, "local"),
        sectionInfo("s4", "West", null, "local"),
      ],
    },
    PAGE_F2_A,
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST],
  reads: [READ_MAIN_A, READ_S9_B, READ_WEST],
};

export const OBSERVE_PR14_OPEN_R0 = {
  projectRevision: 0,
  projectName: DEMO_NAME_A,
  tree: TREE_PR14_R3,
  documents: DOCUMENT_PAIRS_PR14_OPEN_R0,
  pages: [
    {
      parentId: null,
      items: [
        folderInfo("f2", WAREHOUSE_NAME, null, 2),
        sectionInfo("s1", "Main", null, "local"),
        sectionInfo("s4", "West", null, "local"),
      ],
    },
    PAGE_F2_A,
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST],
  reads: [
    READ_MAIN_A,
    readPair("s9", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 0, 0),
    READ_WEST,
  ],
};

export const OBSERVE_PR14_EMPTY_EVENTS = {
  projectRevision: 0,
  projectName: DEMO_NAME_A,
  tree: [
    folderNode("f2", WAREHOUSE_NAME, [
      sectionNode("s9", "North", "global", S9_TEXT_CONFIGURATION_B, ""),
      folderNode("f6", ARCHIVE_NAME, []),
    ]),
    sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
    sectionNode("s4", "West", "local", "", ""),
  ],
  documents: DOCUMENT_PAIRS_PR14_OPEN_R0,
  pages: [
    {
      parentId: null,
      items: [
        folderInfo("f2", WAREHOUSE_NAME, null, 2),
        sectionInfo("s1", "Main", null, "local"),
        sectionInfo("s4", "West", null, "local"),
      ],
    },
    PAGE_F2_A,
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST],
  reads: [
    READ_MAIN_A,
    readPair("s9", S9_TEXT_CONFIGURATION_B, "", 0, 0),
    READ_WEST,
  ],
};

export const OBSERVE_PR14_ORDER_BROKEN = {
  projectRevision: 0,
  projectName: DEMO_NAME_A,
  tree: [
    sectionNode("s4", "West", "local", "", ""),
    folderNode("f2", WAREHOUSE_NAME, [
      sectionNode("s9", "North", "global", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B),
      folderNode("f6", ARCHIVE_NAME, []),
    ]),
    sectionNode("s1", "Main", "local", MAIN_CONFIGURATION, MAIN_EVENTS),
  ],
  documents: DOCUMENT_PAIRS_PR14_ORDER_BROKEN,
  pages: [
    {
      parentId: null,
      items: [
        sectionInfo("s4", "West", null, "local"),
        folderInfo("f2", WAREHOUSE_NAME, null, 2),
        sectionInfo("s1", "Main", null, "local"),
      ],
    },
    PAGE_F2_A,
    PAGE_F6_EMPTY,
  ],
  finds: [FIND_MAIN, FIND_NORTH, FIND_WEST],
  reads: [
    READ_MAIN_A,
    readPair("s9", S9_TEXT_CONFIGURATION_B, S9_TEXT_EVENTS_B, 0, 0),
    READ_WEST,
  ],
};