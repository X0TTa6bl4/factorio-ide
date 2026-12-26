import { createDescriptor, ZERO_VIEW } from "./descriptor.js";
import { createDocumentSlot } from "./document-slot.js";
import { err, ok } from "./result.js";
import { pickD, validateHistoryLimit, validateScope, validateView } from "./validation.js";

/**
 * @param {{ scope: { projectId: string, sessionId: string }, historyLimit?: number }} options
 */
export function createEditor(options) {
  if (options === null || typeof options !== "object") {
    return err("invalid-input", false);
  }
  const { scope, historyLimit = 100 } = options;
  if (!validateScope(scope)) {
    return err("invalid-input", false);
  }
  if (!validateHistoryLimit(historyLimit)) {
    return err("invalid-input", false);
  }

  /** @type {Map<string, import("./document-slot.js").DocumentSlot>} */
  const documents = new Map();

  function docKey(D) {
    return `${D.sectionId}\0${D.kind}`;
  }

  const editor = {
    /**
     * @param {object} d
     * @param {string} text
     * @param {object} [view]
     */
    attach(d, text, view) {
      const D = pickD(d);
      if (!D) {
        return err("invalid-input", false);
      }
      if (typeof text !== "string") {
        return err("invalid-input", false);
      }
      const initialView =
        view === undefined ? { ...ZERO_VIEW } : { ...view };
      if (!validateView(initialView, text)) {
        return err("invalid-input", false);
      }

      const key = docKey(D);
      let slot = documents.get(key);
      if (!slot) {
        slot = createDocumentSlot(D, text, initialView, historyLimit);
        documents.set(key, slot);
      } else {
        slot.D = { ...D };
        slot.text = text;
        slot.view = { ...initialView };
      }

      const handle = { ready: true };
      const descriptor = createDescriptor(slot, handle);
      return ok(descriptor);
    },
  };

  return ok(editor);
}