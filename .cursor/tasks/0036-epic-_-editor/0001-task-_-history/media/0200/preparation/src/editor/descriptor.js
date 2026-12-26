import { applyEditsFromEnd, computeInverseEdits, editsDeepEqual } from "./edits.js";
import { pushUndoEntry } from "./document-slot.js";
import { err, ok } from "./result.js";
import { sliceUtf16, utf16Length } from "./utf16.js";
import {
  dEqual,
  pickD,
  validateEditList,
  validateOrigin,
  validateSpan,
  validateView,
} from "./validation.js";

const ZERO_VIEW = { anchor: 0, head: 0, scrollTop: 0, scrollLeft: 0 };

/** @param {import("./document-slot.js").View} view */
function cloneView(view) {
  return {
    anchor: view.anchor,
    head: view.head,
    scrollTop: view.scrollTop,
    scrollLeft: view.scrollLeft,
  };
}

/** @param {import("./document-slot.js").View} a @param {import("./document-slot.js").View} b */
function viewsEqual(a, b) {
  return (
    a.anchor === b.anchor &&
    a.head === b.head &&
    a.scrollTop === b.scrollTop &&
    a.scrollLeft === b.scrollLeft
  );
}

/** @param {import("./document-slot.js").Edit[]} edits */
function cloneEdits(edits) {
  return edits.map((e) => ({ from: e.from, to: e.to, insert: e.insert }));
}

/**
 * @param {import("./document-slot.js").PreparedAction | null} prepared
 * @param {import("./document-slot.js").Edit[]} edits
 * @param {import("./document-slot.js").View} view
 * @param {string} origin
 */
function preparedPayloadMatches(prepared, edits, view, origin) {
  if (!prepared || prepared.type !== origin) {
    return false;
  }
  return editsDeepEqual(edits, prepared.edits) && viewsEqual(view, prepared.view);
}

/**
 * @param {import("./document-slot.js").DocumentSlot} slot
 * @param {import("./document-slot.js").Edit[]} edits
 * @param {import("./document-slot.js").View} view
 * @param {"undo" | "redo"} origin
 */
function rejectPreparedInput(slot, edits, view, origin) {
  if (slot.pending && slot.pending.type === origin) {
    if (preparedPayloadMatches(slot.pending, edits, view, origin)) {
      if (slot.textVersion !== slot.pending.textVersion) {
        return err("stale", false);
      }
      return null;
    }
    return err("stale", false);
  }
  if (slot.lastPrepared && slot.lastPrepared.type === origin) {
    if (preparedPayloadMatches(slot.lastPrepared, edits, view, origin)) {
      return err("stale", false);
    }
  }
  return err("invalid-input", false);
}

/** Каретка и выделение без учёта прокрутки. */
function caretSelectionEqual(a, b) {
  return a.anchor === b.anchor && a.head === b.head;
}

/**
 * @param {import("./document-slot.js").DocumentSlot} slot
 * @param {import("./document-slot.js").Edit[]} edits
 * @param {string} origin
 */
function canMergeTyping(slot, edits, origin) {
  if (origin !== "typing") {
    return false;
  }
  if (slot.undoStack.length === 0) {
    return false;
  }
  const last = slot.undoStack[slot.undoStack.length - 1];
  if (last.origin !== "typing") {
    return false;
  }
  const currentView = slot.view;
  if (!caretSelectionEqual(currentView, last.viewAfter)) {
    return false;
  }
  if (currentView.anchor !== currentView.head) {
    return false;
  }
  if (edits.length !== 1) {
    return false;
  }
  const edit = edits[0];
  if (edit.from !== edit.to) {
    return false;
  }
  if (edit.from !== currentView.head) {
    return false;
  }
  return true;
}

/**
 * @param {import("./document-slot.js").HistoryEntry} entry
 * @param {import("./document-slot.js").Edit} edit
 * @param {import("./document-slot.js").View} viewAfter
 */
function mergeTypingEntry(entry, edit, viewAfter) {
  const forward = entry.forwardEdits;
  if (forward.length === 1 && forward[0].from === forward[0].to) {
    forward[0] = {
      from: forward[0].from,
      to: forward[0].to,
      insert: forward[0].insert + edit.insert,
    };
  }
  entry.viewAfter = cloneView(viewAfter);
  entry.inverseEdits = computeInverseEdits(entry.textBefore, entry.forwardEdits);
}

/**
 * @param {import("./document-slot.js").DocumentSlot} slot
 * @param {{ ready: boolean }} handle
 */
export function createDescriptor(slot, handle) {
  function notReady() {
    if (!handle.ready) {
      return err("not-ready", false);
    }
    return null;
  }

  function readResult(span) {
    const D = { ...slot.D };
    const view = cloneView(slot.view);
    const length = utf16Length(slot.text);
    const from = span.from;
    const to = span.to;
    return ok({
      range: { from, to },
      text: sliceUtf16(slot.text, from, to),
      length,
      view,
      D,
      localSeq: slot.localSeq,
    });
  }

  const descriptor = {
    setView(view) {
      const fault = notReady();
      if (fault) {
        return fault;
      }
      if (!validateView(view, slot.text)) {
        return err("invalid-input", false);
      }
      slot.view = cloneView(view);
      return ok(cloneView(slot.view));
    },

    detach() {
      const fault = notReady();
      if (fault) {
        return fault;
      }
      const out = cloneView(slot.view);
      handle.ready = false;
      return ok(out);
    },

    read(span) {
      const fault = notReady();
      if (fault) {
        return fault;
      }
      if (!validateSpan(span, slot.text)) {
        return err("invalid-input", false);
      }
      return readResult(span);
    },

    input(edits, view, origin) {
      const fault = notReady();
      if (fault) {
        return fault;
      }
      if (!validateOrigin(origin)) {
        return err("invalid-input", false);
      }
      if (!validateEditList(edits, slot.text)) {
        return err("invalid-input", false);
      }
      const textAfterEdits = applyEditsFromEnd(slot.text, edits);
      if (!validateView(view, textAfterEdits)) {
        return err("invalid-input", false);
      }

      if (origin === "undo" || origin === "redo") {
        const reject = rejectPreparedInput(slot, edits, view, origin);
        if (reject) {
          return reject;
        }

        const stack = origin === "undo" ? slot.undoStack : slot.redoStack;
        if (stack.length === 0) {
          return err("stale", false);
        }
        const entry = stack[stack.length - 1];
        const expectedEdits =
          origin === "undo" ? entry.inverseEdits : entry.forwardEdits;
        const expectedView =
          origin === "undo" ? entry.viewBefore : entry.viewAfter;
        if (
          !editsDeepEqual(edits, expectedEdits) ||
          !viewsEqual(view, expectedView)
        ) {
          return err("stale", false);
        }

        const beforeText = slot.text;
        slot.text = applyEditsFromEnd(beforeText, edits);
        slot.view = cloneView(view);
        slot.localSeq += 1;
        slot.textVersion += 1;
        if (slot.pending) {
          slot.pending.consumed = true;
          slot.lastPrepared = slot.pending;
          slot.pending = null;
        }

        if (origin === "undo") {
          const popped = slot.undoStack.pop();
          if (popped) {
            slot.redoStack.push(popped);
          }
        } else {
          const popped = slot.redoStack.pop();
          if (popped) {
            slot.undoStack.push(popped);
          }
        }

        return ok({
          range: { from: 0, to: 0 },
          text: "",
          length: utf16Length(slot.text),
          view: cloneView(slot.view),
          D: { ...slot.D },
          localSeq: slot.localSeq,
        });
      }

      slot.pending = null;

      const textBefore = slot.text;
      const applied = applyEditsFromEnd(textBefore, edits);
      const sorted = [...edits].sort((a, b) => a.from - b.from || a.to - b.to);
      const viewBefore = cloneView(slot.view);

      if (canMergeTyping(slot, sorted, origin)) {
        const last = slot.undoStack[slot.undoStack.length - 1];
        mergeTypingEntry(last, sorted[0], view);
      } else {
        const forwardEdits = cloneEdits(sorted);
        const inverseEdits = computeInverseEdits(textBefore, forwardEdits);
        pushUndoEntry(slot, {
          forwardEdits,
          inverseEdits,
          viewBefore,
          viewAfter: cloneView(view),
          origin,
          textBefore,
        });
      }

      slot.redoStack.length = 0;
      slot.text = applied;
      slot.view = cloneView(view);
      slot.localSeq += 1;
      slot.textVersion += 1;

      return ok({
        range: { from: 0, to: 0 },
        text: "",
        length: utf16Length(slot.text),
        view: cloneView(slot.view),
        D: { ...slot.D },
        localSeq: slot.localSeq,
      });
    },

    undo(d) {
      const fault = notReady();
      if (fault) {
        return fault;
      }
      const D = pickD(d);
      if (!D || !dEqual(D, slot.D)) {
        return err("stale", false);
      }
      if (slot.undoStack.length === 0) {
        return err("history-exhausted", false);
      }
      const entry = slot.undoStack[slot.undoStack.length - 1];
      const preparedEdits = cloneEdits(entry.inverseEdits);
      const preparedView = cloneView(entry.viewBefore);
      const prepared = {
        type: "undo",
        edits: preparedEdits,
        view: preparedView,
        textVersion: slot.textVersion,
        consumed: false,
      };
      slot.pending = prepared;
      slot.lastPrepared = prepared;
      return ok({ edits: preparedEdits, view: preparedView });
    },

    redo(d) {
      const fault = notReady();
      if (fault) {
        return fault;
      }
      const D = pickD(d);
      if (!D || !dEqual(D, slot.D)) {
        return err("stale", false);
      }
      if (slot.redoStack.length === 0) {
        return err("history-exhausted", false);
      }
      const entry = slot.redoStack[slot.redoStack.length - 1];
      const preparedEdits = cloneEdits(entry.forwardEdits);
      const preparedView = cloneView(entry.viewAfter);
      const prepared = {
        type: "redo",
        edits: preparedEdits,
        view: preparedView,
        textVersion: slot.textVersion,
        consumed: false,
      };
      slot.pending = prepared;
      slot.lastPrepared = prepared;
      return ok({ edits: preparedEdits, view: preparedView });
    },
  };

  return descriptor;
}

export { ZERO_VIEW };