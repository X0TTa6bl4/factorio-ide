import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const catalogRoot = path.join(repoRoot, "data/signal-catalog/2.1.24");

const PAIRS = {
  base: {
    main: "data/signal-catalog/2.1.24/base.json",
    qualities: "data/signal-catalog/2.1.24/base-qualities.json",
    rows: 1218,
  },
  "space-age": {
    main: "data/signal-catalog/2.1.24/space-age.json",
    qualities: "data/signal-catalog/2.1.24/space-age-qualities.json",
    rows: 2249,
  },
};

async function importOpenProfile() {
  const href = new URL("../../../src/catalog/profile.js", import.meta.url).href;
  const mod = await import(href);
  return mod.openProfile;
}

function assertNoValue(result) {
  assert.equal(result.ok, false);
  assert.equal(result.value, undefined);
}

function assertFault(result, code) {
  assertNoValue(result);
  assert.equal(result.error?.code, code);
}

function assertSuccess(result) {
  assert.equal(result.ok, true);
  assert.ok(result.value);
  return result.value;
}

function parseJsonAt(relPath) {
  const absolute = path.join(repoRoot, relPath);
  return JSON.parse(readFileSync(absolute, "utf8"));
}

async function readJson(relPath) {
  const absolute = path.join(repoRoot, relPath);
  return JSON.parse(await readFile(absolute, "utf8"));
}

function createPairLoader(documents, options = {}) {
  const { rejectPath, mutate } = options;
  const requested = [];
  const snapshots = { main: null, qualities: null };
  async function load(relPath) {
    requested.push(relPath);
    if (rejectPath === relPath) {
      throw new Error(`read failed: ${relPath}`);
    }
    let payload;
    if (relPath === documents.mainPath) {
      payload = structuredClone(documents.main);
      snapshots.main = payload;
    } else if (relPath === documents.qualitiesPath) {
      payload = structuredClone(documents.qualities);
      snapshots.qualities = payload;
    } else {
      throw new Error(`unexpected path: ${relPath}`);
    }
    if (mutate) mutate(relPath, payload);
    return payload;
  }
  return { load, requested, snapshots };
}

async function openWithProjectFiles(profile, options = {}) {
  const pair = PAIRS[profile];
  const main = await readJson(pair.main);
  const qualities = await readJson(pair.qualities);
  const loader = createPairLoader(
    { main, qualities, mainPath: pair.main, qualitiesPath: pair.qualities },
    options,
  );
  const openProfile = await importOpenProfile();
  const result = await openProfile(profile, loader.load);
  return { result, requested: loader.requested, snapshots: loader.snapshots, main, qualities, openProfile, load: loader.load, pair };
}

async function openClean(profile) {
  return openWithProjectFiles(profile);
}

async function assertPlateReadable(instance) {
  const entry = instance.get("item", "iron-plate");
  assert.ok(entry, "ожидалась запись item/iron-plate после повреждения");
  assert.equal(entry.id, "item/iron-plate");
}

async function assertCleanPairPlate(profile = "base") {
  const restored = await openClean(profile);
  await assertPlateReadable(assertSuccess(restored.result));
}

test("CP-00", async () => {
  for (const [profile, meta] of Object.entries(PAIRS)) {
    const main = await readJson(meta.main);
    const qualities = await readJson(meta.qualities);
    assert.equal(main.gameVersion, "2.1.24");
    assert.equal(main.profile, profile);
    assert.equal(main.rows.length, meta.rows);
    assert.equal(qualities.gameVersion, "2.1.24");
    assert.equal(qualities.profile, profile);
  }
  const baseMain = await readJson(PAIRS.base.main);
  assert.notEqual(baseMain.profile, "space-age", "контроль: перепутанный профиль должен отличаться");
});

test("CP-01", async () => {
  const openProfile = await importOpenProfile();

  for (const profile of ["base", "space-age"]) {
    const pair = PAIRS[profile];
    const requested = [];
    const load = async (relPath) => {
      requested.push(relPath);
      return readJson(relPath);
    };
    const result = await openProfile(profile, load);
    const instance = assertSuccess(result);
    assert.deepEqual(requested, [pair.main, pair.qualities]);
    assert.equal(instance.profile, profile);
    assert.equal(instance.version, "2.1.24");
    const letter = instance.get("virtual", "signal-A");
    assert.ok(letter);
    assert.equal(letter.id, "virtual/signal-A");
  }

  const first = await openClean("base");
  const firstInstance = assertSuccess(first.result);
  assert.equal(firstInstance.get("item", "metallic-asteroid-chunk"), null);

  const second = await openClean("space-age");
  assertSuccess(second.result);
  assert.equal(firstInstance.get("item", "metallic-asteroid-chunk"), null);
});

test("CP-02", async () => {
  const openProfile = await importOpenProfile();

  {
    const requested = [];
    const load = async (relPath) => {
      requested.push(relPath);
      return structuredClone({ rows: [] });
    };
    assertFault(await openProfile("modded", load), "invalid-input");
    assert.deepEqual(requested, [], "invalid-input до чтения файлов");
    await assertCleanPairPlate("base");
  }

  for (const rejectPath of [PAIRS.base.main, PAIRS.base.qualities]) {
    const pair = PAIRS.base;
    const main = await readJson(pair.main);
    const qualities = await readJson(pair.qualities);
    const { load } = createPairLoader(
      { main, qualities, mainPath: pair.main, qualitiesPath: pair.qualities },
      { rejectPath },
    );
    assertFault(await openProfile("base", load), "catalog-load-failed");
    await assertCleanPairPlate("base");
  }
});

test("CP-03", async () => {
  const openProfile = await importOpenProfile();
  const baselineInstance = assertSuccess((await openClean("base")).result);
  await assertPlateReadable(baselineInstance);

  const variants = [
    {
      name: "чужой profile в qualities",
      mutate: (_path, payload, docs) => {
        if (_path === docs.qualitiesPath) payload.profile = "space-age";
      },
    },
    {
      name: "gameVersion в строке",
      mutate: (_path, payload) => {
        if (_path.endsWith("base.json")) payload.rows[0].gameVersion = "0.0.0";
      },
    },
    {
      name: "schemaVersion=2 в main",
      mutate: (_path, payload, docs) => {
        if (_path === docs.mainPath) payload.schemaVersion = 2;
      },
    },
    {
      name: "нет rows",
      mutate: (_path, payload) => {
        if (_path.endsWith("base.json")) delete payload.rows;
      },
    },
    {
      name: "prototypeId не соответствует имени",
      mutate: (_path, payload) => {
        if (_path.endsWith("base.json")) {
          const last = payload.rows[payload.rows.length - 1];
          last.prototypeId = "item/wrong-last-id";
        }
      },
    },
    {
      name: "channel строкой у плиты",
      mutate: (_path, payload) => {
        if (_path.endsWith("base.json")) {
          const row = payload.rows.find((item) => item.prototypeId === "item/iron-plate");
          row.channel = "true";
        }
      },
    },
    {
      name: "channel=true у item/item-unknown",
      mutate: (_path, payload) => {
        if (_path.endsWith("base.json")) {
          const row = payload.rows.find((item) => item.prototypeId === "item/item-unknown");
          row.channel = true;
        }
      },
    },
    {
      name: "channel=true у virtual/signal-each",
      mutate: (_path, payload) => {
        if (_path.endsWith("base.json")) {
          const row = payload.rows.find((item) => item.prototypeId === "virtual/signal-each");
          row.channel = true;
        }
      },
    },
  ];

  for (const variant of variants) {
    const pair = PAIRS.base;
    const main = await readJson(pair.main);
    const qualities = await readJson(pair.qualities);
    const documents = { main, qualities, mainPath: pair.main, qualitiesPath: pair.qualities };
    const { load } = createPairLoader(documents, {
      mutate: (relPath, payload) => variant.mutate(relPath, payload, documents),
    });
    const broken = await openProfile("base", load);
    assertFault(broken, "invalid-catalog");
    await assertPlateReadable(baselineInstance);
    await assertCleanPairPlate("base");
  }
});

test("CP-04", async () => {
  const { result } = await openClean("base");
  const instance = assertSuccess(result);
  const item = instance.get("item", "iron-plate");
  const recipe = instance.get("recipe", "iron-plate");
  assert.ok(item);
  assert.ok(recipe);
  assert.notEqual(item.id, recipe.id);
  assert.equal(item.labels?.ru, "Железная плита");
  assert.equal(recipe.labels?.ru, "Железная плита");
  assert.equal(item.labels?.ru, recipe.labels?.ru);
  assert.equal(item.key, "ironPlate");
  assert.equal(recipe.key, "ironPlate");
  assert.equal(instance.getById(item.id)?.id, item.id);
  assert.equal(instance.getById(recipe.id)?.id, recipe.id);
  assert.equal(instance.getByKey("item", "ironPlate")?.id, item.id);
  assert.equal(instance.getByKey("recipe", "ironPlate")?.id, recipe.id);
  assert.equal(instance.has("item", "iron-plate"), true);
  assert.equal(instance.has("recipe", "iron-plate"), true);
  assert.equal(instance.get("item", "absent"), null);
  assert.equal(instance.getById("item/absent"), null);
  assert.equal(instance.getByKey("item", "absent"), null);
  assert.equal(instance.has("item", "absent"), false);
  assert.equal(instance.getByKey("item", "IronPlate"), null);
});

test("CP-05", async () => {
  const expectations = [
    ["virtual", "A", "virtual/signal-A"],
    ["virtual", "each", "virtual/signal-each"],
    ["virtual", "signal0", "virtual/signal-0"],
    ["entity", "_1x2Remnants", "entity/1x2-remnants"],
    ["space-location", "nauvis", "space-location/nauvis"],
  ];

  for (const profile of ["base", "space-age"]) {
    const { result } = await openClean(profile);
    const instance = assertSuccess(result);
    for (const [type, key, id] of expectations) {
      const entry = instance.getByKey(type, key);
      assert.ok(entry, `${profile}: ключ ${type}/${key}`);
      assert.equal(entry.id, id);
      assert.equal(instance.getById(id)?.id, id);
    }
    if (profile === "base") {
      assert.equal(instance.getByKey("asteroid-chunk", "metallic"), null);
    }
  }

  const space = assertSuccess((await openClean("space-age")).result);
  const chunk = space.getByKey("asteroid-chunk", "metallic");
  assert.ok(chunk);
  assert.equal(chunk.id, "asteroid-chunk/metallic-asteroid-chunk");
});

test("CP-06", async () => {
  const opened = await openWithProjectFiles("base");
  const instance = assertSuccess(opened.result);
  const viaGet = instance.get("item", "iron-plate");
  const viaId = instance.getById("item/iron-plate");
  assert.ok(viaGet);
  assert.ok(viaId);

  const mutate = (entry) => {
    if (Object.isExtensible(entry.labels)) entry.labels.ru = "изменено";
    assert.ok(entry.properties, "ожидался объект properties у iron-plate");
    if (Object.isExtensible(entry.properties)) entry.properties.stackSize = 1;
  };
  mutate(viaGet);
  mutate(viaId);

  const mainPayload = opened.snapshots.main;
  assert.ok(mainPayload, "ожидался снимок main, возвращённый load");
  const mainRow = mainPayload.rows.find((row) => row.prototypeId === "item/iron-plate");
  mainRow.label.ru.text = "ещё одна мутация входа";

  const again = instance.getByKey("item", "ironPlate");
  assert.equal(again.labels.ru, "Железная плита");
  assert.ok(again.properties, "ожидался объект properties после повторного чтения");
  assert.equal(again.properties.stackSize, 100);
  assert.equal(again.properties.weight, undefined);
});

test("CP-07", async () => {
  const { result } = await openClean("base");
  const instance = assertSuccess(result);
  const plate = instance.get("item", "iron-plate");
  const belt = instance.get("item", "express-transport-belt");
  assert.ok(plate);
  assert.ok(belt);
  assert.ok(plate.properties, "у плиты обязателен объект properties");
  assert.equal(plate.properties.stackSize, 100);
  assert.equal(plate.properties.weight, undefined);
  assert.ok(belt.properties, "у конвейера обязателен объект properties");
  assert.equal(belt.properties.weight, 10000);
  const ru = instance.getLabel("item/iron-plate", "ru");
  const en = instance.getLabel("item/iron-plate", "en");
  assert.equal(ru.text, "Железная плита");
  assert.equal(ru.source, "ru");
  assert.equal(en.text, "Iron plate");
  assert.equal(en.source, "en");

  for (const profile of ["base", "space-age"]) {
    const opened = assertSuccess((await openClean(profile)).result);
    const letter = opened.get("virtual", "signal-A");
    assert.ok(letter);
    assert.ok(letter.properties, `${profile}: у signal-A обязателен объект properties`);
    assert.equal(letter.properties.stackSize, undefined);
    assert.equal(letter.properties.weight, undefined);
  }
});

test("CP-08", async () => {
  const pair = PAIRS.base;
  const main = await readJson(pair.main);

  {
    const ruOnlyBroken = structuredClone(main);
    const row = ruOnlyBroken.rows.find((item) => item.prototypeId === "item/iron-plate");
    row.label.ru.status = "unresolved";
    assert.notEqual(row.label.ru.text, "Iron plate");
    assert.notEqual(row.label.ru.text, "item/iron-plate");
    const { load } = createPairLoader({
      main: ruOnlyBroken,
      qualities: await readJson(pair.qualities),
      mainPath: pair.main,
      qualitiesPath: pair.qualities,
    });
    const openProfile = await importOpenProfile();
    const instance = assertSuccess(await openProfile("base", load));
    const label = instance.getLabel("item/iron-plate");
    assert.equal(label.text, "Iron plate");
    assert.equal(label.source, "en");
    assert.notEqual(label.text, row.label.ru.text);
  }

  {
    const bothBroken = structuredClone(main);
    const row = bothBroken.rows.find((item) => item.prototypeId === "item/iron-plate");
    row.label.ru.status = "unresolved";
    row.label.en.status = "unresolved";
    assert.notEqual(row.label.ru.text, "item/iron-plate");
    assert.notEqual(row.label.en.text, "item/iron-plate");
    const { load } = createPairLoader({
      main: bothBroken,
      qualities: await readJson(pair.qualities),
      mainPath: pair.main,
      qualitiesPath: pair.qualities,
    });
    const openProfile = await importOpenProfile();
    const instance = assertSuccess(await openProfile("base", load));
    const label = instance.getLabel("item/iron-plate");
    assert.equal(label.text, "item/iron-plate");
    assert.equal(label.source, "id");
    assert.notEqual(label.text, row.label.ru.text);
    assert.notEqual(label.text, row.label.en.text);
    assert.notEqual(label.text, "Iron plate");
  }
});

test("CP-09", async () => {
  const corruptors = [
    {
      name: "повтор целой строки",
      apply: (main) => {
        main.rows.push(structuredClone(main.rows[0]));
      },
    },
    {
      name: "коллизия ironPlate",
      apply: (main) => {
        const donor = main.rows.find((row) => row.prototypeId === "item/copper-plate");
        donor.gameName = "ironPlate";
        donor.prototypeId = "item/ironPlate";
      },
    },
    {
      name: "stackSize=0",
      apply: (main) => {
        const row = main.rows.find((item) => item.prototypeId === "item/iron-plate");
        row.stackSize.value = 0;
      },
    },
    {
      name: "weight=0",
      apply: (main) => {
        const row = main.rows.find((item) => item.prototypeId === "item/express-transport-belt");
        row.weight = { status: "present", value: 0 };
      },
    },
    {
      name: "отрицательный weight",
      apply: (main) => {
        const row = main.rows.find((item) => item.prototypeId === "item/express-transport-belt");
        row.weight = { status: "present", value: -1 };
      },
    },
  ];

  for (const corruptor of corruptors) {
    const pair = PAIRS.base;
    const main = await readJson(pair.main);
    const qualities = await readJson(pair.qualities);
    const brokenMain = structuredClone(main);
    corruptor.apply(brokenMain);
    const { load } = createPairLoader({
      main: brokenMain,
      qualities,
      mainPath: pair.main,
      qualitiesPath: pair.qualities,
    });
    const openProfile = await importOpenProfile();
    assertFault(await openProfile("base", load), "invalid-catalog");
    await assertCleanPairPlate("base");
  }

  for (const profile of ["base", "space-age"]) {
    const { result } = await openClean(profile);
    const instance = assertSuccess(result);
    const documents = parseJsonAt(PAIRS[profile].main);
    for (const row of documents.rows) {
      const [type, name] = row.prototypeId.split("/");
      assert.equal(instance.get(type, name)?.id, row.prototypeId);
      const byId = instance.getById(row.prototypeId);
      assert.ok(byId);
      const byKey = instance.getByKey(type, byId.key);
      assert.equal(byKey?.id, row.prototypeId);
    }
  }
});

test("CP-10", async () => {
  const pair = PAIRS["space-age"];
  const main = await readJson(pair.main);
  const qualities = await readJson(pair.qualities);

  const variants = [
    {
      name: "убрать normal",
      apply: (q) => {
        q.entries = q.entries.filter((entry) => entry.prototypeId !== "quality/normal");
      },
    },
    {
      name: "legendary level=3",
      apply: (q) => {
        const legendary = q.entries.find((entry) => entry.prototypeId === "quality/legendary");
        legendary.level.value = 3;
      },
    },
    {
      name: "дубликат rare",
      apply: (q) => {
        const rare = q.entries.find((entry) => entry.prototypeId === "quality/rare");
        q.entries.push(structuredClone(rare));
      },
    },
  ];

  for (const variant of variants) {
    const brokenQualities = structuredClone(qualities);
    variant.apply(brokenQualities);
    const { load } = createPairLoader({
      main,
      qualities: brokenQualities,
      mainPath: pair.main,
      qualitiesPath: pair.qualities,
    });
    const openProfile = await importOpenProfile();
    assertFault(await openProfile("space-age", load), "invalid-catalog");
    await assertCleanPairPlate("space-age");
  }

  const originalLegendary = qualities.entries.find((entry) => entry.prototypeId === "quality/legendary");
  assert.equal(originalLegendary.level.value, 5);
});