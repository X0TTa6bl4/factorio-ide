import assert from "node:assert/strict";

/** Независимые ожидания для PD: не выводить из ответа продукта. */

export const DEMO_NAME_A = " Демо ";
export const DEMO_NAME_B = "Другой";
export const WAREHOUSE_NAME = " Склад ";
export const ARCHIVE_NAME = "Архив";

export const S9_CONFIGURATION = "A😀B";
export const S9_EVENTS = "main(";

export const DOCUMENT_ORDER_IDS = [
  { sectionId: "s9", kind: "configuration" },
  { sectionId: "s9", kind: "events" },
  { sectionId: "s1", kind: "configuration" },
  { sectionId: "s1", kind: "events" },
];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertUuid(value, label = "uuid") {
  if (typeof value !== "string" || !UUID_RE.test(value)) {
    throw new Error(`${label}: ожидался канонический UUID, получено ${JSON.stringify(value)}`);
  }
}

export function buildTreeA() {
  return [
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
          configuration: S9_CONFIGURATION,
          events: S9_EVENTS,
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
      id: "s1",
      type: "section",
      name: "Main",
      scope: "local",
      configuration: "",
      events: "",
    },
  ];
}

export function buildContentTemplate({ id, name, profile, factorioVersion }) {
  return {
    id,
    name,
    profile,
    factorioVersion,
    tree: buildTreeA(),
  };
}

/** Буквальный образец Snapshot A для PD-00 (контроль наблюдателя). */
export function literalSnapshotAControl() {
  const projectId = "00000000-0000-4000-8000-00000000a001";
  const sessionId = "00000000-0000-4000-8000-00000000a002";
  return {
    projectId,
    sessionId,
    projectRevision: 0,
    content: buildContentTemplate({
      id: projectId,
      name: DEMO_NAME_A,
      profile: "base",
      factorioVersion: "2.1.24",
    }),
    documents: [
      { sectionId: "s9", kind: "configuration", documentRevision: 0 },
      { sectionId: "s9", kind: "events", documentRevision: 0 },
      { sectionId: "s1", kind: "configuration", documentRevision: 0 },
      { sectionId: "s1", kind: "events", documentRevision: 0 },
    ],
  };
}

/** Независимая сверка Content A (имена, области, тексты, дерево). */
export function independentDocumentsRevisionZero() {
  return DOCUMENT_ORDER_IDS.map(({ sectionId, kind }) => ({
    sectionId,
    kind,
    documentRevision: 0,
  }));
}

export function assertSnapshotABaseline(snapshot, { contentId, version, profile = "base", name = DEMO_NAME_A }) {
  assert.equal(snapshot.projectRevision, 0);
  assert.equal(snapshot.projectId, contentId);
  assertContentAIndependent(snapshot.content, { profile, factorioVersion: version, name });
  assert.deepEqual(
    snapshot.documents.map(({ sectionId, kind, documentRevision }) => ({
      sectionId,
      kind,
      documentRevision,
    })),
    independentDocumentsRevisionZero(),
  );
}

export function assertContentAIndependent(content, { profile = "base", factorioVersion, name = DEMO_NAME_A }) {
  assert.equal(content.name, name);
  assert.equal(content.profile, profile);
  assert.equal(content.factorioVersion, factorioVersion);
  const tree = buildTreeA();
  assert.deepEqual(content.tree, tree);
  const s9 = content.tree[0].children[0];
  assert.equal(s9.name, "North");
  assert.equal(s9.scope, "global");
  assert.equal(s9.configuration, S9_CONFIGURATION);
  assert.equal(s9.events, S9_EVENTS);
  assert.equal(content.tree[0].name, WAREHOUSE_NAME);
  assert.equal(content.tree[0].children[1].name, ARCHIVE_NAME);
  assert.equal(content.tree[1].name, "Main");
  assert.equal(content.tree[1].scope, "local");
}

export function independentReadExpectations() {
  return {
    s9configuration: { text: S9_CONFIGURATION, from: 0, to: 4 },
    s9events: { text: S9_EVENTS, from: 0, to: 5 },
    s1configuration: { text: "", from: 0, to: 0 },
    s1events: { text: "", from: 0, to: 0 },
  };
}

export const SECTION_NAME_VALID = ["A", "A9b", `A${"1".repeat(119)}`];

export const SECTION_NAME_INVALID = [
  ["пустое", ""],
  ["121 символ", `A${"1".repeat(120)}`],
  ["нижний регистр", "a"],
  ["цифра в начале", "1A"],
  ["подчёркивание", "A_"],
  ["Ё", "Ё"],
  ["перевод строки", "A\n"],
  ["пробел слева", " North"],
  ["пробел справа", "North "],
];