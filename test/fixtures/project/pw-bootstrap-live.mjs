import { bootstrap } from "../../../src/workers/index.js";
import { check, until, wait } from "../workers/observe.mjs";
import { captureChannel, sent, received } from "./pw-delivery.mjs";
import { exact, failed, read, revision0, uuid } from "./pw-product-expectations.mjs";
import { untilAsync } from "./pw-async-wait.mjs";

// Владелец сохраняет ответ предыдущего настоящего bootstrap и отправляет
// его на новый одноразовый порт, пока новый запрос ещё на границе доставки.
export async function foreignBootstrap(env, base) {
  const { client, content } = base;
  const candidate = structuredClone(content);
  candidate.tree[0].configuration = "CD";
  const input = { protocol: 1, requestId: uuid(), op: "open", payload: candidate };
  await env.probe("Project", "pause-next");
  const capture = captureChannel(() => wait(env.manager.bootstrap(input), "bootstrap CD"));
  let settled = false;
  const pending = capture.pending.then((result) => { settled = true; return result; });
  let old;
  try {
    await untilAsync(async () =>
      await env.probe("Project", "bootstrap-waiting") === input.requestId, "кандидат на порту");
    old = await env.probe("Project", "old-bootstrap");
    check(old.requestId !== input.requestId, "чужой requestId");
    exact(revision0(old.result, content.id), base.scope, "ответ фактической W");
    await until(() => capture.tap.log.length >= 2, "чужой ответ на странице");
    await read(client, 7, "AB", 7);
    exact(capture.tap.log, [sent(input), received(old)], "чужая доставка");
    check(!capture.tap.closed && !settled, "ожидание подлинного решения");
  } finally {
    await env.probe("Project", "resume-bootstrap");
  }
  const result = await pending;
  const next = revision0(result, content.id);
  check(next.sessionId !== base.scope.sessionId, "новая S кандидата");
  exact(capture.tap.log, [sent(input), received(old),
    received({ protocol: 1, requestId: input.requestId, result })], "реальные bootstrap");
  check(capture.tap.closed, "порт закрыт");
  failed(await env.manager.acquire("Project", next), "stale");
  await env.decide(next, false);
  const again = await wait(bootstrap(capture.tap.port, { ...input, requestId: uuid() }), "повтор порта");
  failed(again, "invalid-input");
  failed(await env.manager.decide(next, true), "stale");
  exact(capture.tap.log.length, 3, "повтор без отправки");
  return { old: old.requestId, current: input.requestId, again, read: await read(client, 7, "AB", 7) };
}
