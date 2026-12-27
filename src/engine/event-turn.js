import { copyData, receive, sameData } from "./event-data.js";
import { array, fields, InvalidCircuit, isI32, isId, record, reject } from "./validation.js";

const empty = Object.freeze([]);
const lostCodes = new Set(["timeout", "worker-lost", "outcome-unknown"]);

function fault(code, detail) {
  return { ok: false, error: Object.freeze({ ...detail, code, retryable: false }) };
}

function validateState(state, deviceId) {
  fields(state, "", ["deviceId", "fields", "unset"]);
  if (state.deviceId !== deviceId) reject("", "unknown-id");
  record(state.fields, "");
  if (Object.keys(state.fields).some((key) => !isId(key))) reject("", "invalid-state");
  array(state.unset, "");
  const unset = new Set();
  for (const key of state.unset) {
    if (!isId(key) || Object.hasOwn(state.fields, key) || unset.has(key)) reject("", "invalid-state");
    unset.add(key);
  }
  return copyData(state, new WeakSet(), true);
}

function validateMessage(message, deviceId, allowed, tick, sequence) {
  fields(message, "", ["from", "to", "sentTick", "deliveryTick", "sequence", "type", "data"]);
  fields(message.from, "", ["deviceId"]);
  fields(message.to, "", ["deviceId"]);
  if (message.from.deviceId !== deviceId || !allowed.has(message.to.deviceId)) {
    reject("", "forbidden-operation");
  }
  if (message.sentTick !== tick || message.deliveryTick !== tick + 1 ||
      message.sequence !== sequence || !isId(message.type)) reject("");
  return copyData(message, new WeakSet(), true);
}

async function call(executor, op, ...args) {
  try {
    const result = await executor[op](...args);
    if (result?.ok === true || result?.ok === false && isId(result.error?.code)) return result;
  } catch {
    // Разрыв между доверенными участниками нельзя трактовать как отказ программы.
  }
  return fault(op === "commit" || op === "discard" ? "outcome-unknown" : "worker-lost");
}

export async function openEventTurns(run, queries, executor, runId, seed) {
  const { program } = run.data;
  const entries = new Map(program.entries.map((entry, i) => [entry.deviceId, {
    ...entry, order: i, outputs: new Set(entry.networks
      .filter(({ directions }) => directions.includes("out")).map(({ networkId }) => networkId)),
  }]));
  const inputIds = new Set(program.entries.flatMap(({ networks }) => networks
    .filter(({ directions }) => directions.includes("in")).map(({ networkId }) => networkId)));

  const initial = await call(executor, "prepare", runId, program, seed);
  if (!initial.ok) return initial;
  try {
    array(initial.value, "");
    if (initial.value.length !== entries.size) reject("");
    const states = program.entries.map(({ deviceId }, i) => validateState(initial.value[i], deviceId));
    for (const state of states) run.eventStates.set(state.deviceId, state);
  } catch (error) {
    if (!(error instanceof InvalidCircuit)) throw error;
    await call(executor, "close", runId);
    return fault(error.message);
  }

  // Содержимое выходной сети и индекс сроков изменяются вместе на commit.
  const ports = new Map();
  const expirations = new Map();
  const last = new Map();
  let dirtyInputs = inputIds;

  function expireAt(expires, draft) {
    for (const port of expirations.get(expires) ?? []) {
      draftPort(draft, port.deviceId, port.networkId).pulses.delete(expires);
    }
  }

  function draftPort(draft, deviceId, networkId) {
    if (!draft.has(deviceId)) draft.set(deviceId, new Map());
    const networks = draft.get(deviceId);
    if (!networks.has(networkId)) {
      const current = ports.get(deviceId)?.get(networkId);
      networks.set(networkId, {
        deviceId, networkId, current,
        held: new Map(current?.held), pulses: new Map(current?.pulses),
      });
    }
    return networks.get(networkId);
  }

  function write(draft, entry, row, tick) {
    record(row, "");
    if (!entry.outputs.has(row.networkId)) reject("", "forbidden-operation");
    const port = draftPort(draft, entry.deviceId, row.networkId);
    if (row.op === "clear") {
      fields(row, "", ["networkId", "op"]);
      port.held.clear();
      port.pulses.clear();
      return;
    }
    if (row.op !== "set" && row.op !== "pulse") reject("");
    const pulse = row.op === "pulse";
    fields(row, "", ["networkId", "op", "signal", "value", ...(pulse ? ["duration"] : [])]);
    if (!isI32(row.value)) reject("");
    const key = run.data.resolveChannel(row.signal);
    if (!key.ok) reject(key.error.path, key.error.code);
    const signal = Object.freeze({ ...row.signal });
    if (!pulse) {
      if (row.value) port.held.set(key.value, Object.freeze({ signal, constant: row.value }));
      else port.held.delete(key.value);
      return;
    }
    if (!Number.isSafeInteger(row.duration) || row.duration <= 0) reject("");
    // До MAX_SAFE_INTEGER допускается последний тик, после него step невозможен.
    const expires = Math.min(tick + row.duration, Number.MAX_SAFE_INTEGER);
    const bucket = new Map(port.pulses.get(expires));
    run.add(bucket, key.value, signal, row.value);
    if (bucket.size) port.pulses.set(expires, bucket);
    else port.pulses.delete(expires);
  }

  function stage(reply, turn) {
    fields(reply, "", ["runId", "commandId", "stepId", "tick", "changes"]);
    const { changes, ...stamp } = reply;
    if (!sameData(stamp, turn)) reject("");
    array(changes, "");
    const queue = [];
    const delivery = receive(run.queue, turn.tick, entries);
    const draft = new Map();
    expireAt(turn.tick, draft);
    const states = [];
    const seen = new Set();
    let order = -1;
    let deviceId;
    try {
      for (const change of changes) {
        deviceId = undefined;
        fields(change, "", ["state", "writes", "messages"]);
        fields(change.state, "", ["deviceId", "fields", "unset"]);
        deviceId = change.state.deviceId;
        const entry = entries.get(deviceId);
        if (!entry) reject("");
        if (seen.has(deviceId)) reject("", "duplicate-id");
        if (entry.order < order) reject("");
        seen.add(deviceId);
        order = entry.order;
        states.push(validateState(change.state, deviceId));
        array(change.writes, "");
        for (const row of change.writes) write(draft, entry, row, turn.tick);
        array(change.messages, "");
        if (change.messages.length) {
          const allowed = new Set(entry.peers.map((peer) => peer.deviceId));
          const incoming = delivery.get(deviceId) ?? empty;
          for (const message of incoming) allowed.add(message.from.deviceId);
          if (!incoming.length && last.has(deviceId)) allowed.add(last.get(deviceId).from.deviceId);
          for (const [sequence, message] of change.messages.entries()) {
            queue.push(validateMessage(message, deviceId, allowed, turn.tick, sequence));
          }
        }
      }
    } catch (error) {
      if (!(error instanceof InvalidCircuit)) throw error;
      return fault(error.message, { ...(isId(deviceId) && { deviceId }), tick: turn.tick + 1 });
    }

    const outputs = new Map();
    for (const [id, networks] of draft) {
      const tables = new Map();
      outputs.set(id, tables);
      for (const [networkId, { held, pulses }] of networks) {
        const table = new Map(held);
        for (const bucket of pulses.values()) {
          for (const [key, { signal, constant }] of bucket) run.add(table, key, signal, constant);
        }
        tables.set(networkId, table);
      }
    }

    return { ok: true, value: { delivery, draft, states, outputs, queue: Object.freeze(queue) } };
  }

  async function evaluate(turn, version, signal, beforeDecision) {
    const networks = [...dirtyInputs].map((networkId) => ({
      networkId,
      signals: queries.getSignals(networkId).value.map(({ signal, constant: value }) => ({ signal, value })),
    }));
    const result = await call(executor, "evaluate", turn, { base: version, networks, inbox: run.queue });
    if (!result.ok && lostCodes.has(result.error.code)) return { ...result, lost: true };

    let staged = result;
    if (result.ok) {
      try {
        staged = stage(result.value, turn);
      } catch (error) {
        if (!(error instanceof InvalidCircuit)) throw error;
        staged = fault(error.message);
      }
    }

    if (beforeDecision && !(await beforeDecision())) return { ...fault("worker-lost"), lost: true };
    if (!staged.ok || signal?.aborted) {
      const discarded = await call(executor, "discard", turn);
      if (discarded.ok && discarded.value === null) {
        return staged.ok ? { ok: true, value: null } : staged;
      }
      if (!discarded.ok && lostCodes.has(discarded.error.code)) return { ...discarded, lost: true };
      return { ...fault("outcome-unknown"), lost: true };
    }
    const committed = await call(executor, "commit", turn, version + 1);
    if (!committed.ok && lostCodes.has(committed.error.code)) return { ...committed, lost: true };
    if (!committed.ok || committed.value !== null) return { ...fault("outcome-unknown"), lost: true };
    return staged;
  }

  function accept({ draft, delivery }, changes) {
    for (const [deviceId, networks] of draft) {
      const accepted = ports.get(deviceId) ?? new Map();
      for (const [networkId, { current, held, pulses }] of networks) {
        if (current) {
          for (const expiry of current.pulses.keys()) {
            const pending = expirations.get(expiry);
            pending.delete(current);
            if (!pending.size) expirations.delete(expiry);
          }
        }
        const next = { deviceId, networkId, held, pulses };
        if (held.size || pulses.size) accepted.set(networkId, next);
        else accepted.delete(networkId);
        for (const expiry of pulses.keys()) {
          if (!expirations.has(expiry)) expirations.set(expiry, new Set());
          expirations.get(expiry).add(next);
        }
      }
      if (accepted.size) ports.set(deviceId, accepted);
      else ports.delete(deviceId);
    }
    for (const [deviceId, messages] of delivery) last.set(deviceId, messages.at(-1));
    dirtyInputs = new Set(changes.filter(({ networkId, previous, total }) =>
      previous !== total && inputIds.has(networkId)).map(({ networkId }) => networkId));
  }

  return { ok: true, value: { evaluate, accept } };
}
