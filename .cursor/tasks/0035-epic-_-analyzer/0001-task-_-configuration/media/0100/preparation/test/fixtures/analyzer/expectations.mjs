import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/** Независимые ожидания — не выводить из ответа Analyzer. */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const SIGNAL_A = Object.freeze({
  type: "virtual",
  name: "signal-A",
  quality: "normal",
});

export const SIGNAL_B = Object.freeze({
  type: "virtual",
  name: "signal-B",
  quality: "normal",
});

export const IRON_PLATE_CHANNEL = Object.freeze({
  type: "item",
  name: "iron-plate",
  quality: "normal",
});

export const WATER_BARREL_ITEM = Object.freeze({
  type: "item",
  name: "water-barrel",
  quality: "normal",
});

export const WATER_BARREL_RECIPE = Object.freeze({
  type: "recipe",
  name: "water-barrel",
  quality: "normal",
});

export const QUALITY_RARE = Object.freeze({
  type: "quality",
  name: "rare",
  quality: "normal",
});

export const MIN_I32 = -2147483648;
export const MAX_I32 = 2147483647;

export const BASE_ENGINE_TICK1_B = 20;

export function assertUuid(value, label = "uuid") {
  assert.equal(typeof value, "string", label);
  assert.match(value, UUID_RE, label);
}

/** UTF-16 code units: длина 😀 = 2. */
export function utf16Span(text, needle) {
  const from = text.indexOf(needle);
  assert.notEqual(from, -1, `подстрока ${JSON.stringify(needle)} не найдена`);
  return { from, to: from + needle.length };
}

export function utf16SpanOccurrence(text, needle, occurrence = 0) {
  let from = -1;
  let at = 0;
  for (let index = 0; index <= occurrence; index += 1) {
    from = text.indexOf(needle, at);
    assert.notEqual(from, -1, `вхождение ${occurrence} ${JSON.stringify(needle)}`);
    at = from + needle.length;
  }
  return { from, to: from + needle.length };
}

/** Прямой эталон Engine для BASE F (ID сетей произвольные). */
export function buildDirectEngineReference(facts, schemeId = randomUUID()) {
  return {
    schemeId,
    profile: facts.profile,
    version: facts.version,
    networks: [
      { id: "direct-red", color: "red" },
      { id: "direct-green", color: "green" },
    ],
    devices: [
      {
        id: "direct-src",
        type: "constant",
        enabled: true,
        input: [],
        output: ["direct-red"],
        signals: [{ signal: { ...SIGNAL_A }, constant: 10 }],
      },
      {
        id: "direct-calc",
        type: "arithmetic",
        input: ["direct-red"],
        output: ["direct-green"],
        leftOperand: { signal: { ...SIGNAL_A }, source: ["red"] },
        rightOperand: { constant: 2 },
        operation: "MUL",
        outputSignal: { ...SIGNAL_B },
      },
    ],
  };
}