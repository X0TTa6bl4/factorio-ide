// Нативные слушатели и дедлайны стенда не входят в счётчики приложения.
export const on = EventTarget.prototype.addEventListener;
const off = EventTarget.prototype.removeEventListener;
const set = globalThis.setTimeout.bind(globalThis);
const clear = globalThis.clearTimeout.bind(globalThis);
const timerInterval = globalThis.setInterval.bind(globalThis);
const clearIntervalNative = globalThis.clearInterval.bind(globalThis);

export function check(condition, message) {
  if (!condition) throw new Error(message);
}

export function hold() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

export async function wait(work, label) {
  let timer;
  try {
    return await Promise.race([work, new Promise((_, reject) => {
      timer = set(() => reject(new Error("Нет перехода — " + label)), 10_000);
    })]);
  } finally {
    clear(timer);
  }
}

export async function until(predicate, label) {
  const end = performance.now() + 10_000;
  while (!predicate()) {
    check(performance.now() < end, "Не наблюдалось событие — " + label);
    await new Promise((done) => set(done, 5));
  }
}

export function address(packet) {
  const { projectId, sessionId, epoch, lane, seq, requestId, generation, op } = packet;
  return { projectId, sessionId, epoch, lane, seq, requestId, generation, op };
}

export function observe() {
  const page = typeof document !== "undefined";
  const active = new Set();
  const ports = new Set();
  const watched = new WeakSet();
  const subscriptions = [];
  const timers = new Set();
  const sent = [];
  const received = [];
  const intercepted = [];
  const events = [];
  const NativeChannel = MessageChannel;
  const NativeWorker = globalThis.Worker;
  let filter = () => false;

  function count() {
    return {
      workers: active.size, ports: ports.size, subscriptions: subscriptions.length, timers: timers.size,
    };
  }

  function measure(packet, log) {
    if (!packet?.requestId || !packet.lane) return;
    log.push({ kind: packet.kind, ...address(packet), code: packet.result?.error?.code });
  }

  function incoming(target, event) {
    for (const port of event.ports ?? []) watch(port);
    const packet = event.data;
    if (packet?.fixture) return;
    measure(packet, received);
    if (!filter(packet, target)) return;
    event.stopImmediatePropagation();
    intercepted.push({ target, data: packet });
  }

  function watch(port) {
    if (watched.has(port)) return;
    watched.add(port);
    ports.add(port);
    on.call(port, "message", (event) => incoming(port, event));
  }

  function replay() {
    filter = () => false;
    for (const { target, data } of intercepted.splice(0)) {
      target.dispatchEvent(new MessageEvent("message", { data }));
    }
  }

  function relevant(target, type) {
    return ["message", "messageerror", "close", "error"].includes(type) &&
      (target instanceof MessagePort || (page ? target instanceof NativeWorker : target === self));
  }

  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (relevant(this, type) &&
        !subscriptions.some((s) => s.target === this && s.listener === listener && s.type === type)) {
      subscriptions.push({ target: this, type, listener });
    }
    return on.call(this, type, listener, options);
  };
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    const i = subscriptions.findIndex((s) => s.target === this && s.listener === listener && s.type === type);
    if (i >= 0) subscriptions.splice(i, 1);
    return off.call(this, type, listener, options);
  };

  globalThis.MessageChannel = class extends NativeChannel {
    constructor() {
      super();
      watch(this.port1);
      watch(this.port2);
    }
  };
  const close = MessagePort.prototype.close;
  MessagePort.prototype.close = function () {
    ports.delete(this);
    return close.call(this);
  };

  function outgoing(packet, options) {
    measure(packet, sent);
    if (packet?.fixture) return;
    const transfer = Array.isArray(options) ? options : options?.transfer ?? [];
    for (const item of transfer) if (item instanceof MessagePort) ports.delete(item);
    if (packet?.requestId) events.push({
      ...address(packet), kind: packet.kind, transfers: transfer.length,
      large: ["snapshot", "index", "definition"].includes(packet.op) ||
        ["text", "definition", "index"].some((key) => Object.hasOwn(packet.payload ?? {}, key)),
    });
  }
  const post = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (packet, options) {
    const result = post.call(this, packet, options);
    outgoing(packet, options);
    return result;
  };
  if (page) {
    const workerPost = NativeWorker.prototype.postMessage;
    const terminate = NativeWorker.prototype.terminate;
    NativeWorker.prototype.postMessage = function (packet, options) {
      const result = workerPost.call(this, packet, options);
      outgoing(packet, options);
      return result;
    };
    NativeWorker.prototype.terminate = function () {
      active.delete(this);
      return terminate.call(this);
    };
  } else {
    on.call(self, "message", (event) => incoming(self, event));
  }

  globalThis.setTimeout = (fn, delay, ...args) => {
    const handle = set(() => { timers.delete(handle); fn(...args); }, delay);
    timers.add(handle);
    return handle;
  };
  globalThis.setInterval = (...args) => {
    const handle = timerInterval(...args);
    timers.add(handle);
    return handle;
  };
  globalThis.clearTimeout = (handle) => { timers.delete(handle); clear(handle); };
  globalThis.clearInterval = (handle) => { timers.delete(handle); clearIntervalNative(handle); };

  return {
    count, sent, received, events, intercepted, active, replay,
    intercept(predicate) { filter = predicate; },
    worker(worker) {
      active.add(worker);
      on.call(worker, "message", (event) => incoming(worker, event));
    },
    cleanup() {
      replay();
      for (const port of ports) port.close();
      for (const worker of active) worker.terminate();
      for (const timer of timers) clearTimeout(timer);
    },
  };
}
