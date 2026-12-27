import { createChannel } from "../../../src/workers/index.js";
import { EVENT_OPS } from "./event-port-contract.mjs";
import { check } from "./observe.mjs";

const attempt = new URL(location.href).searchParams.get("attempt");
const parentOrigin = document.querySelector('meta[name="app-origin"]').content;
const guest = new Worker("./event-port-inert-worker.mjs", { type: "module" });
const state = {
  frameUrl: location.href, isolated: crossOriginIsolated, connects: [], guestJournal: [],
  requests: [], replies: [], acks: [], guestAlive: false, guestTerminated: false, closed: false,
  errors: [], messageErrors: 0, posted: 0, pageRequests: 0,
};
const pending = new Map();
let port;
let channel;
let hold;
let held;
let dropGuest;
const id = (v) => typeof v === "string" && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(v);
function stop() {
  if (state.closed) return;
  state.closed = true;
  channel?.close();
  guest.terminate();
  state.guestTerminated = true;
  state.guestAlive = false;
  held = undefined;
  for (const entry of pending.values()) entry.reject(new Error("закрытие"));
  pending.clear();
}

guest.addEventListener("error", (event) => {
  event.preventDefault();
  state.errors.push(event.message);
  parent.postMessage({ fixture: "guest-error", attempt }, parentOrigin);
  stop();
});
guest.addEventListener("message", ({ data }) => {
  if (data.fixture === "guest-ready") {
    state.guestAlive = true;
    state.guestWorkerUrl = data.url;
    state.guestIsolated = data.isolated;
    parent.postMessage({ fixture: "ready", attempt }, parentOrigin);
  } else if (data.fixture === "entered") {
    const { requestId, op, payload } = data;
    state.guestJournal.push({ requestId, op, payload });
  } else {
    const call = pending.get(data.requestId);
    check(call, "ответ без вызова");
    if (dropGuest === call.op) {
      state.dropped = data.requestId;
      return;
    }
    pending.delete(data.requestId);
    call.resolve(data.result);
  }
});

function permitted(value) {
  if (!value || typeof value !== "object") return true;
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return false;
  return Object.entries(value).every(([key, item]) =>
    !["token", "project", "drive", "executionProfile", "port"].includes(key) && permitted(item));
}

function operation(op) {
  return {
    type: "change",
    validate: permitted,
    handle(payload, { header }) {
      if (header.lane !== "event") return { ok: false, error: { code: "invalid-input", retryable: false } };
      const call = Promise.withResolvers();
      pending.set(header.requestId, { ...call, op });
      guest.postMessage({ requestId: header.requestId, op, payload });
      return call.promise;
    },
  };
}

function bind(end, { projectId, sessionId, epoch }) {
  port = end;
  port.addEventListener("message", ({ data, ports }) => {
    if (data.kind === "request") {
      state.requests.push({ op: data.op, requestId: data.requestId, ports: ports.length });
    }
    if (data.kind === "ack") state.acks.push(data);
    for (const item of ports) item.close();
  });
  port.addEventListener("close", stop);
  port.addEventListener("messageerror", () => state.messageErrors++);
  // Реальный транспорт 0001 проверяет Header, тип, Scope, epoch, повторы и Ack.
  const send = port.postMessage.bind(port);
  port.postMessage = function (packet, transfers) {
    if (packet.kind === "reply") {
      state.replies.push(packet);
      if (hold === packet.op) {
        held = packet;
        return;
      }
    }
    state.posted++;
    send(packet, transfers);
  };
  channel = createChannel({
    port, scope: { projectId, sessionId }, epoch,
    operations: Object.fromEntries(EVENT_OPS.map((op) => [op, operation(op)])),
  });
}

window.addEventListener("message", (event) => {
  const { data, ports, origin, source } = event;
  if (data.kind === "connect") {
    const reason = origin !== parentOrigin ? "origin" : source !== parent ? "source" :
      data.attempt !== attempt ? "attempt" : ports.length !== 1 ? "ports" :
        ![data.epoch, data.projectId, data.sessionId].every(id) ? "scope" :
          port || state.closed || !state.guestAlive ? "bound" : "connected";
    state.connects.push({ reason, origin, sourceParent: source === parent, epoch: data.epoch });
    if (reason !== "connected") {
      for (const end of ports) end.close();
      return;
    }
    bind(ports[0], data);
    const { projectId, sessionId, epoch } = data;
    source.postMessage({ fixture: "connect-ack", projectId, sessionId, epoch, attempt }, parentOrigin);
    return;
  }
  if (origin !== parentOrigin || source !== parent) return;
  if (data.kind === "request") {
    state.pageRequests++;
    return;
  }
  if (data.attempt !== attempt || !data.fixture) return;
  if (data.fixture === "foreign-connect") {
    const { port1, port2 } = new MessageChannel();
    window.postMessage(data.packet, location.origin, [port2]);
    port1.close();
  }
  if (data.fixture === "hold") hold = data.op;
  if (data.fixture === "pause") guest.postMessage({ fixture: "pause", op: data.op });
  if (data.fixture === "drop-guest") dropGuest = data.op;
  if (data.fixture === "crash") guest.postMessage({ fixture: "crash" });
  if (data.fixture === "release") {
    check(held, "ответ не удержан");
    hold = undefined;
    MessagePort.prototype.postMessage.call(port, held);
    held = undefined;
  }
  if (data.fixture === "inject") MessagePort.prototype.postMessage.call(port, data.packet);
  if (data.fixture === "dispose" || data.fixture === "revoke") stop();
  source.postMessage({ fixture: "inspection", id: data.id, attempt, state }, parentOrigin);
});
