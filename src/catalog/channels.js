import { catalogPrivateData } from "./profile.js";

function fail(code, retryable = false) {
  return { ok: false, error: { code, retryable } };
}

function ok(value) {
  return { ok: true, value };
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const CHANNEL_KEYS = new Set(["type", "name", "quality"]);

function validateChannelShape(channel) {
  if (!isPlainObject(channel)) return fail("invalid-input");
  for (const key of Object.keys(channel)) {
    if (!CHANNEL_KEYS.has(key)) return fail("invalid-input");
  }
  if (!("type" in channel) || !("name" in channel) || !("quality" in channel)) {
    return fail("invalid-input");
  }
  if (typeof channel.type !== "string" || typeof channel.name !== "string") {
    return fail("invalid-input");
  }
  if (channel.name === "") return fail("invalid-input");
  if (channel.quality === null || typeof channel.quality !== "string") {
    return fail("invalid-input");
  }
  return null;
}

function freezeFactSignal(signal) {
  const next = { type: signal.type, name: signal.name };
  if (signal.stackSize !== undefined) next.stackSize = signal.stackSize;
  if (signal.weight !== undefined) next.weight = signal.weight;
  return Object.freeze(next);
}

function buildFacts(profileInstance, privateData) {
  const signals = [];
  for (const [id, channelFlag] of privateData.channelById) {
    if (!channelFlag) continue;
    const entry = profileInstance.getById(id);
    if (!entry || entry.role !== "ordinary") continue;
    const signal = { type: entry.type, name: entry.name };
    if (entry.properties?.stackSize !== undefined) {
      signal.stackSize = entry.properties.stackSize;
    }
    if (entry.properties?.weight !== undefined) {
      signal.weight = entry.properties.weight;
    }
    signals.push(freezeFactSignal(signal));
  }
  return Object.freeze({
    profile: profileInstance.profile,
    version: profileInstance.version,
    qualities: privateData.grades,
    signals: Object.freeze(signals),
  });
}

function isAllowedChannel(profileInstance, privateData, type, name) {
  if (!profileInstance.has(type, name)) return false;
  const entry = profileInstance.get(type, name);
  if (!entry || entry.role !== "ordinary") return false;
  return privateData.channelById.get(entry.id) === true;
}

function qualitySupported(privateData, quality) {
  return privateData.grades.some((grade) => grade.name === quality);
}

export function channels(profileInstance) {
  const privateData = catalogPrivateData(profileInstance);
  if (!privateData) {
    throw new Error("invalid catalog instance");
  }

  let cachedFacts;

  return {
    supportsQuality(quality) {
      if (typeof quality !== "string") return ok(false);
      return ok(qualitySupported(privateData, quality));
    },

    getQualities() {
      return ok(privateData.grades);
    },

    validateSignal(channel) {
      const shapeError = validateChannelShape(channel);
      if (shapeError) return shapeError;

      const { type, name, quality } = channel;
      if (!profileInstance.has(type, name)) return fail("unknown-entry");
      if (!isAllowedChannel(profileInstance, privateData, type, name)) {
        return fail("unsupported-signal");
      }
      if (!qualitySupported(privateData, quality)) return fail("unsupported-quality");

      return ok(Object.freeze({ type, name, quality }));
    },

    getEngineData() {
      if (!cachedFacts) {
        cachedFacts = buildFacts(profileInstance, privateData);
      }
      return ok(cachedFacts);
    },
  };
}