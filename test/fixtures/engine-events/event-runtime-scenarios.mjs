import { check, wait } from "../workers/observe.mjs";
import { connect, host, request, uuid } from "../workers/event-port-stand.mjs";
import { observePort } from "../workers/event-port-port-log.mjs";
import { checkTrace, checkMapData } from "./runtime-expectations.mjs";
import { exact, checkClose, checkNextInputs, checkExchange, checkForeign, checkOutcome, headerOf } from "./runtime-shared-checks.mjs";
import { ordinaryChain, sessionInputs } from "./runtime-session.mjs";
import { evaluateInputsTick0, evaluateInputsTick1 } from "./runtime-inputs.mjs";
import { seal } from "./trusted-variant-publication.mjs";
import { STATION_SEED } from "./runtime-profile.mjs";
import { watchRevoke } from "./close-channel-observation.mjs";

const uuidPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const headers = ["requests", "entered", "replies", "acks"];

async function session(options, input, mode, use) {
  const { labels: { projectId, sessionId }, appOrigin, mediatorOrigin, executionProfile, observed } = options;
  const scope = { projectId, sessionId };
  const connection = await connect(scope);
  const { port, attempt, epoch, confirmation, inspect, observe } = connection;
  const log = observePort(port);
  const runId = uuid();
  const commandId = uuid();
  const turn = (tick) => ({ runId, commandId, stepId: uuid(), tick });
  const signal = new AbortController();
  const rows = [];
  const operations = new Set();
  const requests = new Set();
  let closeSample;
  let bound = false;
  const sample = (requestId) => host("sample", { attempt, requestId });
  const cleanup = watchRevoke(connection, mode, async () => {
    if (observed && log.requests.at(-1)?.op === "close") {
      closeSample = await sample(log.requests.at(-1).requestId);
    }
  });
  try {
    const state = await inspect();
    exact(state.connects, [{ reason: "connected", sender: appOrigin, sourceParent: true, count: 1, epoch, attempt }],
      "авторизованный connect");
    // COEP позволяет встроить frame в atomic, но не делегирует ему общую память.
    exact(state.isolated, false, "crossOriginIsolated у внешнего frame");
    exact(new URL(state.frameUrl).origin, mediatorOrigin, "frame origin");
    const opened = options.createEventPort({
      scope, executionProfile,
      channel: { port, epoch, attempt, confirmation: { ...confirmation, port }, appOrigin, mediatorOrigin,
        signal: signal.signal, failure: new AbortController().signal, onLost: () => {}, revoke: cleanup.revoke },
    });
    check(opened.ok, "createEventPort " + opened.error?.code);
    const api = opened.value;

    async function call(op, args, payload) {
      const index = log.requests.length;
      const start = performance.now();
      const outcome = await wait(api[op](...args), "внешняя граница " + op);
      const end = performance.now();
      const value = checkOutcome(op, outcome, payload.turn);
      const packet = log.requests[index];
      check(log.requests.length === index + 1 && packet, "один Request " + op);
      const { requestId, operationId } = packet;
      check(uuidPattern.test(requestId) && !requests.has(requestId), "повтор requestId");
      check(uuidPattern.test(operationId) && !operations.has(operationId), "повтор operationId");
      requests.add(requestId);
      operations.add(operationId);
      const h = { ...scope, epoch, protocol: 1, lane: "event", generation: 0, seq: index + 1, op, requestId };
      exact(packet, { ...h, operationId, kind: "request", payload }, op + " Request");
      exact(log.replies[index], { ...h, kind: "reply", result: outcome }, op + " Reply");
      exact(log.acks[index], { ...h, kind: "ack" }, op + " Ack");
      const diag = await observe((d) => d.acks.some((a) => a.requestId === requestId), "Ack " + op);
      const exchange = {};
      for (const name of headers) {
        exact(diag[name].length, index + 1, name + " length");
        exchange[name] = diag[name].filter((record) => record.requestId === requestId);
      }
      checkExchange(packet, outcome, exchange);
      exact(diag.additionalPorts, 0, "лишний порт");
      exact(diag.errors, [], "ошибки посредника");
      let observation = {};
      if (observed) {
        observation = op === "close" ? (await cleanup.observation(), closeSample) : await sample(requestId);
        exact(observation.request, await seal({ ...headerOf(packet), operationId, payload }), op + " доставка гостю");
        exact(observation.reply, await seal({ requestId, result: outcome }), op + " решение гостя");
      }
      if (op === "evaluate" || op === "prepare") {
        if (op === "prepare") bound = outcome.ok;
        const output = options.testId === "EW-07" ? checkMapData(value, rows.length) : value;
        rows.push({ output, ...observation });
      } else {
        exact(value, null, op);
        if (observed) exact(observation.calls, [], op + " без тела");
      }
      return { outcome, start, end };
    }

    const prepare = () => call("prepare", [runId, input.program, STATION_SEED],
      { runId, program: structuredClone(input.program), seed: "station-1" });
    const evaluate = (t, data) => call("evaluate", [t, data], structuredClone({ turn: t, inputs: data }));
    const commit = (t) => call("commit", [t, 1], { turn: t, newVersion: 1 });
    const discard = (t) => call("discard", [t], { turn: t });
    async function finish() {
      if (bound) return call("close", [runId], { runId });
      const count = log.requests.length;
      exact(checkOutcome("close", await wait(api.close(runId), "close без runId")), "stale", "непривязанный close");
      exact(log.requests.length, count, "не отправлять close с непривязанным runId");
      signal.abort();
    }
    return await use({ api, runId, rows, prepare, evaluate, turn, commit, discard, finish,
      log, cleanup, inspect, attempt, epoch, scope, sample, connection });
  } finally {
    cleanup.release();
    await connection.dispose();
  }
}

async function steps(options, s) {
  const { testId, kind } = options;
  if (testId === "EW-13" && kind.startsWith("foreign-")) {
    const identity = { attempt: s.attempt, epoch: s.epoch, scope: s.scope };
    const foreignOrigin = kind === "foreign-origin";
    const channel = foreignOrigin ? null : new MessageChannel();
    const responses = [];
    try {
      if (foreignOrigin) {
        await host("foreign", identity);
      } else {
        channel.port1.onmessage = ({ data }) => responses.push(data);
        channel.port1.onmessageerror = () => responses.push("messageerror");
        channel.port1.postMessage(request(s.connection, "close", { runId: s.runId }));
        await host("foreign", identity, [channel.port2]);
      }
      // Отказ определяет обработчик connect. Уведомление close на парном
      // конце MessagePort не подтверждает причину и может вовсе не прийти.
      await s.connection.observe((state) => state.connects.length >= 2, "решение о второй привязке");
      const sample = await s.sample();
      exact(sample.calls, [], "чужое сообщение не достигает программы");
      const snapshot = await s.inspect();
      const [original, rejected] = snapshot.connects;
      exact(snapshot.connects.length, 2, "попытки подключения и чужой запрос");
      exact(rejected.sender, foreignOrigin ? options.mediatorOrigin : options.appOrigin, "чужой origin");
      exact(rejected.sourceParent, !foreignOrigin, "окно второй попытки");
      exact(rejected.attempt, s.attempt, "та же попытка");
      exact(rejected.epoch, s.epoch, "тот же epoch");
      exact(rejected.count, 1, "один чужой порт");
      checkForeign(kind, { rejection: rejected.reason, forwarded: snapshot.requests.length,
        connected: Number(original.reason === "connected"), additionalPorts: snapshot.additionalPorts });
      for (const name of headers) exact(snapshot[name], [], "чужой обмен " + name);
      exact(snapshot.errors, [], "ошибки посредника");
      exact(responses, [], "ответ на чужой порт");
      exact(s.log.traffic, [], "пакеты на основном порту");
    } finally {
      channel?.port1.close();
      channel?.port2.close();
    }
    return;
  }

  const prepared = await s.prepare();
  if (!prepared.outcome.ok) return;
  if (testId === "EW-08" && typeof kind === "number") return;
  const first = s.turn(0);
  const initial = await s.evaluate(first, evaluateInputsTick0());
  if (!initial.outcome.ok) {
    await s.discard(first);
    return;
  }
  if (testId === "EW-04") return s.commit(first);
  if (testId === "EW-03") {
    await s.discard(first);
    const retry = s.turn(0);
    check(retry.stepId !== first.stepId, "повтор со свежим stepId");
    await s.evaluate(retry, evaluateInputsTick0());
    await s.commit(retry);
  } else if (testId === "EW-02" || testId === "EW-09" || kind === "dual") {
    await s.commit(first);
  } else {
    await s.discard(first);
    return;
  }

  const next = s.turn(1);
  const inputs = evaluateInputsTick1();
  if (kind === "bad-base") inputs.base = 0;
  checkNextInputs(kind, inputs);
  await s.evaluate(next, inputs);
  await s.discard(next);
  if (testId === "EW-09") {
    const retry = s.turn(1);
    const recovered = evaluateInputsTick1();
    recovered.networks[0].signals = [];
    await s.evaluate(retry, recovered);
    await s.discard(retry);
  }
}

export async function runScenario(options) {
  const input = await sessionInputs(options);
  const { testId, kind } = options;
  const mode = testId === "EW-04" ? kind : "normal";
  return session(options, input, mode, async (s) => {
    const decision = await steps(options, s);
    checkTrace(options, s.rows);
    const closed = await s.finish();
    const record = await s.cleanup.observation();
    exact(record.final.revoked, 1, "единственный отзыв доступа");
    exact(record.final.verifiedStop, true, "реальный Worker завершён до dispose");
    const report = { testId, kind, runId: s.runId, attempt: s.attempt, phases: s.rows.map((row) => ({
      output: typeof row.output === "string" ? row.output : "ok", calls: row.calls, work: row.work,
    })) };
    if (testId === "EW-04") {
      const before = await s.inspect();
      const old = await wait(s.api.evaluate(s.turn(1), evaluateInputsTick1()), "старый канал");
      exact(checkOutcome("evaluate", old), "stale", "закрытый канал");
      exact(await s.inspect(), before, "после close исполнение отсутствует");
      const { start, end } = closed;
      const result = { start, end, ack: record.ack, stopped: record.final.verifiedStop,
        revoked: record.invoked, accepted: decision.outcome,
        commits: s.log.requests.filter((packet) => packet.op === "commit").length,
        sentAfter: s.log.requests.length - before.requests.length };
      checkClose(result, mode);
      report.close = result;
      await session(options, input, "normal", async (fresh) => {
        check(fresh.runId !== s.runId && fresh.attempt !== s.attempt, "независимый запуск");
        await fresh.prepare();
        exact(fresh.rows[0].calls, ["init_sender", "init_receiver"], "свежая станция до evaluate");
        const first = fresh.turn(0);
        await fresh.evaluate(first, evaluateInputsTick0());
        checkTrace(options, fresh.rows);
        await fresh.discard(first);
        await fresh.finish();
        await fresh.cleanup.observation();
        report.freshRunId = fresh.runId;
      });
      exact(record.ack, mode, "удержание до конца наблюдения");
    }
    if (testId === "EW-12" || testId === "EW-13") {
      report.e02 = await ordinaryChain(input.facts);
      exact(report.e02, [1, 10, 20, 5], "E02");
    }
    return report;
  });
}
