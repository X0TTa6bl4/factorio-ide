import { createWorkers } from "../../../src/workers/index.js";
import { check, observe, on, wait } from "../workers/observe.mjs";
import { captureChannel, verifyMode, applied, sent, received } from "./pw-delivery.mjs";
import { probeWorker } from "./pw-bootstrap-tools.mjs";
import { exact, revision0, scopeOf, uuid, value } from "./pw-product-expectations.mjs";

export function createPwEnvironment(mode, prefix, control = false) {
  const trace = observe();
  const workers = [];
  const scopesToRelease = [];
  const faults = [];
  const appliedLog = [];
  const main = [];
  const scope = { projectId: uuid(), sessionId: uuid() };
  const living = (role) => workers.filter((w) => w.role === role && trace.active.has(w.worker));
  let maxProjects = 0;

  function current(role) {
    const entries = living(role);
    exact(entries.length, 1, "живой " + role);
    return entries[0];
  }

  function start({ role, epoch, mode: actual }) {
    exact(actual, mode, "режим " + role);
    const file = role === "Project" ? (control ? "pw00-test-role" : "pw-project-entry-shell") :
      role === "Simulation" ? "../workers/lifecycle-worker" :
      control ? "pw00-mirror-worker" : "pw-product-mirror-worker";
    const url = new URL("./" + file + ".mjs", import.meta.url);
    url.searchParams.set("role", role);
    url.searchParams.set("prefix", prefix);
    const worker = new Worker(url, { type: "module" });
    trace.worker(worker);
    workers.push({ worker, role, epoch });
    maxProjects = Math.max(maxProjects, living("Project").length);
    if (role === "Project") {
      const post = worker.postMessage.bind(worker);
      worker.postMessage = function (packet, options) {
        if (!packet.fixture) main.push(sent(structuredClone(packet)));
        return post(packet, options);
      };
      on.call(worker, "message", ({ data }) => {
        if (data?.fixture !== "pw-response" && data?.fixture !== "inspection") main.push(received(data));
      });
    }
    return worker;
  }

  const manager = createWorkers({ start, onFault(info) { faults.push(info); } });
  const probe = (role, action, args) => probeWorker(current(role).worker, action, args);

  async function acquire(role, s = scope) {
    const slot = value(await wait(manager.acquire(role, scopeOf(s)), "acquire " + role));
    exact(slot.mode, mode, "режим слота " + role);
    if (role !== "Simulation") await verifyMode(probe, role, mode);
    return slot;
  }

  async function client(role, s, options = {}) {
    const ts = scopeOf(s);
    const { epoch } = await acquire(role, ts);
    const sequences = new Map();
    const operations = {};
    for (const op of ["read", "children", "findSection", "apply", ...(control ? ["publish"] : [])]) {
      operations[op] = { type: op === "apply" ? "change" : "read", validate: () => true };
    }
    const log = [];
    const capture = captureChannel(() => wait(manager.client(role, {
      scope: ts, operations,
      async apply(result, header) {
        if (options.onApply) await options.onApply(result, header);
        const event = applied(header, structuredClone(result));
        log.push(event);
        appliedLog.push(event.packet);
      },
    }), "client " + role), { log });
    const channel = value(await capture.pending);
    const tap = capture.tap;
    check(tap, "порт от manager.client");

    function packet(op, payload, lane = "doc", ids = {}) {
      const seq = (sequences.get(lane) ?? 0) + 1;
      const request = {
        ...ts, protocol: 1, epoch, lane, seq, generation: 0,
        requestId: ids.requestId ?? uuid(), kind: "request", op, payload,
      };
      if (op === "apply") request.operationId = ids.operationId ?? uuid();
      return request;
    }

    function request(input) {
      const before = log.length;
      const result = channel.request(input);
      // Локальный busy или повтор ожидающего запроса не занимают новый seq.
      if (log.slice(before).some((entry) => entry.kind === "send" &&
          entry.packet.requestId === input.requestId)) sequences.set(input.lane, input.seq);
      return wait(result, input.op);
    }

    return {
      scope: ts, epoch, tap, channel, packet, request, options,
      send: (op, payload, lane) => request(packet(op, payload, lane)),
      edit: (change, ids = {}) => packet("apply", { change }, "doc", ids),
      raw: (input) => tap.port.postMessage(input),
    };
  }

  async function direct(from, to, s) {
    const { port1, port2 } = new MessageChannel();
    for (const [role, port] of [[to, port2], [from, port1]]) {
      const result = await wait(manager.connect(role, { from, to, scope: scopeOf(s) }, port), "direct");
      exact(value(result), null, "подключение " + role);
    }
  }

  function bootstrapEnvelope(op, payload, requestId = uuid()) {
    return wait(manager.bootstrap({ protocol: 1, op, payload, requestId }), "bootstrap " + op);
  }

  async function decide(s, accept) {
    value(await wait(manager.decide(scopeOf(s), accept), "decide"));
    if (accept) scopesToRelease.push(scopeOf(s));
  }

  async function openSession(content) {
    const ts = revision0(await bootstrapEnvelope("open", content), content.id);
    await decide(ts, true);
    return { scope: ts, revision: 0 };
  }

  async function release(s) {
    exact(value(await wait(manager.release(scopeOf(s)), "release")), null, "release");
  }

  return {
    mode, prefix, trace, workers, manager, probe, scope, projectId: scope.projectId, faults, main,
    applied: appliedLog, scopesToRelease, acquire, client, direct, bootstrapEnvelope, decide,
    openSession, release, safeRelease: release, liveProjectWorker: () => current("Project"),
    maxProjects: () => maxProjects, livingProjectCount: () => living("Project").length,
    cleanup() { trace.cleanup(); },
  };
}
