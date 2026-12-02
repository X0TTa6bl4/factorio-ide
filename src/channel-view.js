/** Ключ и подпись канала на границе представления. Ключ — type/name/quality, подпись от него отделена. */

import { ConfigError } from "./errors.js";
import { channelKey, isSignalToken } from "./signal-token.js";

export function channelIdentity(signal) {
  if (!signal || typeof signal !== "object" || Array.isArray(signal)) {
    throw new ConfigError("invalid-signal", "Канал представления должен быть объектом");
  }
  const type = signal.type;
  const name = signal.name;
  const quality = signal.quality == null || signal.quality === "" ? "normal" : signal.quality;
  if (typeof type !== "string" || type === "" || typeof name !== "string" || name === "" || typeof quality !== "string") {
    throw new ConfigError("invalid-signal", "Канал представления содержит type, name и quality");
  }
  const key = isSignalToken(signal) ? channelKey(signal) : JSON.stringify([type, name, quality]);
  return { type, name, quality, key };
}

export function publishCount(entry) {
  const identity = channelIdentity(entry.signal);
  return {
    type: identity.type,
    name: identity.name,
    quality: identity.quality,
    constant: entry.constant,
  };
}

/** Обычное имя остаётся коротким. Совпавшие имена показывают тип, разные качества — качество, включая normal. */
export function annotateChannels(entries) {
  const rows = entries.map((entry) => {
    const source = entry && Object.hasOwn(entry, "signal") ? entry.signal : entry;
    return { ...channelIdentity(source), constant: entry.constant };
  });
  const byName = new Map();
  for (const row of rows) {
    const group = byName.get(row.name);
    if (group) group.push(row);
    else byName.set(row.name, [row]);
  }
  return rows.map((row) => {
    const group = byName.get(row.name);
    const types = new Set(group.map((item) => item.type));
    const qualities = new Set(group.map((item) => item.quality));
    const parts = [];
    if (types.size > 1) parts.push(row.type);
    parts.push(row.name);
    if (qualities.size > 1 || row.quality !== "normal") parts.push(row.quality);
    return { ...row, label: parts.join("/") };
  });
}
