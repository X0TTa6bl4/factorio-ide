import { array, fields, isId, reject } from "./validation.js";

const DIRECTIONS = ["in", "out"];

function isNat(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function isHighSurrogate(code) {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code) {
  return code >= 0xdc00 && code <= 0xdfff;
}

function checkUtf16Boundary(text, index, path) {
  if (index > 0 && index < text.length) {
    const prev = text.charCodeAt(index - 1);
    const curr = text.charCodeAt(index);
    if (isHighSurrogate(prev) && isLowSurrogate(curr)) reject(path);
  }
}

function checkGeneratedSpan(span, path, code) {
  const length = code.length;
  fields(span, path, ["from", "to"]);
  if (!Number.isSafeInteger(span.from) || !Number.isSafeInteger(span.to)) reject(path + "/from");
  if (span.from < 0) reject(path + "/from");
  if (span.from > span.to) reject(path + "/from");
  if (span.to > length) reject(path + "/to");
  checkUtf16Boundary(code, span.from, path + "/from");
  checkUtf16Boundary(code, span.to, path + "/to");
}

function checkSpanCoordinates(from, to, path) {
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to)) reject(path + "/from");
  if (from < 0) reject(path + "/from");
  if (from > to) reject(path + "/from");
}

function colorOfPath(path, pathPointer) {
  if (!isId(path)) reject(pathPointer);
  const dot = path.indexOf(".");
  if (dot <= 0) reject(pathPointer);
  const prefix = path.slice(0, dot);
  if (prefix === "r") return "red";
  if (prefix === "g") return "green";
  reject(pathPointer);
}

function checkDirections(directions, path) {
  array(directions, path);
  if (directions.length === 0) reject(path);
  for (const [i, dir] of directions.entries()) {
    if (!DIRECTIONS.includes(dir)) reject(`${path}/${i}`);
  }
}

function validateMapRow(row, path, code) {
  fields(row, path, ["generated", "original"]);
  checkGeneratedSpan(row.generated, path + "/generated", code);
  const originalPath = path + "/original";
  fields(row.original, originalPath, ["sectionId", "kind", "documentRevision", "from", "to"]);
  if (!isId(row.original.sectionId)) reject(originalPath + "/sectionId");
  if (row.original.kind !== "events") reject(originalPath + "/kind");
  if (!isNat(row.original.documentRevision)) reject(originalPath + "/documentRevision");
  checkSpanCoordinates(row.original.from, row.original.to, originalPath);
}

function validateModule(module, path, sections) {
  fields(module, path, ["sectionId", "code", "map"]);
  if (!isId(module.sectionId)) reject(path + "/sectionId");
  if (sections.has(module.sectionId)) reject(path + "/sectionId", "duplicate-id");
  if (typeof module.code !== "string") reject(path + "/code");
  sections.set(module.sectionId, module);
  array(module.map, path + "/map");
  for (const [i, row] of module.map.entries()) {
    validateMapRow(row, `${path}/map/${i}`, module.code);
  }
}

function validateNetworkBinding(binding, path, networks) {
  fields(binding, path, ["path", "networkId", "directions"]);
  if (!isId(binding.path)) reject(path + "/path");
  if (!isId(binding.networkId)) reject(path + "/networkId");
  const network = networks.get(binding.networkId);
  if (!network) reject(path + "/networkId", "unknown-id");
  const expectedColor = colorOfPath(binding.path, path + "/path");
  if (network.color !== expectedColor) reject(path + "/path");
  checkDirections(binding.directions, path + "/directions");
}

function validatePeer(peer, path, devices, eventIds) {
  fields(peer, path, ["path", "deviceId"]);
  if (!isId(peer.path)) reject(path + "/path");
  if (!isId(peer.deviceId)) reject(path + "/deviceId");
  if (!devices.has(peer.deviceId)) reject(path + "/deviceId", "unknown-id");
  if (!eventIds.has(peer.deviceId)) reject(path + "/deviceId");
}

function validateProgramEntry(entry, path, networks, sections, devices, eventIds) {
  fields(entry, path, ["entry", "deviceId", "sectionId", "publicFields", "networks", "peers"]);
  if (!isId(entry.entry)) reject(path + "/entry");
  if (!isId(entry.deviceId)) reject(path + "/deviceId");
  if (!devices.has(entry.deviceId)) reject(path + "/deviceId", "unknown-id");
  if (!eventIds.has(entry.deviceId)) reject(path + "/deviceId");
  if (!sections.has(entry.sectionId)) reject(path + "/sectionId", "unknown-id");
  array(entry.publicFields, path + "/publicFields");
  const publicNames = new Set();
  for (const [i, name] of entry.publicFields.entries()) {
    if (!isId(name)) reject(`${path}/publicFields/${i}`);
    if (publicNames.has(name)) reject(`${path}/publicFields/${i}`, "duplicate-id");
    publicNames.add(name);
  }
  array(entry.networks, path + "/networks");
  const paths = new Set();
  for (const [i, binding] of entry.networks.entries()) {
    const item = `${path}/networks/${i}`;
    validateNetworkBinding(binding, item, networks);
    if (paths.has(binding.path)) reject(item + "/path", "duplicate-id");
    paths.add(binding.path);
  }
  array(entry.peers, path + "/peers");
  const peerPaths = new Set();
  for (const [i, peer] of entry.peers.entries()) {
    const item = `${path}/peers/${i}`;
    validatePeer(peer, item, devices, eventIds);
    if (peerPaths.has(peer.path)) reject(item + "/path", "duplicate-id");
    peerPaths.add(peer.path);
  }
}

/**
 * Проверяет структуру Program и согласованность привязок с портами Event.
 * @returns {{ entriesByEntry: Map<string, object>, entriesByDevice: Map<string, object> }}
 */
export function validateProgram(program, path, networks, deviceIds, eventIds) {
  fields(program, path, ["version", "modules", "entries"]);
  if (program.version !== 1) reject(path + "/version", "unsupported-version");
  array(program.modules, path + "/modules");
  const sections = new Map();
  for (const [i, module] of program.modules.entries()) {
    validateModule(module, `${path}/modules/${i}`, sections);
  }
  array(program.entries, path + "/entries");
  const entriesByEntry = new Map();
  const entriesByDevice = new Map();
  const entryPathByDevice = new Map();
  for (const [i, entry] of program.entries.entries()) {
    const item = `${path}/entries/${i}`;
    validateProgramEntry(entry, item, networks, sections, deviceIds, eventIds);
    if (entriesByEntry.has(entry.entry)) reject(item + "/entry", "duplicate-id");
    entriesByEntry.set(entry.entry, entry);
    entriesByDevice.set(entry.deviceId, entry);
    entryPathByDevice.set(entry.deviceId, item);
  }
  return { entriesByEntry, entriesByDevice, entryPathByDevice };
}

export function bindingDirectionsMatchPorts(entry, devicePath, device, entryPath) {
  const boundNetworks = new Set();
  for (const [i, binding] of entry.networks.entries()) {
    const path = `${entryPath}/networks/${i}/directions`;
    const hasIn = device.input.includes(binding.networkId);
    const hasOut = device.output.includes(binding.networkId);
    if (hasIn && !binding.directions.includes("in")) reject(path);
    if (hasOut && !binding.directions.includes("out")) reject(path);
    boundNetworks.add(binding.networkId);
  }
  for (const binding of entry.networks) {
    if (binding.directions.includes("in") && !device.input.includes(binding.networkId)) {
      reject(devicePath + "/input");
    }
    if (binding.directions.includes("out") && !device.output.includes(binding.networkId)) {
      reject(devicePath + "/output");
    }
  }
  if (device.input.some((id) => !boundNetworks.has(id))) reject(devicePath + "/input");
  if (device.output.some((id) => !boundNetworks.has(id))) reject(devicePath + "/output");
}

export function lookupProgramEntry(entriesByEntry, entryId, devicePath) {
  if (!entriesByEntry.has(entryId)) reject(devicePath + "/entry", "unknown-id");
  return entriesByEntry.get(entryId);
}