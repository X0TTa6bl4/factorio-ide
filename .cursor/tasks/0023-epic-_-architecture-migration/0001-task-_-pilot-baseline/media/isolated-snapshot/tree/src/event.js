/** EventCombinator: синхронный сценарий поверх транзакции тика. */

import { addressId, focusAddress } from "./event-addresses.js";
import { ConfigError, RuntimeError } from "./errors.js";
import { cloneConfigJson, cloneRuntimeJson } from "./json-value.js";
import { readSignalCount } from "./signal-count.js";
import { channelKey } from "./signal-token.js";
import { TrainEvent } from "./train-event.js";
import {
  addToTable,
  createTable,
  presentTable,
  readTable,
} from "./signal-table.js";

const ALLOWED = new Set(["state"]);
const MESSAGE_KEYS = ["type", "data"];
const sessions = new WeakMap();
const storedState = new WeakMap();
const declaredFields = new WeakMap();
const instanceCore = new WeakMap();
const activeSessions = [];

function core(device) {
  return instanceCore.get(device) ?? device;
}

function bagOf(device) {
  const real = core(device);
  const session = sessions.get(real);
  return session ? session.state : storedState.get(real);
}

function scriptApi(target, prop) {
  let object = target;
  while (object) {
    const desc = Object.getOwnPropertyDescriptor(object, prop);
    if (desc) return typeof desc.value === "function" || Boolean(desc.get || desc.set);
    object = Object.getPrototypeOf(object);
  }
  return false;
}

function useBag(target, prop, fields) {
  if (typeof prop !== "string" || prop === "state") return false;
  if (scriptApi(target, prop) || Object.hasOwn(target, prop)) return false;
  if (fields.has(prop)) return true;
  return sessions.has(target);
}

function writeBagValue(target, prop, value) {
  const bag = bagOf(target);
  if (!bag || typeof bag !== "object") fail("inactive-script", "Поле доступно у экземпляра блока");
  bag[prop] = sessions.has(target) ? cloneRuntimeJson(value) : cloneConfigJson(value);
}

function fieldProxy(names) {
  const fields = new Set(names);
  return {
    get(target, prop, receiver) {
      if (prop === "state") {
        if (sessions.has(target)) fail("retired-state", "Поля блока читаются как this.<имя>");
        return storedState.get(target);
      }
      if (useBag(target, prop, fields)) return bagOf(target)?.[prop];
      return Reflect.get(target, prop, receiver);
    },
    set(target, prop, value, receiver) {
      if (prop === "state") {
        if (sessions.has(target)) fail("retired-state", "Поля блока читаются как this.<имя>");
        storedState.set(target, cloneConfigJson(value));
        return true;
      }
      if (useBag(target, prop, fields)) {
        writeBagValue(target, prop, value);
        return true;
      }
      return Reflect.set(target, prop, value, receiver);
    },
  };
}

export function bindDeclaredFields(Class, names) {
  if (typeof Class !== "function") {
    throw new ConfigError("invalid-script", "Поля задаются классу блока");
  }
  const list = [];
  const seen = new Set();
  for (const name of Array.isArray(names) ? names : []) {
    if (typeof name !== "string" || seen.has(name)) continue;
    seen.add(name);
    list.push(name);
  }
  declaredFields.set(Class, list);
}

function fail(code, message) {
  throw new RuntimeError(code, message);
}

function plain(value, code, message) {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(code, message);
}

function exactKeys(value, allowed, code, message) {
  const keys = Object.keys(value);
  if (keys.length !== allowed.length || allowed.some((key) => !Object.hasOwn(value, key))) {
    fail(code, message);
  }
}

function sessionOf(device) {
  const session = sessions.get(core(device));
  if (!session) fail("inactive-script", "Метод сценария доступен только во время init, before, after и main");
  return session;
}

function countsFrom(signals, profile) {
  if (!Array.isArray(signals)) fail("invalid-output", "signals должен быть массивом");
  const table = createTable();
  for (const entry of signals) {
    const count = readSignalCount(entry, profile);
    addToTable(table, count.signal, count.constant);
  }
  return table;
}

function readDuration(duration) {
  if (!Number.isSafeInteger(duration) || duration < 1) {
    fail("invalid-pulse", "Длительность импульса должна быть целым числом от 1");
  }
  return duration;
}

function readPayload(message) {
  plain(message, "invalid-message", "Сообщение должно быть объектом {type, data}");
  exactKeys(message, MESSAGE_KEYS, "invalid-message", "Сообщение содержит только type и data");
  if (typeof message.type !== "string" || message.type.length === 0) {
    fail("invalid-message", "Тип сообщения должен быть непустой строкой");
  }
  return { type: message.type, data: cloneRuntimeJson(message.data) };
}

function freezeJson(value) {
  if (!value || typeof value !== "object") return value;
  Object.freeze(value);
  const items = Array.isArray(value) ? value : Object.values(value);
  for (const item of items) freezeJson(item);
  return value;
}

function freezeMessages(messages) {
  const list = Array.isArray(messages) ? messages : [];
  const frozen = list.map((message) => Object.freeze({
    from: message.from,
    to: message.to,
    sentTick: message.sentTick,
    deliveryTick: message.deliveryTick,
    sequence: message.sequence,
    type: message.type,
    data: freezeJson(cloneRuntimeJson(message.data)),
  }));
  return Object.freeze(frozen);
}

function inboxOf(messages, lastMessage) {
  const fresh = freezeMessages(messages);
  const lastNew = fresh.length > 0 ? fresh[fresh.length - 1] : null;
  const last = lastNew ?? (lastMessage ? freezeMessages([lastMessage])[0] : null);
  return Object.freeze({
    getNew() {
      return lastNew;
    },
    getLast() {
      return last;
    },
    getAll() {
      return fresh;
    },
  });
}

function recipientId(session, target) {
  const direct = session.ids.get(target);
  if (typeof direct === "string") return direct;
  const addressed = addressId(target);
  if (typeof addressed !== "string") return null;
  for (const id of session.ids.values()) {
    if (id === addressed) return addressed;
  }
  return null;
}

function wireOp(session, id) {
  let wire = session.wireOps.get(id);
  if (!wire) {
    wire = { held: null, touched: false, clear: false, pulses: [] };
    session.wireOps.set(id, wire);
  }
  return wire;
}

function assignCount(table, signal, value, profile) {
  const count = readSignalCount({ signal, constant: value }, profile);
  const key = channelKey(count.signal);
  if (count.constant === 0) {
    table.delete(key);
    return;
  }
  table.set(key, { token: count.signal, value: count.constant });
}

function networkCatalog(view, profile) {
  const map = new Map();
  const list = view && Array.isArray(view.networks) ? view.networks : [];
  for (const item of list) {
    if (!item || typeof item.name !== "string" || typeof item.id !== "string") continue;
    map.set(item.name, {
      id: item.id,
      color: item.color,
      signals: countsFrom(Array.isArray(item.signals) ? item.signals : [], profile),
      held: countsFrom(Array.isArray(item.held) ? item.held : [], profile),
    });
  }
  return map;
}

function openWire(name) {
  const session = activeSessions.at(-1);
  if (!session) fail("inactive-script", "Network доступен только во время init, before, after и main");
  if (typeof name !== "string" || name === "") {
    fail("unknown-network", "Имя сети должно быть непустой строкой");
  }
  const wire = session.networks.get(name);
  if (!wire) fail("unknown-network", `Сеть ${name} не входит в область сценария`);
  return { session, wire };
}

function requireNetworkRead(session) {
  if (session.phase === "init") fail("forbidden-read", "init не читает входные сети");
}

function heldTable(session, wire) {
  const op = wireOp(session, wire.id);
  if (!op.touched) {
    op.held = cloneTable(wire.held);
    op.touched = true;
  }
  return op.held;
}

function networkApi(name) {
  return {
    get(signal) {
      const { session, wire } = openWire(name);
      requireNetworkRead(session);
      return readTable(wire.signals, signal);
    },
    read() {
      const { session, wire } = openWire(name);
      requireNetworkRead(session);
      const rows = presentTable(wire.signals)
        .map((entry) => Object.freeze({ signal: entry.signal, constant: entry.constant }));
      return Object.freeze(rows);
    },
    set(signal, value = 1) {
      const { session, wire } = openWire(name);
      assignCount(heldTable(session, wire), signal, value, session.profile);
    },
    pulse(signal, value, duration = 1) {
      const { session, wire } = openWire(name);
      const length = readDuration(duration);
      const table = createTable();
      assignCount(table, signal, value, session.profile);
      wireOp(session, wire.id).pulses.push({ signals: presentTable(table), duration: length });
    },
    clear() {
      const { session, wire } = openWire(name);
      const op = wireOp(session, wire.id);
      op.held = createTable();
      op.touched = true;
      op.clear = true;
      op.pulses = [];
    },
  };
}

/** Имя провода раздела: методы читают снимок фазы и пишут вклад текущего сценария. */
export const Network = new Proxy(Object.create(null), {
  get(_target, property) {
    if (typeof property !== "string" || property === "then") return undefined;
    return networkApi(property);
  },
  has() {
    return false;
  },
  ownKeys() {
    return [];
  },
  getOwnPropertyDescriptor() {
    return undefined;
  },
});

function compareId(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}


function isThenable(value) {
  return Boolean(value)
    && (typeof value === "object" || typeof value === "function")
    && typeof value.then === "function";
}

function shownPhase(phase) {
  if (phase === "step" || phase === "main") return "main";
  if (phase === "init" || phase === "before" || phase === "after") return phase;
  return "";
}

function annotate(error, id, tick, phase) {
  const shown = shownPhase(phase);
  if (error instanceof ConfigError || error instanceof RuntimeError) {
    if (!Object.hasOwn(error, "deviceId")) error.deviceId = id;
    if (!Object.hasOwn(error, "tick")) error.tick = tick;
    if (shown && !Object.hasOwn(error, "phase")) error.phase = shown;
    return error;
  }
  const text = error instanceof Error ? error.message : String(error);
  const wrapped = new RuntimeError("script-error", text ? `Сценарий ${id} на тике ${tick}: ${text}` : "Сценарий остановился. Причина не распознана; проверьте init, before и after.");
  wrapped.deviceId = id;
  wrapped.tick = tick;
  if (shown) wrapped.phase = shown;
  wrapped.cause = error;
  return wrapped;
}

function finish(session, id) {
  const patch = {
    id,
    state: cloneRuntimeJson(session.state),
  };
  const clearWires = [];
  const heldWires = [];
  const pulses = [];
  const wireIds = [...session.wireOps.keys()].sort(compareId);
  for (const wireId of wireIds) {
    const wire = session.wireOps.get(wireId);
    if (wire.clear) clearWires.push(wireId);
    if (wire.touched) heldWires.push({ id: wireId, signals: presentTable(wire.held) });
    for (const pulse of wire.pulses) {
      pulses.push({ id: wireId, signals: pulse.signals, duration: pulse.duration });
    }
  }
  if (clearWires.length > 0) patch.clear = { wires: clearWires };
  if (heldWires.length > 0) patch.held = { wires: heldWires };
  if (pulses.length > 0) patch.pulses = pulses;
  if (session.sends.length > 0) patch.send = session.sends;
  return patch;
}

export class EventCombinator {
  static get Train() {
    return TrainEvent;
  }

  constructor(config) {
    if (!config || typeof config !== "object" || Array.isArray(config)) {
      throw new ConfigError("invalid-event-config", "EventCombinator принимает объект настроек");
    }
    for (const key of Object.keys(config)) {
      if (!ALLOWED.has(key)) {
        throw new ConfigError("invalid-event-config", `Неизвестный параметр ${key}`);
      }
    }
    storedState.set(this, Object.hasOwn(config, "state") ? cloneConfigJson(config.state) : {});
    const names = declaredFields.get(new.target);
    if (!names) return;
    const proxy = new Proxy(this, fieldProxy(names));
    instanceCore.set(proxy, this);
    return proxy;
  }

  get state() {
    const real = core(this);
    const session = sessions.get(real);
    return session ? session.state : storedState.get(real);
  }

  set state(value) {
    const real = core(this);
    const session = sessions.get(real);
    if (session) {
      session.state = cloneRuntimeJson(value);
      return;
    }
    storedState.set(real, cloneConfigJson(value));
  }

  get tick() {
    return sessionOf(this).tick;
  }

  set tick(value) {
    void value;
    fail("readonly", "tick доступен только для чтения");
  }

  get nextTick() {
    return sessionOf(this).nextTick;
  }

  set nextTick(value) {
    void value;
    fail("readonly", "nextTick доступен только для чтения");
  }

  get messages() {
    return sessionOf(this).messages;
  }

  set messages(value) {
    void value;
    fail("readonly", "messages доступны только для чтения");
  }

  init() {}

  main() {}

  send(target, message) {
    const session = sessionOf(this);
    if (session.phase === "init") fail("forbidden-send", "init не отправляет сообщения");
    const id = recipientId(session, target);
    if (id === null) {
      fail("invalid-message", "Получатель сообщения должен быть событийным блоком этого прогона");
    }
    const payload = readPayload(message);
    session.sends.push({ to: id, type: payload.type, data: payload.data });
  }
}

function cloneTable(table) {
  const copy = createTable();
  for (const [key, entry] of table) copy.set(key, { token: entry.token, value: entry.value });
  return copy;
}

function methodName(phase) {
  if (phase === "init" || phase === "before" || phase === "after") return phase;
  return "main";
}

export function declaresOwn(device, name) {
  const method = device?.[name];
  return typeof method === "function" && method !== EventCombinator.prototype[name];
}

export function runScript(device, spec) {
  const view = spec.view;
  const session = {
    phase: spec.phase,
    tick: spec.tick,
    nextTick: spec.nextTick,
    profile: spec.profile,
    state: cloneRuntimeJson(view.state),
    messages: inboxOf(view.messages, view.lastMessage),
    ids: spec.ids,
    networks: networkCatalog(view, spec.profile),
    wireOps: new Map(),
    sends: [],
  };
  const real = core(device);
  sessions.set(real, session);
  activeSessions.push(session);
  focusAddress(spec.id);
  let outcome;
  try {
    const result = device[methodName(spec.phase)]();
    if (isThenable(result)) fail("async-main", "init, before, after и main должны завершаться синхронно");
    outcome = { ok: true, value: finish(session, spec.id) };
  } catch (error) {
    outcome = { ok: false, error: annotate(error, spec.id, spec.tick, spec.phase) };
  } finally {
    focusAddress(null);
    activeSessions.pop();
    sessions.delete(real);
  }
  if (!outcome.ok) throw outcome.error;
  return outcome.value;
}
