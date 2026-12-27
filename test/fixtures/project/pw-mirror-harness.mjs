import { check } from "../workers/observe.mjs";
import { untilAsync } from "./pw-async-wait.mjs";
import { exact, isUuid, ok } from "./pw-product-expectations.mjs";
import { ack, header, reply, received, sent } from "./pw-delivery.mjs";

export const roles = ["Editor", "Analysis"];
export const snapshot = (payload) => ({ op: "snapshot", payload });
export const change = (result) => ({ op: "change", payload: result.value });

export async function connect(env, base, selected = roles) {
  base.epochs ??= {};
  for (const role of selected) {
    base.epochs[role] = (await env.acquire(role, base.scope)).epoch;
    await env.direct("Project", role, base.scope);
  }
  check(base.epochs.Editor !== base.epochs.Analysis, "эпохи адресатов");
}

export async function progress(env, role, expected) {
  await untilAsync(async () => {
    const now = await env.probe(role, "progress");
    return Object.entries(expected).every(([key, value]) => now[key] >= value);
  }, role + " " + JSON.stringify(expected));
}

export async function fence(env) {
  await env.probe("Project", "direct-fence");
}

export function directRequest(packet, epoch, scope, description) {
  const { op, payload } = description;
  check(isUuid(packet.requestId) && isUuid(packet.operationId), op + " UUID");
  check(typeof packet.lane === "string" && packet.lane && Number.isSafeInteger(packet.generation) &&
    packet.generation >= 0 && Number.isSafeInteger(packet.seq) && packet.seq > 0, op + " порядок");
  const expected = {
    ...scope, epoch, protocol: 1, requestId: packet.requestId, lane: packet.lane,
    seq: packet.seq, generation: packet.generation, op, kind: "request",
    operationId: op === "change" ? payload.operationId : packet.operationId,
  };
  if (payload !== undefined) expected.payload = payload;
  exact(packet, expected, "публикация " + op);
  return expected;
}

export function round(request, result = ok()) {
  const response = reply(request, result);
  return {
    owner: [sent(request), received(response), sent(ack(request))],
    recipient: [received(request), sent(response), received(ack(request))],
  };
}

// Полная история каждого порта, в том числе пакеты, не попавшие в обработчик.
// Ожидания для состояния и дельт задаёт вызывающий тест.
export async function inspect(env, base, role, deliveries, expectedState, options = {}) {
  const { held, damaged, lost } = options;
  const count = deliveries.length - (held ? 1 : 0);
  await progress(env, role, { acks: count, held: held ? 1 : 0 });
  await fence(env);
  const owner = await env.probe("Project", "direct-wire", { role });
  const actual = await env.probe(role, "inspect");
  const expectedOwner = [];
  const expectedRecipient = [];
  const expectedDecisions = [];
  const requests = [];
  const lanes = new Map();
  for (const [i, item] of deliveries.entries()) {
    const packet = owner[expectedOwner.length]?.packet;
    check(packet, "доставка " + role + " " + i);
    const req = directRequest(packet, base.epochs[role], base.scope, item);
    requests.push(req);
    const next = (lanes.get(req.lane) ?? 0) + 1;
    exact(req.seq, next, "seq " + role);
    lanes.set(req.lane, next);
    if (i === count) {
      expectedOwner.push(sent(req));
      expectedRecipient.push(received(req));
      exact(actual.delayed, [req], "ожидание snapshot");
      break;
    }
    if (lost && i === 1) {
      exact(actual.dropped, [reply(req, ok())], "потерянный ответ");
      expectedOwner.push(sent(req));
      expectedRecipient.push(received(req));
    }
    const result = item.result ?? ok();
    const exchange = round(req, result);
    expectedOwner.push(...exchange.owner);
    expectedRecipient.push(...exchange.recipient);
    const payload = structuredClone(item.payload);
    if (damaged && i === 1) payload.applied.patch.edits[0].insert = "B";
    expectedDecisions.push({
      op: item.op, header: header(req), operationId: req.operationId, payload, result,
      revision: item.after ?? payload.projectRevision,
    });
  }
  exact(owner, expectedOwner, "провод Project → " + role);
  exact(actual.log, expectedRecipient, "провод " + role);
  exact(actual.decisions, expectedDecisions, "решения " + role);
  exact(actual.state, expectedState, role);
  const ids = requests.map((req) => req.requestId);
  exact(new Set(ids).size, ids.length, "уникальные requestId " + role);
  const sync = requests.filter((req) => req.op === "snapshot");
  exact(new Set(sync.map((req) => req.operationId)).size, sync.length, "отдельные синхронизации");
  return { requests, actual, owner };
}

export async function inspectBoth(env, base, deliveries, expectedState) {
  const editor = await inspect(env, base, "Editor", deliveries, expectedState);
  const analysis = await inspect(env, base, "Analysis", deliveries, expectedState);
  const all = [...editor.requests, ...analysis.requests];
  exact(new Set(all.map((r) => r.requestId)).size, all.length, "разные requestId двух каналов");
  check(editor.requests[0].operationId !== analysis.requests[0].operationId, "независимые snapshot");
  return { Editor: editor, Analysis: analysis };
}
