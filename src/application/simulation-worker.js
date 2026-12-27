import { Catalog } from "../catalog/index.js";
import { Engine, stepSimulation } from "../engine/index.js";
import { bindWorker, createChannel } from "../workers/index.js";
import { createEventPort } from "./event-port.js";

const ok = (value = null) => ({ ok: true, value });
const fault = (code) => ({ ok: false, error: { code, retryable: code === "busy" } });
const uuid = (value) => typeof value === "string" &&
  /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const natural = (n) => Number.isSafeInteger(n) && n >= 0;
const lostCodes = new Set(["timeout", "worker-lost", "outcome-unknown"]);

function fields(input, required, optional = []) {
  return input !== null && typeof input === "object" && !Array.isArray(input) &&
    required.every((key) => Object.hasOwn(input, key)) &&
    Object.keys(input).every((key) => required.includes(key) || optional.includes(key));
}

async function loadFile(path) {
  const response = await fetch(new URL("../../" + path, import.meta.url));
  if (!response.ok) throw new Error("Не удалось загрузить каталог");
  return response.json();
}

let current;
let changing = false;

// Сериализация нужна и между разными портами Analysis и Application.
function change(validate, handle, cancellable = false) {
  return {
    type: "change", validate, cancellable,
    async handle(input, context) {
      if (changing) return fault("busy");
      changing = true;
      try {
        return await handle(input, context);
      } finally {
        changing = false;
      }
    },
  };
}

// Связь установления с доверенным родителем отделена от Workers и от порта гостя.
async function eventHost(command, payload, ports, signal) {
  const id = crypto.randomUUID();
  const { promise, resolve, reject } = Promise.withResolvers();
  const failed = () => reject(new Error("Не подтверждено подключение EventWorker"));
  function receive(event) {
    if (!event.isTrusted || event.data?.id !== id) return;
    for (const returned of event.ports) returned.close();
    if (event.ports.length || event.data.error) failed();
    else resolve(event.data);
  }

  if (signal?.aborted) throw new Error("Подключение EventWorker отозвано");
  self.addEventListener("message", receive);
  signal?.addEventListener("abort", failed, { once: true });
  const timer = setTimeout(failed, 10000);
  try {
    self.postMessage({ command, id, ...payload }, ports);
    return await promise;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", failed);
    self.removeEventListener("message", receive);
  }
}

function connectEvent(scope) {
  const attempt = crypto.randomUUID();
  const epoch = crypto.randomUUID();
  const { port1: port, port2: peer } = new MessageChannel();
  const lifetime = new AbortController();
  const failure = new AbortController();
  let cleanup;
  let executor;
  let runId;
  function failed(event) {
    if (event.isTrusted && event.data?.failed === attempt) failure.abort();
  }
  self.addEventListener("message", failed);

  function revoke() {
    return cleanup ??= eventHost("dispose", { attempt }, []).catch(() => {});
  }

  async function open() {
    const { eventConnection } = await eventHost("connect", { scope, attempt, epoch }, [peer], lifetime.signal);
    if (!fields(eventConnection, ["confirmation", "mediatorOrigin", "executionProfile"]) ||
        !fields(eventConnection.confirmation, ["projectId", "sessionId", "attempt", "epoch"])) {
      return fault("event-isolation-unavailable");
    }

    const { confirmation, mediatorOrigin, executionProfile } = eventConnection;
    const bound = createEventPort({
      scope, executionProfile,
      channel: {
        port, epoch, attempt, appOrigin: self.location.origin, mediatorOrigin,
        confirmation: { ...confirmation, port },
        signal: lifetime.signal, failure: failure.signal, onLost: () => failure.abort(), revoke,
      },
    });
    if (!bound.ok) return fault("event-isolation-unavailable");
    executor = bound.value;
    return ok({
      ...executor,
      async prepare(id, program, seed) {
        const prepared = await executor.prepare(id, program, seed);
        if (prepared.ok) runId = id;
        return prepared;
      },
    });
  }

  async function release() {
    try {
      if (runId && !failure.signal.aborted && !lifetime.signal.aborted) await executor.close(runId);
    } finally {
      lifetime.abort();
      self.removeEventListener("message", failed);
      port.close();
      peer.close();
      await revoke();
    }
  }

  return { open, release, lost: () => failure.signal.aborted, retire: () => failure.abort() };
}

async function closeSimulation(state) {
  if (!state) return;
  const { event, pendingEvent } = state;
  state.simulation = null;
  state.event = null;
  state.pendingEvent = null;
  state.lost = false;
  await Promise.all([event?.release(), pendingEvent?.release()]);
}

function analysisOperations(scope, connected) {
  function valid(data) {
    return fields(data, ["projectId", "sessionId", "projectRevision", "analysisId", "schemeId", "definition"]) &&
      data.projectId === scope.projectId && data.sessionId === scope.sessionId && natural(data.projectRevision) &&
      uuid(data.analysisId) && uuid(data.schemeId) && data.definition?.schemeId === data.schemeId;
  }

  async function load({ definition, ...receipt }) {
    if (current && receipt.projectRevision < current.receipt.projectRevision) return fault("stale");
    const catalog = await Catalog.open(definition.profile, loadFile);
    if (!connected()) return fault("stale");
    if (!catalog.ok) return catalog;
    const facts = catalog.value.getEngineData();
    if (!facts.ok) return facts;
    const circuit = Engine.createCircuit(definition, facts.value);
    if (!circuit.ok) return circuit;
    // Эквивалентность нормализованных данных удостоверяет Analysis своим schemeId.
    if (current?.receipt.schemeId === receipt.schemeId) current.receipt = receipt;
    else {
      await closeSimulation(current);
      if (!connected()) return fault("stale");
      current = {
        receipt, circuit: circuit.value, hasEvent: definition.devices.some(({ type }) => type === "event"),
        simulation: null, event: null, pendingEvent: null, generation: 0, lost: false,
      };
    }
    return ok(receipt);
  }

  return { load: change(valid, load) };
}

function withAnalysis(handle) {
  return (input, { header }) => {
    if (!current) return fault("not-ready");
    if (input.analysisId !== current.receipt.analysisId || header.generation < current.generation) {
      return fault("stale");
    }
    return handle(input, header);
  };
}

const forAnalysis = (input) => fields(input, ["analysisId"]) && uuid(input.analysisId);
const forStep = (input) => fields(input, ["analysisId"], ["count"]) && uuid(input.analysisId) &&
  (input.count === undefined || natural(input.count) && input.count > 0);
const signal = (input) => fields(input, ["analysisId", "networkId", "channel"]);

function read(validate, query) {
  return {
    type: "read", validate: (input) => validate(input) && uuid(input.analysisId),
    handle: withAnalysis((input) => current.simulation ? query(current.simulation, input) : fault("not-ready")),
  };
}

function step(input, context, startStep) {
  return withAnalysis(async ({ count }) => {
    const state = current;
    const { simulation, event } = state;
    if (!simulation || state.lost || event?.lost()) return fault("not-ready");
    const beforeDecision = startStep?.(context.header, context.operationId);
    const result = await stepSimulation(simulation, count, context.signal, beforeDecision);
    if (!result.ok && lostCodes.has(result.error.code)) {
      state.lost = true;
      event?.retire();
    }
    return result;
  })(input, context);
}

function clientOperations(scope, connected, startStep) {
  return {
    createSimulation: change(forAnalysis, withAnalysis(async (_, header) => {
      const state = current;
      if (state.lost || state.event?.lost()) return fault("not-ready");
      let event;
      let options;
      let adopted = false;
      try {
        if (state.hasEvent) {
          event = connectEvent(scope);
          state.pendingEvent = event;
          let opened;
          try {
            opened = await event.open();
          } catch {
            opened = fault("event-isolation-unavailable");
          }
          if (current !== state || !connected()) return fault("stale");
          if (!opened.ok) return opened;
          options = { executor: opened.value };
        }

        const created = await state.circuit.createSimulation(options);
        if (current !== state || !connected()) return fault("stale");
        if (!created.ok) return created;
        if (state.event?.lost()) return fault("not-ready");

        const previous = state.event;
        state.event = event;
        state.simulation = created.value;
        state.generation = header.generation;
        adopted = true;
        await previous?.release();
        return ok();
      } finally {
        state.pendingEvent = null;
        if (!adopted) await event?.release();
      }
    })),
    step: change(forStep, (input, context) => step(input, context, startStep), true),
    reset: change(forAnalysis, withAnalysis(async (_, header) => {
      const state = current;
      state.generation = header.generation + 1;
      await closeSimulation(state);
      return ok();
    })),
    read: read(signal, (simulation, { networkId, channel }) => simulation.read(networkId, channel)),
    getContributions: read(signal, (simulation, { networkId, channel }) =>
      simulation.getContributions(networkId, channel)),
    getDeviceState: read((input) => fields(input, ["analysisId", "id"]),
      (simulation, { id }) => simulation.getDeviceState(id)),
    getChanges: read((input) => fields(input, ["analysisId", "base"]),
      (simulation, { base }) => simulation.getChanges(base)),
  };
}

bindWorker({
  connect({ role, scope, epoch, from, to, port, startStep }) {
    if (role !== "Simulation" || to !== role || !["Analysis", "Application"].includes(from)) {
      throw new Error("Неизвестный порт Simulation");
    }
    let connected = true;
    const isConnected = () => connected;
    const operations = from === "Analysis"
      ? analysisOperations(scope, isConnected) : clientOperations(scope, isConnected, startStep);
    const channel = createChannel({ port, scope, epoch, operations });
    return {
      close(reason) {
        connected = false;
        channel.close(reason);
      },
    };
  },
  release() {
    const state = current;
    current = null;
    return closeSimulation(state);
  },
});
