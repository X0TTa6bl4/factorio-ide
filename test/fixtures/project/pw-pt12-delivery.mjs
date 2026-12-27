import { check } from "../workers/observe.mjs";
import { applied, ack, assertExchange, header, received, reply, sent } from "./pw-delivery.mjs";
import { exact, both, failed, ok, read, readPayload, rejectsAt, textEdit, textResult } from "./pw-product-expectations.mjs";
import { change, connect, directRequest, fence, progress, roles, round, snapshot } from "./pw-mirror-harness.mjs";
import { openW } from "./pw-w7.mjs";

// Независимое ожидание для каждого из 1000 разделов строится в самом
// получателе. На страницу возвращаются только числа и метки сообщений.
export function checkLargeSnapshot(actual, scope, { revision, text, version }) {
  const tree = [];
  const documents = [];
  for (let i = 1; i <= 1000; i++) {
    const id = "s" + i;
    tree.push({
      id, name: "S" + i, type: "section", scope: "local",
      configuration: i === 500 ? text : "AB", events: "",
    });
    documents.push(...both(id, i === 500 ? revision : 0));
  }
  exact(actual, {
    ...scope, projectRevision: revision,
    content: { id: scope.projectId, name: "PT12", profile: "base", factorioVersion: version, tree },
    documents,
  }, "PT12");
  return { sections: actual.content.tree.length, documents: actual.documents.length };
}

async function sample(env, base, revision, text) {
  const start = revision * 3;
  for (const role of roles) await progress(env, role, { acks: revision + 1 });
  await fence(env);
  const direct = {};
  for (const role of roles) {
    const owner = await env.probe("Project", "direct-wire", { role, start, large: true });
    const recipient = await env.probe(role, "large", {
      start, revision, text, version: base.content.factorioVersion,
    });
    exact(recipient.verified, { sections: 1000, documents: 2000 }, "охват " + role);
    direct[role] = { owner, recipient };
  }
  return direct;
}

function validateDirect(base, direct, revision, delivery) {
  const requests = [];
  for (const role of roles) {
    const { owner, recipient } = direct[role];
    exact(owner.length, 3, role + ".owner.length");
    exact(recipient.log.length, 3, role + ".recipient.length");
    const req = directRequest(owner[0].packet, base.epochs[role], base.scope, delivery);
    const expected = round(req);
    exact(owner, expected.owner, role + ".owner");
    exact(recipient.log, expected.recipient, role + ".recipient");
    exact(recipient.headers.length, revision + 1, role + ".решения");
    exact(recipient.headers.at(-1), { header: header(req), operationId: req.operationId }, role + ".обработчик");
    requests.push(req);
  }
  check(requests[0].requestId !== requests[1].requestId, "разные requestId публикаций");
  if (!revision) check(requests[0].operationId !== requests[1].operationId, "разные operationId баз");
}

function validateWindow(base, observed, request, result) {
  exact(observed.main, [], "дополнительные сообщения Worker");
  const answer = reply(request, result);
  exact(observed.client, [
    sent(request), received(answer), applied(request, result), sent(ack(request)),
  ], "main");
  exact(observed.owner, [received(request), sent(answer), received(ack(request))], "owner");
  validateDirect(base, observed.direct, 3, change(result));
}

async function assertAllAtOwner(client) {
  const items = [];
  for (let i = 1; i <= 1000; i++) {
    items.push({ id: "s" + i, type: "section", name: "S" + i, parentId: null, scope: "local" });
  }
  const children = await client.send("children", { projectRevision: 3, parentId: null, offset: 0, limit: 1000 });
  exact(children, ok({ total: 1000, items }), "1000 разделов у владельца");
  // Проверяем также правую границу, чтобы лишний хвост за [0,2) не прошёл.
  for (let first = 1; first <= 1000; first += 25) {
    const batch = [];
    for (let i = first; i < first + 25; i++) {
      const id = "s" + i;
      batch.push(read(client, 3, i === 500 ? "AC" : "AB", i === 500 ? 3 : 0, id));
      batch.push(read(client, 3, "", 0, id, "events"));
      for (const [kind, limit] of [["configuration", 3], ["events", 1]]) {
        batch.push(client.send("read", readPayload(3, limit, id, kind), "bounds")
          .then((result) => failed(result, "invalid-input")));
      }
    }
    await Promise.all(batch);
  }
  return children.value.total;
}

export async function measureLargeEdit(env) {
  const base = await openW(env, { large: true });
  const { client } = base;
  await connect(env, base);
  const initial = await sample(env, base, 0, "AB");
  validateDirect(base, initial, 0, snapshot());
  for (const [i, insert] of ["Z", "B"].entries()) {
    const req = client.edit(textEdit(i, insert, "s500"));
    const expected = textResult(req, i, i + 1, "s500");
    exact(await client.request(req), expected, "прогрев");
    await client.tap.fence();
    assertExchange(client.tap.log, await env.probe("Project", "client-wire", { requestId: req.requestId }), req, expected);
    const direct = await sample(env, base, i + 1, "A" + insert);
    validateDirect(base, direct, i + 1, change(expected));
    await read(client, i + 1, "A" + insert, i + 1, "s500");
  }
  await client.tap.fence();
  const req = client.edit(textEdit(2, "C", "s500"));
  const expected = textResult(req, 2, 3, "s500");
  const ownerStart = (await env.probe("Project", "client-wire")).length;
  const mainStart = env.main.length;
  const start = client.tap.log.length;

  const result = await client.request(req);
  await client.tap.fence();
  const direct = await sample(env, base, 3, "AC");
  const observed = {
    client: client.tap.log.slice(start), main: env.main.slice(mainStart), direct,
    owner: (await env.probe("Project", "client-wire")).slice(ownerStart),
  };
  exact(result, expected, "правка s500");
  const verify = (log) => validateWindow(base, log, req, expected);
  verify(observed);

  const extra = structuredClone(observed);
  extra.direct.Editor.owner.push(initial.Editor.owner[0]);
  const content = structuredClone(observed);
  content.client[1].packet.result.value.content = base.content;
  const missing = structuredClone(observed);
  missing.direct.Analysis.recipient.log.splice(0, 1);
  const reasons = [
    rejectsAt(() => verify(extra), "Editor.owner.length"),
    rejectsAt(() => verify(content), "main.1.packet.result.value.content"),
    rejectsAt(() => verify(missing), "Analysis.recipient.length"),
  ];
  const sections = await assertAllAtOwner(client);
  return { sections, result, reasons, messages: observed.client.filter((e) => e.kind !== "apply").length,
    direct: roles.map((role) => direct[role].recipient.verified) };
}
