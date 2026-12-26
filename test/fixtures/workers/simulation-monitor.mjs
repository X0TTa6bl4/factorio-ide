import assert from "node:assert/strict";
import { definition } from "./simulation-inputs.mjs";
import { limit } from "./browser.mjs";

// Playwright устанавливает наблюдатель в уже запущенный модуль до connect.
// Полные пакеты читаются только в Node через Worker.evaluate.
function attach(delay) {
  const traffic = [];
  const urls = [];
  const ports = new WeakMap();
  const gate = Promise.withResolvers();
  const fetch = self.fetch.bind(self);
  self.fetch = async (...args) => {
    const response = await fetch(...args);
    const path = new URL(response.url).pathname;
    urls.push(path);
    if (delay && path.endsWith("-qualities.json")) {
      self.__ws.waiting = true;
      await gate.promise;
    }
    return response;
  };
  self.addEventListener("message", ({ data, ports: ends }) => {
    if (data.probe === "memory" && data.cell) Atomics.add(data.cell, 0, 1);
    if (!ends.length || data.kind !== "connect" && data.fixture !== "client") return;
    const peer = data.from ?? "Application";
    const port = ends[0];
    ports.set(port, peer);
    port.addEventListener("message", ({ data }) => traffic.push({ peer, side: "in", data }));
  });
  const post = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (data, options) {
    const result = post.call(this, data, options);
    if (ports.has(this)) traffic.push({ peer: ports.get(this), side: "out", data });
    return result;
  };
  self.__ws = { traffic, urls, release: gate.resolve, waiting: false };
  return {
    path: location.pathname, isolated: crossOriginIsolated, shared: typeof SharedArrayBuffer !== "undefined",
    dedicated: self instanceof DedicatedWorkerGlobalScope,
  };
}

function header({ projectId, sessionId, epoch, requestId, op, seq, generation, lane }) {
  return { projectId, sessionId, epoch, requestId, op, seq, generation, lane };
}

function audit(messages, requests, applied, confirmed, lost) {
  const group = messages.filter((m) => m.peer === "Application");
  const select = (side, kind) => group.filter((m) => m.side === side && m.data.kind === kind).map((m) => m.data);
  const received = select("in", "request");
  const replies = select("out", "reply");
  const acks = select("in", "ack");
  assert.deepEqual(received.map(header), requests.map(header));
  assert.deepEqual(acks.map(header), confirmed.map(header));
  for (const request of received) {
    const byId = (p) => p.requestId === request.requestId;
    const responses = replies.filter(byId);
    assert.deepEqual(responses.map(header), [header(request)]);
    const decisions = applied.filter(byId);
    const cancelled = request.op === "calculate" && request.generation === 1;
    if (request.requestId === lost || cancelled) {
      assert.equal(acks.filter(byId).length, 0);
      assert.equal(decisions.length, 0);
    } else {
      assert.deepEqual(decisions.map(header), [header(request)]);
      const confirmations = acks.filter(byId);
      assert.ok(confirmations.length >= 1);
      if (request.op !== "step") assert.equal(confirmations.length, 1);
      else assert.ok(confirmations.length <= 2, "лишние Ack шага");
      for (const ack of confirmations) assert.deepEqual(header(ack), header(request));
    }
  }
  assert.equal(replies.length, received.length);
  return { requests: received.length, replies: replies.length, acks: acks.length };
}

export async function monitor(page, variant) {
  const workers = new Map();
  // Chromium показывает статические импорты module Worker в ResourceTiming
  // окна. Какие модули разобраны самой страницей, проверяем на её цели CDP.
  const session = await page.context().newCDPSession(page);
  const scripts = [];
  session.on("Debugger.scriptParsed", ({ url }) => {
    if (url.startsWith("http")) scripts.push(new URL(url).pathname);
  });
  await session.send("Debugger.enable");
  await page.exposeFunction("watchWorker", async (role, path) => {
    const worker = page.workers().find((w) => new URL(w.url()).pathname + new URL(w.url()).search === path);
    assert.ok(worker, "нет рабочего URL " + path);
    workers.set(role, worker);
    const pause = role === "Simulation" && variant.test === "WS-01";
    const ready = await worker.evaluate(attach, pause);
    assert.equal(ready.path, path.split("?")[0]);
    assert.equal(ready.dedicated, true);
    assert.equal(ready.isolated, variant.mode === "atomic");
    assert.equal(ready.shared, ready.isolated);
    return ready;
  });
  await page.exposeFunction("inspectSimulation", async (action) => {
    const worker = workers.get("Simulation");
    return worker.evaluate((action) => {
      const probe = self.__ws;
      if (action === "lose") setTimeout(() => { throw new Error("WS-11 loss"); }, 0);
      if (action === "release") probe.release();
      return {
        urls: probe.urls, waiting: probe.waiting,
        replies: probe.traffic.filter(({ data }) => data.kind === "reply").length,
        starts: probe.traffic.filter(({ data }) => data.kind === "request" && data.op === "createSimulation").length,
      };
    }, action);
  });
  await page.exposeFunction("auditTraffic", async ({ loads, requests, applied, confirmed, lost, epoch }) => {
    const read = (role) => workers.get(role).evaluate(() => self.__ws.traffic);
    const source = await read("Analysis");
    const sent = source.filter(({ data }) => data.op === "load" && data.epoch === epoch);
    const out = sent.filter(({ side }) => side === "out");
    const incoming = sent.filter(({ side }) => side === "in");
    assert.equal(incoming.length, loads.length);
    for (const [i, load] of loads.entries()) {
      const { shape, change, profile, ...rest } = load;
      const dto = definition(shape, profile, rest.schemeId);
      const message = out.filter(({ data }) => data.kind === "request")[i].data;
      if (change === "output") delete dto.devices[2].output;
      if (change === "version") dto.version = "0.0.0";
      if (change === "schemeId") {
        assert.notEqual(message.payload.definition.schemeId, rest.schemeId);
        dto.schemeId = message.payload.definition.schemeId;
      }
      if (change === "scope") {
        assert.notEqual(message.payload.sessionId, rest.sessionId);
        rest.sessionId = message.payload.sessionId;
      }
      assert.deepEqual(message.payload, { ...rest, definition: dto });
      assert.equal(message.epoch, epoch);
      assert.equal(message.projectId, load.projectId);
      assert.equal(message.sessionId, load.sessionId);
      assert.equal(out.filter(({ data }) => data.kind === "ack" && data.requestId === message.requestId).length, 1);
      assert.deepEqual(header(incoming[i].data), header(message));
    }
    const summaries = {};
    for (const role of workers.keys()) {
      const channel = requests.filter((v) => v.role === role && (role !== "Simulation" || v.epoch === epoch));
      const acknowledgements = confirmed.filter((v) => channel.some((m) => m.requestId === v.requestId));
      // Дождаться фактического получения Ack в адресате, а не только postMessage.
      const messages = await limit((async () => {
        for (;;) {
          const traffic = await read(role);
          const count = traffic.filter(({ data, side }) => side === "in" && data.kind === "ack" &&
            (channel.some((r) => r.requestId === data.requestId) || data.op === "load")).length;
          if (count >= acknowledgements.length + (role === "Simulation" ? loads.length : 0)) return traffic;
          await new Promise((resolve) => setTimeout(resolve, 5));
        }
      })(), 9_000, "получатель Ack " + role);
      if (role === "Simulation") {
        const delivered = messages.filter(({ data }) => data.op === "load");
        assert.deepEqual(delivered.filter((m) => m.side === "in").map((m) => m.data), out.map((m) => m.data));
        assert.deepEqual(delivered.filter((m) => m.side === "out").map((m) => m.data), incoming.map((m) => m.data));
        for (const [i, m] of delivered.filter(({ data }) => data.kind === "request").entries()) {
          assert.equal(m.peer, loads[i].change === "client" ? "Application" : "Analysis");
        }
      }
      summaries[role] = audit(messages.filter(({ data }) => data.op !== "load"),
        channel, applied, acknowledgements, lost);
    }
    return { ...summaries, loads: incoming.map(({ data }) => header(data)) };
  });
  return async function verifyPage() {
    await session.send("Debugger.disable");
    await session.detach();
    assert.ok(scripts.some((path) => path.endsWith("/src/workers/index.js")), "не найден транспорт страницы");
    assert.deepEqual(scripts.filter((path) => /\/src\/(engine|catalog)\//.test(path)), [],
      "Engine или Catalog на странице");
  };
}
