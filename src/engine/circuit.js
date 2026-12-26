const circuitData = new WeakMap();
const DATA_VERSION = "2.1.24";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNAL_TYPES = ["item", "fluid", "recipe", "entity", "virtual", "space-location", "asteroid-chunk", "quality"];
const QUALITIES = ["normal", "uncommon", "rare", "epic", "legendary"];
const COLORS = ["red", "green"];

function required(name, kind) {
  return { name, kind, required: true };
}

const PORT_FIELDS = [required("id", "id"), required("input", "id[]"), required("output", "id[]")];
const ARITHMETIC_FIELDS = [
  ...PORT_FIELDS, required("leftOperand", "Operand"), required("rightOperand", "Operand"),
  required("outputSignal", "Channel"),
];
const DEVICE_FORMS = new Map([
  ["constant", {
    variants: [required("signals", "Count[]"), required("sections", "Bank[]")].map((field) => ({
      key: field.name, fields: [...PORT_FIELDS, required("enabled", "bool"), field],
    })),
    validate: validateConstant,
  }],
  ["arithmetic", {
    variants: ["SUM", "MUL"].map((operation) => ({ operation, fields: ARITHMETIC_FIELDS })),
    leftOperand: "signal", rightOperand: "constant",
    validate: validateArithmetic,
  }],
]);

function ok(value) {
  return { ok: true, value };
}

function fault(path, code = "invalid-input") {
  return { ok: false, error: { code, path, retryable: false } };
}

class InvalidCircuit extends Error {
  constructor(path, code = "invalid-input") {
    super(code);
    this.path = path;
  }
}

function reject(path, code) {
  throw new InvalidCircuit(path, code);
}

function isId(value) {
  return typeof value === "string" && value.length > 0;
}

function isNat(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function isI32(value) {
  return Number.isInteger(value) && value >= -2147483648 && value <= 2147483647;
}

function checkI32(value, path) {
  if (!isI32(value)) reject(path);
}

// Закрытые DTO. Чтение описания схемы не должно вызывать пользовательские геттеры.
function record(value, path) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) reject(path);
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) reject(path);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string") reject(path);
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor.enumerable || !("value" in descriptor)) reject(pointer(path, key));
  }
}

function pointer(path, field) {
  return path + "/" + field.replaceAll("~", "~0").replaceAll("/", "~1");
}

function fields(value, path, required, optional = []) {
  record(value, path);
  for (const key of required) {
    if (!Object.hasOwn(value, key)) reject(pointer(path, key));
  }
  for (const key of Object.keys(value)) {
    if (!required.includes(key) && !optional.includes(key)) reject(pointer(path, key));
  }
}

function array(value, path) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) reject(path);
  if (Reflect.ownKeys(value).length !== value.length + 1) reject(path);
  for (let i = 0; i < value.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, i);
    if (!descriptor?.enumerable || !("value" in descriptor)) reject(`${path}/${i}`);
  }
}

// Копируем только проверенные поля. Входные массивы и записи остаются у клиента.
function frozenCopy(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return Object.freeze(value.map(frozenCopy));
  const copy = {};
  for (const key of Object.keys(value)) copy[key] = frozenCopy(value[key]);
  return Object.freeze(copy);
}

function signalId(signal) {
  return `${signal.type}/${signal.name}`;
}

function checkSignal(signal, path) {
  if (!SIGNAL_TYPES.includes(signal.type)) reject(path + "/type");
  if (!isId(signal.name)) reject(path + "/name");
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
  return Object.freeze({ profile: facts.profile, version: facts.version, signals, qualities });
}

function checkChannel(channel, path, facts) {
  fields(channel, path, ["type", "name", "quality"]);
  checkSignal(channel, path);
  if (!isId(channel.quality)) reject(path + "/quality");
  const signal = facts.signals.get(signalId(channel));
  if (!signal) reject(path, "unknown-id");
  const quality = facts.qualities.get(channel.quality);
  if (!quality) reject(path + "/quality", "unsupported-quality");
  // Внутри Circuit номер качества — индекс в Facts, а не игровой level.
  return signal.index * facts.qualities.size + quality.index;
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

function validateOperand(operand, path, facts, expected) {
  if (operand && Object.hasOwn(operand, "constant")) {
    fields(operand, path, ["constant"]);
    checkI32(operand.constant, path + "/constant");
    if (expected !== "constant") reject(path, "unsupported-case");
    return;
  }
  fields(operand, path, ["signal", "source"]);
  array(operand.source, path + "/source");
  let previous = -1;
  for (const [i, color] of operand.source.entries()) {
    const index = COLORS.indexOf(color);
    if (index <= previous) reject(`${path}/source/${i}`);
    previous = index;
  }
  if (operand.signal === "each") reject(path + "/signal", "unsupported-case");
  const key = checkChannel(operand.signal, path + "/signal", facts);
  if (expected !== "signal") reject(path, "unsupported-case");
  return key;
}

function validateArithmetic(device, path, facts, { form }) {
  const inputKey = validateOperand(device.leftOperand, path + "/leftOperand", facts, form.leftOperand);
  validateOperand(device.rightOperand, path + "/rightOperand", facts, form.rightOperand);
  if (device.outputSignal === "each") reject(path + "/outputSignal", "unsupported-case");
  const outputKey = checkChannel(device.outputSignal, path + "/outputSignal", facts);
  return { inputKey, outputKey };
}

function checkPort(port, path, networks) {
  array(port, path);
  const colors = new Set();
  for (const [i, id] of port.entries()) {
    const item = `${path}/${i}`;
    if (!isId(id)) reject(item);
    const network = networks.get(id);
    if (!network) reject(item, "unknown-id");
    if (colors.has(network.color)) reject(item);
    colors.add(network.color);
  }
}

function deviceForm(type, path) {
  const form = DEVICE_FORMS.get(type);
  if (!form) {
    const future = ["decider", "selector", "event"];
    reject(path + "/type", future.includes(type) ? "unsupported-case" : "invalid-input");
  }
  return form;
}

function selectVariant(device, path, variants) {
  if (device.type === "constant") {
    const variant = variants.find(({ key }) => Object.hasOwn(device, key));
    if (!variant) reject(path);
    return variant;
  }
  const variant = variants.find(({ operation }) => operation === device.operation);
  if (!variant) {
    const future = ["SUB", "DIV", "MOD", "POW", "SHL", "SHR", "AND", "OR", "XOR"];
    reject(path + "/operation", future.includes(device.operation) ? "unsupported-case" : "invalid-input");
  }
  return variant;
}

function checkDevice(device, path, facts, networks, groups) {
  record(device, path);
  const form = deviceForm(device.type, path);
  const variant = selectVariant(device, path, form.variants);
  const names = ["type"];
  const optional = [];
  if (variant.operation) names.push("operation");
  for (const { name, required } of variant.fields) {
    if (required) names.push(name);
    else optional.push(name);
  }
  fields(device, path, names, optional);
  if (!isId(device.id)) reject(path + "/id");
  checkPort(device.input, path + "/input", networks);
  checkPort(device.output, path + "/output", networks);
  return form.validate(device, path, facts, { form, variant, groups });
}

// Физические связи и подписки на каналы различаются. Устройство с пустой
// маской остаётся в списке подключений, но не зависит от входных сигналов.
function connect(device, keys, networks, connections, dependencies, operations) {
  for (const networkId of new Set([...device.input, ...device.output])) {
    const directions = [];
    if (device.input.includes(networkId)) directions.push("in");
    if (device.output.includes(networkId)) directions.push("out");
    connections.get(networkId).push(Object.freeze({
      networkId, deviceId: device.id, directions: Object.freeze(directions),
    }));
  }

  if (device.type !== "arithmetic") return;
  const { source } = device.leftOperand;
  const inputs = device.input.filter((id) => source.includes(networks.get(id).color));
  const operation = Object.freeze({ device, ...keys, inputs: Object.freeze(inputs) });
  operations.push(operation);
  for (const id of inputs) {
    const channels = dependencies.get(id);
    if (!channels.has(keys.inputKey)) channels.set(keys.inputKey, []);
    channels.get(keys.inputKey).push(operation);
  }
}

function buildPlan(definition, facts) {
  fields(definition, "", ["schemeId", "profile", "version", "networks", "devices"], ["world", "program"]);
  checkProfile(definition);
  if (definition.profile !== facts.profile) reject("/profile");
  if (!isId(definition.schemeId) || !UUID.test(definition.schemeId)) reject("/schemeId");
  if (Object.hasOwn(definition, "world")) {
    const { world } = definition;
    fields(world, "/world", ["origin", "dayLength"]);
    if (!isNat(world.origin)) reject("/world/origin");
    if (!isNat(world.dayLength) || world.dayLength === 0) reject("/world/dayLength");
  }
  if (Object.hasOwn(definition, "program")) {
    fields(definition.program, "/program", ["version", "modules", "entries"]);
    reject("/program", "unsupported-case");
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
    const keys = checkDevice(device, path, facts, networks, groups);
    if (devices.has(device.id)) reject(path + "/id", "duplicate-id");
    const copy = frozenCopy(device);
    devices.set(copy.id, copy);
    connect(copy, keys, networks, connections, dependencies, operations);
  }
  for (const [i, network] of definition.networks.entries()) {
    const rows = connections.get(network.id);
    if (!rows.length) reject(`/networks/${i}`);
    Object.freeze(rows);
    for (const readers of dependencies.get(network.id).values()) Object.freeze(readers);
  }

  return Object.freeze({
    schemeId: definition.schemeId, facts, world: frozenCopy(definition.world),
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
    const variants = deviceForm(type, "").variants.map(({ operation, fields }) =>
      operation ? { operation, fields } : { fields });
    return frozenCopy({ type, variants });
  });
}

export function getOperations(type) {
  return resultOf(() => Object.freeze(deviceForm(type, "").variants
    .filter(({ operation }) => operation)
    .map(({ operation }) => operation)));
}

/** @internal Доступ к проверенным устройствам и каналам без выдачи изменяемых индексов. */
export function getCircuitData(circuit) {
  return circuitData.get(circuit);
}

function checkSimulationOptions(options) {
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
    reject("/executor", "unsupported-case");
  }
  if (Object.hasOwn(options, "historyLimit")) reject("/historyLimit", "unsupported-case");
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
        const checked = resultOf(() => checkSimulationOptions(options));
        if (!checked.ok) return checked;
        return startSimulation(circuit);
      };
    }
    circuitData.set(circuit, Object.freeze({
      devices: plan.deviceList,
      operations: plan.operations,
      readers: (networkId, key) => plan.dependencies.get(networkId)?.get(key),
      resolveChannel: (channel) => resultOf(() => checkChannel(channel, "/channel", plan.facts)),
    }));
    return Object.freeze(circuit);
  });
}
