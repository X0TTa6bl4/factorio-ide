import {
  list, natural, nodes, record, sameData, sameScope, uuid, validScope, validSnapshot,
} from "./snapshot.js";
import { applyConfirmed, boundary, editedText } from "./change.js";
import { completeAt, buildIndex } from "./completion.js";
import { highlightRange, validateDocument } from "./local.js";
import { formatDocument, validSettings } from "./format.js";
import { ConfigurationError } from "./syntax.js";

const docKeys = ["projectId", "sessionId", "sectionId", "kind"];
const versionKeys = [...docKeys, "documentRevision", "localSeq"];
const cursorKeys = [...versionKeys, "position", "requestId"];
const changeKeys = ["projectId", "sessionId", "projectRevision", "previous", "operationId", "changed", "applied", "documents"];
const key = (d) => d.sectionId + "/" + d.kind;
const ok = (value = null) => ({ ok: true, value });
const fault = (code = "invalid-input") => ({ ok: false, error: { code, retryable: false } });

function validDocument(d) {
  return uuid(d.projectId) && uuid(d.sessionId) && typeof d.sectionId === "string"
    && /^s[1-9][0-9]*$/.test(d.sectionId) && ["configuration", "events"].includes(d.kind);
}

function validPatch(applied, state) {
  if (!record(applied, ["type", "patch"]) || applied.type !== "text") return false;
  const patch = applied.patch;
  if (!record(patch, ["sectionId", "kind", "documentRevision", "edits"])) return false;
  const { doc, section, pending } = state;
  return patch.sectionId === doc.sectionId && patch.kind === doc.kind
    && patch.documentRevision === doc.documentRevision
    && editedText(section[doc.kind], patch.edits) === pending.text;
}

// Текст на экране уже содержит все операции. Подтверждение снимает только
// начало очереди и никогда не дописывает этот текст второй раз.
function consume(state) {
  const { pending } = state;
  state.queue = state.queue.filter((op) => op.seq > pending.through);
}

export function createAssistant(options) {
  if (!record(options, ["catalog"])) return fault();
  const { catalog } = options;
  if (!catalog || !["base", "space-age"].includes(catalog.profile) || typeof catalog.version !== "string" || !catalog.version ||
    !["search", "validateSignal", "getByKey", "getLabel", "getQualities"].every((name) => typeof catalog[name] === "function")) {
    return fault();
  }

  let base, previous, publication;
  let documents = new Map();
  let gap = false;
  const inflight = new Map();

  function rebind(verified = false) {
    const next = new Map();
    let i = 0;
    for (const section of nodes(base.content.tree)) {
      if (section.type !== "section") continue;
      for (const kind of ["configuration", "events"]) {
        const doc = base.documents[i++];
        const id = key(doc);
        const state = documents.get(id) ?? { seq: 0, queue: [] };
        if (!state.queue.length && !state.pending) state.text = section[kind];
        else if (state.doc.documentRevision !== doc.documentRevision || state.section[kind] !== section[kind]) {
          // Смещения остатка относятся к другой базе. Сохраняем ввод до
          // явного решения конфликта, повторный snapshot сам его не снимает.
          state.conflict = true;
        }
        if (verified && !state.conflict) {
          state.blocked = false;
          if (state.pending?.direct) {
            state.last = state.pending.direct;
            inflight.delete(state.pending.operationId);
            state.pending = undefined;
          }
        }
        state.doc = doc;
        state.section = section;
        next.set(id, state);
      }
    }
    for (const [id, state] of inflight) if (!next.has(key(state.doc))) inflight.delete(id);
    documents = next;
  }

  function snapshot(next) {
    if (!validSnapshot(next) || next.content.profile !== catalog.profile) return fault();
    if (base) {
      if (!sameScope(base, next) || next.projectRevision < base.projectRevision) return fault("stale");
      if (next.projectRevision === base.projectRevision) {
        if (!sameData(base, next)) return fault();
        rebind(true);
        gap = false;
        return ok();
      }
    }
    base = structuredClone(next);
    rebind(true);
    gap = false;
    previous = publication = undefined;
    return ok();
  }

  function change(packet) {
    if (!base) return fault("not-ready");
    if (!record(packet, changeKeys) && !record(packet, [...changeKeys, "nodeId"])) return fault();
    if (!validScope(packet) || !uuid(packet.operationId) || packet.changed !== true) return fault();
    if (!sameScope(base, packet)) return fault("stale");
    if (previous?.operationId === packet.operationId) return sameData(previous, packet) ? ok() : fault();
    if (gap) return fault("base-mismatch");
    const pendingState = inflight.get(packet.operationId);
    if (pendingState?.pending.direct) return sameData(pendingState.pending.direct, packet) ? ok() : fault();
    if (pendingState?.conflict) return fault("base-mismatch");
    if (pendingState && !validPatch(packet.applied, pendingState)) return fault();
    const applied = packet.applied;
    let state;
    if (record(applied, ["type", "patch"]) && applied.type === "text"
      && record(applied.patch, ["sectionId", "kind", "documentRevision", "edits"])) {
      if (typeof applied.patch.sectionId !== "string" || typeof applied.patch.kind !== "string") return fault();
      state = documents.get(key(applied.patch));
      if (state && state !== pendingState) {
        if (state.last?.operationId === packet.operationId) {
          return sameData(state.last, packet) ? ok() : fault();
        }
        if (state.queue.length || state.pending) {
          gap = true;
          return fault("base-mismatch");
        }
      }
    }
    const error = applyConfirmed(base, packet, previous);
    if (error) {
      if (error === "base-mismatch") gap = true;
      return fault(error);
    }
    previous = structuredClone(packet);
    publication = undefined;
    if (!state) rebind();
    else if (pendingState) {
      consume(state);
      state.pending.direct = previous;
    } else state.text = state.section[state.doc.kind];
    return ok();
  }

  function check(d, versioned = true) {
    if (!validDocument(d) || versioned && (!natural(d.localSeq) || !natural(d.documentRevision))) return "invalid-input";
    if (!base) return "not-ready";
    if (!sameScope(base, d)) return "stale";
    const state = documents.get(key(d));
    if (!state || versioned && state.doc.documentRevision !== d.documentRevision) return "stale";
  }

  function input(packet) {
    if (!record(packet, [...versionKeys, "edits"]) || packet.localSeq === 0) return fault();
    const error = check(packet);
    if (error) return fault(error);
    const state = documents.get(key(packet));
    if (packet.localSeq !== state.seq + 1) return fault("stale");
    const text = editedText(state.text, packet.edits);
    if (text === null) return fault();
    state.seq = packet.localSeq;
    state.text = text;
    state.queue.push({ seq: state.seq, edits: structuredClone(packet.edits) });
    return ok();
  }

  function pending(packet) {
    if (!record(packet, [...docKeys, "operationId", "through"]) || !uuid(packet.operationId)
      || !natural(packet.through) || !packet.through) return fault();
    const error = check(packet, false);
    if (error) return fault(error);
    const state = documents.get(key(packet));
    if (gap || state.blocked || state.conflict) return fault("base-mismatch");
    const { operationId, through } = packet;
    if (state.pending || inflight.has(operationId) || state.last?.operationId === operationId) return fault("stale");
    if (!state.queue.length || through < state.queue[0].seq || through > state.seq) return fault("stale");
    let text = state.section[state.doc.kind];
    if (through === state.seq) text = state.text;
    else {
      for (const op of state.queue) {
        if (op.seq > through) break;
        text = editedText(text, op.edits);
      }
    }
    state.pending = { operationId, through, text };
    inflight.set(operationId, state);
    return ok();
  }

  function settle(packet) {
    if (!record(packet, [...docKeys, "operationId", "result"]) || !uuid(packet.operationId)) return fault();
    const error = check(packet, false);
    if (error) return fault(error);
    const state = documents.get(key(packet));
    const { result, operationId } = packet;
    if (record(result, ["ok", "error"]) && result.ok === false) {
      if (state.pending?.operationId !== operationId || state.pending.direct) return fault("stale");
      if (typeof result.error?.code !== "string") return fault();
      state.blocked = true;
      state.pending = undefined;
      inflight.delete(operationId);
      return ok();
    }
    if (!record(result, ["ok", "value"]) || result.ok !== true || !record(result.value, changeKeys)) return fault();
    const value = result.value;
    if (value.operationId !== operationId || !sameScope(base, value)) return fault("stale");
    if (state.last?.operationId === operationId) return sameData(state.last, value) ? ok() : fault();
    if (state.pending?.operationId !== operationId) return fault("stale");
    if (state.pending.direct) {
      if (!sameData(state.pending.direct, value)) return fault();
    } else if (value.changed === true) {
      const applied = change(value);
      if (!applied.ok) return applied;
    } else {
      if (value.changed !== false || !list(value.documents, 0) || !validPatch(value.applied, state)
        || state.pending.text !== state.section[state.doc.kind]) return fault();
      if (gap || value.previous !== value.projectRevision || value.previous !== base.projectRevision) return fault("base-mismatch");
      consume(state);
    }
    state.last = structuredClone(value);
    state.pending = undefined;
    inflight.delete(operationId);
    return ok();
  }

  function index(packet) {
    const keys = ["projectId", "sessionId", "projectRevision", "analysisId"];
    if (!record(packet, keys) && !record(packet, [...keys, "symbols"])) return fault();
    if (!validScope(packet)) return fault();
    if (!base) return fault("not-ready");
    if (!sameScope(base, packet) || base.projectRevision !== packet.projectRevision) return fault("stale");
    if (packet.analysisId === null) {
      if (Object.hasOwn(packet, "symbols")) return fault();
      publication = undefined;
      return ok();
    }
    if (!uuid(packet.analysisId) || !list(packet.symbols)) return fault();
    let entries;
    try {
      entries = buildIndex(packet.symbols, documents);
    } catch (error) {
      if (error instanceof ConfigurationError || error instanceof RangeError) return fault();
      throw error;
    }
    if (!entries) return fault();
    publication = { id: packet.analysisId, ...entries };
    return ok();
  }

  function read(cursor, action) {
    if (!record(cursor, cursorKeys) || !uuid(cursor.requestId) || !natural(cursor.position)) return fault();
    const error = check(cursor);
    if (error) return fault(error);
    const state = documents.get(key(cursor));
    if (cursor.localSeq !== state.seq) return fault("stale");
    if (!boundary(state.text, cursor.position)) return fault();
    try {
      return action(state);
    } catch (err) {
      if (err instanceof ConfigurationError || err instanceof RangeError) return fault("invalid-syntax");
      throw err;
    }
  }

  return ok(Object.freeze({
    snapshot, change, input, pending, settle, index,
    highlight(cursor, span) {
      return read(cursor, ({ text }) => {
        if (!record(span, ["from", "to"]) || !boundary(text, span.from)
          || !boundary(text, span.to) || span.from > span.to) return fault();
        return ok(highlightRange(text, span));
      });
    },
    complete(cursor, analysisId) {
      return read(cursor, (state) => {
        if (analysisId !== null && !uuid(analysisId)) return fault();
        const active = !gap && !state.blocked && !state.conflict && publication?.id === analysisId ? publication : null;
        return ok(completeAt(state, cursor.position, catalog, active));
      });
    },
    async validate(cursor) {
      return read(cursor, (state) => ok(validateDocument(state, catalog)));
    },
    async format(cursor, settings) {
      return read(cursor, ({ text, doc }) => validSettings(settings)
        ? ok(formatDocument(text, doc.kind, settings, catalog)) : fault());
    },
  }));
}
