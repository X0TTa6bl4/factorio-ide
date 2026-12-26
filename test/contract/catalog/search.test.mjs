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

const CYRILLIC_IRON_QUERY = "ЖЕЛЕЗНАЯ ПЛИТА";

const RAW_MATERIAL_PLATES = [
  { id: "item/iron-plate", gameName: "iron-plate", prototypeOrder: "a[smelting]-a[iron-plate]" },
  { id: "item/copper-plate", gameName: "copper-plate", prototypeOrder: "a[smelting]-b[copper-plate]" },
  { id: "item/steel-plate", gameName: "steel-plate", prototypeOrder: "a[smelting]-c[steel-plate]" },
];

function parseJsonAt(relPath) {
  return JSON.parse(readFileSync(path.join(repoRoot, relPath), "utf8"));
}

async function readJson(relPath) {
  return JSON.parse(await readFile(path.join(repoRoot, relPath), "utf8"));
}

function assertFault(result, code) {
  assert.equal(result.ok, false);
  assert.equal(result.value, undefined);
  assert.equal(result.error?.code, code);
  assert.equal(typeof result.error?.retryable, "boolean");
}

function unwrapSuccess(result) {
  assert.equal(result.ok, true);
  assert.equal(result.error, undefined);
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

async function importCatalog() {
  const href = new URL("../../../src/catalog/index.js", import.meta.url).href;
  const mod = await import(href);
  assert.ok(mod.Catalog, "ожидался именованный экспорт Catalog");
  return mod.Catalog;
}

async function openProjectCatalog(profile, options = {}) {
  const Catalog = await importCatalog();
  const pair = PAIRS[profile];
  const main = options.main ?? (await readJson(pair.main));
  const qualities = options.qualities ?? (await readJson(pair.qualities));
  const load = async (relPath) => {
    if (relPath === pair.main) return structuredClone(main);
    if (relPath === pair.qualities) return structuredClone(qualities);
    throw new Error(`unexpected path: ${relPath}`);
  };
  return unwrapSuccess(await Catalog.open(profile, load));
}

function searchPage(catalog, params) {
  return unwrapSuccess(catalog.search(params));
}

function idsOnPage(page) {
  return page.items.map((entry) => entry.id);
}

function assertOpenInstanceStable(catalog, profile) {
  const meta = PAIRS[profile];
  assert.equal(catalog.profile, profile);
  assert.equal(catalog.version, "2.1.24");
  const byId = catalog.getById(profile === "base" ? "item/iron-plate" : "virtual/signal-A");
  assert.equal(byId.ok, true);
  assert.notEqual(byId.value, null);
  assert.deepEqual(
    unwrapSuccess(catalog.validateSignal({ type: "item", name: "iron-plate", quality: "normal" })),
    { type: "item", name: "iron-plate", quality: "normal" },
  );
  assert.equal(unwrapSuccess(catalog.getEngineData()).signals.length, meta.channelCount);
}

function assertNonemptyGroupBranches(catalog, parentId = null) {
  const branches = unwrapSuccess(catalog.groups(parentId));
  for (const branch of branches) {
    const page = searchPage(catalog, { query: "", group: branch.id, offset: 0, limit: 1 });
    assert.ok(page.total > 0, `ветвь ${branch.id} должна содержать допустимые записи`);
    for (const child of unwrapSuccess(catalog.groups(branch.id))) {
      const childPage = searchPage(catalog, { query: "", group: child.id, offset: 0, limit: 1 });
      assert.ok(childPage.total > 0, `подветвь ${child.id} должна содержать допустимые записи`);
    }
  }
}

test("CS-00", async () => {
  const baseMain = await readJson(PAIRS.base.main);

  const plateRows = RAW_MATERIAL_PLATES.map((expected) => {
    const row = baseMain.rows.find((item) => item.prototypeId === expected.id);
    assert.ok(row, `ожидалась строка ${expected.id} в base.json`);
    assert.equal(row.subgroup?.id, "raw-material");
    assert.equal(row.gameType, "item");
    assert.equal(
      row.prototypeOrder?.status === "present" ? row.prototypeOrder.value : "",
      expected.prototypeOrder,
    );
    return row;
  });

  const orders = plateRows.map((row) =>
    row.prototypeOrder?.status === "present" ? row.prototypeOrder.value : "",
  );
  assert.deepEqual(orders, RAW_MATERIAL_PLATES.map((item) => item.prototypeOrder));

  const barrels = baseMain.rows.filter((row) => row.gameName === "water-barrel");
  assert.equal(barrels.length, 2);
  const barrelTypes = barrels.map((row) => row.gameType).sort();
  assert.deepEqual(barrelTypes, ["item", "recipe"]);

  assert.match(CYRILLIC_IRON_QUERY, /[А-Яа-яЁё]/);
  assert.ok(
    !/[A-Za-z]/.test(CYRILLIC_IRON_QUERY),
    "контроль поиска должен опираться на кириллицу, а не латиницу",
  );
});

test("CS-01", async () => {
  const base = await openProjectCatalog("base");
  const space = await openProjectCatalog("space-age");

  assert.equal(unwrapSuccess(base.getEngineData()).signals.length, PAIRS.base.channelCount);
  assert.equal(unwrapSuccess(space.getEngineData()).signals.length, PAIRS["space-age"].channelCount);

  assert.equal(base.profile, "base");
  assert.equal(space.profile, "space-age");
  assert.equal(base.version, "2.1.24");
  assert.equal(space.version, "2.1.24");

  const plateResult = base.getById("item/iron-plate");
  assert.equal(plateResult.ok, true);
  const plate = plateResult.value;
  assert.notEqual(plate, null);
  assert.equal(unwrapSuccess(base.has("item", "iron-plate")), true);
  const missingHas = base.has("item", "zz-no-such-prototype-name");
  assert.equal(missingHas.ok, true);
  assert.equal(missingHas.value, false);
  const missingById = base.getById("item/zz-no-such-prototype-id");
  assert.equal(missingById.ok, true);
  assert.equal(missingById.value, null);
  assert.deepEqual(
    unwrapSuccess(base.validateSignal({ type: "item", name: "iron-plate", quality: "normal" })),
    { type: "item", name: "iron-plate", quality: "normal" },
  );
  const label = unwrapSuccess(base.getLabel("item/iron-plate", "ru"));
  assert.equal(typeof label.text, "string");

  const Catalog = await importCatalog();
  const pair = PAIRS.base;
  const failLoad = async (relPath) => {
    if (relPath === pair.main) throw new Error("read failed");
    return readJson(relPath);
  };
  assertFault(await Catalog.open("base", failLoad), "catalog-load-failed");

  assertOpenInstanceStable(base, "base");
  assertOpenInstanceStable(space, "space-age");
});

test("CS-02", async () => {
  const catalog = await openProjectCatalog("base");

  const itemPage = searchPage(catalog, {
    query: "ironPlate",
    type: "item",
    offset: 0,
    limit: 10,
  });
  assert.equal(itemPage.total, 1);
  assert.deepEqual(idsOnPage(itemPage), ["item/iron-plate"]);
  assert.equal(itemPage.items[0].key, "ironPlate");

  const recipePage = searchPage(catalog, {
    query: "ironPlate",
    type: "recipe",
    offset: 0,
    limit: 10,
  });
  assert.equal(recipePage.total, 0);
  assert.deepEqual(idsOnPage(recipePage), []);

  const recipeResult = catalog.getByKey("recipe", "ironPlate");
  assert.equal(recipeResult.ok, true);
  const recipeEntry = recipeResult.value;
  assert.notEqual(recipeEntry, null);
  assert.equal(recipeEntry.id, "recipe/iron-plate");
  const viaGet = catalog.get("recipe", "iron-plate");
  assert.equal(viaGet.ok, true);
  assert.equal(viaGet.value?.id, "recipe/iron-plate");
  assertFault(
    catalog.validateSignal({ type: "recipe", name: "iron-plate", quality: "normal" }),
    "unsupported-signal",
  );
});

test("CS-03", async () => {
  for (const profile of ["base", "space-age"]) {
    const catalog = await openProjectCatalog(profile);

    const itemPage = searchPage(catalog, {
      query: "water-barrel",
      type: "item",
      offset: 0,
      limit: 10,
    });
    assert.ok(itemPage.items.some((entry) => entry.id === "item/water-barrel"));

    const recipePage = searchPage(catalog, {
      query: "water-barrel",
      type: "recipe",
      offset: 0,
      limit: 10,
    });
    const recipeIds = idsOnPage(recipePage);
    assert.deepEqual(recipeIds.slice(0, 2), ["recipe/water-barrel", "recipe/empty-water-barrel"]);

    const facts = unwrapSuccess(catalog.getEngineData());
    const barrels = facts.signals.filter((signal) => signal.name === "water-barrel");
    assert.equal(barrels.length, 2);
    const types = barrels.map((signal) => signal.type).sort();
    assert.deepEqual(types, ["item", "recipe"]);
  }

  const space = await openProjectCatalog("space-age");
  const asteroidPage = searchPage(space, {
    query: "metallic-asteroid-chunk",
    offset: 0,
    limit: 10,
  });
  const asteroidIds = idsOnPage(asteroidPage).filter((id) => id.endsWith("metallic-asteroid-chunk"));
  assert.deepEqual(asteroidIds, ["item/metallic-asteroid-chunk"]);
});

test("CS-04", async () => {
  const catalog = await openProjectCatalog("base");
  const queries = ["ironPlate", "IRON-PLATE", CYRILLIC_IRON_QUERY, "Iron plate"];

  for (const query of queries) {
    const page = searchPage(catalog, {
      query,
      type: "item",
      group: "raw-material",
      offset: 0,
      limit: 10,
    });
    assert.equal(page.total, 1, `ожидался один результат для запроса ${query}`);
    assert.equal(page.items[0].id, "item/iron-plate");
    assert.equal(page.items[0].key, "ironPlate");
  }
});

test("CS-05", async () => {
  const baseMain = structuredClone(await readJson(PAIRS.base.main));
  const relabel = (prototypeId, text) => {
    const row = baseMain.rows.find((item) => item.prototypeId === prototypeId);
    assert.ok(row);
    row.label.ru.text = text;
  };
  relabel("item/iron-plate", "абв игла");
  relabel("item/copper-plate", "игла");
  relabel("item/steel-plate", "игла справа");

  const catalog = await openProjectCatalog("base", { main: baseMain });

  const needlePage = searchPage(catalog, {
    query: "ИГЛА",
    type: "item",
    group: "raw-material",
    offset: 0,
    limit: 10,
  });
  assert.deepEqual(idsOnPage(needlePage), [
    "item/copper-plate",
    "item/steel-plate",
    "item/iron-plate",
  ]);

  relabel("item/iron-plate", "игла");
  relabel("item/copper-plate", "игла");
  relabel("item/steel-plate", "игла");
  const copperRow = baseMain.rows.find((item) => item.prototypeId === "item/copper-plate");
  const ironRow = baseMain.rows.find((item) => item.prototypeId === "item/iron-plate");
  assert.ok(copperRow?.prototypeOrder?.status === "present");
  ironRow.prototypeOrder = structuredClone(copperRow.prototypeOrder);
  const tiedCatalog = await openProjectCatalog("base", { main: baseMain });
  const tiedPage = searchPage(tiedCatalog, {
    query: "ИГЛА",
    type: "item",
    group: "raw-material",
    offset: 0,
    limit: 10,
  });
  assert.deepEqual(idsOnPage(tiedPage), [
    "item/copper-plate",
    "item/iron-plate",
    "item/steel-plate",
  ]);
});

test("CS-06", async () => {
  const catalog = await openProjectCatalog("base");
  const common = { query: "", type: "item", group: "raw-material" };

  const first = searchPage(catalog, { ...common, offset: 0, limit: 2 });
  const second = searchPage(catalog, { ...common, offset: 2, limit: 1 });
  const penultimate = searchPage(catalog, { ...common, offset: 8, limit: 1 });
  const last = searchPage(catalog, { ...common, offset: 9, limit: 1 });

  for (const page of [first, second, penultimate, last]) {
    assert.equal(page.total, 8);
  }
  assert.deepEqual(idsOnPage(first), ["item/iron-plate", "item/copper-plate"]);
  assert.deepEqual(idsOnPage(second), ["item/steel-plate"]);
  assert.deepEqual(idsOnPage(penultimate), []);
  assert.deepEqual(idsOnPage(last), []);
});

const SPACE_AGE_QUALITY_SIGNAL_IDS = [
  "quality/normal",
  "quality/uncommon",
  "quality/rare",
  "quality/epic",
  "quality/legendary",
];

test("CS-07", async () => {
  const forbiddenIds = [
    "virtual/signal-each",
    "virtual/signal-any-quality",
    "recipe/iron-plate",
    "quality/quality-unknown",
  ];

  for (const profile of ["base", "space-age"]) {
    const catalog = await openProjectCatalog(profile);
    const reference = channelKeysFromPathsDoc(parseJsonAt(PAIRS[profile].paths));
    assert.equal(reference.size, PAIRS[profile].channelCount);

    const page = searchPage(catalog, { query: "", offset: 0, limit: 3000 });
    assert.equal(page.total, PAIRS[profile].channelCount);
    assert.equal(page.items.length, PAIRS[profile].channelCount);

    const resultIds = new Set(idsOnPage(page));
    assert.equal(resultIds.size, PAIRS[profile].channelCount);
    assert.deepEqual(resultIds, reference);

    for (const id of forbiddenIds) {
      assert.equal(resultIds.has(id), false, `${id} не должен попадать в поиск ${profile}`);
    }

    if (profile === "space-age") {
      for (const id of SPACE_AGE_QUALITY_SIGNAL_IDS) {
        assert.equal(resultIds.has(id), true, `${id} должен быть в выдаче space-age`);
      }
    } else {
      for (const id of SPACE_AGE_QUALITY_SIGNAL_IDS) {
        assert.equal(resultIds.has(id), false, `${id} не должен попадать в поиск base`);
      }
    }

    assert.equal(
      resultIds.has("virtual/signal-any-quality"),
      false,
      "селектор качества отсутствует в выдаче",
    );

    assertFault(
      catalog.validateSignal({ type: "virtual", name: "signal-each", quality: "normal" }),
      "unsupported-signal",
    );

    const eachPage = searchPage(catalog, { query: "signal-each", offset: 0, limit: 10 });
    assert.equal(eachPage.total, 0);
    assert.deepEqual(idsOnPage(eachPage), []);
    for (const entry of eachPage.items) {
      assert.notEqual(entry.role, "meta", "метасигналы не должны попадать в выдачу поиска");
    }
  }

  const space = await openProjectCatalog("space-age");
  const spacePage = searchPage(space, { query: "", offset: 0, limit: 3000 });
  const tail = idsOnPage(spacePage).slice(-5);
  assert.deepEqual(tail, [
    "entity/entity-ghost",
    "entity/item-on-ground",
    "entity/item-request-proxy",
    "entity/tile-ghost",
    "entity/wube-logo-space-platform",
  ]);
});

test("CS-08", async () => {
  const base = await openProjectCatalog("base");

  const rootGroups = unwrapSuccess(base.groups());
  assert.ok(rootGroups.some((group) => group.id === "intermediate-products"));
  const enemiesRoot = rootGroups.find((group) => group.id === "enemies");
  assert.ok(enemiesRoot);
  assert.equal(enemiesRoot.order, "h");
  assertNonemptyGroupBranches(base);

  const intermediate = unwrapSuccess(base.groups("intermediate-products"));
  const rawMaterial = intermediate.find((group) => group.id === "raw-material");
  assert.ok(rawMaterial);
  assert.equal(rawMaterial.order, "c");
  assert.equal(intermediate.filter((group) => group.id === "raw-material").length, 1);

  const enemiesBranch = unwrapSuccess(base.groups("enemies"));
  const enemiesChild = enemiesBranch.find((group) => group.id === "enemies");
  assert.ok(enemiesChild);
  assert.equal(enemiesChild.order, "a");
  assert.equal(enemiesChild.label, "enemies");

  const plateViaType = searchPage(base, {
    query: "ironPlate",
    type: "item",
    offset: 0,
    limit: 10,
  });
  assert.ok(plateViaType.items.some((entry) => entry.id === "item/iron-plate"));

  const plateViaGroup = searchPage(base, {
    query: "ironPlate",
    group: "raw-material",
    offset: 0,
    limit: 10,
  });
  assert.ok(plateViaGroup.items.some((entry) => entry.id === "item/iron-plate"));

  const plateViaParentGroup = searchPage(base, {
    query: "ironPlate",
    group: "intermediate-products",
    offset: 0,
    limit: 10,
  });
  assert.ok(plateViaParentGroup.items.some((entry) => entry.id === "item/iron-plate"));

  const barrelFillPage = searchPage(base, {
    query: "barrel",
    type: "recipe",
    group: "intermediate-products",
    offset: 0,
    limit: 2,
  });
  assert.equal(barrelFillPage.total, 14);
  assert.deepEqual(idsOnPage(barrelFillPage), ["recipe/water-barrel", "recipe/crude-oil-barrel"]);

  const space = await openProjectCatalog("space-age");
  const platformFirst = searchPage(space, {
    query: "platform",
    type: "entity",
    offset: 0,
    limit: 1,
  });
  assert.equal(platformFirst.total, 2);
  assert.deepEqual(idsOnPage(platformFirst), ["entity/space-platform-hub"]);
  const platformSecond = searchPage(space, {
    query: "platform",
    type: "entity",
    offset: 1,
    limit: 1,
  });
  assert.deepEqual(idsOnPage(platformSecond), ["entity/wube-logo-space-platform"]);

  const wubePage = searchPage(space, {
    query: "wube-logo-space-platform",
    offset: 0,
    limit: 10,
  });
  assert.ok(wubePage.items.some((entry) => entry.id === "entity/wube-logo-space-platform"));
});

test("CS-09", async () => {
  const catalog = await openProjectCatalog("base");
  const baseline = searchPage(catalog, { query: "ironPlate", offset: 0, limit: 10 });
  const expectedTotal = baseline.total;

  const invalidCases = [
    { query: "ironPlate", offset: -1, limit: 10 },
    { query: "ironPlate", offset: 0.5, limit: 10 },
    { query: "ironPlate", offset: Number.MAX_SAFE_INTEGER + 1, limit: 10 },
    { query: "ironPlate", offset: 0, limit: 0 },
    { query: "ironPlate", offset: 0, limit: -1 },
    { query: "ironPlate", offset: 0, limit: 1.5 },
    { query: "ironPlate", offset: 0, limit: "1" },
  ];

  for (const params of invalidCases) {
    assertFault(catalog.search(params), "invalid-input");
  }

  const far = searchPage(catalog, {
    query: "ironPlate",
    offset: Number.MAX_SAFE_INTEGER,
    limit: 1,
  });
  assert.equal(far.total, expectedTotal);
  assert.deepEqual(far.items, []);
});

test("CS-10", async () => {
  const catalog = await openProjectCatalog("base");
  const first = searchPage(catalog, {
    query: "water-barrel",
    offset: 0,
    limit: 10,
  });
  assert.ok(first.items.some((entry) => entry.id === "item/water-barrel"));
  const savedId = "item/water-barrel";
  const target = first.items.find((entry) => entry.id === savedId);
  assert.ok(target);

  if (target.labels) Reflect.set(target.labels, "ru", "изменено");
  Reflect.set(first.items, "length", 0);

  const second = searchPage(catalog, {
    query: "water-barrel",
    offset: 0,
    limit: 10,
  });
  const ids = idsOnPage(second);
  assert.ok(ids.includes("item/water-barrel"));
  assert.ok(ids.includes("recipe/water-barrel"));
  assert.ok(ids.includes("recipe/empty-water-barrel"));

  const itemResult = catalog.getByKey("item", "waterBarrel");
  assert.equal(itemResult.ok, true);
  const item = itemResult.value;
  assert.notEqual(item, null);
  assert.equal(item.type, "item");
  assert.equal(item.labels?.ru, "Вода (бочка)");
  assert.equal(item.key, "waterBarrel");
});