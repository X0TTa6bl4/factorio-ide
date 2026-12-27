import { array, checkSignal, fields, isI32, isId, record, reject } from "./validation.js";

// У каждого снимка своя копия. При записи один набор seen на все поля
// отсекает и циклы, и повторно использованные изменяемые узлы.
export function copyData(value, seen = new WeakSet(), immutable = false) {
  if (value === null || typeof value === "string" || typeof value === "boolean" ||
      Number.isFinite(value)) return value;
  if (typeof value !== "object" || seen.has(value)) reject("", "invalid-state");
  seen.add(value);
  let result;
  if (Array.isArray(value)) {
    array(value, "");
    result = value.map((item) => copyData(item, seen, immutable));
  } else {
    record(value, "");
    result = Object.create(null);
    for (const key of Object.keys(value)) result[key] = copyData(value[key], seen, immutable);
  }
  // Неизменяемая почта может встречаться и в getAll, и в getNew.
  // Удаляем узел после обхода, поэтому циклы всё равно запрещены.
  if (Object.isFrozen(value)) seen.delete(value);
  return immutable ? Object.freeze(result) : result;
}

export function sameData(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" ||
      Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && sameData(a[key], b[key]));
}

export function channel(signal) {
  fields(signal, "", ["type", "name", "quality"]);
  checkSignal(signal, "");
  if (!isId(signal.quality)) reject("");
  return { type: signal.type, name: signal.name, quality: signal.quality };
}

export function signalKey(signal) {
  const { type, name, quality } = channel(signal);
  return JSON.stringify([type, name, quality]);
}

function table(signals) {
  array(signals, "");
  const values = new Map();
  for (const row of signals) {
    fields(row, "", ["signal", "value"]);
    const key = signalKey(row.signal);
    if (!isI32(row.value) || !row.value || values.has(key)) reject("");
    values.set(key, row.value);
  }
  return { values, signals: copyData(signals, new WeakSet(), true) };
}

export function mirror(previous, updates, inputs) {
  array(updates, "");
  const networks = new Map(previous);
  const replaced = new Set();
  for (const update of updates) {
    fields(update, "", ["networkId", "signals"]);
    const { networkId, signals } = update;
    if (!isId(networkId) || replaced.has(networkId)) reject("");
    replaced.add(networkId);
    if (inputs.has(networkId)) networks.set(networkId, table(signals));
  }
  for (const id of inputs) if (!networks.has(id)) reject("");
  return networks;
}

export function receive(inbox, tick, entries) {
  array(inbox, "");
  const delivery = new Map();
  const sent = new Map();
  for (const message of inbox) {
    fields(message, "", ["from", "to", "sentTick", "deliveryTick", "sequence", "type", "data"]);
    fields(message.from, "", ["deviceId"]);
    fields(message.to, "", ["deviceId"]);
    const { from, to, sequence } = message;
    if (!entries.has(from.deviceId) || !entries.has(to.deviceId) ||
        !tick || message.sentTick !== tick - 1 || message.deliveryTick !== tick ||
        !Number.isSafeInteger(sequence) || sequence < 0 || !isId(message.type)) reject("");
    if (!sent.has(from.deviceId)) sent.set(from.deviceId, new Set());
    const numbers = sent.get(from.deviceId);
    if (numbers.has(sequence)) reject("");
    numbers.add(sequence);
    if (!delivery.has(to.deviceId)) delivery.set(to.deviceId, []);
    delivery.get(to.deviceId).push(copyData(message, new WeakSet(), true));
  }
  for (const messages of delivery.values()) {
    messages.sort((a, b) => {
      if (a.from.deviceId === b.from.deviceId) return a.sequence - b.sequence;
      return a.from.deviceId < b.from.deviceId ? -1 : 1;
    });
    Object.freeze(messages);
  }
  return delivery;
}
