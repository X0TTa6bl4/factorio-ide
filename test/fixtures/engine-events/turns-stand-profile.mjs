/**
 * Браузерный профиль production Chromium — только Node (event-turns-browser, scenarios).
 * Не импортировать из модулей, загружаемых в Worker.
 */

import { isTurnsCatalogProfile } from "./turns-catalog-profile.mjs";

export { TURNS_DEFAULT_CATALOG_PROFILE, resolveTurnsCatalogProfile } from "./turns-catalog-profile.mjs";

/** Согласовано с dev/browser-test-profile PROFILE_PRODUCTION. */
export const TURNS_BROWSER_PROFILE = "production";

export function resolveTurnsBrowserProfile(setup = {}) {
  if (setup.browserProfile != null && setup.browserProfile !== TURNS_BROWSER_PROFILE) {
    throw new Error("стенд event-turns требует браузерный профиль production, передан: " + setup.browserProfile);
  }
  if (setup.profile != null && isTurnsCatalogProfile(setup.profile)) {
    return TURNS_BROWSER_PROFILE;
  }
  if (setup.profile != null && setup.profile !== TURNS_BROWSER_PROFILE) {
    throw new Error("в поле profile передан не браузерный профиль: " + setup.profile);
  }
  return TURNS_BROWSER_PROFILE;
}