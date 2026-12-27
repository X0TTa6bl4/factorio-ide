import { openEventTurns } from "./event-turn.js";
import { getNetworkRun, initialize } from "./networks.js";

const commands = new WeakMap();

/** @internal Команда SimulationWorker с сигналом, привязанным к её Header. */
export function stepSimulation(simulation, count, signal, authorizeDecision) {
  return commands.get(simulation)(count, signal, authorizeDecision);
}

function ok(value) {
  return { ok: true, value: Object.freeze(value) };
}

function invalid(path, code = "invalid-input") {
  return { ok: false, error: { code, path, retryable: false } };
}

export async function createSimulation(circuit, executor) {
  const initial = initialize(circuit);
  if (!initial.ok) return initial;
  const queries = initial.value;
  const run = getNetworkRun(queries);
  const runId = crypto.randomUUID();
  const seed = crypto.randomUUID();
  let events;
  if (executor) {
    const opened = await openEventTurns(run, queries, executor, runId, seed);
    if (!opened.ok) return opened;
    events = opened.value;
  }
  const timers = run.data.operations.filter((operation) => operation.periodic);
  let randomState = new Map();
  let version = 0;
  let previousVersion = null;
  let changes = [];
  let active = new Set(run.data.operations);
  let busy = false;

  function stopped(error) {
    run.error = Object.freeze({ ...error, tick: run.tick + 1 });
    return run.error;
  }

  async function advance(commandId, signal, beforeDecision) {
    // Каждый расчёт видит одну и ту же завершённую границу.
    const writes = new Map();
    const random = { seed, current: randomState, next: new Map() };
    for (const operation of active) {
      const table = operation.evaluate(operation, run, random);
      if (table === null) {
        return { ok: false, error: { code: "unsupported-case", deviceId: operation.device.id, retryable: false } };
      }
      writes.set(operation.device, table);
    }
    let eventDraft;
    if (events) {
      const turn = Object.freeze({ runId, commandId, stepId: crypto.randomUUID(), tick: run.tick });
      const result = await events.evaluate(turn, version, signal, beforeDecision);
      if (!result.ok || result.value === null) return result;
      eventDraft = result.value;
    } else if (beforeDecision) {
      if (!(await beforeDecision())) return { ok: false, lost: true, error: { code: "worker-lost", retryable: false } };
      if (signal?.aborted) return { ok: true, value: null };
    }
    changes = run.advance(writes, eventDraft);
    events?.accept(eventDraft, changes);
    randomState = random.next;
    previousVersion = version;
    version++;

    // Изменение одних вкладов попадает в дельту. Читателей активирует смена
    // суммы, причём срабатывания от двух входов объединяются по самой операции.
    active = new Set(timers);
    for (const { networkId, key, previous, total } of changes) {
      if (previous === total) continue;
      for (const channel of [key, "each"]) {
        const readers = run.data.readers(networkId, channel);
        if (readers) {
          for (const operation of readers) active.add(operation);
        }
      }
    }
  }

  async function runCommand(count = 1, signal, authorizeDecision) {
    if (busy) return { ok: false, error: { code: "busy", retryable: true } };
    if (run.lost) return { ok: false, error: { code: "not-ready", retryable: false } };
    if (!Number.isSafeInteger(count) || count <= 0 || count > Number.MAX_SAFE_INTEGER - version) {
      return invalid("/count");
    }

    let beforeDecision = authorizeDecision && (async () => {
      const allowed = await authorizeDecision();
      if (allowed) beforeDecision = undefined;
      return allowed;
    });
    busy = true;
    try {
      // Удерживаем команду до завершения Promise даже на схеме без активных устройств.
      await Promise.resolve();
      const commandId = events ? crypto.randomUUID() : undefined;
      let completed = 0;
      while (completed < count && !signal?.aborted) {
        const result = await advance(commandId, signal, beforeDecision);
        if (result?.lost) {
          run.lost = true;
          return { ok: false, error: Object.freeze({ ...result.error, retryable: false }) };
        }
        if (result?.ok === false) {
          const fault = stopped(result.error);
          return ok({ runId, completed, tick: run.tick, version, stop: "error", fault });
        }
        if (result?.value === null) break;
        completed++;
      }
      return ok({ runId, completed, tick: run.tick, version, stop: signal?.aborted ? "cancelled" : "done" });
    } finally {
      busy = false;
    }
  }

  function getChanges(base) {
    if (!Number.isSafeInteger(base) || base < 0) return invalid("/base");
    if (base !== version && base !== previousVersion) return invalid("/base", "gap");

    const channels = [];
    if (base === previousVersion) {
      for (const { networkId, signal, total } of changes) {
        const parts = queries.getContributions(networkId, signal);
        if (!parts.ok) return parts;
        channels.push(Object.freeze({ networkId, signal, total, parts: parts.value }));
      }
    }
    return ok({ runId, base, version, tick: run.tick, channels: Object.freeze(channels) });
  }

  const simulation = {
    ...queries,
    step(count = 1) {
      return runCommand(count);
    },
    getChanges,
  };
  commands.set(simulation, runCommand);
  return ok(simulation);
}
