import { check } from "../workers/observe.mjs";
import { exact, expectedApply, both, fault, ok, read, rejectsAt, textEdit, textResult } from "./pw-product-expectations.mjs";
import { exchange, received, reply, sent } from "./pw-delivery.mjs";
import { openW7, applyM } from "./pw-w7.mjs";
import { assertTree, section, single, snapshotOf } from "./pw-tree-browser.mjs";
import {
  change, connect, fence, inspect, inspectBoth, progress, roles, snapshot,
} from "./pw-mirror-harness.mjs";
import { measureLargeEdit } from "./pw-pt12-delivery.mjs";
import { loseOwner } from "./pw-scenarios-shared.mjs";

async function setup(env) {
  const base = await openW7(env);
  const ab = single(base, 7, "AB");
  const deliveries = [snapshot(ab)];
  await connect(env, base);
  await inspectBoth(env, base, deliveries, ab);
  return { base, client: base.client, ab, ac: single(base, 8, "AC"), deliveries };
}

async function toR8(env, test) {
  const { base, client, ac, deliveries } = test;
  const m = await applyM(env, client);
  deliveries.push(change(m.expected));
  const observations = await inspectBoth(env, base, deliveries, ac);
  for (const role of roles) {
    check(observations[role].requests[1].requestId !== m.request.requestId, "новая доставка " + role);
  }
  return { observations, m };
}

async function publication(env, test) {
  const { base, client, ac, deliveries } = test;
  const { observations, m } = await toR8(env, test);
  const results = [];
  async function noUpdate(request, expected) {
    results.push(await exchange(env, client, request, expected));
    await read(client, 8, "AC", 8);
    const after = await inspectBoth(env, base, deliveries, ac);
    for (const role of roles) exact(after[role], observations[role], "нет новых публикаций " + role);
  }

  const repeat = client.edit(textEdit(7, "C"), { operationId: m.request.operationId });
  exact(repeat.seq, m.request.seq + 1, "следующий seq");
  check(repeat.requestId !== m.request.requestId, "новый requestId");
  exact(repeat.payload, m.request.payload, "исходная замена D7");
  await noUpdate(repeat, m.result);
  const identity = client.edit(textEdit(8, "C"));
  await noUpdate(identity, ok({
    ...base.scope, previous: 8, projectRevision: 8, changed: false,
    operationId: identity.operationId, applied: identity.payload.change, documents: [],
  }));
  const mismatch = client.edit(textEdit(7, "D"));
  exact(new Set([repeat, identity, mismatch].map((p) => p.operationId)).size, 3, "новые операции");
  await noUpdate(mismatch, fault("base-mismatch"));
  return { results, recipients: roles.map((role) => observations[role].requests.map((r) => r.requestId)) };
}

async function structure(env, revision) {
  const test = await setup(env);
  const { client, base, deliveries } = test;
  await publication(env, test);
  const main = [section("s1", "Main", "AC"), 8];
  const east = [section("s2", "East", "AC"), 0];
  const global = [section("s2", "East", "AC", "global"), 0];
  const steps = [
    [{ type: "copySection", baseRevision: 8, id: "s1", name: "East", parentId: null }, [main, east]],
    [{ type: "setScope", baseRevision: 9, id: "s2", scope: "global" }, [main, global]],
    [{ type: "move", baseRevision: 10, id: "s2", parentId: null, index: 0 }, [global, main]],
    [{ type: "remove", baseRevision: 11, id: "s1" }, [global]],
  ];
  const roots = [];
  for (const [command, rows] of steps) {
    const r = command.baseRevision + 1;
    const request = client.edit(command);
    const expected = r === 9 ?
      expectedApply(request, 8, { ...command, index: 1 }, both("s2", 0), { nodeId: "s2" }) :
      expectedApply(request, r - 1, command, []);
    await exchange(env, client, request, expected);
    roots.push(await assertTree(client, r, rows));
    deliveries.push(change(expected));
    const snapshotR = snapshotOf(base, r, rows);
    const current = await inspectBoth(env, base, deliveries, snapshotR);
    if (r !== revision) continue;

    // Новый прямой канал в том же слоте. bindWorker закрывает прежнюю пару,
    // новый получатель создаётся без начального состояния.
    await connect(env, base, ["Analysis"]);
    const fresh = await inspect(env, base, "Analysis", [snapshot(snapshotR)], snapshotR);
    const first = fresh.requests[0];
    for (const role of roles) {
      check(current[role].requests.every((p) => p.requestId !== first.requestId &&
        p.operationId !== first.operationId), "отдельная синхронизация r" + r);
    }
    await inspect(env, base, "Editor", deliveries, snapshotR);
    return { revision: fresh.actual.state.projectRevision, roots, snapshot: first.requestId };
  }
  throw new Error("Нет варианта " + revision);
}

async function recovery(env) {
  const test = await setup(env);
  const { client, base, deliveries, ab } = test;
  await env.probe("Analysis", "save");
  await toR8(env, test);
  await env.probe("Analysis", "rollback");
  exact((await env.probe("Analysis", "inspect")).state, ab, "Analysis вернулся на r7");

  const ad = single(base, 9, "AD");
  const ae = single(base, 10, "AE");
  const d = client.edit(textEdit(8, "D"));
  const r9 = textResult(d, 8, 9);
  const editor = [...deliveries, change(r9)];
  const analysis = [...deliveries, { ...change(r9), result: fault("base-mismatch"), after: 7 }, snapshot(ad)];
  await env.probe("Analysis", "hold-sync");
  try {
    await exchange(env, client, d, r9);
    await read(client, 9, "AD", 9);
    await inspect(env, base, "Editor", editor, ad);
    await inspect(env, base, "Analysis", analysis, ab, { held: true });
    const e = client.edit(textEdit(9, "E"));
    const r10 = textResult(e, 9, 10);
    await exchange(env, client, e, r10);
    await read(client, 10, "AE", 10);
    editor.push(change(r10));
    await inspect(env, base, "Editor", editor, ae);
    await inspect(env, base, "Analysis", analysis, ab, { held: true });
    analysis.push(change(r10));
  } finally {
    await env.probe("Analysis", "resume");
  }
  const restored = await inspect(env, base, "Analysis", analysis, ae);
  await inspect(env, base, "Editor", editor, ae);
  return { decisions: restored.actual.decisions.map(({ op, result, revision }) => ({ op, result, revision })),
    owner: await read(client, 10, "AE", 10) };
}

async function repeatAfterAck(env, test) {
  const { ac, base, client } = test;
  const { observations } = await toR8(env, test);
  const role = "Analysis";
  const saved = observations[role];
  const owner = [...saved.owner];
  const receiver = [...saved.actual.log];
  for (const request of saved.requests) {
    await env.probe("Project", "repeat-request", { role, op: request.op });
    await fence(env);
    const stale = reply(request, fault("stale"));
    owner.push(sent(request), received(stale));
    receiver.push(received(request), sent(stale));
    const actual = await env.probe(role, "inspect");
    exact(await env.probe("Project", "direct-wire", { role }), owner, "старый seq у отправителя");
    exact(actual.log, receiver, "повтор на порту получателя");
    exact(actual.decisions, saved.actual.decisions, "нет второго применения");
    exact(actual.state, ac, "нет отката");
    await inspect(env, base, "Editor", test.deliveries, ac);
  }
  return { repeated: saved.requests.map((r) => r.requestId), owner: await read(client, 8, "AC", 8) };
}

async function lossBeforeAck(env, test) {
  const { base, client, ac, deliveries } = test;
  const role = "Analysis";
  await env.probe(role, "lose-first");
  const request = client.edit(textEdit(7, "C"));
  const expected = textResult(request, 7, 8);
  const pending = exchange(env, client, request, expected);
  await progress(env, role, { dropped: 1 });
  await fence(env);
  const before = await env.probe(role, "inspect");
  exact(before.state, ac, "эффект до потери Reply");
  const original = before.log.at(-1).packet;
  exact(before.dropped, [reply(original, ok())], "потеря реального Reply");
  const outgoing = await env.probe("Project", "direct-wire", { role });
  exact(outgoing.at(-1), sent(original), "нет ответа до повтора");
  await env.probe("Project", "repeat-request", { role, op: "change" });
  await pending;
  deliveries.push(change(expected));
  const retried = await inspect(env, base, role, deliveries, ac, { lost: true });
  await inspect(env, base, "Editor", deliveries, ac);
  return { repeated: original.requestId, decisions: retried.actual.decisions.length,
    owner: await read(client, 8, "AC", 8) };
}

async function replay(env, variant) {
  const test = await setup(env);
  if (variant === "stale") return repeatAfterAck(env, test);
  if (variant === "lost-reply") return lossBeforeAck(env, test);
  const { client, base, deliveries, ac } = test;
  const other = roles.find((role) => role !== variant);
  await env.probe(variant, "damage-first");
  const m = await applyM(env, client);
  deliveries.push(change(m.expected));
  const intact = await inspect(env, base, other, deliveries, ac);
  const bad = await inspect(env, base, variant, deliveries, single(base, 8, "AB"), { damaged: true });
  const reason = rejectsAt(() => exact(bad.actual.state, ac, variant),
    variant + ".content.tree.0.configuration");
  return { reason, damaged: bad.actual.state.content.tree[0].configuration,
    intact: intact.actual.state.content.tree[0].configuration, owner: await read(client, 8, "AC", 8) };
}

export const publicationCases = {
  "PW-08": async (env) => publication(env, await setup(env)),
  "PW-09": structure, "PW-10": recovery, "PW-11": replay,
  "PW-12": measureLargeEdit, "PW-13": loseOwner,
};
