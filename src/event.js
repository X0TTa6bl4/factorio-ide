/** EventCombinator: синхронный сценарий поверх транзакции тика. */

import { addressId, focusAddress } from "./event-addresses.js";
import { ConfigError, RuntimeError } from "./errors.js";
import { cloneConfigJson, cloneRuntimeJson } from "./json-value.js";
import { xorshift32 } from "./rng.js";
import { readSignalCount } from "./signal-count.js";
import { channelKey } from "./signal-token.js";
import {
  addToTable,
  combineMasked,
  createTable,
  presentTable,
  readTable,
} from "./signal-table.js";

const PORTS = ["red_input", "green_input", "red_output", "green_output"];
const ALLOWED = new Set([...PORTS, "state", "run"]);
const OUTPUT_KEYS = ["red", "green", "signals"];
const CLEAR_KEYS = ["red", "green"];
const NAMED_OUTPUT_KEYS = ["network", "signals"];
const NAMED_CLEAR_KEYS = ["network"];
const MESSAGE_KEYS = ["type", "data"];
const sessions = new WeakMap();
const activeSessions = [];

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

function readPort(config, key) {
  if (!Object.hasOwn(config, key) || config[key] === null) return null;
  const value = config[key];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ConfigError("invalid-port", "Требуется ссылка на сеть или null");
  }
  return value;
}

function readRun(config) {
  if (!Object.hasOwn(config, "run")) return { every_tick: true, input_changed: false };
  const run = config.run;
  if (!run || typeof run !== "object" || Array.isArray(run)) {
    throw new ConfigError("invalid-run", "run должен быть объектом {every_tick, input_changed}");
  }
  const keys = Object.keys(run);
  if (keys.length !== 2 || !Object.hasOwn(run, "every_tick") || !Object.hasOwn(run, "input_changed")) {
    throw new ConfigError("invalid-run", "run содержит только every_tick и input_changed");
  }
  if (typeof run.every_tick !== "boolean" || typeof run.input_changed !== "boolean") {
    throw new ConfigError("invalid-run", "every_tick и input_changed должны быть boolean");
  }
  return { every_tick: run.every_tick, input_changed: run.input_changed };
}

function sessionOf(device) {
  const session = sessions.get(device);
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

function readOutput(action) {
  plain(action, "invalid-output", "Действие выхода должно быть объектом");
  exactKeys(action, OUTPUT_KEYS, "invalid-output", "Действие выхода содержит red, green и signals");
  if (typeof action.red !== "boolean" || typeof action.green !== "boolean") {
    fail("invalid-output", "Цвета выхода должны быть boolean");
  }
  return { red: action.red, green: action.green, signals: action.signals };
}

function readClear(action) {
  plain(action, "invalid-output", "clearOutput принимает объект цветов");
  exactKeys(action, CLEAR_KEYS, "invalid-output", "clearOutput содержит только red и green");
  if (typeof action.red !== "boolean" || typeof action.green !== "boolean") {
    fail("invalid-output", "Цвета clearOutput должны быть boolean");
  }
  return { red: action.red, green: action.green };
}

function namedAction(action) {
  return Boolean(action) && typeof action === "object" && !Array.isArray(action) && Object.hasOwn(action, "network");
}

function readNamedOutput(action) {
  plain(action, "invalid-output", "Действие выхода должно быть объектом");
  exactKeys(action, NAMED_OUTPUT_KEYS, "invalid-output", "Именованный выход содержит network и signals");
  if (typeof action.network !== "string") fail("unknown-network", "Имя сети должно быть строкой");
  return { network: action.network, signals: action.signals };
}

function readNamedClear(action) {
  plain(action, "invalid-output", "clearOutput принимает объект сети");
  exactKeys(action, NAMED_CLEAR_KEYS, "invalid-output", "Именованная очистка содержит только network");
  if (typeof action.network !== "string") fail("unknown-network", "Имя сети должно быть строкой");
  return action.network;
}

function readDuration(duration) {
  if (!Number.isSafeInteger(duration) || duration < 1) {
    fail("invalid-pulse", "Длительность импульса должна быть целым числом от 1");
  }
  return duration;
}

function readWake(tick) {
  if (!Number.isSafeInteger(tick)) fail("invalid-wake", "Граница пробуждения должна быть целым числом");
  return tick;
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

function inputsOf(view, profile) {
  return {
    red: countsFrom(view.inputs.red, profile),
    green: countsFrom(view.inputs.green, profile),
  };
}

function namedTables(view, profile) {
  const tables = new Map();
  const named = view.inputs && Array.isArray(view.inputs.named) ? view.inputs.named : [];
  for (const item of named) tables.set(item.id, countsFrom(item.signals, profile));
  return tables;
}

function copyBindings(view) {
  if (!Array.isArray(view.bindings)) return [];
  return view.bindings.map((binding) => ({
    id: binding.id,
    direction: binding.direction,
    port: binding.port,
    networkId: binding.networkId,
    network: binding.network,
    color: binding.color,
  }));
}

function bindingByName(session, name) {
  if (typeof name !== "string" || name === "") {
    fail("unknown-network", "Имя сети должно быть непустой строкой");
  }
  const found = session.bindings.filter((binding) => binding.port === name);
  if (found.length !== 1) fail("unknown-network", `Сеть ${name} не входит в подключения сценария`);
  return found[0];
}

function inputBinding(session, name) {
  const binding = bindingByName(session, name);
  if (binding.direction !== "in") fail("writeonly-network", `Сеть ${name} доступна только для записи`);
  return binding;
}

function outputBinding(session, name) {
  const binding = bindingByName(session, name);
  if (binding.direction !== "out") fail("readonly-network", `Сеть ${name} доступна только для чтения`);
  return binding;
}

function inputTable(session, mask) {
  if (typeof mask === "string") {
    const binding = inputBinding(session, mask);
    return session.namedInputs.get(binding.id) ?? createTable();
  }
  return combineMasked(session.inputs.red, session.inputs.green, mask);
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
    set(signal, value) {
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


function touch(session, color, table) {
  session.held[color] = table;
  session.touched[color] = true;
}

function applyColors(session, flags, signals) {
  const table = countsFrom(signals, session.profile);
  if (!flags.red && !flags.green) return null;
  return { table, red: flags.red, green: flags.green };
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
    rng: session.rng,
  };
  const clear = {};
  if (session.clear.red) clear.red = true;
  if (session.clear.green) clear.green = true;
  const clearWires = [];
  const heldWires = [];
  const namedPulses = [];
  const wireIds = [...session.wireOps.keys()].sort(compareId);
  for (const wireId of wireIds) {
    const wire = session.wireOps.get(wireId);
    if (wire.clear) clearWires.push(wireId);
    if (wire.touched) heldWires.push({ id: wireId, signals: presentTable(wire.held) });
    for (const pulse of wire.pulses) {
      namedPulses.push({ id: wireId, signals: pulse.signals, duration: pulse.duration });
    }
  }
  if (clearWires.length > 0) clear.wires = clearWires;
  if (clear.red || clear.green || clear.wires) patch.clear = clear;
  const held = {};
  if (session.touched.red) held.red = presentTable(session.held.red);
  if (session.touched.green) held.green = presentTable(session.held.green);
  if (heldWires.length > 0) held.wires = heldWires;
  if (held.red || held.green || held.wires) patch.held = held;
  const pulses = session.pulses.map((pulse) => ({
    red: pulse.red,
    green: pulse.green,
    signals: pulse.signals,
    duration: pulse.duration,
  }));
  for (const pulse of namedPulses) pulses.push(pulse);
  if (pulses.length > 0) patch.pulses = pulses;
  const wake = [];
  const cancelWake = [];
  for (const tick of session.wakes) {
    if (!session.publishedWakes.has(tick)) wake.push(tick);
  }
  for (const tick of session.publishedWakes) {
    if (!session.wakes.has(tick)) cancelWake.push(tick);
  }
  wake.sort((left, right) => left - right);
  cancelWake.sort((left, right) => left - right);
  if (wake.length > 0) patch.wake = wake;
  if (cancelWake.length > 0) patch.cancelWake = cancelWake;
  if (session.sends.length > 0) patch.send = session.sends;
  return patch;
}

export class EventCombinator {
  #state;
  #run;

  constructor(config) {
    if (!config || typeof config !== "object" || Array.isArray(config)) {
      throw new ConfigError("invalid-event-config", "EventCombinator принимает объект настроек");
    }
    for (const key of Object.keys(config)) {
      if (!ALLOWED.has(key)) {
        throw new ConfigError("invalid-event-config", `Неизвестный параметр ${key}`);
      }
    }
    for (const key of PORTS) this[key] = readPort(config, key);
    this.participate = true;
    this.#run = readRun(config);
    this.#state = Object.hasOwn(config, "state") ? cloneConfigJson(config.state) : {};
  }

  get runMode() {
    return { every_tick: this.#run.every_tick, input_changed: this.#run.input_changed };
  }

  get state() {
    const session = sessions.get(this);
    return session ? session.state : this.#state;
  }

  set state(value) {
    const session = sessions.get(this);
    if (session) {
      session.state = cloneRuntimeJson(value);
      return;
    }
    this.#state = cloneConfigJson(value);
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

  before() {}

  main() {}

  after() {}

  readSignal(signal, mask) {
    const session = sessionOf(this);
    if (session.phase === "init") fail("forbidden-read", "init не читает входные сети");
    return readTable(inputTable(session, mask), signal);
  }

  readSignals(mask) {
    const session = sessionOf(this);
    if (session.phase === "init") fail("forbidden-read", "init не читает входные сети");
    const rows = presentTable(inputTable(session, mask))
      .map((entry) => Object.freeze({ signal: entry.signal, constant: entry.constant }));
    return Object.freeze(rows);
  }

  setOutput(action) {
    const session = sessionOf(this);
    if (namedAction(action)) {
      const named = readNamedOutput(action);
      const binding = outputBinding(session, named.network);
      const wire = wireOp(session, binding.id);
      wire.held = countsFrom(named.signals, session.profile);
      wire.touched = true;
      return;
    }
    const output = readOutput(action);
    const applied = applyColors(session, output, output.signals);
    if (!applied) return;
    if (applied.red) touch(session, "red", applied.table);
    if (applied.green) touch(session, "green", applied.red ? cloneTable(applied.table) : applied.table);
  }

  clearOutput(action) {
    const session = sessionOf(this);
    if (namedAction(action)) {
      const binding = outputBinding(session, readNamedClear(action));
      const wire = wireOp(session, binding.id);
      wire.held = createTable();
      wire.touched = true;
      wire.clear = true;
      wire.pulses = [];
      return;
    }
    const colors = readClear(action);
    for (const color of ["red", "green"]) {
      if (!colors[color]) continue;
      touch(session, color, createTable());
      session.clear[color] = true;
      session.pulses = session.pulses.filter((pulse) => !pulse[color]);
    }
  }

  pulse(action, duration = 1) {
    const session = sessionOf(this);
    const length = readDuration(duration);
    if (namedAction(action)) {
      const named = readNamedOutput(action);
      const binding = outputBinding(session, named.network);
      const wire = wireOp(session, binding.id);
      wire.pulses.push({ signals: presentTable(countsFrom(named.signals, session.profile)), duration: length });
      return;
    }
    const output = readOutput(action);
    const applied = applyColors(session, output, output.signals);
    if (!applied) return;
    const signals = presentTable(applied.table);
    if (applied.red) session.pulses.push({ red: true, green: false, signals, duration: length });
    if (applied.green) {
      session.pulses.push({
        red: false,
        green: true,
        signals: applied.red ? signals.map((entry) => ({ ...entry })) : signals,
        duration: length,
      });
    }
  }

  wakeAt(tick) {
    const session = sessionOf(this);
    const value = readWake(tick);
    const earliest = session.phase === "init" ? 0 : session.tick + 1;
    if (value < earliest) fail("invalid-wake", "Пробуждение назначено не на будущую границу");
    session.wakes.add(value);
  }

  cancelWake(tick) {
    const session = sessionOf(this);
    const value = readWake(tick);
    if (!session.wakes.has(value)) fail("unknown-wake", "Нельзя снять отсутствующее пробуждение");
    session.wakes.delete(value);
  }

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

  random() {
    const session = sessionOf(this);
    if (typeof session.rng !== "number") fail("invalid-rng", "У сценария нет состояния RNG");
    session.rng = xorshift32(session.rng);
    return session.rng / 4294967296;
  }
}

function cloneTable(table) {
  const copy = createTable();
  for (const [key, entry] of table) copy.set(key, { token: entry.token, value: entry.value });
  return copy;
}

function readsInputs(phase) {
  return phase === "step" || phase === "before" || phase === "after";
}

function methodName(phase) {
  if (phase === "init" || phase === "before" || phase === "after") return phase;
  return "main";
}

export function declaresPhase(device, name) {
  if (name !== "before" && name !== "after") return false;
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
    rng: view.rng,
    messages: inboxOf(view.messages, view.lastMessage),
    ids: spec.ids,
    inputs: readsInputs(spec.phase) ? inputsOf(view, spec.profile) : null,
    namedInputs: readsInputs(spec.phase) ? namedTables(view, spec.profile) : new Map(),
    bindings: copyBindings(view),
    networks: networkCatalog(view, spec.profile),
    wireOps: new Map(),
    held: { red: null, green: null },
    touched: { red: false, green: false },
    clear: { red: false, green: false },
    pulses: [],
    wakes: new Set(view.wakes),
    publishedWakes: new Set(view.wakes),
    sends: [],
  };
  sessions.set(device, session);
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
    sessions.delete(device);
  }
  if (!outcome.ok) throw outcome.error;
  return outcome.value;
}
