import { check, wait } from "./observe.mjs";

export const uuid = () => crypto.randomUUID();
export function same(actual, expected, label) {
  const keys = (v) => v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v;
  const json = (v) => JSON.stringify(v, (_, x) => keys(x));
  check(json(actual) === json(expected), label + " — " + json(actual) + " вместо " + json(expected));
}

export function header({ projectId, sessionId, protocol, epoch, requestId, lane, seq, generation, op }) {
  return { projectId, sessionId, protocol, epoch, requestId, lane, seq, generation, op };
}

export function request({ scope, epoch }, op, payload, seq = 1) {
  return {
    ...scope, protocol: 1, kind: "request", epoch, requestId: uuid(), seq, lane: "event",
    generation: 0, op, operationId: uuid(), payload,
  };
}

export function reply(packet, value) {
  return { ...header(packet), kind: "reply", result: { ok: true, value } };
}

export function verifyDelivery(packet, received, journal, expected) {
  same(received, reply(packet, expected), "решение " + packet.op);
  const calls = journal.filter((item) => item.requestId === packet.requestId);
  same(calls, [{ requestId: packet.requestId, op: packet.op, payload: packet.payload }], "журнал гостя");
}

// Служебная связь тестового Worker с окном. Возврата порта данных на страницу нет.
export async function host(command, fields = {}, transfer = []) {
  const id = uuid();
  const { promise, resolve } = Promise.withResolvers();
  function receive({ data }) {
    if (data.id === id) resolve(data);
  }
  self.addEventListener("message", receive);
  try {
    self.postMessage({ command, id, ...fields }, transfer);
    const result = await wait(promise, command);
    check(!result.error, result.error);
    return result.value;
  } finally {
    self.removeEventListener("message", receive);
  }
}

export async function connect(scope = { projectId: uuid(), sessionId: uuid() }) {
  const attempt = uuid();
  const epoch = uuid();
  const { port1: port, port2 } = new MessageChannel();
  const ack = await host("connect", { scope, epoch, attempt }, [port2]);
  same(ack, { ...scope, epoch, attempt, fixture: "connect-ack" }, "подтверждение подключения");
  // Идентификатор служебного сообщения остаётся внутри стенда.
  const { fixture, ...confirmation } = ack;
  const inspect = (action = "diag", fields = {}) => host("inspect", { attempt, action, fields });
  const diag = () => inspect();
  async function observe(predicate, label) {
    const end = performance.now() + 9000;
    for (;;) {
      const state = await diag();
      if (predicate(state)) return state;
      check(performance.now() < end, label + " — " + JSON.stringify(state));
    }
  }
  return { port, scope, epoch, attempt, confirmation, inspect, diag, observe,
    async dispose() {
      port.close();
      await host("dispose", { attempt });
    },
  };
}
