import { check } from "../workers/observe.mjs";

class Mismatch extends Error {
  constructor(path, actual, expected) {
    super(path + " — получено " + JSON.stringify(actual)?.slice(0, 320) +
      ", ожидалось " + JSON.stringify(expected)?.slice(0, 320));
    this.path = path;
  }
}

// В отличие от JSON.stringify порядок полей записи роли не играет.
export function exact(actual, expected, path) {
  if (Object.is(actual, expected)) return;
  if (!actual || !expected || typeof actual !== "object" || typeof expected !== "object" ||
      Array.isArray(actual) !== Array.isArray(expected)) throw new Mismatch(path, actual, expected);
  if (Array.isArray(expected)) exact(actual.length, expected.length, path + ".length");
  for (const key of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
    const field = path + "." + key;
    if (!Object.hasOwn(actual, key) || !Object.hasOwn(expected, key)) {
      throw new Mismatch(field, actual[key], expected[key]);
    }
    exact(actual[key], expected[key], field);
  }
}

export function rejectsAt(assertion, path) {
  try {
    assertion();
  } catch (error) {
    if (error instanceof Mismatch && error.path === path) return path;
    throw error;
  }
  throw new Error("Пропущено нарушение " + path);
}

export function value(result) {
  check(result?.ok === true, JSON.stringify(result));
  return result.value;
}

export function failed(result, code) {
  check(result?.ok === false && result.error?.code === code, code + " — " + JSON.stringify(result));
}

export const uuid = () => crypto.randomUUID();
export const isUuid = (value) => typeof value === "string" &&
  /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export const ok = (value = null) => ({ ok: true, value });
export const fault = (code) => ({ ok: false, error: { code, retryable: false } });
export const scopeOf = ({ projectId, sessionId }) => ({ projectId, sessionId });

export function revision0(result, projectId) {
  const r = value(result);
  check(isUuid(r.projectId) && isUuid(r.sessionId), "UUID в R");
  exact(result, ok({ projectId: projectId ?? r.projectId, sessionId: r.sessionId, projectRevision: 0 }), "bootstrap");
  return scopeOf(r);
}

export const doc = (sectionId, kind, documentRevision) => ({ sectionId, kind, documentRevision });
export const both = (id, revision) => [doc(id, "configuration", revision), doc(id, "events", 0)];

export function textEdit(revision, insert, sectionId = "s1", from = 1, to = 2) {
  return { type: "text", patch: { ...doc(sectionId, "configuration", revision), edits: [{ from, to, insert }] } };
}

export function expectedApply(request, previous, applied, documents, extra = {}) {
  return ok({
    ...scopeOf(request), operationId: request.operationId, previous, projectRevision: previous + 1,
    changed: true, applied, documents, ...extra,
  });
}

export function textResult(request, previous, revision, sectionId = "s1") {
  return expectedApply(request, previous, request.payload.change, [doc(sectionId, "configuration", revision)]);
}

export function readPayload(projectRevision, to, sectionId = "s1", kind = "configuration") {
  return { projectRevision, sectionId, kind, from: 0, to };
}

export function readResult(text, revision, sectionId = "s1", kind = "configuration") {
  return ok({ ...doc(sectionId, kind, revision), from: 0, to: text.length, text });
}

export async function read(client, r, text, d, id = "s1", kind = "configuration", lane = "audit") {
  const result = await client.send("read", readPayload(r, text.length, id, kind), lane);
  exact(result, readResult(text, d, id, kind), "read " + id + "/" + kind + " r" + r);
  return result.value;
}
