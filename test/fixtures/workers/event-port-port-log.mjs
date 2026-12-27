import { check, on } from "./observe.mjs";

// Нативные дедлайны стенда сохранены в observe.mjs до установки наблюдателя.
// В этом Worker больше никто не планирует таймеров, кроме проверяемого клиента.
export function watchTimers() {
  const set = self.setTimeout.bind(self);
  const clear = self.clearTimeout.bind(self);
  const timers = [];
  const active = new Map();
  self.setTimeout = (fn, delay, ...args) => {
    const record = { delay, armed: performance.now() };
    const key = set(() => {
      record.fired = performance.now();
      active.delete(key);
      fn(...args);
    }, delay);
    timers.push(record);
    active.set(key, record);
    return key;
  };
  self.clearTimeout = (key) => {
    const record = active.get(key);
    if (record) record.cleared = performance.now();
    active.delete(key);
    clear(key);
  };
  return { timers, active };
}

// Остаётся настоящий привязанный MessagePort, с записью до получателя и после отправителя.
export function observePort(port) {
  const requests = [];
  const replies = [];
  const acks = [];
  const traffic = [];
  let closed = false;
  let drop;
  let suppress;
  const send = port.postMessage.bind(port);
  const close = port.close.bind(port);
  on.call(port, "message", (event) => {
    const data = event.data;
    check(data?.kind === "reply", "неожиданный пакет на порту");
    const lost = drop === "reply";
    if (lost) {
      drop = undefined;
      event.stopImmediatePropagation();
    }
    replies.push(data);
    traffic.push({ kind: "reply", data, lost, at: performance.now() });
  }, true);
  on.call(port, "close", () => { closed = true; });
  port.postMessage = (data, transfer) => {
    const lost = drop === "ack" && data.kind === "ack";
    if (lost) drop = undefined;
    if (data.kind === "request") requests.push(structuredClone(data));
    if (data.kind === "ack") acks.push(structuredClone(data));
    traffic.push({ kind: data.kind, data, lost, at: performance.now() });
    if (!lost && !(suppress && data.kind === "request")) return send(data, transfer);
  };
  port.close = () => { closed = true; close(); };
  port.start();
  return {
    traffic, requests, replies, acks,
    closed: () => closed,
    dropNext(kind) { drop = kind; },
    suppressRequest() { suppress = true; },
    sendRaw: send,
  };
}
