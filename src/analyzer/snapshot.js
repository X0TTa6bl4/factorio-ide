const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const revisionKeys = ["projectId", "sessionId", "projectRevision"];

export function record(value, keys) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  return Reflect.ownKeys(value).length === keys.length && keys.every((key) => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor?.enumerable && "value" in descriptor;
  });
}

export function list(value, length) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) return false;
  length ??= value.length;
  if (value.length !== length || Reflect.ownKeys(value).length !== length + 1) return false;
  for (let i = 0; i < length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, i);
    if (!descriptor?.enumerable || !("value" in descriptor)) return false;
  }
  return true;
}

export function natural(n) {
  return Number.isSafeInteger(n) && n >= 0;
}

export function validScope(value) {
  return uuid(value.projectId) && uuid(value.sessionId) && natural(value.projectRevision);
}

export function validRevision(value) {
  return record(value, revisionKeys) && validScope(value);
}

export function sameScope(a, b) {
  return a.projectId === b.projectId && a.sessionId === b.sessionId;
}

export function uuid(value) {
  return typeof value === "string" && UUID.test(value);
}

export function sameData(expected, actual) {
  if (expected === actual) return true;
  if (!expected || typeof expected !== "object") return false;
  if (Array.isArray(expected)) {
    return list(actual, expected.length) && expected.every((item, i) => sameData(item, actual[i]));
  }
  const keys = Object.keys(expected);
  return record(actual, keys) && keys.every((key) => sameData(expected[key], actual[key]));
}

export function* nodes(tree) {
  const stack = [tree.values()];
  while (stack.length) {
    const { done, value: node } = stack.at(-1).next();
    if (done) {
      stack.pop();
      continue;
    }
    yield node;
    if (node.type === "folder") stack.push(node.children.values());
  }
}

export function validSnapshot(snapshot) {
  if (!record(snapshot, [...revisionKeys, "content", "documents"]) || !validScope(snapshot)) return false;
  const { content, documents, projectId, projectRevision } = snapshot;
  if (!record(content, ["id", "name", "profile", "factorioVersion", "tree"])
    || content.id !== projectId || typeof content.name !== "string" || !content.name.trim()
    || !["base", "space-age"].includes(content.profile)
    || typeof content.factorioVersion !== "string" || !content.factorioVersion.length
    || !list(content.tree) || !list(documents)) return false;

  const seen = new Set();
  const names = new Set();
  let i = 0;
  for (const node of nodes(content.tree)) {
    const folder = record(node, ["id", "type", "name", "children"]);
    if (!folder && !record(node, ["id", "type", "name", "scope", "configuration", "events"])) return false;
    if (typeof node.id !== "string" || seen.has(node.id) || typeof node.name !== "string") return false;
    seen.add(node.id);
    if (folder) {
      if (node.type !== "folder" || !/^f[1-9][0-9]*$/.test(node.id) || !node.name.trim()
        || !list(node.children)) return false;
      continue;
    }
    if (node.type !== "section" || !/^s[1-9][0-9]*$/.test(node.id)
      || !/^[A-Z][A-Za-z0-9]{0,119}$/.test(node.name) || names.has(node.name.toLowerCase())
      || !["local", "global"].includes(node.scope)
      || typeof node.configuration !== "string" || typeof node.events !== "string") return false;
    names.add(node.name.toLowerCase());
    for (const kind of ["configuration", "events"]) {
      const doc = documents[i++];
      if (!record(doc, ["sectionId", "kind", "documentRevision"])
        || doc.sectionId !== node.id || doc.kind !== kind
        || !natural(doc.documentRevision) || doc.documentRevision > projectRevision) return false;
    }
  }
  return i > 0 && i === documents.length;
}
