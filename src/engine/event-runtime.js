import { array, fields, isId } from "./validation.js";
import { validateProgram } from "./event-program.js";
import { invoke, EventFault } from "./event-context.js";
import { copyData, mirror, receive, sameData } from "./event-data.js";

const success = (value) => ({ ok: true, value });
const fault = (code, detail) => ({ ok: false, error: { code, retryable: false, ...detail } });
const denied = () => fault("forbidden-operation");
const synchronous = (fn) => typeof fn === "function" && Object.getPrototypeOf(fn) === Function.prototype &&
  !/^class\b/.test(Function.prototype.toString.call(fn));

// Здесь нет Definition. Проверку её портов и Facts выполняет Circuit до запуска.
// Для гостя допустимы только связи и участники из подтверждённой подготовки.
function bindings(program) {
  const ids = new Set();
  const networks = new Map();
  const inputs = new Set();
  for (const entry of program.entries) {
    ids.add(entry.deviceId);
    for (const { networkId, path, directions } of entry.networks) {
      if (!networks.has(networkId)) networks.set(networkId, { color: path.startsWith("r.") ? "red" : "green" });
      if (directions.includes("in")) inputs.add(networkId);
    }
  }
  const { entriesByDevice } = validateProgram(program, "/program", networks, ids, ids);
  if (!ids.size || ids.size !== program.entries.length) throw new EventFault("forbidden-operation");
  return { entries: entriesByDevice, inputs };
}

// Снять ссылки на обе функции каждой строки до первого вызова init.
// Порядок записей утверждён поставщиком вместе с порядком устройств.
function functions(table, entries) {
  array(table, "");
  if (table.length !== entries.length) throw new EventFault("forbidden-operation");
  return entries.map((entry, i) => {
    const row = table[i];
    fields(row, "", ["entry", "deviceId", "init", "main"]);
    if (row.entry !== entry.entry || row.deviceId !== entry.deviceId ||
        !synchronous(row.init) || !synchronous(row.main)) throw new EventFault("forbidden-operation");
    return { entry, init: row.init, main: row.main };
  });
}

export function createEventRuntime(trusted, received, profile, sourceOf) {
  let program;
  let links;
  try {
    if (!sameData(trusted, received)) return denied();
    program = copyData(trusted, new WeakSet(), true);
    links = bindings(program);
  } catch {
    return denied();
  }
  const { constructorBudget, stepBudget } = profile;
  if (![constructorBudget, stepBudget].every((n) => Number.isSafeInteger(n) && n > 0)) {
    return fault("invalid-input");
  }

  let bodies;
  let accepted;
  let pending;

  function failed(error, entry, tick) {
    const code = error instanceof EventFault ? error.message : "script-error";
    const source = sourceOf(error, entry.sectionId);
    return fault(code, { deviceId: entry.deviceId, tick, ...(source && { source }) });
  }

  function prepare(events, runId, seed) {
    if (bodies || !isId(seed)) return fault("invalid-input");
    try {
      bodies = functions(events, program.entries);
    } catch {
      return denied();
    }
    const states = new Map();
    const frame = { seed, phase: "constructor", tick: 0, budget: constructorBudget };
    for (const { entry, init } of bodies) {
      try {
        states.set(entry.deviceId, invoke(init, entry, null, frame).state);
      } catch (error) {
        return failed(error, entry, 0);
      }
    }
    accepted = { runId, seed, states, networks: new Map(), last: new Map(), version: 0, tick: 0 };
    return success([...states.values()]);
  }

  function evaluate(turn, inputs) {
    if (!accepted || turn.runId !== accepted.runId || turn.tick !== accepted.tick) return fault("stale");
    if (pending) return fault("busy");
    // При доменном отказе остаётся только идентичность попытки для discard.
    pending = { turn: { ...turn } };
    if (inputs.base !== accepted.version) return fault("base-mismatch");
    const { states, last, seed, tick } = accepted;
    let networks;
    let delivery;
    try {
      networks = mirror(accepted.networks, inputs.networks, links.inputs);
      delivery = receive(inputs.inbox, tick, links.entries);
    } catch {
      return fault("invalid-input");
    }
    const frame = { seed, tick, states, last, networks, delivery,
      entries: links.entries, phase: "step", budget: stepBudget };
    const next = { ...accepted, networks, states: new Map(states), last: new Map(last),
      version: accepted.version + 1, tick: tick + 1 };
    const changes = [];
    for (const { entry, main } of bodies) {
      const { deviceId } = entry;
      const previous = states.get(deviceId);
      try {
        const change = invoke(main, entry, previous, frame);
        if (change.writes.length || change.messages.length || !sameData(change.state, previous)) {
          changes.push(change);
          next.states.set(deviceId, change.state);
        }
        if (delivery.has(deviceId)) next.last.set(deviceId, delivery.get(deviceId).at(-1));
      } catch (error) {
        return failed(error, entry, tick + 1);
      }
    }
    pending.next = next;
    return success({ ...turn, changes });
  }

  function commit(turn, newVersion) {
    if (!pending || !sameData(turn, pending.turn)) return fault("stale");
    if (!pending.next || pending.next.version !== newVersion) return fault("invalid-input");
    accepted = pending.next;
    pending = undefined;
    return success(null);
  }

  function discard(turn) {
    if (!pending || !sameData(turn, pending.turn)) return fault("stale");
    pending = undefined;
    return success(null);
  }

  return success(Object.freeze({ prepare, evaluate, commit, discard }));
}
