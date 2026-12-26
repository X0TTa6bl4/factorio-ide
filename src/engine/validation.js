const SIGNAL_TYPES = ["item", "fluid", "recipe", "entity", "virtual", "space-location", "asteroid-chunk", "quality"];
export const COLORS = Object.freeze(["red", "green"]);

export class InvalidCircuit extends Error {
  constructor(path, code = "invalid-input") {
    super(code);
    this.path = path;
  }
}

export function reject(path, code) {
  throw new InvalidCircuit(path, code);
}

export function required(name, kind) {
  return { name, kind, required: true };
}

export const comparisons = Object.freeze({
  GT: (a, b) => a > b,
  LT: (a, b) => a < b,
  EQ: (a, b) => a === b,
  GTE: (a, b) => a >= b,
  LTE: (a, b) => a <= b,
  NEQ: (a, b) => a !== b,
});

export function comparison(name, path) {
  if (typeof name !== "string" || !Object.hasOwn(comparisons, name)) reject(path);
  return comparisons[name];
}

export function isId(value) {
  return typeof value === "string" && value.length > 0;
}

export function isI32(value) {
  return Number.isInteger(value) && value >= -2147483648 && value <= 2147483647;
}

export function checkI32(value, path) {
  if (!isI32(value)) reject(path);
}

// Закрытые DTO. Чтение описания схемы не должно вызывать пользовательские геттеры.
export function record(value, path) {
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

export function fields(value, path, required, optional = []) {
  record(value, path);
  for (const key of required) {
    if (!Object.hasOwn(value, key)) reject(pointer(path, key));
  }
  for (const key of Object.keys(value)) {
    if (!required.includes(key) && !optional.includes(key)) reject(pointer(path, key));
  }
}

export function array(value, path) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) reject(path);
  if (Reflect.ownKeys(value).length !== value.length + 1) reject(path);
  for (let i = 0; i < value.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, i);
    if (!descriptor?.enumerable || !("value" in descriptor)) reject(`${path}/${i}`);
  }
}

export function signalId(signal) {
  return `${signal.type}/${signal.name}`;
}

export function checkSignal(signal, path) {
  if (!SIGNAL_TYPES.includes(signal.type)) reject(path + "/type");
  if (!isId(signal.name)) reject(path + "/name");
}

export function checkChannel(channel, path, facts) {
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

export function prepareInputs(source, path, ports, networks) {
  array(source, path);
  let previous = -1;
  for (const [i, color] of source.entries()) {
    const index = COLORS.indexOf(color);
    if (index <= previous) reject(`${path}/${i}`);
    previous = index;
  }
  return Object.freeze(ports.filter((id) => source.includes(networks.get(id).color)));
}

export function sameMask(a, b) {
  return a.length === b.length && a.every((color, i) => color === b[i]);
}

export function prepareOperand(operand, path, facts, ports, networks, meta = []) {
  if (operand && Object.hasOwn(operand, "constant")) {
    fields(operand, path, ["constant"]);
    checkI32(operand.constant, path + "/constant");
    return Object.freeze({ constant: operand.constant });
  }
  fields(operand, path, ["signal", "source"]);
  const inputs = prepareInputs(operand.source, path + "/source", ports, networks);
  const key = meta.includes(operand.signal) ? operand.signal : checkChannel(operand.signal, path + "/signal", facts);
  return Object.freeze({ key, inputs });
}
