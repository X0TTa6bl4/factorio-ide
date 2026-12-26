import { getNetworkRun, initialize } from "./networks.js";

const arithmetic = {
  SUM: (left, right) => (left + right) | 0,
  MUL: Math.imul,
};

function ok(value) {
  return { ok: true, value: Object.freeze(value) };
}

function invalid(path, code = "invalid-input") {
  return { ok: false, error: { code, path, retryable: false } };
}

function evaluate(operation, run) {
  const { device, inputs, inputKey } = operation;
  let left = 0;
  for (const id of inputs) left = (left + run.valueAt(id, inputKey)) | 0;
  return arithmetic[device.operation](left, device.rightOperand.constant);
}

export function createSimulation(circuit) {
  const initial = initialize(circuit);
  if (!initial.ok) return initial;
  const queries = initial.value;
  const run = getNetworkRun(queries);
  const runId = crypto.randomUUID();
  let version = 0;
  let previousVersion = null;
  let changes = [];
  let active = new Set(run.data.operations);
  let busy = false;

  function advance() {
    // Каждый расчёт видит одну и ту же завершённую границу.
    const values = new Map();
    for (const operation of active) values.set(operation, evaluate(operation, run));
    changes = run.advance(values);
    previousVersion = version;
    version++;

    // Изменение одних вкладов попадает в дельту. Читателей активирует смена
    // суммы, причём срабатывания от двух входов объединяются по самой операции.
    active = new Set();
    for (const { networkId, key, previous, total } of changes) {
      if (previous === total) continue;
      const readers = run.data.readers(networkId, key);
      if (readers) {
        for (const operation of readers) active.add(operation);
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
      for (let i = 0; i < count; i++) advance();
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
