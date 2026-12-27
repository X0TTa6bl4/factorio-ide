import { check, until } from "../workers/observe.mjs";
import {
  exact, failed, fault, read, rejectsAt, textEdit, textResult,
} from "./pw-product-expectations.mjs";
import { applied, assertExchange, byId, received, sent, reply } from "./pw-delivery.mjs";
import { openW7 } from "./pw-w7.mjs";

// Стенд локального ввода не подтверждает правки при чтении с другой полосы.
function localInput(initial) {
  const state = {
    confirmed: initial.text, revision: initial.documentRevision,
    text: initial.text, pending: [], accepted: [],
  };
  function replace(from, to, insert) {
    const edit = { from, to, insert };
    state.text = state.text.slice(0, from) + insert + state.text.slice(to);
    state.pending.push(edit);
    return edit;
  }
  function onApply(result, header) {
    if (header.op !== "apply" || !result.ok) return;
    state.accepted.push({ sessionId: header.sessionId, requestId: header.requestId });
    const { from, to, insert } = state.pending.shift();
    state.confirmed = state.confirmed.slice(0, from) + insert + state.confirmed.slice(to);
    state.revision = result.value.documents[0].documentRevision;
  }
  return { replace, onApply, state };
}

function assertNoOldSuccess(entries, old) {
  const successes = entries.filter((e) => e.sessionId === old.sessionId && e.op === "apply" && e.result.ok);
  exact(successes, [], "принятые ответы прежней S");
}

export async function loseOwner(env, variant) {
  const { client, scope, content } = await openW7(env);
  const initial = await read(client, 7, "AB", 7);
  const buffer = localInput(initial);
  const previous = env.applied.length;
  const owner = env.liveProjectWorker().worker;
  const m = client.edit(textEdit(7, "C"));
  m.payload.change.patch.edits = [buffer.replace(1, 2, "C")];
  const expected = textResult(m, 7, 8);
  const response = reply(m, expected);
  client.options.onApply = buffer.onApply;
  client.tap.pause = (packet) => packet.requestId === m.requestId && packet.kind === "reply";
  const pending = client.request(m);
  try {
    await until(() => client.tap.delayed.length, "настоящий Reply m");
    exact(client.tap.delayed, [response], "удержан AC D8");
    const audit = await read(client, 8, "AC", 8, "s1", "configuration", "independent");
    await client.tap.fence();
    const before = await env.probe("Project", "client-wire", { requestId: m.requestId });
    exact(before, [received(m), sent(response)], "у владельца применено, Ack нет");
    exact(buffer.state, {
      confirmed: "AB", revision: 7, text: "AC", pending: [{ from: 1, to: 2, insert: "C" }], accepted: [],
    }, "префикс до принятия");
    if (variant === "intact") {
      client.tap.release();
      exact(await pending, expected, "успех без сбоя");
      await client.tap.fence();
      const wire = await env.probe("Project", "client-wire", { requestId: m.requestId });
      assertExchange(client.tap.log, wire, m, expected);
      exact(buffer.state, {
        confirmed: "AC", revision: 8, text: "AC", pending: [],
        accepted: [{ sessionId: scope.sessionId, requestId: m.requestId }],
      }, "одно подтверждение");
      exact(env.faults, [], "контроль без отказа");
      return { audit, buffer: buffer.state };
    }

    const oldEnd = client.tap.log.length;
    const sentBefore = env.trace.sent.length;
    owner.postMessage({ fixture: "pw-crash" });
    await until(() => env.faults.length && client.tap.closed, "onFault и закрытие клиента");
    failed(await pending, "outcome-unknown");
    const failure = [{ role: "Project", scope, epoch: client.epoch, error: fault("worker-lost").error }];
    exact(env.faults, failure, "один worker-lost");
    exact(env.livingProjectCount(), 0, "нет автоматического перезапуска");
    check(!env.trace.active.has(owner), "сбой именно этого экземпляра");
    buffer.replace(2, 2, "Z");
    const unconfirmed = {
      confirmed: "AB", revision: 7, text: "ACZ",
      pending: [{ from: 1, to: 2, insert: "C" }, { from: 2, to: 2, insert: "Z" }], accepted: [],
    };
    exact(buffer.state, unconfirmed, "две неподтверждённые замены");
    failed(await env.manager.acquire("Project", scope), "worker-lost");
    exact(env.trace.sent.length, sentBefore, "нет отправки после потери");

    const confirmed = structuredClone(content);
    confirmed.tree[0].configuration = buffer.state.confirmed;
    const next = (await env.openSession(confirmed)).scope;
    check(next.sessionId !== scope.sessionId && next.projectId === scope.projectId, "S2 для того же P");
    const current = await env.client("Project", next);
    check(current.epoch !== client.epoch && env.liveProjectWorker().worker !== owner, "другой экземпляр");
    await read(current, 0, "AB", 0);
    const mark = env.applied.length;
    client.tap.release();
    exact(client.tap.replayed, [response], "доставка ответа в новой S");
    const after = await read(current, 0, "AB", 0);
    await current.tap.fence();
    exact(client.tap.log.length, oldEnd, "нет поздних отправок и применений");
    exact(byId(client.tap.log, m), [sent(m), received(response)], "поздний пакет без Ack");
    exact(env.faults, failure, "новых отказов нет");
    exact(buffer.state, unconfirmed, "префикс после позднего Reply");
    exact(env.trace.sent.slice(sentBefore).filter((p) => p.op === "apply" || p.sessionId === scope.sessionId),
      [], "нет автоповтора");
    assertNoOldSuccess(env.applied.slice(previous), scope);
    const seen = env.applied.slice(mark);
    exact(seen.map((p) => [p.sessionId, p.op]), [[next.sessionId, "read"]], "применения в S2");
    const falseEntry = applied(m, response.result).packet;
    const rejected = rejectsAt(() => assertNoOldSuccess([...seen, falseEntry], scope),
      "принятые ответы прежней S.length");
    return { audit, faults: env.faults, buffer: buffer.state, next, after, rejected };
  } finally {
    client.tap.release();
    client.options.onApply = null;
  }
}
