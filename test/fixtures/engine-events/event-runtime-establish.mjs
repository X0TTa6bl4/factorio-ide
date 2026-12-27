import { check, wait } from "../workers/observe.mjs";
import { same, uuid } from "../workers/event-port-stand.mjs";

const MEDIATOR_HTML = "/test/fixtures/engine-events/event-runtime-mediator.html";

export async function openRuntimeFrame(origin, attempt, failed) {
  const frame = document.createElement("iframe");
  frame.src = origin + MEDIATOR_HTML + "?attempt=" + attempt;
  const acks = [];
  function record(event) {
    if (event.source === frame.contentWindow && event.origin === origin &&
        event.data?.fixture === "guest-error" && event.data.attempt === attempt) failed?.();
    if (event.data?.fixture === "connect-ack" && event.source === frame.contentWindow) acks.push(event.data);
  }
  window.addEventListener("message", record);
  async function response(fixture, send, id) {
    const { promise, resolve, reject } = Promise.withResolvers();
    function receive(event) {
      if (event.source !== frame.contentWindow || event.origin !== origin || event.ports.length !== 0) return;
      if (event.data?.attempt !== attempt) return;
      if (fixture === "ready" && id === undefined) {
        if (["guest-error", "preparation-error"].includes(event.data?.fixture)) {
          const detail = [event.data.reason, event.data.source].filter(Boolean).join(" — ");
          reject(new Error("RUNTIME_STAND_BROKEN:" + event.data.fixture + (detail ? " — " + detail : "")));
          return;
        }
        if (event.data?.fixture === "ready") resolve(event.data);
        return;
      }
      if (event.data?.fixture === fixture && event.data.id === id) resolve(event.data);
    }
    window.addEventListener("message", receive);
    try {
      send();
      return await wait(promise, fixture);
    } finally {
      window.removeEventListener("message", receive);
    }
  }
  let ready;
  try {
    ready = await response("ready", () => document.body.appendChild(frame));
  } catch (error) {
    window.removeEventListener("message", record);
    frame.remove();
    throw error;
  }
  if (!ready.guestAlive) throw new Error("RUNTIME_STAND_BROKEN:ready-without-guest");
  if (!ready.attempt) throw new Error("RUNTIME_STAND_BROKEN:ready");

  function post(data, ports = []) {
    frame.contentWindow.postMessage(data, origin, ports);
  }
  async function inspect(fixture = "diag", fields = {}) {
    const id = uuid();
    return (await response("inspection", () => post({ fixture, attempt, id, ...fields }), id)).state;
  }
  async function connect({ epoch, scope }, ports) {
    check(ports.length === 1, "единственный порт SimulationWorker");
    const ack = await response("connect-ack", () =>
      post({ kind: "connect", attempt, epoch, ...scope }, ports));
    same(ack, { fixture: "connect-ack", attempt, epoch, ...scope }, "подтверждение frame");
    return ack;
  }
  async function dispose() {
    try { await inspect("dispose"); } finally {
      window.removeEventListener("message", record);
      frame.remove();
    }
  }
  return { frame, inspect, connect, dispose, post, acks };
}