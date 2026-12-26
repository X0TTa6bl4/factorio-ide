import assert from "node:assert/strict";
import {
  BASE_TEXT_F,
  EH03_FORWARD_EDITS,
  EH03_UNDO_EDITS,
  EH03_UNDO_GROUP_ORDER,
  TEXT_AFTER_EH03_FORWARD,
  VIEW_ANCHOR5_HEAD1_SCROLL,
  utf16Length,
} from "./history-expectations.mjs";

export function applyEditsFromEnd(text, edits) {
  let current = text;
  const ordered = [...edits].sort((a, b) => b.from - a.from || b.to - a.to);
  for (const edit of ordered) {
    const before = current.slice(0, edit.from);
    const after = current.slice(edit.to);
    current = before + edit.insert + after;
  }
  return current;
}

export function projectForwardTextFromF() {
  return applyEditsFromEnd(BASE_TEXT_F, EH03_FORWARD_EDITS);
}

export function applyUndoGroups(text, groups) {
  let current = text;
  for (const group of groups) {
    current = applyEditsFromEnd(current, group);
  }
  return current;
}

export function projectUndoTextFromForward(text = TEXT_AFTER_EH03_FORWARD) {
  return applyUndoGroups(text, EH03_UNDO_GROUP_ORDER);
}

export function assertEh00ForwardBaseline() {
  assert.equal(projectForwardTextFromF(), TEXT_AFTER_EH03_FORWARD);
  assert.equal(utf16Length(TEXT_AFTER_EH03_FORWARD), 5);
}

export function assertEh00UndoGroupOrder(candidateGroups) {
  assert.deepEqual(candidateGroups, EH03_UNDO_GROUP_ORDER);
}

export function assertEh00UndoEdits(candidateEdits) {
  assert.deepEqual(candidateEdits, EH03_UNDO_EDITS);
}

export function assertEh00DirectedSelection(candidateView) {
  assert.deepEqual(candidateView, VIEW_ANCHOR5_HEAD1_SCROLL);
}

export function assertEh00SelectionDirectionSensitive(candidateView) {
  assertEh00DirectedSelection(candidateView);
  const reversed = {
    ...candidateView,
    anchor: candidateView.head,
    head: candidateView.anchor,
  };
  assert.throws(() => assertEh00DirectedSelection(reversed), { code: "ERR_ASSERTION" });
}

export function assertEh00UndoBoundarySensitive() {
  const corrupted = [
    { from: 0, to: 2, insert: "A" },
    { from: 3, to: 5, insert: "BC" },
  ];
  assert.notEqual(applyEditsFromEnd(TEXT_AFTER_EH03_FORWARD, corrupted), BASE_TEXT_F);
  assert.throws(() => assertEh00UndoEdits(corrupted), { code: "ERR_ASSERTION" });
}

export function assertEh00OrderSensitive() {
  const swapped = [...EH03_UNDO_GROUP_ORDER].reverse();
  let text = TEXT_AFTER_EH03_FORWARD;
  for (const group of swapped) {
    text = applyEditsFromEnd(text, group);
  }
  assert.notEqual(text, BASE_TEXT_F);
  assert.throws(() => assertEh00UndoGroupOrder(swapped), { code: "ERR_ASSERTION" });
}

export function assertEh00CorruptedExampleStillDetectable() {
  assertEh00ForwardBaseline();
  assertEh00UndoBoundarySensitive();
  assertEh00SelectionDirectionSensitive({ ...VIEW_ANCHOR5_HEAD1_SCROLL });
  assertEh00OrderSensitive();
}