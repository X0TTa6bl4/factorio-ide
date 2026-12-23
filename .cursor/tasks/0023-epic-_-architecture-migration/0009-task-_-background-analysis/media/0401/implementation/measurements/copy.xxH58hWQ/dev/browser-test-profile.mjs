/**
 * Явные браузерные профили раннера (0023/0002/0300).
 * Legacy preload test:browser / test:full — отдельный путь.
 */

import { createRequire } from "node:module";
import { fastAnalysisInitScript } from "../test/browser/fast-analysis-hooks.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
export { fastAnalysisInitScript };

/** @typedef {'fast-mock' | 'production'} RunnerBrowserProfile */

export const PROFILE_FAST_MOCK = "fast-mock";
export const PROFILE_PRODUCTION = "production";

/** Ключ опции Playwright `browser.newContext` — один init-скрипт профиля до загрузки. */
export const RUNNER_BROWSER_PROFILE_OPTION = "flBrowserProfile";

/**
 * @param {Record<string, unknown> | undefined} options
 * @returns {{ profile: RunnerBrowserProfile, contextOptions: Record<string, unknown> }}
 */
export function resolveBrowserContextProfile(options) {
  const source = options ?? {};
  const { [RUNNER_BROWSER_PROFILE_OPTION]: profile = PROFILE_FAST_MOCK, ...contextOptions } = source;
  if (profile !== PROFILE_FAST_MOCK && profile !== PROFILE_PRODUCTION) {
    throw new Error(`Неизвестный браузерный профиль: ${profile}`);
  }
  return { profile, contextOptions };
}

/** Файлы, которые пока остаются на глобальном preload (снимает 0011). */
export const LEGACY_GLOBAL_PRELOAD_PATHS = new Set([
  // Пусто: все browser-тесты пока на legacy preload через playwright-test-setup.
  // Новые integration/RUN-04 используют createRunnerBrowserContext без патча chromium.
]);

export function productionInitScript() {
  return () => {
    window.__topologyDebounceMs = 1000;
    delete window.__configAnalysisNoWorker;
  };
}

export function initScriptSourceForProfile(profile) {
  if (profile === PROFILE_FAST_MOCK) return fastAnalysisInitScript;
  if (profile === PROFILE_PRODUCTION) return productionInitScript();
  throw new Error(`Неизвестный браузерный профиль: ${profile}`);
}

/**
 * Патч chromium для legacy test:browser / test:full (прежнее поведение).
 * @param {import('playwright').ChromiumBrowser} chromium
 */
export function applyLegacyPlaywrightPreload(chromium, { timeoutMs = 120_000 } = {}) {
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async (...args) => {
    const browser = await launch(...args);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (options) => {
      const { profile, contextOptions } = resolveBrowserContextProfile(options);
      const context = await newContext(contextOptions);
      await context.addInitScript(initScriptSourceForProfile(profile));
      context.setDefaultTimeout(timeoutMs);
      context.setDefaultNavigationTimeout(timeoutMs);
      return context;
    };
    return browser;
  };
}

/**
 * @param {import('playwright').Browser} browser
 * @param {{ profile: RunnerBrowserProfile, viewport?: object, localStorage?: Record<string, string> }} options
 */
export async function createRunnerBrowserContext(browser, options) {
  const { profile, viewport = { width: 1440, height: 900 }, localStorage = {} } = options;
  const context = await browser.newContext({ viewport });
  await context.addInitScript(initScriptSourceForProfile(profile));
  if (Object.keys(localStorage).length > 0) {
    await context.addInitScript((entries) => {
      for (const [key, value] of Object.entries(entries)) {
        localStorage.setItem(key, value);
      }
    }, localStorage);
  }
  context.setDefaultTimeout(120_000);
  context.setDefaultNavigationTimeout(120_000);
  return context;
}

export function createPlaywrightChromium() {
  return require("playwright").chromium;
}