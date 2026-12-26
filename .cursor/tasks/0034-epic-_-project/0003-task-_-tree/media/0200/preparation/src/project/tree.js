const FIELDS = new Map([
  ["createFolder", ["name", "parentId"]],
  ["createSection", ["name", "parentId"]],
  ["copySection", ["id", "name", "parentId"]],
  ["move", ["id", "parentId"]],
  ["rename", ["id", "name"]],
  ["remove", ["id"]],
  ["setScope", ["id", "scope"]],
  ["renameProject", ["name"]],
]);

export function isNodeId(value) {
  return typeof value === "string" && /^[sf][1-9][0-9]*$/.test(value);
}

export function isSectionName(value) {
  return typeof value === "string" && /^[A-Z][A-Za-z0-9]{0,119}$/.test(value);
}

export function validTreeChange(change) {
  if (!change || typeof change !== "object" || Array.isArray(change)) return false;
  const fields = FIELDS.get(change.type);
  if (!fields || !Number.isSafeInteger(change.baseRevision) || change.baseRevision < 0) {
    return false;
  }
  const keys = Object.keys(change);
  const required = ["type", "baseRevision", ...fields];
  if (!required.every((key) => keys.includes(key))) return false;
  const placement = fields.includes("parentId");
  for (const key of keys) {
    if (required.includes(key)) continue;
    if (key === "index" && placement) continue;
    if (key === "scope" && change.type === "createSection") continue;
    return false;
  }
  if (fields.includes("id") && !isNodeId(change.id)) return false;
  if (fields.includes("name") && typeof change.name !== "string") return false;
  if (placement && change.parentId !== null && !isNodeId(change.parentId)) return false;
  if (keys.includes("index") && (!Number.isSafeInteger(change.index) || change.index < 0)) {
    return false;
  }
  return !keys.includes("scope") || change.scope === "local" || change.scope === "global";
}

/** Индексы указывают на узлы живого Content. В снимок попадает только само дерево. */
export function createTreeIndex(content, docRevisions) {
  const byId = new Map();
  const byName = new Map();
  const next = { f: 1n, s: 1n };

  function register(node, parentId) {
    const entry = { node, parentId };
    byId.set(node.id, entry);
    if (node.type === "section") {
      byName.set(node.name.toLowerCase(), entry);
      docRevisions.set(`${node.id}:configuration`, 0);
      docRevisions.set(`${node.id}:events`, 0);
    }
  }

  function indexNodes(nodes, parentId) {
    for (const node of nodes) {
      register(node, parentId);
      const prefix = node.id[0];
      const ordinal = BigInt(node.id.slice(1));
      if (ordinal >= next[prefix]) next[prefix] = ordinal + 1n;
      if (node.type === "folder") {
        // structuredClone сохраняет общие ссылки. У пустых папок списки должны быть независимы.
        if (!node.children.length) node.children = [];
        else indexNodes(node.children, node.id);
      }
    }
  }
  indexNodes(content.tree, null);

  function findSection(name) {
    const entry = byName.get(name.toLowerCase());
    return entry?.node.name === name ? entry : null;
  }

  function childrenOf(parentId) {
    if (parentId === null) return content.tree;
    return byId.get(parentId)?.node.children ?? null;
  }

  function invalidMove(id, parentId) {
    for (let current = parentId; current !== null; current = byId.get(current).parentId) {
      if (current === id) return true;
    }
    return false;
  }

  function sectionNameError(name, exceptId) {
    if (!isSectionName(name)) return "invalid-name";
    const existing = byName.get(name.toLowerCase());
    if (existing && existing.node.id !== exceptId) return "duplicate-name";
    return null;
  }

  function place(change, entry) {
    const { type, parentId, name } = change;
    const destination = childrenOf(parentId);
    if (!destination) return { code: "invalid-parent" };
    const moving = type === "move";
    if (moving && invalidMove(entry.node.id, parentId)) return { code: "invalid-parent" };

    // Для переноса внутри списка позиция задана уже после извлечения.
    const sameParent = moving && entry.parentId === parentId;
    const end = destination.length - (sameParent ? 1 : 0);
    const index = change.index ?? end;
    if (index > end) return { code: "invalid-input" };
    const applied = { ...change, index };
    if (moving) {
      const source = childrenOf(entry.parentId);
      const oldIndex = source.indexOf(entry.node);
      if (sameParent && oldIndex === index) return { applied, changed: false };
      source.splice(oldIndex, 1);
      destination.splice(index, 0, entry.node);
      entry.parentId = parentId;
      return { applied, changed: true };
    }

    const folder = type === "createFolder";
    if (folder) {
      if (!name.trim()) return { code: "invalid-name" };
    } else {
      const code = sectionNameError(name);
      if (code) return { code };
    }
    const prefix = folder ? "f" : "s";
    const id = prefix + next[prefix];
    let node;
    if (folder) {
      node = { id, type: "folder", name, children: [] };
    } else if (type === "copySection") {
      node = { ...entry.node, id, name };
    } else {
      applied.scope = change.scope ?? "local";
      node = { id, type: "section", name, scope: applied.scope, configuration: "", events: "" };
    }
    destination.splice(index, 0, node);
    register(node, parentId);
    next[prefix] += 1n;
    const documents = folder ? [] : [
      { sectionId: id, kind: "configuration", documentRevision: 0 },
      { sectionId: id, kind: "events", documentRevision: 0 },
    ];
    return { applied, changed: true, nodeId: id, documents };
  }

  function remove(entry) {
    const { node, parentId } = entry;
    if (node.type === "folder") {
      if (node.children.length) return { code: "nonempty-folder" };
    } else {
      if (byName.size === 1) return { code: "last-section" };
      byName.delete(node.name.toLowerCase());
      docRevisions.delete(`${node.id}:configuration`);
      docRevisions.delete(`${node.id}:events`);
    }
    const siblings = childrenOf(parentId);
    siblings.splice(siblings.indexOf(node), 1);
    byId.delete(node.id);
    return { changed: true };
  }

  function rename(entry, name) {
    const target = entry ? entry.node : content;
    if (target.name === name) return { changed: false };
    if (target.type === "section") {
      const code = sectionNameError(name, target.id);
      if (code) return { code };
      byName.delete(target.name.toLowerCase());
      byName.set(name.toLowerCase(), entry);
    } else if (!name.trim()) {
      return { code: "invalid-name" };
    }
    target.name = name;
    return { changed: true };
  }

  // Все возможные отказы проверяются перед первой записью в дерево и индексы.
  function apply(change) {
    const { type, id } = change;
    const entry = byId.get(id);
    if (id !== undefined && !entry) return { code: "unknown-id" };
    if ((type === "copySection" || type === "setScope") && entry.node.type !== "section") {
      return { code: "invalid-input" };
    }
    switch (type) {
      case "rename":
      case "renameProject":
        return rename(entry, change.name);
      case "remove":
        return remove(entry);
      case "setScope":
        if (entry.node.scope === change.scope) return { changed: false };
        entry.node.scope = change.scope;
        return { changed: true };
      default:
        return place(change, entry);
    }
  }

  return { findById: (id) => byId.get(id), findSection, childrenOf, apply };
}
