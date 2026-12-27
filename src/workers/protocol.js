import { advance, createLanes, interrupt, workControl } from "./cancellation.js";

// WRK-005. У запроса и его решения один Header назначения.
const headerKeys = [
  "projectId", "sessionId", "protocol", "epoch", "requestId", "seq", "lane", "generation", "op",
];
const uuid = (text) => typeof text === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text);
const id = (text) => typeof text === "string" && text.length > 0;
const nat = (value) => Number.isSafeInteger(value) && value >= 0;
const fault = (code) => ({ ok: false, error: { code, retryable: false } });
const unconfirmedChange = "unconfirmed-change";

// Только транспорт сообщает, что до нового изменения не дошли из-за ожидания Ack.
function waitingForAck(result) {
  return !result.ok && result.error.code === "busy" && result.error.detail === unconfirmedChange;
}

function record(value) {
  if (!value || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return (proto === Object.prototype || proto === null) &&
    Reflect.ownKeys(value).every((key) => {
      const item = Object.getOwnPropertyDescriptor(value, key);
      return typeof key === "string" && item.enumerable && Object.hasOwn(item, "value");
    });
}

function shape(value, required, optional = []) {
  return record(value) && required.every((key) => Object.hasOwn(value, key)) &&
    Object.keys(value).every((key) => required.includes(key) || optional.includes(key));
}

function getHeader(packet) {
  if (!record(packet) || !headerKeys.every((key) => Object.hasOwn(packet, key)) ||
      packet.protocol !== 1 || !uuid(packet.projectId) || !uuid(packet.sessionId) ||
      !uuid(packet.epoch) || !uuid(packet.requestId) || !id(packet.lane) || !id(packet.op) ||
      !nat(packet.generation) || !nat(packet.seq) || !packet.seq) return null;
  return Object.fromEntries(headerKeys.map((key) => [key, packet[key]]));
}

function sameHeader(left, right) {
  return headerKeys.every((key) => left[key] === right[key]);
}

// null обозначает целое поле JSON, ключ arrayElement — элемент массива в DTO.
const arrayElement = Symbol("arrayElement");
const eventState = { fields: null };
const messages = { [arrayElement]: { data: null } };
const states = { [arrayElement]: eventState };
const eventInputJson = {
  evaluate: { inputs: { inbox: messages } },
  restore: { states, inbox: messages },
};
const eventOutputJson = {
  prepare: states,
  evaluate: { changes: { [arrayElement]: { state: eventState, messages } } },
};

function jsonFields(header, reply) {
  if (reply && header?.op === "getDeviceState") return eventState;
  if (header?.lane !== "event") return undefined;
  const fields = reply ? eventOutputJson : eventInputJson;
  return Object.hasOwn(fields, header.op) ? fields[header.op] : undefined;
}

function data(value, header, buffers, json, ancestors = new Set()) {
  // Внутри поля JSON даже полное совпадение формы со Scope или Header
  // остаётся предметными данными. Проверка структуры действует на весь объём.
  if (json === null) {
    header = null;
    buffers = null;
  }
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value !== "object") return Number.isFinite(value);
  if (buffers && value instanceof ArrayBuffer) {
    if (value.detached) return false;
    buffers.add(value);
    return true;
  }
  if (ancestors.has(value)) return false;
  const array = Array.isArray(value);
  if (!array && !record(value)) return false;
  if (array && (Object.keys(value).length !== value.length ||
      Reflect.ownKeys(value).length !== value.length + 1)) return false;
  if (header && !array) {
    for (const key of headerKeys) {
      if (key === "op" && !Object.hasOwn(value, "requestId")) continue;
      if (Object.hasOwn(value, key) && value[key] !== header[key]) return false;
    }
  }
  ancestors.add(value);
  const valid = Object.keys(value).every((key, index) => {
    if (array && (key !== String(index) || !Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), "value"))) {
      return false;
    }
    const field = array ? arrayElement : key;
    const nested = json && Object.hasOwn(json, field) ? json[field] : undefined;
    return data(value[key], header, buffers, nested, ancestors);
  });
  ancestors.delete(value);
  return valid;
}

function sameData(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (a instanceof ArrayBuffer || b instanceof ArrayBuffer) {
    if (!(a instanceof ArrayBuffer && b instanceof ArrayBuffer) || a.byteLength !== b.byteLength) return false;
    const other = new Uint8Array(b);
    return new Uint8Array(a).every((byte, index) => byte === other[index]);
  }
  const keys = Object.keys(a);
  return Array.isArray(a) === Array.isArray(b) && keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && sameData(a[key], b[key]));
}

function source(value) {
  return shape(value, ["sectionId", "kind", "documentRevision", "from", "to"]) &&
    id(value.sectionId) && ["configuration", "events"].includes(value.kind) &&
    nat(value.documentRevision) && nat(value.from) && nat(value.to) && value.from <= value.to;
}

function validResult(result, header, buffers) {
  if (!record(result)) return false;
  if (result.ok === true) {
    return shape(result, ["ok", "value"]) && data(result.value, header, buffers, jsonFields(header, true));
  }
  if (result.ok !== false || !shape(result, ["ok", "error"])) return false;
  const { error } = result;
  return shape(error, ["code", "retryable"], ["path", "source", "deviceId", "tick", "detail"]) &&
    id(error.code) && typeof error.retryable === "boolean" &&
    (!Object.hasOwn(error, "path") || typeof error.path === "string") &&
    (!Object.hasOwn(error, "detail") || typeof error.detail === "string") &&
    (!Object.hasOwn(error, "deviceId") || id(error.deviceId)) &&
    (!Object.hasOwn(error, "tick") || nat(error.tick)) &&
    (!Object.hasOwn(error, "source") || source(error.source));
}

const usedPorts = new WeakSet();
const stepTrackers = new WeakMap();

/** @internal Подтверждение фазы на служебной связи с ролью Simulation. */
export function updateStepPhase(channel, header, operationId, phase) {
  return stepTrackers.get(channel)?.(header, operationId, phase) ?? false;
}

export async function bootstrap(port, envelope, signal) {
  if (usedPorts.has(port) || !record(envelope)) return fault("invalid-input");
  if (Object.hasOwn(envelope, "protocol") && envelope.protocol !== 1) return fault("unsupported-version");
  if (!shape(envelope, ["protocol", "requestId", "op", "payload"]) || !uuid(envelope.requestId) ||
      !["open", "create", "decode"].includes(envelope.op) || !data(envelope.payload)) {
    return fault("invalid-input");
  }
  usedPorts.add(port);
  if (signal?.aborted) {
    port.close();
    return fault("cancelled");
  }
  const { requestId } = envelope;
  return new Promise((resolve) => {
    function finish(result) {
      signal?.removeEventListener("abort", cancel);
      port.removeEventListener("message", receive);
      port.removeEventListener("messageerror", lost);
      port.removeEventListener("close", lost);
      port.close();
      resolve(result);
    }
    const lost = () => finish(fault("worker-lost"));
    const cancel = () => finish(fault("cancelled"));
    function receive(event) {
      const packet = event.data;
      if (packet?.requestId !== requestId) return;
      if (!shape(packet, ["protocol", "requestId", "result"]) || event.ports.length) {
        return finish(fault("invalid-input"));
      }
      if (packet.protocol !== 1) return finish(fault("unsupported-version"));
      finish(validResult(packet.result) ? packet.result : fault("invalid-input"));
    }
    port.addEventListener("message", receive);
    port.addEventListener("messageerror", lost);
    port.addEventListener("close", lost);
    signal?.addEventListener("abort", cancel);
    port.start();
    try {
      port.postMessage(envelope);
    } catch {
      lost();
    }
  });
}

function inspectRequest(packet, header, operations) {
  if (!shape(packet, [...headerKeys, "kind", "payload"], ["operationId"]) ||
      packet.kind !== "request" || !Object.hasOwn(operations, header.op)) return null;
  const operation = operations[header.op];
  if (!["change", "read"].includes(operation?.type)) return null;
  const change = operation.type === "change";
  if (change && operation.replaceable) return null;
  if ((change || Object.hasOwn(packet, "operationId")) && !uuid(packet.operationId)) return null;
  const buffers = operation.binary === true ? new Set() : null;
  try {
    if (!data(packet.payload, header, buffers, jsonFields(header, false)) ||
        !operation.validate(packet.payload)) return null;
  } catch {
    return null;
  }
  return { operation, change, transfer: buffers ? [...buffers] : [] };
}

function sender(post, operations, matches, apply, lanes) {
  const pending = new Map();
  let writing;
  let confirmed;
  let lost;

  function disconnect(reason = "worker-lost") {
    lost = reason;
    for (const lane of lanes.values()) {
      if (lane.active && !lane.active.cancelled) lane.set?.(1);
      lane.active = lane.waiting = null;
    }
    lanes.clear();
    for (const item of pending.values()) {
      let code = reason;
      if (item === writing) {
        const interrupted = item.phase === "working" && (reason === "not-ready" || reason === "worker-lost");
        code = interrupted ? "worker-lost" : "outcome-unknown";
      }
      item.resolve(fault(code));
    }
    pending.clear();
    writing = confirmed = undefined;
  }

  function drop(item) {
    pending.delete(item.header.requestId);
    item.resolve(fault("cancelled"));
  }

  async function request(packet) {
    if (lost) return fault(lost);
    if (record(packet) && Object.hasOwn(packet, "protocol") && packet.protocol !== 1) {
      return fault("unsupported-version");
    }
    const header = getHeader(packet);
    if (!header) return fault("invalid-input");
    if (!matches(header)) return fault("stale");
    const spec = inspectRequest(packet, header, operations);
    if (!spec || typeof apply !== "function") return fault("invalid-input");

    const active = pending.get(header.requestId);
    if (active) return sameData(packet, active.input) ? active.promise : fault("invalid-input");
    const lane = spec.operation.replaceable ? lanes.get(header.lane) : null;
    if (spec.operation.replaceable && !lane) return fault("invalid-input");
    if (lane && header.generation <= lane.generation) return fault("stale");
    if (spec.change && writing) {
      return fault(writing.input.operationId === packet.operationId ? "invalid-input" : "busy");
    }

    let input;
    let delivery;
    try {
      input = structuredClone(packet);
      // До изменения очереди канал принимает владение буферами. Если transfer
      // невозможен, прежнее ожидание и счётчик поколения останутся прежними.
      delivery = spec.transfer.length ?
        structuredClone({ packet, transfer: spec.transfer }, { transfer: spec.transfer }) :
        { packet: input, transfer: [] };
    } catch {
      return fault("invalid-input");
    }
    const { promise, resolve } = Promise.withResolvers();
    const item = { header, promise, resolve, input, lane, applying: false };
    pending.set(header.requestId, item);
    if (spec.change) writing = item;
    if (lane) {
      lane.generation = header.generation;
      if (lane.active) {
        if (lane.waiting) drop(lane.waiting);
        item.deliver = () => post(delivery.packet, delivery.transfer);
        lane.waiting = item;
        interrupt(lane.active, post, drop);
        return promise;
      }
      lane.active = item;
    }
    post(delivery.packet, delivery.transfer);
    return promise;
  }

  async function accept(header, result) {
    const item = pending.get(header.requestId);
    if (item?.lane && item.lane.active !== item) return;
    const match = item ?? confirmed;
    if (!match || match.applying || !sameHeader(match.header, header)) return;
    const buffers = operations[header.op].binary === true ? new Set() : null;
    if (!validResult(result, header, buffers)) return;
    if (!item) {
      if (sameData(match.result, result)) {
        post({ ...header, kind: "ack" });
      }
      return;
    }
    if (item.lane && item.cancelled) {
      drop(item);
      advance(item);
      return;
    }
    item.applying = true;
    try {
      const decision = item === writing ? structuredClone(result) : null;
      await apply(result, { ...header });
      if (lost) return;
      if (item === writing) {
        if (!waitingForAck(decision)) confirmed = { header, result: decision };
        writing = undefined;
      }
      post({ ...header, kind: "ack" });
      if (lost) return;
      pending.delete(header.requestId);
      item.resolve(result);
      advance(item);
    } catch {
      disconnect();
    }
  }

  function cancel(lane, generation) {
    for (const item of pending.values()) {
      const { header } = item;
      if (header.lane === lane && header.generation === generation && (item !== writing || header.op === "step")) {
        interrupt(item, post, drop);
      }
    }
  }

  function trackStep(header, operationId, phase) {
    if (!writing || header?.op !== "step" || !sameHeader(writing.header, header) ||
        writing.input.operationId !== operationId) return false;
    if (phase === "decision" || writing.phase === undefined) writing.phase = phase;
    return true;
  }
  return { request, accept, cancel, disconnect, trackStep };
}

function receiver(post, operations, matches, replaceable) {
  const lanes = new Map();
  const running = new Map();
  let change;
  let gap = false;
  let lost = false;

  function reply(header, result, transfer = []) {
    if (!lost) post({ ...header, kind: "reply", result }, transfer);
  }

  async function receive(packet, header, hasPorts) {
    function reject(code) {
      // У двух запросов с одинаковым Header один адрес ответа. Ранний отказ
      // завершил бы исходное изменение вместо решения владельца.
      if (code === "invalid-input" && change && sameHeader(change.header, header)) {
        change.conflict = true;
        return;
      }
      reply(header, fault(code));
    }
    if (!matches(header)) return reject("stale");
    const spec = !hasPorts && inspectRequest(packet, header, operations);
    if (!spec || typeof spec.operation.handle !== "function") return reject("invalid-input");
    const lane = spec.operation.replaceable ? replaceable.get(header.lane) : null;
    if (spec.operation.replaceable && !lane) return reject("invalid-input");

    const active = running.get(header.requestId);
    if (active) {
      if (!sameData(active.input, packet)) return reject("invalid-input");
      if (active.result) reply(header, active.result);
      return;
    }
    if (spec.change && change) {
      if (packet.operationId === change.input.operationId) return reject("invalid-input");
      return reply(header, {
        ok: false, error: { code: "busy", retryable: false, detail: unconfirmedChange },
      });
    }
    if (spec.change && gap) return reject("gap");

    const previous = lanes.get(header.lane);
    const last = previous?.seq ?? 0;
    if (header.seq <= last || (lane && previous && header.generation <= previous.generation)) {
      return reject("stale");
    }
    const distance = header.seq - last;
    if (distance > 1 && (spec.change || !previous || header.generation - previous.generation < distance)) {
      if (spec.change) gap = true;
      return reject("gap");
    }

    const controller = new AbortController();
    const control = lane && workControl(lane, controller.signal);
    const cancellable = spec.operation.cancellable === true;
    const item = { header, controller, cancellable, input: structuredClone(packet) };
    if (spec.change) change = item;
    lanes.set(header.lane, header);
    running.set(header.requestId, item);

    const buffers = spec.operation.binary === true ? new Set() : null;
    let result;
    try {
      result = control?.cancelled() ? fault("cancelled") : await spec.operation.handle(packet.payload, {
        signal: controller.signal, header: { ...header }, operationId: packet.operationId,
        ...control,
      });
      if (!validResult(result, header, buffers) || waitingForAck(result)) {
        result = fault("invalid-input");
        buffers?.clear();
      }
    } catch {
      result = fault(spec.change ? "outcome-unknown" : "worker-lost");
    }
    if (lost) return;
    if (spec.change) item.result = structuredClone(result);
    else running.delete(header.requestId);
    if (control?.cancelled()) return reject("cancelled");
    reply(header, result, buffers ? [...buffers] : []);
  }

  function control(header, kind) {
    const item = running.get(header.requestId);
    if (!item || !sameHeader(item.header, header)) return;
    if (kind === "cancel" && (item !== change || item.cancellable)) item.controller.abort();
    if (kind === "ack" && item === change && item.result) {
      running.delete(header.requestId);
      change = undefined;
      if (item.conflict) reply(header, fault("invalid-input"));
    }
  }

  function disconnect() {
    lost = true;
    for (const item of running.values()) {
      if (item !== change) item.controller.abort();
    }
    running.clear();
    lanes.clear();
    change = undefined;
  }
  return { receive, control, disconnect };
}

export function createChannel({ port, scope, epoch, operations, apply, onTransportError, cancellation }) {
  const { projectId, sessionId } = scope;
  const matches = (header) => header.epoch === epoch && header.projectId === projectId &&
    header.sessionId === sessionId;
  const lanes = createLanes(cancellation);
  const outgoing = sender(post, operations, matches, apply, lanes);
  const incoming = receiver(post, operations, matches, lanes);
  let closed = false;

  function post(packet, transfer = []) {
    if (closed) return;
    try {
      port.postMessage(packet, transfer);
    } catch {
      transmissionFailed();
    }
  }

  // Доменный Fault в корректном Reply не означает сбой доставки.
  function transmissionFailed() {
    if (closed) return;
    close("worker-lost");
    onTransportError?.();
  }

  function message(event) {
    const packet = event.data;
    const header = getHeader(packet);
    if (!header) return;
    if (packet.kind === "request") {
      incoming.receive(packet, header, event.ports.length > 0);
    } else if (event.ports.length === 0 && matches(header)) {
      if (packet.kind === "reply" && shape(packet, [...headerKeys, "kind", "result"])) {
        outgoing.accept(header, packet.result);
      } else if ((packet.kind === "ack" || packet.kind === "cancel") &&
          shape(packet, [...headerKeys, "kind"])) {
        incoming.control(header, packet.kind);
      }
    }
  }

  function close(reason = "stale") {
    if (closed) {
      // Владелец потерянной роли закрывает доступ и после обрыва самого порта.
      if (reason === "not-ready") outgoing.disconnect(reason);
      return;
    }
    closed = true;
    port.removeEventListener("message", message);
    port.removeEventListener("messageerror", transmissionFailed);
    port.removeEventListener("close", disconnect);
    incoming.disconnect();
    outgoing.disconnect(reason);
    port.close();
  }
  const disconnect = () => close("worker-lost");
  port.addEventListener("message", message);
  port.addEventListener("messageerror", transmissionFailed);
  port.addEventListener("close", disconnect);
  port.start();
  const channel = { request: outgoing.request, cancel: outgoing.cancel, close };
  stepTrackers.set(channel, outgoing.trackStep);
  return channel;
}
