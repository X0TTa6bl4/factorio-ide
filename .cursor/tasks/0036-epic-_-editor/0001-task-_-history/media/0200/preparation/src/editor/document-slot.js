import { computeInverseEdits } from "./edits.js";
import { pickD } from "./validation.js";

/**
 * @returns {import("./document-slot.js").DocumentSlot}
 */
export function createDocumentSlot(d, text, view, historyLimit) {
  const D = pickD(d);
  return {
    D,
    text,
    view: { ...view },
    localSeq: 0,
    undoStack: [],
    redoStack: [],
    historyLimit,
    textVersion: 0,
    pending: null,
    lastPrepared: null,
  };
}

/**
 * @typedef {{ from: number, to: number, insert: string }} Edit
 * @typedef {{ anchor: number, head: number, scrollTop: number, scrollLeft: number }} View
 * @typedef {{
 *   forwardEdits: Edit[],
 *   inverseEdits: Edit[],
 *   viewBefore: View,
 *   viewAfter: View,
 *   origin: string,
 *   textBefore: string,
 * }} HistoryEntry
 * @typedef {{
 *   D: { sectionId: string, kind: string, documentRevision: number },
 *   text: string,
 *   view: View,
 *   localSeq: number,
 *   undoStack: HistoryEntry[],
 *   redoStack: HistoryEntry[],
 *   historyLimit: number,
 *   textVersion: number,
 *   pending: null | PreparedAction,
 *   lastPrepared: null | PreparedAction,
 * }} DocumentSlot
 * @typedef {{
 *   type: "undo" | "redo",
 *   edits: Edit[],
 *   view: View,
 *   textVersion: number,
 *   consumed: boolean,
 * }} PreparedAction
 */

/** @param {DocumentSlot} slot @param {HistoryEntry} entry */
export function pushUndoEntry(slot, entry) {
  slot.undoStack.push(entry);
  while (slot.undoStack.length > slot.historyLimit) {
    slot.undoStack.shift();
  }
}