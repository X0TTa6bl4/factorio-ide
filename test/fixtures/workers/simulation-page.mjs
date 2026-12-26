import { createChannel, createWorkers } from "../../../src/workers/index.js";
import { address, check, hold, observe, on, until, wait } from "./observe.mjs";
import { id, packet, signal } from "./simulation-inputs.mjs";
import { N } from "./summation.mjs";

const change = ["createSimulation", "step", "reset", "edit", "bytes"];
const scope = { projectId: id(), sessionId: id() };
const a7 = id();
const a8 = id();
const a9 = id();
const scheme = id();

function same(actual, expected, message) {
  check(JSON.stringify(actual) === JSON.stringify(expected),
    message + " — " + JSON.stringify(actual) + " вместо " + JSON.stringify(expected));
}

function value(result) {
  check(result.ok === true, "отказ " + JSON.stringify(result));
  return result.value;
}

function fault(result, code) {
  check(result.ok === false && result.error.code === code && typeof result.error.retryable === "boolean",
    "ожидается " + code + ", получено " + JSON.stringify(result));
  return result.error.code;
}

function noGraph(data) {
  return !data || typeof data !== "object" || Object.entries(data).every(([key, item]) =>
    !["definition", "devices", "networks", "facts", "qualities"].includes(key) && noGraph(item));
}

function complete(result, tick, previous, count = 1) {
  const step = value(result);
  same([step.completed, step.tick, step.stop], [count, tick, "done"], "граница шага");
  check(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(step.runId), "нет runId");
  check(Number.isSafeInteger(step.version) && step.version >= 0, "нет версии");
  if (previous) check(step.runId === previous.runId && step.version > previous.version, "смена прогона");
  return step;
}

function session({ test, mode, prefix, catalog }) {
  const trace = observe();
  const log = [];
  const notices = [];
  const applied = [];
  const loads = [];
  const faults = [];
  const errors = [];
  const clients = {};
  const audits = [];
  let cleanDelivery;
  let editRequest;
  let leaked = false;
  let generation = 0;
  let released = false;
  const manager = createWorkers({
    start({ role, epoch, mode: actual }) {
      check(actual === mode, "режим " + role);
      const control = test === "WS-00";
      const path = role === "Simulation" && !control ? "../../../src/application/simulation-worker.js" :
        role === "Project" ? "./lifecycle-worker.mjs?role=Project" :
          "./simulation-role.mjs?role=" + (role === "Simulation" ? "Receiver" : role);
      const url = new URL(path, import.meta.url);
      if (role === "Simulation" && !control) {
        same(url.pathname, prefix + "/src/application/simulation-worker.js", "URL Worker");
      }
      const worker = new Worker(url, { type: "module" });
      trace.worker(worker);
      log.push({ role, epoch, worker, path: url.pathname + url.search });
      on.call(worker, "message", ({ data }) => {
        if (!noGraph(data)) leaked = true;
        if (data.fixture) notices.push(data);
      });
      on.call(worker, "error", (event) => {
        event.preventDefault();
        errors.push({ role, message: event.message });
      });
      return worker;
    },
    onFault(info) { faults.push(info); },
  });
  const latest = (role) => log.findLast((e) => e.role === role);

  async function acquire(role) {
    const info = value(await wait(manager.acquire(role, scope), "acquire " + role));
    const item = latest(role);
    same([info.role, info.epoch, info.mode], [role, item.epoch, mode], "привязка");
    item.observation = await wait(watchWorker(role, item.path), "наблюдатель " + role);
    if (mode === "atomic") {
      const cell = new Int32Array(new SharedArrayBuffer(4));
      item.worker.postMessage({ probe: "memory", cell });
      await until(() => Atomics.load(cell, 0) === 1, "общая память " + role);
    }
    return info;
  }

  async function client(role, names, lanes = []) {
    const { epoch } = latest(role);
    const operations = Object.fromEntries(names.map((op) => [op, {
      type: change.includes(op) ? "change" : "read", validate: () => true,
      replaceable: op === "calculate",
    }]));
    const channel = value(await wait(manager.client(role, {
      scope, operations, lanes,
      apply(result, header) {
        if (!noGraph(result)) leaked = true;
        applied.push({ ...header, result });
      },
    }), "клиент " + role));
    if (role === "Simulation") latest(role).client = channel;
    const sequences = new Map();
    clients[role] = (op, data, lane = op, current = generation) => {
      if (!noGraph(data)) leaked = true;
      const seq = (sequences.get(lane) ?? 0) + 1;
      const request = packet(scope, epoch, op, data, change.includes(op), lane, seq, current);
      if (test === "WS-09" && role === "Project" && op === "edit") {
        same(data, { text: "AC", revision: 8 }, "правка Project");
        editRequest = request.requestId;
      }
      const pending = channel.request(request);
      if (trace.sent.some((s) => s.requestId === request.requestId)) sequences.set(lane, seq);
      return wait(pending, "ответ " + role + "/" + op);
    };
  }

  async function connectSimulation() {
    const simulation = await acquire("Simulation");
    const peer = { from: "Analysis", to: "Simulation", scope };
    const { port1, port2 } = new MessageChannel();
    for (const [role, port] of [["Simulation", port2], ["Analysis", port1]]) {
      value(await wait(manager.connect(role, peer, port), "прямой порт " + role));
    }
    if (test !== "WS-00") {
      await client("Simulation", ["createSimulation", "step", "reset", "read",
        "getChanges", "getDeviceState", "getContributions"]);
    }
    return simulation.epoch;
  }

  async function publish(shape, revision = 7, analysisId = a7, schemeId = scheme, change = "none") {
    const epoch = latest("Simulation").epoch;
    if (change === "client") {
      const { port1, port2 } = new MessageChannel();
      const peer = { from: "Application", to: "Simulation", scope };
      value(await wait(manager.connect("Simulation", peer, port2), "неразрешённый load"));
      latest("Analysis").worker.postMessage({ fixture: "client", scope, epoch }, [port1]);
      await until(() => notices.some((v) => v.fixture === "client-ready"), "клиентский конец");
    }
    const metadata = { projectRevision: revision, analysisId, schemeId };
    const input = { ...metadata, profile: catalog, shape, change };
    loads.push({ ...scope, ...input, epoch });
    const result = await clients.Analysis("publish", input);
    if (test === "WS-00") same(value(result), null, "подтверждение порта");
    else if (change === "none") {
      const receipt = value(result);
      for (const [key, v] of Object.entries({ ...scope, ...metadata })) same(receipt[key], v, key);
      same(Object.keys(receipt).length, 5, "состав подтверждения load");
      if (test === "WS-11") {
        const active = latest("Simulation");
        same(active.epoch, epoch, "подтверждение прежней epoch");
        check(typeof active.client.acceptAnalysis === "function",
          "получено подтверждение Analysis r" + revision + ", нет client.acceptAnalysis");
        same(value(active.client.acceptAnalysis(receipt)), null, "готовность Analysis");
      }
    }
    return result;
  }

  async function audit(lost) {
    const { epoch } = latest("Simulation");
    const requests = trace.sent.filter((m) => m.kind === "request").map((m) => ({
      ...m, role: log.find((w) => w.epoch === m.epoch)?.role,
    }));
    const report = await wait(auditTraffic({
      requests, applied, lost, epoch, confirmed: trace.sent.filter((m) => m.kind === "ack"),
      loads: loads.filter((m) => m.epoch === epoch).map(({ epoch, ...load }) => load),
    }), "сверка журналов концов");
    audits.push(report);
  }

  const send = (op, args = {}, analysisId = a7, lane) =>
    clients.Simulation(op, { analysisId, ...args }, lane);
  const start = async (analysisId = a7) => same(value(await send("createSimulation", {}, analysisId)), null, "запуск");
  const read = async (net = "n3", letter = "C", analysisId = a7) =>
    value(await send("read", { networkId: net, channel: signal(letter) }, analysisId));
  const triple = async () => [await read("n1", "A"), await read("n2", "B"), await read()];
  const parts = async (networkId, letter) =>
    value(await send("getContributions", { networkId, channel: signal(letter) }));
  const tick = async (device = "add") => {
    const state = value(await send("getDeviceState", { id: device }));
    same(state.deviceId, device, "владелец состояния");
    return state.tick;
  };

  function intercept(op, block = true) {
    let copy;
    trace.intercept((data, target) => {
      if (data.kind !== "reply" || data.op !== op || copy) return false;
      copy = { target, data: structuredClone(data) };
      return block;
    });
    return {
      async captured() {
        await until(() => copy, "удержание " + op);
        return copy.data;
      },
      duplicate() {
        const count = applied.length;
        copy.target.dispatchEvent(new MessageEvent("message", { data: structuredClone(copy.data) }));
        same(applied.length, count, "повторный apply");
      },
    };
  }

  async function setup() {
    const analysis = await acquire("Analysis");
    await client("Analysis", ["publish", "ping", "calculate"], ["analysis:X"]);
    same(value(await clients.Analysis("ping", {})), analysis.epoch, "Analysis не отвечает");
    return analysis;
  }

  async function release() {
    same(value(await wait(manager.release(scope), "освобождение")), null, "release");
    released = true;
  }

  async function cleanup() {
    trace.replay();
    cleanDelivery?.();
    latest("Analysis")?.worker.postMessage({ fixture: "resume" });
    try {
      if (!released) await release();
    } finally {
      trace.cleanup();
    }
  }

  function summary(outcome) {
    const large = trace.events.filter((m) => m.op === "load" || m.large && m.requestId !== editRequest);
    check(!large.length && !leaked, "данные схемы на странице" +
      (large.length ? " — " + large.map((m) => m.op).join(", ") : ""));
    check(!performance.getEntriesByType("resource").some((v) => v.name.includes("signal-catalog/")),
      "загрузка данных каталога на странице");
    same(errors.length, test === "WS-11" ? 1 : 0, "число ошибок Worker");
    same(faults.length, test === "WS-11" ? 1 : 0, "число сбоев");
    return {
      starts: log.length, workers: log.map(({ role, path, observation }) => [role, path, observation.isolated]),
      audits, outcome,
    };
  }

  async function parallelStep() {
    await acquire("Project");
    await client("Project", ["edit", "bytes", "read"]);
    const storage = id();
    const { port1, port2 } = new MessageChannel();
    const saved = [];
    const acknowledgements = [];
    const peer = { from: "Project", to: "Drive", scope, epoch: storage };
    value(await wait(manager.connect("Project", peer, port2), "связь с получателем записи"));
    on.call(port1, "message", ({ data }) => {
      if (data.kind === "ack") acknowledgements.push(address(data));
    });
    const gate = hold();
    const post = port1.postMessage.bind(port1);
    let held;
    port1.postMessage = (data, transfer) => {
      check(!held && data.kind === "reply", "повторное решение записи");
      held = data;
      gate.promise.then(() => post(data, transfer));
    };
    const receiver = createChannel({
      port: port1, scope, epoch: storage,
      operations: { document: {
        type: "change", binary: true, validate: ({ buffer }) => buffer instanceof ArrayBuffer,
        handle({ buffer }, { header }) {
          saved.push({ text: new TextDecoder().decode(buffer), header });
          return { ok: true, value: null };
        },
      } },
    });
    cleanDelivery = () => { gate.resolve(); receiver.close(); };
    const { Project, Analysis } = clients;
    same(value(await Project("read", {})).text, "AB", "начальное состояние");
    const first = Analysis("calculate", { sample: 0 }, "analysis:X", 1);
    await until(() => notices.some((v) => v.fixture === "first"), "первая порция A");
    value(await Project("edit", { text: "AC", revision: 8 }));
    const save = Project("bytes", {});
    await until(() => held, "подтверждение записи");
    const delayed = intercept("step");
    const result = send("step");
    const reply = await delayed.captured();
    complete(reply.result, 1);
    same(await tick(), 1, "commit до выдачи");
    const second = Analysis("calculate", { sample: 1 }, "analysis:X", 2);
    latest("Analysis").worker.postMessage({ fixture: "resume" });
    fault(await first, "cancelled");
    const sum = value(await second);
    await until(() => notices.filter((v) => v.fixture === "finished").length === 2, "завершение A и B");
    const [a, b] = notices.filter((v) => v.fixture === "finished");
    check(a.index === 0 && b.index === 1 && a.stopped && a.reads < N && a.writes === 0, "отмена A");
    check(a.before === a.observed && a.observed === a.reads && a.reads > 0 && a.reads <= 256,
      "чтение после сигнала");
    same([b.reads, b.writes], [N, 1], "завершение B");
    same(applied.filter((v) => v.op === "calculate").map((v) => v.generation), [2], "выдан A");
    gate.resolve();
    value(await save);
    await until(() => acknowledgements.length, "Ack записи");
    same(acknowledgements, [address(saved[0].header)], "подтверждение получателя");
    same(address(held), acknowledgements[0], "адрес записи");
    same(value(await Project("read", {})).text, "AC", "эффект правки");
    same(applied.filter((v) => v.op === "step").length, 0, "раннее применение t1");
    trace.replay();
    complete(await result, 1);
    delayed.duplicate();
    const actions = (op) => applied.filter((v) => v.op === op).length;
    return [actions("step"), await tick(), await read(), actions("edit"), saved.map((v) => v.text),
      acknowledgements.length, actions("bytes"), sum, a.reads < N];
  }

  async function loseRole(point, analysis, previous, receipt) {
    const old = latest("Simulation");
    const oldClient = clients.Simulation;
    const wrong = { analysisId: id(), networkId: "n3", channel: signal("C") };
    let pending;
    let delayed;
    let accepted = receipt;
    if (point === "step") {
      const answer = intercept("step");
      pending = send("step");
      delayed = await answer.captured();
      complete(delayed.result, 2, previous);
      fault(await oldClient("read", wrong), "stale");
    } else if (point === "equivalent") {
      const count = trace.sent.filter((m) => m.epoch === old.epoch).length;
      accepted = value(await publish("E02", 8, a8));
      same(trace.sent.filter((m) => m.epoch === old.epoch).length, count, "лишняя команда Simulation");
    }
    await audit(delayed?.requestId);
    await wait(inspectSimulation("lose"), "исключение Worker");
    await until(() => faults.length === 1, "потеря Simulation");
    if (pending) fault(await pending, "outcome-unknown");
    const info = faults[0];
    same([info.role, info.epoch, info.scope.projectId, info.scope.sessionId, info.error.code],
      ["Simulation", old.epoch, scope.projectId, scope.sessionId, "worker-lost"], "событие потери");
    check(errors[0].message.includes("WS-11 loss"), "непредусмотренный сбой");
    const reset = { scope, epoch: old.epoch, analysisId: accepted?.analysisId ?? null };
    const restore = (data) => wait(manager.resetSimulation(data), "reset потерянного прогона");
    const activeId = reset.analysisId ?? a7;
    fault(await oldClient("step", { analysisId: activeId }), "not-ready");
    fault(await oldClient("read", { ...wrong, analysisId: activeId }), "not-ready");
    fault(await wait(manager.acquire("Simulation", scope), "запрет после потери"), "not-ready");
    if (receipt) fault(old.client.acceptAnalysis(receipt), "stale");
    check(typeof manager.resetSimulation === "function", "роль потеряна, нет manager.resetSimulation");
    const rejected = [{ analysisId: wrong.analysisId }, { epoch: id() }, { scope: { ...scope, sessionId: id() } }];
    if (accepted) rejected.push({ analysisId: null });
    if (point === "equivalent") rejected.push({ analysisId: a7 });
    const refusals = [];
    for (const candidate of rejected) {
      refusals.push(fault(await restore({ ...reset, ...candidate }), "stale"));
      fault(await wait(manager.acquire("Simulation", scope), "запрет до reset"), "not-ready");
    }
    same(log.length, 2, "автоматический перезапуск");
    same(value(await restore(reset)), null, "явный reset");
    const current = await connectSimulation();
    check(current !== old.epoch, "старая epoch");
    fault(await restore(reset), "stale");
    const neighbour = value(await wait(manager.acquire("Analysis", scope), "соседняя роль"));
    same(neighbour.epoch, analysis.epoch, "смена Analysis");
    same(value(await clients.Analysis("ping", {})), analysis.epoch, "потеря старого порта Analysis");
    await publish("E02", accepted?.projectRevision ?? 7, activeId);
    if (receipt) fault(old.client.acceptAnalysis(receipt), "stale");
    await start(activeId);
    trace.replay();
    const initial = await read("n3", "C", activeId);
    const step = complete(await send("step", {}, activeId), 1);
    const output = await read("n3", "C", activeId);
    if (delayed) same(applied.filter((v) => v.requestId === delayed.requestId).length, 0, "поздний apply");
    check(!applied.some((v) => v.op === "read" && v.result.value === 25), "выдано прежнее C=25");
    same(applied.filter((v) => v.epoch === current && v.op === "step").length, 1, "автоматический шаг");
    await audit();
    await release();
    fault(await restore(reset), "stale");
    fault(await wait(manager.acquire("Simulation", scope), "закрытый Scope"), "stale");
    return [faults.length, log.length, initial, step.runId !== previous?.runId, output,
      accepted?.projectRevision ?? null, refusals.length];
  }

  async function loadBarrier() {
    const pending = publish("E02");
    let before;
    try {
      await wait((async () => {
        do {
          before = await inspectSimulation("status");
          if (!before.waiting) await new Promise((resolve) => setTimeout(resolve, 5));
        } while (!before.waiting);
      })(), "получение качеств");
      same([before.replies, before.starts], [0, 0], "ранняя готовность");
      check(!applied.some((v) => v.op === "publish"), "ранний ответ Analysis");
    } finally {
      await wait(inspectSimulation("release"), "снятие удержания качеств");
    }
    await pending;
    const { urls } = await wait(inspectSimulation("status"), "загрузки");
    const base = prefix + "/data/signal-catalog/2.1.24/" + catalog;
    same(urls, [base + ".json", base + "-qualities.json"], "источники данных");
    fault(await send("read", { networkId: "n3", channel: signal("C") }), "not-ready");
    same(log.map((v) => v.role), ["Analysis", "Simulation"], "состав ролей");
    return [before.replies, before.starts, urls, applied.filter((v) => v.op === "publish").length];
  }

  async function exercise({ shape, change, sabotage }, analysis) {
    if (test === "WS-01") return loadBarrier();
    if (test === "WS-11" && change === "empty") return loseRole(change, analysis);
    const loaded = await publish(shape);
    if (test === "WS-00") return [log.length, loads.length];
    const readC = (analysisId) => send("read", { networkId: "n3", channel: signal("C") }, analysisId);
    if (test === "WS-02") fault(await readC(), "not-ready");
    await start();
    if (test === "WS-02") {
      const t0 = await triple();
      const first = complete(await send("step"), 1);
      const t1 = [await read("n1", "A"), await read("n2", "B")];
      if (sabotage) {
        const held = intercept("read");
        const original = read();
        const real = await held.captured();
        same(value(real.result), 5, "исходное чтение C");
        trace.intercepted[0].data.result.value = 25;
        same(address(trace.intercepted[0].data), address(real), "метки подмены");
        trace.replay();
        t1.push(await original);
      } else t1.push(await read());
      complete(await send("step"), 2, first);
      return [t0, t1, await triple(), await parts("n3", "C")];
    }
    if (test === "WS-03") {
      if (shape === "reverse") {
        complete(await send("step", { count: 2 }), 2, null, 2);
        return [await triple(), await parts("n3", "C")];
      }
      same([await read("n1", "A"), await read("n2", "B")], [10, 0], "SUB до запуска");
      complete(await send("step"), 1);
      return [await read("n2", "B"), await parts("n2", "B")];
    }
    if (test === "WS-04") {
      const frames = [];
      let previous;
      for (let t = 1; t <= 3; t++) {
        const step = complete(await send("step"), t, previous);
        const rows = [];
        for (const [networkId, ch] of [["R", "X"], ["G", "Z"], ["H", "Y"]]) {
          rows.push({ networkId, signal: signal(ch), total: await read(networkId, ch), parts: await parts(networkId, ch) });
        }
        if (t > 1) {
          const delta = value(await send("getChanges", { base: previous.version }));
          same([delta.base, delta.version, delta.tick, delta.runId, delta.channels.length],
            [previous.version, step.version, t, step.runId, 3], "адрес дельты");
          for (const row of rows) {
            const actual = delta.channels.find((c) => c.networkId === row.networkId);
            const { type, name, quality } = actual.signal;
            same([{ type, name, quality }, actual.total, actual.parts],
              [row.signal, row.total, row.parts], row.networkId);
          }
        }
        previous = step;
        frames.push(rows.map((r) => [r.total, r.parts]));
      }
      return [frames, await tick("X")];
    }
    if (test === "WS-09") return parallelStep();
    const first = test === "WS-10" ? intercept("step", false) : null;
    const t1 = complete(await send("step"), 1);
    same(await read(), 5, "C на t1");
    if (test === "WS-05") {
      const rejected = await publish(shape, 8, a8, id(), change);
      const code = fault(rejected, change === "version" ? "unsupported-version" : "invalid-input");
      if (change === "output") same(rejected.error.path, "/devices/2/output", "путь ошибки");
      const before = await read();
      complete(await send("step"), 2, t1);
      return [code, before, await read()];
    }
    if (test === "WS-06") {
      const invalid = change === "analysis" ? await readC(a8) : await publish(shape, 8, a8, id(), change);
      const code = fault(invalid, change === "analysis" ? "stale" : "invalid-input");
      return [code, await read(), await tick()];
    }
    if (test === "WS-07") {
      const invalid = fault(await send("step", { count: 0 }, a7, "invalid-count"), "invalid-input");
      same(await read(), 5, "после step(0)");
      const gap = fault(await send("getChanges", { base: t1.version + 1 }), "gap");
      same(await read(), 5, "после getChanges");
      const unknown = fault(await send("read", { networkId: "unknown", channel: signal("C") }), "unknown-id");
      same(await read(), 5, "после чтения");
      const delayed = intercept("step");
      const second = send("step");
      const reply = await delayed.captured();
      complete(reply.result, 2, t1);
      const busy = fault(await send("step"), "busy");
      check(!applied.some((v) => v.requestId === reply.requestId), "ранний apply");
      trace.replay();
      complete(await second, 2, t1);
      delayed.duplicate();
      return [invalid, gap, unknown, busy, await tick(), await read(), applied.filter((v) =>
        v.op === "step" && v.result.ok).length];
    }
    if (test === "WS-08") {
      await publish("E02", 8, a8);
      fault(await readC(a7), "stale");
      complete(await send("step", {}, a8), 2, t1);
      const old = await read("n3", "C", a8);
      await publish("SUB", 9, a9, id());
      const pending = fault(await send("read", { networkId: "n2", channel: signal("B") }, a9), "not-ready");
      await start(a9);
      const fresh = complete(await send("step", {}, a9), 1);
      return [old, pending, fresh.runId !== t1.runId, await read("n2", "B", a9)];
    }
    if (test === "WS-10") {
      const copy = await first.captured();
      same(applied.filter((v) => v.requestId === copy.requestId).length, 1, "не принят первый ответ");
      same(value(await send("reset")), null, "живой reset");
      generation++;
      fault(await readC(), "not-ready");
      await start();
      const before = await read();
      first.duplicate();
      const after = await read();
      const fresh = complete(await send("step"), 1);
      return [before, after, fresh.runId !== t1.runId, await read()];
    }
    if (test === "WS-11") return loseRole(change, analysis, t1, value(loaded));
    throw new Error("неизвестный сценарий " + test);
  }

  return { setup, connectSimulation, exercise, audit, summary, cleanup };
}

export async function run(input) {
  const test = session(input);
  try {
    const analysis = await test.setup();
    if (input.missing) return { missing: true, starts: 1, analysis };
    await test.connectSimulation();
    const outcome = await test.exercise(input, analysis);
    if (input.test !== "WS-11") await test.audit();
    return test.summary(outcome);
  } finally {
    await test.cleanup();
  }
}
