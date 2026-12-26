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

/**
 * @param {string} factoryVersion
 */
export function createProjectDocument(factoryVersion) {
  /** @type {{ projectId: string, sessionId: string, projectRevision: number, content: object, docRevisions: Map<string, number> } | null} */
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
      active = {
        projectId: cloned.id,
        sessionId: newUuid(),
        projectRevision: 0,
        content: cloned,
        docRevisions: new Map(),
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
  };
}