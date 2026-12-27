import assert from "node:assert/strict";

function assertClosedKeysLocal(record, allowed) {
  const keys = Object.keys(record).sort((a, b) => a.localeCompare(b, "en"));
  const expected = [...allowed].sort((a, b) => a.localeCompare(b, "en"));
  assert.deepEqual(keys, expected);
}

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

const SNAPSHOT_VALUE_KEYS = ["content", "documents", "projectId", "projectRevision", "sessionId"];

export function assertSnapshotClosed(snapshot) {
  const keys = Object.keys(snapshot).sort((a, b) => a.localeCompare(b, "en"));
  assert.deepEqual(keys, [...SNAPSHOT_VALUE_KEYS].sort((a, b) => a.localeCompare(b, "en")));
}

export function assertSnapshotABaseline(snapshot, {
  contentId,
  version,
  profile = "base",
  name = DEMO_NAME_A,
  sessionId,
}) {
  assertSnapshotClosed(snapshot);
  assert.equal(snapshot.projectRevision, 0);
  assert.equal(snapshot.projectId, contentId);
  if (sessionId !== undefined) {
    assert.equal(snapshot.sessionId, sessionId);
  }
  assertUuid(snapshot.sessionId, "sessionId");
  assertContentAIndependent(snapshot.content, {
    id: contentId,
    profile,
    factorioVersion: version,
    name,
  });
  assert.deepEqual(snapshot.documents, independentDocumentsRevisionZero());
}

export function expectedCreateMainTree() {
  return [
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

export function assertTreeNodeClosed(node) {
  if (node.type === "folder") {
    assertClosedKeysLocal(node, ["children", "id", "name", "type"]);
    for (const child of node.children) {
      assertTreeNodeClosed(child);
    }
    return;
  }
  assertClosedKeysLocal(node, ["configuration", "events", "id", "name", "scope", "type"]);
}

export function assertContentClosed(content) {
  assertClosedKeysLocal(content, ["factorioVersion", "id", "name", "profile", "tree"]);
  for (const node of content.tree) {
    assertTreeNodeClosed(node);
  }
}

export function assertIndependentCreateMain(content, version) {
  assertUuid(content.id);
  assertContentClosed(content);
  const expected = {
    id: content.id,
    name: DEMO_NAME_A,
    profile: "base",
    factorioVersion: version,
    tree: expectedCreateMainTree(),
  };
  assert.deepEqual(content, expected);
}

export function assertContentAIndependent(content, {
  id,
  profile = "base",
  factorioVersion,
  name = DEMO_NAME_A,
}) {
  assertUuid(content.id, "content.id");
  if (id !== undefined) {
    assert.equal(content.id, id);
  }
  assertContentClosed(content);
  const expected = buildContentTemplate({ id: content.id, name, profile, factorioVersion });
  assert.deepEqual(content, expected);
}

export function independentFindNorthNodeInfo() {
  return {
    id: "s9",
    type: "section",
    name: "North",
    parentId: "f2",
    scope: "global",
  };
}

export function independentChildrenF2Page(limit = 3) {
  const items = [
    {
      id: "s9",
      type: "section",
      name: "North",
      parentId: "f2",
      scope: "global",
    },
    {
      id: "f6",
      type: "folder",
      name: ARCHIVE_NAME,
      parentId: "f2",
      childCount: 0,
    },
  ];
  return { total: 2, items: items.slice(0, limit) };
}

export function assertDistinctSessions(...sessionIds) {
  for (let i = 0; i < sessionIds.length; i += 1) {
    assertUuid(sessionIds[i], `session[${i}]`);
    for (let j = i + 1; j < sessionIds.length; j += 1) {
      assert.notEqual(sessionIds[i], sessionIds[j]);
    }
  }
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