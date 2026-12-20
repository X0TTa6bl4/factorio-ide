/** Вклады выходов в каналы одной границы: итог сети и источники, включая сумму 0. */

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

function channelFromSignal(signal) {
  if (!signal || typeof signal !== "object") return null;
  if (typeof signal.type !== "string" || signal.type === "") return null;
  if (typeof signal.name !== "string" || signal.name === "") return null;
  const quality = signal.quality == null || signal.quality === "" ? "normal" : signal.quality;
  if (typeof quality !== "string") return null;
  return { type: signal.type, name: signal.name, quality };
}

function sameChannel(signal, channel) {
  const read = channelFromSignal(signal);
  return read !== null
    && read.type === channel.type
    && read.name === channel.name
    && read.quality === channel.quality;
}

function identityKey(channel) {
  return JSON.stringify([channel.type, channel.name, channel.quality]);
}

function absorbCounts(into, counts) {
  for (const entry of counts ?? []) {
    const channel = channelFromSignal(entry?.signal);
    if (!channel || !Number.isInteger(entry.constant)) continue;
    const key = identityKey(channel);
    const current = into.get(key);
    into.set(key, {
      channel: current?.channel ?? channel,
      value: addInt32(current?.value ?? 0, entry.constant),
    });
  }
}

function outputChannels(device, link, tick) {
  const into = new Map();
  if (link.bindingId) {
    const wire = (device?.wires ?? []).find((item) => item.id === link.bindingId);
    if (!wire) return into;
    absorbCounts(into, wire.held);
    for (const pulse of wire.pulses ?? []) {
      if (pulse.end <= tick) continue;
      absorbCounts(into, pulse.signals);
    }
    return into;
  }
  const side = link.color === "red" ? device?.output?.red : device?.output?.green;
  absorbCounts(into, side);
  return into;
}

function kindLabel(kind) {
  return KIND_LABEL.get(kind) ?? kind ?? "";
}

function combinatorLabel(link) {
  const type = kindLabel(link.kind);
  if (typeof link.name === "string" && link.name !== "") return `${link.name} · ${type}`;
  return `${type} · ${link.deviceId}`;
}

function eventAddress(link) {
  const address = link?.address;
  if (
    !address
    || typeof address.sectionName !== "string"
    || address.sectionName === ""
    || typeof address.blockName !== "string"
    || address.blockName === ""
  ) return null;
  return { sectionName: address.sectionName, blockName: address.blockName };
}

function sourceLabel(link, indexes) {
  const address = eventAddress(link);
  if (address) return `${address.sectionName}.${address.blockName}`;
  const entry = indexes?.get(link.deviceId);
  if (entry && typeof entry.sectionName === "string" && entry.sectionName !== "") {
    const mark = typeof entry.indexLabel === "string" && entry.indexLabel !== ""
      ? entry.indexLabel
      : (typeof entry.label === "string" && entry.label !== "" ? entry.label : "");
    if (mark) return `${entry.sectionName}.${mark}`;
  }
  return combinatorLabel(link);
}

function copyRange(range) {
  if (!range || !Number.isInteger(range.start)) return null;
  return { start: range.start, end: Number.isInteger(range.end) ? range.end : range.start };
}

function indexMap(indexes) {
  const map = new Map();
  for (const entry of indexes?.entries ?? []) {
    if (entry?.deviceId) map.set(entry.deviceId, entry);
  }
  return map;
}

function compareRows(left, right) {
  return compareText(left.path, right.path)
    || compareText(left.label, right.label)
    || compareText(left.port, right.port)
    || compareText(left.deviceId, right.deviceId);
}

function makeRow(link, value, indexes) {
  return {
    deviceId: link.deviceId,
    sectionId: link.sectionId,
    path: link.path ?? "",
    name: link.name ?? null,
    kind: link.kind,
    label: sourceLabel(link, indexes),
    port: link.port,
    bindingId: link.bindingId ?? null,
    networkId: link.networkId,
    color: link.color,
    view: link.view ?? "code",
    range: copyRange(link.range),
    address: eventAddress(link),
    value,
  };
}

function slotOf(channels, channel) {
  const key = identityKey(channel);
  let slot = channels.get(key);
  if (!slot) {
    slot = { channel, total: 0, rows: [] };
    channels.set(key, slot);
  }
  return slot;
}

/**
 * Каналы каждой сети на этой границе.
 * Итог 0 остаётся, если есть ненулевой вклад. Ключ — id сети и type/name/quality.
 * Сумма вкладов считается в int32, как чтение сети движком.
 * @returns {Map<string, Array<{ type: string, name: string, quality: string, constant: number, sources: Array<object> }>>}
 */
export function describeNetworkSignals(snapshot, links, indexes = null) {
  const byNetwork = new Map();
  const lookup = indexMap(indexes);
  const bucket = (networkId) => {
    let channels = byNetwork.get(networkId);
    if (!channels) {
      channels = new Map();
      byNetwork.set(networkId, channels);
    }
    return channels;
  };
  for (const network of snapshot?.networks ?? []) {
    if (!network || typeof network.id !== "string") continue;
    const channels = bucket(network.id);
    for (const entry of network.signals ?? []) {
      const channel = channelFromSignal(entry?.signal);
      if (!channel || !Number.isInteger(entry.constant)) continue;
      const slot = slotOf(channels, channel);
      slot.total = addInt32(slot.total, entry.constant);
    }
  }
  const devices = new Map((snapshot?.devices ?? []).map((device) => [device?.id, device]));
  for (const link of links ?? []) {
    if (!link || typeof link.networkId !== "string" || link.networkId === "") continue;
    const device = devices.get(link.deviceId);
    if (!device) continue;
    for (const item of outputChannels(device, link, snapshot?.tick).values()) {
      if (item.value === 0) continue;
      const slot = slotOf(bucket(link.networkId), item.channel);
      slot.rows.push(makeRow(link, item.value, lookup));
    }
  }
  const described = new Map();
  for (const [networkId, channels] of byNetwork) {
    const signals = [];
    for (const slot of channels.values()) {
      if (slot.total === 0 && slot.rows.length === 0) continue;
      slot.rows.sort(compareRows);
      signals.push({
        type: slot.channel.type,
        name: slot.channel.name,
        quality: slot.channel.quality,
        constant: slot.total,
        sources: slot.rows,
      });
    }
    signals.sort((left, right) => compareText(identityKey(left), identityKey(right)));
    described.set(networkId, signals);
  }
  return described;
}

/**
 * Вклад каждого выхода, который на этой границе записал ненулевой канал в выбранную сеть.
 * Входы, чужой провод и одноимённая сеть с другим id не входят. Сумма — int32.
 */
export function signalContributors(snapshot, links, query, indexes = null) {
  const channel = channelOf(query);
  if (!channel || !snapshot || typeof snapshot.tick !== "number") return null;
  const signals = describeNetworkSignals(snapshot, links, indexes).get(query.networkId) ?? [];
  const found = signals.find((item) => sameChannel(item, channel));
  const rows = found ? found.sources.map((row) => ({ ...row, range: copyRange(row.range) })) : [];
  let sum = 0;
  for (const row of rows) sum = addInt32(sum, row.value);
  return {
    tick: snapshot.tick,
    total: found ? found.constant : 0,
    sum,
    rows,
  };
}
