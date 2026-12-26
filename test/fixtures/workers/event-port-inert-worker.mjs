import { check } from "./observe.mjs";
import {
  EMPTY_PROGRAM,
  EVENT_OPS,
  evaluatePayload,
  nullPayload,
  preparePayload,
} from "./event-port-contract.mjs";

const journal = [];
let evaluateDelayMs = 0;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function record(op, payload) {
  journal.push({ op, payload: structuredClone(payload) });
}

function guestOp(packet) {
  return packet?.op ?? packet?.payload?.op;
}

function guestPayload(packet) {
  return packet?.payload ?? packet;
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

function handle(packet) {
  const op = guestOp(packet);
  const payload = guestPayload(packet);
  check(EVENT_OPS.includes(op), "неизвестная операция гостя " + op);
  record(op, payload);
  if (op === "prepare") {
    check(payload?.program?.version === 1 && Array.isArray(payload.program.modules) &&
      Array.isArray(payload.program.entries), "program");
    check(payload?.seed === "7", "seed");
    return preparePayload();
  }
  if (op === "evaluate") {
    check(payload?.turn && payload?.inputs, "evaluate");
    return evaluatePayload(payload.turn);
  }
  if (op === "commit" || op === "discard" || op === "restore" || op === "close") {
    return nullPayload();
  }
  throw new Error("inert: " + op);
}

function replyFor(packet, result) {
  return { kind: "reply", ...transportHeader(packet), result };
}

let dataPort;

async function onData({ data }) {
  if (data?.fixture === "journal") {
    dataPort.postMessage({ fixture: "journal", journal: journal.slice() });
    return;
  }
  if (data?.fixture === "configure") {
    evaluateDelayMs = data.evaluateDelayMs ?? 0;
    return;
  }
  if (data?.kind !== "request" && !data?.op) return;
  if (guestOp(data) === "evaluate" && evaluateDelayMs > 0) await wait(evaluateDelayMs);
  const result = handle(data);
  dataPort.postMessage(replyFor(data, result));
}

function attachPort(port) {
  dataPort = port;
  dataPort.addEventListener("message", (event) => { onData(event).catch(() => {}); });
  dataPort.start();
  self.postMessage({ fixture: "guest-ready", program: EMPTY_PROGRAM });
}

self.addEventListener("message", (event) => {
  if (event.data?.fixture === "port" && event.ports?.length === 1) {
    attachPort(event.ports[0]);
    return;
  }
  if (event.data?.fixture === "journal" && dataPort) {
    dataPort.postMessage({ fixture: "journal" });
  }
});