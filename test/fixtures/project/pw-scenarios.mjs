import { check, until } from "../workers/observe.mjs";
import { withProductRoute } from "./pw-route.mjs";
import { runBackgroundW } from "./pw-w-background-runner.mjs";
import { openW, openW7 } from "./pw-w7.mjs";
import { exact, failed, fault, read, readPayload, readResult, revision0 } from "./pw-product-expectations.mjs";
import { byId, reply, received, sent } from "./pw-delivery.mjs";
import { assertCatalog, damageCandidate } from "./pw-catalog-profiles.mjs";
import { assertTree, section } from "./pw-tree-browser.mjs";
import { foreignBootstrap } from "./pw-bootstrap-live.mjs";
import { clientCases } from "./pw-scenarios-c2.mjs";
import { publicationCases } from "./pw-scenarios-c3.mjs";

async function creation(env, variant) {
  const space = variant === "space-age";
  const input = space ? await runBackgroundW(env.prefix) : { name: "Новый" };
  if (space) {
    input.profile = "space-age";
    input.factorioVersion = "2.0.0";
  }
  const opened = [];
  for (let i = 0; i < (space ? 1 : 2); i++) {
    const result = await env.bootstrapEnvelope(space ? "open" : "create", input);
    const scope = revision0(result, input.id);
    await env.decide(scope, true);
    const client = await env.client("Project", scope);
    const root = await assertTree(client, 0, [[section("s1", "Main"), 0]]);
    if (!space) {
      // [0,0) в assertTree проверяет D0. Первый символ занимает одну или две единицы UTF-16.
      for (const kind of ["configuration", "events"]) {
        for (const to of [1, 2]) {
          const prefix = await client.send("read", readPayload(0, to, "s1", kind), "audit");
          exact(prefix, fault("invalid-input"), "create " + (i + 1) + " s1." + kind + " [0," + to + ")");
        }
      }
    }
    opened.push({ scope, root });
  }
  if (!space) {
    for (const field of ["projectId", "sessionId"]) {
      check(opened[0].scope[field] !== opened[1].scope[field], "два create " + field);
    }
  }
  return { opened, gets: await assertCatalog(env, space ? "space-age" : "base") };
}

async function candidate(env, variant) {
  const { scope, client, content } = await openW7(env);
  const original = env.liveProjectWorker().worker;
  const verify = async () => {
    check(original === env.liveProjectWorker().worker, "прежний владелец");
    exact((await env.acquire("Project", scope)).epoch, client.epoch, "прежний epoch");
    return read(client, 7, "AB", 7);
  };
  const cd = structuredClone(content);
  cd.tree[0].configuration = "CD";
  if (variant === "candidate") {
    const invalid = structuredClone(cd);
    delete invalid.tree[0].events;
    failed(await env.bootstrapEnvelope("open", invalid), "invalid-input");
    const afterFault = await verify();
    const next = revision0(await env.bootstrapEnvelope("open", cd), content.id);
    check(next.sessionId !== scope.sessionId, "кандидат имеет свою S");
    failed(await env.manager.acquire("Project", next), "stale");
    failed(await env.manager.client("Project", { scope: next, operations: {}, apply() {} }), "stale");
    const beforeDecision = await verify();
    await env.decide(next, false);
    failed(await env.manager.acquire("Project", next), "stale");
    return { afterFault, beforeDecision, cancelled: await verify() };
  }
  await assertCatalog(env, "base");
  cd.profile = "space-age";
  const observeFault = await damageCandidate(env, variant);
  const result = await env.bootstrapEnvelope("open", cd);
  failed(result, variant === "missing" ? "catalog-load-failed" : "invalid-catalog");
  return { result, file: await observeFault(), preserved: await verify() };
}

async function switchWhileReading(env) {
  const { content, scope, client } = await openW(env, { text: "AB" });
  const old = client.packet("read", readPayload(0, 2));
  const previous = env.applied.length;
  client.tap.pause = (packet) => packet.requestId === old.requestId;
  const pending = client.request(old);
  try {
    await until(() => client.tap.delayed.length, "удержанный read AB");
    const saved = reply(old, readResult("AB", 0));
    exact(client.tap.delayed, [saved], "подлинный AB");
    const second = structuredClone(content);
    second.tree[0].configuration = "EF";
    const next = (await env.openSession(second)).scope;
    check(scope.sessionId !== next.sessionId, "новая S");
    failed(await pending, "stale");
    await env.release(scope);
    check(client.tap.closed, "закрыт клиент первой S");
    exact(await env.probe("Project", "client-ports"), [{ closed: true }], "порты первой S");
    const current = await env.client("Project", next);
    check(client.epoch !== current.epoch, "новая эпоха");
    const first = await read(current, 0, "EF", 0);
    const request = current.tap.log[0].packet;
    exact(request.seq, 1, "первая seq");
    client.tap.release();
    exact(client.tap.replayed, [saved], "доставка старого AB после release");
    await env.release(scope);
    const after = await read(current, 0, "EF", 0);
    await current.tap.fence();
    exact(byId(client.tap.log, old), [sent(old), received(saved)], "старый порт без применения и Ack");
    exact(env.applied.slice(previous).map((item) => [item.sessionId, item.result.value.text]),
      [[next.sessionId, "EF"], [next.sessionId, "EF"]], "применения после смены");
    return { first, after, previous: scope, next, seq: request.seq };
  } finally {
    client.tap.release();
  }
}

const cases = {
  "PW-01": creation, "PW-02": candidate, "PW-03": switchWhileReading,
  "PW-04": async (env) => foreignBootstrap(env, await openW7(env)),
  ...clientCases, ...publicationCases,
};

export function run(mode, prefix, name, variant) {
  return withProductRoute(mode, prefix, (env) => cases[name](env, variant));
}
