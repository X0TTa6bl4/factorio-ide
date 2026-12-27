import { bootstrap, createChannel, updateStepPhase } from "./protocol.js";
import { validCancellation, validLanes } from "./cancellation.js";

const roles = ["Project", "Editor", "Analysis", "Simulation"];
const routes = {
  Application: roles,
  Project: ["Editor", "Analysis", "Drive"],
  Analysis: ["Editor", "Simulation"],
};
const ok = (value = null) => ({ ok: true, value });
const fault = (code) => ({ ok: false, error: { code, retryable: false } });
const uuid = (value) => typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const phaseKeys = ["kind", "scope", "epoch", "connectionId", "header", "operationId", "phase"];

function fields(value, names) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every((name) => Object.hasOwn(value, name));
}

function validScope(scope) {
  return fields(scope, ["projectId", "sessionId"]) && uuid(scope.projectId) && uuid(scope.sessionId);
}

function sameScope(a, b) {
  return a === b || (a && b && a.projectId === b.projectId && a.sessionId === b.sessionId);
}

function scopeFrom(revision) {
  if (!fields(revision, ["projectId", "sessionId", "projectRevision"]) ||
      !Number.isSafeInteger(revision.projectRevision) || revision.projectRevision < 0) return null;
  const scope = { projectId: revision.projectId, sessionId: revision.sessionId };
  return validScope(scope) ? scope : null;
}

function validAnalysisReceipt(receipt, scope) {
  return fields(receipt, ["projectId", "sessionId", "projectRevision", "analysisId", "schemeId"]) &&
    sameScope(receipt, scope) && uuid(receipt.analysisId) && uuid(receipt.schemeId) &&
    Number.isSafeInteger(receipt.projectRevision) && receipt.projectRevision >= 0;
}

function allowed(role, from, to) {
  return roles.includes(role) && (role === from || role === to) &&
    Object.hasOwn(routes, from) && routes[from].includes(to);
}

function mode() {
  if (globalThis.crossOriginIsolated) {
    try {
      const flag = new Int32Array(new SharedArrayBuffer(4));
      Atomics.store(flag, 0, 1);
      if (Atomics.load(flag, 0) === 1) return "atomic";
    } catch {
      // Изоляция сама по себе не гарантирует доступ к общей памяти.
    }
  }
  return "cooperative";
}

function controlResult(result) {
  if (result?.ok === true) return fields(result, ["ok", "value"]) && result.value === null;
  return fields(result, ["ok", "error"]) && result.ok === false &&
    typeof result.error?.code === "string" && typeof result.error.retryable === "boolean";
}

// Служебный обмен устанавливает права на порты. Предметные запросы идут
// только через подключённые MessagePort с протоколом WRK-005.
function attach(worker, role, scope, epoch, selectedMode, onLost) {
  const pending = new Map();
  const clients = new Set();
  const stepChannels = new Map();
  const slot = { worker, role, scope, epoch, mode: selectedMode, command, revoke, dispose, lost, clients, stepChannels };
  let disposed = false;

  function receive({ data, ports, isTrusted }) {
    if (role === "Simulation" && data?.kind === "step-phase") {
      if (!isTrusted || ports.length || !fields(data, phaseKeys) || !validScope(data.scope) ||
          !sameScope(scope, data.scope) || epoch !== data.epoch || !uuid(data.connectionId) ||
          !uuid(data.operationId) || !["working", "decision"].includes(data.phase)) return;
      const channel = stepChannels.get(data.connectionId);
      const allowed = updateStepPhase(channel, data.header, data.operationId, data.phase);
      if (data.phase === "decision") {
        try {
          worker.postMessage({ ...data, kind: "step-phase-ready", allowed });
        } catch {
          lost();
        }
      }
      return;
    }
    const job = pending.get(data?.requestId);
    if (!job || ports.length || !fields(data, ["kind", "requestId", "epoch", "result"]) ||
        data.kind !== "ready" || data.epoch !== job.epoch || !controlResult(data.result)) return;
    pending.delete(data.requestId);
    job.resolve(data.result);
  }

  function command(kind, args = {}, port, requestId = crypto.randomUUID()) {
    if (disposed) return Promise.resolve(fault("worker-lost"));
    const packet = { kind, requestId, role, scope: slot.scope, epoch: slot.epoch, ...args };
    const { promise, resolve } = Promise.withResolvers();
    pending.set(requestId, { resolve, epoch: packet.epoch });
    try {
      worker.postMessage(packet, port ? [port] : []);
    } catch {
      port?.close();
      lost();
    }
    return promise;
  }

  function revoke(reason) {
    slot.opening?.abort();
    const closed = role === "Simulation" && reason === "worker-lost" ? "not-ready" : reason;
    for (const client of clients) client.close(closed);
    clients.clear();
    for (const job of pending.values()) job.resolve(fault(reason));
    pending.clear();
  }

  function dispose(reason) {
    if (disposed) return;
    disposed = true;
    slot.ready = Promise.resolve(fault(reason));
    revoke(reason);
    worker.removeEventListener("message", receive);
    worker.removeEventListener("error", lost);
    worker.removeEventListener("messageerror", lost);
    worker.terminate();
  }

  function lost() {
    if (disposed) return;
    dispose("worker-lost");
    // Сбой самого первого postMessage возможен до регистрации слота.
    queueMicrotask(() => onLost(slot));
  }

  worker.addEventListener("message", receive);
  worker.addEventListener("error", lost);
  worker.addEventListener("messageerror", lost);
  slot.ready = command("init", { mode: selectedMode });
  return slot;
}

export function createWorkers({ start, recover, onFault }) {
  const slots = new Map();
  const transferred = new WeakSet();
  const retired = new Set();
  const blocked = new Set();
  const links = new Map();
  let active = null;
  let candidate = null;
  let selecting = false;
  let simulationLoss = null;

  function launch(role, scope, recovering = false) {
    const epoch = crypto.randomUUID();
    const selectedMode = mode();
    const worker = start({ role, scope: scope && { ...scope }, epoch, mode: selectedMode });
    const slot = attach(worker, role, scope, epoch, selectedMode, lost);
    slot.recovering = recovering;
    if (role === "Simulation") slot.simulationAccept = { accepted: false, analysisId: null };
    slots.set(role, slot);
    return slot;
  }

  // Храним только направления прямых связей. Содержимое базы, ввод и
  // актуальный запрос предоставляет владелец после установки новых портов.
  function detach(slot) {
    const reconnect = [];
    for (const [key, { from, to, ends }] of links) {
      if (slot.role !== from && slot.role !== to) continue;
      links.delete(key);
      const peer = slots.get(slot.role === from ? to : from);
      if (!peer) continue;
      const detached = peer.command("disconnect", { from, to });
      if (ends.size === 2) reconnect.push({ from, to, detached });
    }
    return reconnect;
  }

  function terminal(slot) {
    if (slots.get(slot.role) !== slot) return;
    if (slot.role === "Simulation") {
      const binding = slot.simulationAccept ?? { accepted: false, analysisId: null };
      simulationLoss = {
        scope: { ...slot.scope }, epoch: slot.epoch, accepted: binding.accepted,
        analysisId: binding.accepted ? binding.analysisId : null,
      };
    }
    slots.delete(slot.role);
    slot.dispose("worker-lost");
    detach(slot);
    if (!slot.scope) return;
    blocked.add(slot.role);
    if (slot.role === "Project") candidate = null;
    onFault?.({
      role: slot.role, scope: { ...slot.scope }, epoch: slot.epoch,
      error: fault("worker-lost").error,
    });
  }

  async function lost(slot) {
    const { role, scope } = slot;
    if (slots.get(role) !== slot) return;
    if (!["Editor", "Analysis"].includes(role) || slot.recovering || typeof recover !== "function") {
      terminal(slot);
      return;
    }
    const connections = detach(slot);
    let replacement = slot;
    try {
      replacement = launch(role, scope, true);
      if (!(await replacement.ready).ok) return terminal(replacement);
      for (const { from, to, detached } of connections) {
        if (!(await detached).ok) return terminal(replacement);
        if (slots.get(role) !== replacement) return;
        const { port1, port2 } = new MessageChannel();
        const peer = { from, to, scope };
        const receiving = await connect(to, peer, port2);
        if (!receiving.ok || slots.get(role) !== replacement) {
          port1.close();
          port2.close();
          return terminal(replacement);
        }
        const sending = await connect(from, peer, port1);
        if (!sending.ok) {
          port1.close();
          return terminal(replacement);
        }
      }
      if (slots.get(role) !== replacement) return;
      const restored = await recover({
        role, scope: { ...scope }, epoch: replacement.epoch, reason: "worker-lost",
      });
      if (!controlResult(restored) || !restored.ok) return terminal(replacement);
      replacement.recovering = false;
    } catch {
      terminal(replacement);
    }
  }

  async function acquire(role, scope) {
    if (!roles.includes(role) || !validScope(scope)) return fault("invalid-input");
    if (typeof Worker !== "function") return fault("unsupported-browser");
    if (retired.has(scope.sessionId) || (active && !sameScope(active, scope)) ||
        (!active && (candidate || selecting))) return fault("stale");
    if (blocked.has(role)) return fault(role === "Simulation" ? "not-ready" : "worker-lost");
    active ??= { ...scope };
    let slot;
    try {
      slot = slots.get(role) ?? launch(role, active);
    } catch {
      return fault("worker-lost");
    }
    const ready = await slot.ready;
    if (!ready.ok) return ready;
    if (slots.get(role) !== slot || !sameScope(slot.scope, scope)) return fault("stale");
    return ok({ role, epoch: slot.epoch, mode: slot.mode });
  }

  async function connect(role, peer, port, cancellation) {
    return connectPort(role, peer, port, cancellation);
  }

  async function connectPort(role, peer, port, cancellation, stepConnection) {
    const { from, to, scope } = peer ?? {};
    const keys = to === "Drive" ? ["from", "to", "scope", "epoch"] : ["from", "to", "scope"];
    if (!fields(peer, keys) || !allowed(role, from, to) || !validScope(scope) ||
        !(port instanceof MessagePort) || transferred.has(port)) return fault("invalid-input");
    if (!sameScope(scope, active)) return fault("stale");
    if (blocked.has(from) || blocked.has(to)) return fault("worker-lost");
    const slot = slots.get(role);
    const recipient = to === "Drive" ? peer.epoch : slots.get(to)?.epoch;
    if (to === "Drive" && !uuid(recipient)) return fault("invalid-input");
    if (!slot || !recipient || (from !== "Application" && !slots.has(from))) return fault("not-ready");
    const args = { from, to, recipient };
    if (cancellation !== undefined) {
      if (from !== "Application" || !validCancellation(cancellation, slot.mode)) return fault("invalid-input");
      args.cancellation = cancellation;
    }
    if (stepConnection) args.trackSteps = true;
    transferred.add(port);
    const result = await slot.command("connect", args, port, stepConnection);
    if (!result.ok) return result;
    if (slots.get(role) !== slot || !sameScope(scope, active)) return fault("stale");
    if (roles.includes(from) && roles.includes(to)) {
      const key = from + "/" + to;
      const link = links.get(key) ?? { from, to, ends: new Set() };
      link.ends.add(role);
      links.set(key, link);
    }
    return result;
  }

  async function client(role, { scope, operations, apply, lanes = [] }) {
    if (!roles.includes(role) || !validScope(scope) || typeof apply !== "function" || !operations) {
      return fault("invalid-input");
    }
    if (!validLanes(lanes) || Object.values(operations).some((op) =>
      op?.replaceable && (op.type !== "read" || !lanes.length))) return fault("invalid-input");
    if (!sameScope(scope, active)) return fault("stale");
    const slot = slots.get(role);
    if (!slot) return fault("not-ready");
    const cancellation = lanes.length ? {
      lanes: [...lanes],
      cells: slot.mode === "atomic" ? new Int32Array(new SharedArrayBuffer(4 * lanes.length)) : null,
    } : undefined;
    const { port1, port2 } = new MessageChannel();
    const stepConnection = role === "Simulation" ? crypto.randomUUID() : undefined;
    const connected = await connectPort(role, { from: "Application", to: role, scope }, port2, cancellation, stepConnection);
    if (!connected.ok || slots.get(role) !== slot || !sameScope(scope, active)) {
      port1.close();
      return connected.ok ? fault("stale") : connected;
    }
    const channel = createChannel({
      port: port1, scope, epoch: slot.epoch, operations, apply, cancellation, onTransportError: slot.lost,
    });
    if (role === "Simulation") {
      const binding = slot.simulationAccept;
      slot.stepChannels.set(stepConnection, channel);
      let dead = false;
      const facade = {
        request: channel.request.bind(channel),
        cancel: channel.cancel.bind(channel),
        close(reason) {
          dead = true;
          slot.stepChannels.delete(stepConnection);
          channel.close(reason);
        },
        acceptAnalysis(receipt) {
          if (dead || slots.get("Simulation") !== slot || !sameScope(scope, active)) return fault("stale");
          if (!validAnalysisReceipt(receipt, scope)) return fault("stale");
          binding.accepted = true;
          binding.analysisId = receipt.analysisId;
          return ok();
        },
      };
      slot.clients.add(facade);
      return ok(facade);
    }
    slot.clients.add(channel);
    return ok(channel);
  }

  function resetSimulation({ scope, epoch, analysisId }) {
    if (!fields({ scope, epoch, analysisId }, ["scope", "epoch", "analysisId"]) ||
        !validScope(scope) || !uuid(epoch) ||
        (analysisId !== null && !uuid(analysisId))) return fault("invalid-input");
    if (!sameScope(scope, active) || !simulationLoss || simulationLoss.epoch !== epoch ||
        !sameScope(scope, simulationLoss.scope)) return fault("stale");
    const expected = simulationLoss.accepted ? simulationLoss.analysisId : null;
    if (analysisId !== expected) return fault("stale");
    blocked.delete("Simulation");
    simulationLoss = null;
    return ok();
  }

  function stop(slot) {
    slots.delete(slot.role);
    slot.revoke("stale");
    return slot.command("release").finally(() => slot.dispose("stale"));
  }

  async function prepare(envelope) {
    if (typeof Worker !== "function") return fault("unsupported-browser");
    if (selecting || candidate) return fault("busy");
    selecting = true;
    let slot;
    try {
      slot = slots.get("Project") ?? launch("Project", blocked.has("Project") ? null : active);
      const ready = await slot.ready;
      if (!ready.ok) return ready;
      if (slots.get("Project") !== slot) return fault("stale");
      const { port1, port2 } = new MessageChannel();
      slot.opening = new AbortController();
      const signal = slot.opening.signal;
      try {
        const connected = await slot.command("bootstrap", {}, port2);
        if (!connected.ok) return connected;
        const result = await bootstrap(port1, envelope, signal);
        if (!result.ok) return result;
        if (signal.aborted || slots.get("Project") !== slot) return fault("stale");
        const next = scopeFrom(result.value);
        if (!next) return fault("invalid-input");
        if (retired.has(next.sessionId) || next.sessionId === active?.sessionId) {
          await slot.command("decide", { candidate: next, accept: false, nextEpoch: crypto.randomUUID() });
          return fault("stale");
        }
        candidate = next;
        return result;
      } finally {
        port1.close();
        slot.opening = null;
      }
    } catch {
      return fault("worker-lost");
    } finally {
      if (slot && !slot.scope && !candidate && slots.get("Project") === slot) await stop(slot);
      selecting = false;
    }
  }

  async function retire(scope, keep) {
    retired.add(scope.sessionId);
    blocked.clear();
    links.clear();
    const closing = [];
    for (const slot of slots.values()) {
      if (slot === keep || (slot.scope && !sameScope(slot.scope, scope))) continue;
      closing.push(stop(slot));
    }
    const results = await Promise.all(closing);
    return results.find((result) => !result.ok) ?? ok();
  }

  async function decide(scope, accept) {
    if (!validScope(scope) || typeof accept !== "boolean") return fault("invalid-input");
    const slot = slots.get("Project");
    if (!slot || !sameScope(candidate, scope)) return fault("stale");
    if (selecting) return fault("busy");
    selecting = true;
    try {
      const nextEpoch = crypto.randomUUID();
      const result = await slot.command("decide", { candidate, accept, nextEpoch });
      if (!result.ok) return result;
      if (slots.get("Project") !== slot || !sameScope(candidate, scope)) return fault("stale");
      const previous = active;
      if (!accept) {
        retired.add(candidate.sessionId);
        candidate = null;
        return slot.scope ? ok() : await stop(slot);
      }
      slot.revoke("stale");
      active = candidate;
      candidate = null;
      slot.scope = active;
      slot.epoch = nextEpoch;
      return previous ? await retire(previous, slot) : ok();
    } finally {
      selecting = false;
    }
  }

  async function release(scope) {
    if (!validScope(scope)) return fault("invalid-input");
    if (!sameScope(active, scope)) return ok();
    active = null;
    candidate = null;
    simulationLoss = null;
    return retire(scope);
  }

  return { acquire, connect, client, bootstrap: prepare, decide, release, resetSimulation };
}

function simulationStepPhases(scope, epoch, connectionId) {
  const lifetime = new AbortController();
  const { signal } = lifetime;

  function start(header, operationId) {
    const labels = { scope, epoch, connectionId, header, operationId };
    self.postMessage({ kind: "step-phase", ...labels, phase: "working" });

    // Владелец должен снять признак прерываемого шага до отправки решения.
    return async function beforeDecision() {
      if (signal.aborted) return false;
      const { promise, resolve } = Promise.withResolvers();
      const abort = () => resolve(false);
      const headerKeys = Object.keys(header);
      function receive({ data, ports, isTrusted }) {
        if (!isTrusted || ports.length || data?.kind !== "step-phase-ready" ||
            !fields(data, [...phaseKeys, "allowed"]) || data.phase !== "decision" ||
            !sameScope(scope, data.scope) || epoch !== data.epoch || connectionId !== data.connectionId ||
            operationId !== data.operationId || !fields(data.header, headerKeys) ||
            !headerKeys.every((key) => data.header[key] === header[key])) return;
        resolve(data.allowed === true);
      }
      self.addEventListener("message", receive);
      signal.addEventListener("abort", abort, { once: true });
      try {
        self.postMessage({ kind: "step-phase", ...labels, phase: "decision" });
        return await promise;
      } catch {
        return false;
      } finally {
        self.removeEventListener("message", receive);
        signal.removeEventListener("abort", abort);
      }
    };
  }

  return { start, close: () => lifetime.abort() };
}

export function bindWorker(handlers) {
  let identity;
  let opening;
  let candidate;
  const channels = new Map();

  function closeChannels() {
    for (const channel of channels.values()) channel.close("stale");
    channels.clear();
  }

  function listenForCandidate(port) {
    opening?.();
    const close = () => {
      port.removeEventListener("message", receive);
      port.close();
      opening = null;
    };
    opening = close;
    async function receive(event) {
      port.removeEventListener("message", receive);
      const envelope = event.data;
      if (!uuid(envelope?.requestId)) return close();
      const { requestId, op, protocol } = envelope;
      let result = fault("invalid-input");
      if (protocol !== 1) result = fault("unsupported-version");
      else if (!event.ports.length && fields(envelope, ["protocol", "requestId", "op", "payload"]) &&
          ["open", "create", "decode"].includes(op)) {
        try {
          result = await handlers.bootstrap(envelope);
        } catch {
          result = fault("invalid-input");
        }
      }
      if (opening !== close) return;
      if (result?.ok) {
        candidate = scopeFrom(result.value);
        if (!candidate) result = fault("invalid-input");
      } else if (!controlResult(result)) result = fault("invalid-input");
      port.postMessage({ protocol: 1, requestId, result });
      close();
    }
    port.addEventListener("message", receive);
    port.start();
  }

  async function dispatch(packet, ports) {
    const { role, kind, scope, epoch } = packet;
    const exact = (...args) => fields(packet, ["kind", "role", "scope", "epoch", "requestId", ...args]);
    const sendsPort = kind === "connect" || kind === "bootstrap";
    if (!roles.includes(role) || !uuid(epoch) || ports.length !== Number(sendsPort) ||
        !(validScope(scope) || (role === "Project" && scope === null))) return fault("invalid-input");
    if (kind === "init") {
      if (identity || !exact("mode") || packet.mode !== mode()) return fault("invalid-input");
      identity = { role, scope, epoch, mode: packet.mode };
      return ok();
    }
    if (!identity || role !== identity.role || epoch !== identity.epoch ||
        !sameScope(scope, identity.scope)) return fault("stale");
    if (kind === "release" && exact()) {
      self.removeEventListener("message", serve);
      opening?.();
      closeChannels();
      candidate = null;
      return await handlers.release?.() ?? ok();
    }
    if (kind === "disconnect" && exact("from", "to")) {
      const { from, to } = packet;
      if (!allowed(role, from, to)) return fault("invalid-input");
      const key = from + "/" + to;
      channels.get(key)?.close("worker-lost");
      channels.delete(key);
      return ok();
    }
    if (kind === "connect") {
      const { from, to, recipient, cancellation, trackSteps } = packet;
      const optional = [];
      if (Object.hasOwn(packet, "cancellation")) {
        if (from !== "Application" || !validCancellation(cancellation, identity.mode)) return fault("invalid-input");
        optional.push("cancellation");
      }
      if (Object.hasOwn(packet, "trackSteps")) {
        if (trackSteps !== true || from !== "Application" || role !== "Simulation") return fault("invalid-input");
        optional.push("trackSteps");
      }
      if (!exact("from", "to", "recipient", ...optional)) return fault("invalid-input");
      if (!scope || !allowed(role, from, to) || !uuid(recipient) ||
          (role === to && recipient !== epoch)) return fault("invalid-input");
      const phases = trackSteps ? simulationStepPhases(scope, epoch, packet.requestId) : null;
      const channel = await handlers.connect({
        role, scope, epoch: recipient, from, to, port: ports[0], mode: identity.mode, cancellation,
        ...(phases && { startStep: phases.start }),
      });
      if (typeof channel?.close !== "function") return fault("invalid-input");
      const key = from === "Application" ? packet.requestId : from + "/" + to;
      channels.get(key)?.close("stale");
      channels.set(key, phases ? {
        close(reason) {
          phases.close();
          channel.close(reason);
        },
      } : channel);
      return ok();
    }
    if (role !== "Project") return fault("invalid-input");
    if (kind === "bootstrap" && exact()) {
      if (candidate) return fault("busy");
      listenForCandidate(ports[0]);
      return ok();
    }
    if (kind === "decide" && exact("accept", "candidate", "nextEpoch")) {
      const { accept, nextEpoch } = packet;
      if (typeof accept !== "boolean" || !uuid(nextEpoch) || !validScope(packet.candidate)) {
        return fault("invalid-input");
      }
      if (!sameScope(candidate, packet.candidate)) return fault("stale");
      const result = await handlers.decide({ scope: { ...candidate }, accept });
      if (!result.ok) return result;
      if (accept) {
        closeChannels();
        identity.scope = candidate;
        identity.epoch = nextEpoch;
      }
      candidate = null;
      return ok();
    }
    return fault("invalid-input");
  }

  async function serve({ data, ports }) {
    if (!uuid(data?.requestId)) return;
    let result;
    try {
      result = await dispatch(data, ports);
    } catch {
      result = fault("invalid-input");
    }
    if (!controlResult(result)) result = fault("invalid-input");
    if (!result.ok) for (const port of ports) port.close();
    self.postMessage({ kind: "ready", requestId: data.requestId, epoch: data.epoch, result });
  }

  self.addEventListener("message", serve);
}
