// Предметные операции стенда. Порты, заголовки и жизненный цикл ведёт Workers.
import { bindWorker, createChannel } from "../../../src/workers/index.js";
import { check, hold, observe, on, wait } from "./observe.mjs";

const role = new URL(location.href).searchParams.get("role");
const trace = observe();
const ok = (value = null) => ({ ok: true, value });
const fault = (code) => ({ ok: false, error: { code, retryable: false } });
const links = new Map();
const state = {
  text: role === "Project" ? "AB" : null, revision: role === "Project" ? 7 : 0,
  index: null, definition: null, localSeq: 0, snapshots: 0, analyses: [],
  saves: 0, updates: 0, attempted: 0, mismatches: 0, lostRevision: null, bytesDetached: false,
};
let candidate;
let withheld;
let sync;
let dropSnapshot = false;
let dropNext = false;
let releaseId;
const timer = setInterval(() => {}, 30_000);
const post = self.postMessage.bind(self);
const observation = () => ({
  role, state, isolated: crossOriginIsolated, thread: self instanceof DedicatedWorkerGlobalScope,
  resources: trace.count(), sent: trace.sent, received: trace.received,
});

// Отдельное наблюдение подлинного ответа release до terminate.
self.postMessage = (message, options) => {
  if (releaseId && releaseId === message?.requestId) {
    post({ fixture: "released", role, resources: trace.count() });
  }
  post(message, options);
};

on.call(self, "message", (event) => {
  const data = event.data;
  if (data?.kind === "release") releaseId = data.requestId;
  if (!data?.fixture) return;
  event.stopImmediatePropagation();
  if (data.fixture === "crash") throw new Error("WL loss " + role);
  if (data.fixture === "hold") {
    withheld = hold();
    dropSnapshot = data.drop;
    dropNext = true;
  }
  if (data.fixture === "continue") withheld?.resolve();
  if (data.fixture === "memory") {
    if (data.cell) Atomics.add(new Int32Array(data.cell), 0, 1);
  }
  post({ fixture: "inspection", id: data.id, ...observation() });
});

function operation(type, handle, binary = false) {
  return { type, handle, binary, validate: (value) => value !== null && typeof value === "object" };
}

async function send(to, op, payload) {
  const link = links.get(to);
  check(link, "нет канала к " + to);
  return wait(link.channel.request({
    ...link.scope, protocol: 1, epoch: link.epoch, lane: "direct", seq: ++link.seq,
    generation: 0, requestId: crypto.randomUUID(), operationId: crypto.randomUUID(),
    op, kind: "request", payload,
  }), "прямая доставка " + op + " в " + to);
}

function publish(to) {
  if (role === "Analysis") {
    return to === "Editor" ? send(to, "index", { index: "I" + state.revision }) :
      send(to, "definition", { definition: "D" + state.revision });
  }
  return send(to, "snapshot", { text: state.text, revision: state.revision, localSeq: 2 });
}

// Пакет r8 доходит до адресата, но зеркало теряет его эффект после доставки.
// К r9 транспортный seq непрерывен, устарела только база предметных данных.
async function advance() {
  state.attempted++;
  if (sync) return fault("base-mismatch");
  state.text = "AC";
  state.revision = 8;
  const first = await send("Analysis", "change", { previous: 7, revision: 8, text: state.text });
  if (!first.ok) return first;
  state.text = "AD";
  state.revision = 9;
  const result = await send("Analysis", "change", { previous: 8, revision: 9, text: state.text });
  if (result.error?.code === "base-mismatch") {
    state.mismatches++;
    sync = publish("Analysis");
  }
  return result;
}

const operations = {
  read: operation("read", () => ok({ text: state.text, revision: state.revision, localSeq: state.localSeq })),
  publish: operation("read", ({ to }) => publish(to)),
  bytes: operation("change", () => {
    const buffer = new TextEncoder().encode(state.text).buffer;
    const delivery = send("Drive", "document", { buffer });
    state.bytesDetached = buffer.byteLength === 0;
    return delivery;
  }),
  analyze: operation("read", () => {
    state.analyses.push(state.revision);
    return ok({ revision: state.revision });
  }),
  edit: operation("change", ({ text, revision }) => {
    state.text = text;
    state.revision = revision;
    state.updates++;
    return ok();
  }),
  input: operation("change", ({ text, localSeq }) => {
    if (localSeq === state.localSeq + 1) {
      state.text += text;
      state.localSeq = localSeq;
    }
    return ok();
  }),
  snapshot: operation("change", async (payload) => {
    state.snapshots++;
    if (withheld) await wait(withheld.promise, "снятие удержания снимка");
    if (!dropSnapshot) Object.assign(state, payload);
    return ok();
  }),
  index: operation("change", (payload) => { state.index = payload.index; return ok(); }),
  definition: operation("change", (payload) => { state.definition = payload.definition; return ok(); }),
  change: operation("change", (payload) => {
    if (state.revision !== payload.previous) return fault("base-mismatch");
    if (dropNext) {
      dropNext = false;
      state.lostRevision = payload.revision;
    } else Object.assign(state, payload);
    return ok();
  }),
  advance: operation("read", advance),
  synchronized: operation("read", () => sync ?? fault("not-ready")),
  save: operation("change", () => { state.saves++; return ok(); }),
  document: operation("change", () => fault("invalid-input"), true),
};

bindWorker({
  connect({ role: local, scope, epoch, from, to, port, mode }) {
    check(local === role && mode === (crossOriginIsolated ? "atomic" : "cooperative"), "режим роли");
    const channel = createChannel({ port, scope, epoch, operations, apply: () => {} });
    if (from === role) links.set(to, { channel, scope, epoch, seq: 0 });
    return channel;
  },
  bootstrap({ op, payload }) {
    if (role !== "Project" || op !== "open") return fault("invalid-input");
    const scope = { projectId: payload.projectId, sessionId: crypto.randomUUID() };
    candidate = { ...scope, text: payload.text };
    return ok({ ...scope, projectRevision: 7 });
  },
  decide({ scope, accept }) {
    if (!candidate || candidate.projectId !== scope.projectId ||
        candidate.sessionId !== scope.sessionId) return fault("stale");
    if (accept) {
      state.text = candidate.text;
      state.revision = 7;
    }
    candidate = null;
    return ok();
  },
  release() {
    withheld?.resolve();
    clearInterval(timer);
    return ok();
  },
});
