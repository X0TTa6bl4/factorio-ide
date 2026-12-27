import { check } from "../workers/observe.mjs";

/** Независимая проверка фактического чтения клиента (не алгоритм Project). */

export function observeClientRead(observed, expected) {
  check(observed.actor === expected.actor, "actor " + observed.actor);
  check(observed.recipient === expected.recipient, "получатель " + observed.recipient);
  check(observed.scope.projectId === expected.scope.projectId, "подмена projectId");
  check(observed.scope.sessionId === expected.scope.sessionId, "подмена sessionId");
  check(observed.text === expected.text, "текст " + observed.text + " ожидался " + expected.text);
  check(typeof observed.documentRevision === "number", "D отсутствует");
  check(
    observed.documentRevision === expected.documentRevision,
    "D " + observed.documentRevision + " ожидался " + expected.documentRevision,
  );
  if (expected.projectRevision !== undefined) {
    check(
      observed.projectRevision === expected.projectRevision,
      "r " + observed.projectRevision + " ожидался " + expected.projectRevision,
    );
  }
  if (expected.previous !== undefined) {
    check(observed.previous === expected.previous, "previous");
  }
  if (expected.operationId !== undefined) {
    check(typeof observed.operationId === "string", "operationId отсутствует");
    check(observed.operationId === expected.operationId, "operationId");
  }
  return { ok: true };
}

export function observeMirrorSnapshot(observed, expected) {
  check(observed.actor === expected.actor, "actor");
  check(observed.recipient === expected.recipient, "получатель");
  check(observed.epoch === expected.epoch, "epoch");
  check(observed.text === expected.text, "текст");
  check(typeof observed.documentRevision === "number", "D отсутствует");
  check(observed.documentRevision === expected.documentRevision, "D");
  if (expected.operationId !== undefined) {
    check(typeof observed.operationId === "string", "operationId отсутствует");
    check(observed.operationId === expected.operationId, "operationId");
  }
  return { ok: true };
}

export function tamperWrongRecipient(observed) {
  const copy = structuredClone(observed);
  if (copy.recipient === "Editor") copy.recipient = "Analysis";
  else if (copy.recipient === "Analysis") copy.recipient = "Editor";
  else if (copy.recipient === "Project") copy.recipient = "Editor";
  else copy.recipient = "Project";
  return copy;
}

export function tamperLostDocumentRevision(observed) {
  const copy = structuredClone(observed);
  delete copy.documentRevision;
  return copy;
}

export function tamperAbInsteadOfAc(observed) {
  const copy = structuredClone(observed);
  copy.text = "AB";
  return copy;
}

export function tamperLostOperationId(observed) {
  const copy = structuredClone(observed);
  delete copy.operationId;
  if (copy.lastHeader) delete copy.lastHeader.operationId;
  return copy;
}

export function tamperSwapOperationId(observed) {
  const copy = structuredClone(observed);
  copy.operationId = crypto.randomUUID();
  if (copy.lastHeader) copy.lastHeader.operationId = crypto.randomUUID();
  return copy;
}

export function expectObserveRejects(tampered, expected, reason, observe = observeClientRead) {
  try {
    observe(tampered, expected);
  } catch (error) {
    if (error.constructor !== Error || error.message !== reason) throw error;
    return { rejected: true, reason: error.message };
  }
  throw new Error("Наблюдатель пропустил нарушение " + reason);
}
