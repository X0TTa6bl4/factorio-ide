import assert from "node:assert/strict";
import test from "node:test";
import {
  assertEh00CorruptedExampleStillDetectable,
  applyEditsFromEnd,
  applyUndoGroups,
  assertEh00DirectedSelection,
  assertEh00UndoEdits,
  assertEh00UndoGroupOrder,
} from "../../fixtures/editor/eh00-observer.mjs";
import {
  BASE_LEN_F,
  BASE_TEXT_F,
  EH03_FORWARD_EDITS,
  EH03_REDO_EDITS,
  EH03_UNDO_EDITS,
  EH03_UNDO_GROUP_ORDER,
  EH03_UNDO_VIEW,
  TEXT_AFTER_EH03_FORWARD,
  utf16Length,
  VIEW_ANCHOR5_HEAD1_SCROLL,
  VIEW_CARET5,
  ZERO_VIEW,
  EH06_AFTER_REDO_ABC,
  EH06_AFTER_REDO_AXBC,
  EH06_AFTER_UNDO_EMPTY,
  EH06_AFTER_UNDO_X,
  EH06_AFTER_X,
  EH06_VIEW_AFTER_UNDO_TYPING,
  EH06_VIEW_AFTER_UNDO_X,
  EH06_VIEW_AFTER_REDO_ABC,
  EH06_VIEW_AFTER_X,
  EH06_VIEW_CARET1_SCROLL7,
  EH07_AFTER_ALL_UNDOS,
  EH07_UNDO_EXPECTATIONS,
  EH08_AFTER_D,
  EH08_AFTER_UNDO_C,
  EH08_AFTER_UNDO_D,
  EH08_VIEW_AFTER_UNDO_C,
  EH08_VIEW_AFTER_D,
  eh09LocalSeqAfterInsertions,
  eh09TextAfterInsertions,
  EH10_EVT_UNDO_AFTER,
  cloneView,
} from "../../fixtures/editor/history-expectations.mjs";
import {
  assertEditorCaptureState,
  assertFault,
  assertReadOk,
  assertUnchangedAfterFault,
  attachDescriptor,
  captureTextState,
  findDocument,
  loadEditorModule,
  newOperationId,
  openEditorSession,
  openProjectSnapshotWithBaseF,
  projectReadRequest,
  readRevisionAfterApply,
  redoOnce,
  runRedoWithExpectations,
  runUndoWithExpectations,
  textPatch,
  undoOnce,
  unwrapOk,
} from "../../fixtures/editor/history-helpers.mjs";

const TREE_TWO_SECTIONS = [
  {
    id: "s1",
    type: "section",
    name: "Main",
    scope: "local",
    configuration: BASE_TEXT_F,
    events: BASE_TEXT_F,
  },
  {
    id: "s2",
    type: "section",
    name: "Aux",
    scope: "local",
    configuration: BASE_TEXT_F,
    events: BASE_TEXT_F,
  },
];

function assertDocRevisionZero(doc) {
  assert.equal(doc.documentRevision, 0);
}

function viewAfterInsertAt(pos, insert) {
  const next = pos + insert.length;
  return { anchor: next, head: next, scrollTop: 0, scrollLeft: 0 };
}

function assertEh03StateAfterInput(descriptor, doc) {
  const state = captureTextState(descriptor);
  assert.equal(state.text, TEXT_AFTER_EH03_FORWARD);
  assert.equal(state.localSeq, 1);
  assert.deepEqual(state.D, doc);
  assertDocRevisionZero(doc);
  return state;
}

test("EH-00", async () => {
  assertEh00CorruptedExampleStillDetectable();

  const { project, snapshot, scope, readR } = await openProjectSnapshotWithBaseF([
    {
      id: "s1",
      type: "section",
      name: "Main",
      scope: "local",
      configuration: BASE_TEXT_F,
      events: "",
    },
  ]);
  const doc = findDocument(snapshot, "s1", "configuration");
  assert.equal(
    unwrapOk(project.read(projectReadRequest(readR, doc, 0, BASE_LEN_F))).text,
    BASE_TEXT_F,
  );
  const applied = unwrapOk(
    project.apply({
      ...scope,
      operationId: newOperationId(),
      change: textPatch(doc, doc.documentRevision, EH03_FORWARD_EDITS),
    }),
  );
  assert.equal(applied.changed, true);
  const readRAfterApply = readRevisionAfterApply(scope, applied);
  const afterForwardLen = utf16Length(TEXT_AFTER_EH03_FORWARD);
  const readAfterApply = unwrapOk(
    project.read(projectReadRequest(readRAfterApply, doc, 0, afterForwardLen)),
  );
  assert.equal(readAfterApply.text, TEXT_AFTER_EH03_FORWARD);
  assert.equal(afterForwardLen, BASE_LEN_F);

  const observedUndo = {
    edits: structuredClone(EH03_UNDO_EDITS),
    groups: EH03_UNDO_GROUP_ORDER.map((group) => structuredClone(group)),
    directedView: cloneView(VIEW_ANCHOR5_HEAD1_SCROLL),
  };
  assertEh00UndoEdits(observedUndo.edits);
  assertEh00UndoGroupOrder(observedUndo.groups);
  assert.equal(applyUndoGroups(readAfterApply.text, observedUndo.groups), BASE_TEXT_F);

  const copyEdits = structuredClone(observedUndo.edits);
  assert.equal(applyEditsFromEnd(readAfterApply.text, copyEdits), BASE_TEXT_F);

  const badBoundary = structuredClone(observedUndo.edits);
  badBoundary[1].from = 3;
  assert.notEqual(applyEditsFromEnd(readAfterApply.text, badBoundary), BASE_TEXT_F);
  assert.throws(() => assertEh00UndoEdits(badBoundary), { code: "ERR_ASSERTION" });

  const badSelection = {
    ...observedUndo.directedView,
    anchor: observedUndo.directedView.head,
    head: observedUndo.directedView.anchor,
  };
  assert.throws(() => assertEh00DirectedSelection(badSelection), { code: "ERR_ASSERTION" });

  const badOrder = [...observedUndo.groups].reverse();
  assert.notEqual(applyUndoGroups(readAfterApply.text, badOrder), BASE_TEXT_F);
  assert.throws(() => assertEh00UndoGroupOrder(badOrder), { code: "ERR_ASSERTION" });
});

test("EH-01", async () => {
  const { editor, snapshot } = await openEditorSession({ tree: TREE_TWO_SECTIONS });
  const doc = findDocument(snapshot, "s1", "configuration");
  const { descriptor: descA } = attachDescriptor(editor, snapshot, "s1", "configuration", BASE_TEXT_F);
  const readZero = unwrapOk(descA.read({ from: 0, to: 0 }));
  assertReadOk(readZero, {
    from: 0,
    to: 0,
    text: "",
    length: BASE_LEN_F,
    view: ZERO_VIEW,
    doc,
    localSeq: 0,
  });
  const view = cloneView(VIEW_ANCHOR5_HEAD1_SCROLL);
  const { descriptor: descB } = attachDescriptor(editor, snapshot, "s1", "configuration", BASE_TEXT_F, view);
  const frag = unwrapOk(descB.read({ from: 1, to: 3 }));
  assert.equal(frag.text, "😀");
  assert.equal(frag.length, BASE_LEN_F);
  assert.deepEqual(frag.view, view);
  assert.equal(frag.view.anchor, 5);
  assert.equal(frag.view.head, 1);
  assert.notEqual(frag.view.anchor, frag.view.head);
  assert.equal(frag.view.scrollTop, 31);
  assert.equal(frag.view.scrollLeft, 8);
  assert.equal(frag.localSeq, 0);
  assert.deepEqual(unwrapOk(descB.detach()), view);
});

test("EH-02", async () => {
  const { editor, snapshot } = await openEditorSession({ tree: TREE_TWO_SECTIONS });
  const { descriptor } = attachDescriptor(editor, snapshot, "s1", "configuration", BASE_TEXT_F);
  const accepted = { anchor: 0, head: 5, scrollTop: 0, scrollLeft: 0 };
  assert.deepEqual(unwrapOk(descriptor.setView(accepted)), accepted);
  const before = captureTextState(descriptor);
  const invalidViews = [
    { anchor: 2, head: 5, scrollTop: 0, scrollLeft: 0 },
    { anchor: 0, head: -1, scrollTop: 0, scrollLeft: 0 },
    { anchor: 6, head: 5, scrollTop: 0, scrollLeft: 0 },
    { anchor: 0, head: 1.5, scrollTop: 0, scrollLeft: 0 },
    { anchor: 0, head: "x", scrollTop: 0, scrollLeft: 0 },
    { anchor: 0, head: 5, scrollTop: -1, scrollLeft: 0 },
    { anchor: 0, head: 5, scrollTop: 0, scrollLeft: 0, extra: 1 },
  ];
  for (const view of invalidViews) {
    assertFault(descriptor.setView(view), "invalid-input");
    assertUnchangedAfterFault(before, captureTextState(descriptor));
  }
});

test("EH-03", async () => {
  const { editor, snapshot } = await openEditorSession({ tree: TREE_TWO_SECTIONS });
  const { doc, descriptor } = attachDescriptor(editor, snapshot, "s1", "configuration", BASE_TEXT_F);
  assertDocRevisionZero(doc);
  unwrapOk(descriptor.input(EH03_FORWARD_EDITS, VIEW_CARET5, "typing"));
  const afterForward = assertEh03StateAfterInput(descriptor, doc);

  const undoPrepared = unwrapOk(descriptor.undo(doc));
  assert.deepEqual(undoPrepared.edits, EH03_UNDO_EDITS);
  assert.deepEqual(undoPrepared.view, EH03_UNDO_VIEW);
  unwrapOk(descriptor.input(undoPrepared.edits, undoPrepared.view, "undo"));
  const afterUndo = captureTextState(descriptor);
  assert.equal(afterUndo.text, BASE_TEXT_F);
  assert.equal(afterUndo.localSeq, 2);
  assert.deepEqual(afterUndo.D, doc);
  assert.deepEqual(afterUndo.view, EH03_UNDO_VIEW);

  const redoPrepared = unwrapOk(descriptor.redo(doc));
  assert.deepEqual(redoPrepared.edits, EH03_REDO_EDITS);
  assert.deepEqual(redoPrepared.view, VIEW_CARET5);
  unwrapOk(descriptor.input(redoPrepared.edits, redoPrepared.view, "redo"));
  const afterRedo = captureTextState(descriptor);
  assert.equal(afterRedo.text, TEXT_AFTER_EH03_FORWARD);
  assert.equal(afterRedo.localSeq, 3);
  assert.deepEqual(afterRedo.D, doc);
  assert.deepEqual(afterRedo.view, VIEW_CARET5);
});

test("EH-04", async () => {
  const { editor, snapshot } = await openEditorSession({ tree: TREE_TWO_SECTIONS });
  const { descriptor } = attachDescriptor(editor, snapshot, "s1", "configuration", BASE_TEXT_F);
  const baseline = captureTextState(descriptor);

  assertFault(
    descriptor.input(
      [
        { from: 0, to: 1, insert: "Z" },
        { from: 5, to: 6, insert: "x" },
      ],
      ZERO_VIEW,
      "typing",
    ),
    "invalid-input",
  );
  assertUnchangedAfterFault(baseline, captureTextState(descriptor));

  const rejections = [
    [{ from: 5, to: 6, insert: "x" }],
    [{ from: 1, to: 2, insert: "x" }, { from: 1, to: 3, insert: "y" }],
    [{ from: 1, to: 2, insert: "x" }, { from: 1, to: 2, insert: "y" }],
    [{ from: 3, to: 5, insert: "x" }, { from: 0, to: 1, insert: "y" }],
    [{ from: 2, to: 3, insert: "x" }],
    [],
    [{ from: 0, to: 1, insert: "Z" }],
  ];
  for (let index = 0; index < rejections.length; index += 1) {
    const edits = rejections[index];
    const origin = index === rejections.length - 1 ? "undo" : "typing";
    assertFault(descriptor.input(edits, ZERO_VIEW, origin), "invalid-input");
    assertUnchangedAfterFault(baseline, captureTextState(descriptor));
  }

  const badView = { anchor: 0, head: 99, scrollTop: 0, scrollLeft: 0 };
  assertFault(descriptor.input([{ from: 0, to: 1, insert: "Z" }], badView, "typing"), "invalid-input");
  assertUnchangedAfterFault(baseline, captureTextState(descriptor));

  const good = [{ from: 0, to: 1, insert: "Z" }];
  unwrapOk(descriptor.input(good, viewAfterInsertAt(0, "Z"), "typing"));
  assert.equal(captureTextState(descriptor).localSeq, 1);
});

test("EH-05", async () => {
  const { editor, snapshot } = await openEditorSession({ tree: TREE_TWO_SECTIONS });
  const doc = findDocument(snapshot, "s1", "configuration");
  const { descriptor } = attachDescriptor(editor, snapshot, "s1", "configuration", "", ZERO_VIEW);
  let state = captureTextState(descriptor);
  assert.equal(state.text, "");
  assert.equal(state.length, 0);
  for (const ch of ["Я", "\n"]) {
    const at = state.length;
    unwrapOk(
      descriptor.input(
        [{ from: at, to: at, insert: ch }],
        viewAfterInsertAt(at, ch),
        "typing",
      ),
    );
    state = captureTextState(descriptor);
  }
  const withText = state.text;
  unwrapOk(
    descriptor.input([{ from: 0, to: state.length, insert: "" }], ZERO_VIEW, "typing"),
  );
  state = captureTextState(descriptor);
  assert.equal(state.text, "");
  unwrapOk(descriptor.input([{ from: 0, to: 0, insert: withText }], viewAfterInsertAt(0, withText), "typing"));
  state = captureTextState(descriptor);
  assert.equal(state.text, withText);
  const emptyEdge = unwrapOk(descriptor.read({ from: 0, to: 0 }));
  assert.equal(emptyEdge.text, "");
  assert.equal(emptyEdge.length, state.length);
  const endEdge = unwrapOk(descriptor.read({ from: state.length, to: state.length }));
  assert.equal(endEdge.text, "");
  assert.equal(endEdge.length, state.length);
  assert.deepEqual(emptyEdge.D, doc);
});

test("EH-06", async () => {
  const { editor, snapshot } = await openEditorSession({ tree: TREE_TWO_SECTIONS });
  const { doc, descriptor } = attachDescriptor(editor, snapshot, "s1", "configuration", "", ZERO_VIEW);
  unwrapOk(
    descriptor.input(
      [{ from: 0, to: 0, insert: "a" }],
      { anchor: 1, head: 1, scrollTop: 0, scrollLeft: 0 },
      "typing",
    ),
  );
  unwrapOk(descriptor.setView({ anchor: 1, head: 1, scrollTop: 7, scrollLeft: 0 }));
  unwrapOk(
    descriptor.input(
      [{ from: 1, to: 1, insert: "b" }],
      { anchor: 2, head: 2, scrollTop: 7, scrollLeft: 0 },
      "typing",
    ),
  );
  const afterB = captureTextState(descriptor);
  assert.equal(afterB.text, "ab");
  assert.equal(afterB.view.anchor, 2);
  assert.equal(afterB.view.head, 2);
  assert.equal(afterB.view.scrollTop, 7);
  unwrapOk(
    descriptor.input(
      [{ from: 2, to: 2, insert: "c" }],
      { anchor: 3, head: 3, scrollTop: 7, scrollLeft: 0 },
      "typing",
    ),
  );
  assert.equal(captureTextState(descriptor).text, "abc");
  unwrapOk(descriptor.setView(EH06_VIEW_CARET1_SCROLL7));
  unwrapOk(
    descriptor.input(
      [{ from: 1, to: 1, insert: "X" }],
      EH06_VIEW_AFTER_X,
      "typing",
    ),
  );
  const afterX = captureTextState(descriptor);
  assert.equal(afterX.text, EH06_AFTER_X.text);
  assert.equal(afterX.localSeq, EH06_AFTER_X.localSeq);
  assert.deepEqual(afterX.view, EH06_VIEW_AFTER_X);
  assert.deepEqual(afterX.D, doc);
  runUndoWithExpectations(descriptor, doc, {
    text: EH06_AFTER_UNDO_X.text,
    localSeq: EH06_AFTER_UNDO_X.localSeq,
    afterView: EH06_VIEW_AFTER_UNDO_X,
  });
  runUndoWithExpectations(descriptor, doc, {
    text: EH06_AFTER_UNDO_EMPTY.text,
    localSeq: EH06_AFTER_UNDO_EMPTY.localSeq,
    afterView: EH06_VIEW_AFTER_UNDO_TYPING,
  });
  runRedoWithExpectations(descriptor, doc, {
    text: EH06_AFTER_REDO_ABC.text,
    localSeq: EH06_AFTER_REDO_ABC.localSeq,
    afterView: EH06_VIEW_AFTER_REDO_ABC,
  });
  runRedoWithExpectations(descriptor, doc, {
    text: EH06_AFTER_REDO_AXBC.text,
    localSeq: EH06_AFTER_REDO_AXBC.localSeq,
    afterView: EH06_VIEW_AFTER_X,
  });
});

test("EH-07", async () => {
  const { editor, snapshot } = await openEditorSession({ tree: TREE_TWO_SECTIONS });
  const { doc, descriptor } = attachDescriptor(editor, snapshot, "s1", "configuration", "", ZERO_VIEW);
  unwrapOk(
    descriptor.input([{ from: 0, to: 0, insert: "a" }], { anchor: 1, head: 1, scrollTop: 0, scrollLeft: 0 }, "typing"),
  );
  unwrapOk(
    descriptor.input([{ from: 1, to: 1, insert: "b" }], { anchor: 2, head: 2, scrollTop: 0, scrollLeft: 0 }, "typing"),
  );
  unwrapOk(descriptor.setView({ anchor: 2, head: 0, scrollTop: 0, scrollLeft: 0 }));
  unwrapOk(
    descriptor.input(
      [{ from: 0, to: 2, insert: "c" }],
      { anchor: 1, head: 1, scrollTop: 0, scrollLeft: 0 },
      "typing",
    ),
  );
  const steps = [
    { edits: [{ from: 1, to: 1, insert: "de" }], view: { anchor: 3, head: 3, scrollTop: 0, scrollLeft: 0 }, origin: "paste" },
    { edits: [{ from: 3, to: 3, insert: "界" }], view: { anchor: 4, head: 4, scrollTop: 0, scrollLeft: 0 }, origin: "ime" },
    { edits: [{ from: 3, to: 3, insert: "[]" }], view: { anchor: 4, head: 4, scrollTop: 0, scrollLeft: 0 }, origin: "completion" },
    {
      edits: [{ from: 0, to: 1, insert: "x" }, { from: 2, to: 3, insert: "y" }],
      view: { anchor: 1, head: 1, scrollTop: 0, scrollLeft: 0 },
      origin: "format",
    },
  ];
  for (const step of steps) {
    unwrapOk(descriptor.input(step.edits, step.view, step.origin));
  }
  for (let i = 0; i < EH07_UNDO_EXPECTATIONS.length; i += 1) {
    runUndoWithExpectations(descriptor, doc, EH07_UNDO_EXPECTATIONS[i]);
    if (i === 4) {
      assert.equal(captureTextState(descriptor).text, "ab");
      assert.equal(captureTextState(descriptor).view.anchor, 2);
      assert.equal(captureTextState(descriptor).view.head, 0);
    }
  }
  assertEditorCaptureState(captureTextState(descriptor), doc, {
    text: EH07_AFTER_ALL_UNDOS.text,
    localSeq: EH07_AFTER_ALL_UNDOS.localSeq,
    view: EH07_AFTER_ALL_UNDOS.afterView,
  });
  assertFault(descriptor.undo(doc), "history-exhausted");
});

test("EH-08", async () => {
  const { editor, snapshot } = await openEditorSession({ tree: TREE_TWO_SECTIONS });
  const { doc, descriptor } = attachDescriptor(editor, snapshot, "s1", "configuration", "", ZERO_VIEW);
  let len = 0;
  for (const ch of ["A", "B", "C"]) {
    unwrapOk(
      descriptor.input(
        [{ from: len, to: len, insert: ch }],
        viewAfterInsertAt(len, ch),
        "paste",
      ),
    );
    len += 1;
  }
  runUndoWithExpectations(descriptor, doc, {
    text: EH08_AFTER_UNDO_C.text,
    localSeq: EH08_AFTER_UNDO_C.localSeq,
    afterView: EH08_VIEW_AFTER_UNDO_C,
  });
  const redoPrepared = unwrapOk(descriptor.redo(doc));
  const savedRedo = structuredClone(redoPrepared);
  unwrapOk(
    descriptor.input(
      [{ from: 2, to: 2, insert: "D" }],
      EH08_VIEW_AFTER_D,
      "paste",
    ),
  );
  assertEditorCaptureState(captureTextState(descriptor), doc, {
    text: EH08_AFTER_D.text,
    localSeq: EH08_AFTER_D.localSeq,
    view: EH08_VIEW_AFTER_D,
  });
  const beforeStale = captureTextState(descriptor);
  assertFault(descriptor.input(savedRedo.edits, savedRedo.view, "redo"), "stale");
  assertEditorCaptureState(captureTextState(descriptor), doc, {
    text: EH08_AFTER_D.text,
    localSeq: EH08_AFTER_D.localSeq,
    view: EH08_VIEW_AFTER_D,
  });
  assertUnchangedAfterFault(beforeStale, captureTextState(descriptor));
  assertFault(descriptor.redo(doc), "history-exhausted");
  runUndoWithExpectations(descriptor, doc, {
    text: EH08_AFTER_UNDO_D.text,
    localSeq: EH08_AFTER_UNDO_D.localSeq,
    afterView: EH08_VIEW_AFTER_UNDO_C,
  });
});

test("EH-09", async () => {
  const runLimit = async (limit, historyLimit) => {
    const session = await openEditorSession({
      tree: [
        {
          id: "s1",
          type: "section",
          name: "Main",
          scope: "local",
          configuration: "",
          events: "",
        },
      ],
      historyLimit,
    });
    const { doc, descriptor } = attachDescriptor(
      session.editor,
      session.snapshot,
      "s1",
      "configuration",
      "",
      ZERO_VIEW,
    );
    const total = limit + 1;
    for (let i = 0; i < total; i += 1) {
      const st = captureTextState(descriptor);
      const pos = st.length;
      const ch = String.fromCharCode(97 + (i % 26));
      unwrapOk(
        descriptor.input(
          [{ from: pos, to: pos, insert: ch }],
          viewAfterInsertAt(pos, ch),
          "paste",
        ),
      );
    }
    for (let i = 1; i <= limit; i += 1) {
      const remaining = total - i;
      runUndoWithExpectations(descriptor, doc, {
        text: eh09TextAfterInsertions(remaining),
        localSeq: eh09LocalSeqAfterInsertions(total) + i,
        afterView: viewAfterInsertAt(remaining, ""),
      });
    }
    assertFault(descriptor.undo(doc), "history-exhausted");
    for (let i = 1; i <= limit; i += 1) {
      const restoredLen = total - limit + i;
      runRedoWithExpectations(descriptor, doc, {
        text: eh09TextAfterInsertions(restoredLen),
        localSeq: eh09LocalSeqAfterInsertions(total) + limit + i,
        afterView: viewAfterInsertAt(restoredLen, ""),
      });
    }
    assert.equal(captureTextState(descriptor).text.length, total);
    assertFault(descriptor.redo(doc), "history-exhausted");
  };

  await runLimit(100);
  await runLimit(1, 1);
  await runLimit(3, 3);

  const { scope } = await openEditorSession({
    tree: [
      {
        id: "s1",
        type: "section",
        name: "Main",
        scope: "local",
        configuration: "",
        events: "",
      },
    ],
  });
  const editorMod = await loadEditorModule();
  for (const bad of [0, -1, 1.5]) {
    const created = editorMod.createEditor({ scope, historyLimit: bad });
    assertFault(created, "invalid-input");
  }
});

test("EH-10", async () => {
  const { editor, snapshot } = await openEditorSession({ tree: TREE_TWO_SECTIONS });

  const s1cfgFirst = attachDescriptor(editor, snapshot, "s1", "configuration", BASE_TEXT_F);
  let st = captureTextState(s1cfgFirst.descriptor);
  unwrapOk(
    s1cfgFirst.descriptor.input(
      [{ from: st.length, to: st.length, insert: "1" }],
      viewAfterInsertAt(st.length, "1"),
      "paste",
    ),
  );
  const cfgSnapshot = captureTextState(s1cfgFirst.descriptor);
  assert.equal(cfgSnapshot.text, `${BASE_TEXT_F}1`);

  const s1evtFirst = attachDescriptor(editor, snapshot, "s1", "events", BASE_TEXT_F);
  st = captureTextState(s1evtFirst.descriptor);
  unwrapOk(
    s1evtFirst.descriptor.input(
      [{ from: st.length, to: st.length, insert: "2" }],
      viewAfterInsertAt(st.length, "2"),
      "paste",
    ),
  );
  const evtSnapshot = captureTextState(s1evtFirst.descriptor);
  assert.equal(evtSnapshot.text, `${BASE_TEXT_F}2`);

  const s2cfgFirst = attachDescriptor(editor, snapshot, "s2", "configuration", BASE_TEXT_F);
  st = captureTextState(s2cfgFirst.descriptor);
  unwrapOk(
    s2cfgFirst.descriptor.input(
      [{ from: st.length, to: st.length, insert: "3" }],
      viewAfterInsertAt(st.length, "3"),
      "paste",
    ),
  );
  const s2Snapshot = captureTextState(s2cfgFirst.descriptor);
  assert.equal(s2Snapshot.text, `${BASE_TEXT_F}3`);

  const cfgVisit = attachDescriptor(
    editor,
    snapshot,
    "s1",
    "configuration",
    cfgSnapshot.text,
    cfgSnapshot.view,
  );
  assert.deepEqual(captureTextState(cfgVisit.descriptor), cfgSnapshot);

  const s2Visit = attachDescriptor(
    editor,
    snapshot,
    "s2",
    "configuration",
    s2Snapshot.text,
    s2Snapshot.view,
  );
  assert.deepEqual(captureTextState(s2Visit.descriptor), s2Snapshot);

  const s1evtActive = attachDescriptor(
    editor,
    snapshot,
    "s1",
    "events",
    evtSnapshot.text,
    evtSnapshot.view,
  );
  const beforeEvtUndo = captureTextState(s1evtActive.descriptor);
  assert.deepEqual(beforeEvtUndo, evtSnapshot);

  runUndoWithExpectations(s1evtActive.descriptor, s1evtActive.doc, EH10_EVT_UNDO_AFTER);

  const detachedView = unwrapOk(s1evtActive.descriptor.detach());
  assert.ok(detachedView);

  const cfgAfterUndo = attachDescriptor(
    editor,
    snapshot,
    "s1",
    "configuration",
    cfgSnapshot.text,
    cfgSnapshot.view,
  );
  assert.deepEqual(captureTextState(cfgAfterUndo.descriptor), cfgSnapshot);

  const s2Active = attachDescriptor(
    editor,
    snapshot,
    "s2",
    "configuration",
    s2Snapshot.text,
    s2Snapshot.view,
  );
  assert.deepEqual(captureTextState(s2Active.descriptor), s2Snapshot);
  const activeBefore = captureTextState(s2Active.descriptor);
  assertFault(
    s1evtActive.descriptor.input(
      [{ from: BASE_LEN_F, to: BASE_LEN_F, insert: "!" }],
      ZERO_VIEW,
      "typing",
    ),
    "not-ready",
  );
  assert.deepEqual(captureTextState(s2Active.descriptor), activeBefore);
});

test("EH-11", async () => {
  const first = await openEditorSession({ tree: TREE_TWO_SECTIONS });
  const main = attachDescriptor(
    first.editor,
    first.snapshot,
    "s1",
    "configuration",
    BASE_TEXT_F,
    VIEW_CARET5,
  );
  const outcomeAfterBang = {
    anchor: BASE_LEN_F + 1,
    head: BASE_LEN_F + 1,
    scrollTop: 0,
    scrollLeft: 0,
  };
  unwrapOk(
    main.descriptor.input(
      [{ from: BASE_LEN_F, to: BASE_LEN_F, insert: "!" }],
      outcomeAfterBang,
      "typing",
    ),
  );
  const edited = captureTextState(main.descriptor);
  const seqAfterEdit = edited.localSeq;
  attachDescriptor(first.editor, first.snapshot, "s1", "events", BASE_TEXT_F);
  const resumed = attachDescriptor(
    first.editor,
    first.snapshot,
    "s1",
    "configuration",
    edited.text,
    edited.view,
  );
  assert.equal(captureTextState(resumed.descriptor).text, edited.text);
  assert.equal(captureTextState(resumed.descriptor).localSeq, seqAfterEdit);
  runUndoWithExpectations(resumed.descriptor, resumed.doc, {
    text: BASE_TEXT_F,
    localSeq: seqAfterEdit + 1,
    afterView: VIEW_CARET5,
  });

  const second = await openEditorSession({ tree: TREE_TWO_SECTIONS, content: first.content });
  assert.equal(second.snapshot.projectId, first.snapshot.projectId);
  assert.equal(second.snapshot.projectId, first.content.id);
  assert.notEqual(second.snapshot.sessionId, first.snapshot.sessionId);
  assert.equal(second.snapshot.projectRevision, first.snapshot.projectRevision);
  const view = cloneView(VIEW_ANCHOR5_HEAD1_SCROLL);
  const fresh = attachDescriptor(
    second.editor,
    second.snapshot,
    "s1",
    "configuration",
    BASE_TEXT_F,
    view,
  );
  assert.equal(captureTextState(fresh.descriptor).localSeq, 0);
  assert.deepEqual(unwrapOk(fresh.descriptor.read({ from: 0, to: 0 })).view, view);
  assert.deepEqual(captureTextState(fresh.descriptor).D, fresh.doc);
  assertFault(fresh.descriptor.undo(fresh.doc), "history-exhausted");
  const freshBeforeCross = captureTextState(fresh.descriptor);
  main.descriptor.input([{ from: 0, to: 0, insert: "z" }], ZERO_VIEW, "typing");
  assert.deepEqual(captureTextState(fresh.descriptor), freshBeforeCross);
});

test("EH-12", async () => {
  const { editor, snapshot } = await openEditorSession({ tree: TREE_TWO_SECTIONS });
  const cfg = attachDescriptor(editor, snapshot, "s1", "configuration", BASE_TEXT_F);
  const evt = attachDescriptor(editor, snapshot, "s1", "events", BASE_TEXT_F);
  unwrapOk(
    cfg.descriptor.input([{ from: 0, to: 1, insert: "Q" }], viewAfterInsertAt(0, "Q"), "typing"),
  );
  const before = captureTextState(cfg.descriptor);
  assertFault(cfg.descriptor.undo(evt.doc), "stale");
  const genuine = unwrapOk(cfg.descriptor.undo(cfg.doc));
  const forged = structuredClone(genuine);
  forged.edits = [{ from: 0, to: 1, insert: "Z" }];
  assertFault(cfg.descriptor.input(forged.edits, forged.view, "undo"), "stale");
  assertUnchangedAfterFault(before, captureTextState(cfg.descriptor));
  const appliedUndo = unwrapOk(cfg.descriptor.input(genuine.edits, genuine.view, "undo"));
  const afterGenuineUndo = captureTextState(cfg.descriptor);
  assert.equal(afterGenuineUndo.text, BASE_TEXT_F);
  assert.deepEqual(afterGenuineUndo.D, cfg.doc);
  assert.equal(afterGenuineUndo.localSeq, before.localSeq + 1);
  assert.deepEqual(afterGenuineUndo.view, genuine.view);
  assert.deepEqual(appliedUndo.view, genuine.view);
  assert.deepEqual(appliedUndo.D, cfg.doc);
  assertFault(cfg.descriptor.input(genuine.edits, genuine.view, "undo"), "stale");
  assert.deepEqual(captureTextState(cfg.descriptor), afterGenuineUndo);
});