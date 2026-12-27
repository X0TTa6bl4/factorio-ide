/** Профиль данных Catalog для стенда event-turns (без Node/dev, допустим в Worker). */

export const TURNS_DEFAULT_CATALOG_PROFILE = "base";

const CATALOG_PROFILES = new Set(["base", "space-age"]);

export function isTurnsCatalogProfile(name) {
  return CATALOG_PROFILES.has(name);
}

export function resolveTurnsCatalogProfile(setup = {}) {
  const name = setup.catalogProfile ?? setup.profile ?? TURNS_DEFAULT_CATALOG_PROFILE;
  if (!CATALOG_PROFILES.has(name)) {
    throw new Error("неизвестный профиль данных Catalog: " + name);
  }
  return name;
}