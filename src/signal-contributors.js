/** Разбор канала по опубликованному снимку и карте выходов той же ревизии. */

import { compareText } from "./compare.js";
import { addInt32 } from "./int32.js";

const KIND_LABEL = new Map([
  ["arithmetic", "Arithmetic"],
  ["constant", "Constant"],
  ["decider", "Decider"],
  ["selector", "Selector"],
  ["event", "EventCombinator"],
  ["lamp", "Lamp"],
  ["storage", "Storage"],
  ["station", "Station"],
  ["train", "Train"],
]);

function channelOf(query) {
  if (!query || typeof query.networkId !== "string" || query.networkId === "") return null;
  if (typeof query.type !== "string" || query.type === "") return null;
  if (typeof query.name !== "string" || query.name === "") return null;
  const quality = query.quality == null || query.quality === "" ? "normal" : query.quality;
  if (typeof quality !== "string") return null;
  return { type: query.type, name: query.name, quality };
}

function sameChannel(signal, channel) {
  if (!signal || typeof signal !== "object") return false;
  const quality = signal.quality == null || signal.quality === "" ? "normal" : signal.quality;
  return signal.type === channel.type && signal.name === channel.name && quality === channel.quality;
}

function countChannel(counts, channel) {
  let value = 0;
  for (const entry of counts ?? []) {
    if (!sameChannel(entry?.signal, channel)) continue;
    value = addInt32(value, entry.constant);
  }
  return value;
}

function portValue(device, color, channel) {
  const side = color === "red" ? device?.output?.red : device?.output?.green;
  return countChannel(side, channel);
}

function wireValue(device, bindingId, tick, channel) {
  const wire = (device?.wires ?? []).find((item) => item.id === bindingId);
  if (!wire) return 0;
  let value = countChannel(wire.held, channel);
  for (const pulse of wire.pulses ?? []) {
    if (pulse.end <= tick) continue;
    value = addInt32(value, countChannel(pulse.signals, channel));
  }
  return value;
}

function kindLabel(kind) {
  return KIND_LABEL.get(kind) ?? kind ?? "";
}

function combinatorLabel(link) {
  const type = kindLabel(link.kind);
  if (typeof link.name === "string" && link.name !== "") return `${link.name} · ${type}`;
  return `${type} · ${link.deviceId}`;
}

function copyRange(range) {
  if (!range || !Number.isInteger(range.start)) return null;
  return { start: range.start, end: Number.isInteger(range.end) ? range.end : range.start };
}

function networkTotal(snapshot, networkId, channel) {
  const network = (snapshot?.networks ?? []).find((item) => item.id === networkId);
  if (!network) return 0;
  return countChannel(network.signals, channel);
}

/**
 * Вклад каждого выхода, который на этой границе записал ненулевой канал в выбранную сеть.
 * Входы, чужой провод и одноимённая сеть с другим id не входят. Сумма — int32.
 */
export function signalContributors(snapshot, links, query) {
  const channel = channelOf(query);
  if (!channel || !snapshot || typeof snapshot.tick !== "number") return null;
  const rows = [];
  for (const link of links ?? []) {
    if (!link || link.networkId !== query.networkId) continue;
    const device = (snapshot.devices ?? []).find((item) => item.id === link.deviceId);
    if (!device) continue;
    const value = link.bindingId
      ? wireValue(device, link.bindingId, snapshot.tick, channel)
      : portValue(device, link.color, channel);
    if (value === 0) continue;
    rows.push({
      deviceId: link.deviceId,
      sectionId: link.sectionId,
      path: link.path ?? "",
      name: link.name ?? null,
      kind: link.kind,
      label: combinatorLabel(link),
      port: link.port,
      bindingId: link.bindingId ?? null,
      networkId: link.networkId,
      color: link.color,
      view: link.view ?? "code",
      range: copyRange(link.range),
      value,
    });
  }
  rows.sort((left, right) => (
    compareText(left.path, right.path)
    || compareText(left.label, right.label)
    || compareText(left.port, right.port)
    || compareText(left.deviceId, right.deviceId)
  ));
  let sum = 0;
  for (const row of rows) sum = addInt32(sum, row.value);
  return {
    tick: snapshot.tick,
    total: networkTotal(snapshot, query.networkId, channel),
    sum,
    rows,
  };
}
