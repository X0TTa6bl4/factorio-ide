import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  DEMO_NAME_A,
  DEMO_NAME_B,
  ARCHIVE_NAME,
  WAREHOUSE_NAME,
  buildContentTemplate,
  buildTreeA,
  literalSnapshotAControl,
  assertUuid,
  assertContentAIndependent,
  SECTION_NAME_VALID,
  SECTION_NAME_INVALID,
  S9_CONFIGURATION,
  S9_EVENTS,
  independentReadExpectations,
  assertSnapshotABaseline,
  assertSnapshotClosed,
  assertIndependentCreateMain,
  assertDistinctSessions,
  independentChildrenF2Page,
  independentFindNorthNodeInfo,
} from "../../fixtures/project/document-expectations.mjs";
import {
  assertFault,
  assertActiveAUnchanged,
  assertDocumentsIndependently,
  assertBaselineS9Configuration,
  assertFolderNodeInfo,
  assertSectionNodeInfo,
  assertChildrenPage,
  assertReadResult,
  assertClosedKeys,
  baseReadS9Configuration,
  counterexampleFaultCodeMismatch,
  counterexampleDuplicateIdAccepted,
  counterexampleStaleMislabeled,
  counterexampleReadAddressPoisoned,
  counterexampleReadKindOnBaseline,
  counterexampleChildrenPagePoisoned,
  counterexampleSnapshotContentExtra,
  loadCreateProject,
  makeCatalogLoader,
  openCatalogProfile,
  openSessionA,
  importCatalog,
  scopeFromSnapshot,
  unwrapOk,
  repoRoot,
} from "../../fixtures/project/document-helpers.mjs";

const OBSERVER_MARK = "__f_logic_pd07_observer__";

async function acquireProject(t, criterion, scenarioCounterexample) {
  const catalog = await openCatalogProfile("base");
  const createProject = await loadCreateProject(
    t,
    criterion,
    () => assert.equal(catalog.version, "2.1.24"),
    scenarioCounterexample,
  );
  return {
    project: unwrapOk(createProject({ version: catalog.version })),
    version: catalog.version,
    createProject,
    catalog,
  };
}

function cloneSnapshotIndependently(snapshot) {
  return structuredClone(snapshot);
}

function compareSnapshotSensitive(clone, mutate) {
  const control = structuredClone(clone);
  mutate(control);
  assert.notDeepEqual(clone, control);
}

function tryTamperLiveDto(mutator) {
  try {
    mutator();
  } catch (error) {
    if (error instanceof TypeError) {
      return;
    }
    throw error;
  }
}

function assertSnapshotDtoCloneGuard(reference) {
  assertSnapshotClosed(reference);
  assert.deepEqual(structuredClone(reference), reference);
  const poisoned = structuredClone(reference);
  poisoned.documents[0].documentRevision = 99;
  assert.throws(() => assert.deepEqual(poisoned, reference), { code: "ERR_ASSERTION" });
  const extraField = structuredClone(reference);
  extraField.documents[0].internalIndex = 1;
  assert.throws(() => assert.deepEqual(extraField, reference), { code: "ERR_ASSERTION" });
  const wrongProject = structuredClone(reference);
  wrongProject.content = { ...wrongProject.content, id: randomUUID() };
  assert.throws(
    () => assertSnapshotABaseline(wrongProject, {
      contentId: reference.projectId,
      version: reference.content.factorioVersion,
      sessionId: reference.sessionId,
    }),
    { code: "ERR_ASSERTION" },
  );
  const extraContent = structuredClone(reference);
  extraContent.content.internalIndex = 1;
  assert.throws(
    () => assertSnapshotABaseline(extraContent, {
      contentId: reference.projectId,
      version: reference.content.factorioVersion,
      sessionId: reference.sessionId,
    }),
    { code: "ERR_ASSERTION" },
  );
}

function assertReadDtoCloneGuard(reference) {
  assertReadResult(reference, reference);
  assert.deepEqual(structuredClone(reference), reference);
  const badText = structuredClone(reference);
  badText.text = "ZZ";
  assert.throws(() => assertReadResult(badText, reference), { code: "ERR_ASSERTION" });
  const badRev = structuredClone(reference);
  badRev.documentRevision = 99;
  assert.throws(() => assertReadResult(badRev, reference), { code: "ERR_ASSERTION" });
  const badKind = structuredClone(reference);
  badKind.kind = "code";
  assert.throws(() => assertReadResult(badKind, reference), { code: "ERR_ASSERTION" });
}

function assertChildrenDtoCloneGuard(reference) {
  const expected = independentChildrenF2Page(2);
  assertChildrenPage(reference, expected);
  const poisoned = structuredClone(reference);
  poisoned.items[0].id = "mutated";
  assert.throws(() => assertChildrenPage(poisoned, expected), { code: "ERR_ASSERTION" });
  assert.throws(() => counterexampleChildrenPagePoisoned(), { code: "ERR_ASSERTION" });
}

function assertFindDtoCloneGuard(reference) {
  const expected = independentFindNorthNodeInfo();
  assert.deepEqual(reference, expected);
  assertNodeInfoClosedFromTest(reference);
  const poisoned = structuredClone(reference);
  poisoned.parentId = "mutated";
  assert.throws(() => assert.deepEqual(poisoned, expected), { code: "ERR_ASSERTION" });
}

function assertNodeInfoClosedFromTest(item) {
  const base = ["id", "name", "parentId", "type"];
  const allowed =
    item.type === "folder" ? [...base, "childCount"] : [...base, "scope"];
  assertClosedKeys(item, allowed);
}

test("PD-00", async (t) => {
  const Catalog = await importCatalog();
  for (const profile of ["base", "space-age"]) {
    const { load, pair } = makeCatalogLoader(profile);
    const opened = unwrapOk(await Catalog.open(profile, load));
    assert.equal(opened.profile, profile);
    assert.equal(opened.version, "2.1.24");
    const main = await import("node:fs/promises").then((fs) =>
      fs.readFile(`${repoRoot}/${pair.main}`, "utf8"),
    );
    assert.ok(main.length > 0);
    assert.ok(opened.getById);
  }

  const literal = literalSnapshotAControl();
  const clone = cloneSnapshotIndependently(literal);
  compareSnapshotSensitive(clone, (copy) => {
    copy.content.factorioVersion = "2.0.0";
  });
  compareSnapshotSensitive(clone, (copy) => {
    copy.documents.pop();
  });
  compareSnapshotSensitive(clone, (copy) => {
    const last = copy.documents.length - 1;
    const tmp = copy.documents[last - 1];
    copy.documents[last - 1] = copy.documents[last];
    copy.documents[last] = tmp;
  });

  t.diagnostic("PD-00: Catalog и контроль Snapshot A подготовлены");
});

test("PD-01", async (t) => {
  const catalog = await openCatalogProfile("base");
  const createProject = await loadCreateProject(
    t,
    "PD-01",
    () => assert.equal(catalog.version, "2.1.24"),
  );
  const version = catalog.version;
  const project = unwrapOk(createProject({ version }));
  const first = unwrapOk(project.create({ name: DEMO_NAME_A }));
  assertIndependentCreateMain(first, version);

  const second = unwrapOk(project.create({ name: DEMO_NAME_A }));
  assertIndependentCreateMain(second, version);
  assert.notEqual(first.id, second.id);
  const poisonedSecond = structuredClone(second);
  delete poisonedSecond.tree[0].type;
  assert.throws(() => assertIndependentCreateMain(poisonedSecond, version), { code: "ERR_ASSERTION" });

  const snapA = unwrapOk(project.open(first));
  const R0 = scopeFromSnapshot(snapA);
  assertUuid(snapA.sessionId);
  assert.equal(R0.projectRevision, 0);
  assert.equal(snapA.content.factorioVersion, version);
  assert.equal(snapA.documents.length, 2);
  assert.deepEqual(snapA.documents[0], { sectionId: "s1", kind: "configuration", documentRevision: 0 });
  assert.deepEqual(snapA.documents[1], { sectionId: "s1", kind: "events", documentRevision: 0 });

  const third = unwrapOk(project.create({ name: DEMO_NAME_A }));
  assertIndependentCreateMain(third, version);
  assert.notEqual(second.id, third.id);
  assert.notEqual(third.id, first.id);
  const snapAfter = unwrapOk(project.snapshot(R0));
  assert.deepEqual(snapAfter.content.id, first.id);
  const poisonedThird = structuredClone(third);
  poisonedThird.tree[0].name = "Broken";
  assert.throws(() => assertIndependentCreateMain(poisonedThird, version), { code: "ERR_ASSERTION" });

  const tampered = structuredClone(first);
  tampered.factorioVersion = "9.9.9";
  const snapVersion = unwrapOk(project.open(tampered));
  assert.equal(snapVersion.content.factorioVersion, "9.9.9");
  assert.notEqual(snapVersion.content.factorioVersion, version);
  assert.notEqual(snapVersion.sessionId, R0.sessionId);
  const Rversion = scopeFromSnapshot(snapVersion);
  assert.equal(unwrapOk(project.snapshot(Rversion)).content.factorioVersion, "9.9.9");
  assertFault(project.snapshot(R0), "stale");
  t.diagnostic("PD-01: подмена factorioVersion информационна; R0 устарела после нового open");
});

test("PD-02", async (t) => {
  const catalog = await openCatalogProfile("base");
  const createProject = await loadCreateProject(
    t,
    "PD-02",
    () => assertFault({ ok: false, error: { code: "not-ready", retryable: false } }, "not-ready"),
    counterexampleFaultCodeMismatch,
  );
  const project = unwrapOk(createProject({ version: catalog.version }));
  const baseR = {
    projectId: randomUUID(),
    sessionId: randomUUID(),
    projectRevision: 0,
  };
  const readings = [
    ["snapshot", () => project.snapshot(baseR)],
    ["read", () => project.read({ ...baseR, sectionId: "s1", kind: "configuration", from: 0, to: 0 })],
    ["children", () => project.children({ ...baseR, parentId: null, offset: 0, limit: 1 })],
    ["findSection", () => project.findSection({ ...baseR, name: "Main" })],
  ];
  for (const [, call] of readings) {
    assertFault(call(), "not-ready");
  }

  assertFault(createProject({}), "invalid-input");
  assertFault(createProject({ version: null }), "invalid-input");
  assertFault(createProject({ version: 1 }), "invalid-input");
  assertFault(createProject({ version: "" }), "invalid-input");
  assertFault(createProject({ version: catalog.version, trailing: true }), "invalid-input");
  assertFault(project.create({}), "invalid-input");
  assertFault(project.create({ name: null }), "invalid-input");
  assertFault(project.create({ name: 1 }), "invalid-input");
  assertFault(project.create({ name: DEMO_NAME_A, label: "extra" }), "invalid-input");
  assertFault(project.create({ name: "" }), "invalid-name");
  assertFault(project.create({ name: " \t" }), "invalid-name");
  for (const [, call] of readings) {
    assertFault(call(), "not-ready");
  }

  const content = unwrapOk(project.create({ name: DEMO_NAME_A }));
  const opened = unwrapOk(project.open(content));
  const R0 = scopeFromSnapshot(opened);
  assert.equal(unwrapOk(project.snapshot(R0)).projectRevision, 0);
  assert.equal(unwrapOk(project.read({
    ...R0,
    sectionId: "s1",
    kind: "configuration",
    from: 0,
    to: 0,
  })).text, "");
});

test("PD-03", async (t) => {
  const { project: projectBase, version } = await acquireProject(t, "PD-03");
  const P = randomUUID();
  const content = buildContentTemplate({ id: P, name: DEMO_NAME_A, profile: "base", factorioVersion: version });
  const open1 = unwrapOk(projectBase.open(content));
  const S1 = open1.sessionId;
  const R1 = scopeFromSnapshot(open1);
  assertSnapshotABaseline(open1, {
    contentId: P,
    version,
    profile: "base",
    sessionId: S1,
  });

  const catalogSa = await openCatalogProfile("space-age");
  const saFactory = await loadCreateProject(
    t,
    "PD-03-space-age",
    () => assert.equal(catalogSa.version, "2.1.24"),
  );
  const projectSa = unwrapOk(saFactory({ version: catalogSa.version }));
  assert.notEqual(projectSa, projectBase);

  const contentSa = buildContentTemplate({
    id: P,
    name: DEMO_NAME_A,
    profile: "space-age",
    factorioVersion: "2.0.0",
  });
  const open2 = unwrapOk(projectSa.open(contentSa));
  assert.notEqual(open2.sessionId, S1);
  assertUuid(open2.sessionId, "session S2");
  assert.equal(open2.projectId, P);
  assert.equal(open2.projectRevision, 0);
  assert.equal(open2.content.factorioVersion, "2.0.0");
  assertContentAIndependent(open2.content, { id: P, profile: "space-age", factorioVersion: "2.0.0" });
  assertDocumentsIndependently(open2);
  assertSnapshotABaseline(open2, {
    contentId: P,
    version: "2.0.0",
    profile: "space-age",
    sessionId: open2.sessionId,
  });

  const open3 = unwrapOk(projectSa.open(structuredClone(contentSa)));
  assert.notEqual(open3.sessionId, open2.sessionId);
  assert.notEqual(open3.sessionId, S1);
  assertUuid(open3.sessionId, "session S3");
  assert.equal(open3.projectId, P);
  assert.equal(open3.projectRevision, 0);
  assertContentAIndependent(open3.content, { id: P, profile: "space-age", factorioVersion: "2.0.0" });
  assertDocumentsIndependently(open3);
  assertSnapshotABaseline(open3, {
    contentId: P,
    version: "2.0.0",
    profile: "space-age",
    sessionId: open3.sessionId,
  });
  const poisonedOpen3 = structuredClone(open3);
  poisonedOpen3.documents[2].documentRevision = 1;
  assert.throws(
    () => assertSnapshotABaseline(poisonedOpen3, {
      contentId: P,
      version: "2.0.0",
      profile: "space-age",
      sessionId: open3.sessionId,
    }),
    { code: "ERR_ASSERTION" },
  );

  const open4 = unwrapOk(projectBase.open(structuredClone(content)));
  assertFault(projectBase.snapshot(R1), "stale");
  assertSnapshotABaseline(open4, {
    contentId: P,
    version,
    profile: "base",
    sessionId: open4.sessionId,
  });
  assertDistinctSessions(S1, open2.sessionId, open3.sessionId, open4.sessionId);
  const poisonedOpen4 = structuredClone(open4);
  poisonedOpen4.documents.pop();
  assert.throws(
    () => assertSnapshotABaseline(poisonedOpen4, {
      contentId: P,
      version,
      profile: "base",
      sessionId: open4.sessionId,
    }),
    { code: "ERR_ASSERTION" },
  );
  const poisonedOpen4Revision = structuredClone(open4);
  poisonedOpen4Revision.projectRevision = 1;
  assert.throws(
    () => assertSnapshotABaseline(poisonedOpen4Revision, {
      contentId: P,
      version,
      profile: "base",
      sessionId: open4.sessionId,
    }),
    { code: "ERR_ASSERTION" },
  );
});

test("PD-04", async (t) => {
  const { project, version } = await acquireProject(t, "PD-04");
  const { snapshot: snap0, R0, content: baseContent } = await openSessionA(project, randomUUID(), version);

  const makeB = () => structuredClone(baseContent);
  const variants = [
    ["content без id", (b) => { delete b.id; }],
    ["content без name", (b) => { delete b.name; }],
    ["content без profile", (b) => { delete b.profile; }],
    ["content без factorioVersion", (b) => { delete b.factorioVersion; }],
    ["content без tree", (b) => { delete b.tree; }],
    ["content extra", (b) => { b.extra = true; }],
    ["folder без name", (b) => { delete b.tree[0].name; }],
    ["folder без children", (b) => { delete b.tree[0].children; }],
    ["section без name", (b) => { delete b.tree[1].name; }],
    ["section без configuration", (b) => { delete b.tree[1].configuration; }],
    ["folder extra", (b) => { b.tree[0].children[1].extra = 1; }],
    ["section extra", (b) => { b.tree[1].extra = true; }],
    ["bad uuid", (b) => { b.id = "not-uuid"; }],
    ["bad profile", (b) => { b.profile = "mars"; }],
    ['factorioVersion ""', (b) => { b.factorioVersion = ""; }],
    ["bad type", (b) => { b.tree[1].type = "network"; }],
    ["bad scope", (b) => { b.tree[1].scope = "mars"; }],
    ["bad children", (b) => { b.tree[0].children = "x"; }],
    ["text null", (b) => { b.tree[0].children[0].configuration = null; }],
    ["text number", (b) => { b.tree[0].children[0].events = 7; }],
    ["s1 events missing", (b) => { delete b.tree[1].events; }],
    ["s1 events null", (b) => { b.tree[1].events = null; }],
    ["s1 events number", (b) => { b.tree[1].events = 0; }],
  ];
  for (const [, mutate] of variants) {
    const candidate = makeB();
    candidate.id = randomUUID();
    candidate.name = DEMO_NAME_B;
    mutate(candidate);
    assertFault(project.open(candidate), "invalid-input");
    await assertActiveAUnchanged(project, R0, snap0.projectId, version);
  }
});

test("PD-05", async (t) => {
  const { project, version } = await acquireProject(t, "PD-05", counterexampleDuplicateIdAccepted);
  const { R0, content: baseContent, snapshot: snap0 } = await openSessionA(project, randomUUID(), version);
  const base = () => {
    const c = structuredClone(baseContent);
    c.id = randomUUID();
    c.name = DEMO_NAME_B;
    return c;
  };
  const invalidTree = [
    ["tree []", (c) => { c.tree = []; }],
    ["только f6", (c) => { c.tree = [c.tree[0].children[1]]; }],
    ["цикл f2", (c) => { c.tree[0].children.push(c.tree[0]); }],
    ["s0", (c) => { c.tree[1].id = "s0"; }],
    ["s01", (c) => { c.tree[1].id = "s01"; }],
    ["f1 у раздела", (c) => { c.tree[1].id = "f1"; }],
    ["f0 у папки", (c) => { c.tree[0].id = "f0"; }],
    ["f01", (c) => { c.tree[0].id = "f01"; }],
    ["s2 у папки", (c) => { c.tree[0].id = "s2"; }],
  ];
  const duplicate = [
    ["dup s9/s1", (c) => { c.tree[1].id = "s9"; }],
    ["dup f2/f6", (c) => { c.tree[0].children[1].id = "f2"; }],
  ];
  for (const [, mutate] of invalidTree) {
    const c = base();
    mutate(c);
    assertFault(project.open(c), "invalid-input");
    await assertActiveAUnchanged(project, R0, snap0.projectId, version);
  }
  for (const [, mutate] of duplicate) {
    const c = base();
    mutate(c);
    assertFault(project.open(c), "duplicate-id");
    await assertActiveAUnchanged(project, R0, snap0.projectId, version);
  }
});

test("PD-06", async (t) => {
  const { project, version } = await acquireProject(t, "PD-06");
  const { R0, content: baseContent, snapshot: snap0 } = await openSessionA(project, randomUUID(), version);
  const makeB = () => {
    const c = structuredClone(baseContent);
    c.id = randomUUID();
    c.name = DEMO_NAME_B;
    return c;
  };
  for (const valid of SECTION_NAME_VALID) {
    const { project: fresh } = await acquireProject(t, `PD-06-valid-${valid}`);
    const base = await openSessionA(fresh, randomUUID(), version);
    const c = structuredClone(base.content);
    c.id = randomUUID();
    c.name = DEMO_NAME_B;
    c.tree[1].name = valid;
    assert.equal(unwrapOk(fresh.open(c)).content.tree[1].name, valid);
  }
  for (const [, bad] of SECTION_NAME_INVALID) {
    const c = makeB();
    c.tree[1].name = bad;
    assertFault(project.open(c), "invalid-name");
    await assertActiveAUnchanged(project, R0, snap0.projectId, version);
  }
  for (const dup of ["North", "NORTH"]) {
    const c = makeB();
    c.tree[1].name = dup;
    assertFault(project.open(c), "duplicate-name");
    await assertActiveAUnchanged(project, R0, snap0.projectId, version);
  }

  const { project: freshName } = await acquireProject(t, "PD-06-ws-project-valid");
  const cWsProject = buildContentTemplate({
    id: randomUUID(),
    name: "  tabs \t",
    profile: "base",
    factorioVersion: version,
  });
  assert.equal(unwrapOk(freshName.open(cWsProject)).content.name, "  tabs \t");
  const badWsProject = makeB();
  badWsProject.name = "   ";
  assertFault(project.open(badWsProject), "invalid-name");
  await assertActiveAUnchanged(project, R0, snap0.projectId, version);

  const { project: freshFolder } = await acquireProject(t, "PD-06-ws-folder-valid");
  const cWsFolder = buildContentTemplate({
    id: randomUUID(),
    name: DEMO_NAME_B,
    profile: "base",
    factorioVersion: version,
  });
  cWsFolder.tree[0].name = " edge ";
  assert.equal(unwrapOk(freshFolder.open(cWsFolder)).content.tree[0].name, " edge ");
  const badWsFolder = makeB();
  badWsFolder.tree[0].name = "\t  ";
  assertFault(project.open(badWsFolder), "invalid-name");
  await assertActiveAUnchanged(project, R0, snap0.projectId, version);
  assertFault(project.create({ name: "   " }), "invalid-name");
});

test("PD-07", async (t) => {
  const { project, version } = await acquireProject(t, "PD-07");
  const P = randomUUID();
  const { R0, content: baseContent } = await openSessionA(project, P, version);

  const evilEvents = `globalThis.${OBSERVER_MARK}=1;//`;
  const makeCandidate = () => {
    const c = structuredClone(baseContent);
    c.id = randomUUID();
    c.name = DEMO_NAME_B;
    c.tree[0].children[0].events = evilEvents;
    c.tree[0].children[0].configuration = "Constant({";
    return c;
  };

  const badText = makeCandidate();
  badText.tree[1].events = 1;
  assertFault(project.open(badText), "invalid-input");
  await assertActiveAUnchanged(project, R0, P, version);

  const badProfile = makeCandidate();
  badProfile.profile = "unknown";
  assertFault(project.open(badProfile), "invalid-input");
  await assertActiveAUnchanged(project, R0, P, version);

  assert.equal(globalThis[OBSERVER_MARK], undefined);
  const opened = unwrapOk(project.open(makeCandidate()));
  const RB = scopeFromSnapshot(opened);
  assert.equal(opened.content.tree[0].children[0].events, evilEvents);
  assert.equal(opened.content.tree[0].children[0].configuration, "Constant({");
  assert.equal(globalThis[OBSERVER_MARK], undefined);

  const snapB = unwrapOk(project.snapshot(RB));
  assert.equal(globalThis[OBSERVER_MARK], undefined);
  const eventsLen = evilEvents.length;
  const readEvents = unwrapOk(project.read({
    ...RB,
    sectionId: "s9",
    kind: "events",
    from: 0,
    to: eventsLen,
  }));
  assert.equal(readEvents.text, evilEvents);
  assert.equal(globalThis[OBSERVER_MARK], undefined);

  globalThis[OBSERVER_MARK] = "probe";
  assert.equal(globalThis[OBSERVER_MARK], "probe");
  delete globalThis[OBSERVER_MARK];
  assert.equal(globalThis[OBSERVER_MARK], undefined);
  assert.deepEqual(snapB.content.tree[0].children[0].events, evilEvents);

  assertFault(project.read({
    ...R0,
    sectionId: "s9",
    kind: "events",
    from: 0,
    to: S9_EVENTS.length,
  }), "stale");
});

test("PD-08", async (t) => {
  const { project, version } = await acquireProject(t, "PD-08");
  const { R0, snapshot: snap0 } = await openSessionA(project, randomUUID(), version);
  const spans = [
    ["s9 [0,4)", { sectionId: "s9", kind: "configuration", from: 0, to: 4 }, S9_CONFIGURATION],
    ["s9 [1,3)", { sectionId: "s9", kind: "configuration", from: 1, to: 3 }, "😀"],
    ["s9 [0,0)", { sectionId: "s9", kind: "configuration", from: 0, to: 0 }, ""],
    ["s9 [4,4)", { sectionId: "s9", kind: "configuration", from: 4, to: 4 }, ""],
    ["s1 [0,0)", { sectionId: "s1", kind: "events", from: 0, to: 0 }, ""],
  ];
  for (const [, span, text] of spans) {
    const out = unwrapOk(project.read({ ...R0, ...span }));
    assertReadResult(out, {
      sectionId: span.sectionId,
      kind: span.kind,
      documentRevision: 0,
      from: span.from,
      to: span.to,
      text,
    });
  }
  assertFault(project.read({
    ...R0,
    sectionId: "s1",
    kind: "events",
    from: 0,
    to: 1,
  }), "invalid-input");
  await assertActiveAUnchanged(project, R0, snap0.projectId, version);
});

test("PD-09", async (t) => {
  const catalog = await openCatalogProfile("base");
  const createProject = await loadCreateProject(
    t,
    "PD-09",
    () => assert.equal(catalog.version, "2.1.24"),
    counterexampleReadAddressPoisoned,
  );
  const project = unwrapOk(createProject({ version: catalog.version }));
  const { R0, snapshot: snap0 } = await openSessionA(project, randomUUID(), catalog.version);
  const baseline = assertBaselineS9Configuration(project, R0);
  assert.throws(() => counterexampleReadKindOnBaseline(baseline), { code: "ERR_ASSERTION" });
  const baselineRead = {
    sectionId: "s9",
    kind: "configuration",
    documentRevision: 0,
    from: 0,
    to: 4,
    text: baseline.text,
  };

  const invalidSpans = [
    [2, 3],
    [1, 2],
    [2, 2],
    [3, 1],
    [0, 5],
  ];
  for (const [from, to] of invalidSpans) {
    assertFault(project.read(baseReadS9Configuration(R0, { from, to })), "invalid-input");
    assertReadResult(unwrapOk(project.read(baseReadS9Configuration(R0))), baselineRead);
  }

  const bad = [
    ["from -1", { from: -1, to: 1 }],
    ["to 1.5", { from: 0, to: 1.5 }],
    ["from строка", { from: "0", to: 1 }],
    ["to строка", { from: 0, to: "1" }],
    ["from MAX+1", { from: Number.MAX_SAFE_INTEGER + 1, to: 1 }],
    ["to MAX+1", { from: 0, to: Number.MAX_SAFE_INTEGER + 1 }],
    ['kind "code"', { kind: "code" }],
    ["section f2", { sectionId: "f2", from: 0, to: 1 }],
    ["section s99", { sectionId: "s99", from: 0, to: 1 }],
  ];
  for (const [, span] of bad) {
    const request = baseReadS9Configuration(R0, span);
    assertFault(
      project.read(request),
      span.sectionId === "s99" ? "unknown-id" : "invalid-input",
    );
    assertReadResult(unwrapOk(project.read(baseReadS9Configuration(R0))), baselineRead);
  }
  await assertActiveAUnchanged(project, R0, snap0.projectId, catalog.version);
});

test("PD-10", async (t) => {
  const { project, version } = await acquireProject(t, "PD-10");
  const { R0 } = await openSessionA(project, randomUUID(), version);
  const rootPages = [
    [0, 1, ["f2"]],
    [1, 1, ["s1"]],
    [2, 1, []],
    [3, 1, []],
  ];
  for (const [offset, limit, ids] of rootPages) {
    const page = unwrapOk(project.children({ ...R0, parentId: null, offset, limit }));
    assert.equal(page.total, 2);
    assert.deepEqual(page.items.map((n) => n.id), ids);
    for (const item of page.items) {
      assert.equal(item.configuration, undefined);
      assert.equal(item.events, undefined);
      assert.equal(item.children, undefined);
    }
    if (offset === 1 && limit === 1) {
      assertSectionNodeInfo(page.items[0], {
        id: "s1",
        name: "Main",
        parentId: null,
        scope: "local",
      });
    }
  }
  const f2 = unwrapOk(project.children({ ...R0, parentId: "f2", offset: 0, limit: 3 }));
  assertChildrenPage(f2, independentChildrenF2Page(3));

  const f2Root = unwrapOk(project.children({ ...R0, parentId: null, offset: 0, limit: 1 })).items[0];
  assertFolderNodeInfo(f2Root, { id: "f2", name: WAREHOUSE_NAME, parentId: null, childCount: 2 });

  const f6 = unwrapOk(project.children({ ...R0, parentId: "f6", offset: 0, limit: 1 }));
  assert.equal(f6.total, 0);
  assert.equal(f6.items.length, 0);
});

test("PD-11", async (t) => {
  const { project, version } = await acquireProject(t, "PD-11");
  const { R0 } = await openSessionA(project, randomUUID(), version);
  assertFault(project.children({ ...R0, parentId: "f99", offset: 0, limit: 1 }), "invalid-parent");
  assertFault(project.children({ ...R0, parentId: "s1", offset: 0, limit: 1 }), "invalid-parent");

  const parentCases = [null, "f2"];
  const badNums = [
    ["offset -1", { offset: -1, limit: 1 }],
    ["offset 0.5", { offset: 0.5, limit: 1 }],
    ["offset строка", { offset: "0", limit: 1 }],
    ["offset MAX+1", { offset: Number.MAX_SAFE_INTEGER + 1, limit: 1 }],
    ["limit 0", { offset: 0, limit: 0 }],
    ["limit 0.5", { offset: 0, limit: 0.5 }],
    ["limit строка", { offset: 0, limit: "1" }],
    ["limit MAX+1", { offset: 0, limit: Number.MAX_SAFE_INTEGER + 1 }],
    ["limit -1", { offset: 0, limit: -1 }],
  ];
  for (const parentId of parentCases) {
    for (const [, nums] of badNums) {
      assertFault(project.children({ ...R0, parentId, ...nums }), "invalid-input");
    }
  }

  const bigOffset = unwrapOk(project.children({
    ...R0,
    parentId: null,
    offset: Number.MAX_SAFE_INTEGER,
    limit: 1,
  }));
  assert.equal(bigOffset.items.length, 0);
  const bigLimit = unwrapOk(project.children({
    ...R0,
    parentId: null,
    offset: 0,
    limit: Number.MAX_SAFE_INTEGER,
  }));
  assert.equal(bigLimit.items.length, 2);

  const north = unwrapOk(project.findSection({ ...R0, name: "North" }));
  assert.ok(north);
  assert.equal(north.id, "s9");
  assert.equal(north.parentId, "f2");
  assertSectionNodeInfo(north, { id: "s9", name: "North", parentId: "f2", scope: "global" });
  for (const name of ["NORTH", ARCHIVE_NAME, "missing"]) {
    assert.equal(unwrapOk(project.findSection({ ...R0, name })), null);
  }
});

test("PD-12", async (t) => {
  const { project, version } = await acquireProject(t, "PD-12", counterexampleStaleMislabeled);
  const P = randomUUID();
  const { R0, content } = await openSessionA(project, P, version);

  const calls = [
    ["snapshot", (addr) => project.snapshot(addr)],
    ["read", (addr) => project.read({ ...addr, sectionId: "s9", kind: "configuration", from: 0, to: 4 })],
    ["children", (addr) => project.children({ ...addr, parentId: null, offset: 0, limit: 1 })],
    ["findSection", (addr) => project.findSection({ ...addr, name: "North" })],
  ];

  const staleAddrs = [
    { ...R0, projectId: randomUUID() },
    { ...R0, sessionId: randomUUID() },
    { ...R0, projectRevision: 1 },
    { ...R0, projectRevision: Number.MAX_SAFE_INTEGER },
  ];
  for (const [, call] of calls) {
    for (const addr of staleAddrs) {
      assertFault(call(addr), "stale");
    }
    assertFault(call({ ...R0, projectRevision: -1 }), "invalid-input");
    assertFault(call({ ...R0, projectRevision: 1.5 }), "invalid-input");
    assertFault(call({ ...R0, projectRevision: "1" }), "invalid-input");
    assertFault(call({ ...R0, projectRevision: Number.MAX_SAFE_INTEGER + 1 }), "invalid-input");
    assertFault(call({ ...R0, projectId: "not-uuid" }), "invalid-input");
    assertFault(call({ ...R0, extra: true }), "invalid-input");
    const { sessionId, ...noSession } = R0;
    assertFault(call(noSession), "invalid-input");
    const { projectRevision, ...noRevision } = R0;
    assertFault(call(noRevision), "invalid-input");
    const { projectId, ...noProjectId } = R0;
    assertFault(call(noProjectId), "invalid-input");
  }
  assertFault(project.read({ ...R0, sectionId: "s9", kind: "configuration", from: 0 }), "invalid-input");
  const { to, ...readNoTo } = { ...R0, sectionId: "s9", kind: "configuration", from: 0, to: 4 };
  assertFault(project.read(readNoTo), "invalid-input");
  const { limit, ...childrenNoLimit } = { ...R0, parentId: null, offset: 0, limit: 1 };
  assertFault(project.children(childrenNoLimit), "invalid-input");
  const { name, ...findNoName } = { ...R0, name: "North" };
  assertFault(project.findSection(findNoName), "invalid-input");

  const second = unwrapOk(project.open(structuredClone(content)));
  const R1 = scopeFromSnapshot(second);
  assert.notEqual(R1.sessionId, R0.sessionId);
  for (const [, call] of calls) {
    assertFault(call(R0), "stale");
  }
  assert.equal(unwrapOk(project.read({
    ...R1,
    sectionId: "s9",
    kind: "configuration",
    from: 0,
    to: 4,
  })).text, S9_CONFIGURATION);
  assert.equal(unwrapOk(project.read({
    ...R1,
    sectionId: "s9",
    kind: "events",
    from: 0,
    to: S9_EVENTS.length,
  })).text, S9_EVENTS);
  assert.equal(unwrapOk(project.read({
    ...R1,
    sectionId: "s1",
    kind: "configuration",
    from: 0,
    to: 0,
  })).text, "");
  assert.equal(unwrapOk(project.read({
    ...R1,
    sectionId: "s1",
    kind: "events",
    from: 0,
    to: 0,
  })).text, "");
});

test("PD-13", async (t) => {
  const baseCtx = await acquireProject(t, "PD-13-A");
  const otherCtx = await acquireProject(t, "PD-13-B");
  const instanceA = baseCtx.project;
  const instanceB = otherCtx.project;
  const version = baseCtx.version;
  const P = randomUUID();
  const source = buildContentTemplate({ id: P, name: DEMO_NAME_A, profile: "base", factorioVersion: version });
  const liveOpen = unwrapOk(instanceA.open(source));
  const R0 = scopeFromSnapshot(liveOpen);
  const liveSnap = unwrapOk(instanceA.snapshot(R0));
  const liveRead = unwrapOk(instanceA.read({
    ...R0,
    sectionId: "s9",
    kind: "configuration",
    from: 0,
    to: 4,
  }));
  const liveChildren = unwrapOk(instanceA.children({ ...R0, parentId: "f2", offset: 0, limit: 2 }));
  const liveFind = unwrapOk(instanceA.findSection({ ...R0, name: "North" }));

  assert.deepEqual(liveOpen, liveSnap, "open и snapshot на одной R0 дают один Snapshot");
  assertSnapshotABaseline(liveSnap, {
    contentId: P,
    version,
    profile: "base",
    sessionId: R0.sessionId,
  });

  assert.throws(() => counterexampleSnapshotContentExtra(), { code: "ERR_ASSERTION" });
  assertSnapshotDtoCloneGuard(liveSnap);
  assertReadDtoCloneGuard(liveRead);
  assertChildrenDtoCloneGuard(liveChildren);
  assertFindDtoCloneGuard(liveFind);
  const expectedChildrenF2 = independentChildrenF2Page(2);
  const expectedFindNorth = independentFindNorthNodeInfo();

  source.name = "mutated";
  source.tree[0].children[0].configuration = "ZZ";
  source.tree.reverse();

  const assertAStillBaseline = () => {
    assertSnapshotABaseline(unwrapOk(instanceA.snapshot(R0)), {
      contentId: P,
      version,
      profile: "base",
      sessionId: R0.sessionId,
    });
    assertReadResult(
      unwrapOk(instanceA.read({
        ...R0,
        sectionId: "s9",
        kind: "configuration",
        from: 0,
        to: 4,
      })),
      {
        sectionId: "s9",
        kind: "configuration",
        documentRevision: 0,
        from: 0,
        to: 4,
        text: independentReadExpectations().s9configuration.text,
      },
    );
    assertChildrenPage(
      unwrapOk(instanceA.children({ ...R0, parentId: "f2", offset: 0, limit: 2 })),
      expectedChildrenF2,
    );
    assert.deepEqual(unwrapOk(instanceA.findSection({ ...R0, name: "North" })), expectedFindNorth);
  };

  tryTamperLiveDto(() => {
    liveOpen.content.name = "mutated-open";
  });
  assertAStillBaseline();

  tryTamperLiveDto(() => {
    liveOpen.projectRevision = 9;
  });
  assertAStillBaseline();

  tryTamperLiveDto(() => {
    liveOpen.documents[0].documentRevision = 9;
  });
  assertAStillBaseline();

  tryTamperLiveDto(() => {
    liveSnap.content.name = "mutated-snap";
  });
  assertAStillBaseline();

  tryTamperLiveDto(() => {
    liveSnap.documents[1].documentRevision = 9;
  });
  assertAStillBaseline();

  Object.freeze(liveSnap.content);
  tryTamperLiveDto(() => {
    liveSnap.content.name = "frozen-content";
  });
  tryTamperLiveDto(() => {
    liveSnap.documents[0].documentRevision = 88;
  });
  assertAStillBaseline();

  tryTamperLiveDto(() => {
    liveRead.text = "mutated-read";
  });
  assertAStillBaseline();

  tryTamperLiveDto(() => {
    liveRead.documentRevision = 9;
  });
  assertAStillBaseline();

  tryTamperLiveDto(() => {
    liveChildren.items[1].childCount = 9;
  });
  assertAStillBaseline();

  tryTamperLiveDto(() => {
    liveChildren.total = 99;
  });
  assertAStillBaseline();

  tryTamperLiveDto(() => {
    liveFind.scope = "local";
  });
  assertAStillBaseline();

  tryTamperLiveDto(() => {
    liveFind.parentId = "f99";
  });
  assertAStillBaseline();

  const B = buildContentTemplate({
    id: randomUUID(),
    name: DEMO_NAME_B,
    profile: "base",
    factorioVersion: version,
  });
  const openB = unwrapOk(instanceB.open(B));
  const RB = scopeFromSnapshot(openB);
  assertSnapshotABaseline(unwrapOk(instanceB.snapshot(RB)), {
    contentId: B.id,
    version,
    profile: "base",
    name: DEMO_NAME_B,
  });
  assert.notEqual(B.id, P);
  assert.equal(unwrapOk(instanceB.findSection({ ...RB, name: "North" })).parentId, "f2");
  assertSnapshotABaseline(unwrapOk(instanceA.snapshot(R0)), {
    contentId: P,
    version,
    profile: "base",
    sessionId: R0.sessionId,
  });
});