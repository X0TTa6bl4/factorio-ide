import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const PAIRS = {
  base: {
    main: "data/signal-catalog/2.1.24/base.json",
    qualities: "data/signal-catalog/2.1.24/base-qualities.json",
    paths: "data/signal-catalog/2.1.24/base-paths.json",
    channelCount: 567,
  },
  "space-age": {
    main: "data/signal-catalog/2.1.24/space-age.json",
    qualities: "data/signal-catalog/2.1.24/space-age-qualities.json",
    paths: "data/signal-catalog/2.1.24/space-age-paths.json",
    channelCount: 693,
  },
};

const PATH_KEYS = {
  plate: "Signal.Intermediate.iron_plate",
  itemBarrel: "Signal.Intermediate.water_barrel",
  recipeFill: "Signal.Intermediate.water_barrel.fill",
  recipeEmpty: "Signal.Intermediate.water_barrel.empty",
};

function parseJsonAt(relPath) {
  const absolute = path.join(repoRoot, relPath);
  return JSON.parse(readFileSync(absolute, "utf8"));
}

async function readJson(relPath) {
  const absolute = path.join(repoRoot, relPath);
  return JSON.parse(await readFile(absolute, "utf8"));
}

async function importOpenProfile() {
  const href = new URL("../../../src/catalog/profile.js", import.meta.url).href;
  const mod = await import(href);
  return mod.openProfile;
}

async function importChannelsFactory() {
  const href = new URL("../../../src/catalog/channels.js", import.meta.url).href;
  const mod = await import(href);
  return mod.channels;
}

function assertFault(result, code) {
  assert.equal(result.ok, false);
  assert.equal(result.value, undefined);
  assert.equal(result.error?.code, code);
}

function assertSuccess(result) {
  assert.equal(result.ok, true);
  assert.ok(result.value);
  return result.value;
}

function channelKeysFromPathsDoc(pathsDoc) {
  const keys = new Set();
  for (const entry of Object.values(pathsDoc.paths)) {
    if (entry.channel === true) {
      keys.add(`${entry.gameType}/${entry.gameName}`);
    }
  }
  return keys;
}

function signalKey(signal) {
  return `${signal.type}/${signal.name}`;
}

async function openCatalogInstance(profile) {
  const pair = PAIRS[profile];
  const openProfile = await importOpenProfile();
  const load = async (relPath) => readJson(relPath);
  const result = await openProfile(profile, load);
  return assertSuccess(result);
}

async function openChannels(profile) {
  const instance = await openCatalogInstance(profile);
  const channels = await importChannelsFactory();
  return channels(instance);
}

function assertPathChannelRow(pathsDoc, pathKey, expected) {
  const row = pathsDoc.paths[pathKey];
  assert.ok(row, `ожидалась запись ${pathKey}`);
  assert.equal(row.channel, expected.channel);
  assert.equal(row.gameType, expected.gameType);
  assert.equal(row.gameName, expected.gameName);
  assert.equal(row.prototypeId, expected.prototypeId);
}

test("CC-00", async () => {
  const pathDocs = [
    parseJsonAt(PAIRS.base.paths),
    parseJsonAt(PAIRS["space-age"].paths),
  ];

  const plateRow = {
    channel: true,
    gameType: "item",
    gameName: "iron-plate",
    prototypeId: "item/iron-plate",
  };
  const itemBarrelRow = {
    channel: true,
    gameType: "item",
    gameName: "water-barrel",
    prototypeId: "item/water-barrel",
  };
  const recipeFillRow = {
    channel: true,
    gameType: "recipe",
    gameName: "water-barrel",
    prototypeId: "recipe/water-barrel",
  };
  const recipeEmptyRow = {
    channel: true,
    gameType: "recipe",
    gameName: "empty-water-barrel",
    prototypeId: "recipe/empty-water-barrel",
  };

  for (const doc of pathDocs) {
    assertPathChannelRow(doc, PATH_KEYS.plate, plateRow);
    assertPathChannelRow(doc, PATH_KEYS.itemBarrel, itemBarrelRow);
    assertPathChannelRow(doc, PATH_KEYS.recipeFill, recipeFillRow);
    assertPathChannelRow(doc, PATH_KEYS.recipeEmpty, recipeEmptyRow);

    const recipePlate = Object.values(doc.paths).find(
      (entry) => entry.channel === true && entry.prototypeId === "recipe/iron-plate",
    );
    assert.equal(recipePlate, undefined, "recipe/iron-plate не должен быть каналом");
  }

  const tampered = structuredClone(pathDocs[0]);
  const fill = tampered.paths[PATH_KEYS.recipeFill];
  fill.prototypeId = "item/water-barrel";
  assert.notEqual(fill.prototypeId, `${fill.gameType}/${fill.gameName}`);
  const channelIds = Object.values(tampered.paths)
    .filter((entry) => entry.channel === true)
    .map((entry) => entry.prototypeId);
  assert.notEqual(channelIds.filter((id) => id === "item/water-barrel").length, 1);
});

test("CC-01", async () => {
  const baseApi = await openChannels("base");
  const baseGrades = assertSuccess(baseApi.getQualities());
  assert.deepEqual(
    baseGrades.map((grade) => [grade.name, grade.level]),
    [["normal", 0]],
  );
  assert.equal(assertSuccess(baseApi.supportsQuality("normal")), true);
  assert.equal(baseGrades.some((grade) => grade.name === "quality-unknown"), false);

  const spaceApi = await openChannels("space-age");
  const spaceGrades = assertSuccess(spaceApi.getQualities());
  assert.deepEqual(
    spaceGrades.map((grade) => [grade.name, grade.level]),
    [
      ["normal", 0],
      ["uncommon", 1],
      ["rare", 2],
      ["epic", 3],
      ["legendary", 5],
    ],
  );
  for (const name of ["normal", "uncommon", "rare", "epic", "legendary"]) {
    assert.equal(typeof assertSuccess(spaceApi.supportsQuality(name)), "boolean");
    assert.equal(assertSuccess(spaceApi.supportsQuality(name)), true);
  }
  assert.equal(spaceGrades.some((grade) => grade.name === "quality-unknown"), false);
});

test("CC-02", async () => {
  const plate = { type: "item", name: "iron-plate", quality: "normal" };
  const plateRare = { type: "item", name: "iron-plate", quality: "rare" };
  const letterLegendary = { type: "virtual", name: "signal-A", quality: "legendary" };

  const baseApi = await openChannels("base");
  assertFault(baseApi.validateSignal(plateRare), "unsupported-quality");
  assert.deepEqual(assertSuccess(baseApi.validateSignal(plate)), plate);

  const spaceApi = await openChannels("space-age");
  assert.deepEqual(assertSuccess(spaceApi.validateSignal(plateRare)), plateRare);
  assert.deepEqual(assertSuccess(spaceApi.validateSignal(plate)), plate);
  assert.deepEqual(assertSuccess(spaceApi.validateSignal(letterLegendary)), letterLegendary);
});

test("CC-03", async () => {
  const baseApi = await openChannels("base");
  const valid = { type: "item", name: "iron-plate", quality: "normal" };
  assert.deepEqual(assertSuccess(baseApi.validateSignal(valid)), valid);

  const withoutQuality = { type: "item", name: "iron-plate" };
  assertFault(baseApi.validateSignal(withoutQuality), "invalid-input");

  const extraField = { type: "item", name: "iron-plate", quality: "normal", extra: true };
  assertFault(baseApi.validateSignal(extraField), "invalid-input");

  const emptyName = { type: "item", name: "", quality: "normal" };
  assertFault(baseApi.validateSignal(emptyName), "invalid-input");

  const nullQuality = { type: "item", name: "iron-plate", quality: null };
  assertFault(baseApi.validateSignal(nullQuality), "invalid-input");

  const absentName = { type: "item", quality: "normal" };
  assertFault(baseApi.validateSignal(absentName), "invalid-input");

  const unknownName = { type: "item", name: "cc03-absent-entry", quality: "normal" };
  assertFault(baseApi.validateSignal(unknownName), "unknown-entry");

  const withExpect = {
    type: "item",
    name: "iron-plate",
    quality: "normal",
    expect: "ok",
  };
  assertFault(baseApi.validateSignal(withExpect), "invalid-input");
});

test("CC-04", async () => {
  const cases = [
    [
      { type: "item", name: "iron-plate", quality: "normal" },
      { kind: "ok", channel: { type: "item", name: "iron-plate", quality: "normal" } },
    ],
    [
      { type: "recipe", name: "iron-plate", quality: "normal" },
      { kind: "fault", code: "unsupported-signal" },
    ],
    [
      { type: "item", name: "water-barrel", quality: "normal" },
      { kind: "ok", channel: { type: "item", name: "water-barrel", quality: "normal" } },
    ],
    [
      { type: "recipe", name: "water-barrel", quality: "normal" },
      { kind: "ok", channel: { type: "recipe", name: "water-barrel", quality: "normal" } },
    ],
  ];

  for (const profile of ["base", "space-age"]) {
    const api = await openChannels(profile);
    for (const [channel, expected] of cases) {
      const result = api.validateSignal(channel);
      if (expected.kind === "ok") {
        assert.deepEqual(assertSuccess(result), expected.channel);
      } else {
        assertFault(result, expected.code);
      }
    }
  }
});

test("CC-05", async () => {
  const api = await openChannels("space-age");
  const cases = [
    [
      { type: "asteroid-chunk", name: "metallic-asteroid-chunk", quality: "normal" },
      { kind: "fault", code: "unsupported-signal" },
    ],
    [
      { type: "item", name: "metallic-asteroid-chunk", quality: "normal" },
      {
        kind: "ok",
        channel: { type: "item", name: "metallic-asteroid-chunk", quality: "normal" },
      },
    ],
    [
      { type: "virtual", name: "signal-each", quality: "normal" },
      { kind: "fault", code: "unsupported-signal" },
    ],
    [
      { type: "item", name: "item-unknown", quality: "normal" },
      { kind: "fault", code: "unsupported-signal" },
    ],
    [
      { type: "virtual", name: "signal-any-quality", quality: "normal" },
      { kind: "fault", code: "unsupported-signal" },
    ],
  ];

  for (const [channel, expected] of cases) {
    const result = api.validateSignal(channel);
    if (expected.kind === "ok") {
      assert.deepEqual(assertSuccess(result), expected.channel);
    } else {
      assertFault(result, expected.code);
    }
  }
});

test("CC-06", async () => {
  for (const profile of ["base", "space-age"]) {
    const meta = PAIRS[profile];
    const reference = channelKeysFromPathsDoc(parseJsonAt(meta.paths));
    assert.equal(reference.size, meta.channelCount);

    const api = await openChannels(profile);
    const facts = assertSuccess(api.getEngineData());
    const factKeys = new Set(facts.signals.map((signal) => signalKey(signal)));
    assert.equal(factKeys.size, meta.channelCount);
    assert.deepEqual(factKeys, reference);

    const rows = (await readJson(meta.main)).rows;
    for (const row of rows) {
      const channel = { type: row.gameType, name: row.gameName, quality: "normal" };
      const id = `${row.gameType}/${row.gameName}`;
      const result = api.validateSignal(channel);
      if (reference.has(id)) {
        assert.deepEqual(assertSuccess(result), channel);
      } else {
        assertFault(result, "unsupported-signal");
      }
    }
  }

  const baseApi = await openChannels("base");
  assertFault(
    baseApi.validateSignal({ type: "space-location", name: "nauvis", quality: "normal" }),
    "unsupported-signal",
  );
  const spaceApi = await openChannels("space-age");
  assert.deepEqual(
    assertSuccess(
      spaceApi.validateSignal({ type: "space-location", name: "nauvis", quality: "normal" }),
    ),
    { type: "space-location", name: "nauvis", quality: "normal" },
  );
});

test("CC-07", async () => {
  for (const profile of ["base", "space-age"]) {
    const api = await openChannels(profile);
    const facts = assertSuccess(api.getEngineData());
    assert.deepEqual(Object.keys(facts).sort(), ["profile", "qualities", "signals", "version"]);
    const clone = structuredClone(facts);
    assert.deepEqual(clone.profile, facts.profile);
    assert.deepEqual(clone.version, facts.version);
    assert.deepEqual(clone.qualities, facts.qualities);
    assert.deepEqual(clone.signals, facts.signals);
    assert.equal(facts.signals.length, PAIRS[profile].channelCount);
  }

  const spaceFacts = assertSuccess((await openChannels("space-age")).getEngineData());
  const itemBarrel = spaceFacts.signals.find(
    (signal) => signal.type === "item" && signal.name === "water-barrel",
  );
  const recipeBarrel = spaceFacts.signals.find(
    (signal) => signal.type === "recipe" && signal.name === "water-barrel",
  );
  assert.ok(itemBarrel);
  assert.ok(recipeBarrel);
  assert.equal(itemBarrel.stackSize, 10);
  assert.equal(itemBarrel.weight, 10000);
  assert.equal(itemBarrel.stackSize, structuredClone(itemBarrel).stackSize);
  assert.equal("stackSize" in recipeBarrel, false);
  assert.equal("weight" in recipeBarrel, false);
});

test("CC-08", async () => {
  const api = await openChannels("space-age");
  const first = assertSuccess(api.getEngineData());
  const plate = first.signals.find((signal) => signal.type === "item" && signal.name === "iron-plate");
  const letter = first.signals.find((signal) => signal.type === "virtual" && signal.name === "signal-A");
  assert.ok(plate);
  assert.ok(letter);
  assert.equal(plate.stackSize, 100);
  assert.equal("weight" in plate, false);
  assert.equal("stackSize" in letter, false);
  assert.equal("weight" in letter, false);

  const normalGrade = first.qualities.find((grade) => grade.name === "normal");
  assert.ok(normalGrade);
  if ("stackSize" in plate) Reflect.set(plate, "stackSize", 1);
  Reflect.set(normalGrade, "level", 99);
  Reflect.set(first.signals, "length", 0);

  const second = assertSuccess(api.getEngineData());
  const plateAgain = second.signals.find((signal) => signal.type === "item" && signal.name === "iron-plate");
  assert.equal(plateAgain?.stackSize, 100);
  const normalAgain = second.qualities.find((grade) => grade.name === "normal");
  assert.equal(normalAgain?.level, 0);
  assert.ok(second.signals.length > 0);
});