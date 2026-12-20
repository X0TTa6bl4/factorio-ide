#!/usr/bin/env node
/** Chromium / CPU / Docker для манифеста (запускать в f-logic-dev). */

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

function sh(cmd, args = []) {
  return execFileSync(cmd, args, { encoding: "utf8" }).trim();
}

const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 768, height: 1024 } });
const page = await context.newPage();
const ua = await page.evaluate(() => navigator.userAgent);
await browser.close();

const payload = {
  capturedAt: new Date().toISOString(),
  docker: {
    ncpu: Number(sh("nproc")),
    cgroupCpus: sh("sh", ["-c", "grep -c ^processor /proc/cpuinfo || nproc"]),
  },
  chromium: {
    playwrightPackage: require("playwright/package.json").version,
    userAgentHeadless: ua,
    headlessChromeMajor: ua.match(/Chrome\/(\d+)/)?.[1] ?? null,
  },
  playwrightDefaults: {
    preloadContextViewport: { width: 768, height: 1024 },
    note: "playwright-test-setup.mjs не переопределяет viewport; тесты задают свой в newContext()",
    baselinePerformanceViewports: [390, 1440],
  },
  node: process.version,
};

writeFileSync(path.join(here, "runtime-environment.json"), `${JSON.stringify(payload, null, 2)}\n`);
console.log(JSON.stringify(payload, null, 2));