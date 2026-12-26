import { checkChannel, isI32, prepareOperand, reject, sameMask } from "./validation.js";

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

export function validateArithmetic(device, path, facts, { networks }) {
  const left = prepareOperand(device.leftOperand, path + "/leftOperand", facts, device.input, networks, ["each"]);
  const right = prepareOperand(device.rightOperand, path + "/rightOperand", facts, device.input, networks, ["each"]);
  if (left.key === "each" && right.key === "each") reject(path + "/rightOperand/signal");
  const each = left.key === "each" || right.key === "each";
  if (each && left.inputs && right.inputs) {
    if (!sameMask(device.leftOperand.source, device.rightOperand.source)) {
      reject(path + "/rightOperand/source", "unsupported-case");
    }
  }
  if (device.outputSignal === "each" && !each) reject(path + "/outputSignal");
  const outputKey = device.outputSignal === "each"
    ? "each" : checkChannel(device.outputSignal, path + "/outputSignal", facts);
  return { left, right, outputKey, calculate: arithmetic[device.operation], reads: [left, right] };
}

export function evaluateArithmetic({ device, left, right, outputKey, calculate }, run) {
  const table = new Map();
  const leftEach = left.key === "each";
  if (!leftEach && right.key !== "each") {
    const result = calculate(run.scalar(left), run.scalar(right));
    if (result === null) return null;
    run.add(table, outputKey, device.outputSignal, result);
    return table;
  }

  const each = leftEach ? left : right;
  const other = run.scalar(leftEach ? right : left);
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
