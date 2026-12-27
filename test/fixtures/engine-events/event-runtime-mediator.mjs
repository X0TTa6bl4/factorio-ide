// CSP frame допускает один фиксированный JSON. У гостя по-прежнему connect-src 'none'.
import { createChannel } from "../../../src/workers/index.js";
const dataPath = null;
const setup = null;
const attempt = new URL(location.href).searchParams.get("attempt");
const origin = document.querySelector('meta[name="app-origin"]').content;
const url = new URL("/src/application/event-worker.js", location.href).href;
async function readPreparation() {
  if (!dataPath) return null;
  const expected = new URL(dataPath, location.origin);
  if (expected.origin !== location.origin || expected.pathname !== "/preparation/" + setup.labels.analysisId + ".json") {
    throw new Error("недопустимый адрес подготовки");
  }
  const response = await fetch(expected, {
    credentials: "omit", mode: "same-origin", redirect: "error", cache: "no-store",
  });
  if (response.status !== 200 || response.url !== expected.href ||
      !response.headers.get("content-type")?.startsWith("application/json")) {
    throw new Error("ответ поставщика " + response.status);
  }
  const data = await response.json();
  if (!data?.program || Object.entries(setup.labels).some(([key, value]) => data[key] !== value)) {
    throw new Error("не совпадают метки выдачи");
  }
  return data;
}

let supplied;
try {
  supplied = await readPreparation();
} catch (error) {
  parent.postMessage({ fixture: "preparation-error", attempt,
    source: dataPath, reason: error.message }, origin);
  throw error;
}
const guest = new Worker(url, { type: "module" });
const state = {
  guestWorkerUrl: url, guestAlive: false, guestTerminated: false, frameUrl: location.href,
  isolated: crossOriginIsolated, requests: [], entered: [], replies: [], acks: [],
  connects: [], errors: [], additionalPorts: 0, revoked: 0,
};
const pending = new Map();
let channel;
let port;
const report = (data) => parent.postMessage({ ...data, attempt }, origin);
function fail(reason) {
  state.errors.push(reason);
  report({ fixture: "guest-error", reason, source: url });
}
guest.onerror = (event) => {
  event.preventDefault();
  fail(event.message || "script load");
};
guest.onmessageerror = () => fail("messageerror");
function safe(value) {
  if (value == null || typeof value !== "object") return true;
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return false;
  return Object.entries(value).every(([key, item]) =>
    !["token", "project", "drive", "port", "executionProfile"].includes(key) && safe(item));
}

guest.onmessage = ({ data, ports }) => {
  if (ports.length || !safe(data)) return fail("недопустимые данные гостя");
  if (data?.kind === "ready" && data.url === url && data.isolated === crossOriginIsolated && !state.guestAlive) {
    state.guestAlive = true;
    report({ fixture: "ready", guestAlive: true });
    return;
  }
  const call = pending.get(data.requestId);
  if (!call || Object.keys(data).sort().join() !== "requestId,result") return fail("чужой ответ");
  pending.delete(data.requestId);
  // Ответ именно данного Worker устанавливает доставку. Вход в тело подтверждает отдельно V8.
  state.entered.push({ requestId: data.requestId, op: call.op });
  call.resolve(data.result);
};

function handle(payload, { header, operationId }) {
  if (header.lane !== "event" || !state.guestAlive || !safe(payload)) throw new Error("права");
  const call = Promise.withResolvers();
  pending.set(header.requestId, { ...call, op: header.op });
  guest.postMessage({ ...header, operationId, payload });
  return call.promise;
}

function bind(end, { projectId, sessionId, epoch }) {
  port = end;
  port.addEventListener("message", ({ data, ports }) => {
    state.additionalPorts += ports.length;
    for (const item of ports) item.close();
    if (data.kind === "request") {
      const { kind, payload, ...identity } = data;
      state.requests.push(identity);
      if (!safe(payload)) fail("состав запроса");
    }
    if (data.kind === "ack") state.acks.push(data);
  });
  const send = port.postMessage.bind(port);
  port.postMessage = (packet, transfers) => {
    if (packet.kind === "reply") {
      const { kind, result, ...identity } = packet;
      state.replies.push({ ...identity, ok: result.ok });
    }
    return send(packet, transfers);
  };
  const ops = ["prepare", "evaluate", "commit", "discard", "restore", "close"];
  channel = createChannel({ port, scope: { projectId, sessionId }, epoch,
    operations: Object.fromEntries(ops.map((op) => [op, { type: "change", validate: safe, handle }])) });
  const { labels, executionProfile, confirmed, provenance } = setup;
  guest.postMessage({
    kind: "connect", epoch, ...labels, executionProfile,
    isolation: confirmed ? { appOrigin: origin, mediatorOrigin: location.origin, attempt } : null,
    ...(supplied ? { trusted: supplied, source: provenance ? location.origin : null } : {}),
  });
}

function stop() {
  if (state.guestTerminated) return;
  channel?.close();
  port?.close();
  guest.terminate();
  state.guestTerminated = true;
  state.guestAlive = false;
  for (const call of pending.values()) call.reject(new Error("отзыв"));
  pending.clear();
}
window.addEventListener("message", ({ data, ports, origin: sender, source }) => {
  if (data?.kind === "connect") {
    const reason = sender !== origin ? "origin" : source !== parent ? "source" :
      data.attempt !== attempt ? "attempt" : ports.length !== 1 ? "ports" :
        port || !state.guestAlive ? "bound" :
          data.projectId !== setup.labels.projectId || data.sessionId !== setup.labels.sessionId ||
            !/^[a-f0-9-]{36}$/.test(data.epoch) ? "scope" : "connected";
    state.connects.push({ reason, sender, sourceParent: source === parent, count: ports.length,
      epoch: data.epoch, attempt: data.attempt });
    if (reason !== "connected") return ports.forEach((item) => item.close());
    bind(ports[0], data);
    const { projectId, sessionId, epoch } = data;
    report({ fixture: "connect-ack", projectId, sessionId, epoch });
    return;
  }
  if (sender !== origin || source !== parent || data.attempt !== attempt) return;
  if (data.fixture === "revoke") {
    state.revoked++;
    stop();
  }
  if (data.fixture === "dispose") stop();
  if (data.fixture) report({ fixture: "inspection", id: data.id, state });
});
