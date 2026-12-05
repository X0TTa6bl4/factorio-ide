/** Прогон тиков: current/next, вклады устройств и одна публикация границы. */

import { readSelectorMemory, readSnapshot } from "./checkpoint.js";
import { declaresPhase } from "./event.js";
import { ConfigError, RuntimeError } from "./errors.js";
import { readLampState } from "./lamp.js";
import { advanceTrains } from "./train.js";
import { cloneRuntimeJson } from "./json-value.js";
import { initialRng } from "./rng.js";
import { readSignalCount } from "./signal-count.js";
import { serializeCounts } from "./signal-codec.js";
import {
  addToTable,
  combineMasked,
  createTable,
  presentTable,
  readTable,
} from "./signal-table.js";

const REVISION = 1;
export const DEFAULT_HISTORY_LIMIT = 32;
const RESPONSE_KEYS = ["devices", "phase", "revision", "runId", "stepId", "tick"];
const PATCH_KEYS = new Set(["cancelWake", "clear", "held", "id", "pulses", "rng", "send", "state", "wake"]);
const PULSE_KEYS = ["duration", "green", "red", "signals"];
const MESSAGE_KEYS = ["data", "to", "type"];

function directPrepare(request) {
  return {
    runId: request.runId,
    revision: request.revision,
    stepId: request.stepId,
    phase: request.phase,
    tick: request.tick,
    devices: [],
  };
}

function emptyRuntime(state, rng = null) {
  return {
    output: { red: createTable(), green: createTable() },
    held: { red: createTable(), green: createTable() },
    pulses: [],
    state,
    rng,
    seenInputs: null,
    wakes: new Set(),
    messages: [],
    lastMessage: null,
    wires: new Map(),
    deferred: null,
  };
}

function cloneTable(table) {
  const copy = createTable();
  for (const [key, entry] of table) copy.set(key, { token: entry.token, value: entry.value });
  return copy;
}

function tableFromCounts(counts, profile) {
  const table = createTable();
  for (const entry of counts) {
    const count = readSignalCount(entry, profile);
    addToTable(table, count.signal, count.constant);
  }
  return table;
}

function tableFromStored(entries) {
  const table = createTable();
  for (const entry of entries) addToTable(table, entry.signal, entry.constant);
  return table;
}

function cloneMessage(message) {
  return {
    from: message.from,
    to: message.to,
    sentTick: message.sentTick,
    deliveryTick: message.deliveryTick,
    sequence: message.sequence,
    type: message.type,
    data: cloneRuntimeJson(message.data),
  };
}

function cloneRuntime(runtime) {
  return {
    output: {
      red: cloneTable(runtime.output.red),
      green: cloneTable(runtime.output.green),
    },
    held: {
      red: cloneTable(runtime.held.red),
      green: cloneTable(runtime.held.green),
    },
    pulses: runtime.pulses.map((pulse) => ({
      color: pulse.color,
      start: pulse.start,
      end: pulse.end,
      signals: cloneTable(pulse.signals),
    })),
    state: runtime.state === null ? null : cloneRuntimeJson(runtime.state),
    rng: runtime.rng,
    seenInputs: runtime.seenInputs,
    wakes: new Set(runtime.wakes),
    messages: runtime.messages.map(cloneMessage),
    lastMessage: runtime.lastMessage ? cloneMessage(runtime.lastMessage) : null,
    wires: cloneWires(runtime.wires),
    deferred: cloneDeferred(runtime.deferred),
  };
}

function cloneCounts(counts) {
  return counts.map((entry) => ({ signal: entry.signal, constant: entry.constant }));
}

function cloneDeferredStep(deferred) {
  if (!deferred || Array.isArray(deferred.steps)) return null;
  const copy = {};
  if (deferred.clear) {
    copy.clear = {};
    if (deferred.clear.red === true) copy.clear.red = true;
    if (deferred.clear.green === true) copy.clear.green = true;
    if (Array.isArray(deferred.clear.wires)) copy.clear.wires = deferred.clear.wires.slice();
  }
  if (deferred.held) {
    copy.held = {};
    if (deferred.held.red) copy.held.red = cloneCounts(deferred.held.red);
    if (deferred.held.green) copy.held.green = cloneCounts(deferred.held.green);
    if (Array.isArray(deferred.held.wires)) {
      copy.held.wires = deferred.held.wires.map((wire) => ({
        id: wire.id,
        signals: cloneCounts(wire.signals),
      }));
    }
  }
  if (Array.isArray(deferred.pulses)) {
    copy.pulses = deferred.pulses.map((pulse) => (
      typeof pulse.id === "string"
        ? { id: pulse.id, duration: pulse.duration, signals: cloneCounts(pulse.signals) }
        : {
          red: pulse.red,
          green: pulse.green,
          duration: pulse.duration,
          signals: cloneCounts(pulse.signals),
        }
    ));
  }
  if (!copy.clear && !copy.held && !copy.pulses) return null;
  return copy;
}

function cloneDeferred(deferred) {
  if (!deferred) return null;
  const raw = Array.isArray(deferred.steps) ? deferred.steps : [deferred];
  const steps = [];
  for (const step of raw) {
    const cloned = cloneDeferredStep(step);
    if (cloned) steps.push(cloned);
  }
  return steps.length > 0 ? { steps } : null;
}

function serializeDeferredStep(deferred) {
  const copy = {};
  if (deferred.clear) {
    copy.clear = {};
    if (deferred.clear.red === true) copy.clear.red = true;
    if (deferred.clear.green === true) copy.clear.green = true;
    if (Array.isArray(deferred.clear.wires)) copy.clear.wires = deferred.clear.wires.slice();
  }
  if (deferred.held) {
    copy.held = {};
    if (deferred.held.red) copy.held.red = serializeCounts(deferred.held.red);
    if (deferred.held.green) copy.held.green = serializeCounts(deferred.held.green);
    if (Array.isArray(deferred.held.wires)) {
      copy.held.wires = deferred.held.wires.map((wire) => ({
        id: wire.id,
        signals: serializeCounts(wire.signals),
      }));
    }
  }
  if (Array.isArray(deferred.pulses)) {
    copy.pulses = deferred.pulses.map((pulse) => (
      typeof pulse.id === "string"
        ? { id: pulse.id, duration: pulse.duration, signals: serializeCounts(pulse.signals) }
        : {
          red: pulse.red,
          green: pulse.green,
          duration: pulse.duration,
          signals: serializeCounts(pulse.signals),
        }
    ));
  }
  return copy;
}

function serializeDeferred(deferred) {
  const cloned = cloneDeferred(deferred);
  if (!cloned) return null;
  return { steps: cloned.steps.map((step) => serializeDeferredStep(step)) };
}

function cloneWires(wires) {
  const copy = new Map();
  if (!wires) return copy;
  for (const [id, wire] of wires) {
    copy.set(id, {
      held: cloneTable(wire.held),
      output: cloneTable(wire.output),
      pulses: wire.pulses.map((pulse) => ({
        start: pulse.start,
        end: pulse.end,
        signals: cloneTable(pulse.signals),
      })),
    });
  }
  return copy;
}

function compareId(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function namedInputs(record) {
  if (!Array.isArray(record.bindings)) return [];
  return record.bindings
    .filter((binding) => binding.direction === "in")
    .slice()
    .sort((left, right) => compareId(left.id, right.id));
}

function cloneCheckpoint(checkpoint) {
  const tables = new Map();
  for (const [network, table] of checkpoint.tables) tables.set(network, cloneTable(table));
  const devices = new Map();
  for (const [id, runtime] of checkpoint.devices) devices.set(id, cloneRuntime(runtime));
  return { tick: checkpoint.tick, tables, devices };
}

function compareMessages(left, right) {
  if (left.from === right.from) return left.sequence - right.sequence;
  return left.from < right.from ? -1 : 1;
}

function applyInbox(runtime, delivered) {
  runtime.messages = delivered;
  if (delivered.length > 0) runtime.lastMessage = cloneMessage(delivered[delivered.length - 1]);
}

function sortMessages(list) {
  const sorted = [];
  for (const message of list) {
    let index = 0;
    while (index < sorted.length && compareMessages(sorted[index], message) <= 0) index += 1;
    sorted.splice(index, 0, message);
  }
  return sorted;
}

function assertPlain(value, code, message) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new RuntimeError(code, message);
  }
}

function assertExactKeys(value, allowed, code, message) {
  const keys = Object.keys(value);
  if (keys.length !== allowed.length || allowed.some((key) => !Object.hasOwn(value, key))) {
    throw new RuntimeError(code, message);
  }
}

function assertEcho(response, request) {
  assertPlain(response, "invalid-result", "Ответ prepare должен быть объектом");
  assertExactKeys(response, RESPONSE_KEYS, "invalid-result", "Ответ prepare содержит неверный набор полей");
  if (response.runId !== request.runId) {
    throw new RuntimeError("invalid-result", "Ответ prepare относится к другому прогону");
  }
  if (response.revision !== request.revision) {
    throw new RuntimeError("invalid-result", "Ответ prepare относится к другой ревизии");
  }
  if (response.stepId !== request.stepId) {
    throw new RuntimeError("invalid-result", "Ответ prepare относится к другому шагу");
  }
  if (response.phase !== request.phase) {
    throw new RuntimeError("invalid-result", "Ответ prepare относится к другой фазе");
  }
  if (response.tick !== request.tick) {
    throw new RuntimeError("invalid-result", "Ответ prepare относится к другому тику");
  }
  if (!Array.isArray(response.devices)) {
    throw new RuntimeError("invalid-result", "Список устройств ответа должен быть массивом");
  }
}

function resolveWire(runtime, boundary) {
  const red = cloneTable(runtime.held.red);
  const green = cloneTable(runtime.held.green);
  for (const pulse of runtime.pulses) {
    if (pulse.end <= boundary) continue;
    const target = pulse.color === "red" ? red : green;
    for (const entry of pulse.signals.values()) addToTable(target, entry.token, entry.value);
  }
  runtime.output = { red, green };
  runtime.pulses = runtime.pulses.filter((pulse) => pulse.end > boundary);
  if (!runtime.wires) return;
  for (const wire of runtime.wires.values()) {
    const output = cloneTable(wire.held);
    const active = [];
    for (const pulse of wire.pulses) {
      if (pulse.end <= boundary) continue;
      for (const entry of pulse.signals.values()) addToTable(output, entry.token, entry.value);
      active.push(pulse);
    }
    wire.output = output;
    wire.pulses = active;
  }
}

function historyLimitOf(options) {
  if (options === undefined || !Object.hasOwn(options, "historyLimit")) return DEFAULT_HISTORY_LIMIT;
  const value = options.historyLimit;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new ConfigError("invalid-simulation-options", "Предел истории должен быть целым числом от 1");
  }
  return value;
}

function schedulerOf(options) {
  if (options === undefined || !Object.hasOwn(options, "scheduler")) return "full";
  const value = options.scheduler;
  if (value !== "full" && value !== "optimized") {
    throw new ConfigError("invalid-simulation-options", "Планировщик должен быть full или optimized");
  }
  return value;
}

function indexReaders(records) {
  const readers = new Map();
  for (const record of records) {
    if (record.kind !== "computed" && record.kind !== "participant") continue;
    for (const network of [record.ports.red_input, record.ports.green_input]) {
      if (!network) continue;
      let bucket = readers.get(network);
      if (!bucket) {
        bucket = new Set();
        readers.set(network, bucket);
      }
      bucket.add(record);
    }
  }
  return readers;
}

function sameTable(left, right) {
  if (left.size !== right.size) return false;
  for (const [key, entry] of left) {
    const other = right.get(key);
    if (!other || other.value !== entry.value) return false;
  }
  return true;
}

function cloneSnapshot(snapshot) {
  return JSON.parse(JSON.stringify(snapshot));
}

export function assertSimulationOptions(options) {
  if (options === undefined) return null;
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new ConfigError("invalid-simulation-options", "Настройки прогона должны быть объектом");
  }
  for (const key of Object.keys(options)) {
    if (key !== "executor" && key !== "historyLimit" && key !== "scheduler") {
      throw new ConfigError("invalid-simulation-options", `Неизвестный параметр ${key}`);
    }
  }
  historyLimitOf(options);
  schedulerOf(options);
  if (!Object.hasOwn(options, "executor")) return null;
  const executor = options.executor;
  if (!executor || typeof executor !== "object" || Array.isArray(executor) || typeof executor.prepare !== "function") {
    throw new ConfigError("invalid-executor", "Исполнитель должен иметь функцию prepare");
  }
  return executor;
}

let addressTokens = 0;

class Simulation {
  #executor;
  #addressToken;
  #profile;
  #seed;
  #world;
  #gameVersion;
  #records;
  #byDevice;
  #byId;
  #networks;
  #isNetwork;
  #runId = 1;
  #requestSeq = 0;
  #inflight = null;
  #preparing = null;
  #published;
  #origin;
  #historyLimit;
  #history = [];
  #replaceHistory = false;
  #scheduler;
  #readers;
  #queue;
  #inputOverride = null;
  #eventOrder;

  constructor(snapshot, options) {
    const executor = assertSimulationOptions(options);
    this.#historyLimit = historyLimitOf(options);
    this.#scheduler = schedulerOf(options);
    this.#readers = indexReaders(snapshot.records);
    this.#queue = new Set();
    this.#addressToken = ++addressTokens;
    this.#executor = executor ?? { prepare: directPrepare };
    this.#profile = snapshot.profile;
    this.#seed = snapshot.seed;
    this.#world = snapshot.world ?? null;
    this.#gameVersion = snapshot.gameVersion;
    this.#records = snapshot.records;
    this.#eventOrder = Array.isArray(snapshot.eventOrder)
      ? snapshot.eventOrder.filter((id) => typeof id === "string")
      : null;
    this.#byDevice = new Map(snapshot.records.map((record) => [record.device, record]));
    this.#byId = new Map(snapshot.records.map((record) => [record.id, record]));
    this.#networks = snapshot.networks;
    this.#isNetwork = snapshot.isNetwork;
    this.#published = this.#emptyCheckpoint();
  }

  static async start(snapshot, options) {
    const simulation = new Simulation(snapshot, options);
    await simulation.#init();
    return simulation;
  }

  get seed() {
    return this.#seed;
  }

  get profile() {
    return this.#profile;
  }

  get gameVersion() {
    return this.#gameVersion;
  }

  get tick() {
    return this.#published.tick;
  }

  get historyLimit() {
    return this.#historyLimit;
  }

  historyTicks() {
    return this.#history.map((snapshot) => snapshot.tick);
  }

  historySnapshot(tick) {
    const found = this.#history.find((snapshot) => snapshot.tick === tick);
    return found ? cloneSnapshot(found) : null;
  }

  async back() {
    this.#assertIdle();
    if (this.#history.length < 2) {
      throw new RuntimeError("history-exhausted", "Сохранённых более ранних границ нет");
    }
    await this.recall(this.#history[this.#history.length - 2].tick);
  }

  async recall(tick) {
    this.#assertIdle();
    if (typeof tick !== "number" || !Number.isSafeInteger(tick) || tick < 0) {
      throw new RuntimeError("history-missing", "В истории нет такой границы");
    }
    const index = this.#history.findIndex((snapshot) => snapshot.tick === tick);
    if (index < 0) throw new RuntimeError("history-missing", "В истории нет такой границы");
    if (index === this.#history.length - 1) return;
    await this.restore(cloneSnapshot(this.#history[index]));
  }

  get runId() {
    return this.#runId;
  }

  get revision() {
    return REVISION;
  }

  read(network, token) {
    return readTable(this.#tableOf(network), token);
  }

  present(network) {
    return presentTable(this.#tableOf(network));
  }

  readMask(selection, mask, token) {
    return readTable(this.#selectionTable(selection, mask), token);
  }

  presentMask(selection, mask) {
    return presentTable(this.#selectionTable(selection, mask));
  }

  device(device) {
    const record = this.#byDevice.get(device);
    if (!record) {
      throw new ConfigError("not-in-simulation", "Устройство не входит в этот прогон");
    }
    const runtime = this.#published.devices.get(record.id);
    return {
      output: {
        red: presentTable(runtime.output.red),
        green: presentTable(runtime.output.green),
      },
      held: {
        red: presentTable(runtime.held.red),
        green: presentTable(runtime.held.green),
      },
      pulses: runtime.pulses.map((pulse) => ({
        color: pulse.color,
        start: pulse.start,
        end: pulse.end,
        signals: presentTable(pulse.signals),
      })),
      state: runtime.state === null ? null : cloneRuntimeJson(runtime.state),
      rng: runtime.rng,
      seenInputs: runtime.seenInputs,
      wakes: [...runtime.wakes].sort((left, right) => left - right),
      messages: runtime.messages.map(cloneMessage),
      lastMessage: runtime.lastMessage ? cloneMessage(runtime.lastMessage) : null,
    };
  }

  async step() {
    if (this.#inflight !== null) {
      throw new RuntimeError("step-busy", "Шаг уже выполняется");
    }
    if (this.#usesPhases()) return this.#phasedStep();
    const runId = this.#runId;
    const stepId = ++this.#requestSeq;
    const request = this.#request("step", runId, stepId);
    this.#inflight = stepId;
    try {
      let response;
      try {
        response = await this.#executor.prepare(request);
      } catch (error) {
        if (this.#runId !== runId) throw new RuntimeError("step-cancelled", "Шаг отменён сбросом");
        throw error;
      }
      if (this.#runId !== runId) throw new RuntimeError("step-cancelled", "Шаг отменён сбросом");
      this.#commit(request, response, "step");
    } finally {
      if (this.#inflight === stepId) this.#inflight = null;
    }
  }

  #usesPhases() {
    return this.#phaseFlags().some((item) => item.before || item.after);
  }

  #phaseFlags() {
    const participants = this.#records.filter((record) => record.kind === "participant");
    const declared = Array.isArray(this.#executor.phases) ? this.#executor.phases : null;
    return participants.map((record, index) => {
      const item = declared ? declared[index] : null;
      if (item && typeof item === "object") {
        return { id: record.id, before: item.before === true, after: item.after === true };
      }
      return {
        id: record.id,
        before: declaresPhase(record.device, "before"),
        after: declaresPhase(record.device, "after"),
      };
    });
  }

  async #phasedStep() {
    const runId = this.#runId;
    const stepId = ++this.#requestSeq;
    const flags = this.#phaseFlags();
    const phasedIds = new Set(flags.filter((item) => item.before || item.after).map((item) => item.id));
    const seen = new Map(this.#records.map((record) => [
      record.id,
      this.#wireSignature(record, this.#published.tables),
    ]));
    const previousTables = this.#published.tables;
    const boundary = this.#published.tick + 1;
    const draft = cloneCheckpoint(this.#published);
    this.#inflight = stepId;
    this.#preparing = draft;
    try {
      this.#consumeDeferred(draft, boundary);
      this.#expireSignals(draft, boundary);
      for (const id of phasedIds) {
        const record = this.#byId.get(id);
        seen.set(id, this.#wireSignature(record, draft.tables));
      }
      const sends = new Map();
      if (flags.some((item) => item.before)) {
        const response = await this.#preparePhase(this.#phaseRequest("before", runId, stepId, boundary), runId);
        this.#takeSends(sends, this.#applyDeferredPatches(draft, response, boundary));
      }
      draft.tables = this.#fillTables(draft.devices);
      if (this.#scheduler === "optimized") {
        for (const id of this.#plan(previousTables, draft.tables)) this.#queue.add(id);
      }
      this.#inputOverride = draft.tables;
      try {
        for (const record of this.#records) {
          if (record.kind !== "computed") continue;
          const fresh = this.#scheduler === "full" || this.#queue.has(record.id);
          draft.devices.set(record.id, fresh ? this.#publishComputed(record) : this.#retainComputed(record));
        }
      } finally {
        this.#inputOverride = null;
      }
      this.#publishTrains(draft.devices, "step");
      draft.tables = this.#fillTables(draft.devices);
      if (flags.some((item) => item.after)) {
        const response = await this.#preparePhase(this.#phaseRequest("after", runId, stepId, boundary), runId);
        this.#takeSends(sends, this.#applyDeferredPatches(draft, response, boundary));
      }
      if (this.#runId !== runId) throw new RuntimeError("step-cancelled", "Шаг отменён сбросом");
      const participants = this.#records.filter((record) => record.kind === "participant");
      const delivered = this.#deliver(participants.map((record) => record.id), sends, boundary);
      for (const record of participants) {
        applyInbox(draft.devices.get(record.id), delivered.get(record.id));
      }
      for (const [id, signature] of seen) draft.devices.get(id).seenInputs = signature;
      this.#finishObservers(draft.devices, draft.tables, previousTables, "step");
      draft.tick = boundary;
      this.#published = draft;
      if (this.#scheduler === "optimized") this.#queue = this.#plan(previousTables, draft.tables);
      this.#recordCommit();
    } finally {
      this.#preparing = null;
      this.#inputOverride = null;
      if (this.#inflight === stepId) this.#inflight = null;
    }
  }

  #phaseRequest(phase, runId, stepId, boundary) {
    return {
      runId,
      revision: REVISION,
      stepId,
      phase,
      tick: boundary,
      nextTick: boundary + 1,
      profile: this.#profile,
      ...this.#addressRequest(),
      ...(this.#eventOrder && this.#eventOrder.length > 0 ? { eventOrder: this.#eventOrder.slice() } : {}),
      devices: this.#records
        .filter((record) => record.kind === "participant")
        .map((record) => this.#participantView(record, "step")),
    };
  }

  #addressRequest() {
    const addresses = [];
    for (const record of this.#records) {
      if (!record.address) continue;
      addresses.push({
        id: record.id,
        sectionName: record.address.sectionName,
        blockName: record.address.blockName,
        publicFields: record.address.publicFields.slice(),
        fields: record.address.fields.slice(),
      });
    }
    return { addressToken: this.#addressToken, addresses };
  }

  async #preparePhase(request, runId) {
    let response;
    try {
      response = await this.#executor.prepare(request);
    } catch (error) {
      if (this.#runId !== runId) throw new RuntimeError("step-cancelled", "Шаг отменён сбросом");
      throw error;
    }
    if (this.#runId !== runId) throw new RuntimeError("step-cancelled", "Шаг отменён сбросом");
    assertEcho(response, request);
    return response;
  }

  #expireSignals(draft, boundary) {
    for (const record of this.#records) {
      if (record.kind !== "participant") continue;
      resolveWire(draft.devices.get(record.id), boundary);
    }
    draft.tables = this.#fillTables(draft.devices);
  }

  #consumeDeferred(draft, boundary) {
    let changed = false;
    for (const record of this.#records) {
      if (record.kind !== "participant") continue;
      const runtime = draft.devices.get(record.id);
      const stored = cloneDeferred(runtime.deferred);
      if (!stored) continue;
      runtime.deferred = null;
      for (const step of stored.steps) {
        this.#applyPatch(record, runtime, { id: record.id, ...step }, "step", boundary, boundary);
      }
      resolveWire(runtime, boundary);
      changed = true;
    }
    if (changed) draft.tables = this.#fillTables(draft.devices);
  }

  #applyDeferredPatches(draft, response, boundary) {
    const patches = indexPatches(response.devices, this.#byId);
    const sends = new Map();
    for (const [id, patch] of patches) {
      const record = this.#byId.get(id);
      const runtime = draft.devices.get(id);
      const control = { id };
      if (Object.hasOwn(patch, "state")) control.state = patch.state;
      if (Object.hasOwn(patch, "rng")) control.rng = patch.rng;
      if (patch.wake) control.wake = patch.wake;
      if (patch.cancelWake) control.cancelWake = patch.cancelWake;
      if (patch.send) control.send = patch.send;
      sends.set(id, this.#applyPatch(record, runtime, control, "step", boundary, boundary));
      this.#stashDeferred(runtime, patch);
    }
    return sends;
  }

  #stashDeferred(runtime, patch) {
    const step = cloneDeferredStep({
      ...(patch.clear ? { clear: patch.clear } : {}),
      ...(patch.held ? { held: patch.held } : {}),
      ...(patch.pulses ? { pulses: patch.pulses } : {}),
    });
    if (!step) return;
    const steps = runtime.deferred?.steps ? runtime.deferred.steps.slice() : [];
    steps.push(step);
    runtime.deferred = { steps };
  }

  #takeSends(target, extra) {
    for (const [id, list] of extra) {
      const bucket = target.get(id) ?? [];
      bucket.push(...list);
      target.set(id, bucket);
    }
  }

  #fillTables(devices) {
    const tables = new Map();
    for (const network of this.#networks) tables.set(network, createTable());
    for (const record of this.#records) {
      const runtime = devices.get(record.id);
      this.#writePort(tables, record.ports.red_output, runtime.output.red);
      this.#writePort(tables, record.ports.green_output, runtime.output.green);
      this.#writeWires(tables, record, runtime);
    }
    return tables;
  }

  async reset() {
    this.#runId += 1;
    const runId = this.#runId;
    this.#inflight = null;
    if (this.#executor.replayInit !== true) {
      this.#published = cloneCheckpoint(this.#origin);
      if (this.#scheduler === "optimized") this.#queue = this.#computedIds();
      this.#replaceHistory = true;
      this.#recordCommit();
      return;
    }
    this.#inflight = "reset";
    this.#preparing = this.#emptyCheckpoint();
    this.#replaceHistory = true;
    try {
      await this.#init();
    } catch (error) {
      if (this.#runId === runId) this.#replaceHistory = false;
      throw error;
    } finally {
      if (this.#runId === runId) {
        this.#preparing = null;
        if (this.#inflight === "reset") this.#inflight = null;
      }
    }
  }

  capture() {
    const counts = (table) => serializeCounts(presentTable(table));
    return {
      profile: this.#profile,
      gameVersion: this.#gameVersion,
      tick: this.#published.tick,
      networks: this.#networks.map((network) => ({
        id: network.id,
        signals: counts(this.#published.tables.get(network)),
      })),
      devices: this.#records.map((record) => {
        const runtime = this.#published.devices.get(record.id);
        return {
          id: record.id,
          state: runtime.state === null ? null : cloneRuntimeJson(runtime.state),
          rng: runtime.rng,
          seenInputs: runtime.seenInputs,
          wakes: [...runtime.wakes].sort((left, right) => left - right),
          messages: runtime.messages.map(cloneMessage),
          lastMessage: runtime.lastMessage ? cloneMessage(runtime.lastMessage) : null,
          output: { red: counts(runtime.output.red), green: counts(runtime.output.green) },
          held: { red: counts(runtime.held.red), green: counts(runtime.held.green) },
          ...(Array.isArray(record.bindings) && record.bindings.length > 0
            ? {
              bindings: record.bindings.map((binding) => ({
                id: binding.id,
                direction: binding.direction,
                port: binding.port,
                networkId: binding.networkId,
                color: binding.color,
              })),
            }
            : {}),
          pulses: runtime.pulses.map((pulse) => ({
            color: pulse.color,
            start: pulse.start,
            end: pulse.end,
            signals: counts(pulse.signals),
          })),
          ...(runtime.deferred ? { deferred: serializeDeferred(runtime.deferred) } : {}),
          ...this.#captureWires(record, runtime, counts),
        };
      }),
    };
  }

  #captureWires(record, runtime, counts) {
    const ids = [];
    const seen = new Set();
    const outputs = Array.isArray(record.bindings)
      ? record.bindings.filter((binding) => binding.direction === "out")
      : [];
    for (const binding of outputs) {
      if (seen.has(binding.id)) continue;
      seen.add(binding.id);
      ids.push(binding.id);
    }
    for (const network of record.networks ?? []) {
      if (seen.has(network.id)) continue;
      seen.add(network.id);
      ids.push(network.id);
    }
    if (ids.length === 0) return {};
    return {
      wires: ids.map((id) => {
        const wire = runtime.wires.get(id);
        const held = wire ? wire.held : createTable();
        const pulses = wire ? wire.pulses : [];
        return {
          id,
          held: counts(held),
          pulses: pulses.map((pulse) => ({
            start: pulse.start,
            end: pulse.end,
            signals: counts(pulse.signals),
          })),
        };
      }),
    };
  }

  async restore(snapshot) {
    this.#assertIdle();
    const plain = readSnapshot(snapshot, this.#snapshotExpected());
    this.#installSnapshot(plain);
    if (this.#scheduler === "optimized") this.#queue = this.#computedIds();
    const stored = this.capture();
    const index = this.#history.findIndex((item) => item.tick === stored.tick);
    if (index >= 0) this.#history.splice(index, this.#history.length - index, stored);
    else this.#history = [stored];
    this.#trimHistory();
  }

  async #init() {
    const runId = this.#runId;
    const stepId = ++this.#requestSeq;
    const request = this.#request("init", runId, stepId);
    let response;
    try {
      response = await this.#executor.prepare(request);
    } catch (error) {
      if (this.#runId !== runId) throw new RuntimeError("step-cancelled", "Шаг отменён сбросом");
      throw error;
    }
    if (this.#runId !== runId) throw new RuntimeError("step-cancelled", "Шаг отменён сбросом");
    this.#commit(request, response, "init");
  }

  #emptyCheckpoint() {
    const tables = new Map();
    for (const network of this.#networks) tables.set(network, createTable());
    const devices = new Map();
    for (const record of this.#records) {
      const state = this.#freshState(record);
      const rng = record.event === true ? initialRng(this.#seed, record.id) : null;
      devices.set(record.id, emptyRuntime(state, rng));
    }
    return { tick: 0, tables, devices };
  }

  #source() {
    return this.#preparing ?? this.#published;
  }

  #installSnapshot(plain) {
    const networkById = new Map(this.#networks.map((network) => [network.id, network]));
    const tables = new Map();
    for (const entry of plain.networks) tables.set(networkById.get(entry.id), this.#countTable(entry.signals));
    const devices = new Map();
    for (const entry of plain.devices) {
      const runtime = emptyRuntime(entry.state, entry.rng);
      runtime.seenInputs = entry.seenInputs;
      runtime.wakes = new Set(entry.wakes);
      runtime.messages = entry.messages.map(cloneMessage);
      runtime.lastMessage = entry.lastMessage ? cloneMessage(entry.lastMessage) : null;
      runtime.output = {
        red: this.#countTable(entry.output.red),
        green: this.#countTable(entry.output.green),
      };
      runtime.held = {
        red: this.#countTable(entry.held.red),
        green: this.#countTable(entry.held.green),
      };
      runtime.pulses = entry.pulses.map((pulse) => ({
        color: pulse.color,
        start: pulse.start,
        end: pulse.end,
        signals: this.#countTable(pulse.signals),
      }));
      runtime.wires = new Map();
      if (Array.isArray(entry.wires)) {
        const record = this.#byId.get(entry.id);
        for (const wire of entry.wires) {
          this.#assertOutputWire(record, wire.id, "invalid-snapshot");
          const pulses = wire.pulses.map((pulse) => ({
            start: pulse.start,
            end: pulse.end,
            signals: this.#countTable(pulse.signals),
          }));
          const held = this.#countTable(wire.held);
          const output = cloneTable(held);
          const active = [];
          for (const pulse of pulses) {
            if (pulse.end <= plain.tick) continue;
            for (const item of pulse.signals.values()) addToTable(output, item.token, item.value);
            active.push(pulse);
          }
          runtime.wires.set(wire.id, { held, output, pulses: active });
        }
      }
      runtime.deferred = entry.deferred ? cloneDeferred(entry.deferred) : null;
      devices.set(entry.id, runtime);
    }
    this.#published = { tick: plain.tick, tables, devices };
  }

  #request(phase, runId, stepId) {
    const tick = this.#source().tick;
    return {
      runId,
      revision: REVISION,
      stepId,
      phase,
      tick,
      nextTick: phase === "init" ? 0 : tick + 1,
      profile: this.#profile,
      ...this.#addressRequest(),
      devices: this.#records
        .filter((record) => record.kind === "participant")
        .map((record) => this.#participantView(record, phase)),
    };
  }

  #visibleContribution(record) {
    const runtime = this.#source().devices.get(record.id);
    const pending = cloneDeferred(runtime.deferred);
    if (!pending) return runtime;
    const copy = cloneRuntime(runtime);
    const boundary = this.#source().tick;
    for (const step of pending.steps) {
      this.#applyPatch(record, copy, { id: record.id, ...step }, "step", boundary, boundary);
    }
    return copy;
  }

  #participantView(record, phase) {
    const runtime = this.#visibleContribution(record);
    const view = {
      id: record.id,
      state: cloneRuntimeJson(runtime.state),
      messages: runtime.messages.map(cloneMessage),
      lastMessage: runtime.lastMessage ? cloneMessage(runtime.lastMessage) : null,
      wakes: [...runtime.wakes].sort((left, right) => left - right),
      held: {
        red: presentTable(runtime.held.red),
        green: presentTable(runtime.held.green),
      },
      pulses: runtime.pulses.map((pulse) => ({
        color: pulse.color,
        start: pulse.start,
        end: pulse.end,
        signals: presentTable(pulse.signals),
      })),
      rng: runtime.rng,
      run: record.run ?? null,
      receiverId: record.receiverId ?? null,
    };
    if (Array.isArray(record.bindings) && record.bindings.length > 0) {
      view.bindings = record.bindings.map((binding) => ({
        id: binding.id,
        direction: binding.direction,
        port: binding.port,
        networkId: binding.networkId,
        network: binding.network,
        color: binding.color,
      }));
    }
    if (Array.isArray(record.networks) && record.networks.length > 0) {
      view.networks = record.networks.map((network) => {
        const table = network.target ? this.#source().tables.get(network.target) : null;
        const wire = runtime.wires.get(network.id);
        return {
          name: network.name,
          id: network.id,
          color: network.color,
          signals: table ? presentTable(table) : [],
          held: wire ? presentTable(wire.held) : [],
        };
      });
    }
    if (phase === "step") {
      const named = namedInputs(record);
      view.inputs = {
        red: this.#presentPort(record.ports.red_input),
        green: this.#presentPort(record.ports.green_input),
        ...(named.length > 0
          ? {
            named: named.map((binding) => {
              const table = binding.target ? this.#source().tables.get(binding.target) : null;
              return {
                id: binding.id,
                port: binding.port,
                signals: table ? presentTable(table) : [],
              };
            }),
          }
          : {}),
      };
      const signature = this.#inputSignature(record);
      view.inputChanged = runtime.seenInputs === null || runtime.seenInputs !== signature;
    }
    return view;
  }

  #presentPort(network) {
    if (!network) return [];
    return presentTable(this.#source().tables.get(network));
  }

  #wireSignature(record, tables) {
    const encode = (network) => {
      if (!network) return "";
      const table = tables.get(network);
      if (!table) return "";
      return presentTable(table)
        .map((entry) => `${entry.signal.type}/${entry.signal.name}/${entry.signal.quality}=${entry.constant}`)
        .join(",");
    };
    const parts = [
      encode(record.ports.red_input),
      encode(record.ports.green_input),
    ];
    for (const binding of namedInputs(record)) parts.push(`${binding.id}=${encode(binding.target)}`);
    return JSON.stringify(parts);
  }

  #inputSignature(record) {
    return this.#wireSignature(record, this.#source().tables);
  }

  #commit(request, response, phase) {
    assertEcho(response, request);
    const previousTables = this.#source().tables;
    const seen = phase === "step"
      ? new Map(this.#records.map((record) => [record.id, this.#inputSignature(record)]))
      : null;
    const patches = indexPatches(response.devices, this.#byId);
    const boundary = phase === "init" ? 0 : request.tick + 1;
    const devices = new Map();
    const sends = new Map();
    for (const record of this.#records) {
      const patch = patches.get(record.id);
      if (record.kind === "constant") {
        devices.set(record.id, this.#publishConstant(record));
      } else if (record.kind === "computed") {
        devices.set(record.id, this.#computedRuntime(record, phase));
      } else if (record.kind === "observer") {
        devices.set(record.id, emptyRuntime(this.#freshState(record)));
      } else if (record.kind === "participant") {
        const published = this.#publishParticipant(record, patch, phase, request.tick, boundary);
        devices.set(record.id, published.runtime);
        sends.set(record.id, published.sends);
      } else if (record.kind === "station" || record.kind === "train") {
        devices.set(record.id, emptyRuntime(this.#freshState(record)));
      } else {
        devices.set(record.id, emptyRuntime(null));
      }
    }
    if (phase === "step") {
      const delivered = this.#deliver(response.devices.map((patch) => patch.id), sends, request.tick);
      for (const record of this.#records) {
        if (record.kind !== "participant") continue;
        const runtime = devices.get(record.id);
        applyInbox(runtime, delivered.get(record.id));
        runtime.wakes.delete(request.tick);
      }
    }
    this.#publishTrains(devices, phase);
    const tables = new Map();
    for (const network of this.#networks) tables.set(network, createTable());
    for (const record of this.#records) {
      const runtime = devices.get(record.id);
      this.#writePort(tables, record.ports.red_output, runtime.output.red);
      this.#writePort(tables, record.ports.green_output, runtime.output.green);
      this.#writeWires(tables, record, runtime);
    }
    if (this.#runId !== request.runId) {
      throw new RuntimeError("step-cancelled", "Шаг отменён сбросом");
    }
    if (seen) {
      for (const [id, signature] of seen) devices.get(id).seenInputs = signature;
    }
    this.#finishObservers(devices, tables, previousTables, phase);
    const checkpoint = { tick: boundary, tables, devices };
    this.#published = checkpoint;
    if (phase === "init") {
      this.#origin = cloneCheckpoint(checkpoint);
      if (this.#scheduler === "optimized") this.#queue = this.#computedIds();
    } else if (this.#scheduler === "optimized") {
      this.#queue = this.#plan(previousTables, tables);
    }
    this.#recordCommit();
  }

  #computedIds() {
    const queue = new Set();
    for (const record of this.#records) {
      if (record.kind === "computed") queue.add(record.id);
    }
    return queue;
  }

  #computedRuntime(record, phase) {
    if (phase === "init") return emptyRuntime(this.#freshState(record));
    if (this.#scheduler === "full" || this.#queue.has(record.id)) return this.#publishComputed(record);
    return this.#retainComputed(record);
  }

  #retainComputed(record) {
    const previous = this.#source().devices.get(record.id);
    const runtime = emptyRuntime(cloneRuntimeJson(previous.state), previous.rng);
    runtime.output = {
      red: cloneTable(previous.output.red),
      green: cloneTable(previous.output.green),
    };
    return runtime;
  }

  #plan(previous, tables) {
    const next = new Set();
    for (const network of this.#networks) {
      if (sameTable(previous.get(network), tables.get(network))) continue;
      const readers = this.#readers.get(network);
      if (!readers) continue;
      for (const record of readers) {
        if (record.kind === "computed") next.add(record.id);
      }
    }
    for (const record of this.#records) {
      if (record.awake === true) next.add(record.id);
    }
    return next;
  }

  #assertIdle() {
    if (this.#inflight !== null) {
      throw new RuntimeError("step-busy", "Шаг уже выполняется");
    }
  }

  #snapshotExpected() {
    const devices = new Map();
    for (const record of this.#records) {
      devices.set(record.id, {
        event: record.event === true,
        participant: record.kind === "participant",
        observer: record.kind === "observer",
        random: record.random === true,
        train: record.kind === "train",
        station: record.kind === "station",
        route: record.kind === "train" ? record.route : null,
        transit: record.kind === "train" ? record.transit : null,
        outputs: record.kind === "station"
          ? { red: record.ports.red_output !== null, green: record.ports.green_output !== null }
          : null,
      });
    }
    return {
      profile: this.#profile,
      gameVersion: this.#gameVersion,
      networkIds: new Set(this.#networks.map((network) => network.id)),
      devices,
    };
  }

  #recordCommit() {
    const snapshot = this.capture();
    if (this.#replaceHistory) {
      this.#history = [snapshot];
      this.#replaceHistory = false;
      return;
    }
    this.#history.push(snapshot);
    this.#trimHistory();
  }

  #trimHistory() {
    while (this.#history.length > this.#historyLimit) this.#history.shift();
  }

  #publishTrains(devices, phase) {
    const trainRecords = [];
    const stationRecords = [];
    for (const record of this.#records) {
      if (record.kind === "train") trainRecords.push(record);
      else if (record.kind === "station") stationRecords.push(record);
    }
    if (trainRecords.length === 0 && stationRecords.length === 0) return;
    const departCounts = new Map();
    if (phase === "step") {
      for (const record of stationRecords) departCounts.set(record.id, this.#departCount(record));
    }
    const current = this.#source().devices;
    const outcome = advanceTrains({
      phase,
      departCounts,
      trains: trainRecords.map((record) => ({
        id: record.id,
        state: phase === "init" ? record.state : current.get(record.id).state,
      })),
      stations: stationRecords.map((record) => ({ id: record.id })),
    });
    for (const record of trainRecords) devices.get(record.id).state = outcome.trains.get(record.id);
    for (const record of stationRecords) {
      const presence = outcome.stations.get(record.id);
      const runtime = devices.get(record.id);
      runtime.state = presence.state;
      if (!presence.present) continue;
      if (record.ports.red_output) addToTable(runtime.output.red, record.presence, 1);
      if (record.ports.green_output) addToTable(runtime.output.green, record.presence, 1);
    }
  }

  #departCount(record) {
    const tables = this.#source().tables;
    const red = record.ports.red_input ? tables.get(record.ports.red_input) : createTable();
    const green = record.ports.green_input ? tables.get(record.ports.green_input) : createTable();
    return readTable(combineMasked(red, green, { red: true, green: true }), record.depart);
  }

  #publishConstant(record) {
    const runtime = emptyRuntime(null);
    const table = tableFromStored(record.entries);
    if (record.ports.red_output) runtime.output.red = cloneTable(table);
    if (record.ports.green_output) runtime.output.green = cloneTable(table);
    return runtime;
  }

  #freshState(record) {
    if (record.kind === "participant") return cloneRuntimeJson(record.state);
    if (record.kind === "observer") return { lit: false, color: null };
    if (record.kind === "train") return cloneRuntimeJson(record.state);
    if (record.kind === "station") return { present: false, trainId: null };
    if (record.random === true) {
      return { rng: initialRng(this.#seed, record.id), held: null, elapsed: 0 };
    }
    return null;
  }

  #publishComputed(record) {
    const outcome = this.#invoke(record);
    const table = createTable();
    for (const count of outcome.signals) addToTable(table, count.signal, count.constant);
    const runtime = emptyRuntime(outcome.state);
    if (record.ports.red_output) runtime.output.red = cloneTable(table);
    if (record.ports.green_output) runtime.output.green = cloneTable(table);
    return runtime;
  }

  #invoke(record) {
    const previous = this.#source().devices.get(record.id);
    const view = Object.freeze({
      tick: this.#published.tick,
      nextTick: this.#published.tick + 1,
      profile: this.#profile,
      world: this.#world,
      random: record.random === true ? cloneRuntimeJson(previous.state) : null,
      read: (token, mask) => readTable(this.#inputs(record, mask), token),
      present: (mask) => presentTable(this.#inputs(record, mask)),
    });
    const result = record.compute.call(record.device, view);
    if (result && (typeof result === "object" || typeof result === "function") && typeof result.then === "function") {
      throw new RuntimeError("async-compute", "Вычислитель должен вернуть выход синхронно");
    }
    if (!result || typeof result !== "object" || Array.isArray(result)) {
      throw new RuntimeError("invalid-output", "Выход вычислителя должен быть объектом {signals}");
    }
    const names = record.random === true ? ["random", "signals"] : ["signals"];
    const keys = Object.keys(result);
    if (keys.length !== names.length || names.some((name) => !Object.hasOwn(result, name))) {
      throw new RuntimeError("invalid-output", "Выход вычислителя содержит неверный набор полей");
    }
    if (!Array.isArray(result.signals)) {
      throw new RuntimeError("invalid-output", "Выход вычислителя содержит только массив signals");
    }
    const signals = result.signals.map((entry) => readSignalCount(entry, this.#profile));
    const state = record.random === true
      ? readSelectorMemory(result.random, this.#profile, "invalid-state")
      : null;
    return { signals, state };
  }

  #finishObservers(devices, tables, previousTables, phase) {
    for (const record of this.#records) {
      if (record.kind !== "observer") continue;
      const runtime = devices.get(record.id);
      const dirty = phase === "init"
        || this.#scheduler === "full"
        || this.#observerDirty(record, previousTables, tables);
      if (dirty) runtime.state = this.#invokeObserve(record, tables);
      else runtime.state = cloneRuntimeJson(this.#source().devices.get(record.id).state);
      if (phase === "step") runtime.seenInputs = this.#wireSignature(record, tables);
    }
  }

  #observerDirty(record, previous, tables) {
    for (const network of [record.ports.red_input, record.ports.green_input]) {
      if (!network) continue;
      if (!sameTable(previous.get(network), tables.get(network))) return true;
    }
    return false;
  }

  #invokeObserve(record, tables) {
    const networkTable = (network) => (network ? tables.get(network) : createTable());
    const view = Object.freeze({
      read: (token, mask) => readTable(combineMasked(
        networkTable(record.ports.red_input),
        networkTable(record.ports.green_input),
        mask,
      ), token),
      present: (mask) => presentTable(combineMasked(
        networkTable(record.ports.red_input),
        networkTable(record.ports.green_input),
        mask,
      )),
    });
    const result = record.observe.call(record.device, view);
    if (result && (typeof result === "object" || typeof result === "function") && typeof result.then === "function") {
      throw new RuntimeError("async-observe", "Наблюдатель должен вернуть состояние синхронно");
    }
    return readLampState(result, "invalid-state");
  }

  #inputs(record, mask) {
    return combineMasked(
      this.#inputTable(record.ports.red_input),
      this.#inputTable(record.ports.green_input),
      mask,
    );
  }

  #inputTable(network) {
    if (!network) return createTable();
    const tables = this.#inputOverride ?? this.#published.tables;
    return tables.get(network) ?? createTable();
  }

  #publishParticipant(record, patch, phase, tick, boundary) {
    const runtime = cloneRuntime(this.#source().devices.get(record.id));
    const sends = this.#applyPatch(record, runtime, patch, phase, tick, boundary);
    resolveWire(runtime, boundary);
    return { runtime, sends };
  }

  #applyPatch(record, runtime, patch, phase, tick, boundary) {
    if (!patch) return [];
    if (Object.hasOwn(patch, "state")) runtime.state = cloneRuntimeJson(patch.state);
    if (Object.hasOwn(patch, "rng")) runtime.rng = readRng(patch.rng);
    if (Object.hasOwn(patch, "clear")) this.#applyClear(record, runtime, patch.clear);
    if (Object.hasOwn(patch, "held")) this.#applyHeld(record, runtime, patch.held);
    if (Object.hasOwn(patch, "pulses")) this.#applyPulses(record, runtime, patch.pulses, boundary);
    if (Object.hasOwn(patch, "wake")) this.#applyWake(runtime, patch.wake, phase, tick);
    if (Object.hasOwn(patch, "cancelWake")) this.#applyCancel(runtime, patch.cancelWake);
    return this.#readSends(patch, phase);
  }

  #wireTarget(record, id) {
    const bindings = Array.isArray(record.bindings) ? record.bindings : [];
    const binding = bindings.find((item) => item.id === id && item.direction === "out");
    if (binding) return { known: true, target: binding.target ?? null };
    const networks = Array.isArray(record.networks) ? record.networks : [];
    const network = networks.find((item) => item.id === id);
    if (network) return { known: true, target: network.target ?? null };
    return { known: false, target: null };
  }

  #assertOutputWire(record, id, code = "invalid-result") {
    const found = this.#wireTarget(record, id);
    if (!found.known) throw new RuntimeError(code, "Выход указывает на неизвестную привязку");
    return found.target;
  }

  #ensureWire(runtime, id) {
    let wire = runtime.wires.get(id);
    if (!wire) {
      wire = { held: createTable(), output: createTable(), pulses: [] };
      runtime.wires.set(id, wire);
    }
    return wire;
  }

  #applyClear(record, runtime, clear) {
    assertPlain(clear, "invalid-result", "clear должен быть объектом");
    const keys = Object.keys(clear);
    if (keys.length === 0 || keys.some((key) => key !== "red" && key !== "green" && key !== "wires")) {
      throw new RuntimeError("invalid-result", "clear содержит только red, green и wires");
    }
    for (const key of ["red", "green"]) {
      if (!Object.hasOwn(clear, key)) continue;
      if (typeof clear[key] !== "boolean") {
        throw new RuntimeError("invalid-result", "Флаги clear должны быть boolean");
      }
    }
    if (clear.red === true) {
      runtime.held.red = createTable();
      runtime.pulses = runtime.pulses.filter((pulse) => pulse.color !== "red");
    }
    if (clear.green === true) {
      runtime.held.green = createTable();
      runtime.pulses = runtime.pulses.filter((pulse) => pulse.color !== "green");
    }
    if (!Object.hasOwn(clear, "wires")) return;
    if (!Array.isArray(clear.wires) || clear.wires.some((id) => typeof id !== "string")) {
      throw new RuntimeError("invalid-result", "clear.wires должен быть массивом идентификаторов");
    }
    for (const id of clear.wires) {
      this.#assertOutputWire(record, id);
      const wire = this.#ensureWire(runtime, id);
      wire.held = createTable();
      wire.pulses = [];
    }
  }

  #applyHeld(record, runtime, held) {
    assertPlain(held, "invalid-result", "held должен быть объектом");
    const keys = Object.keys(held);
    if (keys.length === 0 || keys.some((key) => key !== "red" && key !== "green" && key !== "wires")) {
      throw new RuntimeError("invalid-result", "held содержит только red, green и wires");
    }
    if (Object.hasOwn(held, "red")) runtime.held.red = this.#countTable(held.red);
    if (Object.hasOwn(held, "green")) runtime.held.green = this.#countTable(held.green);
    if (!Object.hasOwn(held, "wires")) return;
    if (!Array.isArray(held.wires)) throw new RuntimeError("invalid-result", "held.wires должен быть массивом");
    for (const entry of held.wires) {
      assertPlain(entry, "invalid-result", "Удерживаемый выход сети должен быть объектом");
      assertExactKeys(entry, ["id", "signals"], "invalid-result", "Удерживаемый выход сети содержит id и signals");
      if (typeof entry.id !== "string") {
        throw new RuntimeError("invalid-result", "Идентификатор выхода должен быть строкой");
      }
      this.#assertOutputWire(record, entry.id);
      this.#ensureWire(runtime, entry.id).held = this.#countTable(entry.signals);
    }
  }

  #countTable(counts) {
    if (!Array.isArray(counts)) {
      throw new RuntimeError("invalid-result", "Список сигналов должен быть массивом");
    }
    return tableFromCounts(counts, this.#profile);
  }

  #applyPulses(record, runtime, pulses, boundary) {
    if (!Array.isArray(pulses)) {
      throw new RuntimeError("invalid-pulse", "pulses должен быть массивом");
    }
    for (const pulse of pulses) {
      assertPlain(pulse, "invalid-pulse", "Импульс должен быть объектом");
      if (!Number.isSafeInteger(pulse.duration) || pulse.duration < 1) {
        throw new RuntimeError("invalid-pulse", "Длительность импульса должна быть целым числом от 1");
      }
      if (Object.hasOwn(pulse, "id")) {
        assertExactKeys(pulse, ["duration", "id", "signals"], "invalid-pulse", "Импульс сети содержит id, signals и duration");
        if (typeof pulse.id !== "string") {
          throw new RuntimeError("invalid-pulse", "Идентификатор импульса должен быть строкой");
        }
        this.#assertOutputWire(record, pulse.id);
        const signals = this.#countTable(pulse.signals);
        this.#ensureWire(runtime, pulse.id).pulses.push({
          start: boundary,
          end: boundary + pulse.duration,
          signals,
        });
        continue;
      }
      assertExactKeys(pulse, PULSE_KEYS, "invalid-pulse", "Импульс содержит red, green, signals и duration");
      if (typeof pulse.red !== "boolean" || typeof pulse.green !== "boolean") {
        throw new RuntimeError("invalid-pulse", "Цвета импульса должны быть boolean");
      }
      const signals = this.#countTable(pulse.signals);
      if (pulse.red) {
        runtime.pulses.push({
          color: "red",
          start: boundary,
          end: boundary + pulse.duration,
          signals: cloneTable(signals),
        });
      }
      if (pulse.green) {
        runtime.pulses.push({
          color: "green",
          start: boundary,
          end: boundary + pulse.duration,
          signals: cloneTable(signals),
        });
      }
    }
  }

  #applyWake(runtime, wake, phase, tick) {
    if (!Array.isArray(wake)) throw new RuntimeError("invalid-wake", "wake должен быть массивом");
    for (const item of wake) {
      if (!Number.isSafeInteger(item)) {
        throw new RuntimeError("invalid-wake", "Граница пробуждения должна быть целым числом");
      }
      const past = phase === "init" ? item < 0 : item <= tick;
      if (past) throw new RuntimeError("invalid-wake", "Пробуждение назначено не на будущую границу");
      runtime.wakes.add(item);
    }
  }

  #applyCancel(runtime, cancel) {
    if (!Array.isArray(cancel)) throw new RuntimeError("invalid-wake", "cancelWake должен быть массивом");
    for (const item of cancel) {
      if (!Number.isSafeInteger(item)) {
        throw new RuntimeError("invalid-wake", "Граница пробуждения должна быть целым числом");
      }
      if (!runtime.wakes.has(item)) {
        throw new RuntimeError("unknown-wake", "Нельзя снять отсутствующее пробуждение");
      }
      runtime.wakes.delete(item);
    }
  }

  #readSends(patch, phase) {
    if (!Object.hasOwn(patch, "send")) return [];
    if (!Array.isArray(patch.send)) {
      throw new RuntimeError("invalid-message", "send должен быть массивом");
    }
    if (phase === "init" && patch.send.length > 0) {
      throw new RuntimeError("forbidden-send", "init не отправляет сообщения");
    }
    return patch.send.map((message) => this.#readMessage(message));
  }

  #readMessage(message) {
    assertPlain(message, "invalid-message", "Сообщение должно быть объектом");
    assertExactKeys(message, MESSAGE_KEYS, "invalid-message", "Сообщение содержит to, type и data");
    if (typeof message.to !== "string" || !this.#byId.has(message.to) || this.#byId.get(message.to).kind !== "participant") {
      throw new RuntimeError("invalid-message", "Получатель сообщения должен быть участником прогона");
    }
    if (typeof message.type !== "string" || message.type.length === 0) {
      throw new RuntimeError("invalid-message", "Тип сообщения должен быть непустой строкой");
    }
    return { to: message.to, type: message.type, data: cloneRuntimeJson(message.data) };
  }

  #deliver(orderedIds, sendsById, sentTick) {
    const buckets = new Map();
    for (const record of this.#records) {
      if (record.kind === "participant") buckets.set(record.id, []);
    }
    for (const id of orderedIds) {
      const sends = sendsById.get(id) ?? [];
      sends.forEach((message, sequence) => {
        buckets.get(message.to).push({
          from: id,
          to: message.to,
          sentTick,
          deliveryTick: sentTick + 1,
          sequence,
          type: message.type,
          data: message.data,
        });
      });
    }
    for (const list of buckets.values()) {
      const sorted = sortMessages(list);
      list.splice(0, list.length, ...sorted);
    }
    return buckets;
  }

  #writePort(tables, network, table) {
    if (!network || !table) return;
    const target = tables.get(network);
    for (const entry of table.values()) addToTable(target, entry.token, entry.value);
  }

  #writeWires(tables, record, runtime) {
    if (!runtime.wires || runtime.wires.size === 0) return;
    for (const [id, wire] of runtime.wires) {
      const found = this.#wireTarget(record, id);
      if (!found.known) continue;
      this.#writePort(tables, found.target, wire.output);
    }
  }

  #tableOf(network) {
    if (!this.#isNetwork(network) || !this.#published.tables.has(network)) {
      throw new ConfigError("not-in-simulation", "Сеть не входит в этот прогон");
    }
    return this.#published.tables.get(network);
  }

  #selectionTable(selection, mask) {
    const tables = this.#selection(selection);
    return combineMasked(tables.red, tables.green, mask);
  }

  #selection(selection) {
    if (!selection || typeof selection !== "object" || Array.isArray(selection)) {
      throw new ConfigError("invalid-selection", "Выбор сетей должен быть объектом {red, green}");
    }
    const keys = Object.keys(selection);
    if (keys.length !== 2 || !Object.hasOwn(selection, "red") || !Object.hasOwn(selection, "green")) {
      throw new ConfigError("invalid-selection", "Выбор сетей содержит только red и green");
    }
    return {
      red: this.#side(selection.red, "red"),
      green: this.#side(selection.green, "green"),
    };
  }

  #side(value, color) {
    if (value === null) return createTable();
    if (!this.#isNetwork(value)) {
      throw new ConfigError("invalid-selection", "Сторона выбора должна быть сетью или null");
    }
    if (!this.#published.tables.has(value)) {
      throw new ConfigError("not-in-simulation", "Сеть не входит в этот прогон");
    }
    if (value.color !== color) {
      throw new ConfigError("wrong-color", "Цвет сети не соответствует стороне выбора");
    }
    return this.#published.tables.get(value);
  }
}

function readRng(value) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 4294967295) {
    throw new RuntimeError("invalid-rng", "Состояние RNG должно быть целым uint32");
  }
  return value;
}

function indexPatches(list, byId) {
  const patches = new Map();
  for (const patch of list) {
    assertPlain(patch, "invalid-result", "Правка устройства должна быть объектом");
    if (typeof patch.id !== "string") {
      throw new RuntimeError("invalid-result", "Правка устройства должна содержать id");
    }
    for (const key of Object.keys(patch)) {
      if (!PATCH_KEYS.has(key)) {
        throw new RuntimeError("invalid-result", `Неизвестное поле правки ${key}`);
      }
    }
    if (patches.has(patch.id)) {
      throw new RuntimeError("duplicate-device", "Устройство повторяется в ответе");
    }
    const record = byId.get(patch.id);
    if (!record) throw new RuntimeError("unknown-device", "Неизвестное устройство в ответе");
    if (record.kind !== "participant") {
      throw new RuntimeError("not-participant", "Правка доступна только участнику транзакции");
    }
    patches.set(patch.id, patch);
  }
  return patches;
}

export async function createRuntime(snapshot, options) {
  return Simulation.start(snapshot, options);
}
