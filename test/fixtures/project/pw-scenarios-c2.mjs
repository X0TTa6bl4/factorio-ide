import { check, hold, wait } from "../workers/observe.mjs";
import {
  exact, failed, fault, read, readPayload, textEdit, textResult, uuid,
} from "./pw-product-expectations.mjs";
import { ack, applied, byId, received, reply, sent, exchange } from "./pw-delivery.mjs";
import { applyM, openW, openW7 } from "./pw-w7.mjs";
import { assertTree, section } from "./pw-tree-browser.mjs";

const owner = (env, request) => env.probe("Project", "client-wire", { requestId: request.requestId });

async function retry(env) {
  const { client } = await openW7(env);
  const m = client.edit(textEdit(7, "C"));
  const expected = textResult(m, 7, 8);
  const answer = reply(m, expected);
  const start = hold();
  const gate = hold();
  const lost = [];
  client.options.onApply = async (result, header) => {
    if (header.requestId !== m.requestId) return;
    start.resolve(result);
    await wait(gate.promise, "apply m");
  };
  client.tap.drop = (packet) => {
    if (lost.length || packet.kind !== "ack" || packet.requestId !== m.requestId) return false;
    lost.push(structuredClone(packet));
    return true;
  };
  const pending = client.request(m);
  let busy;
  try {
    exact(await wait(start.promise, "применение m"), expected, "исходное решение");
    const next = client.edit(textEdit(8, "Z"));
    exact(next.seq, m.seq + 1, "seq второго изменения");
    busy = await client.request(next);
    failed(busy, "busy");
    exact(byId(client.tap.log, next), [], "busy до отправки");
    const duplicate = client.request(structuredClone(m));
    client.raw(structuredClone(m));
    await read(client, 8, "AC", 8);
    await client.tap.fence();
    exact(lost, [], "нет раннего Ack");
    const twice = [received(m), sent(answer), received(m), sent(answer)];
    exact(await owner(env, m), twice, "повтор до Ack");
    gate.resolve();
    exact(await pending, expected, "решение");
    exact(await duplicate, expected, "тот же запрос");
    await client.tap.fence();
    exact(lost, [ack(m)], "первый Ack потерян при передаче");
    exact(await owner(env, m), twice, "потеря подтверждена у адресата");
    await env.probe("Project", "repeat-reply", { requestId: m.requestId });
    await client.tap.fence();
    // Повторный ответ и Ack идут в разных направлениях, завершаем оба обмена.
    await client.tap.fence();
    exact(await owner(env, m), [...twice, sent(answer), received(ack(m))], "повтор Ack");
    exact(byId(client.tap.log, m), [
      sent(m), received(answer), sent(m), received(answer), applied(m, expected),
      received(answer), sent(ack(m)),
    ], "одно применение m");
    client.raw(m);
    await client.tap.fence();
    exact(await owner(env, m), [...twice, sent(answer), received(ack(m)), received(m),
      sent(reply(m, fault("stale")))], "старый номер после Ack");
    exact(env.applied.filter((p) => p.requestId === m.requestId), [applied(m, expected).packet], "один эффект");
    exact(client.edit(textEdit(8, "D")).seq, next.seq, "busy не потратил seq");
    return { requestId: m.requestId, busy, lost, read: await read(client, 8, "AC", 8) };
  } finally {
    gate.resolve();
    client.tap.drop = null;
    client.options.onApply = null;
  }
}

async function tamper(env, variant) {
  const { client } = await openW7(env);
  if (variant === "PT-06") {
    const invalid = textEdit(7, "C");
    invalid.patch.edits.push({ from: 3, to: 4, insert: "D" });
    const bad = await exchange(env, client, client.edit(invalid), fault("invalid-input"));
    const unchanged = await read(client, 7, "AB", 7);
    const { request, result } = await applyM(env, client);
    const old = await client.send("read", readPayload(7, 2), "audit");
    failed(old, "stale");
    await read(client, 8, "AC", 8);
    const wrongBase = client.edit(textEdit(7, "D"));
    check(wrongBase.operationId !== request.operationId, "свежий ID");
    const mismatch = await exchange(env, client, wrongBase, fault("base-mismatch"));
    return { bad, unchanged, result, old, mismatch, current: await read(client, 8, "AC", 8) };
  }

  const same = variant === "same-header";
  const m = client.edit(textEdit(7, "C"));
  const expected = textResult(m, 7, 8);
  const original = reply(m, expected);
  const held = [];
  client.tap.drop = (packet) => {
    if (packet.kind !== "ack" || packet.requestId !== m.requestId) return false;
    held.push(structuredClone(packet));
    return true;
  };
  const release = () => {
    client.tap.drop = null;
    for (const packet of held.splice(0)) client.raw(packet);
  };
  try {
    exact(await client.request(m), expected, "успех m");
    exact(held, [ack(m)], "удержан настоящий Ack");
    const altered = structuredClone(m);
    altered.payload.change.patch.edits[0].insert = "Z";
    if (!same) altered.requestId = uuid();
    const invalid = reply(altered, fault("invalid-input"));
    client.raw(altered);
    await read(client, 8, "AC", 8);
    await client.tap.fence();
    const initial = [received(m), sent(original)];
    if (same) {
      exact(await owner(env, m), [...initial, received(altered)], "до Ack нет раннего отказа");
      exact(byId(client.tap.log, m), [
        sent(m), received(original), applied(m, expected), sent(altered),
      ], "первый ответ сохранён");
      client.raw(m);
      await client.tap.fence();
      exact(held, [ack(m), ack(m)], "Ack обоих подлинных ответов");
      exact(await owner(env, m), [...initial, received(altered), received(m), sent(original)],
        "повтор исходного успеха без отказа");
    } else {
      exact(await owner(env, m), initial, "Ack не получен");
      exact(await owner(env, altered), [received(altered), sent(invalid)], "ранний отказ по другому q");
      exact(byId(client.tap.log, altered), [sent(altered), received(invalid)], "отдельный invalid-input");
    }
    release();
    await client.tap.fence();
    if (same) {
      exact(await owner(env, m), [...initial, received(altered), received(m), sent(original),
        received(ack(m)), sent(invalid), received(ack(m))], "отложенный invalid-input");
      exact(byId(client.tap.log, m).filter((e) => e.kind === "receive"),
        [received(original), received(original), received(invalid)], "два успеха, один поздний отказ");
    } else {
      exact(await owner(env, m), [...initial, received(ack(m))], "подлинный Ack");
      exact(await owner(env, altered), [received(altered), sent(invalid)], "ровно один отказ");
    }
    exact(env.applied.filter((p) => [m.requestId, altered.requestId].includes(p.requestId)),
      [applied(m, expected).packet], "одно применение");
    return { requestId: m.requestId, altered: altered.requestId, invalid, read: await read(client, 8, "AC", 8) };
  } finally {
    release();
  }
}

function forbidFullContent(packet) {
  function visit(value) {
    if (!value || typeof value !== "object") return;
    for (const [key, item] of Object.entries(value)) {
      check(!["tree", "content", "documents", "configuration", "events"].includes(key), "полная выдача " + key);
      visit(item);
    }
  }
  visit(packet);
}

async function access(env, variant) {
  const base = await openW(env);
  const { client, scope } = base;
  const create = { type: "createSection", baseRevision: 0, name: "East", parentId: null };
  const make = (lane) => client.packet("apply", { change: create }, lane);
  const missing = make("no-id");
  delete missing.operationId;
  const unauthorized = [
    { ...make("snapshot"), op: "snapshot", payload: { projectRevision: 0 } },
    { ...make("change"), op: "change" },
    { ...make("scope"), payload: { change: create, sessionId: scope.sessionId } },
    missing,
    { ...make("epoch"), epoch: uuid() },
    { ...make("session"), sessionId: uuid() },
  ];
  const results = [];
  for (const input of unauthorized) {
    const expected = ["epoch", "session"].includes(input.lane) ? "stale" : "invalid-input";
    const reachesOwner = variant === "raw" || input.lane === "scope";
    if (variant === "raw") client.raw(input);
    else failed(await client.request(input), expected);
    await client.tap.fence();
    const actual = await owner(env, input);
    if (!reachesOwner) {
      exact(actual, [], "локальный отказ");
    } else {
      const first = [received(input), sent(reply(input, fault(expected)))];
      if (variant === "client") first.push(received(ack(input)));
      exact(actual, first, "ответ владельца " + input.lane);
      exact(byId(client.tap.log, input).filter((e) => e.kind === "receive"),
        [received(reply(input, fault(expected)))], "получен отказ " + input.lane);
    }
    const root = await assertTree(client, 0, [[section("s1", "Main"), 0]]);
    await client.tap.fence();
    results.push({ lane: input.lane, code: expected, root });
  }
  for (const { packet } of client.tap.log) forbidFullContent(packet);
  for (const { packet } of await env.probe("Project", "client-wire")) forbidFullContent(packet);
  for (const { packet } of env.main) forbidFullContent(packet);
  return results;
}

export const clientCases = { "PW-05": retry, "PW-06": tamper, "PW-07": access };
