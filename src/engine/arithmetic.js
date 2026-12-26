import { COLORS, array, checkChannel, checkI32, fields, isI32, reject } from "./validation.js";

// null обозначает неподтверждённый расчёт. Ноль остаётся обычным результатом.
function multiply(left, right) {
  const product = left * right;
  return isI32(product) ? product : null;
}

function canDivide(left, right) {
  return right !== 0 && !(left === -2147483648 && right === -1);
}

function power(base, exponent) {
  if (exponent <= 0) return null;
  if (base === 0 || base === 1) return base;
  if (base === -1) return exponent % 2 === 0 ? 1 : -1;
  if (exponent > 31) return null;
  let value = 1;
  for (let i = 0; i < exponent; i++) {
    value = multiply(value, base);
    if (value === null) return null;
  }
  return value;
}

export const arithmetic = Object.freeze({
  SUM: (x, y) => (x + y) | 0,
  SUB: (x, y) => (x - y) | 0,
  MUL: multiply,
  DIV: (x, y) => canDivide(x, y) ? Math.trunc(x / y) : null,
  MOD: (x, y) => canDivide(x, y) ? x % y : null,
  POW: power,
  SHL: (x, y) => y >= 0 && y < 32 ? x << y : null,
  SHR: (x, y) => y >= 0 && y < 32 ? x >> y : null,
  AND: (x, y) => x & y,
  OR: (x, y) => x | y,
  XOR: (x, y) => x ^ y,
});

function prepareOperand(operand, path, facts, ports, networks) {
  if (operand && Object.hasOwn(operand, "constant")) {
    fields(operand, path, ["constant"]);
    checkI32(operand.constant, path + "/constant");
    return Object.freeze({ constant: operand.constant });
  }

  fields(operand, path, ["signal", "source"]);
  array(operand.source, path + "/source");
  let previous = -1;
  for (const [i, color] of operand.source.entries()) {
    const index = COLORS.indexOf(color);
    if (index <= previous) reject(`${path}/source/${i}`);
    previous = index;
  }
  const key = operand.signal === "each" ? "each" : checkChannel(operand.signal, path + "/signal", facts);
  const inputs = ports.filter((id) => operand.source.includes(networks.get(id).color));
  return Object.freeze({ key, inputs: Object.freeze(inputs) });
}

export function validateArithmetic(device, path, facts, { networks }) {
  const left = prepareOperand(device.leftOperand, path + "/leftOperand", facts, device.input, networks);
  const right = prepareOperand(device.rightOperand, path + "/rightOperand", facts, device.input, networks);
  if (left.key === "each" && right.key === "each") reject(path + "/rightOperand/signal");
  const each = left.key === "each" || right.key === "each";
  if (each && left.inputs && right.inputs) {
    const a = device.leftOperand.source;
    const b = device.rightOperand.source;
    if (a.length !== b.length || a.some((color, i) => color !== b[i])) {
      reject(path + "/rightOperand/source", "unsupported-case");
    }
  }
  if (device.outputSignal === "each" && !each) reject(path + "/outputSignal");
  const outputKey = device.outputSignal === "each"
    ? "each" : checkChannel(device.outputSignal, path + "/outputSignal", facts);
  return { left, right, outputKey, calculate: arithmetic[device.operation] };
}

function scalar(operand, run) {
  return operand.constant ?? run.sumOn(operand.inputs, operand.key);
}

export function evaluateArithmetic({ device, left, right, outputKey, calculate }, run) {
  const table = new Map();
  const leftEach = left.key === "each";
  if (!leftEach && right.key !== "each") {
    const result = calculate(scalar(left, run), scalar(right, run));
    if (result === null) return null;
    run.add(table, outputKey, device.outputSignal, result);
    return table;
  }

  const each = leftEach ? left : right;
  const other = scalar(leftEach ? right : left, run);
  for (const [key, signal] of run.channelsOn(each.inputs)) {
    const value = run.sumOn(each.inputs, key);
    // Канал есть на одном из входов. Полное погашение цветов для Each ещё не сверено.
    if (value === 0) return null;
    const result = leftEach ? calculate(value, other) : calculate(other, value);
    if (result === null) return null;
    if (outputKey === "each") run.add(table, key, signal, result);
    else run.add(table, outputKey, device.outputSignal, result);
  }
  return table;
}
