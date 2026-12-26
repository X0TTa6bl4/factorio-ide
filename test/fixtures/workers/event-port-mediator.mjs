import { check, on, wait } from "./observe.mjs";

const params = new URLSearchParams(location.search);
const parentOrigin = params.get("parent");
check(parentOrigin, "ожидается parent origin");

let guest;
let guestPort;
let boundEpoch;
let boundProjectId;
let boundSessionId;
let evaluateDelayMs = 0;
let guestWorkerUrl = "";
let lastGuestJournal = [];
let guestTerminatedFlag = false;
const connectLog = [];
const forbiddenOps = new Set(["step", "open", "fetch"]);
const forbiddenFields = new Set(["token", "project", "drive", "executionProfile", "port"]);

const HEADER_KEYS = [
  "projectId", "sessionId", "protocol", "epoch", "requestId", "seq", "lane", "generation", "op",
];
const EVENT_OPS = ["prepare", "evaluate", "commit", "discard", "restore", "close"];
const CHANGE_OPS = new Set(EVENT_OPS);
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nonEmptyId = (text) => typeof text === "string" && text.length > 0;

let clientPort;

let booted = false;

function spawnGuest() {
  guestWorkerUrl = new URL("./event-port-inert-worker.mjs", import.meta.url).href;
  guest = new Worker("./event-port-inert-worker.mjs", { type: "module" });
  guestTerminatedFlag = false;
  const { port1, port2 } = new MessageChannel();
  guestPort = port1;
  guestPort.start();
  guest.postMessage({ fixture: "port" }, [port2]);
  return wait(new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("гость не готов")), 10000);
    on.call(guest, "message", (event) => {
      if (event.data?.fixture === "guest-ready") {
        clearTimeout(timer);
        resolve(event.data);
      }
    });
    on.call(guest, "error", (event) => {
      event.preventDefault();
      clearTimeout(timer);
      reject(new Error(event.message));
    });
  }), "guest-ready");
}

function transportHeader(packet) {
  return {
    protocol: 1,
    projectId: packet.projectId,
    sessionId: packet.sessionId,
    epoch: packet.epoch,
    requestId: packet.requestId,
    seq: packet.seq,
    lane: packet.lane,
    generation: packet.generation,
    op: packet.op,
  };
}

function wireReply(request, result) {
  return { kind: "reply", ...transportHeader(request), result };
}

function reject(packet, code) {
  if (packet?.kind === "request") {
    return wireReply(packet, { ok: false, error: { code, retryable: false } });
  }
  return { kind: "reply", protocol: 1, op: packet?.op ?? "unknown", result: { ok: false, error: { code, retryable: false } } };
}

function validHeader(packet) {
  if (!packet || packet.kind !== "request") return false;
  if (!HEADER_KEYS.every((key) => Object.hasOwn(packet, key))) return false;
  if (packet.protocol !== 1 || !nonEmptyId(packet.lane) || !nonEmptyId(packet.op) ||
      !uuidRe.test(packet.epoch) || !uuidRe.test(packet.projectId) ||
      !uuidRe.test(packet.sessionId) || !uuidRe.test(packet.requestId) ||
      !Number.isInteger(packet.generation) || packet.generation < 0 ||
      !Number.isInteger(packet.seq) || packet.seq < 1) {
    return false;
  }
  if (packet.lane !== "event" || !EVENT_OPS.includes(packet.op)) return false;
  if (!Object.hasOwn(packet, "operationId") || !uuidRe.test(packet.operationId)) return false;
  return true;
}

function channelRights(packet) {
  return packet.epoch === boundEpoch && packet.projectId === boundProjectId &&
    packet.sessionId === boundSessionId;
}

function scanPayload(value) {
  if (value === null || value === undefined || typeof value !== "object") return;
  if (value instanceof SharedArrayBuffer) throw new Error("sab");
  if (ArrayBuffer.isView(value) && value.buffer instanceof SharedArrayBuffer) throw new Error("sab-view");
  if (Array.isArray(value)) {
    for (const item of value) scanPayload(item);
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    if (forbiddenFields.has(key)) throw new Error("field " + key);
    scanPayload(item);
  }
}

async function readGuestJournal() {
  if (!guest || !guestPort) return lastGuestJournal.slice();
  const journal = await wait(new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("нет journal")), 5000);
    function once(event) {
      if (event.data?.fixture !== "journal") return;
      guestPort.removeEventListener("message", once);
      clearTimeout(timer);
      resolve(event.data.journal);
    }
    guestPort.addEventListener("message", once);
    guestPort.postMessage({ fixture: "journal" });
  }), "journal");
  lastGuestJournal = journal.slice();
  return lastGuestJournal;
}

function forwardToGuest(packet) {
  return wait(new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("нет ответа гостя")), 15000);
    function onReply(event) {
      const data = event.data;
      if (data?.fixture) return;
      guestPort.removeEventListener("message", onReply);
      clearTimeout(timer);
      resolve(data);
    }
    guestPort.addEventListener("message", onReply);
    guestPort.postMessage(packet);
  }), "guest-reply");
}

async function handleRequest(packet) {
  if (!validHeader(packet)) return reject(packet, "invalid-input");
  if (!channelRights(packet)) return reject(packet, "stale");
  if (forbiddenOps.has(packet.op)) return reject(packet, "invalid-input");
  try {
    scanPayload(packet.payload);
  } catch {
    return reject(packet, "invalid-input");
  }
  if (!EVENT_OPS.includes(packet.op)) return reject(packet, "invalid-input");
  let reply = await forwardToGuest(packet);
  if (reply?.kind === "reply" && packet?.kind === "request") {
    reply = wireReply(packet, reply.result);
  }
  if (guest) {
    try { lastGuestJournal = await readGuestJournal(); } catch { /* гость мог завершиться */ }
  }
  if (packet.op === "close" && reply?.result?.ok !== false) {
    guest?.terminate();
    guest = null;
    guestPort = null;
    guestTerminatedFlag = true;
  }
  return reply;
}

function bindPort(port) {
  clientPort = port;
  port.start();
  port.addEventListener("message", async (portEvent) => {
    const packet = portEvent.data;
    if (!packet || packet.fixture) return;
    let reply;
    try {
      reply = await handleRequest(packet);
    } catch {
      reply = reject(packet, "invalid-input");
    }
    port.postMessage(reply);
  });
}

function sendDiag(event) {
  const guestJournal = guest ? lastGuestJournal : lastGuestJournal.slice();
  if (guest) {
    readGuestJournal().then((journal) => {
      event.source.postMessage({
        fixture: "diag",
        connectLog: connectLog.slice(),
        guestJournal: journal,
        guestWorkerUrl,
        guestAlive: Boolean(guest),
        guestTerminated: guest == null && guestTerminatedFlag,
        evaluateDelayMs,
        isolated: crossOriginIsolated,
      }, parentOrigin);
    }).catch(() => {
      event.source.postMessage({
        fixture: "diag",
        connectLog: connectLog.slice(),
        guestJournal: lastGuestJournal.slice(),
        guestWorkerUrl,
        guestAlive: false,
        guestTerminated: guestTerminatedFlag,
        evaluateDelayMs,
        isolated: crossOriginIsolated,
      }, parentOrigin);
    });
    return;
  }
  event.source.postMessage({
    fixture: "diag",
    connectLog: connectLog.slice(),
    guestJournal: guestJournal,
    guestWorkerUrl,
    guestAlive: false,
    guestTerminated: guestTerminatedFlag,
    evaluateDelayMs,
    isolated: crossOriginIsolated,
  }, parentOrigin);
}

window.addEventListener("message", (event) => {
  if (event.data?.fixture === "ping") {
    if (event.origin !== parentOrigin) return;
    event.source.postMessage({ fixture: "mediator-ready", booted, guestAlive: Boolean(guest) }, parentOrigin);
    return;
  }
  if (event.data?.fixture === "diag") {
    if (event.origin !== parentOrigin) return;
    sendDiag(event);
    return;
  }
  if (event.data?.fixture === "inject-reply") {
    if (event.origin !== parentOrigin) return;
    let packet = event.data.packet;
    if (packet?.kind === "reply" && packet.protocol === 1) {
      const { operationId, ...rest } = packet;
      packet = rest;
    }
    if (clientPort && packet) clientPort.postMessage(packet);
    event.source.postMessage({ fixture: "inject-reply-ack" }, parentOrigin);
    return;
  }
  if (event.data?.fixture === "configure-guest") {
    if (event.origin !== parentOrigin) return;
    evaluateDelayMs = event.data.evaluateDelayMs ?? 0;
    guestPort?.postMessage({ fixture: "configure", evaluateDelayMs });
    event.source.postMessage({ fixture: "configure-ack" }, parentOrigin);
    return;
  }
  if (event.data?.fixture === "terminate-guest") {
    if (event.origin !== parentOrigin) return;
    guest?.terminate();
    guest = null;
    guestPort = null;
    guestTerminatedFlag = true;
    event.source.postMessage({ fixture: "terminate-ack" }, parentOrigin);
    return;
  }
  const data = event.data;
  if (data?.kind !== "connect") return;
  if (event.origin !== parentOrigin || event.source !== window.parent) {
    connectLog.push({ fixture: "reject-connect", origin: event.origin, sourceParent: false });
    return;
  }
  if (event.ports?.length !== 1) {
    connectLog.push({ fixture: "reject-ports", count: event.ports?.length ?? 0 });
    return;
  }
  if (!uuidRe.test(data.epoch) || !uuidRe.test(data.projectId) || !uuidRe.test(data.sessionId)) {
    connectLog.push({ fixture: "reject-scope" });
    return;
  }
  boundEpoch = data.epoch;
  boundProjectId = data.projectId;
  boundSessionId = data.sessionId;
  bindPort(event.ports[0]);
  connectLog.push({ fixture: "connected", epoch: boundEpoch });
  event.source.postMessage({ fixture: "connect-ack", epoch: boundEpoch }, parentOrigin);
});

export async function boot() {
  await spawnGuest();
  booted = true;
}

boot();