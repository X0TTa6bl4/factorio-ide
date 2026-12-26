import { bindWorker, createChannel } from "../../../src/workers/index.js";
import { check, hold, observe, on, wait } from "./observe.mjs";
import { counters, inputs, sum } from "./summation.mjs";

const timed = new URL(location.href).searchParams.has("timed");
const trace = timed ? null : observe();
const { arrays, nativeMax } = inputs();
const ok = (value) => ({ ok: true, value });
const tell = (data) => self.postMessage({ fixture: "wc", ...data });
const gates = new Map();
const work = new Map();
const changes = [];
const loaded = [];
let shared;
let cache = 7;
let text = "";

function snapshot() {
  return {
    cache, text, nativeMax, changes, loaded, jobs: [...work.values()],
    sent: trace?.sent, received: trace?.received, resources: trace?.count(),
    isolated: crossOriginIsolated, shared: !!shared,
  };
}

// Управляющие сообщения стенда не проходят через продуктовые операции.
on.call(self, "message", (event) => {
  const { fixture, cmd, id, requestId } = event.data;
  if (fixture !== "wc") return;
  event.stopImmediatePropagation();
  if (cmd === "reset") {
    check(!gates.size, "сброс во время остановки");
    work.clear();
    loaded.length = 0;
    if (trace) {
      trace.sent.length = 0;
      trace.received.length = 0;
    }
    cache = 7;
  }
  if (cmd === "resume") gates.get(requestId)?.resolve();
  tell({ id, state: cmd === "inspect" ? snapshot() : undefined });
});

async function analyze(task, ctx) {
  const { header } = ctx;
  const { requestId } = header;
  const meter = {
    ...counters(), header, first: task.first, cancelAt: null,
    checks: typeof ctx.cancelled === "function", yields: typeof ctx.yieldTask === "function",
  };
  if (!timed) {
    check(!work.has(requestId), "повторный вход");
    work.set(requestId, meter);
  }
  if (timed && task.first === 2) tell({ position: "startedB", requestId, first: task.first });
  const result = await sum(arrays[task.first - 1], task, ctx, meter, async (position, count) => {
    if (task.turn && position === "first") setTimeout(() => { meter.turnAt = meter.progress; }, 0);
    if (position === "publish") cache = count;
    if (timed && task.first === 1 && position === "first") tell({ position, requestId, count });
    if (position !== task.pause) return;
    const gate = hold();
    gates.set(requestId, gate);
    try {
      tell({ position, requestId, count, cache, reads: meter.reads });
      await wait(gate.promise, "разрешение " + position);
    } finally {
      gates.delete(requestId);
    }
  }, timed);
  if (timed && task.first === 1) tell({
    position: "exit", requestId, processed: meter.progress, observed: meter.observed,
  });
  return result; // Даже при отмене выдачу успеха обязан остановить сам канал.
}

const valid = () => true;
const operations = {
  analyze: { type: "read", replaceable: true, validate: valid, handle: analyze },
  cache: { type: "read", validate: valid, handle: () => ok(cache) },
  append: {
    type: "change", validate: valid,
    handle({ part }, { header, operationId }) {
      changes.push({ header, operationId, part });
      text += part;
      return ok(text);
    },
  },
};

bindWorker({
  connect(options) {
    const { port, cancellation } = options;
    shared = cancellation?.cells;
    if (shared && !timed) {
      const load = Atomics.load;
      Atomics.load = (view, index) => {
        const value = load(view, index);
        if (view.buffer === shared.buffer) loaded.push({ index, value });
        return value;
      };
    }
    const channel = createChannel({ ...options, operations });
    if (!timed) on.call(port, "message", ({ data }) => {
      if (data.kind !== "cancel") return;
      const job = work.get(data.requestId);
      if (job) job.cancelAt = job.reads;
      tell({ position: "cancel", requestId: data.requestId });
    });
    tell({ position: "connected", isolated: crossOriginIsolated, shared: !!shared });
    return channel;
  },
  release() {
    for (const gate of gates.values()) gate.resolve();
    tell({ position: "released", resources: trace?.count() });
    return ok(null);
  },
});
