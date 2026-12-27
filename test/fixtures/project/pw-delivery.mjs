import { check, hold, on, wait } from "../workers/observe.mjs";
import { exact, uuid } from "./pw-product-expectations.mjs";

export function header(packet) {
  const { projectId, sessionId, protocol, epoch, requestId, seq, generation, lane, op } = packet;
  return { projectId, sessionId, protocol, epoch, requestId, seq, generation, lane, op };
}
export const ack = (request) => ({ ...header(request), kind: "ack" });
export const reply = (request, result) => ({ ...header(request), kind: "reply", result });
export const byId = (wire, packet) => wire.filter((entry) => entry.packet.requestId === packet.requestId);
export const sent = (packet) => ({ kind: "send", packet });
export const received = (packet) => ({ kind: "receive", packet });
export const applied = (request, result) => ({ kind: "apply", packet: { ...header(request), result } });

// Обе записи содержат только действительно прошедшие через порт сообщения.
// Отложенная доставка и отбрасывание исходящего Ack управляются отдельно.
export function watchPort(port, { record = structuredClone.bind(globalThis), log = [] } = {}) {
  const post = port.postMessage.bind(port);
  const close = port.close.bind(port);
  const fences = new Map();
  const delayed = [];
  const replayed = [];
  const tap = {
    port, log, delayed, replayed, closed: false,
    async fence() {
      const id = uuid();
      const gate = hold();
      fences.set(id, gate);
      try {
        post({ fixture: "pw-fence", id });
        await wait(gate.promise, "контрольный обмен на том же порту");
      } finally {
        fences.delete(id);
      }
    },
    release() {
      tap.pause = null;
      for (const data of delayed.splice(0)) port.dispatchEvent(new MessageEvent("message", { data }));
    },
  };
  port.close = function () {
    tap.closed = true;
    return close();
  };
  port.postMessage = function (packet, options) {
    if (tap.drop?.(packet)) return;
    const copy = record(packet);
    post(packet, options);
    log.push(sent(copy));
  };
  // Слушатель установлен до подключения createChannel/bootstrap. Воспроизведение
  // удержанного сообщения не увеличивает число реальных доставок.
  on.call(port, "message", (event) => {
    const packet = event.data;
    if (packet?.fixture === "pw-fence" || packet?.fixture === "pw-fenced") {
      event.stopImmediatePropagation();
      if (packet.fixture === "pw-fence") post({ fixture: "pw-fenced", id: packet.id });
      else fences.get(packet.id)?.resolve();
      return;
    }
    if (!event.isTrusted) {
      replayed.push(record(packet));
      return;
    }
    log.push(received(record(packet)));
    if (tap.pause?.(packet)) {
      event.stopImmediatePropagation();
      delayed.push(structuredClone(packet));
    } else {
      tap.damage?.(packet);
    }
  }, true);
  return tap;
}

// Обёртка охватывает лишь создание канала в реальном менеджере 0031.
export function captureChannel(start, options = {}) {
  const Native = globalThis.MessageChannel;
  let tap;
  globalThis.MessageChannel = class extends Native {
    constructor() {
      super();
      check(!tap, "один клиентский порт");
      tap = watchPort(this.port1, options);
    }
  };
  const pending = (async () => {
    try {
      return await start();
    } finally {
      globalThis.MessageChannel = Native;
    }
  })();
  return { pending, get tap() { return tap; } };
}

export function assertExchange(clientWire, ownerWire, request, result) {
  const answer = reply(request, result);
  exact(byId(clientWire, request), [
    sent(request), received(answer), applied(request, result), sent(ack(request)),
  ], "client");
  exact(byId(ownerWire, request), [
    received(request), sent(answer), received(ack(request)),
  ], "owner");
}

export async function exchange(env, client, request, expected) {
  const result = await client.request(request);
  exact(result, expected, request.op);
  await client.tap.fence();
  const ownerWire = await env.probe("Project", "client-wire", { requestId: request.requestId });
  assertExchange(client.tap.log, ownerWire, request, expected);
  return result;
}

// Проход через ту же память доказывает фактически работающий atomic.
export async function verifyMode(probe, role, mode) {
  const atomic = mode === "atomic";
  const cell = atomic ? new Int32Array(new SharedArrayBuffer(4)) : null;
  const measured = await probe(role, "mode", { cell });
  exact(measured, { isolated: atomic, shared: atomic }, "режим " + role);
  if (atomic) exact(Atomics.load(cell, 0), 1, "изменение общей ячейки " + role);
}

export function modeObservation(cell) {
  if (cell) Atomics.add(cell, 0, 1);
  return { isolated: crossOriginIsolated, shared: !!cell && cell.buffer instanceof SharedArrayBuffer };
}
