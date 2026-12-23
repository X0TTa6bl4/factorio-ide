/** Явный профиль раннера для `browser.newContext` (0401 §1). */

import {
  PROFILE_FAST_MOCK,
  PROFILE_PRODUCTION,
  RUNNER_BROWSER_PROFILE_OPTION,
} from "../../dev/browser-test-profile.mjs";

export { PROFILE_FAST_MOCK, PROFILE_PRODUCTION, RUNNER_BROWSER_PROFILE_OPTION };

/**
 * @param {Record<string, unknown>} options
 * @param {import("../../dev/browser-test-profile.mjs").RunnerBrowserProfile} profile
 */
export function withBrowserProfile(options, profile) {
  return { ...options, [RUNNER_BROWSER_PROFILE_OPTION]: profile };
}

/** @param {Record<string, unknown>} [options] */
export function productionBrowserContextOptions(options = {}) {
  return withBrowserProfile(options, PROFILE_PRODUCTION);
}

/** @param {Record<string, unknown>} [options] */
export function fastMockBrowserContextOptions(options = {}) {
  return withBrowserProfile(options, PROFILE_FAST_MOCK);
}