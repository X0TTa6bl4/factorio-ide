import { getCircuitData } from "./circuit.js";
import { isI32 } from "./validation.js";

const runs = new WeakMap();

function ok(value) {
  return { ok: true, value };
}

function sum(value, delta) {
  return (value + delta) | 0;
}

function put(table, key, signal, constant) {
  if (constant === 0) table.delete(key);
  else table.set(key, Object.freeze({ signal, constant }));
}

function add(table, key, signal, constant) {
  const previous = table.get(key)?.constant ?? 0;
  put(table, key, signal, sum(previous, constant));
}

function counts(table) {
  return Object.freeze(table ? [...table.values()] : []);
}

function* constantCounts(device) {
  if (Object.hasOwn(device, "signals")) {
    yield* device.signals;
    return;
  }
  for (const [section, bank] of device.sections.entries()) {
    if (!bank.active) continue;
    for (const [filter, { signal, min }] of bank.filters.entries()) {
      yield { signal, constant: min * bank.multiplier, section, filter };
    }
  }
}

/** @internal Доступ к исполнению по результату initialize, без выдачи таблиц. */
export function getNetworkRun(queries) {
  return runs.get(queries);
}

export function initialize(circuit) {
  const data = getCircuitData(circuit);
  if (!data) return { ok: false, error: { code: "invalid-input", path: "/circuit", retryable: false } };

  let tick = 0;
  const outputs = new Map();
  const totals = new Map();

  function valueAt(networkId, key) {
    return totals.get(networkId)?.get(key)?.constant ?? 0;
  }

  function sumOn(inputs, key) {
    let total = 0;
    for (const id of inputs) total = sum(total, valueAt(id, key));
    return total;
  }

  function scalar(operand) {
    return operand.constant ?? sumOn(operand.inputs, operand.key);
  }

  function channelsOn(inputs) {
    const channels = new Map();
    for (const id of inputs) {
      const table = totals.get(id);
      if (!table) continue;
      for (const [key, row] of table) channels.set(key, row.signal);
    }
    return channels;
  }

  function* present(inputs) {
    for (const [key, signal] of channelsOn(inputs)) {
      const constant = sumOn(inputs, key);
      if (constant !== 0) yield { key, signal, constant };
    }
  }

  // Один путь публикации для начальных выходов и для последующих тиков.
  // Собираем по одной строке на затронутый канал, включая взаимное погашение.
  function publish(writes) {
    const touched = new Map();
    const changes = [];
    for (const [device, table] of writes) {
      const before = outputs.get(device.id);
      const keys = new Set(table.keys());
      if (before) {
        for (const key of before.keys()) keys.add(key);
      }

      for (const key of keys) {
        const old = before?.get(key);
        const next = table.get(key);
        const delta = (next?.constant ?? 0) - (old?.constant ?? 0);
        if (delta === 0) continue;

        for (const networkId of device.output) {
          if (!touched.has(networkId)) touched.set(networkId, new Map());
          const byKey = touched.get(networkId);
          let row = byKey.get(key);
          if (!row) {
            const previous = valueAt(networkId, key);
            row = { networkId, key, signal: (next ?? old).signal, previous, total: previous };
            byKey.set(key, row);
            changes.push(row);
          }
          row.total = sum(row.total, delta);
        }
      }
    }

    // Все вычисления завершены. В этой секции нет ожиданий или внешних вызовов.
    for (const [device, table] of writes) {
      if (table.size) outputs.set(device.id, table);
      else outputs.delete(device.id);
    }
    for (const { networkId, key, signal, total } of changes) {
      if (!totals.has(networkId)) totals.set(networkId, new Map());
      put(totals.get(networkId), key, signal, total);
    }
    return changes;
  }

  const initial = new Map();
  for (const [i, device] of data.devices.entries()) {
    if (device.type !== "constant" || !device.enabled) continue;
    const table = new Map();
    for (const { signal, constant, section, filter } of constantCounts(device)) {
      // Произведение проверяем до сложения по int32. Правило округления не подтверждено.
      if (!isI32(constant)) {
        const path = `/devices/${i}/sections/${section}/filters/${filter}/min`;
        return { ok: false, error: { code: "unsupported-case", path, retryable: false } };
      }
      const key = data.resolveChannel(signal);
      if (!key.ok) return key;
      add(table, key.value, signal, constant);
    }
    if (table.size) initial.set(device, table);
  }
  publish(initial);

  function advance(writes) {
    const changes = publish(writes);
    tick++;
    return changes;
  }

  function read(networkId, channel) {
    const network = circuit.getNetwork(networkId);
    if (!network.ok) return network;
    const key = data.resolveChannel(channel);
    if (!key.ok) return key;
    return ok(valueAt(networkId, key.value));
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
      deviceId, tick, fields: Object.freeze({}), outputs: counts(outputs.get(deviceId)),
    }));
  }

  const queries = Object.freeze({ read, getSignals, getContributions, getDeviceState });
  runs.set(queries, Object.freeze({
    data, scalar, sumOn, channelsOn, present, add, advance, get tick() { return tick; },
  }));
  return ok(queries);
}
