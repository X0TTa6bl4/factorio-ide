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

function list(value, length) {
  if (!Array.isArray(value) || value.length !== length || Reflect.ownKeys(value).length !== length + 1) return false;
  for (let i = 0; i < length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, i);
    if (!descriptor?.enumerable || !("value" in descriptor)) return false;
  }
  return true;
}

export function natural(n) {
  return Number.isSafeInteger(n) && n >= 0;
}

function validScope(value) {
  return typeof value.projectId === "string" && UUID.test(value.projectId)
    && typeof value.sessionId === "string" && UUID.test(value.sessionId)
    && natural(value.projectRevision);
}

export function validRevision(value) {
  return record(value, revisionKeys) && validScope(value);
}

export function sameScope(a, b) {
  return a.projectId === b.projectId && a.sessionId === b.sessionId;
}

export function validSnapshot(snapshot) {
  if (!record(snapshot, [...revisionKeys, "content", "documents"]) || !validScope(snapshot)) return false;
  const { content, documents, projectId, projectRevision } = snapshot;
  if (!record(content, ["id", "name", "profile", "factorioVersion", "tree"])
    || content.id !== projectId || typeof content.name !== "string" || !content.name.trim()
    || !["base", "space-age"].includes(content.profile)
    || typeof content.factorioVersion !== "string" || !content.factorioVersion.length
    || !list(content.tree, 1) || !list(documents, 2)) return false;

  const [section] = content.tree;
  if (!record(section, ["id", "type", "name", "scope", "configuration", "events"])
    || section.type !== "section" || typeof section.id !== "string" || !/^s[1-9][0-9]*$/.test(section.id)
    || typeof section.name !== "string" || !/^[A-Z][A-Za-z0-9]{0,119}$/.test(section.name)
    || !["local", "global"].includes(section.scope)
    || typeof section.configuration !== "string" || section.events !== "") return false;
  return ["configuration", "events"].every((kind, i) => {
    const doc = documents[i];
    return record(doc, ["sectionId", "kind", "documentRevision"])
      && doc.sectionId === section.id && doc.kind === kind
      && natural(doc.documentRevision) && doc.documentRevision <= projectRevision;
  });
}

// Для той же R допустима только повторная доставка той же базы.
export function sameContent(a, b) {
  const left = a.content, right = b.content;
  return left.name === right.name && left.profile === right.profile && left.factorioVersion === right.factorioVersion
    && Object.keys(left.tree[0]).every((key) => left.tree[0][key] === right.tree[0][key])
    && a.documents.every((doc, i) => doc.documentRevision === b.documents[i].documentRevision);
}
