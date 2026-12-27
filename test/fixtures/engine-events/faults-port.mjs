import { host } from "../workers/event-port-stand.mjs";

const controls = new Map();
const packets = new Map();
const duplicates = new Map();
const confirmations = new Map();

function record(tag, entry) {
  console.debug(tag + " " + JSON.stringify(entry));
}

self.addEventListener("message", ({ data }) => {
  if (data?.fixture !== "ef-port-control") return;
  const { id, action, op, mode } = data;
  if (action === "arm") controls.set(op, { id });
  if (action === "release") releaseDomain(id);
  if (action === "duplicate") duplicates.set(op, mode);
  if (action === "telemetry-fence") markFaultsFence(id);
  self.postMessage({ fixture: "ef-port-ack", id, action });
});

export function markFaultsFence(id) {
  record("ef-fence", { id, source: "owner" });
}

export function armDomain(op, id) {
  controls.set(op, { id });
}

export function releaseDomain(id) {
  for (const [op, control] of controls) {
    if (control.id === id) {
      controls.delete(op);
      control.resume?.();
    }
  }
}

export function duplicateWire(op, mode) {
  duplicates.set(op, mode);
}

export function watchFaultsPort(port, attempt, epoch) {
  const send = port.postMessage.bind(port);
  const repetitions = new Map();

  function transmit(packet, transfer) {
    record("ef-wire-send", { attempt, epoch, packet });
    send(packet, transfer);
  }

  port.addEventListener("message", ({ data: packet }) => {
    record("ef-wire-receive", { attempt, epoch, packet });
    const repetition = repetitions.get(packet.requestId);
    if (!repetition || ++repetition.replies !== 2) return;
    if (repetition.ack) {
      // У обработчиков EventPort и Workers остаётся исходное событие Reply.
      queueMicrotask(() => {
        transmit(repetition.ack);
        repetition.complete();
      });
    } else repetition.complete();
  });

  const close = port.close.bind(port);
  port.close = () => {
    record("ef-port-closed", { attempt, epoch });
    close();
  };
  port.postMessage = (packet, transfer) => {
    if (packet.kind === "request") {
      packets.set(packet.op, packet);
      const mode = duplicates.get(packet.op);
      duplicates.delete(packet.op);
      if (["stored", "reply", "conflict"].includes(mode)) {
        const gate = Promise.withResolvers();
        const repetition = { mode, packet, replies: 0, complete: gate.resolve };
        repetitions.set(packet.requestId, repetition);
        confirmations.set(packet.requestId, gate.promise);
      }
      transmit(packet, transfer);
      if (mode === "running" || mode === "conflict") {
        const copy = structuredClone(packet);
        if (mode === "conflict") copy.payload.inputs.base++;
        transmit(copy);
      }
      return;
    }
    const repeat = repetitions.get(packet.requestId);
    if (repeat?.replies === 1 && repeat.mode !== "conflict" && !repeat.ack) {
      repeat.ack = packet;
      if (repeat.mode === "stored") transmit(repeat.packet);
      else void host("ef-replay", { attempt, fields: { requestId: packet.requestId } });
      return;
    }
    transmit(packet, transfer);
  };
}

export async function readFaultsDomain(op, payload, result, attempt) {
  const packet = packets.get(op);
  const confirmation = confirmations.get(packet?.requestId);
  if (confirmation) {
    // Не пропускать Engine к следующему действию, пока отложенный Ack
    // не отправлен на тот же MessagePort.
    await confirmation;
    confirmations.delete(packet.requestId);
  }
  const control = controls.get(op);
  if (!control) return result;
  const resumed = Promise.withResolvers();
  control.resume = resumed.resolve;
  record("ef-held-domain", { id: control.id, attempt, op, payload, result, header: packet });
  const replacement = await host("ef-domain", { idOfHold: control.id, result, attempt });
  await resumed.promise;
  return replacement;
}
