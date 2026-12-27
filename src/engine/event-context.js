import { channel, copyData, signalKey } from "./event-data.js";
import { randomUnit } from "./random.js";
import { fields, isI32, isId } from "./validation.js";

const serviceKeys = new Set(["tick", "random", "randomInt", "messages", "send"]);
const forbiddenKeys = new Set(["constructor", "prototype", "__proto__"]);
const empty = Object.freeze([]);
const api = (methods) => Object.freeze(Object.assign(Object.create(null), methods));

export class EventFault extends Error {}

function allowedKey(object, key) {
  if (typeof key !== "string" && !Number.isSafeInteger(key) || forbiddenKeys.has(key)) return false;
  if (!object || typeof object !== "object" && typeof object !== "string") return false;
  const proto = Object.getPrototypeOf(object);
  if (proto !== null && proto !== Object.prototype && proto !== Array.prototype && proto !== String.prototype) {
    return false;
  }
  const own = Object.getOwnPropertyDescriptor(object, key);
  return own?.enumerable && "value" in own && typeof own.value !== "function";
}

function snapshot(deviceId, self) {
  const values = Object.create(null);
  const unset = [];
  const seen = new WeakSet();
  if (Object.getPrototypeOf(self) !== null) throw new EventFault("invalid-state");
  for (const key of Reflect.ownKeys(self)) {
    if (serviceKeys.has(key)) continue;
    const own = Object.getOwnPropertyDescriptor(self, key);
    if (!isId(key) || !own.enumerable || !("value" in own)) throw new EventFault("invalid-state");
    if (own.value === undefined) unset.push(key);
    else values[key] = copyData(own.value, seen, true);
  }
  return Object.freeze({ deviceId, fields: Object.freeze(values), unset: Object.freeze(unset) });
}

// Вызов получает только свои поля. Никакие служебные данные, включая
// остаток, ссылки на снимок и коллекции операций, не входят в ctx.
export function invoke(body, entry, previous, frame) {
  const { tick, seed, phase, budget } = frame;
  const { deviceId } = entry;
  const self = previous ? copyData(previous.fields) : Object.create(null);
  for (const key of previous?.unset ?? empty) self[key] = undefined;
  const writes = [];
  const messages = [];
  const addresses = new WeakSet();
  const incoming = frame.delivery?.get(deviceId) ?? empty;
  const latest = incoming.at(-1) ?? null;
  const last = latest ?? frame.last?.get(deviceId) ?? null;
  for (const message of incoming) addresses.add(message.from);
  if (last) addresses.add(last.from);

  let remaining = budget;
  let randomIndex = 0;
  let failure;
  let active = true;
  function fail(code = "forbidden-operation") {
    failure ??= new EventFault(code);
    throw failure;
  }
  function step() {
    if (!active || phase !== "step" || failure) fail();
  }
  function charge() {
    if (!active || failure) fail();
    if (remaining === 0) fail("budget-exceeded");
    remaining--;
  }
  function random() {
    if (!active || failure) fail();
    return randomUnit({ seed, phase, tick, deviceId, index: randomIndex++ });
  }
  function randomInt(min, max) {
    if (!isI32(min) || !isI32(max) || min > max) fail("invalid-input");
    return min + Math.floor(random() * (max - min + 1));
  }
  function resolvePeer(path) {
    step();
    const peer = entry.peers.find((item) => item.path === path);
    if (!peer) fail();
    return peer.deviceId;
  }
  function send(address, envelope) {
    step();
    if (!addresses.has(address)) fail();
    try {
      fields(envelope, "", ["type"], ["data"]);
      if (!isId(envelope.type)) fail();
      const data = Object.hasOwn(envelope, "data") ? copyData(envelope.data) : null;
      messages.push({ from: { deviceId }, to: { deviceId: address.deviceId },
        sentTick: tick, deliveryTick: tick + 1, sequence: messages.length, type: envelope.type, data });
    } catch {
      fail("invalid-state");
    }
  }

  function network(path) {
    step();
    const binding = entry.networks.find((item) => item.path === path);
    if (!binding) fail();
    const { networkId, directions } = binding;
    function permit(direction) {
      step();
      if (!directions.includes(direction)) fail();
    }
    function write(op, signal, value, duration) {
      permit("out");
      if (!isI32(value) || op === "pulse" && (!Number.isSafeInteger(duration) || duration < 1)) fail("invalid-input");
      try {
        const row = { networkId, op, signal: channel(signal), value };
        if (op === "pulse") row.duration = duration;
        writes.push(row);
      } catch {
        fail();
      }
    }
    return api({
      get(signal) {
        permit("in");
        try {
          return frame.networks.get(networkId).values.get(signalKey(signal)) ?? 0;
        } catch {
          fail();
        }
      },
      read() {
        permit("in");
        return frame.networks.get(networkId).signals;
      },
      set(signal, value = 1) {
        write("set", signal, value);
      },
      pulse(signal, value, duration = 1) {
        write("pulse", signal, value, duration);
      },
      clear(...args) {
        permit("out");
        if (args.length) fail("invalid-input");
        writes.push({ networkId, op: "clear" });
      },
    });
  }

  const mail = api({
    getAll() { step(); return incoming; },
    getNew() { step(); return latest; },
    getLast() { step(); return last; },
  });
  Object.defineProperties(self, {
    tick: { value: tick },
    messages: { get() { step(); return mail; } },
    send: { value: send },
    random: { value: random },
    randomInt: { value: randomInt },
  });
  const context = api({
    self, charge, network,
    key(object, key) {
      if (!active || failure || object === context || !allowedKey(object, key)) fail();
      return key;
    },
    peer(path) {
      const address = Object.freeze({ deviceId: resolvePeer(path) });
      addresses.add(address);
      return address;
    },
    public(path, name) {
      const id = resolvePeer(path);
      if (!frame.entries.get(id).publicFields.includes(name)) fail();
      const values = frame.states.get(id).fields;
      return Object.hasOwn(values, name) ? copyData(values[name], new WeakSet(), true) : undefined;
    },
  });

  try {
    if (body(context) !== undefined) fail();
    if (failure) throw failure;
  } catch (error) {
    throw failure ?? error;
  } finally {
    active = false;
  }
  try {
    return { state: snapshot(deviceId, self), writes, messages };
  } catch {
    throw new EventFault("invalid-state");
  }
}
