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

/** Порядок D в snapshot: обход дерева, сначала configuration. */
export const DOCUMENT_PAIRS_BASE_A_R0 = [
  { sectionId: "s9", kind: "configuration" },
  { sectionId: "s9", kind: "events" },
  { sectionId: "s1", kind: "configuration" },
  { sectionId: "s1", kind: "events" },
  { sectionId: "s4", kind: "configuration" },
  { sectionId: "s4", kind: "events" },
];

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