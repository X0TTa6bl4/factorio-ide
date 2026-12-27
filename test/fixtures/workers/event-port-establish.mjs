import { check, wait } from "./observe.mjs";
import { same, uuid } from "./event-port-stand.mjs";

export async function openFrame(origin, attempt, failed) {
  const frame = document.createElement("iframe");
  frame.src = origin + "/test/fixtures/workers/event-port-mediator.html?attempt=" + attempt;
  const acks = [];
  function record(event) {
    if (event.source === frame.contentWindow && event.origin === origin &&
        event.data?.fixture === "guest-error" && event.data.attempt === attempt) failed?.();
    if (event.data?.fixture === "connect-ack" && event.source === frame.contentWindow) acks.push(event.data);
  }
  window.addEventListener("message", record);
  async function response(fixture, send, id) {
    const { promise, resolve } = Promise.withResolvers();
    function receive(event) {
      if (event.source === frame.contentWindow && event.origin === origin &&
          event.data?.fixture === fixture && event.data.attempt === attempt && event.data.id === id &&
          event.ports.length === 0) resolve(event.data);
    }
    window.addEventListener("message", receive);
    try {
      send();
      return await wait(promise, fixture);
    } finally {
      window.removeEventListener("message", receive);
    }
  }
  await response("ready", () => document.body.appendChild(frame));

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

export async function rejectConnect(origin, reason) {
  const attempt = uuid();
  const probe = await openFrame(origin, attempt);
  const decoy = document.createElement("iframe");
  const { port1, port2 } = new MessageChannel();
  const packet = {
    kind: "connect", attempt, projectId: uuid(), sessionId: uuid(), epoch: uuid(),
  };
  try {
    const before = await probe.inspect();
    if (reason === "origin") {
      // Сообщение от другого origin, поступившее в настоящий обработчик проверяемого окна.
      await probe.inspect("foreign-connect", { packet });
    } else if (reason === "source") {
      document.body.appendChild(decoy);
      const script = decoy.contentDocument.createElement("script");
      script.src = new URL("./event-port-source.mjs", import.meta.url).href;
      const loaded = new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = () => reject(new Error("не загружен скрипт второго окна"));
      });
      decoy.contentDocument.body.appendChild(script);
      await wait(loaded, "скрипт второго окна");
      const index = Array.from(document.querySelectorAll("iframe")).indexOf(probe.frame);
      decoy.contentWindow.postMessage({ index, origin, packet }, location.origin, [port2]);
    } else if (reason === "attempt") probe.post({ ...packet, attempt: uuid() }, [port2]);
    else if (reason === "ports") probe.post(packet);
    const end = performance.now() + 8000;
    let after = await probe.inspect();
    while (!after.connects.length && performance.now() < end) after = await probe.inspect();
    const entry = after.connects[0];
    check(entry?.reason === reason && entry.epoch === packet.epoch, reason + " " + JSON.stringify(after));
    if (reason === "origin") check(entry.origin !== location.origin, "чужой origin");
    if (reason === "source") check(!entry.sourceParent && entry.origin === location.origin, "чужое окно");
    same(probe.acks, [], "нет подтверждения " + reason);
    same(after.guestJournal, before.guestJournal, "нет доставки " + reason);
    return reason;
  } finally {
    port1.close();
    port2.close();
    decoy.remove();
    await probe.dispose();
  }
}
