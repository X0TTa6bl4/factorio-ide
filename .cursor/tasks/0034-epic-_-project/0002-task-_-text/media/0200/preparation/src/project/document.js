const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SECTION_NAME_RE = /^[A-Z][A-Za-z0-9]{0,119}$/;
const NODE_ID_RE = /^([sf])([1-9][0-9]*)$/;
const PROFILES = new Set(["base", "space-age"]);
const DOC_KINDS = new Set(["configuration", "events"]);

function fail(code, retryable = false) {
  return { ok: false, error: { code, retryable } };
}

function ok(value) {
  return { ok: true, value };
}

function isCanonicalUuid(value) {
  return typeof value === "string" && UUID_RE.test(value);
}

function closedRecord(obj, allowed) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return false;
  }
  const keys = Object.keys(obj);
  if (keys.length !== allowed.length) {
    return false;
  }
  const allowedSet = new Set(allowed);
  return keys.every((key) => allowedSet.has(key));
}

function isNat(value) {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= Number.MAX_SAFE_INTEGER
  );
}

function isPos(value) {
  return isNat(value) && value >= 1;
}

function trimNonemptyName(value) {
  if (typeof value !== "string") {
    return { ok: false };
  }
  if (value.trim().length === 0) {
    return { ok: false, code: "invalid-name" };
  }
  return { ok: true, value };
}

function parseNodeId(id) {
  const match = NODE_ID_RE.exec(id);
  if (!match) {
    return null;
  }
  return { prefix: match[1], num: Number(match[2]) };
}

function deepClone(value) {
  return structuredClone(value);
}

function freezeDeep(value) {
  if (value === null || typeof value !== "object") {
    return value;
  }
  Object.freeze(value);
  if (Array.isArray(value)) {
    for (const item of value) {
      freezeDeep(item);
    }
  } else {
    for (const key of Object.keys(value)) {
      freezeDeep(value[key]);
    }
  }
  return value;
}

function cloneOut(value) {
  return freezeDeep(deepClone(value));
}

function isUtf16Boundary(text, index) {
  if (index === 0 || index === text.length) {
    return true;
  }
  const code = text.charCodeAt(index);
  return !(code >= 0xdc00 && code <= 0xdfff);
}

function utf16Slice(text, from, to) {
  return text.slice(from, to);
}

function newUuid() {
  return globalThis.crypto.randomUUID();
}

/** Стабильное сравнение входа apply для ARCH-009 (порядок ключей незначим). */
function normalizeForReplayCompare(value) {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    const normalized = [];
    for (let index = 0; index < value.length; index += 1) {
      normalized.push(normalizeForReplayCompare(value[index]));
    }
    return normalized;
  }
  const keys = Object.keys(value).sort((a, b) => a.localeCompare(b, "en"));
  const out = {};
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index];
    out[key] = normalizeForReplayCompare(value[key]);
  }
  return out;
}

function replayPayloadKey(change) {
  return JSON.stringify(normalizeForReplayCompare(change));
}

/**
 * @param {string} factoryVersion
 */
export function createProjectDocument(factoryVersion) {
  /** @type {{
   *   projectId: string,
   *   sessionId: string,
   *   projectRevision: number,
   *   content: object,
   *   docRevisions: Map<string, number>,
   *   sectionIndex: Map<string, object>,
   *   lastOperation: {
   *     operationId: string,
   *     payloadKey: string,
   *     result: { ok: true, value: object } | { ok: false, error: object },
   *   } | null,
   * } | null} */
  let active = null;

  function notReady() {
    return active === null;
  }

  function validateScopeFields(projectId, sessionId, projectRevision) {
    if (
      projectId === undefined ||
      sessionId === undefined ||
      projectRevision === undefined
    ) {
      return fail("invalid-input");
    }
    if (!isCanonicalUuid(projectId) || !isCanonicalUuid(sessionId)) {
      return fail("invalid-input");
    }
    if (!isNat(projectRevision)) {
      return fail("invalid-input");
    }
    return { ok: true, projectId, sessionId, projectRevision };
  }

  function matchSessionFields(projectId, sessionId, projectRevision) {
    const parsed = validateScopeFields(projectId, sessionId, projectRevision);
    if (!parsed.ok) {
      return parsed;
    }
    if (notReady()) {
      return fail("not-ready");
    }
    const { projectId: pid, sessionId: sid, projectRevision: rev } = parsed;
    if (
      pid !== active.projectId ||
      sid !== active.sessionId ||
      rev !== active.projectRevision
    ) {
      return fail("stale");
    }
    return { ok: true };
  }

  function matchApplyScope(projectId, sessionId) {
    if (!isCanonicalUuid(projectId) || !isCanonicalUuid(sessionId)) {
      return fail("invalid-input");
    }
    if (notReady()) {
      return fail("not-ready");
    }
    if (projectId !== active.projectId || sessionId !== active.sessionId) {
      return fail("stale");
    }
    return { ok: true };
  }

  function indexSectionsInto(nodes, index) {
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (node.type === "section") {
        index.set(node.id, node);
      } else if (node.type === "folder") {
        indexSectionsInto(node.children, index);
      }
    }
  }

  function rememberLastOperation(operationId, change, result) {
    const stored =
      result.ok === true
        ? { ok: true, value: cloneOut(result.value) }
        : { ok: false, error: { ...result.error } };
    active.lastOperation = {
      operationId,
      payloadKey: replayPayloadKey(change),
      result: stored,
    };
  }

  function replayLastOperation(operationId, change) {
    const last = active.lastOperation;
    if (!last || last.operationId !== operationId) {
      return null;
    }
    if (replayPayloadKey(change) !== last.payloadKey) {
      return fail("invalid-input");
    }
    if (last.result.ok) {
      return ok(cloneOut(last.result.value));
    }
    return { ok: false, error: { ...last.result.error } };
  }

  function validateTextChange(change) {
    if (!closedRecord(change, ["type", "patch"])) {
      return fail("invalid-input");
    }
    if (change.type !== "text") {
      return fail("invalid-input");
    }
    const { patch } = change;
    if (
      !closedRecord(patch, [
        "sectionId",
        "kind",
        "documentRevision",
        "edits",
      ])
    ) {
      return fail("invalid-input");
    }
    if (typeof patch.sectionId !== "string" || !DOC_KINDS.has(patch.kind)) {
      return fail("invalid-input");
    }
    if (!isNat(patch.documentRevision)) {
      return fail("invalid-input");
    }
    if (!Array.isArray(patch.edits) || patch.edits.length === 0) {
      return fail("invalid-input");
    }
    const edits = [];
    for (let index = 0; index < patch.edits.length; index += 1) {
      const edit = patch.edits[index];
      if (!closedRecord(edit, ["from", "to", "insert"])) {
        return fail("invalid-input");
      }
      if (!isNat(edit.from) || !isNat(edit.to)) {
        return fail("invalid-input");
      }
      if (typeof edit.insert !== "string") {
        return fail("invalid-input");
      }
      edits.push(edit);
    }
    return ok({
      sectionId: patch.sectionId,
      kind: patch.kind,
      documentRevision: patch.documentRevision,
      edits,
    });
  }

  function validateEditSpans(edits, text) {
    const length = text.length;
    for (let index = 0; index < edits.length; index += 1) {
      const { from, to } = edits[index];
      if (from > to || to > length) {
        return fail("invalid-input");
      }
      if (!isUtf16Boundary(text, from) || !isUtf16Boundary(text, to)) {
        return fail("invalid-input");
      }
      if (index > 0) {
        if (edits[index].from <= edits[index - 1].from) {
          return fail("invalid-input");
        }
        if (edits[index].from < edits[index - 1].to) {
          return fail("invalid-input");
        }
      }
    }
    return ok(null);
  }

  function applyEditsFromEnd(text, edits) {
    const ordered = edits.slice();
    ordered.sort((left, right) => right.from - left.from);
    let result = text;
    for (let index = 0; index < ordered.length; index += 1) {
      const { from, to, insert } = ordered[index];
      result = result.slice(0, from) + insert + result.slice(to);
    }
    return result;
  }

  function buildApplyValue({
    operationId,
    previousProjectRevision,
    changed,
    change,
    documents,
  }) {
    return {
      projectId: active.projectId,
      sessionId: active.sessionId,
      projectRevision: changed
        ? previousProjectRevision + 1
        : previousProjectRevision,
      operationId,
      previous: previousProjectRevision,
      changed,
      applied: cloneOut(change),
      documents: changed ? cloneOut(documents) : [],
    };
  }

  function collectSections(nodes, out) {
    for (const node of nodes) {
      if (node.type === "section") {
        out.push(node);
      } else if (node.type === "folder") {
        collectSections(node.children, out);
      }
    }
  }

  function buildDocuments(content, docRevisions) {
    const sections = [];
    collectSections(content.tree, sections);
    const documents = [];
    for (const section of sections) {
      const cfgKey = `${section.id}:configuration`;
      const evKey = `${section.id}:events`;
      documents.push({
        sectionId: section.id,
        kind: "configuration",
        documentRevision: docRevisions.get(cfgKey) ?? 0,
      });
      documents.push({
        sectionId: section.id,
        kind: "events",
        documentRevision: docRevisions.get(evKey) ?? 0,
      });
    }
    return documents;
  }

  function buildSnapshot() {
    const documents = buildDocuments(active.content, active.docRevisions);
    return cloneOut({
      projectId: active.projectId,
      sessionId: active.sessionId,
      projectRevision: active.projectRevision,
      content: active.content,
      documents,
    });
  }

  function validateNode(node, expectedType) {
    if (expectedType === "folder") {
      if (
        !closedRecord(node, ["id", "type", "name", "children"]) ||
        node.type !== "folder"
      ) {
        return fail("invalid-input");
      }
      const idParts = parseNodeId(node.id);
      if (!idParts || idParts.prefix !== "f") {
        return fail("invalid-input");
      }
      const nameCheck = trimNonemptyName(node.name);
      if (!nameCheck.ok) {
        return fail(nameCheck.code ?? "invalid-input");
      }
      if (!Array.isArray(node.children)) {
        return fail("invalid-input");
      }
      return ok(null);
    }

    if (
      !closedRecord(node, [
        "id",
        "type",
        "name",
        "scope",
        "configuration",
        "events",
      ]) ||
      node.type !== "section"
    ) {
      return fail("invalid-input");
    }
    const idParts = parseNodeId(node.id);
    if (!idParts || idParts.prefix !== "s") {
      return fail("invalid-input");
    }
    if (!SECTION_NAME_RE.test(node.name)) {
      return fail("invalid-name");
    }
    if (node.scope !== "local" && node.scope !== "global") {
      return fail("invalid-input");
    }
    if (typeof node.configuration !== "string" || typeof node.events !== "string") {
      return fail("invalid-input");
    }
    return ok(null);
  }

  function validateTree(nodes, ancestorObjects, seenIds, sectionNamesLower) {
    if (!Array.isArray(nodes)) {
      return fail("invalid-input");
    }
    for (const node of nodes) {
      if (!node || typeof node !== "object" || Array.isArray(node)) {
        return fail("invalid-input");
      }
      if (ancestorObjects.has(node)) {
        return fail("invalid-input");
      }
      const kind = node.type === "folder" ? "folder" : "section";
      const nodeCheck = validateNode(node, kind);
      if (!nodeCheck.ok) {
        return nodeCheck;
      }
      if (seenIds.has(node.id)) {
        return fail("duplicate-id");
      }
      seenIds.add(node.id);
      if (node.type === "section") {
        sectionNamesLower.push(node.name.toLowerCase());
      } else {
        const nextAncestors = new Set(ancestorObjects);
        nextAncestors.add(node);
        const sub = validateTree(
          node.children,
          nextAncestors,
          seenIds,
          sectionNamesLower,
        );
        if (!sub.ok) {
          return sub;
        }
      }
    }
    return ok(null);
  }

  function validateContent(content) {
    if (
      !closedRecord(content, [
        "id",
        "name",
        "profile",
        "factorioVersion",
        "tree",
      ])
    ) {
      return fail("invalid-input");
    }
    if (!isCanonicalUuid(content.id)) {
      return fail("invalid-input");
    }
    const projectName = trimNonemptyName(content.name);
    if (!projectName.ok) {
      return fail(projectName.code ?? "invalid-input");
    }
    if (!PROFILES.has(content.profile)) {
      return fail("invalid-input");
    }
    if (
      typeof content.factorioVersion !== "string" ||
      content.factorioVersion.length === 0
    ) {
      return fail("invalid-input");
    }
    if (!Array.isArray(content.tree) || content.tree.length === 0) {
      return fail("invalid-input");
    }

    const seenIds = new Set();
    /** @type {string[]} */
    const sectionNamesLower = [];
    const treeCheck = validateTree(
      content.tree,
      new Set(),
      seenIds,
      sectionNamesLower,
    );
    if (!treeCheck.ok) {
      return treeCheck;
    }

    let sectionCount = 0;
    const nameCounts = new Map();
    for (const lower of sectionNamesLower) {
      sectionCount += 1;
      nameCounts.set(lower, (nameCounts.get(lower) ?? 0) + 1);
    }
    if (sectionCount === 0) {
      return fail("invalid-input");
    }
    for (const count of nameCounts.values()) {
      if (count > 1) {
        return fail("duplicate-name");
      }
    }

    return ok(deepClone(content));
  }

  function findNodeById(sectionOrFolderId) {
    function search(nodes, parentId) {
      for (const node of nodes) {
        if (node.id === sectionOrFolderId) {
          return { node, parentId };
        }
        if (node.type === "folder") {
          const found = search(node.children, node.id);
          if (found) {
            return found;
          }
        }
      }
      return null;
    }
    return search(active.content.tree, null);
  }

  function documentRevision(sectionId, kind) {
    return active.docRevisions.get(`${sectionId}:${kind}`) ?? 0;
  }

  function toSectionNodeInfo(node, parentId) {
    return {
      id: node.id,
      type: "section",
      name: node.name,
      parentId,
      scope: node.scope,
    };
  }

  function toFolderNodeInfo(node, parentId) {
    return {
      id: node.id,
      type: "folder",
      name: node.name,
      parentId,
      childCount: node.children.length,
    };
  }

  function childrenOf(parentId) {
    /** @type {object[]} */
    const items = [];
    if (parentId === null) {
      for (const node of active.content.tree) {
        items.push(node);
      }
    } else {
      const found = findNodeById(parentId);
      if (!found || found.node.type !== "folder") {
        return null;
      }
      for (const child of found.node.children) {
        items.push(child);
      }
    }
    return items;
  }

  return {
    create(input) {
      if (!closedRecord(input, ["name"])) {
        return fail("invalid-input");
      }
      const { name } = input;
      if (typeof name !== "string") {
        return fail("invalid-input");
      }
      if (name.trim().length === 0) {
        return fail("invalid-name");
      }
      const content = {
        id: newUuid(),
        name,
        profile: "base",
        factorioVersion: factoryVersion,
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
      };
      return ok(cloneOut(content));
    },

    open(content) {
      const validated = validateContent(content);
      if (!validated.ok) {
        return validated;
      }
      const cloned = validated.value;
      const sectionIndex = new Map();
      indexSectionsInto(cloned.tree, sectionIndex);
      active = {
        projectId: cloned.id,
        sessionId: newUuid(),
        projectRevision: 0,
        content: cloned,
        docRevisions: new Map(),
        sectionIndex,
        lastOperation: null,
      };
      const sections = [];
      collectSections(cloned.tree, sections);
      for (const section of sections) {
        active.docRevisions.set(`${section.id}:configuration`, 0);
        active.docRevisions.set(`${section.id}:events`, 0);
      }
      return ok(buildSnapshot());
    },

    snapshot(scope) {
      if (
        !closedRecord(scope, ["projectId", "sessionId", "projectRevision"])
      ) {
        return fail("invalid-input");
      }
      const { projectId, sessionId, projectRevision } = scope;
      const session = matchSessionFields(projectId, sessionId, projectRevision);
      if (!session.ok) {
        return session;
      }
      return ok(buildSnapshot());
    },

    read(input) {
      if (
        !closedRecord(input, [
          "projectId",
          "sessionId",
          "projectRevision",
          "sectionId",
          "kind",
          "from",
          "to",
        ])
      ) {
        return fail("invalid-input");
      }
      const { projectId, sessionId, projectRevision, sectionId, kind, from, to } =
        input;
      const session = matchSessionFields(
        projectId,
        sessionId,
        projectRevision,
      );
      if (!session.ok) {
        return session;
      }
      if (typeof sectionId !== "string" || !DOC_KINDS.has(kind)) {
        return fail("invalid-input");
      }
      if (!isNat(from) || !isNat(to)) {
        return fail("invalid-input");
      }
      if (from > to) {
        return fail("invalid-input");
      }
      const found = findNodeById(sectionId);
      if (!found) {
        return fail("unknown-id");
      }
      if (found.node.type !== "section") {
        return fail("invalid-input");
      }
      const text = kind === "configuration" ? found.node.configuration : found.node.events;
      if (to > text.length) {
        return fail("invalid-input");
      }
      if (!isUtf16Boundary(text, from) || !isUtf16Boundary(text, to)) {
        return fail("invalid-input");
      }
      return ok(
        cloneOut({
          sectionId,
          kind,
          documentRevision: documentRevision(sectionId, kind),
          from,
          to,
          text: utf16Slice(text, from, to),
        }),
      );
    },

    children(input) {
      if (
        !closedRecord(input, [
          "projectId",
          "sessionId",
          "projectRevision",
          "parentId",
          "offset",
          "limit",
        ])
      ) {
        return fail("invalid-input");
      }
      const { projectId, sessionId, projectRevision, parentId, offset, limit } =
        input;
      const session = matchSessionFields(
        projectId,
        sessionId,
        projectRevision,
      );
      if (!session.ok) {
        return session;
      }
      if (parentId !== null && typeof parentId !== "string") {
        return fail("invalid-input");
      }
      if (!isNat(offset) || !isPos(limit)) {
        return fail("invalid-input");
      }
      if (parentId !== null) {
        const found = findNodeById(parentId);
        if (!found) {
          return fail("invalid-parent");
        }
        if (found.node.type !== "folder") {
          return fail("invalid-parent");
        }
      }
      const nodes = childrenOf(parentId);
      if (nodes === null) {
        return fail("invalid-parent");
      }
      const total = nodes.length;
      const slice = nodes.slice(offset, offset + limit);
      const items = slice.map((node) => {
        const pid = parentId;
        if (node.type === "section") {
          return toSectionNodeInfo(node, pid);
        }
        return toFolderNodeInfo(node, pid);
      });
      return ok(cloneOut({ total, items }));
    },

    findSection(input) {
      if (
        !closedRecord(input, [
          "projectId",
          "sessionId",
          "projectRevision",
          "name",
        ])
      ) {
        return fail("invalid-input");
      }
      const { projectId, sessionId, projectRevision, name } = input;
      const session = matchSessionFields(
        projectId,
        sessionId,
        projectRevision,
      );
      if (!session.ok) {
        return session;
      }
      if (typeof name !== "string") {
        return fail("invalid-input");
      }

      /** @type {{ node: object, parentId: string | null } | null} */
      let match = null;

      function walk(nodes, parentId) {
        for (const node of nodes) {
          if (node.type === "section" && node.name === name) {
            match = { node, parentId };
            return;
          }
          if (node.type === "folder") {
            walk(node.children, node.id);
            if (match) {
              return;
            }
          }
        }
      }

      walk(active.content.tree, null);
      if (!match) {
        return ok(null);
      }
      return ok(cloneOut(toSectionNodeInfo(match.node, match.parentId)));
    },

    apply(input) {
      if (
        !closedRecord(input, [
          "projectId",
          "sessionId",
          "operationId",
          "change",
        ])
      ) {
        return fail("invalid-input");
      }
      const { projectId, sessionId, operationId, change } = input;
      if (!isCanonicalUuid(operationId)) {
        return fail("invalid-input");
      }

      const scope = matchApplyScope(projectId, sessionId);
      if (!scope.ok) {
        return scope;
      }

      const replayed = replayLastOperation(operationId, change);
      if (replayed !== null) {
        return replayed;
      }

      const validatedChange = validateTextChange(change);
      if (!validatedChange.ok) {
        rememberLastOperation(operationId, change, validatedChange);
        return validatedChange;
      }

      const { sectionId, kind, documentRevision: expectedDocRev, edits } =
        validatedChange.value;

      const section = active.sectionIndex.get(sectionId);
      if (!section) {
        const fault = fail("unknown-id");
        rememberLastOperation(operationId, change, fault);
        return fault;
      }

      const docKey = `${sectionId}:${kind}`;
      const currentDocRev = active.docRevisions.get(docKey) ?? 0;
      if (expectedDocRev !== currentDocRev) {
        const fault = fail("base-mismatch");
        rememberLastOperation(operationId, change, fault);
        return fault;
      }

      const currentText =
        kind === "configuration" ? section.configuration : section.events;

      const spanCheck = validateEditSpans(edits, currentText);
      if (!spanCheck.ok) {
        rememberLastOperation(operationId, change, spanCheck);
        return spanCheck;
      }

      const nextText = applyEditsFromEnd(currentText, edits);
      const previousProjectRevision = active.projectRevision;

      if (nextText === currentText) {
        const value = buildApplyValue({
          operationId,
          previousProjectRevision,
          changed: false,
          change,
          documents: [],
        });
        const result = ok(cloneOut(value));
        rememberLastOperation(operationId, change, result);
        return result;
      }

      if (kind === "configuration") {
        section.configuration = nextText;
      } else {
        section.events = nextText;
      }
      const newDocRev = currentDocRev + 1;
      active.docRevisions.set(docKey, newDocRev);
      active.projectRevision = previousProjectRevision + 1;

      const value = buildApplyValue({
        operationId,
        previousProjectRevision,
        changed: true,
        change,
        documents: [
          { sectionId, kind, documentRevision: newDocRev },
        ],
      });
      const result = ok(cloneOut(value));
      rememberLastOperation(operationId, change, result);
      return result;
    },
  };
}