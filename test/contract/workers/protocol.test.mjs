import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test from "node:test";
import { MessageChannel } from "node:worker_threads";

const scope = { projectId: randomUUID(), sessionId: randomUUID() };
const epoch = randomUUID();
const bytes = [0, 127, 255];
const ok = (value) => ({ ok: true, value });
const fault = (code) => ({ ok: false, error: { code, retryable: false } });

function header(packet) {
  const { projectId, sessionId, protocol, epoch, requestId, seq, lane, generation, op } = packet;
  return { projectId, sessionId, protocol, epoch, requestId, seq, lane, generation, op };
}

function request(op = "append", fields = {}) {
  return {
    ...scope, protocol: 1, epoch, requestId: randomUUID(), seq: 1, lane: "doc", generation: 0,
    op, kind: "request",
    ...(op === "append" ? { operationId: randomUUID(), payload: { text: "B" } } : { payload: {} }),
    ...fields,
  };
}

const ack = (req) => ({ ...header(req), kind: "ack" });
const reply = (req, result) => ({ ...header(req), kind: "reply", result });
const cancel = (req) => ({ ...header(req), kind: "cancel" });

function expectFault(result, code) {
  assert.equal(result?.ok, false);
  assert.equal(result.error?.code, code);
  assert.equal(typeof result.error.retryable, "boolean");
  assert.deepEqual(result, { ok: false, error: result.error });
  assert.ok(Object.keys(result.error).every((key) =>
    ["code", "path", "source", "deviceId", "tick", "retryable", "detail"].includes(key)));
}

function expectFaultReply(packet, req, code) {
  assert.deepEqual(packet, reply(req, packet.result));
  expectFault(packet.result, code);
}

// Проверяем чувствительность того же наблюдателя ещё до появления публичного входа.
async function api(t, name, criterion, observe, good, bad) {
  observe(good);
  assert.throws(() => observe(bad), { code: "ERR_ASSERTION" });
  t.diagnostic("Контрпример выявлен — " + criterion);
  const entry = new URL("../../../src/workers/index.js", import.meta.url);
  assert.ok(existsSync(entry), name + " отсутствует, рабочий путь не выполнен — " + criterion);
  const workers = await import(entry);
  assert.equal(typeof workers[name], "function", name);
  return workers[name];
}

async function bounded(promise, label) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Нет события — " + label)), 2000);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

async function variants(t, cases, run) {
  assert.ok(cases.length);
  const failed = [];
  for (const [name, ...args] of cases) {
    const cleanup = [];
    try {
      await run(cleanup, ...args);
      t.diagnostic(t.name + " PASS " + name);
    } catch (error) {
      t.diagnostic(t.name + " FAIL " + name + " — " + error.message);
      failed.push(error);
    } finally {
      for (const release of cleanup.reverse()) release();
    }
  }
  if (failed.length) throw failed[0];
}

function gate(cleanup) {
  const latch = Promise.withResolvers();
  cleanup.push(latch.resolve);
  return latch;
}

// Наблюдаем доставку на настоящем MessagePort до слушателя продукта. При удержании
// останавливаем только конкретное событие. Для повтора отправляем записанный пакет.
function observePort(port) {
  const packets = [];
  const probes = new Map();
  const waiting = new Set();
  const closed = Promise.withResolvers();
  port.once("close", closed.resolve);
  const endpoint = {
    port,
    packets,
    hold: () => false,
    of: (kind) => packets.filter((packet) => packet.kind === kind),
    async receive(count) {
      while (packets.length < count) {
        const next = Promise.withResolvers();
        waiting.add(next);
        await bounded(next.promise, "доставка №" + count);
      }
      return packets[count - 1];
    },
    async barrier(from, allowClosed = false) {
      const id = randomUUID();
      const seen = Promise.withResolvers();
      probes.set(id, seen);
      from.postMessage({ probe: id });
      const confirmation = allowClosed ? Promise.race([seen.promise, closed.promise]) : seen.promise;
      await bounded(confirmation, "контрольная доставка");
    },
  };
  port.addEventListener("message", (event) => {
    const probe = probes.get(event.data?.probe);
    if (probe) {
      event.stopImmediatePropagation();
      probes.delete(event.data.probe);
      probe.resolve();
      return;
    }
    const packet = structuredClone(event.data);
    packets.push(packet);
    if (endpoint.hold(packet)) event.stopImmediatePropagation();
    for (const next of waiting) next.resolve();
    waiting.clear();
  });
  port.start();
  return endpoint;
}

function wire(cleanup) {
  const { port1, port2 } = new MessageChannel();
  cleanup.push(() => { port1.close(); port2.close(); });
  const client = observePort(port1);
  const owner = observePort(port2);
  return {
    client, owner,
    async flush() {
      await owner.barrier(port1);
      await client.barrier(port2);
      await owner.barrier(port1);
    },
  };
}

function pending(promise) {
  assert.ok(promise instanceof Promise, "ожидался Promise с Result");
  const settled = [];
  promise.then((result) => settled.push(result), (error) => settled.push(error));
  return { promise, settled };
}

function onlyField(value, key) {
  return value !== null && typeof value === "object" && Object.keys(value).length === 1 &&
    Object.hasOwn(value, key);
}

function model() {
  return { text: "A", writes: [], reads: [], buffers: [] };
}

function pair(cleanup, createChannel, options = {}) {
  const { client, owner, flush } = wire(cleanup);
  const state = options.state ?? model();
  const applied = [];
  const completed = [];
  const operations = {
    append: {
      type: "change",
      validate: (input) => onlyField(input, "text") && typeof input.text === "string",
      async handle(input, { header, operationId }) {
        state.writes.push(structuredClone({ input, header, operationId }));
        if (options.writeGate) await options.writeGate.promise;
        const text = state.text + input.text;
        if (!options.dropEffect) state.text = text;
        return ok(text.length);
      },
    },
    read: {
      type: "read",
      validate: (input) => input && Object.keys(input).length === 0,
      async handle(input, { header, signal }) {
        state.reads.push(structuredClone({ input, header }));
        if (options.onRead) return options.onRead({ header, signal, state });
        return ok(state.text);
      },
    },
    bytes: {
      type: "read", binary: true,
      validate: (input) => onlyField(input, "buffer") && input.buffer instanceof ArrayBuffer,
      handle({ buffer }) {
        state.buffers.push([...new Uint8Array(buffer)]);
        return ok(buffer.byteLength);
      },
    },
  };
  const descriptors = Object.fromEntries(Object.entries(operations)
    .map(([op, { handle, ...shape }]) => [op, shape]));
  createChannel({ port: owner.port, scope: { ...scope }, epoch, operations });
  const sender = createChannel({
    port: client.port, scope: { ...scope }, epoch, operations: descriptors,
    async apply(result, header) {
      applied.push(structuredClone({ result, header }));
      if (options.applyGate) await options.applyGate.promise;
      completed.push(structuredClone({ result, header }));
    },
  });
  const start = (req) => pending(sender.request(req));
  async function send(req) {
    const result = await bounded(start(req).promise, "решение " + req.op);
    await flush();
    return result;
  }
  async function inject(packet) {
    const before = client.packets.length;
    client.port.postMessage(packet);
    await flush();
    return client.packets.slice(before);
  }
  return { state, sender, applied, completed, start, send, inject, client, owner, flush };
}

function expectWrite(state, req) {
  assert.deepEqual(state.writes, [
    { header: header(req), operationId: req.operationId, input: { text: "B" } },
  ]);
}

async function readText(p, expected, lane = "verify", seq = 1) {
  const req = request("read", { lane, seq });
  const before = p.state.reads.length;
  const result = await p.send(req);
  assert.deepEqual(p.state.reads.slice(before), [{ input: {}, header: header(req) }]);
  assert.deepEqual(result, ok(expected), "значение по независимому read");
}

function expectSingleExchange({ client, owner }, req, result) {
  assert.deepEqual(client.packets, [reply(req, result)]);
  assert.deepEqual(owner.packets, [req, ack(req)]);
}

test("WP-00", async (t) => {
  const original = request("bytes", { payload: { buffer: Uint8Array.from(bytes).buffer } });
  const answer = reply(original, ok(3));
  await variants(t, [
    ["исходный пакет", () => {}],
    ["без epoch", (packet) => { delete packet.epoch; }, "epoch"],
    ["без последнего байта", (packet) => { packet.payload.buffer = packet.payload.buffer.slice(0, 2); }, "bytes"],
  ], async (cleanup, change, mismatch) => {
    const { owner, client, flush } = wire(cleanup);
    const outgoing = structuredClone(original);
    change(outgoing);
    client.port.postMessage(outgoing, [outgoing.payload.buffer]);
    assert.equal(outgoing.payload.buffer.byteLength, 0);
    const received = await owner.receive(1);
    owner.port.postMessage(answer);
    await flush();
    assert.equal(owner.packets.length, 1);
    assert.deepEqual(client.packets, [answer]);
    const compareEpoch = () => assert.equal(received.epoch, epoch);
    const compareBytes = () => assert.deepEqual([...new Uint8Array(received.payload.buffer)], bytes);
    if (mismatch === "epoch") assert.throws(compareEpoch, { code: "ERR_ASSERTION" });
    else compareEpoch();
    if (mismatch === "bytes") assert.throws(compareBytes, { code: "ERR_ASSERTION" });
    else compareBytes();
    if (!mismatch) assert.deepEqual(received, original);
  });
});

function opening(op = "open") {
  return { protocol: 1, requestId: randomUUID(), op, payload: { name: "Main" } };
}

async function freshBootstrap(cleanup, bootstrap, op) {
  const { owner, client } = wire(cleanup);
  const req = opening(op);
  const success = ok({ projectId: randomUUID(), sessionId: randomUUID() });
  const answer = { protocol: 1, requestId: req.requestId, result: success };
  const run = pending(bootstrap(client.port, structuredClone(req)));
  assert.deepEqual(await owner.receive(1), req);
  return { owner, client, req, answer, run };
}

async function finishBootstrap(bootstrap, { owner, client, answer, run }) {
  owner.port.postMessage(answer);
  assert.deepEqual(await bounded(run.promise, "выдача Scope"), answer.result);
  assert.deepEqual(client.packets.at(-1), answer);
  const again = await bounded(bootstrap(client.port, opening()), "одноразовый порт");
  expectFault(again, "invalid-input");
  await owner.barrier(client.port, true);
  assert.equal(owner.packets.length, 1);
}

test("WP-01", async (t) => {
  const bootstrap = await api(t, "bootstrap", "ровно один вызов на порту",
    (count) => assert.equal(count, 1), 1, 2);
  await variants(t, ["open", "create", "decode"].map((op) => [op, op]), async (cleanup, op) => {
    const first = await freshBootstrap(cleanup, bootstrap, op);
    await finishBootstrap(bootstrap, first);
    const current = await freshBootstrap(cleanup, bootstrap, op);
    assert.notEqual(current.req.requestId, first.req.requestId);
    current.owner.port.postMessage(first.answer);
    await current.client.barrier(current.owner.port);
    assert.deepEqual(current.run.settled, []);
    await finishBootstrap(bootstrap, current);
  });
});

test("WP-02", async (t) => {
  const bootstrap = await api(t, "bootstrap", "несовместимая версия не выдаёт Scope",
    (result) => expectFault(result, "unsupported-version"), fault("unsupported-version"), ok(scope));
  await variants(t, [
    ["protocol=2", (req) => { req.protocol = 2; }, "unsupported-version"],
    ["op=step", (req) => { req.op = "step"; }],
    ["лишний Scope", (req) => Object.assign(req, scope)],
    ["без requestId", (req) => { delete req.requestId; }],
    ["версия ответа", null, "unsupported-version"],
  ], async (cleanup, corrupt, code = "invalid-input") => {
    if (corrupt) {
      const { owner, client } = wire(cleanup);
      const req = opening();
      corrupt(req);
      expectFault(await bounded(bootstrap(client.port, req), "отказ bootstrap"), code);
      await owner.barrier(client.port, true);
      assert.deepEqual(owner.packets, []);
    } else {
      const { owner, answer, run } = await freshBootstrap(cleanup, bootstrap, "open");
      owner.port.postMessage({ ...answer, protocol: 2 });
      expectFault(await bounded(run.promise, "версия ответа bootstrap"), code);
    }
    await finishBootstrap(bootstrap, await freshBootstrap(cleanup, bootstrap, "open"));
  });
});

test("WP-03", async (t) => {
  const req = request();
  const noAck = (packets) => assert.deepEqual(packets, []);
  const createChannel = await api(t, "createChannel", "ранний Ack при незавершённом apply",
    noAck, [], [ack(req)]);
  await variants(t, [["удержание apply", false], ["ложный успех без записи", true]],
    async (cleanup, dropEffect) => {
      const applyGate = gate(cleanup);
      const p = pair(cleanup, createChannel, { applyGate, dropEffect });
      const run = p.start(structuredClone(req));
      assert.deepEqual(await p.client.receive(1), reply(req, ok(2)));
      await p.flush();
      assert.deepEqual(p.owner.packets, [req]);
      expectWrite(p.state, req);
      assert.deepEqual(p.applied, [{ result: ok(2), header: header(req) }]);
      assert.deepEqual(p.completed, []);
      noAck(p.owner.of("ack"));
      applyGate.resolve();
      assert.deepEqual(await bounded(run.promise, "завершение append"), ok(2));
      await p.flush();
      assert.deepEqual(p.completed, p.applied);
      expectSingleExchange(p, req, ok(2));
      if (dropEffect) {
        await assert.rejects(readText(p, "AB"), (error) => {
          assert.equal(error.code, "ERR_ASSERTION");
          assert.deepEqual(error.actual, ok("A"));
          assert.deepEqual(error.expected, ok("AB"));
          return true;
        });
      } else {
        await readText(p, "AB");
      }
    });
});

async function rejectRequest(cleanup, createChannel, corrupt, code = "invalid-input", wireCode) {
  const p = pair(cleanup, createChannel);
  const first = request();
  const bad = structuredClone(first);
  corrupt(bad);
  expectFault(await p.send(structuredClone(bad)), code);
  assert.deepEqual(p.owner.packets, [], "локальный отказ до отправки");
  const packets = await p.inject(bad);
  if (wireCode) {
    assert.equal(packets.length, 1);
    expectFaultReply(packets[0], bad, wireCode);
  } else {
    assert.deepEqual(packets, [], "пакет с непригодным Header отброшен");
  }
  assert.deepEqual(p.applied, []);
  assert.deepEqual(p.owner.of("ack"), []);
  assert.deepEqual(p.state, model());
  await readText(p, "A", "before");
  assert.deepEqual(await p.send(structuredClone(first)), ok(2));
  expectWrite(p.state, first);
  await readText(p, "AB");
}

test("WP-04", async (t) => {
  const createChannel = await api(t, "createChannel", "неверная структура запроса",
    (result) => expectFault(result, "invalid-input"), fault("invalid-input"), ok(2));
  const invalid = "invalid-input";
  const acceptedHeader = (name, change) => [name, change, invalid, invalid];
  const omit = (key) => (req) => { delete req[key]; };
  await variants(t, [
    ...Object.keys(header(request())).map((key) => ["без " + key, omit(key)]),
    ...["projectId", "sessionId", "epoch", "requestId"].map((key) =>
      ["UUID " + key, (req) => { req[key] = "not-a-uuid"; }]),
    ...["lane", "op"].map((key) => ["пустой " + key, (req) => { req[key] = ""; }]),
    ...[0, 2].map((version) =>
      ["protocol=" + version, (req) => { req.protocol = version; }, "unsupported-version"]),
    acceptedHeader("без payload", omit("payload")),
    acceptedHeader("без payload.text", (req) => { delete req.payload.text; }),
    acceptedHeader("лишнее поле", (req) => { req.extra = 1; }),
    acceptedHeader("лишнее поле payload", (req) => { req.payload.other = 1; }),
    ["неверный kind", (req) => { req.kind = "unknown"; }],
    acceptedHeader("без operationId", omit("operationId")),
    acceptedHeader("UUID operationId", (req) => { req.operationId = "not-a-uuid"; }),
  ], (cleanup, ...args) => rejectRequest(cleanup, createChannel, ...args));
});

test("WP-05", async (t) => {
  const createChannel = await api(t, "createChannel", "чужой контекст не меняет владельца",
    (state) => assert.deepEqual(state, model()), model(), { ...model(), text: "AB" });
  const max = Number.MAX_SAFE_INTEGER;
  const invalid = ["seq", "generation"].flatMap((key) =>
    [key === "seq" ? 0 : -1, 1.5, "1", max + 1].map((number) =>
      [key + "=" + JSON.stringify(number), (req) => { req[key] = number; }]));
  await variants(t, [
    ...invalid,
    ...["projectId", "sessionId", "epoch"].map((key) =>
      ["чужой " + key, (req) => { req[key] = randomUUID(); }, "stale", "stale"]),
  ], (cleanup, ...args) => rejectRequest(cleanup, createChannel, ...args));
  await variants(t, [["seq=MAX_SAFE_INTEGER", "seq"], ["generation=MAX_SAFE_INTEGER", "generation"]],
    async (cleanup, key) => {
      const p = pair(cleanup, createChannel);
      const req = request(key === "seq" ? "append" : "read", { [key]: max });
      const result = await p.send(req);
      if (key === "seq") expectFault(result, "gap");
      else assert.deepEqual(result, ok("A"));
      assert.equal(p.state.text, "A");
      assert.deepEqual(p.state.writes, []);
      await readText(p, "A");
    });
});

test("WP-06", async (t) => {
  const createChannel = await api(t, "createChannel", "пропущен seq=3 перед записью",
    (result) => expectFault(result, "gap"), fault("gap"), ok(2));
  await variants(t, [["полосы, разрыв и новый канал"]], async (cleanup) => {
    const state = model();
    const first = pair(cleanup, createChannel, { state });
    const second = pair(cleanup, createChannel, { state });
    await readText(first, "A", "doc", 1);
    await readText(first, "A", "preview", 1);
    await readText(second, "A", "doc", 1);
    await readText(first, "A", "doc", 2);
    expectFault(await first.send(request("append", { seq: 4 })), "gap");
    expectFault(await first.send(request("append", { seq: 5 })), "gap");
    // Даже правильный следующий номер не восстанавливает базу сам по себе.
    const missing = request("append", { seq: 3 });
    const afterGap = await first.inject(missing);
    assert.equal(afterGap.length, 1);
    expectFaultReply(afterGap[0], missing, "gap");
    assert.deepEqual(state.writes, []);
    await readText(second, "A", "doc", 2);
    const recovered = pair(cleanup, createChannel, { state });
    const change = request();
    assert.deepEqual(await recovered.send(structuredClone(change)), ok(2));
    expectWrite(state, change);
    await readText(recovered, "AB");
  });
});

async function conflictingWrite(cleanup, createChannel, payload, whileRunning) {
  const writeGate = gate(cleanup);
  const p = pair(cleanup, createChannel, { writeGate });
  const req = request();
  const changed = { ...req, payload };
  const success = reply(req, ok(2));
  const decision = { header: header(req), result: ok(2) };
  p.owner.hold = (packet) => packet.kind === "ack";
  const run = p.start(structuredClone(req));
  await p.flush();
  expectWrite(p.state, req);
  if (whileRunning) {
    await p.inject(changed);
    assert.deepEqual(p.owner.of("request"), [req, changed]);
    assert.deepEqual({
      replies: p.client.of("reply"), applied: p.applied, acks: p.owner.of("ack"), settled: run.settled,
    }, { replies: [], applied: [], acks: [], settled: [] }, "конфликт решил удержанное изменение");
    assert.equal(p.state.text, "A");
    expectWrite(p.state, req);
  }

  // В первом сценарии теряется подлинный Reply. Содержание ответа
  // восстанавливает владелец на повтор Request, без помощи стенда.
  p.client.hold = (packet) => whileRunning && packet.kind === "reply";
  writeGate.resolve();
  await p.flush();
  assert.deepEqual(p.client.packets, [success]);
  assert.equal(p.state.text, "AB");
  if (whileRunning) {
    assert.deepEqual(run.settled, []);
    assert.deepEqual(p.applied, []);
    assert.deepEqual(p.owner.of("ack"), []);
    p.client.hold = () => false;
    assert.deepEqual(await p.inject(req), [success]);
  }
  assert.deepEqual(await bounded(run.promise, "подлинный успех после конфликта"), ok(2));
  await p.flush();
  assert.deepEqual(p.owner.of("ack"), [ack(req)]);
  // Повторные конфликты с тем же адресом не создают очередь отказов.
  assert.deepEqual(await p.inject(changed), [], "конкурирующий отказ до Ack");
  assert.deepEqual(await p.inject(changed), []);
  if (!whileRunning) assert.deepEqual(await p.inject(req), [success]);
  assert.deepEqual(p.client.of("reply"), [success, success]);
  assert.deepEqual(p.completed, [decision]);
  assert.deepEqual(p.applied, [decision]);
  expectWrite(p.state, req);

  const heldAcks = p.owner.of("ack");
  const original = heldAcks[0];
  const foreign = { ...original, generation: 1 };
  p.owner.hold = () => false;
  assert.deepEqual(await p.inject(foreign), [], "посторонний Ack");
  const afterAck = await p.inject(original);
  assert.equal(afterAck.length, 1, "после подлинного Ack нужен один отказ");
  expectFaultReply(afterAck[0], req, "invalid-input");
  assert.deepEqual(await p.inject(original), []);
  assert.deepEqual(p.client.of("reply"), [success, success, afterAck[0]]);
  assert.deepEqual(p.applied, [decision]);
  assert.deepEqual(p.completed, [decision]);
  p.owner.port.postMessage(afterAck[0]);
  await p.flush();
  assert.deepEqual(p.owner.of("ack"), [...heldAcks, foreign, original, original],
    "отложенный отказ не подтверждается вместо исходного успеха");
  p.owner.port.postMessage(p.client.packets[0]);
  await p.flush();
  assert.deepEqual(p.client.of("reply"), [success, success, afterAck[0], afterAck[0], success]);
  const old = await p.inject(req);
  assert.equal(old.length, 1);
  expectFaultReply(old[0], req, "stale");
  assert.deepEqual(p.applied, [decision]);
  assert.deepEqual(p.completed, [decision]);
  expectWrite(p.state, req);
  await readText(p, "AB");
  const next = request("append", { seq: 2, payload: { text: "C" } });
  assert.deepEqual(await p.send(structuredClone(next)), ok(3));
  assert.deepEqual(p.state.writes.map((w) => w.operationId), [req.operationId, next.operationId]);
  await readText(p, "ABC", "verify", 2);
}

test("WP-07", async (t) => {
  const req = request();
  const once = (results) => assert.deepEqual(results, [{ header: header(req), result: ok(2) }]);
  const observation = { header: header(req), result: ok(2) };
  const createChannel = await api(t, "createChannel", "дубль не применяет вторую длину",
    once, [observation], [observation, observation]);
  await variants(t, [
    ["дубль во время работы и до Ack"],
    ["подмена B на C во время работы, потеря Reply", { text: "C" }],
    ["неверная форма во время работы, потеря Reply", { text: 3 }],
  ], async (cleanup, payload) => {
    if (payload) return conflictingWrite(cleanup, createChannel, payload, true);
    const writeGate = gate(cleanup);
    const p = pair(cleanup, createChannel, { writeGate });
    p.owner.hold = (packet) => packet.kind === "ack";
    const run = p.start(structuredClone(req));
    await p.flush();
    expectWrite(p.state, req);
    const joined = p.start(structuredClone(req));
    assert.deepEqual(await p.inject(req), []);
    const local = { ...req, payload: { text: "C" } };
    expectFault(await p.send(local), "invalid-input");
    expectFault(await p.send({ ...local, requestId: randomUUID() }), "invalid-input");
    assert.deepEqual(p.owner.of("request"), [req, req], "локальный конфликт передан владельцу");
    const other = request("append", { lane: "other", payload: { text: "C" } });
    expectFault(await p.send(structuredClone(other)), "busy");
    const rawBusy = await p.inject(other);
    assert.equal(rawBusy.length, 1);
    expectFaultReply(rawBusy[0], other, "busy");
    assert.deepEqual(run.settled, []);
    assert.deepEqual(joined.settled, []);
    assert.deepEqual(p.applied, []);
    assert.equal(p.state.text, "A");
    expectWrite(p.state, req);
    writeGate.resolve();
    const answers = await bounded(Promise.all([run.promise, joined.promise]), "два ожидающих");
    assert.deepEqual(answers, [ok(2), ok(2)]);
    await p.flush();
    assert.deepEqual(p.owner.of("ack")[0], ack(req));
    assert.deepEqual(await p.inject(req), [reply(req, ok(2))]);
    once(p.applied);
    expectWrite(p.state, req);
    p.owner.hold = () => false;
    p.client.port.postMessage(p.owner.of("ack")[0]);
    await readText(p, "AB");
  });
});

test("WP-08", async (t) => {
  const createChannel = await api(t, "createChannel", "старый номер после Ack",
    (result) => expectFault(result, "stale"), fault("stale"), ok(2));
  await variants(t, [
    ["подмена входа с другим q и повтор Ack"],
    ["подмена входа с тем же q после успеха", { text: "C" }],
    ["неверная форма с тем же q после успеха", { text: 3 }],
  ], async (cleanup, payload) => {
    if (payload) return conflictingWrite(cleanup, createChannel, payload, false);
    const p = pair(cleanup, createChannel);
    const req = request();
    p.owner.hold = (packet) => packet.kind === "ack";
    assert.deepEqual(await p.send(structuredClone(req)), ok(2));
    assert.deepEqual(p.owner.of("ack"), [ack(req)]);
    const changed = { ...req, requestId: randomUUID(), payload: { text: "C" } };
    const mismatch = await p.inject(changed);
    assert.equal(mismatch.length, 1);
    expectFaultReply(mismatch[0], changed, "invalid-input");
    assert.deepEqual(await p.inject(req), [reply(req, ok(2))]);
    p.owner.hold = () => false;
    const original = p.owner.of("ack")[0];
    assert.deepEqual(await p.inject(original), []);
    assert.deepEqual(await p.inject(original), []);
    const old = await p.inject(req);
    assert.equal(old.length, 1);
    expectFaultReply(old[0], req, "stale");
    expectWrite(p.state, req);
    assert.deepEqual(p.applied, [{ result: ok(2), header: header(req) }]);
    await readText(p, "AB");
  });
});

test("WP-09", async (t) => {
  const createChannel = await api(t, "createChannel", "потеря Ack не повторяет commit",
    (text) => assert.equal(text, "ABC"), "ABC", "ABBC");
  await variants(t, [
    ["потеря Ack и повтор Reply", false],
    ["второе изменение получает busy до повтора первого Reply", true],
  ], async (cleanup, early) => {
    const p = pair(cleanup, createChannel);
    const req = request();
    p.owner.hold = (packet) => packet.kind === "ack";
    assert.deepEqual(await p.send(structuredClone(req)), ok(2));
    expectSingleExchange(p, req, ok(2));
    p.owner.hold = () => false;
    const next = request("append", { seq: 2, payload: { text: "C" } });
    const applied = [{ header: header(req), result: ok(2) }];
    const acks = [ack(req)];
    if (early) {
      const busy = await p.send(structuredClone(next));
      expectFault(busy, "busy");
      applied.push({ header: header(next), result: busy });
      acks.push(ack(next));
      assert.deepEqual(p.owner.of("request"), [req, next]);
      assert.deepEqual(p.client.of("reply"), [reply(req, ok(2)), reply(next, busy)]);
      assert.deepEqual(p.applied, applied);
      assert.deepEqual(p.owner.of("ack"), acks);
      assert.equal(p.state.text, "AB");
      expectWrite(p.state, req);
    }
    p.owner.port.postMessage(p.client.packets[0]);
    await p.flush();
    const recovered = p.owner.of("ack");
    expectWrite(p.state, req);
    assert.deepEqual(p.applied, applied);
    const retried = await p.send(structuredClone(next));
    if (early) t.diagnostic("WP-09 после busy — Ack первого решения " +
      recovered.filter((packet) => packet.requestId === req.requestId).length +
      ", повтор второго " + JSON.stringify(retried) + ", текст " + p.state.text);
    assert.deepEqual(recovered, [...acks, ack(req)]);
    assert.deepEqual(retried, ok(3));
    assert.deepEqual(p.owner.of("request"), early ? [req, next, next] : [req, next]);
    assert.deepEqual(p.owner.of("ack"), [...acks, ack(req), ack(next)]);
    assert.deepEqual(p.state.writes.map(({ operationId, input }) => [operationId, input.text]),
      [[req.operationId, "B"], [next.operationId, "C"]]);
    assert.deepEqual(p.applied, [...applied, { header: header(next), result: ok(3) }]);
    assert.deepEqual(p.completed, p.applied);
    await readText(p, "ABC");
  });
});

const changedFields = {
  projectId: randomUUID(), sessionId: randomUUID(), epoch: randomUUID(), requestId: randomUUID(),
  protocol: 2, seq: 4, lane: "different", generation: 1, op: "bytes", operationId: randomUUID(),
};

async function delayedReply(cleanup, createChannel, req, expected, corrupt, options = {}) {
  const p = pair(cleanup, createChannel, options);
  p.client.hold = (packet) => packet.kind === "reply";
  const run = p.start(structuredClone(req));
  const original = await p.client.receive(1);
  assert.deepEqual(original, reply(req, expected));
  await p.flush();
  p.client.hold = () => false;
  const bad = structuredClone(original);
  corrupt(bad);
  assert.notDeepEqual(bad, original);
  p.owner.port.postMessage(bad);
  await p.flush();
  assert.deepEqual(run.settled, []);
  assert.deepEqual(p.applied, []);
  assert.deepEqual(p.owner.packets, [req]);
  p.owner.port.postMessage(original);
  await p.flush();
  if (options.applyGate) {
    assert.deepEqual(p.applied, [{ header: header(req), result: expected }]);
    assert.deepEqual(p.completed, []);
    assert.deepEqual(p.owner.packets, [req]);
    options.applyGate.resolve();
  }
  assert.deepEqual(await bounded(run.promise, "подлинный ответ"), expected);
  await p.flush();
  assert.deepEqual(p.applied, [{ header: header(req), result: expected }]);
  assert.deepEqual(p.completed, p.applied);
  assert.deepEqual(p.owner.packets, [req, ack(req)]);
  return p;
}

async function alteredAck(cleanup, createChannel, corrupt) {
  const p = pair(cleanup, createChannel);
  const req = request();
  p.owner.hold = (packet) => packet.kind === "ack";
  assert.deepEqual(await p.send(structuredClone(req)), ok(2));
  expectSingleExchange(p, req, ok(2));
  const original = p.owner.of("ack")[0];
  const bad = structuredClone(original);
  corrupt(bad);
  p.owner.hold = () => false;
  assert.deepEqual(await p.inject(bad), []);
  p.owner.hold = (packet) => packet.kind === "ack";
  assert.deepEqual(await p.inject(req), [reply(req, ok(2))], "решение сохранено до подлинного Ack");
  p.owner.hold = () => false;
  assert.deepEqual(await p.inject(original), []);
  const old = await p.inject(req);
  assert.equal(old.length, 1);
  expectFaultReply(old[0], req, "stale");
  assert.deepEqual(p.applied, [{ header: header(req), result: ok(2) }]);
  expectWrite(p.state, req);
  await readText(p, "AB");
}

async function alteredCancel(cleanup, createChannel, corrupt) {
  const stop = gate(cleanup);
  const req = request("read", { seq: 2 });
  const aborted = [];
  const p = pair(cleanup, createChannel, {
    async onRead({ header, signal, state }) {
      if (header.requestId !== req.requestId) return ok(state.text);
      signal.addEventListener("abort", () => {
        aborted.push(header.requestId);
        stop.resolve();
      }, { once: true });
      await stop.promise;
      return fault("cancelled");
    },
  });
  const write = request();
  assert.deepEqual(await p.send(structuredClone(write)), ok(2));
  const run = p.start(structuredClone(req));
  await p.flush();
  assert.deepEqual(p.state.reads, [{ header: header(req), input: {} }]);
  const bad = cancel(req);
  corrupt(bad);
  assert.deepEqual(await p.inject(bad), []);
  assert.deepEqual(aborted, []);
  assert.deepEqual(run.settled, []);
  assert.deepEqual(p.applied, [{ header: header(write), result: ok(2) }]);
  assert.deepEqual(p.owner.of("ack"), [ack(write)]);
  p.sender.cancel(req.lane, req.generation);
  const result = await bounded(run.promise, "отмена чтения");
  await p.flush();
  expectFault(result, "cancelled");
  assert.deepEqual(aborted, [req.requestId]);
  assert.deepEqual(p.owner.of("cancel"), [bad, cancel(req)]);
  assert.deepEqual(p.client.packets, [reply(write, ok(2)), reply(req, result)]);
  assert.deepEqual(p.applied, [
    { header: header(write), result: ok(2) },
    { header: header(req), result },
  ]);
  assert.deepEqual(p.owner.of("ack"), [ack(write), ack(req)]);
  expectWrite(p.state, write);
  await readText(p, "AB");
}

test("WP-10", async (t) => {
  const createChannel = await api(t, "createChannel", "ложный ответ не завершает ожидание",
    (settled) => assert.deepEqual(settled, []), [], [ok(2)]);
  const probes = Object.entries(changedFields).flatMap(([key, value]) =>
    ["reply", "ack", "cancel"].map((kind) => [
      kind + "." + key, kind, (packet) => { packet[key] = value; },
    ]));
  await variants(t, probes, async (cleanup, kind, corrupt) => {
    if (kind === "ack") return alteredAck(cleanup, createChannel, corrupt);
    if (kind === "cancel") return alteredCancel(cleanup, createChannel, corrupt);
    const req = request();
    const p = await delayedReply(cleanup, createChannel, req, ok(2), corrupt);
    expectWrite(p.state, req);
    await readText(p, "AB");
  });
});

test("WP-11", async (t) => {
  const createChannel = await api(t, "createChannel", "буфер отсоединён у отправителя",
    (length) => assert.equal(length, 0), 0, bytes.length);
  await variants(t, [["transfer"]], async (cleanup) => {
    const p = pair(cleanup, createChannel);
    const buffer = Uint8Array.from(bytes).buffer;
    const req = request("bytes", { payload: { buffer } });
    const expected = structuredClone(req);
    assert.deepEqual(await p.send(req), ok(3));
    assert.equal(buffer.byteLength, 0);
    assert.deepEqual(p.state.buffers, [bytes]);
    expectSingleExchange(p, expected, ok(3));
  });
  await variants(t, [
    ["MessagePort", (port) => port],
    ["управляющий SharedArrayBuffer", () => new SharedArrayBuffer(4)],
    ["функция", () => () => 1],
  ], async (cleanup, resource) => {
    const spare = wire(cleanup);
    const p = pair(cleanup, createChannel);
    const originalPost = p.client.port.postMessage.bind(p.client.port);
    const attempts = [];
    p.client.port.postMessage = (packet, transfer) => {
      attempts.push(packet.kind);
      return originalPost(packet, transfer);
    };
    const req = request("append", { payload: { text: resource(spare.client.port) } });
    expectFault(await bounded(p.start(req).promise, "запрет ресурса"), "invalid-input");
    assert.deepEqual(attempts, [], "отказ до вызова postMessage");
    await p.flush();
    assert.deepEqual(p.owner.packets, []);
    assert.deepEqual(p.applied, []);
    assert.deepEqual(p.state, model());
    spare.client.port.postMessage({ retained: true });
    assert.deepEqual(await spare.owner.receive(1), { retained: true });
    await readText(p, "A");
  });
});

test("WP-12", async (t) => {
  const expected = { ok: false, error: { code: "unknown-id", path: "/id", retryable: false } };
  const createChannel = await api(t, "createChannel", "полный Fault с path и retryable",
    (result) => assert.deepEqual(result, expected), expected, fault("unknown-id"));
  await variants(t, [
    ["лишнее value", ({ result }) => { result.value = 2; }],
    ["retryable строкой", ({ result }) => { result.error.retryable = "false"; }],
    ["чужой вложенный Scope", ({ result }) => {
      result.error.scope = { ...scope, sessionId: randomUUID() };
    }],
    ["stack", ({ result }) => { result.error.stack = "trace"; }],
  ], async (cleanup, corrupt) => {
    const p = await delayedReply(cleanup, createChannel, request("read"), expected, corrupt, {
      onRead: () => structuredClone(expected),
      applyGate: gate(cleanup),
    });
    assert.equal(p.state.reads.length, 1);
    assert.deepEqual(p.state.writes, []);
  });
  // У успешного ответа форма остаётся правильной. Меняется только одна метка.
  await variants(t, ["projectId", "sessionId"].map((key) => ["вложенный " + key, key]),
    async (cleanup, key) => {
      const expected = ok({ scope: { ...scope } });
      await delayedReply(cleanup, createChannel, request("read"), expected,
        ({ result }) => { result.value.scope[key] = randomUUID(); },
        { onRead: () => structuredClone(expected) });
    });
});
