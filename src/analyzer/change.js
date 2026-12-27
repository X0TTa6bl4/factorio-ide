import { list, natural, nodes, record, sameData, sameScope, uuid, validScope, validSnapshot } from "./snapshot.js";

const envelope = [
  "projectId", "sessionId", "projectRevision", "previous", "changed", "operationId", "applied", "documents",
];
const shapes = new Map([
  ["createFolder", ["name", "parentId", "index"]],
  ["createSection", ["name", "parentId", "index", "scope"]],
  ["copySection", ["name", "parentId", "index", "id"]],
  ["move", ["id", "parentId", "index"]],
  ["rename", ["id", "name"]],
  ["remove", ["id"]],
  ["setScope", ["id", "scope"]],
  ["renameProject", ["name"]],
]);

export function boundary(text, index) {
  return natural(index) && index <= text.length
    && !(/[\uD800-\uDBFF]/.test(text[index - 1]) && /[\uDC00-\uDFFF]/.test(text[index]));
}

// Пакет проверяется целиком. Для ввода меняются только строка документа и две версии.
function textChange(base, packet) {
  const { patch } = packet.applied;
  if (!record(patch, ["sectionId", "kind", "documentRevision", "edits"])) return "invalid-input";
  const { sectionId, kind, documentRevision, edits } = patch;
  if (!natural(documentRevision) || !list(edits) || edits.length === 0
    || !["configuration", "events"].includes(kind) || typeof sectionId !== "string") return "invalid-input";
  const doc = base.documents.find((d) => d.sectionId === sectionId && d.kind === kind);
  if (!doc || !sameData([{ sectionId, kind, documentRevision: documentRevision + 1 }], packet.documents)) {
    return "invalid-input";
  }
  if (doc.documentRevision !== documentRevision) return "base-mismatch";

  const section = findNode(base.content.tree, sectionId);
  const updated = editedText(section[kind], edits);
  if (updated === null || updated === section[kind]) return "invalid-input";
  section[kind] = updated;
  doc.documentRevision++;
  base.projectRevision = packet.projectRevision;
  return null;
}

export function editedText(text, edits) {
  if (!list(edits) || !edits.length) return null;
  const parts = [];
  let end = 0;
  let start = -1;
  for (const edit of edits) {
    if (!record(edit, ["from", "to", "insert"]) || typeof edit.insert !== "string"
      || !boundary(text, edit.from) || !boundary(text, edit.to) || edit.to < edit.from
      || edit.from <= start || edit.from < end) return null;
    parts.push(text.slice(end, edit.from), edit.insert);
    start = edit.from;
    end = edit.to;
  }
  parts.push(text.slice(end));
  return parts.join("");
}

function findNode(tree, id) {
  for (const node of nodes(tree)) {
    if (node.id === id) return node;
  }
}

function siblingsOf(tree, id) {
  if (tree.some((node) => node.id === id)) return tree;
  for (const node of nodes(tree)) {
    if (node.type === "folder" && node.children.some((child) => child.id === id)) return node.children;
  }
}

// Структурные изменения проверяем на отдельном дереве. Перестраиваем D в порядке обхода.
function treeChange(base, packet, fields) {
  const { type, id, parentId, index, scope, name } = packet.applied;
  const created = type === "createSection" || type === "createFolder" || type === "copySection";
  if (created !== Object.hasOwn(packet, "nodeId") || packet.applied.baseRevision !== packet.previous
    || (fields.includes("name") && typeof name !== "string")
    || (fields.includes("scope") && !["local", "global"].includes(scope))
    || (fields.includes("index") && !natural(index))) return "invalid-input";

  const next = structuredClone(base);
  const { content } = next;
  next.projectRevision = packet.projectRevision;
  const byId = new Map();
  for (const node of nodes(content.tree)) byId.set(node.id, node);
  const source = byId.get(id);
  if (fields.includes("id") && !source) return "invalid-input";
  const added = [];
  if (created || type === "move") {
    const destination = parentId === null ? content.tree : byId.get(parentId)?.children;
    if (!destination) return "invalid-input";
    let item;
    if (type === "move") {
      const origin = siblingsOf(content.tree, id);
      const previousIndex = origin.indexOf(source);
      if (origin === destination && previousIndex === index) return "invalid-input";
      if (source.type === "folder" && (id === parentId || findNode(source.children, parentId))) return "invalid-input";
      origin.splice(previousIndex, 1);
      item = source;
    } else {
      const newId = packet.nodeId;
      if (typeof newId !== "string" || byId.has(newId)) return "invalid-input";
      if (type === "createFolder") {
        item = { type: "folder", id: newId, name, children: [] };
      } else {
        if (type === "copySection" && source.type !== "section") return "invalid-input";
        item = type === "copySection" ? { ...source, id: newId, name }
          : { type: "section", id: newId, name, scope, configuration: "", events: "" };
        for (const kind of ["configuration", "events"]) {
          added.push({ sectionId: newId, kind, documentRevision: 0 });
        }
      }
    }
    if (index > destination.length) return "invalid-input";
    destination.splice(index, 0, item);
  } else if (type === "remove") {
    if (source.children?.length) return "invalid-input";
    const siblings = siblingsOf(content.tree, id);
    siblings.splice(siblings.indexOf(source), 1);
  } else if (type === "setScope") {
    if (source.type !== "section" || source.scope === scope) return "invalid-input";
    source.scope = scope;
  } else {
    const target = type === "renameProject" ? content : source;
    if (target.name === name) return "invalid-input";
    target.name = name;
  }

  if (!sameData(added, packet.documents)) return "invalid-input";
  const versions = new Map();
  for (const doc of [...next.documents, ...added]) versions.set(doc.sectionId + "/" + doc.kind, doc);
  next.documents = [];
  for (const node of nodes(content.tree)) {
    if (node.type === "section") {
      next.documents.push(versions.get(node.id + "/configuration"), versions.get(node.id + "/events"));
    }
  }
  if (!validSnapshot(next)) return "invalid-input";
  Object.assign(base, next);
  return null;
}

export function applyConfirmed(base, packet, previous) {
  if ((!record(packet, envelope) && !record(packet, [...envelope, "nodeId"]))
    || !validScope(packet) || !uuid(packet.operationId) || packet.changed !== true
    || !natural(packet.previous) || packet.projectRevision !== packet.previous + 1
    || !list(packet.documents)) return "invalid-input";
  if (!sameScope(base, packet)) return "stale";
  if (previous?.operationId === packet.operationId) {
    return sameData(previous, packet) ? null : "invalid-input";
  }
  if (packet.previous !== base.projectRevision) return "base-mismatch";
  const { applied } = packet;
  if (record(applied, ["type", "patch"]) && applied.type === "text") {
    if (Object.hasOwn(packet, "nodeId")) return "invalid-input";
    return textChange(base, packet);
  }
  const type = applied && Object.getOwnPropertyDescriptor(applied, "type")?.value;
  const fields = shapes.get(type);
  if (!fields || !record(applied, ["type", "baseRevision", ...fields])) return "invalid-input";
  return treeChange(base, packet, fields);
}
