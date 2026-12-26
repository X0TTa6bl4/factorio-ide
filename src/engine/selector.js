import { drawRandom } from "./random.js";
import { checkChannel, checkI32, comparison, fields, isI32, reject, required } from "./validation.js";

const ROCKET_LIFT = 1000000;
const TIME_FIELDS = ["gameTick", "dayTick", "dayLength"];

export function selectorForm(ports) {
  function mode(operation, fields, prepare, select) {
    return { operation, fields: [...ports, ...fields], prepare, select };
  }

  return {
    variants: [
      mode("SELECT", [
        required("sort", "ASC|DESC"), required("compare", "Cmp"),
        required("index", "{constant:i32}|{signal:Channel}"),
      ], prepareSelect, selectRank),
      mode("COUNT", [required("signal", "Channel")], prepareCount, count),
      mode("RANDOM", [required("interval", "pos")], prepareRandom, selectRandom),
      mode("STACK_SIZE", [], null, itemProperties),
      mode("ROCKET_CAPACITY", [], null, itemProperties),
      mode("QUALITY_FILTER", [
        required("quality", "Quality|any"), required("compare", "Cmp"),
      ], prepareFilter, filterQuality),
      mode("QUALITY_TRANSFER", [
        required("source", "{quality:Quality}|{signal:Channel}"), required("destination", "Channel"),
      ], prepareTransfer, transferQuality),
      mode("QUALITY_SELECT", [required("highest", "bool")], prepareQualitySelect, selectQuality),
      mode("TIME", TIME_FIELDS.map((name) => ({ name, kind: "Channel", required: false })), prepareTime, time),
    ],
    validate(device, path, facts, { variant, world }) {
      if (variant.operation.startsWith("QUALITY_") && facts.profile !== "space-age") {
        reject(path + "/operation", "unsupported-case");
      }
      const config = variant.prepare?.(device, path, facts, world);
      const reads = config?.periodic ? [] : [{ key: "each", inputs: device.input }];
      return { ...config, select: variant.select, reads };
    },
    evaluate(plan, run, random) {
      const rows = plan.device.operation === "TIME" ? [] : [...run.present(plan.device.input)];
      const selected = plan.select(plan, rows, run, random);
      if (selected === null) return null;
      const table = new Map();
      for (const { key, signal, constant } of selected) run.add(table, key, signal, constant);
      return table;
    },
  };
}

function prepareSelect({ sort, compare, index }, path, facts) {
  if (sort !== "ASC" && sort !== "DESC") reject(path + "/sort");
  const compareRank = comparison(compare, path + "/compare");
  if (index && Object.hasOwn(index, "constant")) {
    fields(index, path + "/index", ["constant"]);
    checkI32(index.constant, path + "/index/constant");
    return { compareRank };
  }
  fields(index, path + "/index", ["signal"]);
  const indexKey = checkChannel(index.signal, path + "/index/signal", facts);
  return { compareRank, indexKey };
}

function selectRank({ device, compareRank, indexKey }, rows, run) {
  const index = device.index.constant ?? run.sumOn(device.input, indexKey);
  if (rows.length === 1 && index !== 0) return rows;
  const direction = device.sort === "ASC" ? 1 : -1;
  rows.sort((a, b) => direction * (a.constant - b.constant));
  for (let i = 1; i < rows.length; i++) {
    if (rows[i - 1].constant === rows[i].constant) return null;
  }
  return rows.filter((_, rank) => compareRank(rank, index));
}

function prepareCount(device, path, facts) {
  return { outputKey: checkChannel(device.signal, path + "/signal", facts) };
}

function count({ device, outputKey }, rows) {
  return [{ key: outputKey, signal: device.signal, constant: rows.length }];
}

function prepareRandom({ interval }, path) {
  if (!Number.isInteger(interval) || interval < 1 || interval > 4294967295) reject(path + "/interval");
  return { periodic: true };
}

function compareChannels(a, b) {
  for (const field of ["type", "name", "quality"]) {
    if (a.signal[field] < b.signal[field]) return -1;
    if (a.signal[field] > b.signal[field]) return 1;
  }
  return 0;
}

function selectRandom({ device }, rows, run, random) {
  const state = random.current.get(device.id);
  let selected;
  if (state?.held !== undefined) {
    selected = rows.find(({ key }) => key === state.held);
    if (!selected) return null;
  }
  // Каждый RANDOM вычисляется на каждом шаге. Пустой вход до первого
  // выбора не переносит пройденную часть интервала на следующую границу.
  if (!rows.length) return [];
  let elapsed = (state?.elapsed ?? 0) + 1;
  if (elapsed === device.interval) {
    selected = drawRandom(rows.sort(compareChannels), {
      seed: random.seed, phase: "step", tick: run.tick, deviceId: device.id, index: 0,
    });
    elapsed = 0;
  }
  random.next.set(device.id, { held: selected?.key, elapsed });
  return selected ? [selected] : [];
}

function prepareTime(device, path, facts, world) {
  if (!world) reject("/world");
  const outputs = [];
  for (const name of TIME_FIELDS) {
    if (!Object.hasOwn(device, name)) continue;
    const key = checkChannel(device[name], path + "/" + name, facts);
    if (outputs.some((output) => output.key === key)) reject(path + "/" + name);
    outputs.push(Object.freeze({ name, key }));
  }
  if (!outputs.length) reject(path);
  return { periodic: true, world, outputs: Object.freeze(outputs) };
}

function time({ device, world, outputs }, rows, run) {
  const gameTick = world.origin + run.tick;
  if (!isI32(gameTick)) return null;
  const values = { gameTick, dayTick: gameTick % world.dayLength, dayLength: world.dayLength };
  const selected = [];
  for (const { name, key } of outputs) {
    const constant = values[name];
    if (!isI32(constant)) return null;
    selected.push({ key, signal: device[name], constant });
  }
  return selected;
}

function itemProperties({ device }, rows, run) {
  const selected = [];
  for (const { key, signal } of rows) {
    if (signal.type !== "item") continue;
    const { stackSize, weight } = run.data.signalAt(key);
    let constant;
    if (device.operation === "STACK_SIZE") {
      if (!isI32(stackSize)) return null;
      constant = stackSize;
    } else {
      if (!Number.isInteger(weight)) return null;
      constant = Math.floor(ROCKET_LIFT / weight);
    }
    if (constant > 0) selected.push({ key, signal, constant });
  }
  return selected;
}

function qualityLevel(name, path, facts) {
  const quality = facts.qualities.get(name);
  if (!quality) reject(path);
  return quality.grade.level;
}

function prepareFilter(device, path, facts) {
  const compareLevel = comparison(device.compare, path + "/compare");
  if (device.quality === "any") {
    if (device.compare !== "EQ") reject(path + "/compare");
    return { level: null };
  }
  return { compareLevel, level: qualityLevel(device.quality, path + "/quality", facts) };
}

function filterQuality({ compareLevel, level }, rows, run) {
  if (level === null) return rows;
  return rows.filter(({ key }) => compareLevel(run.data.gradeAt(key).level, level));
}

function prepareTransfer({ source, destination }, path, facts) {
  let origin;
  if (source && Object.hasOwn(source, "quality")) {
    fields(source, path + "/source", ["quality"]);
    qualityLevel(source.quality, path + "/source/quality", facts);
  } else {
    fields(source, path + "/source", ["signal"]);
    origin = facts.signalAt(checkChannel(source.signal, path + "/source/signal", facts));
  }
  const target = facts.signalAt(checkChannel(destination, path + "/destination", facts));
  const outputs = {};
  for (const quality of facts.qualities.keys()) {
    const signal = Object.freeze({ ...destination, quality });
    const key = checkChannel(signal, path + "/destination", facts);
    outputs[quality] = Object.freeze({ key, signal });
  }
  return { origin, target, outputs: Object.freeze(outputs) };
}

function transferQuality({ device, origin, target, outputs }, rows, run) {
  // Разные качества одной пары type/name ссылаются на одну запись в Facts.
  let found = false;
  let total = 0;
  let quality = device.source.quality;
  let ambiguous = false;
  for (const { key, signal, constant } of rows) {
    const entry = run.data.signalAt(key);
    if (entry === target) {
      found = true;
      total = (total + constant) | 0;
    }
    if (entry === origin) {
      if (quality !== undefined && quality !== signal.quality) ambiguous = true;
      quality = signal.quality;
    }
  }
  if (!found || quality === undefined) return [];
  if (ambiguous) return null;
  return [{ ...outputs[quality], constant: total }];
}

function prepareQualitySelect(device, path) {
  if (typeof device.highest !== "boolean") reject(path + "/highest");
}

function selectQuality({ device }, rows, run) {
  const selected = new Map();
  for (const row of rows) {
    const entry = run.data.signalAt(row.key);
    const best = selected.get(entry);
    if (!best) {
      selected.set(entry, row);
      continue;
    }
    const level = run.data.gradeAt(row.key).level;
    const previous = run.data.gradeAt(best.key).level;
    if (device.highest ? level > previous : level < previous) selected.set(entry, row);
  }
  return selected.values();
}
