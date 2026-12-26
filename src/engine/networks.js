import { getCircuitData } from "./circuit.js";

function ok(value) {
  return { ok: true, value };
}

// Одинаковое сложение int32 для повторов внутри устройства и суммы в сети.
// Нулевые значения отсутствуют в таблице, собственные вклады хранятся на выходах.
function add(table, key, signal, delta) {
  const previous = table.get(key)?.constant ?? 0;
  const constant = (previous + delta) | 0;
  if (constant === 0) table.delete(key);
  else table.set(key, Object.freeze({ signal, constant }));
}

function counts(table) {
  return Object.freeze(table ? [...table.values()] : []);
}

export function initialize(circuit) {
  const data = getCircuitData(circuit);
  if (!data) return { ok: false, error: { code: "invalid-input", path: "/circuit", retryable: false } };

  const outputs = new Map();
  const totals = new Map();
  for (const device of data.devices) {
    if (device.type !== "constant" || !device.enabled) continue;
    const table = new Map();
    for (const { signal, constant } of device.signals) {
      const key = data.resolveChannel(signal);
      if (!key.ok) return key;
      add(table, key.value, signal, constant);
    }
    if (!table.size) continue;

    outputs.set(device.id, table);
    for (const networkId of device.output) {
      if (!totals.has(networkId)) totals.set(networkId, new Map());
      const sums = totals.get(networkId);
      for (const [key, count] of table) add(sums, key, count.signal, count.constant);
    }
  }

  function read(networkId, channel) {
    const network = circuit.getNetwork(networkId);
    if (!network.ok) return network;
    const key = data.resolveChannel(channel);
    if (!key.ok) return key;
    return ok(totals.get(networkId)?.get(key.value)?.constant ?? 0);
  }

  function getSignals(networkId) {
    const network = circuit.getNetwork(networkId);
    if (!network.ok) return network;
    return ok(counts(totals.get(networkId)));
  }

  function getContributions(networkId, channel) {
    const connections = circuit.getConnections(networkId);
    if (!connections.ok) return connections;
    const key = data.resolveChannel(channel);
    if (!key.ok) return key;

    const parts = [];
    for (const { deviceId, directions } of connections.value) {
      if (!directions.includes("out")) continue;
      const count = outputs.get(deviceId)?.get(key.value);
      if (count) parts.push(Object.freeze({ deviceId, value: count.constant }));
    }
    return ok(Object.freeze(parts));
  }

  function getDeviceState(deviceId) {
    const device = circuit.getCombinator(deviceId);
    if (!device.ok) return device;
    return ok(Object.freeze({
      deviceId, tick: 0, fields: Object.freeze({}), outputs: counts(outputs.get(deviceId)),
    }));
  }

  return ok(Object.freeze({ read, getSignals, getContributions, getDeviceState }));
}
