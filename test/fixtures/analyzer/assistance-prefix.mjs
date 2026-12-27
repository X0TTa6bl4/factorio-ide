import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { assertFault, ok, revision } from "./helpers.mjs";
import {
  accepted, acceptedChange, cursor, documentOf, highlight, input, local, scope, tokenAt, visibleAB,
} from "./assistance.mjs";

const A = { from: 0, to: 0, insert: "A" };
const B = { from: 1, to: 1, insert: "B" };
const AB = { from: 0, to: 0, insert: "AB" };

async function pending(chain, through) {
  const packet = { ...scope(chain), operationId: randomUUID() };
  await accepted(chain.assistant.pending({ ...packet, through }), "pending");
  return packet;
}

// Project получает правки на подтверждённой базе. В settle уходит подлинный Result.
function applyPacket(chain, packet, edit, expected, changed = true) {
  const { projectId, sessionId, operationId } = packet;
  const patch = { ...documentOf(chain), edits: [edit] };
  const result = chain.project.apply({ projectId, sessionId, operationId, change: { type: "text", patch } });
  const value = ok(result, "Project.apply");
  assert.equal(value.operationId, operationId);
  assert.equal(value.changed, changed);
  assert.equal(value.previous, chain.snapshot.projectRevision);
  chain.snapshot = ok(chain.project.snapshot(revision(value)), "новая база");
  assert.equal(chain.snapshot.content.tree[0].configuration, expected);
  return result;
}

async function confirm(chain, packet, result, version, settleFirst) {
  const settle = () => accepted(chain.assistant.settle({ ...packet, result: structuredClone(result) }), "settle");
  const change = () => acceptedChange(chain, result.value);
  if (settleFirst) await settle();
  else await change();
  await visibleAB(chain, version);
  if (settleFirst) await change();
  else await settle();
  await visibleAB(chain, version);
}

export async function prefix(combined, settleFirst) {
  const chain = await local("");
  await input(chain, 1, [A]);
  await input(chain, 2, [B]);
  await visibleAB(chain, 0);
  const first = await pending(chain, combined ? 2 : 1);
  const result = applyPacket(chain, first, combined ? AB : A, combined ? "AB" : "A");
  await confirm(chain, first, result, 1, settleFirst);
  if (!combined) {
    const second = await pending(chain, 2);
    assert.notEqual(first.operationId, second.operationId);
    const next = applyPacket(chain, second, B, "AB");
    await confirm(chain, second, next, 2, !settleFirst);
  }
  assert.equal(chain.snapshot.projectRevision, combined ? 1 : 2);

  // Диапазон различает длину. Для различения AB и двух одинаковых букв
  // используем видимый идентификатор как имя константы с известной ссылкой.
  const end = " = 1\nConstant(signals:[{signal:Signal.A,constant:AB}])";
  await input(chain, 3, [{ from: 0, to: 0, insert: "const " }, { from: 2, to: 2, insert: end }]);
  const at = cursor(chain, 8, 3);
  assert.deepEqual(ok(await chain.assistant.validate(at), "ссылка AB"), []);
}

export async function unchanged() {
  const chain = await local("");
  await input(chain, 1, [A]);
  await input(chain, 2, [{ from: 0, to: 1, insert: "" }]);
  const packet = await pending(chain, 2);
  await input(chain, 3, [AB]);
  const result = applyPacket(chain, packet, { from: 0, to: 0, insert: "" }, "", false);
  assert.deepEqual(result.value.documents, []);
  await accepted(chain.assistant.settle({ ...packet, result }), "тождественная замена");
  assert.equal(documentOf(chain).documentRevision, 0);
  tokenAt(await highlight(chain, cursor(chain, 2, 3), "AB"), 0, "AB");
  const suffix = await pending(chain, 3);
  const next = applyPacket(chain, suffix, AB, "AB");
  await acceptedChange(chain, next.value);
  assert.equal(documentOf(chain).documentRevision, 1);
  tokenAt(await highlight(chain, cursor(chain, 2, 3), "AB"), 0, "AB");
}

export async function mismatch() {
  const chain = await local("");
  await input(chain, 1, [A]);
  const packet = await pending(chain, 1);
  const duplicate = await chain.assistant.pending({ ...packet, operationId: randomUUID(), through: 1 });
  assert.equal(duplicate.ok, false, "один пакет на документ");
  await input(chain, 2, [B]);
  const before = cursor(chain, 2, 2);
  const result = applyPacket(chain, packet, A, "A");
  const wrong = await chain.assistant.settle({ ...packet, operationId: randomUUID(), result });
  assert.equal(wrong.ok, false);
  tokenAt(await highlight(chain, before, "AB"), 0, "AB");
  assertFault(await chain.assistant.complete(cursor(chain, 2, 2), null), "stale");
}

// Реальная r1 осталась в пути. Получатель видит r2, зависящую от r1.
export async function gap() {
  const chain = await local("");
  const { projectId, sessionId } = chain.snapshot;
  const prior = ok(chain.project.apply({
    projectId, sessionId, operationId: randomUUID(),
    change: { type: "renameProject", name: "Prefix", baseRevision: 0 },
  }), "пропущенная r1");
  assert.equal(prior.projectRevision, 1);
  await input(chain, 1, [A]);
  const packet = await pending(chain, 1);
  await input(chain, 2, [B]);
  const result = chain.project.apply({
    projectId, sessionId, operationId: packet.operationId,
    change: { type: "text", patch: { ...documentOf(chain), edits: [A] } },
  });
  const next = ok(result, "r2");
  assert.equal(next.previous, 1);
  assert.equal(next.projectRevision, 2);
  assertFault(await chain.assistant.change(next), "base-mismatch");
  await visibleAB(chain, 0);
  assert.equal((await chain.assistant.pending({ ...scope(chain), through: 2, operationId: randomUUID() })).ok, false);
}
