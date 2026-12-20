/**
 * Ожидания фильтра UI-05 (identity-collision, двойной green_1).
 */

import { fixtureSnapshot } from "./dom-oracle.mjs";
import { FIXTURE_SESSION } from "./patch-oracle.mjs";
import { networkPanelFixture } from "../../../src/modules/network-presentation/fixtures/index.mjs";

export const IDENTITY_ITEM_KEY = '["w1","item","ore","normal"]';
export const IDENTITY_FLUID_KEY = '["w1","fluid","ore","normal"]';

const TWIN_B_KEY = '["w-b","item","green_1","normal"]';
const TWIN_C_KEY = '["w-c","item","green_1","normal"]';

export function identityCollisionSnapshot() {
  const snap = fixtureSnapshot("identity-collision");
  snap.sessionId = FIXTURE_SESSION;
  snap.version = 1;
  snap.tick = 1;
  snap.runState = "current";
  const net = snap.groups[0].networks[0];
  net.signals[0].filterTerms = {
    name: "ore",
    type: "item",
    quality: "normal",
    label: "item · ore",
  };
  return snap;
}

/** Два локальных green_1 с разными ключами сигналов (без смешения соседей). */
export function twinLocalGreenSnapshot() {
  const snap = networkPanelFixture("overview");
  snap.sessionId = FIXTURE_SESSION;
  snap.version = 1;
  snap.tick = 1;
  snap.runState = "current";
  snap.groups = [{
    key: "local",
    networks: [
      {
        networkKey: "fixture-twin-b",
        wireId: "w-b",
        label: "green_1",
        color: "green",
        sectionId: "s2",
        connections: [],
        signals: [{
          signalKey: TWIN_B_KEY,
          type: "item",
          name: "green_1",
          quality: "normal",
          label: "item · green_1",
          value: 1,
          filterTerms: {
            name: "green_1",
            type: "item",
            quality: "normal",
            label: "item · green_1",
          },
          contributions: [],
        }],
      },
      {
        networkKey: "fixture-twin-c",
        wireId: "w-c",
        label: "green_1",
        color: "green",
        sectionId: "s3",
        connections: [],
        signals: [{
          signalKey: TWIN_C_KEY,
          type: "fluid",
          name: "green_1",
          quality: "normal",
          label: "fluid · green_1",
          value: 2,
          filterTerms: {
            name: "green_1",
            type: "fluid",
            quality: "normal",
            label: "fluid · green_1",
          },
          contributions: [],
        }],
      },
    ],
  }];
  return snap;
}

/** @typedef {{ term: string, keys: string[], perNetwork?: Record<string, string[]> }} FilterCase */

/** @type {FilterCase[]} */
export const identityCollisionFilterCases = [
  { term: "green_1", keys: [IDENTITY_ITEM_KEY, IDENTITY_FLUID_KEY] },
  { term: "ore", keys: [IDENTITY_ITEM_KEY, IDENTITY_FLUID_KEY] },
  { term: "fluid", keys: [IDENTITY_FLUID_KEY] },
  { term: "item", keys: [IDENTITY_ITEM_KEY] },
  { term: "normal", keys: [IDENTITY_ITEM_KEY, IDENTITY_FLUID_KEY] },
  { term: "fluid · ore", keys: [IDENTITY_FLUID_KEY] },
];

/** По type/fluid только соответствующий сосед в своём networkKey. */
export const twinGreenFilterCases = [
  {
    term: "item",
    keys: [TWIN_B_KEY],
    perNetwork: {
      "fixture-twin-b": [TWIN_B_KEY],
      "fixture-twin-c": [],
    },
  },
  {
    term: "fluid",
    keys: [TWIN_C_KEY],
    perNetwork: {
      "fixture-twin-b": [],
      "fixture-twin-c": [TWIN_C_KEY],
    },
  },
];

export const FILTER_EMPTY_HINT = "Нет сигналов по фильтру";