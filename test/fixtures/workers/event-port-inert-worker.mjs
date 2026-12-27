import { EVENT_OPS, evaluatePayload, nullPayload, preparePayload } from "./event-port-contract.mjs";
import { check } from "./observe.mjs";

// Только инертная проверка доставки. У гостя нет управляющего порта и общего состояния.
let paused;
self.onmessage = ({ data: packet }) => {
  if (packet.fixture === "crash") throw new Error("WE: потеря инертного Worker");
  if (packet.fixture === "pause") {
    paused = packet.op;
    return;
  }
  const { op, payload, requestId } = packet;
  self.postMessage({ fixture: "entered", requestId, op, payload });
  check(EVENT_OPS.includes(op), "операция " + op);
  if (op === "prepare") {
    check(payload.program.version === 1 && payload.seed === "7", "program и seed");
  }
  const result = op === "prepare" ? preparePayload() :
    op === "evaluate" ? evaluatePayload(payload.turn) : nullPayload();
  if (paused !== op) self.postMessage({ requestId, result });
};
self.postMessage({ fixture: "guest-ready", url: location.href, isolated: crossOriginIsolated });
