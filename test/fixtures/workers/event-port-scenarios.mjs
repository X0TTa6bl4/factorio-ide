import { check, wait, until } from "./observe.mjs";
import { EMPTY_PROGRAM, PROBE_SEED, emptyInputs, makeTurn } from "./event-port-contract.mjs";
import { connect, host, same, header, reply, request, uuid, verifyDelivery } from "./event-port-stand.mjs";
import { observePort, watchTimers } from "./event-port-port-log.mjs";

const init = { program: EMPTY_PROGRAM, seed: PROBE_SEED };
const fields = ["runId", "commandId", "stepId", "tick"];
const prepare = (id) => [id, EMPTY_PROGRAM, PROBE_SEED];
function fault(result, code) {
  check(result?.ok === false && result.error.code === code, code + " — " + JSON.stringify(result));
  return result.error;
}

export async function runScenario(testId, ctx) {
  const cases = [null, we01, we02, we03, we04, we05, we06, we07, we08, we09, we10];
  const variants = [];
  const { clock } = ctx;
  async function fresh(label, run, scope) {
    const connection = await connect(scope);
    const { port, epoch, confirmation } = connection;
    const log = observePort(port);
    const lost = [];
    const lifetime = new AbortController();
    const failure = new AbortController();
    function observeFailure({ data }) {
      if (data.failed === connection.attempt) failure.abort("worker-lost");
    }
    self.addEventListener("message", observeFailure);
    const channel = {
      port, epoch, attempt: connection.attempt, confirmation: { ...confirmation, port },
      appOrigin: ctx.appOrigin, mediatorOrigin: ctx.mediatorOrigin,
      signal: lifetime.signal, failure: failure.signal, onLost: (reason) => lost.push(reason),
      revoke: () => connection.inspect("revoke"),
    };
    const turn = makeTurn(uuid(), uuid(), uuid());
    const state = { ...connection, channel, lifetime, lost, log, clock, turn, runId: turn.runId };
    function factory(options) {
      return ctx.createEventPort({ scope: connection.scope, channel, executionProfile: ctx.profile, ...options });
    }
    function open() {
      const result = factory();
      check(result?.ok === true, "открытие " + JSON.stringify(result));
      state.api = result.value;
      return state.api;
    }
    try {
      const start = await connection.diag();
      check(start.guestAlive && !start.guestJournal.length && start.connects.length === 1 &&
        start.connects[0].reason === "connected" && start.connects[0].epoch === epoch, "начальное состояние");
      const detail = await run(Object.assign(state, { factory, open }));
      variants.push({ label, detail });
      return detail;
    } catch (error) {
      throw new Error(label + " — " + error.stack);
    } finally {
      self.removeEventListener("message", observeFailure);
      await connection.dispose();
    }
  }
  await cases[Number(testId.slice(-2))](fresh, ctx);
  return { variants };
}

async function call(s, op, args, payload, expected) {
  const previous = s.log.requests.length;
  const promise = s.api[op](...args);
  check(promise instanceof Promise, "Promise " + op);
  const outcome = await wait(promise, op);
  same(outcome, { ok: true, value: expected }, "ответ клиента " + op);
  const packet = s.log.requests[previous];
  check(packet && s.log.requests.length === previous + 1, "один Request " + op);
  same(packet, { ...request(s, op, payload, previous + 1), operationId: packet.operationId,
    requestId: packet.requestId, generation: packet.generation }, "Request " + op);
  const diag = await s.observe((d) => d.acks.some((a) => a.requestId === packet.requestId), "Ack " + op);
  const byId = (item) => item.requestId === packet.requestId;
  verifyDelivery(packet, diag.replies.find(byId), diag.guestJournal, expected);
  same(diag.acks.filter(byId), [{ ...header(packet), kind: "ack" }], "полный Ack " + op);
  same(s.log.traffic.filter((t) => byId(t.data)).map((t) => t.kind),
    ["request", "reply", "ack"], "решение перед Ack " + op);
  same(s.lost, [], "нет lost");
  return packet;
}

const start = (s) => call(s, "prepare", prepare(s.runId), { runId: s.runId, ...init }, []);
const evaluate = (s) => call(s, "evaluate", [s.turn, emptyInputs()],
  { turn: s.turn, inputs: emptyInputs() }, { ...s.turn, changes: [] });
const close = (s) => call(s, "close", [s.runId], { runId: s.runId }, null);

async function revoked(s) {
  const diag = await s.observe((d) => d.closed, "отзыв на стороне посредника");
  check(diag.guestTerminated && !diag.guestAlive && s.log.closed(), "гость и порт остановлены");
  const before = s.log.requests.length;
  const again = await wait(s.api.prepare(...prepare(s.runId)), "повтор после отзыва");
  check(again?.ok === false && s.log.requests.length === before, "команда после закрытия");
  same(s.clock.active.size, 0, "таймеры после отзыва");
  same((await s.diag()).guestJournal, diag.guestJournal, "нет обработки после отзыва");
  return diag;
}

async function we01(fresh) {
  await fresh("origin", async (s) => {
    s.open();
    await host("http");
    await start(s);
    const diag = await s.diag();
    same(diag.requests.length, 1, "один вход");
    same(diag.guestJournal.length, 1, "одна доставка");
    return { frame: diag.frameUrl, worker: diag.guestWorkerUrl, frameIsolated: diag.isolated,
      guestIsolated: diag.guestIsolated };
  });
}

async function we02(fresh) {
  await fresh("commit", async (s) => {
    s.open();
    await start(s);
    await evaluate(s);
    await call(s, "commit", [s.turn, 1], { turn: s.turn, newVersion: 1 }, null);
    await close(s);
    const diag = await revoked(s);
    for (const key of ["requestId", "operationId"]) {
      same(new Set(s.log.requests.map((q) => q[key])).size, 4, key);
    }
    return diag.guestJournal.map((r) => r.op);
  });
  await fresh("phantom", async (s) => {
    s.open();
    s.log.suppressRequest();
    const pending = s.api.prepare(...prepare(s.runId));
    await until(() => s.log.requests.length, "prepare без доставки");
    const packet = s.log.requests[0];
    await s.inspect("inject", { packet: reply(packet, []) });
    same(await wait(pending, "успех подмены"), { ok: true, value: [] }, "положительная метка");
    const diag = await s.diag();
    same(diag.guestJournal, [], "гость не вызван");
    let rejected = false;
    try { verifyDelivery(packet, s.log.replies[0], diag.guestJournal, []); }
    catch (error) { rejected = error.message.startsWith("журнал гостя"); }
    check(rejected, "фиктивное применение");
  });
}

async function we03(fresh) {
  await fresh("discard", async (s) => {
    s.open();
    await start(s);
    await evaluate(s);
    await call(s, "discard", [s.turn], { turn: s.turn }, null);
    await call(s, "restore", [s.runId, 1, [], []], { runId: s.runId, version: 1, states: [], inbox: [] }, null);
    await close(s);
    return (await revoked(s)).guestJournal.map((r) => r.op);
  });
  await fresh("init", async (s) => {
    const api = s.open();
    const args = [s.runId, 1, [], []];
    fault(await wait(api.restore(...args), "без init"), "invalid-input");
    await call(s, "restore", [...args, init], { runId: s.runId, version: 1, states: [], inbox: [], init }, null);
    fault(await wait(api.restore(...args, init), "повтор init"), "invalid-input");
    return (await s.diag()).guestJournal.map((r) => r.op);
  });
}

async function we04(fresh) {
  for (const reason of ["origin", "source", "attempt", "ports"]) {
    same(await host("probe", { reason }), reason, "непринятый connect");
  }
  const previous = await fresh("genuine", async (s) => {
    s.open();
    await start(s);
    return s.confirmation;
  });
  for (const kind of ["missing", "stale", "unproved", "foreign-port"]) {
    await fresh(kind, async (s) => {
      const foreign = new MessageChannel();
      try {
        const channel = kind === "missing" ? null : { ...s.channel };
        if (kind === "stale") channel.confirmation = { ...previous, port: s.port };
        if (kind === "unproved") delete channel.confirmation;
        if (kind === "foreign-port") channel.port = foreign.port1;
        fault(s.factory({ channel }), "event-isolation-unavailable");
        same((await s.diag()).guestJournal, [], "нет обработки");
      } finally {
        foreign.port1.close();
        foreign.port2.close();
      }
    });
  }
  await fresh("page", async (s) => {
    const packet = request(s, "prepare", { runId: s.runId, ...init });
    const state = await host("page-request", { attempt: s.attempt, packet });
    same([state.pageRequests, state.requests.length, state.posted], [1, 0, 0], "страница без прав");
    same(state.guestJournal, [], "нет команд со страницы");
    s.open();
    await start(s);
  });
}

async function we05(fresh, ctx) {
  for (const field of Object.keys(ctx.profile)) {
    for (const value of [undefined, 0, -1, 0.5, "x", Number.MAX_SAFE_INTEGER + 1, 1, Number.MAX_SAFE_INTEGER]) {
      await fresh(field + "/" + String(value), async (s) => {
        const executionProfile = { ...ctx.profile, [field]: value };
        if (value === undefined) delete executionProfile[field];
        const index = s.clock.timers.length;
        const result = s.factory({ executionProfile });
        if (value === 1 || value === Number.MAX_SAFE_INTEGER) {
          check(result.ok === true, "граница pos");
        } else fault(result, "invalid-input");
        const state = await s.diag();
        same([s.log.requests.length, state.guestJournal.length, s.clock.timers.length - index],
          [0, 0, 0], "никакой отправки или таймера до prepare");
      });
    }
  }
}

async function we06(fresh, ctx) {
  const ops = ["step", "open", "fetch"];
  const forbidden = ["token", "project", "drive", "executionProfile", "port"];
  if (ctx.mode === "atomic") forbidden.push("sab");
  for (const key of [...ops, ...forbidden]) {
    await fresh(key, async (s) => {
      const api = s.open();
      await start(s);
      const op = ops.includes(key) ? key : "evaluate";
      const inputs = emptyInputs();
      const extra = new MessageChannel();
      if (key === "port") inputs.port = extra.port2;
      else if (key === "sab") inputs.inbox.push({ nested: new SharedArrayBuffer(4) });
      else if (op === "evaluate") inputs[key] = "leak";
      try {
        if (op !== "evaluate") check(typeof api[op] !== "function", "публичная операция " + op);
        const invalid = op !== "evaluate" ? { ...inputs, op } : inputs;
        fault(await wait(api.evaluate(s.turn, invalid), "локальная форма"), "invalid-input");
        same(s.log.requests.length, 1, "ошибка до отправки");
        const bad = request(s, op, { turn: s.turn, inputs }, 2);
        let serializer;
        try {
          s.log.sendRaw(bad, key === "port" ? [extra.port2] : []);
        } catch (error) {
          if (key !== "sab" || error.name !== "DataCloneError") throw error;
          serializer = error.name;
        }
        if (!serializer) {
          const diag = await s.observe((d) => d.messageErrors || d.replies.length > 1, "сырой запрос");
          if (diag.messageErrors) {
            check(key === "sab" && diag.messageErrors === 1, "неожиданный messageerror");
            serializer = "messageerror";
          } else {
            const response = diag.replies.at(-1);
            fault(response.result, "invalid-input");
            same(header(response), header(bad), "адрес отказа");
            same(diag.requests.at(-1).ports, Number(key === "port"), "фактическая передача порта");
          }
        }
        same((await s.diag()).guestJournal.map((row) => row.op), ["prepare"], "отказ до гостя");
        return serializer ?? "invalid-input";
      } finally {
        extra.port1.close();
        extra.port2.close();
      }
    });
  }
  await fresh("positive", async (s) => {
    s.open();
    await start(s);
    await evaluate(s);
  });
}

async function heldReply(s, op, invoke) {
  await s.inspect("hold", { op });
  const initial = s.log.requests.length;
  const replies = s.log.replies.length;
  let settled = false;
  const pending = invoke().then((result) => { settled = true; return result; });
  const diag = await s.observe((d) => d.replies.length > initial, "точка удержания " + op);
  const packet = s.log.requests[initial];
  const real = diag.replies.at(-1);
  same(header(real), header(packet), "ответ удержан");
  check(!settled && real.result.ok && real.op === op, "нет преждевременного решения");
  return {
    packet, real,
    async rejectEarly(bad) {
      await s.inspect("inject", { packet: bad });
      await until(() => s.log.replies.length > replies, "доставка подмены");
      const state = await s.diag();
      same(s.log.replies.at(-1), bad, "изменённый пакет");
      check(!settled && !s.lost.length, "подмена завершила ожидание");
      same([s.log.acks.length, state.acks.length], [initial, initial], "нет Ack подмены");
    },
    async release() {
      await s.inspect("release");
      const result = await wait(pending, "исходный ответ");
      same(result, real.result, "одно принятое решение");
      same(s.log.acks.slice(initial), [{ ...header(packet), kind: "ack" }], "Ack подлинника");
    },
  };
}

async function we07(fresh) {
  for (const field of fields) {
    await fresh("commit/" + field, async (s) => {
      const api = s.open();
      await start(s);
      await evaluate(s);
      const bad = { ...s.turn, [field]: field === "tick" ? 1 : uuid() };
      fault(await wait(api.commit(bad, 1), "чужой ход"), "stale");
      same((await s.diag()).guestJournal.map((row) => row.op), ["prepare", "evaluate"], "нет commit");
    });
  }
  for (const field of [...fields, "epoch", "sessionId"]) {
    await fresh("reply/" + field, async (s) => {
      const api = s.open();
      await start(s);
      const held = await heldReply(s, "evaluate", () => api.evaluate(s.turn, emptyInputs()));
      same(held.real, reply(held.packet, { ...s.turn, changes: [] }), "подлинный evaluate");
      const bad = structuredClone(held.real);
      if (fields.includes(field)) bad.result.value[field] = field === "tick" ? 1 : uuid();
      else bad[field] = uuid();
      await held.rejectEarly(bad);
      await held.release();
      await call(s, "commit", [s.turn, 1], { turn: s.turn, newVersion: 1 }, null);
    });
  }
}

function timer(s, index, sent, fired) {
  const records = s.clock.timers.slice(index).filter((t) => t.delay === 1000);
  same(records.length, 1, "внешний таймер профиля");
  const [record] = records;
  check(record.armed <= sent + 20 && record.armed >= sent - 20, "таймер от отправки");
  check(fired ? record.fired >= record.armed + 999 : record.cleared !== undefined && !record.fired,
    "срабатывание/снятие таймера " + JSON.stringify(record));
  return record;
}

async function failed(s, result, code) {
  same(fault(result, code).retryable, false, "без повторов");
  const state = await revoked(s);
  same(s.lost.length, 1, "один lost");
  return state;
}

async function we08(fresh) {
  for (const phase of ["commit", "restore", "discard"]) {
    for (const drop of ["ack", "reply", "guest-reply"]) {
      await fresh(phase + "/" + drop, async (s) => {
        const api = s.open();
        await start(s);
        if (phase !== "restore") await evaluate(s);
        const args = phase === "commit" ? [s.turn, 1] :
          phase === "restore" ? [s.runId, 1, [], []] : [s.turn];
        const index = s.clock.timers.length;
        if (drop === "guest-reply") await s.inspect("drop-guest", { op: phase });
        else s.log.dropNext(drop);
        const result = await wait(api[phase](...args), phase + "/" + drop);
        const attempts = s.log.traffic.filter((t) => t.kind === "request" && t.data.op === phase);
        same(attempts.length, 1, "не повторять " + phase);
        const [{ data: packet, at }] = attempts;
        const record = timer(s, index, at, drop !== "ack");
        const rows = s.log.traffic.filter((t) => t.data.op === phase);
        const diag = await s.diag();
        same(diag.guestJournal.filter((r) => r.op === phase).length, 1, "одна операция");
        if (drop === "guest-reply") {
          same(diag.dropped, packet.requestId, "потеря у гостя");
          same(rows.map((t) => t.kind), ["request"], "нет решения");
        } else {
          verifyDelivery(packet, rows[1].data, diag.guestJournal, null);
          same(rows.filter((t) => t.lost).map((t) => t.kind), [drop], "точка потери");
        }
        if (drop !== "ack") {
          same(rows.filter((t) => t.kind === "ack").length, 0, "нет Ack без решения");
          await failed(s, result, "outcome-unknown");
        } else {
          same(result, { ok: true, value: null }, "подтверждённое решение");
          same(diag.acks.filter((a) => a.op === phase), [], "Ack потерян");
          // Повторяем тот же пакет до Ack. Ответ берётся из памяти транспорта 0001.
          s.log.sendRaw(packet);
          const after = await s.observe((d) => d.acks.some((a) => a.op === phase), "повтор Ack");
          const answer = reply(packet, null);
          same(after.replies.filter((r) => r.op === phase), [answer, answer], "повтор Reply");
          same(after.acks.filter((a) => a.op === phase),
            [{ ...header(packet), kind: "ack" }], "принят повтор Ack");
          same(after.guestJournal, diag.guestJournal, "гость не вызван повторно");
          same(s.lost.length, 0, "нет lost при потере Ack");
          await close(s);
        }
        return record;
      });
    }
  }
}

async function interrupt(s, cause) {
  await s.inspect("pause", { op: "evaluate" });
  const index = s.clock.timers.length;
  const pending = s.api.evaluate(s.turn, emptyInputs());
  const entered = await s.observe((d) => d.guestJournal.some((r) => r.op === "evaluate"), "вход evaluate");
  const sent = s.log.traffic.find((t) => t.kind === "request" && t.data.op === "evaluate");
  same(entered.guestJournal.at(-1).requestId, sent.data.requestId, "принят текущий запрос");
  if (cause === "worker-lost") await s.inspect("crash");
  const result = await wait(pending, cause);
  const finished = performance.now();
  const record = timer(s, index, sent.at, cause === "timeout");
  const stopped = await failed(s, result, cause);
  const crashed = stopped.errors.some((message) => message.includes("потеря инертного Worker"));
  same(crashed, cause === "worker-lost", "ошибка Worker");
  const stale = reply(sent.data, { ...s.turn, changes: [] });
  // Порт уже закрыт. Дополнительно доставляем событие на сам объект клиента,
  // чтобы не засчитать отбрасывание сообщения браузером за проверку обработчика.
  await s.inspect("inject", { packet: stale });
  const before = s.log.replies.length;
  s.port.dispatchEvent(new MessageEvent("message", { data: stale }));
  same(s.log.replies[before], stale, "задержанный ответ evaluate");
  await s.diag();
  same(s.log.acks.filter((a) => a.op === "evaluate"), [], "нет Ack после отзыва");
  same(s.lost.length, 1, "однократная потеря");
  same(s.log.requests.map((r) => r.op), ["prepare", "evaluate"], "поздний успех не возобновляет обмен");
  return { record, finished, errors: stopped.errors, guestTerminated: stopped.guestTerminated };
}

async function we09(fresh) {
  for (const cause of ["timeout", "worker-lost"]) {
    await fresh(cause, async (s) => {
      s.open();
      await start(s);
      return interrupt(s, cause);
    });
  }
}

async function we10(fresh) {
  const expected = {
    loss: ["prepare", "evaluate"],
    close: ["prepare", "close"],
    session: ["prepare"],
  };
  for (const kind of ["loss", "close", "session"]) {
    const scope = { projectId: uuid(), sessionId: uuid() };
    const next = kind === "session" ? { ...scope, sessionId: uuid() } : scope;
    const previous = await fresh(kind, async (s) => {
      s.open();
      await start(s);
      const stale = structuredClone(s.log.replies[0]);
      if (kind === "loss") await interrupt(s, "worker-lost");
      if (kind === "close") await close(s);
      if (kind === "session") s.lifetime.abort(next);
      const state = await revoked(s);
      same(state.guestJournal.map((r) => r.op), expected[kind], "нет повторных операций");
      return { runId: s.runId, stale };
    }, scope);

    await fresh(kind + "/reset", async (s) => {
      check(s.runId !== previous.runId && s.epoch !== previous.stale.epoch, "новый запуск и epoch");
      const api = s.open();
      const held = await heldReply(s, "prepare", () => api.prepare(...prepare(s.runId)));
      await held.rejectEarly(previous.stale);
      await held.release();
      const state = await s.diag();
      verifyDelivery(held.packet, held.real, state.guestJournal, []);
      same(state.guestJournal.map((row) => row.payload.runId), [s.runId], "только новый запуск");
      same(s.lost, [], "нет lost после сброса");
      await close(s);
      await revoked(s);
    }, next);
  }
}

// Если публичная фабрика ещё отсутствует, проверить достижимость границы
// и чувствительность наблюдателя без эмуляции EventPort. Итог кейса остаётся RED.
export async function probeBeforeEntry(testId) {
  const s = await connect();
  const log = observePort(s.port);
  const runId = uuid();
  const turn = makeTurn(runId, uuid(), uuid());
  const prepared = request(s, "prepare", { runId, ...init });
  const evaluated = request(s, "evaluate", { turn, inputs: emptyInputs() }, 2);
  let detail;
  async function exchange(packet, expected, ack = true) {
    const n = log.replies.length;
    s.port.postMessage(packet);
    await until(() => log.replies.length > n, packet.op);
    const diag = await s.diag();
    verifyDelivery(packet, log.replies[n], diag.guestJournal, expected);
    if (ack) s.port.postMessage({ kind: "ack", ...header(packet) });
  }
  try {
    if (testId === "WE-01") await host("http");
    await exchange(prepared, []);
    let packet = prepared;
    let expected = [];
    if (testId === "WE-02" || testId === "WE-08") {
      await exchange(evaluated, { ...turn, changes: [] });
      packet = request(s, "commit", { turn, newVersion: 1 }, 3);
      expected = null;
      await exchange(packet, null, testId !== "WE-08");
      if (testId === "WE-08") {
        await exchange(packet, null);
        const diag = await s.observe((d) => d.acks.length === 3, "повтор Ack");
        same(diag.guestJournal.length, 3, "один commit");
      }
    }
    if (testId === "WE-03") {
      await exchange(evaluated, { ...turn, changes: [] });
      await exchange(request(s, "discard", { turn }, 3), null);
      packet = request(s, "restore", { runId, version: 1, states: [], inbox: [] }, 4);
      expected = null;
      await exchange(packet, null);
    }
    if (testId === "WE-04") {
      for (const reason of ["origin", "source", "attempt"]) {
        same(await host("probe", { reason }), reason, reason);
      }
    }
    if (testId === "WE-05") {
      const trace = watchTimers();
      clearTimeout(setTimeout(() => {}, 1000));
      same(trace.timers.map((t) => t.delay), [1000], "контроль наблюдения таймера");
      same(trace.active.size, 0, "снятие таймера");
    }
    if (testId === "WE-06") {
      for (const key of ["step", "open", "fetch", "token", "project", "drive", "executionProfile"]) {
        const bad = structuredClone(evaluated);
        if (["step", "open", "fetch"].includes(key)) bad.op = key;
        else bad.payload.inputs[key] = "leak";
        const n = log.replies.length;
        s.port.postMessage(bad);
        await until(() => log.replies.length > n, "отказ посредника");
        fault(log.replies[n].result, "invalid-input");
        same((await s.diag()).guestJournal.length, 1, "до гостя");
      }
    }
    if (testId === "WE-07") {
      await s.inspect("hold", { op: "evaluate" });
      s.port.postMessage(evaluated);
      const d = await s.observe((v) => v.replies.length === 2, "барьер evaluate");
      const bad = structuredClone(d.replies[1]);
      bad.result.value.tick = 1;
      await s.inspect("inject", { packet: bad });
      await until(() => log.replies.length === 2, "чужой Turn");
      same(log.replies[1], bad, "чужой ответ");
      await s.inspect("release");
      await until(() => log.replies.length === 3, "подлинник");
      packet = evaluated;
      expected = { ...turn, changes: [] };
      verifyDelivery(packet, log.replies[2], d.guestJournal, expected);
    }
    if (testId === "WE-09") {
      await s.inspect("pause", { op: "evaluate" });
      s.port.postMessage(evaluated);
      await s.observe((d) => d.guestJournal.length === 2, "вход evaluate");
      await s.inspect("crash");
      const d = await s.observe((d) => d.guestTerminated, "авария");
      check(d.errors.length === 1, "нет наблюдаемой ошибки");
    }
    if (testId === "WE-10") {
      await exchange(request(s, "close", { runId }, 2), null);
      const d = await s.inspect("revoke");
      check(d.closed && d.guestTerminated, "остановка");
    }
    const diag = await s.diag();
    const decision = diag.replies.find((item) => item.requestId === packet.requestId && item.op === packet.op);
    verifyDelivery(packet, decision, diag.guestJournal, expected);
    const withoutEffect = diag.guestJournal.filter((r) => r.requestId !== packet.requestId);
    let rejected = false;
    try { verifyDelivery(packet, decision, withoutEffect, expected); }
    catch (error) { rejected = error.message.startsWith("журнал гостя"); }
    check(rejected, "наблюдатель пропустил потерю эффекта");
    detail = { frame: diag.frameUrl, worker: diag.guestWorkerUrl, ops: diag.guestJournal.map((row) => row.op),
      rejected, frameIsolated: diag.isolated, guestIsolated: diag.guestIsolated };
  } finally {
    await s.dispose();
  }
  return detail;
}
