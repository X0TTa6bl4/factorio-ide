import { catalogPrivateData, openProfile } from "./profile.js";
import { channels } from "./channels.js";

function fail(code, retryable = false) {
  return { ok: false, error: { code, retryable } };
}

function ok(value) {
  return { ok: true, value };
}

function compareCodeUnit(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function isSearchable(internal, channelById) {
  return internal.role === "ordinary" && channelById.get(internal.id) === true;
}

function searchFields(entry) {
  const parts = [entry.key, entry.name];
  if (entry.labels?.ru) parts.push(entry.labels.ru);
  if (entry.labels?.en) parts.push(entry.labels.en);
  return parts.map((text) => text.toLowerCase());
}

function matchRank(query, entry) {
  if (query === "") return 0;
  const q = query.toLowerCase();
  let best = -1;
  for (const field of searchFields(entry)) {
    if (field === q) best = Math.max(best, 3);
    else if (field.startsWith(q)) best = Math.max(best, 2);
    else if (field.includes(q)) best = Math.max(best, 1);
  }
  return best;
}

function compareHierarchy(a, b) {
  const aGrouped = a.group ? 0 : 1;
  const bGrouped = b.group ? 0 : 1;
  if (aGrouped !== bGrouped) return aGrouped - bGrouped;
  if (aGrouped === 0) {
    let cmp = compareCodeUnit(a.groupOrder, b.groupOrder);
    if (cmp !== 0) return cmp;
    cmp = compareCodeUnit(a.group, b.group);
    if (cmp !== 0) return cmp;
    cmp = compareCodeUnit(a.subgroupOrder, b.subgroupOrder);
    if (cmp !== 0) return cmp;
    cmp = compareCodeUnit(a.subgroup ?? "", b.subgroup ?? "");
    if (cmp !== 0) return cmp;
  }
  return 0;
}

function compareCatalogOrder(a, b) {
  const byHierarchy = compareHierarchy(a, b);
  if (byHierarchy !== 0) return byHierarchy;
  const byEntryOrder = compareCodeUnit(a.order, b.order);
  if (byEntryOrder !== 0) return byEntryOrder;
  return compareCodeUnit(a.id, b.id);
}

function compareRanked(a, b, rankA, rankB, query) {
  if (query === "") return compareCatalogOrder(a, b);
  const byHierarchy = compareHierarchy(a, b);
  if (byHierarchy !== 0) return byHierarchy;
  if (rankA !== rankB) return rankB - rankA;
  const byOrder = compareCodeUnit(a.order, b.order);
  if (byOrder !== 0) return byOrder;
  return compareCodeUnit(a.id, b.id);
}

function validateSearchParams(params) {
  if (!params || typeof params !== "object") return fail("invalid-input");
  if (typeof params.query !== "string") return fail("invalid-input");
  if (params.type !== undefined && typeof params.type !== "string") return fail("invalid-input");
  if (params.group !== undefined && typeof params.group !== "string") return fail("invalid-input");
  const { offset, limit } = params;
  if (
    typeof offset !== "number" ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > Number.MAX_SAFE_INTEGER
  ) {
    return fail("invalid-input");
  }
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit <= 0) {
    return fail("invalid-input");
  }
  return null;
}

function sortGroupNodes(nodes) {
  return nodes
    .sort((a, b) => {
      const byOrder = compareCodeUnit(a.order, b.order);
      if (byOrder !== 0) return byOrder;
      return compareCodeUnit(a.id, b.id);
    })
    .map((node) => Object.freeze({ ...node }));
}

function buildCatalogApi(profileInstance, channelApi, privateData) {
  const { channelById, byId } = privateData;

  function searchableInternals() {
    const list = [];
    for (const internal of byId.values()) {
      if (isSearchable(internal, channelById)) list.push(internal);
    }
    return list;
  }

  function listGroups(parentId = null) {
    const parent = parentId === null || parentId === undefined ? null : parentId;

    const branches = new Map();
    for (const entry of searchableInternals()) {
      if (parent === null) {
        if (!entry.group) continue;
        if (!branches.has(entry.group)) {
          branches.set(entry.group, {
            id: entry.group,
            label: entry.group,
            order: entry.groupOrder,
          });
        }
        continue;
      }
      if (entry.group !== parent || !entry.subgroup) continue;
      if (!branches.has(entry.subgroup)) {
        branches.set(entry.subgroup, {
          id: entry.subgroup,
          label: entry.subgroup,
          order: entry.subgroupOrder,
        });
      }
    }
    return sortGroupNodes([...branches.values()]);
  }

  function search(params) {
    const shapeError = validateSearchParams(params);
    if (shapeError) return shapeError;

    const { query, type, group, offset, limit } = params;
    const ranked = [];
    for (const internal of searchableInternals()) {
      if (type !== undefined && internal.type !== type) continue;
      if (group !== undefined && internal.group !== group && internal.subgroup !== group) {
        continue;
      }
      const rank = matchRank(query, internal);
      if (query !== "" && rank < 0) continue;
      ranked.push({ internal, rank });
    }

    ranked.sort((left, right) =>
      compareRanked(left.internal, right.internal, left.rank, right.rank, query),
    );

    const total = ranked.length;
    const slice = ranked.slice(offset, offset + limit).map((item) => profileInstance.getById(item.internal.id));
    return ok(
      Object.freeze({
        total,
        items: Object.freeze(slice),
      }),
    );
  }

  return Object.freeze({
    profile: profileInstance.profile,
    version: profileInstance.version,
    get(type, name) {
      return ok(profileInstance.get(type, name));
    },
    getByKey(type, key) {
      return ok(profileInstance.getByKey(type, key));
    },
    getById(id) {
      return ok(profileInstance.getById(id));
    },
    has(type, name) {
      return ok(profileInstance.has(type, name));
    },
    getLabel(id, locale) {
      return ok(profileInstance.getLabel(id, locale));
    },
    supportsQuality(quality) {
      return channelApi.supportsQuality(quality);
    },
    getQualities() {
      return channelApi.getQualities();
    },
    validateSignal(channel) {
      return channelApi.validateSignal(channel);
    },
    getEngineData() {
      return channelApi.getEngineData();
    },
    groups(parentId = null) {
      if (parentId !== null && parentId !== undefined && typeof parentId !== "string") {
        return ok([]);
      }
      return ok(listGroups(parentId));
    },
    search,
  });
}

export const Catalog = Object.freeze({
  async open(profile, load) {
    const opened = await openProfile(profile, load);
    if (!opened.ok) return opened;

    const privateData = catalogPrivateData(opened.value);
    if (!privateData?.byId) return fail("invalid-catalog");

    const channelApi = channels(opened.value);
    return ok(buildCatalogApi(opened.value, channelApi, privateData));
  },
});