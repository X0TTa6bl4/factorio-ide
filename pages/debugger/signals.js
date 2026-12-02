/** Сравнение опубликованных каналов: новое значение, сдвиг и исчезновение. */

import { annotateChannels, channelIdentity } from "../../src/channel-view.js";

function remember(map, key, identity, constant, color = null) {
  map.set(key, { constant, identity, color });
}

export function indexSignals(entries) {
  const map = new Map();
  for (const entry of entries) {
    const identity = channelIdentity(entry.signal);
    remember(map, identity.key, identity, entry.constant);
  }
  return map;
}

export function indexOutput(output) {
  const map = new Map();
  for (const color of ["red", "green"]) {
    for (const entry of output[color]) {
      const identity = channelIdentity(entry.signal);
      remember(map, `${color}\u0000${identity.key}`, identity, entry.constant, color);
    }
  }
  return map;
}

function signed(value) {
  return value > 0 ? `+${value}` : String(value);
}

export function diffRows(previous, current, showPrior) {
  const prior = previous ?? new Map();
  const now = current ?? new Map();
  const keys = [...new Set([...prior.keys(), ...now.keys()])].sort();
  const labeled = annotateChannels(keys.map((key) => {
    const record = now.get(key) ?? prior.get(key);
    return { ...record.identity, constant: record.constant };
  }));
  return keys.map((key, index) => {
    const record = now.get(key) ?? prior.get(key);
    const label = labeled[index].label;
    const name = record.color ? `${record.color}:${label}` : label;
    const hasNow = now.has(key);
    const value = hasNow ? now.get(key).constant : null;
    const row = {
      name,
      label,
      type: record.identity.type,
      signalName: record.identity.name,
      quality: record.identity.quality,
      before: null,
      value,
      change: "baseline",
      delta: "—",
    };
    if (!showPrior) return row;
    const hasPrior = prior.has(key);
    const before = hasPrior ? prior.get(key).constant : null;
    if (hasPrior && !hasNow) return { ...row, before, value: null, change: "gone", delta: "исчез" };
    if (!hasPrior && hasNow) return { ...row, before: null, value, change: "new", delta: signed(value) };
    if (before !== value) return { ...row, before, value, change: "changed", delta: signed(value - before) };
    return { ...row, before, value, change: "same", delta: "0" };
  });
}
