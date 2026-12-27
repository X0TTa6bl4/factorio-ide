import { check } from "../workers/observe.mjs";
import { CATALOG_PAIR_PATHS } from "./pw-catalog-meta.mjs";

const catalogCache = new Map();

function cacheKey(prefix, profile) {
  return `${prefix || ""}::${profile}`;
}

/** Версия Factorio только из Catalog.open().value.version (не из сырого JSON). */
export async function openCatalogVersion(prefix, profile = "base") {
  const key = cacheKey(prefix, profile);
  if (catalogCache.has(key)) return catalogCache.get(key);
  const pair = CATALOG_PAIR_PATHS[profile];
  check(pair, "profile " + profile);
  async function load(relPath) {
    const url = `${prefix}/${relPath}`.replace(/\/{2,}/g, "/");
    const response = await fetch(url);
    check(response.ok, "catalog load " + relPath + " " + response.status);
    return response.json();
  }
  const { Catalog } = await import("../../../src/catalog/index.js");
  const opened = await Catalog.open(profile, load);
  check(opened.ok, "Catalog.open " + JSON.stringify(opened.error));
  const version = opened.value.version;
  check(typeof version === "string" && version.length > 0, "version string");
  catalogCache.set(key, version);
  return version;
}
