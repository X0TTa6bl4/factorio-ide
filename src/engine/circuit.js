import { arithmetic, evaluateArithmetic, validateArithmetic } from "./arithmetic.js";
import { evaluateDecider, validateDecider } from "./decider.js";
import {
  bindingDirectionsMatchPorts, lookupProgramEntry, validateProgram,
} from "./event-program.js";
import { selectorForm } from "./selector.js";
import {
  COLORS, InvalidCircuit, array, checkChannel, checkI32, checkSignal, comparisons,
  fields, isId, record, reject, required, signalId,
} from "./validation.js";

const circuitData = new WeakMap();
const DATA_VERSION = "2.1.24";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QUALITIES = ["normal", "uncommon", "rare", "epic", "legendary"];

const PORT_FIELDS = [required("id", "id"), required("input", "id[]"), required("output", "id[]")];
const ARITHMETIC_FIELDS = [
  ...PORT_FIELDS, required("leftOperand", "Operand"), required("rightOperand", "Operand"),
  required("outputSignal", "Channel|each"),
];
const DEVICE_FORMS = new Map([
  ["constant", {
    variants: [required("signals", "Count[]"), required("sections", "Bank[]")].map((field) => ({
      key: field.name, fields: [...PORT_FIELDS, required("enabled", "bool"), field],
    })),
    validate: validateConstant,
  }],
  ["arithmetic", {
    variants: Object.keys(arithmetic).map((operation) => ({ operation, fields: ARITHMETIC_FIELDS })),
    validate: validateArithmetic,
    evaluate: evaluateArithmetic,
  }],
  ["decider", {
    variants: [{ fields: [
      ...PORT_FIELDS, required("conditions", "Condition+"),
      required("whenTrue", "Output[]"), required("whenFalse", "Output[]"),
    ] }],
    comparisons,
    validate: validateDecider,
    evaluate: evaluateDecider,
  }],
  ["selector", selectorForm(PORT_FIELDS)],
  ["event", {
    variants: [{ fields: [...PORT_FIELDS, required("entry", "id")] }],
    validate: validateEvent,
  }],
]);

function ok(value) {
  return { ok: true, value };
}

function fault(path, code = "invalid-input") {
  return { ok: false, error: { code, path, retryable: false } };
}

function isNat(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

// Копируем только проверенные поля. Входные массивы и записи остаются у клиента.
function frozenCopy(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return Object.freeze(value.map(frozenCopy));
  const copy = {};
  for (const key of Object.keys(value)) copy[key] = frozenCopy(value[key]);
  return Object.freeze(copy);
}

function checkProfile(input) {
  if (input.profile !== "base" && input.profile !== "space-age") reject("/profile");
  if (!isId(input.version)) reject("/version");
  if (input.version !== DATA_VERSION) reject("/version", "unsupported-version");
}

function indexFacts(facts) {
  fields(facts, "", ["profile", "version", "qualities", "signals"]);
  checkProfile(facts);
  array(facts.qualities, "/qualities");
  array(facts.signals, "/signals");

  const qualities = new Map();
  const expected = facts.profile === "base" ? ["normal"] : QUALITIES;
  for (const [i, grade] of facts.qualities.entries()) {
    const path = `/qualities/${i}`;
    fields(grade, path, ["name", "level", "labels"]);
    if (qualities.has(grade.name)) reject(path + "/name", "duplicate-id");
    if (grade.name !== expected[i]) reject(path + "/name");
    if (!isNat(grade.level) || (i > 0 && grade.level <= facts.qualities[i - 1].level)) reject(path + "/level");
    fields(grade.labels, path + "/labels", [], ["ru", "en"]);
    for (const locale of Object.keys(grade.labels)) {
      if (!isId(grade.labels[locale])) reject(path + "/labels/" + locale);
    }
    qualities.set(grade.name, Object.freeze({ index: i, grade: frozenCopy(grade) }));
  }
  if (qualities.size !== expected.length) reject("/qualities");

  const signals = new Map();
  for (const [i, signal] of facts.signals.entries()) {
    const path = `/signals/${i}`;
    fields(signal, path, ["type", "name"], ["stackSize", "weight"]);
    checkSignal(signal, path);
    if (signal.type === "virtual" && ["signal-each", "signal-anything", "signal-everything"].includes(signal.name)) {
      reject(path + "/name");
    }
    const id = signalId(signal);
    if (signals.has(id)) reject(path, "duplicate-id");
    if (Object.hasOwn(signal, "stackSize") && (!isNat(signal.stackSize) || signal.stackSize === 0)) {
      reject(path + "/stackSize");
    }
    if (Object.hasOwn(signal, "weight") && (!Number.isFinite(signal.weight) || signal.weight <= 0)) {
      reject(path + "/weight");
    }
    signals.set(id, Object.freeze({ index: i, signal: frozenCopy(signal) }));
  }
  // Номер канала кодирует пару индексов. Здесь хранятся ссылки на уже проверенные записи.
  const items = Array.from(signals.values(), (entry) => entry.signal);
  const grades = Array.from(qualities.values(), (entry) => entry.grade);
  return Object.freeze({
    profile: facts.profile, version: facts.version, signals, qualities,
    signalAt: (key) => items[Math.floor(key / grades.length)],
    gradeAt: (key) => grades[key % grades.length],
  });
}

function sameFilters(first, next) {
  return first.length === next.length && first.every((filter, i) => {
    const other = next[i];
    return filter.min === other.min && filter.max === other.max
      && filter.signal.type === other.signal.type && filter.signal.name === other.signal.name
      && filter.signal.quality === other.signal.quality;
  });
}

function validateBank(bank, path, facts, groups) {
  fields(bank, path, ["active", "multiplier", "filters"], ["group"]);
  if (typeof bank.active !== "boolean") reject(path + "/active");
  if (!Number.isFinite(bank.multiplier)) reject(path + "/multiplier");
  array(bank.filters, path + "/filters");
  for (const [i, filter] of bank.filters.entries()) {
    const item = `${path}/filters/${i}`;
    fields(filter, item, ["signal", "min", "max"]);
    checkChannel(filter.signal, item + "/signal", facts);
    checkI32(filter.min, item + "/min");
    if (filter.max !== null) checkI32(filter.max, item + "/max");
  }
  if (Object.hasOwn(bank, "group")) {
    if (!isId(bank.group)) reject(path + "/group");
    const first = groups.get(bank.group);
    if (first && !sameFilters(first, bank.filters)) reject(path + "/filters");
    if (!first) groups.set(bank.group, bank.filters);
  }
}

function validateConstant(device, path, facts, { variant, groups }) {
  if (device.input.length !== 0) reject(path + "/input");
  if (typeof device.enabled !== "boolean") reject(path + "/enabled");
  if (variant.key === "sections") {
    array(device.sections, path + "/sections");
    for (const [i, bank] of device.sections.entries()) {
      validateBank(bank, `${path}/sections/${i}`, facts, groups);
    }
    return;
  }
  array(device.signals, path + "/signals");
  for (const [i, count] of device.signals.entries()) {
    const item = `${path}/signals/${i}`;
    fields(count, item, ["signal", "constant"]);
    checkChannel(count.signal, item + "/signal", facts);
    checkI32(count.constant, item + "/constant");
  }
}

function checkPort(port, path, networks, allowSameColor) {
  array(port, path);
  const colors = new Set();
  const seen = new Set();
  for (const [i, id] of port.entries()) {
    const item = `${path}/${i}`;
    if (!isId(id)) reject(item);
    if (seen.has(id)) reject(item);
    seen.add(id);
    const network = networks.get(id);
    if (!network) reject(item, "unknown-id");
    if (!allowSameColor && colors.has(network.color)) reject(item);
    colors.add(network.color);
  }
}

function validateEvent(device, path, facts, ctx) {
  if (!isId(device.entry)) reject(path + "/entry");
  const program = ctx.program;
  if (!program) return;
  const progEntry = lookupProgramEntry(program.entriesByEntry, device.entry, path);
  if (progEntry.deviceId !== device.id) reject(path + "/entry", "unknown-id");
  const entryPath = program.entryPathByDevice.get(device.id) ?? "/program/entries/0";
  bindingDirectionsMatchPorts(progEntry, path, device, entryPath);
}

function deviceForm(type, path) {
  const form = DEVICE_FORMS.get(type);
  if (!form) reject(path + "/type");
  return form;
}

function selectVariant(device, path, variants) {
  if (variants.length === 1 && !variants[0].operation) return variants[0];
  if (device.type === "constant") {
    const variant = variants.find(({ key }) => Object.hasOwn(device, key));
    if (!variant) reject(path);
    return variant;
  }
  const variant = variants.find(({ operation }) => operation === device.operation);
  if (!variant) reject(path + "/operation");
  return variant;
}

function checkDevice(device, path, facts, networks, groups, world, program) {
  record(device, path);
  const form = deviceForm(device.type, path);
  const variant = selectVariant(device, path, form.variants);
  const names = ["type"];
  const optional = [];
  if (variant.operation) names.push("operation");
  for (const { name, required: need } of variant.fields) {
    if (need) names.push(name);
    else optional.push(name);
  }
  fields(device, path, names, optional);
  if (!isId(device.id)) reject(path + "/id");
  const isEvent = device.type === "event";
  checkPort(device.input, path + "/input", networks, isEvent);
  checkPort(device.output, path + "/output", networks, isEvent);
  const plan = form.validate(device, path, facts, { variant, networks, groups, world, program });
  if (plan) return { ...plan, evaluate: form.evaluate };
}

// Физические связи и подписки на каналы различаются. Устройство с пустой
// маской остаётся в списке подключений, но не зависит от входных сигналов.
function connect(device, plan, connections, dependencies, operations) {
  for (const networkId of new Set([...device.input, ...device.output])) {
    const directions = [];
    if (device.input.includes(networkId)) directions.push("in");
    if (device.output.includes(networkId)) directions.push("out");
    connections.get(networkId).push(Object.freeze({
      networkId, deviceId: device.id, directions: Object.freeze(directions),
    }));
  }

  if (!plan) return;
  const { reads, ...config } = plan;
  const operation = Object.freeze({ device, ...config });
  operations.push(operation);
  for (const { key, inputs } of reads) {
    if (!inputs) continue;
    const channel = typeof key === "number" ? key : "each";
    for (const id of inputs) {
      const channels = dependencies.get(id);
      if (!channels.has(channel)) channels.set(channel, []);
      const readers = channels.get(channel);
      if (readers.at(-1) !== operation) readers.push(operation);
    }
  }
}

function collectDeviceIds(devices) {
  const deviceIds = new Set();
  const eventIds = new Set();
  let hasEvent = false;
  array(devices, "/devices");
  for (const [i, device] of devices.entries()) {
    const path = `/devices/${i}`;
    record(device, path);
    if (!isId(device.id)) reject(path + "/id");
    if (typeof device.type !== "string" || device.type.length === 0) reject(path + "/type");
    deviceIds.add(device.id);
    if (device.type === "event") {
      hasEvent = true;
      eventIds.add(device.id);
    }
  }
  return { deviceIds, eventIds, hasEvent };
}

function buildPlan(definition, facts) {
  fields(definition, "", ["schemeId", "profile", "version", "networks", "devices"], ["world", "program"]);
  checkProfile(definition);
  if (definition.profile !== facts.profile) reject("/profile");
  if (!isId(definition.schemeId) || !UUID.test(definition.schemeId)) reject("/schemeId");
  let world;
  if (Object.hasOwn(definition, "world")) {
    fields(definition.world, "/world", ["origin", "dayLength"]);
    const { origin, dayLength } = definition.world;
    if (!isNat(origin)) reject("/world/origin");
    if (!isNat(dayLength) || dayLength === 0) reject("/world/dayLength");
    world = Object.freeze({ origin, dayLength });
  }

  const { deviceIds, eventIds, hasEvent } = collectDeviceIds(definition.devices);

  let program = null;
  if (hasEvent && !Object.hasOwn(definition, "program")) reject("/program");
  if (Object.hasOwn(definition, "program")) {
    array(definition.networks, "/networks");
    const networksPreview = new Map();
    for (const [i, network] of definition.networks.entries()) {
      const path = `/networks/${i}`;
      fields(network, path, ["id", "color"]);
      if (!isId(network.id)) reject(path + "/id");
      if (!COLORS.includes(network.color)) reject(path + "/color");
      networksPreview.set(network.id, network);
    }
    program = Object.freeze(validateProgram(
      definition.program, "/program", networksPreview, deviceIds, eventIds,
    ));
  }

  array(definition.networks, "/networks");
  array(definition.devices, "/devices");

  const networks = new Map();
  const devices = new Map();
  const groups = new Map();
  const connections = new Map();
  const dependencies = new Map();
  const operations = [];
  for (const [i, network] of definition.networks.entries()) {
    const path = `/networks/${i}`;
    fields(network, path, ["id", "color"]);
    if (!isId(network.id)) reject(path + "/id");
    if (networks.has(network.id)) reject(path + "/id", "duplicate-id");
    if (!COLORS.includes(network.color)) reject(path + "/color");
    networks.set(network.id, frozenCopy(network));
    connections.set(network.id, []);
    dependencies.set(network.id, new Map());
  }
  for (const [i, device] of definition.devices.entries()) {
    const path = `/devices/${i}`;
    const plan = checkDevice(device, path, facts, networks, groups, world, program);
    if (devices.has(device.id)) reject(path + "/id", "duplicate-id");
    const copy = frozenCopy(device);
    devices.set(copy.id, copy);
    connect(copy, plan, connections, dependencies, operations);
  }
  for (const [i, network] of definition.networks.entries()) {
    const rows = connections.get(network.id);
    if (!rows.length) reject(`/networks/${i}`);
    const hasOrdinary = rows.some(({ deviceId }) => devices.get(deviceId)?.type !== "event");
    if (!hasOrdinary) reject(`/networks/${i}`);
    Object.freeze(rows);
    for (const readers of dependencies.get(network.id).values()) Object.freeze(readers);
  }

  if (hasEvent) {
    const ordered = [...eventIds];
    if (definition.program.entries.some(({ deviceId }, i) => deviceId !== ordered[i]) ||
        ordered.length !== definition.program.entries.length) reject("/program/entries");
  }

  return Object.freeze({
    schemeId: definition.schemeId, facts, world, hasEvent,
    program: hasEvent ? frozenCopy(definition.program) : null,
    networks, devices, connections, dependencies, operations: Object.freeze(operations),
    networkList: Object.freeze([...networks.values()]),
    deviceList: Object.freeze([...devices.values()]),
  });
}

function lookup(index, id, path) {
  if (!isId(id)) return fault(path);
  if (!index.has(id)) return fault(path, "unknown-id");
  return ok(index.get(id));
}

function page(list, offset, limit) {
  if (!isNat(offset)) return fault("/offset");
  if (!isNat(limit) || limit === 0) return fault("/limit");
  return ok(Object.freeze(list.slice(offset, offset + limit)));
}

function resultOf(action) {
  try {
    return ok(action());
  } catch (error) {
    if (error instanceof InvalidCircuit) return fault(error.path, error.message);
    throw error;
  }
}

export function getCombinatorTypes() {
  return ok(Object.freeze([...DEVICE_FORMS.keys()]));
}

export function getSchema(type) {
  return resultOf(() => {
    const variants = deviceForm(type, "").variants.map(({ operation, fields: fieldList }) =>
      operation ? { operation, fields: fieldList } : { fields: fieldList });
    return frozenCopy({ type, variants });
  });
}

export function getOperations(type) {
  return resultOf(() => {
    const form = deviceForm(type, "");
    if (form.comparisons) return Object.freeze(Object.keys(form.comparisons));
    return Object.freeze(form.variants.filter(({ operation }) => operation).map(({ operation }) => operation));
  });
}

/** @internal Доступ к проверенным устройствам и каналам без выдачи изменяемых индексов. */
export function getCircuitData(circuit) {
  return circuitData.get(circuit);
}

function checkSimulationOptions(options, hasEvent) {
  fields(options, "", [], ["historyLimit", "executor"]);
  if (Object.hasOwn(options, "historyLimit") && (!isNat(options.historyLimit) || options.historyLimit === 0)) {
    reject("/historyLimit");
  }
  if (Object.hasOwn(options, "executor")) {
    const port = options.executor;
    const methods = ["prepare", "evaluate", "commit", "discard", "restore", "close"];
    if (!port || typeof port !== "object" || Array.isArray(port)) reject("/executor");
    for (const name of methods) {
      let method;
      for (let obj = port; obj && !method; obj = Object.getPrototypeOf(obj)) {
        method = Object.getOwnPropertyDescriptor(obj, name);
      }
      if (typeof method?.value !== "function") reject("/executor/" + name);
    }
    if (!hasEvent) reject("/executor", "unsupported-case");
    return port;
  }
  if (Object.hasOwn(options, "historyLimit") && !hasEvent) reject("/historyLimit", "unsupported-case");
  return null;
}

export function prepareCircuit(definition, facts, startSimulation) {
  return resultOf(() => {
    const plan = buildPlan(definition, indexFacts(facts));
    const circuit = {
      getNetwork: (id) => lookup(plan.networks, id, "/id"),
      getCombinator: (id) => lookup(plan.devices, id, "/id"),
      getNetworks: (offset, limit) => page(plan.networkList, offset, limit),
      getCombinators: (offset, limit) => page(plan.deviceList, offset, limit),
      getConnections: (networkId) => lookup(plan.connections, networkId, "/networkId"),
    };
    if (startSimulation) {
      circuit.createSimulation = async (options = {}) => {
        const checked = resultOf(() => checkSimulationOptions(options, plan.hasEvent));
        if (!checked.ok) return checked;
        if (plan.hasEvent && !checked.value) return fault("", "not-ready");
        return startSimulation(circuit, checked.value);
      };
    }
    circuitData.set(circuit, Object.freeze({
      devices: plan.deviceList,
      program: plan.program,
      operations: plan.operations,
      signalAt: plan.facts.signalAt,
      gradeAt: plan.facts.gradeAt,
      readers: (networkId, key) => plan.dependencies.get(networkId)?.get(key),
      resolveChannel: (channel) => resultOf(() => checkChannel(channel, "/channel", plan.facts)),
    }));
    return Object.freeze(circuit);
  });
}
