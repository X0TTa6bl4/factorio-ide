import { getNetworkRun, initialize } from "./networks.js";

function ok(value) {
  return { ok: true, value: Object.freeze(value) };
}

function invalid(path, code = "invalid-input") {
  return { ok: false, error: { code, path, retryable: false } };
}

export function createSimulation(circuit) {
  const initial = initialize(circuit);
  if (!initial.ok) return initial;
  const queries = initial.value;
  const run = getNetworkRun(queries);
  const runId = crypto.randomUUID();
  const seed = crypto.randomUUID();
  const timers = run.data.operations.filter((operation) => operation.periodic);
  let randomState = new Map();
  let version = 0;
  let previousVersion = null;
  let changes = [];
  let active = new Set(run.data.operations);
  let busy = false;

  function advance() {
    // Каждый расчёт видит одну и ту же завершённую границу.
    const writes = new Map();
    const random = { seed, current: randomState, next: new Map() };
    for (const operation of active) {
      const table = operation.evaluate(operation, run, random);
      if (table === null) {
        return Object.freeze({
          code: "unsupported-case", deviceId: operation.device.id, tick: run.tick + 1, retryable: false,
        });
      }
      writes.set(operation.device, table);
    }
    changes = run.advance(writes);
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

  async function step(count = 1) {
    if (busy) return { ok: false, error: { code: "busy", retryable: true } };
    if (!Number.isSafeInteger(count) || count <= 0 || count > Number.MAX_SAFE_INTEGER - version) {
      return invalid("/count");
    }

    busy = true;
    try {
      // Удерживаем команду до завершения Promise даже на схеме без активных устройств.
      await Promise.resolve();
      for (let i = 0; i < count; i++) {
        const fault = advance();
        if (fault) return ok({ runId, completed: i, tick: run.tick, version, stop: "error", fault });
      }
      return ok({ runId, completed: count, tick: run.tick, version, stop: "done" });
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

  return ok({ ...queries, step, getChanges });
}
