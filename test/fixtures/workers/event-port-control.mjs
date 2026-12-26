import { check, until, wait } from "./observe.mjs";
import { substituteOutcomeRejected, we00ObservationAccepts } from "./event-port-stand.mjs";
import { injectClientReply, mediatorDiag, waitMediatorReady } from "./event-port-establish.mjs";

/**
 * WE-00: второй origin, перенос порта, контрольный пакет, инертный Worker. Без event-port.js.
 */
export async function runControl({ mediatorOrigin, mode, appOrigin }) {
  const counter = { wrongOrigin: false };
  const frame = document.createElement("iframe");
  const frameUrl = mediatorOrigin + "/test/fixtures/workers/event-port-mediator.html?parent=" +
    encodeURIComponent(appOrigin ?? location.origin);
  frame.src = frameUrl;
  const frameOrigin = new URL(frameUrl).origin;
  document.body.appendChild(frame);
  await until(() => frame.contentWindow, "frame window");
  await waitMediatorReady(frame, mediatorOrigin);

  const epoch = crypto.randomUUID();
  const projectId = crypto.randomUUID();
  const sessionId = crypto.randomUUID();
  const { port1, port2 } = new MessageChannel();
  const replies = [];
  port1.addEventListener("message", (event) => replies.push(event.data));
  port1.start();

  const ack = await wait(new Promise((resolve) => {
    function onAck(event) {
      if (event.origin !== mediatorOrigin || event.data?.fixture !== "connect-ack") return;
      window.removeEventListener("message", onAck);
      resolve(event.data);
    }
    window.addEventListener("message", onAck);
    frame.contentWindow.postMessage({ kind: "connect", epoch, projectId, sessionId }, mediatorOrigin, [port2]);
  }), "connect-ack");
  check(ack.epoch === epoch, "epoch connect");

  const runId = crypto.randomUUID();
  const echo = await wait(new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("нет эха")), 10000);
    port1.addEventListener("message", function once(event) {
      if (event.data?.fixture) return;
      clearTimeout(timer);
      port1.removeEventListener("message", once);
      resolve(event.data);
    });
    port1.postMessage({
      protocol: 1, kind: "request", lane: "event", epoch, projectId, sessionId,
      requestId: crypto.randomUUID(), seq: 1, generation: 0, op: "prepare",
      operationId: crypto.randomUUID(),
      payload: { runId, program: { version: 1, modules: [], entries: [] }, seed: "7" },
    });
  }), "roundtrip");
  check(echo.kind === "reply", "reply kind");

  const beforeClose = await mediatorDiag(frame, mediatorOrigin);
  check(beforeClose.guestJournal.length === 1 && beforeClose.guestJournal[0].op === "prepare",
    "один вызов гостя");

  const guestCallsObserved = beforeClose.guestJournal.length;
  const replyCountObserved = replies.filter((r) => r.kind === "reply").length;
  check(replyCountObserved === 1, "один штатный reply");

  const phantomRun = crypto.randomUUID();
  await injectClientReply(frame, mediatorOrigin, {
    protocol: 1, kind: "reply", lane: "event", epoch, projectId, sessionId,
    requestId: crypto.randomUUID(), seq: 9, generation: 0, op: "prepare",
    operationId: crypto.randomUUID(),
    result: { ok: true, value: { runId: phantomRun, prepared: true } },
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  const afterPhantom = await mediatorDiag(frame, mediatorOrigin);
  check(afterPhantom.guestJournal.length === guestCallsObserved, "фантом без гостя");
  const replyCountWithPhantom = replies.filter((r) => r.kind === "reply").length;
  const substituteReport = {
    guestCalls: guestCallsObserved,
    replyCount: replyCountWithPhantom,
  };
  check(we00ObservationAccepts(guestCallsObserved, { guestCalls: guestCallsObserved, replyCount: replyCountObserved }),
    "штатный исход проходит");
  const substituteStandRejects = substituteOutcomeRejected(afterPhantom.guestJournal.length, substituteReport);

  port1.close();
  frame.contentWindow.postMessage({ fixture: "terminate-guest" }, mediatorOrigin);
  await wait(new Promise((resolve) => {
    function onTerm(event) {
      if (event.origin !== mediatorOrigin || event.data?.fixture !== "terminate-ack") return;
      window.removeEventListener("message", onTerm);
      resolve(true);
    }
    window.addEventListener("message", onTerm);
  }), "terminate");
  const afterTerm = await mediatorDiag(frame, mediatorOrigin);
  frame.remove();

  const probe = document.createElement("iframe");
  probe.src = mediatorOrigin + "/test/fixtures/workers/event-port-mediator.html?parent=" +
    encodeURIComponent(location.origin);
  document.body.appendChild(probe);
  await new Promise((resolve, reject) => {
    probe.addEventListener("load", () => resolve(), { once: true });
    probe.addEventListener("error", () => reject(new Error("probe load")), { once: true });
  });
  await waitMediatorReady(probe, mediatorOrigin);
  const decoyBefore = await mediatorDiag(probe, mediatorOrigin);
  const decoyCallsBefore = decoyBefore.guestJournal.length;
  const intruder = document.createElement("iframe");
  intruder.src = "about:blank";
  document.body.appendChild(intruder);
  await until(() => intruder.contentWindow, "intruder");
  let connectAckFromIntruder = false;
  function sniffWrongConnect(event) {
    if (event.origin === mediatorOrigin && event.data?.fixture === "connect-ack") connectAckFromIntruder = true;
  }
  window.addEventListener("message", sniffWrongConnect);
  try {
    const { port2: intruderPort2 } = new MessageChannel();
    intruder.contentWindow.postMessage({
      kind: "connect", epoch: crypto.randomUUID(),
      projectId: crypto.randomUUID(), sessionId: crypto.randomUUID(),
    }, mediatorOrigin, [intruderPort2]);
    await new Promise((resolve) => setTimeout(resolve, 350));
    const decoyAfter = await mediatorDiag(probe, mediatorOrigin);
    counter.wrongOrigin = connectAckFromIntruder ||
      decoyAfter.guestJournal.length > decoyCallsBefore;
  } finally {
    window.removeEventListener("message", sniffWrongConnect);
    intruder.remove();
    probe.remove();
  }

  check(!counter.wrongOrigin, "чужой origin");
  check(substituteStandRejects, "контрпример подмены");

  return {
    mode,
    isolated: crossOriginIsolated,
    frameOrigin,
    pageUrl: location.href,
    appOrigin: location.origin,
    mediatorOrigin,
    guestCalls: guestCallsObserved,
    guestTerminated: afterTerm.guestTerminated === true && afterTerm.guestAlive === false,
    counter,
    substituteStandRejects,
    phantomWithoutGuest: afterPhantom.guestJournal.length === guestCallsObserved,
    replyCount: replyCountObserved,
    workerUrl: beforeClose.guestWorkerUrl,
  };
}