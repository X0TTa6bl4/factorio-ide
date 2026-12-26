const PROFILE_PATHS = {
  base: {
    main: "data/signal-catalog/2.1.24/base.json",
    qualities: "data/signal-catalog/2.1.24/base-qualities.json",
  },
  "space-age": {
    main: "data/signal-catalog/2.1.24/space-age.json",
    qualities: "data/signal-catalog/2.1.24/space-age-qualities.json",
  },
};

const META_VIRTUAL_NAMES = new Set(["signal-each", "signal-anything", "signal-everything"]);
const ASTEROID_CHUNK_SUFFIX = "-asteroid-chunk";
const catalogPrivateByInstance = new WeakMap();

function fail(code) {
  return { ok: false, error: { code } };
}

function ok(value) {
  return { ok: true, value };
}

function normalizeRole(role) {
  if (role === "ordinary" || role === "meta") return role;
  return "technical";
}

function deriveKey(gameType, gameName) {
  if (gameType === "virtual") {
    const letterMatch = /^signal-([A-Z])$/.exec(gameName);
    if (letterMatch) return letterMatch[1];
    if (META_VIRTUAL_NAMES.has(gameName)) return gameName.slice("signal-".length);
  }
  if (gameType === "asteroid-chunk" && gameName.endsWith(ASTEROID_CHUNK_SUFFIX)) {
    return gameName.slice(0, -ASTEROID_CHUNK_SUFFIX.length);
  }
  const parts = gameName.split("-");
  let key = parts[0] ?? "";
  for (let i = 1; i < parts.length; i += 1) {
    const part = parts[i];
    if (!part) continue;
    key += part.charAt(0).toUpperCase() + part.slice(1);
  }
  if (/^\d/.test(key)) key = `_${key}`;
  return key;
}

function labelText(labelSide) {
  if (!labelSide || labelSide.status !== "snapshot") return undefined;
  const text = labelSide.text;
  return typeof text === "string" && text.length > 0 ? text : undefined;
}

function buildLabels(row) {
  const labels = {};
  const ru = labelText(row.label?.ru);
  const en = labelText(row.label?.en);
  if (ru !== undefined) labels.ru = ru;
  if (en !== undefined) labels.en = en;
  return labels;
}

function buildProperties(row) {
  const properties = {};
  if (row.stackSize?.status === "present") {
    const value = row.stackSize.value;
    if (typeof value === "number" && value > 0) properties.stackSize = value;
  }
  if (row.weight?.status === "present") {
    const value = row.weight.value;
    if (typeof value === "number" && value > 0) properties.weight = value;
  }
  return Object.keys(properties).length > 0 ? properties : undefined;
}

function freezeGrade(grade) {
  const labels = grade.labels ? Object.freeze({ ...grade.labels }) : Object.freeze({});
  return Object.freeze({
    name: grade.name,
    level: grade.level,
    labels,
  });
}

function buildGrades(qualitiesDoc) {
  const grades = [];
  for (const entry of qualitiesDoc.entries) {
    if (entry.prototypeId === "quality/quality-unknown") continue;
    if (entry.level?.status !== "present" || typeof entry.level.value !== "number") continue;
    grades.push(
      freezeGrade({
        name: entry.gameName,
        level: entry.level.value,
        labels: buildLabels(entry),
      }),
    );
  }
  grades.sort((a, b) => a.level - b.level);
  return Object.freeze(grades);
}

function freezeEntry(entry) {
  const labels = entry.labels ? Object.freeze({ ...entry.labels }) : Object.freeze({});
  const properties = entry.properties ? Object.freeze({ ...entry.properties }) : undefined;
  return Object.freeze({
    id: entry.id,
    type: entry.type,
    name: entry.name,
    key: entry.key,
    role: entry.role,
    labels,
    ...(entry.group !== undefined ? { group: entry.group } : {}),
    ...(entry.subgroup !== undefined ? { subgroup: entry.subgroup } : {}),
    order: entry.order,
    ...(properties ? { properties } : {}),
  });
}

const SPACE_AGE_ALLOWED_LEVELS = new Set([0, 1, 2, 3, 5]);

function validateDocumentHeader(doc, profile, pathKind) {
  if (!doc || typeof doc !== "object") return false;
  if (doc.schemaVersion !== 1) return false;
  if (doc.profile !== profile) return false;
  if (doc.gameVersion !== "2.1.24") return false;
  if (pathKind === "main" && !Array.isArray(doc.rows)) return false;
  if (pathKind === "qualities" && !Array.isArray(doc.entries)) return false;
  return true;
}

function validateRow(row, profile) {
  if (!row || typeof row !== "object") return false;
  if (row.profile !== profile) return false;
  if (row.gameVersion !== "2.1.24") return false;
  const expectedId = `${row.gameType}/${row.gameName}`;
  if (row.prototypeId !== expectedId) return false;
  if (typeof row.channel !== "boolean") return false;
  const role = normalizeRole(row.role);
  if (row.channel === true && role !== "ordinary") return false;

  if (row.stackSize?.status === "present") {
    const value = row.stackSize.value;
    if (typeof value !== "number" || value <= 0) return false;
  }
  if (row.weight?.status === "present") {
    const value = row.weight.value;
    if (typeof value !== "number" || value <= 0) return false;
  }
  return true;
}

function validateQualityEntry(entry) {
  if (!entry || typeof entry !== "object") return false;
  if (typeof entry.gameName !== "string" || entry.gameName.length === 0) return false;
  if (typeof entry.prototypeId !== "string" || entry.prototypeId.length === 0) return false;
  if (entry.prototypeId !== `quality/${entry.gameName}`) return false;
  return true;
}

function validateQualities(doc, profile) {
  if (!validateDocumentHeader(doc, profile, "qualities")) return false;

  const seenPrototypeId = new Set();
  const seenGameName = new Set();
  let hasNormal = false;
  const usedLevels = new Set();

  for (const entry of doc.entries) {
    if (!validateQualityEntry(entry)) return false;
    if (seenPrototypeId.has(entry.prototypeId)) return false;
    seenPrototypeId.add(entry.prototypeId);
    if (seenGameName.has(entry.gameName)) return false;
    seenGameName.add(entry.gameName);

    if (entry.prototypeId === "quality/normal") hasNormal = true;
    if (entry.prototypeId === "quality/quality-unknown") continue;

    if (entry.level?.status !== "present" || typeof entry.level.value !== "number") {
      return false;
    }
    const level = entry.level.value;

    if (profile === "space-age") {
      if (!SPACE_AGE_ALLOWED_LEVELS.has(level)) return false;
      if (usedLevels.has(level)) return false;
      usedLevels.add(level);
    } else if (profile === "base") {
      if (entry.prototypeId === "quality/normal") {
        if (usedLevels.has(level)) return false;
        usedLevels.add(level);
      }
    }
  }

  if (!hasNormal) return false;

  if (profile === "space-age") {
    const legendary = doc.entries.find((e) => e.prototypeId === "quality/legendary");
    if (
      !legendary ||
      normalizeRole(legendary.role) !== "ordinary" ||
      legendary.level?.status !== "present" ||
      legendary.level.value !== 5
    ) {
      return false;
    }
  }

  return true;
}

function resolveLabel(labels, locale, id) {
  const prefer = locale === "en" ? ["en", "ru"] : ["ru", "en"];
  for (const loc of prefer) {
    const text = labels[loc];
    if (text) return { text, source: loc };
  }
  return { text: id, source: "id" };
}

function buildCatalog(profile, mainDoc, qualitiesDoc) {
  const byId = new Map();
  const byTypeName = new Map();
  const byTypeKey = new Map();
  const channelById = new Map();

  for (const row of mainDoc.rows) {
    if (!validateRow(row, profile)) {
      throw new Error("invalid-catalog");
    }
    const type = row.gameType;
    const name = row.gameName;
    const id = row.prototypeId;
    const key = deriveKey(type, name);

    if (byId.has(id)) throw new Error("invalid-catalog");
    const typeKey = `${type}\0${key}`;
    if (byTypeKey.has(typeKey)) throw new Error("invalid-catalog");
    const typeName = `${type}\0${name}`;
    if (byTypeName.has(typeName)) throw new Error("invalid-catalog");

    const labels = buildLabels(row);
    const properties = buildProperties(row);
    const order =
      row.prototypeOrder?.status === "present" && typeof row.prototypeOrder.value === "string"
        ? row.prototypeOrder.value
        : "";
    const group = row.group?.status === "present" ? row.group.id : undefined;
    const subgroup = row.subgroup?.status === "present" ? row.subgroup.id : undefined;
    const groupOrder =
      row.group?.status === "present" && typeof row.group.order === "string" ? row.group.order : "";
    const subgroupOrder =
      row.subgroup?.status === "present" && typeof row.subgroup.order === "string"
        ? row.subgroup.order
        : "";

    const internal = {
      id,
      type,
      name,
      key,
      role: normalizeRole(row.role),
      labels,
      order,
      groupOrder,
      subgroupOrder,
      ...(group ? { group } : {}),
      ...(subgroup ? { subgroup } : {}),
      ...(properties ? { properties } : {}),
    };

    byId.set(id, internal);
    byTypeName.set(typeName, internal);
    byTypeKey.set(typeKey, internal);
    channelById.set(id, row.channel === true);
  }

  if (!validateQualities(qualitiesDoc, profile)) {
    throw new Error("invalid-catalog");
  }

  const copyEntry = (internal) => freezeEntry(internal);

  const instance = {
    profile,
    version: mainDoc.gameVersion,
    get(type, name) {
      const hit = byTypeName.get(`${type}\0${name}`);
      return hit ? copyEntry(hit) : null;
    },
    getByKey(type, key) {
      const hit = byTypeKey.get(`${type}\0${key}`);
      return hit ? copyEntry(hit) : null;
    },
    getById(id) {
      const hit = byId.get(id);
      return hit ? copyEntry(hit) : null;
    },
    has(type, name) {
      return byTypeName.has(`${type}\0${name}`);
    },
    getLabel(id, locale = "ru") {
      const internal = byId.get(id);
      if (!internal) return { text: id, source: "id" };
      return resolveLabel(internal.labels, locale, id);
    },
  };
  const grades = buildGrades(qualitiesDoc);
  catalogPrivateByInstance.set(instance, { channelById, grades, byId });
  return Object.freeze(instance);
}

/** @internal Для src/catalog/channels.js: признак channel и Grade без повторного чтения JSON. */
export function catalogPrivateData(instance) {
  return catalogPrivateByInstance.get(instance) ?? null;
}

export async function openProfile(profile, load) {
  if (profile !== "base" && profile !== "space-age") {
    return fail("invalid-input");
  }

  const paths = PROFILE_PATHS[profile];
  let mainDoc;
  let qualitiesDoc;
  try {
    mainDoc = await load(paths.main);
    qualitiesDoc = await load(paths.qualities);
  } catch {
    return fail("catalog-load-failed");
  }

  if (!validateDocumentHeader(mainDoc, profile, "main")) {
    return fail("invalid-catalog");
  }
  if (!validateDocumentHeader(qualitiesDoc, profile, "qualities")) {
    return fail("invalid-catalog");
  }

  try {
    const instance = buildCatalog(profile, mainDoc, qualitiesDoc);
    return ok(instance);
  } catch {
    return fail("invalid-catalog");
  }
}