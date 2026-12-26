import { check, until, wait } from "./observe.mjs";

export async function waitMediatorReady(frame, mediatorOrigin, deadlineMs = 10000) {
  const deadline = Date.now() + deadlineMs;
  let lastError = new Error("посредник не готов");
  while (Date.now() < deadline) {
    try {
      return await wait(new Promise((resolve, reject) => {
        const waitMs = Math.min(250, deadline - Date.now());
        const timer = setTimeout(() => reject(new Error("ping-timeout")), waitMs);
        function onReady(event) {
          if (event.origin !== mediatorOrigin || event.data?.fixture !== "mediator-ready") return;
          if (!event.data.booted) return;
          window.removeEventListener("message", onReady);
          clearTimeout(timer);
          resolve(event.data);
        }
        window.addEventListener("message", onReady);
        frame.contentWindow.postMessage({ fixture: "ping" }, mediatorOrigin);
      }), "mediator-ready");
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
  throw lastError;
}

/** Установка iframe и порта (стенд). */
export async function establishConnect(mediatorOrigin, appOrigin, options = {}) {
  const frame = document.createElement("iframe");
  const url = mediatorOrigin + "/test/fixtures/workers/event-port-mediator.html?parent=" +
    encodeURIComponent(appOrigin ?? location.origin);
  frame.src = url;
  document.body.appendChild(frame);
  await until(() => frame.contentWindow, "frame");
  await waitMediatorReady(frame, mediatorOrigin);
  const epoch = options.epoch ?? crypto.randomUUID();
  const projectId = options.projectId ?? crypto.randomUUID();
  const sessionId = options.sessionId ?? crypto.randomUUID();
  const { port1, port2 } = new MessageChannel();
  port1.start();
  const target = options.targetOrigin ?? mediatorOrigin;
  const source = options.source ?? frame.contentWindow;
  const ack = await wait(new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("нет connect-ack")), 10000);
    function onAck(event) {
      if (event.origin !== mediatorOrigin || event.data?.fixture !== "connect-ack") return;
      window.removeEventListener("message", onAck);
      clearTimeout(timer);
      resolve(event.data);
    }
    window.addEventListener("message", onAck);
    try {
      source.postMessage({ kind: "connect", epoch, projectId, sessionId }, target, [port2]);
    } catch (error) {
      clearTimeout(timer);
      window.removeEventListener("message", onAck);
      reject(error);
    }
  }), "connect");
  if (options.expectAck !== false) {
    check(ack.epoch === epoch, "epoch connect");
  }
  return {
    frame, epoch, projectId, sessionId, port: port1, mediatorOrigin, appOrigin: location.origin,
  };
}

export async function mediatorDiag(frame, mediatorOrigin) {
  return wait(new Promise((resolve) => {
    function onDiag(event) {
      if (event.origin !== mediatorOrigin || event.data?.fixture !== "diag") return;
      window.removeEventListener("message", onDiag);
      resolve(event.data);
    }
    window.addEventListener("message", onDiag);
    frame.contentWindow.postMessage({ fixture: "diag" }, mediatorOrigin);
  }), "diag");
}

export async function injectClientReply(frame, mediatorOrigin, packet) {
  return wait(new Promise((resolve) => {
    function onAck(event) {
      if (event.origin !== mediatorOrigin || event.data?.fixture !== "inject-reply-ack") return;
      window.removeEventListener("message", onAck);
      resolve(true);
    }
    window.addEventListener("message", onAck);
    frame.contentWindow.postMessage({ fixture: "inject-reply", packet }, mediatorOrigin);
  }), "inject-reply");
}

export async function configureGuest(frame, mediatorOrigin, options) {
  return wait(new Promise((resolve) => {
    function onAck(event) {
      if (event.origin !== mediatorOrigin || event.data?.fixture !== "configure-ack") return;
      window.removeEventListener("message", onAck);
      resolve(true);
    }
    window.addEventListener("message", onAck);
    frame.contentWindow.postMessage({ fixture: "configure-guest", ...options }, mediatorOrigin);
  }), "configure-guest");
}

export function channelFrom(bundle) {
  return {
    epoch: bundle.epoch,
    projectId: bundle.projectId,
    sessionId: bundle.sessionId,
    mediatorOrigin: bundle.mediatorOrigin,
    appOrigin: bundle.appOrigin,
    port: bundle.port,
    frame: bundle.frame,
  };
}

export function wireRequest(bundle, { op, seq, generation = 0, payload = {}, operationId }) {
  return {
    protocol: 1, kind: "request", lane: "event",
    epoch: bundle.epoch, projectId: bundle.projectId, sessionId: bundle.sessionId,
    requestId: crypto.randomUUID(), seq, generation, op,
    operationId: operationId ?? crypto.randomUUID(),
    payload,
  };
}