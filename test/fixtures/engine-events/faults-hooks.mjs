import assert from "node:assert/strict";

function insert(source, before, after) {
  assert.equal(source.split(before).length, 2, "точка наблюдения: " + before);
  return source.replace(before, after);
}

export function instrumentFaults(path, source, options) {
  const instrumented = instrumentSource(path, source, options);
  if (instrumented === source) return source;
  return 'const efRecord = (tag, entry) => console.debug(tag + " " + JSON.stringify(entry));\n' + instrumented;
}

function instrumentSource(path, source, options) {
  const idleCrash = options.variant === "event-idle-crash";
  const eventCrash = idleCrash || options.variant === "event-crash";
  if (path === "/src/engine/simulation.js") {
    return insert(source, "    version++;", `    version++;
    efRecord("ef-publication", {
      tick: run.tick, version, runId, seed, queue: run.queue,
      states: ["Sender", "Receiver", "Guard"].map((id) => queries.getDeviceState(id).value),
      totals: ["O", "G"].map((id) => queries.getSignals(id).value),
      cParts: queries.getContributions("G", { type: "virtual", name: "signal-C", quality: "normal" }).value,
    });`);
  }
  if (path === "/src/engine/event-turn.js") {
    const observed = insert(source, "    dirtyInputs = new Set(changes", `    efRecord("ef-expiry", [...expirations.keys()]);
    dirtyInputs = new Set(changes`);
    return idleCrash ? insert(observed, "  async function evaluate(turn, version, signal, beforeDecision) {", `
  async function evaluate(turn, version, signal, beforeDecision) {
    efRecord("ef-evaluate-enter", turn);`) : observed;
  }
  if (path === "/src/application/event-port.js") {
    const observed = insert(source, "  claimed.add(port);", `  claimed.add(port);
  watchFaultsPort(port, channel.attempt, epoch);`);
    const timed = insert(observed, 'current.cancelTimer = deadline(timeoutMs, () => stop("timeout"));', `
      current.cancelTimer = deadline(timeoutMs, () => {
        efRecord("ef-watchdog", { attempt: channel.attempt, requestId: packet.requestId, timeoutMs });
        stop("timeout");
      });`);
    return 'import { watchFaultsPort, readFaultsDomain } from "../../test/fixtures/engine-events/faults-port.mjs";\n'
      + insert(timed, "      return result;", `      return readFaultsDomain(op, payload, result, channel.attempt);`);
  }
  if (path === "/src/application/simulation-worker.js") {
    const observed = insert(source,
      '  return (input, { header }) => {\n    if (!current) return fault("not-ready");',
      `  return (input, { header }) => {
    if (["createSimulation", "reset", "step"].includes(header.op)) {
      efRecord("ef-simulation-receive", {
        header, requestedAnalysis: input.analysisId,
        stateGeneration: current?.generation, stateAnalysis: current?.receipt.analysisId,
      });
    }
    if (!current) return fault("not-ready");`);
    const commands = insert(observed, '      state.generation = header.generation;', `
      state.generation = header.generation;
      efRecord("ef-simulation-started", {
        header, stateGeneration: state.generation, stateAnalysis: state.receipt.analysisId,
      });`);
    const signals = eventCrash
      ? insert(commands, '    if (event.isTrusted && event.data?.failed === attempt) failure.abort();', `
    if (event.isTrusted && event.data?.failed === attempt) {
      efRecord("ef-event-worker-lost-signal", { attempt });
      failure.abort();
    }`)
      : commands;
    return signals + `
import { createFaultsPeerControl } from "../../test/fixtures/engine-events/event-turns-session.mjs";
let efPeerControl;
self.addEventListener("message", ({ data }) => {
  if (data?.fixture === "ef-simulation-crash") throw new Error("EF SimulationWorker crash");
});
self.addEventListener("message", async ({ data }) => {
  if (data?.fixture !== "ef-peer-control") return;
  const { action, id, setup } = data;
  const response = { fixture: "ef-port-ack", action, id };
  try {
    if (action === "open-peer") efPeerControl = createFaultsPeerControl(setup);
    const value = await efPeerControl(action);
    self.postMessage({ ...response, value });
  } catch (error) {
    self.postMessage({ ...response, error: error.stack ?? String(error) });
  }
});`;
  }
  if (path === "/src/engine/event-context.js" && !options.app) {
    return insert(source, "    if (body(context)", `
    efRecord("ef-event-call", { deviceId, tick, phase, seed });
    if (body(context)`);
  }
  if (path === "/src/application/event-worker.js") {
    const observed = insert(source, "      result = await handle(packet.op, packet.payload);", `
      efRecord("ef-guest-enter", packet);
      if (${options.variant.startsWith("stall") || options.variant === "event-crash"} &&
          packet.op === "evaluate" && packet.payload.turn.tick === 1) {
        await new Promise((resume) => {
          function unblock(event) {
            if (!event.isTrusted || event.data?.requestId !== packet.requestId) return;
            if (${options.variant === "event-crash"} && event.data.fixture === "ef-crash") {
              // Это отдельная задача Worker. Исключение не перехватывает текущий evaluate.
              throw new Error("EF EventWorker crash " + packet.requestId);
            }
            if (event.data.fixture !== "ef-release-handler") return;
            self.removeEventListener("message", unblock);
            resume();
          }
          self.addEventListener("message", unblock);
          efRecord("ef-handler-held", { requestId: packet.requestId });
        });
      }
      result = await handle(packet.op, packet.payload);
      efRecord("ef-guest-result", { packet, result });`);
    return observed + `
self.addEventListener("message", (event) => {
  if (!event.isTrusted || event.ports.length) return;
  if (${idleCrash} && event.data?.fixture === "ef-idle-crash") {
    throw new Error("EF idle EventWorker crash " + event.data.id);
  }
  if (event.data?.fixture !== "ef-telemetry-fence") return;
  const { id, attempt } = event.data;
  efRecord("ef-fence", { id, attempt, source: "guest" });
  self.postMessage({ fixture: "ef-telemetry-confirmed", id });
});`;
  }
  if (path === "/src/workers/protocol.js" && !options.app) {
    return insert(source, "    if (active) {\n      if (!sameData(active.input", `    if (active) {
      if (header.lane === "event") efRecord("ef-duplicate", {
        requestId: header.requestId, stored: Boolean(active.result), same: sameData(active.input, packet),
      });
      if (!sameData(active.input`);
  }
  if (path === "/src/workers/protocol.js" && options.app) {
    return insert(source, "        incoming.control(header, packet.kind);", `
      if (packet.kind === "cancel") efRecord("ef-cancel", header);
      incoming.control(header, packet.kind);`);
  }
  if (path.endsWith("/event-runtime-mediator.mjs")) {
    const withFence = insert(source, '  const call = pending.get(data.requestId);', `
  if (data?.fixture === "ef-telemetry-confirmed" && fences.delete(data.id)) {
    efRecord("ef-fence", { id: data.id, attempt, source: "mediator" });
    return;
  }
  const call = pending.get(data.requestId);`);
    const withGate = insert(withFence, '  call.resolve(data.result);', `
  const complete = () => call.resolve(data.result);
  const inspectPending = "${options.variant}" === "running-duplicate" && ["evaluate", "commit"].includes(call.op) ||
    "${options.variant}" === "different-input" && call.op === "evaluate";
  if (inspectPending && call.tick === 1 && requestCounts.get(data.requestId) < 2) {
    pendingDuplicates.set(data.requestId, complete);
  } else complete();`);
    const withTurn = insert(withGate, 'pending.set(header.requestId, { ...call, op: header.op });',
      'pending.set(header.requestId, { ...call, op: header.op, tick: payload.turn?.tick });');
    const withRequests = insert(withTurn, '      state.requests.push(identity);', `
      state.requests.push(identity);
      const seen = (requestCounts.get(identity.requestId) ?? 0) + 1;
      requestCounts.set(identity.requestId, seen);
      if (seen === 2 && pendingDuplicates.has(identity.requestId)) {
        const complete = pendingDuplicates.get(identity.requestId);
        pendingDuplicates.delete(identity.requestId);
        queueMicrotask(complete);
      }`);
    const withRecord = insert(withRequests, "      state.replies.push({ ...identity, ok: result.ok });", `
      state.replies.push({ ...identity, ok: result.ok });
      if (identity.op === "evaluate" && result.ok && result.value.tick === 0) savedReply = structuredClone(packet);
      lastReply = structuredClone(packet);
      efRecord("ef-mediator-reply", packet);
      if (holdReply?.op === packet.op) {
        const gate = holdReply;
        holdReply = undefined;
        heldReply = { gate, packet };
        return;
      }`);
    const withError = eventCrash
      ? insert(withRecord, '  fail(event.message || "script load");', `
  efRecord("ef-guest-error-event", { attempt, reason: event.message, trusted: event.isTrusted });
  fail(event.message || "script load");`)
      : withRecord;
    const withCommands = insert(withError, '  if (data.fixture === "dispose") stop();', `
  if (data.fixture === "ef-hold-wire") holdReply = data.fields;
  if (data.fixture === "ef-release-wire" && heldReply?.gate.id === data.fields.id) {
    const { packet } = heldReply;
    heldReply = undefined;
    if (!state.guestTerminated) port.postMessage(packet);
  }
  if (data.fixture === "ef-replay" && port && !state.guestTerminated) {
    const packet = data.fields.packet ?? lastReply;
    if (packet.requestId === (data.fields.requestId ?? packet.requestId)) port.postMessage(packet);
  }
  if (data.fixture === "ef-telemetry-fence" && state.guestAlive) {
    const { id } = data.fields;
    fences.add(id);
    guest.postMessage({ fixture: "ef-telemetry-fence", id, attempt });
  }
  if (data.fixture === "ef-release-handler" && state.guestAlive) {
    guest.postMessage({ fixture: "ef-release-handler", requestId: data.fields.requestId });
  }
  if (data.fixture === "ef-crash" && state.guestAlive && pending.has(data.fields.requestId)) {
    guest.postMessage({ fixture: "ef-crash", requestId: data.fields.requestId });
  }
  if (${idleCrash} && data.fixture === "ef-idle-crash" && state.guestAlive && pending.size === 0) {
    guest.postMessage({ fixture: "ef-idle-crash", id: data.fields.id });
  }
  if (data.fixture === "ef-saved") state.savedReply = savedReply;
  if (data.fixture === "dispose") stop();`);
    return "let holdReply, heldReply, savedReply, lastReply;\n"
      + "const requestCounts = new Map(), pendingDuplicates = new Map(), fences = new Set();\n" + withCommands;
  }
  return source;
}
