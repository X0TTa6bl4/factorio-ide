import { createWorkers } from "../../../src/workers/index.js";
import { address, check, observe, on, until, wait } from "./observe.mjs";
import { N, pool } from "./summation.mjs";

const [X, Y] = pool;
const id = () => crypto.randomUUID();
const valid = () => true;
const operations = {
  analyze: { type: "read", replaceable: true, validate: valid },
  append: { type: "change", validate: valid },
  cache: { type: "read", validate: valid },
};
function same(a, b, label) {
  check(JSON.stringify(a) === JSON.stringify(b), label + " — " + JSON.stringify(a));
}
function value(result) {
  check(result.ok, JSON.stringify(result));
  return result.value;
}
function empty(count) {
  check(Object.values(count).every((n) => n === 0), "остаточные ресурсы " + JSON.stringify(count));
}

async function open(mode, timed = false, projectId = id()) {
  const trace = timed ? null : observe();
  const scope = { projectId, sessionId: id() };
  const atomic = mode === "atomic";
  const pending = new Map();
  const marks = [];
  const errors = [];
  const events = [];
  const applications = [];
  const stores = [];
  const requests = [];
  const seq = new Map();
  let worker;
  let cells;
  let timing;
  let release;
  const seen = (position, requestId) => marks.find((m) =>
    m.position === position && (!requestId || m.requestId === requestId));

  const manager = createWorkers({
    start({ role }) {
      check(role === "Analysis" && !worker, "повторный запуск");
      const url = "./cancellation-worker.mjs" + (timed ? "?timed" : "");
      worker = new Worker(url, { type: "module" });
      trace?.worker(worker);
      on.call(worker, "error", (e) => errors.push(e.message));
      on.call(worker, "message", ({ data }) => {
        if (data?.fixture !== "wc") return;
        if (data.id) {
          pending.get(data.id)?.(data.state);
          pending.delete(data.id);
        } else if (data.position === "released") release = data;
        else if (timing && data.requestId === timing.a) {
          if (data.position === "first") {
            timing.firstA = performance.now();
            timing.before = data.count;
            timing.switch();
          } else if (data.position === "exit") {
            timing.processed = data.processed;
            timing.observed = data.observed;
          }
        } else if (timing && data.requestId === timing.b && data.position === "startedB") {
          timing.startedB = performance.now();
          timing.firstB = data.first;
        } else marks.push(data);
      });
      return worker;
    },
  });

  const nativeWorkerPost = Worker.prototype.postMessage;
  const nativePost = MessagePort.prototype.postMessage;
  const store = Atomics.store;
  const NativeChannel = MessageChannel;
  Worker.prototype.postMessage = function (packet, options) {
    if (packet.kind === "connect") {
      cells = packet.cancellation?.cells;
      if (packet.cancellation) same(packet.cancellation.lanes, pool, "полосы connect");
    }
    return nativeWorkerPost.call(this, packet, options);
  };

  function signal() {
    if (timing) {
      timing.cancel = performance.now();
      timing.signals++;
    }
  }

  // Перед настоящими вызовами postMessage и Atomics.store.
  MessagePort.prototype.postMessage = function (packet, options) {
    if (packet?.requestId) {
      if (timing) {
        if (packet.kind === "request") timing.sent++;
        if (packet.kind === "cancel") signal();
      } else events.push({ kind: packet.kind, ...address(packet) });
    }
    return nativePost.call(this, packet, options);
  };
  Atomics.store = (view, index, next) => {
    if (cells && view.buffer === cells.buffer) {
      if (!timed) stores.push({ index, next, received: trace.received.length });
      if (next === 1) signal();
    }
    return store(view, index, next);
  };
  if (timed) globalThis.MessageChannel = class extends NativeChannel {
    constructor() {
      super();
      on.call(this.port1, "message", ({ data }) => {
        if (timing && data.kind === "reply" && data.requestId === timing.a) {
          timing.free = performance.now();
        }
      });
    }
  };

  function command(cmd, requestId) {
    const key = id();
    const { promise, resolve } = Promise.withResolvers();
    pending.set(key, resolve);
    worker.postMessage({ fixture: "wc", cmd, id: key, requestId });
    return wait(promise, cmd);
  }

  async function close() {
    try {
      trace?.intercept(() => false);
      value(await wait(manager.release(scope), "release"));
      check(release && !errors.length, "завершение Worker " + errors.join(", "));
      if (!timed) {
        empty(release.resources);
        empty(trace.count());
      }
    } finally {
      trace?.cleanup();
      Worker.prototype.postMessage = nativeWorkerPost;
      MessagePort.prototype.postMessage = nativePost;
      Atomics.store = store;
      globalThis.MessageChannel = NativeChannel;
    }
  }

  try {
    const target = value(await wait(manager.acquire("Analysis", scope), "acquire"));
    check(target.mode === mode, "режим Analysis");
    const options = { scope, operations, lanes: pool, apply(result, header) {
      if (timing) timing.applied++;
      else applications.push({ result, ...address(header) });
    } };
    const link = value(await wait(manager.client("Analysis", options), "client"));
    const connection = seen("connected");
    check(connection && connection.isolated === atomic, "изоляция Worker");

    function send(first, extra = {}, lane = X, op = "analyze") {
      const next = (seq.get(lane) ?? 0) + 1;
      seq.set(lane, next);
      const packet = {
        protocol: 1, ...scope, epoch: target.epoch, requestId: id(), lane, seq: next, generation: next - 1,
        kind: "request", op, payload: op === "analyze" ? { first, ...extra } : extra,
      };
      if (op === "append") packet.operationId = id();
      if (timing) timing[first === 1 ? "a" : "b"] = packet.requestId;
      const request = { packet, key: packet.requestId };
      if (!timed) requests.push(request);
      request.done = link.request(packet).then((result) => {
        request.result = result;
        return result;
      });
      return request;
    }

    async function barrier(job, phase = "first") {
      await until(() => seen(phase, job.key), phase);
      return seen(phase, job.key);
    }

    function cancel(job) {
      link.cancel(job.packet.lane, job.packet.generation);
    }

    function reset() {
      requests.length = events.length = applications.length = stores.length = marks.length = 0;
      if (trace) trace.sent.length = trace.received.length = 0;
      return command("reset");
    }

    return {
      scope, mode, atomic, cells, connection, trace, events, applications, stores, requests, send, cancel,
      barrier, close, reset, inspect: () => command("inspect"), resume: (job) => command("resume", job.key),
      duplicate: () => manager.client("Analysis", { ...options, lanes: [X, X] }),
      measure: (s) => { timing = s; },
    };
  } catch (error) {
    await close();
    throw error;
  }
}

const result = (job) => wait(job.done, job.packet.op);
const jobOf = (s, req) => s.jobs.find((j) => j.header.requestId === req.key);
const sent = (f, kind, job) => f.events.filter((e) =>
  e.kind === kind && (!job || e.requestId === job.key));
const applied = (f) => f.applications.filter((a) => a.op === "analyze").map((a) => a.result.value);

function compare(f, snapshot) {
  const packets = sent(f, "request").map(address);
  same(f.trace.sent.filter((p) => p.kind === "request").map(address), packets, "postMessage");
  same(snapshot.received.filter((p) => p.kind === "request").map(address), packets, "полученные запросы");
  same(snapshot.jobs.map((job) => address(job.header)),
    packets.filter((p) => p.op === "analyze"), "входы в обработчик");
  same(snapshot.received.filter((p) => p.kind === "cancel").map(address),
    sent(f, "cancel").map(address), "полученные Cancel");
  for (const app of f.applications) {
    const sent = snapshot.sent.find((p) => p.kind === "reply" && p.requestId === app.requestId);
    check(sent, "применение без отправки");
    same(address(app), address(sent), "метки принятого ответа");
  }
}

async function clean(f, first) {
  const current = f.send(first, {}, pool[2]);
  const answer = value(await result(current));
  const state = await f.inspect();
  const job = jobOf(state, current);
  check(answer === N + first - 1 && state.cache === answer, "чистый итог");
  same([job.reads, job.writes, state.jobs.length, state.sent.length,
    sent(f, "request").length, f.applications.length], [N, 1, 1, 1, 1, 1], "наблюдатель");
  compare(f, state);
  await f.reset();
}

async function calibrate(f) {
  await clean(f, 1);
  await clean(f, 2);
  const a = f.send(1, { pause: "first" }, pool[2]);
  const held = await f.barrier(a);
  f.cancel(a);
  if (sent(f, "cancel", a).length) await f.barrier(a, "cancel");
  await f.resume(a);
  const outcome = await result(a);
  const snap = await f.inspect();
  const job = jobOf(snap, a);
  const signals = f.atomic ? f.stores.filter((s) => s.next === 1).length : sent(f, "cancel", a).length;
  const detected = f.atomic ? snap.loaded.some((item) => item.value === 1) : job.cancelAt !== null;
  // Даже без нового контекста сначала выполним собственное наблюдение кейса.
  const ready = job.checks && job.yields && job.observed !== null && job.reads >= held.count &&
    job.reads < N && signals === 1 && detected && outcome.error?.code === "cancelled";
  await f.reset();
  check((await f.inspect()).cache === 7, "кеш после калибровки");
  return ready;
}

async function verifyCurrent(f, b, expected) {
  same(value(await result(b)), expected, "новый итог");
  const state = await f.inspect();
  const job = jobOf(state, b);
  same([job.reads, job.writes, state.cache], [N, 1, expected], "новое чтение и запись");
  return state;
}

async function queue(f, count) {
  const a = f.send(1, { pause: "first" });
  await f.barrier(a);
  // Вся серия синхронна. До её завершения наблюдатель не уступает управление,
  // не дожидается освобождения очереди и не подсказывает отправителю отмену.
  const batch = Array.from({ length: count }, (_, i) => f.send(i === count - 1 ? 3 : 2));
  const c = batch.at(-1);
  const packets = f.requests.map(({ packet }) => packet);
  same(new Set(packets.map((p) => p.requestId)).size, count + 1, "число уникальных requestId");
  check(packets.every((p, i) => p.seq === i + 1 && p.generation === i), "пропущено поколение");
  const displaced = await wait(Promise.all(batch.slice(0, -1).map((j) => j.done)), "вытесненные ожидания");
  const live = f.requests.filter((item) => !item.result);
  const before = await f.inspect();
  const pre = sent(f, "request");
  const signals = f.atomic ? f.stores.filter((e) => e.next === 1).length : sent(f, "cancel").length;
  await f.resume(a);
  const all = await wait(Promise.all(f.requests.map((j) => j.done)), "окончание всей серии");
  const state = await f.inspect();
  const cancelled = displaced.filter((r) => r.error?.code === "cancelled").length;
  const measured = {
    issued: packets.length, completed: all.length, before: pre.length,
    sent: sent(f, "request").length, entries: state.jobs.length, cancelled,
  };
  same(measured, { issued: count + 1, completed: count + 1, before: 1, sent: 2, entries: 2,
    cancelled: count - 1 }, "состав серии");
  same(live.map((j) => j.key), [a.key, c.key], "не 1+1");
  same(before.jobs.map((j) => j.header.requestId), [a.key], "ранняя доставка");
  same(pre.map((j) => j.requestId), [a.key], "ранняя отправка");
  same(signals, 1, "сигналы активному");
  same(sent(f, "cancel").length, Number(!f.atomic), "лишний Cancel");
  same(all[0].error?.code, "cancelled", "A");
  await verifyCurrent(f, c, N + 2);
  same(state.jobs.map((e) => e.header.requestId), [a.key, c.key], "фактические входы");
  same(applied(f), [N + 2], "итог назначения");
  return { ...measured, activeAndWaiting: live.length, only: [a.key, c.key], sum: N + 2 };
}

function cut(job, atomic, held) {
  check(held >= 1 && held <= 256 && N - held >= 10 * 256, "первый блок");
  check(job.reads < N, "полный проход A");
  check(job.reads >= held && job.observed !== null && job.writes === 0, "сигнал не наблюдался");
  if (atomic) {
    check(job.blocks.length <= 2 && job.reads - held <= 256, "лишняя порция после флага");
  } else {
    check(job.cancelAt !== null && job.reads === job.cancelAt, "чтения после Cancel");
  }
}

async function interrupt(f, force) {
  const a = f.send(1, { pause: "first", force });
  const held = await f.barrier(a);
  f.cancel(a);
  if (sent(f, "cancel", a).length) await f.barrier(a, "cancel");
  await f.resume(a);
  const r = await result(a);
  const state = await verifyCurrent(f, f.send(2), N + 1);
  const job = jobOf(state, a);
  if (force) {
    let rejection;
    try { cut(job, f.atomic, held.count); } catch (error) { rejection = error.message; }
    same(rejection, "полный проход A", "дефект пропущен");
  } else cut(job, f.atomic, held.count);
  same([r.ok, r.error?.code], [false, "cancelled"], "исход A после " + job.reads + " чтений");
  same(applied(f), [N + 1], "приложение");
  return {
    reads: job.reads, barrier: held.count, beforeCancel: job.cancelAt,
    afterCancel: f.atomic ? job.reads - held.count : job.reads - job.cancelAt, rejectedFull: force,
  };
}

async function blocks(f, name) {
  const clock = name === "реальные часы" ? undefined : [0];
  const series = [];
  for (const size of [255, 256, 257]) {
    const job = f.send(1, clock ? { size, clock } : { size });
    same(value(await result(job)), size, "граница длины");
    const groups = jobOf(await f.inspect(), job).blocks;
    if (clock) same(groups, size <= 256 ? [size] : [256, 1], "разбиение длины");
    check(groups.every((n) => n > 0 && n <= 256), "граница блока");
    series.push(groups);
  }
  if (clock) for (const end of [4, 5]) {
    const job = f.send(1, { size: 3, clock: [0, 3, end] });
    same(value(await result(job)), 3, "граница времени");
    const groups = jobOf(await f.inspect(), job).blocks;
    same(groups, [2, 1], "уступка при " + end + " мс");
    series.push(groups);
  }
  return series;
}

async function halt(f, phase) {
  const a = f.send(1, { pause: phase });
  const held = await f.barrier(a, phase);
  same([held.reads, held.cache], [N, phase === "cache" ? 7 : N], "точка отмены");
  f.cancel(a);
  if (sent(f, "cancel", a).length) await f.barrier(a, "cancel");
  await f.resume(a);
  const answer = await result(a);
  const cache = value(await result(f.send(0, {}, "inspect", "cache")));
  const before = await f.inspect();
  const job = jobOf(before, a);
  const success = before.sent.filter((e) => e.requestId === a.key && !e.code);
  await verifyCurrent(f, f.send(2), N + 1);
  same([cache, job.writes, success.length], [held.cache, Number(phase === "publish"), 0], "кеш до B");
  same(answer.error?.code, "cancelled", "исход A");
  same(applied(f), [N + 1], "выдача B");
  return { cache, writesA: job.writes, successesA: success.length, sum: N + 1 };
}

// Перехват на границе настоящего входящего события. После снятия фильтра
// подаём ту же дейтаграмму тому же порту, включая отдельную позднюю копию.
async function intercept(f, first, lane = X, op = "analyze", extra = {}) {
  const job = f.send(first, extra, lane, op);
  f.trace.intercept((p) => p.kind === "reply" && p.requestId === job.key);
  await until(() => f.trace.intercepted.length === 1, "доставленный Reply");
  const item = f.trace.intercepted[0];
  check(item.data.result.ok && !job.result, "не удержан успех");
  same(address(item.data), address(job.packet), "корреляция");
  f.trace.intercept(() => false);
  return { job, item };
}

async function late(f, third) {
  const { job: a, item } = await intercept(f, 1);
  const b = f.send(2);
  f.trace.replay();
  await result(a);
  const afterA = applied(f);
  f.trace.intercept((p) => p.kind === "reply" && p.requestId === b.key);
  await until(() => f.trace.intercepted.length === 1, "удержан B");
  same(f.trace.intercepted[0].data.result.value, N + 1, "удержан другой ответ");
  const beforeB = applied(f);
  const c = third ? f.send(3) : null;
  f.trace.replay();
  const outcome = await result(b);
  const expected = third ? N + 2 : N + 1;
  await verifyCurrent(f, c ?? b, expected);
  item.target.dispatchEvent(new MessageEvent("message", { data: item.data }));
  await f.inspect();
  same([afterA, beforeB, applied(f)], [[], [], [expected]], "назначение после A, до B и после дубля");
  if (third) same(outcome.error?.code, "cancelled", "B успел примениться");
  same(applied(f), [expected], "повторная публикация");
  return applied(f);
}

async function independent(f) {
  const a = f.send(1, { pause: "first" });
  const other = f.send(1, { pause: "first" }, Y);
  await Promise.all([f.barrier(a), f.barrier(other)]);
  f.cancel(a);
  f.cancel(a);
  if (f.atomic) same(Array.from(f.cells ?? []).slice(0, 2), [1, 0], "два независимых флага");
  else {
    same(sent(f, "cancel").map((p) => p.requestId), [a.key], "лишний Cancel");
    await f.barrier(a, "cancel");
  }
  await f.resume(other);
  same(value(await result(other)), N, "вторая полоса");
  if (f.atomic) same(f.cells[0], 1, "ранний сброс");
  await f.resume(a);
  const cancelled = await result(a);
  const b = f.send(2, { pause: "first" });
  await f.barrier(b);
  f.cancel(a);
  if (f.atomic) {
    same(Array.from(f.cells).slice(0, 2), [0, 0], "сигнал прошлого поколения");
    const writes = f.stores.filter((s) => s.index === 0);
    const raised = writes.findIndex((s) => s.next === 1);
    check(raised >= 0 && writes[raised + 1]?.next === 0 && writes[raised + 1].received >= 2,
      "сброс до завершения A");
    check(!f.stores.some((s) => s.index === 1 && s.next === 1), "сигнал соседа");
  } else same(sent(f, "cancel").length, 1, "старый Cancel повторён");
  await f.resume(b);
  const state = await verifyCurrent(f, b, N + 1);
  same([cancelled.ok, cancelled.error?.code], [false, "cancelled"], "первая полоса");
  if (f.atomic) check(state.loaded.some((e) => e.index === 0 && e.value === 1) &&
    state.loaded.some((e) => e.index === 1 && e.value === 0) &&
    !state.loaded.some((e) => e.index === 1 && e.value === 1), "чтение чужой ячейки");
  same(applied(f), [N, N + 1], "разные документы");
  return applied(f);
}

async function edits(f) {
  const { job } = await intercept(f, 0, "edits", "append", { part: "AB" });
  const a = f.send(1, { pause: "first" });
  await f.barrier(a);
  const b = f.send(2);
  f.trace.replay();
  same(value(await result(job)), "AB", "исходная запись");
  await f.resume(a);
  const outcome = await result(a);
  const answer = await result(b);
  for (const part of ["C", "D"]) value(await result(f.send(0, { part }, "edits", "append")));
  const state = await f.inspect();
  const changes = f.applications.filter((e) => e.op === "append");
  same(changes.map((e) => e.result.value), ["AB", "ABC", "ABCD"], "решения записей");
  same(state.changes.map((e) => e.part), ["AB", "C", "D"], "предметные записи");
  same(new Set(state.changes.map((e) => e.operationId)).size, 3, "operationId");
  same(sent(f, "request").filter((p) => p.op === "append").length, 3, "повторная передача записи");
  same(sent(f, "ack").filter((p) => p.op === "append").length, 3, "подтверждения записей");
  check(!sent(f, "cancel").some((p) => p.op === "append"), "отмена записи");
  same([state.text, applied(f)], ["ABCD", [N + 1]], "текст и результаты после трёх решений");
  same(value(answer), N + 1, "результат B");
  same(outcome.error?.code, "cancelled", "замена A");
  return state.text;
}

async function run(f, test, name) {
  if (test === "WC-01") return queue(f, 2);
  if (test === "WC-02") {
    if (name === "прерывание") return interrupt(f, false);
    if (name === "очередь задач") {
      const current = f.send(1, { turn: true });
      const s = await verifyCurrent(f, current, N);
      const job = jobOf(s, current);
      check(job.turnAt > 0 && job.turnAt < N, "нет задачи внутри прохода");
      return job.turnAt;
    }
    return blocks(f, name);
  }
  if (test === "WC-03") return halt(f, "cache");
  if (test === "WC-04") return late(f, name === "введён C");
  if (test === "WC-05") return queue(f, 100);
  if (test === "WC-06") {
    if (name === "два документа") return independent(f);
    const unknown = name === "посторонняя полоса";
    const outcome = unknown ? await result(f.send(1, {}, "analysis:Z")) : await wait(f.duplicate(), name);
    same([outcome.ok, outcome.error?.code], [false, "invalid-input"], name);
    same(sent(f, "request").length, 0, "неожиданная отправка");
    return outcome.error.code;
  }
  if (test === "WC-07") return edits(f);
  if (test === "WC-08") return halt(f, "publish");
  if (test === "WC-09") return interrupt(f, true);
  throw new Error(test);
}

export async function exercise({ mode, test, name }) {
  const f = await open(mode);
  let closed = false;
  try {
    const calibrated = await calibrate(f);
    if (test === "WC-08" && name === "закрытие") {
      const { job } = await intercept(f, 1);
      const before = await f.inspect();
      compare(f, before);
      await f.close();
      closed = true;
      check(!(await result(job)).ok && !applied(f).length, "после закрытия применён A");
      const fresh = await open(mode, false, f.scope.projectId);
      try {
        const b = fresh.send(2);
        check(b.packet.sessionId !== job.packet.sessionId && b.packet.epoch !== job.packet.epoch,
          "не обновлена сессия");
        const snap = await verifyCurrent(fresh, b, N + 1);
        compare(fresh, snap);
        same(applied(fresh), [N + 1], "чистый B");
      } finally { await fresh.close(); }
      check(calibrated, "не подтверждена отмена при калибровке");
      return { starts: 2, appliedS: 0, sum: N + 1 };
    }
    const observation = await run(f, test, name);
    const state = await f.inspect();
    compare(f, state);
    check(calibrated, "штатная калибровка не наблюдает сигнал и выход внутри A");
    check(state.shared === f.atomic && f.connection.shared === f.atomic, "режим общей памяти");
    return {
      starts: 1, observation, calibrated, sent: sent(f, "request").length, entries: state.jobs.length,
      reads: state.jobs.map((j) => j.reads), nativeMax: state.nativeMax, results: applied(f),
    };
  } finally {
    if (!closed) await f.close();
  }
}

// Отдельное окно WM-01. Все временные отметки берутся на странице.
// В Worker нет барьера и подробного подсчёта чтений.
export async function measurement(mode) {
  const f = await open(mode, true);
  return {
    async once() {
      await f.reset();
      const current = { signals: 0, sent: 0, applied: 0 };
      const next = Promise.withResolvers();
      current.switch = () => next.resolve(f.send(2));
      f.measure(current);
      const a = f.send(1);
      const b = await wait(next.promise, "старт A");
      const done = await result(b);
      current.finishedB = performance.now();
      current.result = value(done);
      current.status = (await result(a)).error?.code;
      await until(() => current.processed !== undefined && current.startedB !== undefined, "выход A и старт B");
      f.measure(null);
      delete current.switch;
      return current;
    },
    close: f.close,
  };
}
