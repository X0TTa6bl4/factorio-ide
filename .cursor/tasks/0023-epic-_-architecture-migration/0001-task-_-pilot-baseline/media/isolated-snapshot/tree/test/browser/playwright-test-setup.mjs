/** Глобальные дефолты headless Chromium для test:browser и test:full. */

import { createRequire } from "node:module";
import { fastAnalysisInitScript } from "./fast-analysis-hooks.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const TEST_TIMEOUT_MS = 120_000;

const launch = chromium.launch.bind(chromium);
chromium.launch = async (...args) => {
  const browser = await launch(...args);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options) => {
    const context = await newContext(options);
    await context.addInitScript(fastAnalysisInitScript);
    context.setDefaultTimeout(TEST_TIMEOUT_MS);
    context.setDefaultNavigationTimeout(TEST_TIMEOUT_MS);
    return context;
  };
  return browser;
};