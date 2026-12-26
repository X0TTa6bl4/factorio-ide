import { createChannel, createWorkers } from "../../../src/workers/index.js";
import { address, check, hold, observe, on, until, wait } from "./observe.mjs";

const roles = ["Project", "Editor", "Analysis", "Simulation"];
const edges = [["Project", "Editor"], ["Project", "Analysis"], ["Analysis", "Editor"], ["Analysis", "Simulation"]];
const uuid = () => crypto.randomUUID();
const success = (value = null) => ({ ok: true, value });
const field = (type) => ({ type, validate: () => true });
const operations = Object.fromEntries([
  ...["read", "publish", "analyze", "advance", "synchronized"].map((op) => [op, field("read")]),
  ...["bytes", "input", "edit", "save"].map((op) => [op, field("change")]),
]);
const isUuid = (value) => typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

function value(result) {
  check(result?.ok === true, "ожидался успех " + JSON.stringify(result));
  return result.value;
}

function failed(result, code) {
  check(result?.ok === false && result.error.code === code, code + " — получено " + JSON.stringify(result));
}

function empty(resources) {
  check(resources && Object.values(resources).every((count) => count === 0),
    "остались ресурсы " + JSON.stringify(resources));
}

function sendThrough(channel, scope, epoch) {
  const sequences = new Map();
  return (op = "read", payload = {}, lane = "doc") => {
    const seq = (sequences.get(lane) ?? 0) + 1;
    sequences.set(lane, seq);
    const packet = {
      ...scope, epoch, protocol: 1, lane, seq, generation: 0, kind: "request",
      requestId: uuid(), op, payload,
    };
    if (operations[op].type === "change") packet.operationId = uuid();
    return wait(channel.request(packet), op + " seq=" + seq);
  };
}

function environment(mode) {
  const projectId = uuid();
  const scope = { projectId, sessionId: uuid() };
  const second = { projectId, sessionId: uuid() };
  const trace = observe();
  const workers = [];
  const applied = [];
  const faults = [];
  const recoveries = [];
  const errors = [];
  const inspections = new Map();
  const gates = [];
  let restore;
  let maxProjects = 0;

  function start({ role, epoch, scope, mode: actual }) {
    check(roles.includes(role) && actual === mode, "неверный запуск роли");
    const url = new URL("./lifecycle-worker.mjs", import.meta.url);
    url.searchParams.set("role", role);
    const worker = new Worker(url, { type: "module" });
    trace.worker(worker);
    const entry = { role, worker, epoch, scope, released: [] };
    workers.push(entry);
    const live = workers.filter((w) => w.role === "Project" && trace.active.has(w.worker));
    maxProjects = Math.max(maxProjects, live.length);
    on.call(worker, "message", ({ data }) => {
      if (data.fixture === "released") entry.released.push(data.resources);
      if (data.fixture === "inspection") inspections.get(data.id)?.resolve(data);
    });
    on.call(worker, "error", (event) => {
      event.preventDefault();
      errors.push({ role, worker, message: event.message });
    });
    return worker;
  }

  const manager = createWorkers({
    start,
    async recover(info) {
      recoveries.push(info);
      check(info.reason === "worker-lost" && info.scope.projectId === projectId &&
        info.scope.sessionId === scope.sessionId && entry(info.role).epoch === info.epoch,
      "восстановление чужого контекста");
      return restore(info);
    },
    onFault(info) { faults.push(info); },
  });

  const instances = (role) => workers.filter((item) => item.role === role);
  const entry = (role) => instances(role).at(-1);
  const acquire = async (role, s = scope) => {
    const info = value(await wait(manager.acquire(role, s), "acquire " + role));
    check(info.role === role && info.mode === mode && isUuid(info.epoch), "ошибочный адрес роли");
    return info;
  };

  async function inspect(role, fixture = "inspect", args = {}) {
    const id = uuid();
    const response = hold();
    inspections.set(id, response);
    try {
      entry(role).worker.postMessage({ fixture, id, ...args });
      const data = await wait(response.promise, "наблюдение " + role + " " + fixture);
      check(data.role === role && data.thread && data.isolated === (mode === "atomic"),
        "фактический режим или поток " + role);
      return data;
    } finally {
      inspections.delete(id);
    }
  }

  async function crash(role) {
    const { worker } = entry(role);
    worker.postMessage({ fixture: "crash" });
    await until(() => errors.some((e) => e.worker === worker && e.message.includes("WL loss " + role)),
      "ошибка конкретного " + role);
    await until(() => !trace.active.has(worker), "terminate " + role);
  }

  async function barrier(role, connect) {
    let settled = false;
    const before = trace.events.length;
    trace.intercept((packet) => trace.events.slice(before).some((out) =>
      out.kind === "connect" && out.requestId === packet?.requestId));
    const result = connect().then((reply) => { settled = true; return reply; });
    try {
      await until(() => trace.intercepted.length === 1 || settled, "подтверждение connect");
      await inspect(role);
      const transfers = trace.events.slice(before).filter((e) => e.kind === "connect");
      check(transfers.length === 1 && transfers[0].transfers === 1, "ожидалась одна передача порта");
      check(!settled && trace.intercepted.length === 1, "connect завершился без подтверждения");
    } finally {
      trace.replay();
    }
    return wait(result, "готовность " + role);
  }

  async function client(role, s = scope, pause = false) {
    const { epoch } = await acquire(role, s);
    const connect = () => manager.client(role, {
      scope: s, operations,
      apply(result, header) { applied.push({ role, ...address(header), result }); },
    });
    const result = pause ? await barrier(role, connect) : await wait(connect(), "клиент " + role);
    return sendThrough(value(result), s, epoch);
  }

  async function direct(from, to, pause = false) {
    const { port1, port2 } = new MessageChannel();
    for (const [role, port] of [[to, port2], [from, port1]]) {
      const connect = () => manager.connect(role, { from, to, scope }, port);
      const result = pause ? await barrier(role, connect) : await wait(connect(), "прямой порт " + role);
      check(value(result) === null, "нет подтверждения прямого порта");
    }
  }

  async function release(s = scope) {
    check(value(await wait(manager.release(s), "release")) === null, "release без подтверждения");
  }

  function gate() {
    const latch = hold();
    gates.push(latch);
    return latch;
  }

  return {
    trace, scope, second, projectId, manager, workers, faults, applied, recoveries, errors,
    inspect, entry, instances, client, direct, acquire, crash, barrier, release, gate,
    maxProjects: () => maxProjects,
    restoreWith(fn) { restore = fn; },
    cleanup() {
      for (const latch of gates) latch.resolve();
      trace.cleanup();
    },
  };
}

async function lazy(f) {
  check(!f.workers.length, "роль запущена до acquire");
  const [a, b] = await Promise.all([f.acquire("Project"), f.acquire("Project")]);
  check(a.epoch === b.epoch && f.workers.length === 1, "две роли при одновременном acquire");
  const epochs = new Set();
  for (const role of roles) {
    const { epoch } = await f.acquire(role);
    const again = await f.acquire(role);
    check(again.epoch === epoch && f.entry(role).epoch === epoch, "смена epoch при повторе");
    epochs.add(epoch);
    const cell = crossOriginIsolated ? new SharedArrayBuffer(4) : null;
    await f.inspect(role, "memory", { cell });
    if (cell) check(Atomics.load(new Int32Array(cell), 0) === 1, "нет общей записи в " + role);
  }
  check(epochs.size === 4 && f.trace.active.size === 4, "неизолированные экземпляры");
  return f.workers.length;
}

function compareLink(out, incoming, op) {
  const requests = out.sent.filter((packet) => packet.kind === "request" && packet.op === op);
  const received = incoming.received.filter((packet) => packet.kind === "request" && packet.op === op);
  check(received.length === 1, "число доставок " + op);
  const key = JSON.stringify(address(received[0]));
  check(requests.filter((packet) => JSON.stringify(address(packet)) === key).length === 1,
    "не совпали адреса при " + op);
  for (const [log, kind] of [[out.received, "reply"], [incoming.received, "ack"]]) {
    check(log.filter((packet) => packet.kind === kind && JSON.stringify(address(packet)) === key).length === 1,
      "нет " + kind + " для " + op);
  }
}

async function connections(f) {
  const clients = {};
  for (const role of roles) clients[role] = await f.client(role, f.scope, true);
  for (const [from, to] of edges) await f.direct(from, to, true);
  for (const [from, to] of edges) value(await clients[from]("publish", { to }));

  const { port1, port2 } = new MessageChannel();
  const epoch = uuid();
  const deliveries = [];
  const adapter = createChannel({
    port: port1, scope: f.scope, epoch,
    operations: {
      document: {
        type: "change", binary: true, validate: ({ buffer }) => buffer instanceof ArrayBuffer,
        handle({ buffer }) { deliveries.push([...new Uint8Array(buffer)]); return success(); },
      },
    },
  });
  const link = { from: "Project", to: "Drive", scope: f.scope, epoch };
  value(await f.barrier("Project", () => f.manager.connect("Project", link, port2)));
  try {
    value(await clients.Project("bytes"));
    check(JSON.stringify(deliveries) === "[[65,66]]", "неверная передача документа");
    const project = await f.inspect("Project");
    check(project.state.bytesDetached, "на стороне Project остался буфер");
    const editor = await f.inspect("Editor");
    const analysis = await f.inspect("Analysis");
    const simulation = await f.inspect("Simulation");
    compareLink(project, editor, "snapshot");
    compareLink(project, analysis, "snapshot");
    compareLink(analysis, editor, "index");
    compareLink(analysis, simulation, "definition");
    check(project.sent.filter((p) => p.op === "snapshot").length === 4, "не две отправки и два Ack");
    check(editor.state.revision === 7 && analysis.state.revision === 7, "не доставлена r7");
    check(f.trace.events.every((out) => !out.large), "страница пересылает данные между Worker");
    check(f.applied.every((a) => a.result.ok && a.result.value === null), "на странице не малые решения");
    return [editor.state.text, editor.state.index, analysis.state.text, simulation.state.definition];
  } finally {
    adapter.close();
  }
}

async function forbidden(f, name) {
  for (const role of roles) await f.acquire(role);
  const { port1, port2 } = new MessageChannel();
  const target = { from: "Application", to: "Project", scope: f.scope };
  const { epoch } = await f.acquire("Project");
  const bound = name === "занятый порт";
  if (bound) value(await f.manager.connect("Project", target, port2));
  const [from, to] = name.includes("→") ? name.split("→") : ["Application", "Project"];
  const before = f.trace.events.filter((packet) => packet.kind === "connect").length;
  const bad = { from, to, scope: name === "S2" ? f.second : f.scope };
  const result = await wait(f.manager.connect(to, bad, port2), "запрет " + name);
  failed(result, name === "S2" ? "stale" : "invalid-input");
  const after = f.trace.events.filter((packet) => packet.kind === "connect").length;
  if (!bound) value(await f.manager.connect("Project", target, port2));
  const live = createChannel({ port: port1, scope: f.scope, epoch, operations, apply: () => {} });
  try {
    const send = sendThrough(live, f.scope, epoch);
    check(value(await send()).text === "AB", "утрачен исходный порт");
    check(f.workers.length === 4, "запущена запрещённая роль");
    return after - before;
  } finally {
    live.close();
  }
}

async function candidate(f, name) {
  const { manager, projectId } = f;
  async function prepare(text, op = "open") {
    return wait(manager.bootstrap({ protocol: 1, op, requestId: uuid(), payload: { projectId, text } }),
      "подготовка кандидата");
  }
  function scopeOf(result) {
    const r = value(result);
    check(r.projectId === projectId && isUuid(r.sessionId) && r.projectRevision === 7 &&
      Object.keys(r).length === 3, "клиент получает только R готового кандидата");
    return { projectId, sessionId: r.sessionId };
  }
  let active = f.scope;
  if (name === "до первого Scope") {
    active = scopeOf(await prepare("AB"));
    check(f.entry("Project").scope === null, "фиктивный первый Scope");
    value(await manager.decide(active, true));
  }
  const read = await f.client("Project", active);
  const oldEpoch = (await f.acquire("Project", active)).epoch;
  failed(await prepare("bad", "decode"), "invalid-input");
  const first = value(await read()).text;
  const rejected = scopeOf(await prepare("CD"));
  failed(await manager.acquire("Project", rejected), "stale");
  value(await manager.decide(rejected, false));
  const second = value(await read()).text;
  const accepted = scopeOf(await prepare("EF"));
  check(accepted.sessionId !== rejected.sessionId && accepted.sessionId !== active.sessionId, "повтор Scope");
  failed(await manager.decide(rejected, true), "stale");
  failed(await manager.acquire("Project", accepted), "stale");
  check(value(await read()).text === "AB", "ранняя активация кандидата");
  value(await manager.decide(accepted, true));
  check(!(await read()).ok, "сохранилось старое право чтения");
  await f.release(active);
  const current = await f.client("Project", accepted);
  check((await f.acquire("Project", accepted)).epoch !== oldEpoch, "сохранена epoch предыдущего Scope");
  const third = value(await current()).text;
  check(f.maxProjects() === 1 && f.instances("Project").length === 1, "созданы два ProjectWorker");
  await f.release(accepted);
  return [first, second, third];
}

async function late(f, all) {
  const activeRoles = all ? roles : ["Project"];
  const clients = [];
  for (const role of activeRoles) clients.push(await f.client(role));
  const original = f.entry("Project").epoch;
  const resources = f.trace.count();
  check(resources.ports >= clients.length && resources.subscriptions > 0, "нет активных портов или подписок");
  for (const role of activeRoles) {
    const info = await f.inspect(role);
    check(info.resources.subscriptions > 0 && info.resources.ports > 0 && info.resources.timers > 0,
      "нет ресурсов Worker до release");
  }
  f.trace.intercept((packet) => packet.kind === "reply" && packet.sessionId === f.scope.sessionId);
  const waiting = clients.map((send) => send());
  await until(() => f.trace.intercepted.length === clients.length, "ответ каждой роли");
  f.trace.intercept(() => false);
  check(!f.applied.length, "ранний apply");
  for (const role of activeRoles) {
    const packets = (await f.inspect(role)).received;
    check(packets.some((p) => p.op === "read" && p.kind === "request"), "чтение не началось");
  }
  await f.release();
  const outcomes = await Promise.all(waiting);
  check(outcomes.every((r) => !r.ok), "ожидания S не отозваны");
  empty(f.trace.count());
  if (all) {
    for (const role of activeRoles) {
      const [released] = f.entry(role).released;
      check(released, "нет собственного подтверждения очистки " + role);
      empty(released);
    }
  }
  const current = await f.client("Project", f.second);
  check(f.entry("Project").epoch !== original, "нет новой epoch");
  const fresh = value(await current());
  check(fresh.text === "AB" && fresh.revision === 7, "потеря новой базы");
  f.trace.replay();
  await f.release();
  if (!all) check(value(await current()).text === "AB", "поздний release закрыл S2");
  await f.inspect("Project");
  check(f.applied[0]?.sessionId === f.second.sessionId && f.applied[0].seq === 1,
    "новая последовательность не началась с 1");
  const stale = f.applied.filter((p) => p.sessionId === f.scope.sessionId);
  check(stale.length === 0, "применено старое решение");
  await f.release(f.second);
  empty(f.trace.count());
  return all ? f.applied.map((p) => p.result.value.text) : stale.length;
}

async function unsupported(f) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  check(typeof descriptor.value === "function", "Worker отсутствует ещё до пробы");
  Object.defineProperty(globalThis, "Worker", { ...descriptor, value: undefined });
  try {
    for (const role of roles) {
      failed(await wait(f.manager.acquire(role, f.scope), "нет браузерного API"), "unsupported-browser");
    }
    check(!f.workers.length && !f.trace.sent.length && !f.applied.length, "fallback на страницу");
    return "unsupported-browser";
  } finally {
    Object.defineProperty(globalThis, "Worker", descriptor);
  }
}

async function prepareMirror(f, role) {
  const project = await f.client("Project");
  const peer = await f.client(role);
  await f.direct("Project", role);
  value(await project("publish", { to: role }));
  const result = value(await peer());
  check(result.text === "AB" && result.revision === 7 && result.localSeq === 2, "неверная база зеркала");
  return { project, peer };
}

async function holdReply(f, send, op) {
  const match = (packet) => packet.kind === "reply" && packet.op === op;
  f.trace.intercept(match);
  const count = f.trace.intercepted.length;
  const pending = send(op);
  await until(() => f.trace.intercepted.length === count + 1, "удержание " + op);
  f.trace.intercept(() => false);
  const packet = f.trace.intercepted.at(-1).data;
  check(packet.result.ok && f.trace.sent.some((p) => p.requestId === packet.requestId && p.kind === "request"),
    "нет успешного ответа на начатый запрос");
  check(!f.applied.some((p) => p.requestId === packet.requestId), "старое решение уже применено");
  return { pending, packet };
}

function oneLoss(f, role) {
  check(f.faults.length === 1, "ожидалось одно уведомление " + role);
  const item = f.faults[0];
  check(item.role === role && item.scope.projectId === f.scope.projectId &&
    item.scope.sessionId === f.scope.sessionId && item.epoch === f.entry(role).epoch &&
    item.error.code === "worker-lost" && item.error.retryable === false, "ошибочный onFault");
}

function newEpochs(f, role, count) {
  const entries = f.instances(role);
  check(entries.length === count && new Set(entries.map((e) => e.epoch)).size === count,
    "неверное число запусков или повтор epoch " + role);
  check(f.recoveries.length === count - 1, "число восстановлений роли " + role);
}

async function analysis(f, failTwice) {
  const { project, peer } = await prepareMirror(f, "Analysis");
  const restored = [];
  let current;
  let heldRetry;
  f.restoreWith(async ({ role, epoch }) => {
    check(role === "Analysis", "неверная роль восстановления");
    if (restored.length === 0) value(await project("edit", { text: "AC", revision: 8 }));
    value(await project("publish", { to: role }));
    current = await f.client(role);
    const base = value(await current());
    check(base.text === "AC" && base.revision === 8, "повтор до получения новой базы");
    if (failTwice) {
      heldRetry = await holdReply(f, current, "analyze");
      return heldRetry.pending;
    }
    const replay = value(await current("analyze"));
    const data = await f.inspect(role);
    check(data.state.snapshots === 1 && data.state.analyses.length === 1 &&
      data.state.analyses[0] === 8 && data.received.some((p) => p.op === "snapshot" && p.epoch === epoch),
    "новый исполнитель не получил единственную актуальную работу по новому порту");
    restored.push(replay.revision);
    return success();
  });
  const original = await holdReply(f, peer, "analyze");
  check((await f.inspect("Analysis")).state.analyses[0] === 7, "нет расчёта в потерянном Worker");
  await f.crash("Analysis");
  check(!(await original.pending).ok, "сбой подтверждён как успех");
  if (failTwice) {
    await until(() => heldRetry, "второй расчёт");
    const retry = await f.inspect("Analysis");
    check(retry.state.analyses[0] === 8, "повтор не стартовал в Worker");
    await f.crash("Analysis");
    check(!(await heldRetry.pending).ok, "потерянный повтор успешен");
    await until(() => f.faults.length, "уведомление Analysis");
    f.trace.replay();
    check(value(await project()).text === "AC", "потеряна соседняя роль");
    check(!f.applied.some((p) => p.op === "analyze"), "поздний ответ повтора применён");
    oneLoss(f, "Analysis");
    newEpochs(f, "Analysis", 2);
    return [f.instances("Analysis").length, f.faults.length];
  }
  await until(() => restored.length === 1, "первый эпизод");
  newEpochs(f, "Analysis", 2);
  f.trace.replay();
  check(value(await current()).revision === 8, "поздний ответ испортил восстановление");
  check(!f.applied.some((p) => p.requestId === original.packet.requestId), "старое решение применено");
  const next = await holdReply(f, current, "analyze");
  await f.crash("Analysis");
  check(!(await next.pending).ok, "не завершён второй сбой");
  await until(() => restored.length === 2, "независимое восстановление");
  f.trace.replay();
  check(value(await current()).text === "AC", "нет новой базы");
  check(f.applied.filter((p) => p.op === "analyze").length === 2 && !f.faults.length,
    "лишнее применение или уведомление при успешном восстановлении");
  newEpochs(f, "Analysis", 3);
  return restored;
}

async function editor(f, failTwice) {
  const { project, peer } = await prepareMirror(f, "Editor");
  const edits = [{ text: "C", localSeq: 3 }, { text: "D", localSeq: 4 }];
  let replacement;
  let waiting;
  let ready = false;
  f.restoreWith(async ({ role }) => {
    check(role === "Editor", "ошибка роли");
    value(await project("publish", { to: role }));
    replacement = await f.client(role);
    check(value(await replacement()).localSeq === 2, "утрачен подтверждённый префикс");
    if (failTwice) {
      waiting = await holdReply(f, replacement, "read");
      return waiting.pending;
    }
    for (const edit of edits) value(await replacement("input", edit));
    ready = true;
    return success();
  });
  const first = await holdReply(f, peer, "read");
  await f.crash("Editor");
  check(!(await first.pending).ok, "сохранился старый ответ");
  if (failTwice) {
    await until(() => waiting, "удержание подтверждения Editor");
    await f.crash("Editor");
    check(!(await waiting.pending).ok, "не отозван повтор Editor");
    await until(() => f.faults.length, "уведомление Editor");
    f.trace.replay();
    value(await project());
    oneLoss(f, "Editor");
    newEpochs(f, "Editor", 2);
    return f.instances("Editor").length;
  }
  await until(() => ready, "восстановление Editor");
  f.trace.replay();
  value(await replacement("input", edits[0]));
  const result = value(await replacement());
  check(result.localSeq === 4, "неверный конец буфера");
  const authority = await f.inspect("Project");
  check(!authority.state.updates && authority.state.text === "AB", "лишняя авторитетная запись");
  check(!f.applied.some((p) => p.requestId === first.packet.requestId), "поздний ответ Editor");
  newEpochs(f, "Editor", 2);
  return result.text;
}

async function loss(f, corrupt) {
  const { project, peer } = await prepareMirror(f, "Analysis");
  await f.inspect("Analysis", "hold", { drop: corrupt });
  try {
    failed(await project("advance"), "base-mismatch");
    failed(await project("advance"), "base-mismatch");
    const before = await f.inspect("Analysis");
    check(before.state.lostRevision === 8 && before.state.text === "AB" && before.state.revision === 7,
      "не обнаружена потеря r8");
    const owner = await f.inspect("Project");
    check(owner.state.attempted === 2 && owner.state.mismatches === 1 && !f.recoveries.length,
      "повтор восстановления живого зеркала");
    const changes = before.received.filter((p) => p.kind === "request" && p.op === "change");
    check(changes.length === 2 && changes[0].seq === 2 && changes[1].seq === 3,
      "вместо base-mismatch получился разрыв seq");
    check(value(await peer()).revision === 7, "принятие зеркала до синхронизации");
  } finally {
    await f.inspect("Analysis", "continue");
  }
  value(await project("synchronized"));
  const restored = value(await peer());
  const actual = await f.inspect("Analysis");
  const updates = actual.state.snapshots - 1;
  check(updates === 1, "число повторно принятых снимков");
  const correct = restored.text === "AD" && restored.revision === 9;
  if (corrupt) {
    check(!correct && restored.text === "AB" && restored.revision === 7, "не выявлен ложный успех");
  } else {
    check(correct, "нет независимого подтверждения r9");
  }
  const confirmed = value(await project());
  const pending = await holdReply(f, project, "save");
  const started = await f.inspect("Project");
  check(started.state.saves === 1 && started.received.filter((p) => p.op === "save").length === 1,
    "не подтверждено начало записи");
  const sent = f.trace.sent.length;
  await f.crash("Project");
  const result = await pending.pending;
  failed(result, "outcome-unknown");
  await until(() => f.faults.length, "уведомление о потере Project");
  const local = { confirmed, pending: [] };
  local.pending.push("Z");
  f.trace.replay();
  const nextEdit = await project("edit", { text: confirmed.text + local.pending.join(""), revision: 10 });
  check(!nextEdit.ok && !(await project("save")).ok && !(await f.manager.acquire("Project", f.scope)).ok,
    "подтверждённая копия стала активной после потери Project");
  oneLoss(f, "Project");
  check(f.instances("Project").length === 1 && !f.recoveries.length && f.trace.sent.length === sent &&
    !f.applied.some((item) => item.requestId === pending.packet.requestId), "новое подтверждение или отправка");
  check(local.confirmed.text === "AD" && local.confirmed.revision === 9 && local.pending.join("") === "Z",
    "буфер без подтверждённой базы");
  return [updates, result.error.code];
}

async function scenario(f, id, name) {
  switch (id) {
    case "WL-01": return lazy(f);
    case "WL-02": return connections(f);
    case "WL-03": return forbidden(f, name);
    case "WL-04": return candidate(f, name);
    case "WL-05": return late(f, false);
    case "WL-06": {
      if (name === "без Worker") return unsupported(f);
      const send = await f.client("Project");
      const result = value(await send());
      const worker = await f.inspect("Project");
      check(worker.received.filter((p) => p.op === "read" && p.kind === "request").length === 1,
        "чтение не дошло до Worker");
      return result.text;
    }
    case "WL-07": return analysis(f, false);
    case "WL-08": return editor(f, name === "сбой до подтверждения");
    case "WL-09": return analysis(f, true);
    case "WL-10": return loss(f, name === "ложная синхронизация");
    case "WL-11": {
      if (name === "освобождение") return late(f, true);
      const current = await f.client("Project", f.second);
      value(await current());
      await f.release(f.second);
      empty(f.trace.count());
      return f.applied.map((p) => p.result.value.text);
    }
    default: throw new Error("Неизвестный сценарий " + id);
  }
}

export async function exercise({ id, name, mode }) {
  const f = environment(mode);
  try {
    const observation = await scenario(f, id, name);
    if (f.trace.active.size) await f.release();
    return {
      mode, observation, starts: f.workers.length, recoveries: f.recoveries.length,
      errors: f.errors.length, faults: f.faults.map((e) => e.error.code),
      applications: f.applied.length, resources: f.trace.count(),
    };
  } finally {
    f.cleanup();
  }
}
