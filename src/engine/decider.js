import {
  array, checkChannel, checkI32, fields, prepareInputs, prepareOperand, reject, sameMask,
} from "./validation.js";

const META = ["each", "anything", "everything"];
export const comparisons = Object.freeze({
  GT: (a, b) => a > b,
  LT: (a, b) => a < b,
  EQ: (a, b) => a === b,
  GTE: (a, b) => a >= b,
  LTE: (a, b) => a <= b,
  NEQ: (a, b) => a !== b,
});

function prepareBranch(outputs, path, eachMask, facts, ports, networks) {
  array(outputs, path);
  const keys = new Set();
  const branch = [];
  for (const [i, output] of outputs.entries()) {
    const item = `${path}/${i}`;
    const fixed = output && Object.hasOwn(output, "constant");
    fields(output, item, ["signal", fixed ? "constant" : "source"]);
    if (fixed) checkI32(output.constant, item + "/constant");
    const inputs = fixed ? undefined : prepareInputs(output.source, item + "/source", ports, networks);
    const meta = META.includes(output.signal);
    const key = meta ? output.signal : checkChannel(output.signal, item + "/signal", facts);
    if (key === "each" && !eachMask) reject(item + "/signal");
    if (key === "everything" && eachMask) reject(item + "/signal");
    if (fixed && meta && key !== "each") reject(item + "/signal", "unsupported-case");
    if (!fixed && !meta && eachMask) reject(item + "/signal", "unsupported-case");
    if (key === "each" && !fixed && !sameMask(eachMask, output.source)) {
      reject(item + "/source", "unsupported-case");
    }
    if (keys.has(key)) reject(item + "/signal", "unsupported-case");
    keys.add(key);
    const signal = meta ? key : Object.freeze({ ...output.signal });
    branch.push(Object.freeze({ key, signal, inputs, constant: fixed ? output.constant : undefined }));
  }
  return Object.freeze(branch);
}

export function validateDecider(device, path, facts, { networks }) {
  const { conditions, input } = device;
  array(conditions, path + "/conditions");
  if (conditions.length === 0) reject(path + "/conditions");

  // OR начинает новую группу. Все сравнения внутри группы соединены AND.
  const groups = [[]];
  const reads = [];
  let firstOr;
  let meta;
  let each;
  let eachMask;
  for (const [i, row] of conditions.entries()) {
    const item = `${path}/conditions/${i}`;
    const names = ["leftOperand", "rightOperand", "operation"];
    if (i > 0) names.push("logic");
    fields(row, item, names);
    if (typeof row.operation !== "string" || !Object.hasOwn(comparisons, row.operation)) reject(item + "/operation");
    if (i > 0 && row.logic !== "AND" && row.logic !== "OR") reject(item + "/logic");
    if (row.logic === "OR") {
      firstOr ??= item + "/logic";
      groups.push([]);
    }

    const left = prepareOperand(row.leftOperand, item + "/leftOperand", facts, input, networks, META);
    if (!left.inputs) reject(item + "/leftOperand");
    const right = prepareOperand(row.rightOperand, item + "/rightOperand", facts, input, networks);
    if (typeof left.key === "string") {
      if (meta && meta !== left.key) reject(item + "/leftOperand/signal", "unsupported-case");
      meta = left.key;
    }
    if (left.key === "each") {
      if (eachMask && !sameMask(eachMask, row.leftOperand.source)) {
        reject(item + "/leftOperand/source", "unsupported-case");
      }
      eachMask = row.leftOperand.source;
      each = left;
    }
    reads.push(left, right);
    groups.at(-1).push(Object.freeze({ left, right, compare: comparisons[row.operation] }));
  }
  if (each && firstOr) reject(firstOr);
  for (const group of groups) Object.freeze(group);

  const whenTrue = prepareBranch(device.whenTrue, path + "/whenTrue", eachMask, facts, input, networks);
  const whenFalse = prepareBranch(device.whenFalse, path + "/whenFalse", eachMask, facts, input, networks);
  return { groups: Object.freeze(groups), each, whenTrue, whenFalse, reads: reads.concat(whenTrue, whenFalse) };
}

function* present(inputs, run) {
  for (const [key, signal] of run.channelsOn(inputs)) {
    const constant = run.sumOn(inputs, key);
    if (constant !== 0) yield { key, signal, constant };
  }
}

function passes({ left, right, compare }, run, eachValue) {
  const target = run.scalar(right);
  if (left.key === "each") return compare(eachValue, target);
  if (typeof left.key === "number") return compare(run.scalar(left), target);

  const all = left.key === "everything";
  for (const row of present(left.inputs, run)) {
    if (row.key === right.key) continue;
    const matched = compare(row.constant, target);
    if (all && !matched) return false;
    if (!all && matched) return true;
  }
  return all;
}

function matches(groups, run, eachValue) {
  return groups.some((group) => group.every((condition) => passes(condition, run, eachValue)));
}

function emit(table, key, signal, value, run) {
  if (value === 0) return true;
  // Пересечение конкретного выхода и развёрнутого метасигнала видно только на шаге.
  if (table.has(key)) return false;
  run.add(table, key, signal, value);
  return true;
}

function produce(branch, selection, table, run) {
  for (const output of branch) {
    if (typeof output.key === "number") {
      // При Each обычная константа складывается по int32 один раз за каждый выбранный канал.
      const value = selection ? Math.imul(output.constant, selection.length) : run.scalar(output);
      if (!emit(table, output.key, output.signal, value, run)) return false;
      continue;
    }
    const rows = selection ?? present(output.inputs, run);
    for (const row of rows) {
      if (output.key === "anything") return false;
      if (!emit(table, row.key, row.signal, output.constant ?? row.constant, run)) return false;
    }
  }
  return true;
}

export function evaluateDecider({ groups, each, whenTrue, whenFalse }, run) {
  const table = new Map();
  if (!each) {
    const branch = matches(groups, run) ? whenTrue : whenFalse;
    return produce(branch, null, table, run) ? table : null;
  }

  const passed = [];
  const failed = [];
  for (const row of present(each.inputs, run)) {
    const selection = matches(groups, run, row.constant) ? passed : failed;
    selection.push(row);
  }
  if (!produce(whenTrue, passed, table, run)) return null;
  if (!produce(whenFalse, failed, table, run)) return null;
  return table;
}
