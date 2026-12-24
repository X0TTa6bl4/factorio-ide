/**
 * Изолированные браузерные профили раннера (0023/0002/0300).
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { startServer } from "./server.mjs";
import {
  PROFILE_FAST_MOCK,
  PROFILE_PRODUCTION,
  createPlaywrightChromium,
  createRunnerBrowserContext,
} from "./browser-test-profile.mjs";

const activeResources = {
  servers: new Set(),
  browsers: new Set(),
  contexts: new Set(),
  timers: new Set(),
};

async function disposeTrackedResources() {
  for (const context of [...activeResources.contexts]) {
    try {
      await context.close();
    } catch {
      /* already closed */
    }
    activeResources.contexts.delete(context);
  }
  for (const browser of [...activeResources.browsers]) {
    try {
      await browser.close();
    } catch {
      /* already closed */
    }
    activeResources.browsers.delete(browser);
  }
  await Promise.all(
    [...activeResources.servers].map(
      (server) =>
        new Promise((resolve) => {
          server.close(() => resolve());
        }),
    ),
  );
  activeResources.servers.clear();
  for (const timer of activeResources.timers) {
    clearTimeout(timer);
  }
  activeResources.timers.clear();
}

function writeArtifactMarker(artifactDir, label) {
  const markerPath = path.join(artifactDir, `${label}-marker.json`);
  const payload = { label, at: new Date().toISOString(), nonce: Math.random().toString(36).slice(2) };
  writeFileSync(markerPath, JSON.stringify(payload));
  return createHash("sha256").update(readFileSync(markerPath)).digest("hex");
}

async function readProfile(page) {
  return page.evaluate(() => window.__flRunnerProfile ?? null);
}

async function startTrackedServer() {
  const server = await startServer({ host: "127.0.0.1", port: 0 });
  activeResources.servers.add(server);
  const port = server.address().port;
  return { server, origin: `http://127.0.0.1:${port}`, port };
}

async function launchTrackedBrowser() {
  const chromium = createPlaywrightChromium();
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  activeResources.browsers.add(browser);
  return browser;
}

/**
 * @param {{ artifactDir: string, standardPath?: string, fastStorageKey?: string }} options
 */
export async function runBrowserIsolationSuite(options) {
  const {
    artifactDir,
    standardPath = "/ui/",
    fastStorageKey = "f-logic.test.runner-browser.fast-pollution",
  } = options;

  await disposeTrackedResources();
  const { origin, port } = await startTrackedServer();
  const browser = await launchTrackedBrowser();

  const firstContext = await createRunnerBrowserContext(browser, {
    profile: PROFILE_FAST_MOCK,
    localStorage: { [fastStorageKey]: "polluted" },
  });
  activeResources.contexts.add(firstContext);
  const firstPage = await firstContext.newPage();
  await firstPage.goto(`${origin}/dev/smoke/`, { waitUntil: "domcontentloaded" });
  const firstProfile = await readProfile(firstPage);
  writeArtifactMarker(artifactDir, "first");
  await firstContext.close();
  activeResources.contexts.delete(firstContext);

  const secondContext = await createRunnerBrowserContext(browser, {
    profile: PROFILE_PRODUCTION,
  });
  activeResources.contexts.add(secondContext);
  const secondPage = await secondContext.newPage();
  const standardResponse = await secondPage.goto(`${origin}${standardPath}`, {
    waitUntil: "domcontentloaded",
  });
  await secondPage.waitForFunction(() => document.documentElement.dataset.uiReady === "true");
  const secondProfile = await readProfile(secondPage);
  const foreignStorageKey = await secondPage.evaluate(
    (key) => (localStorage.getItem(key) ? key : null),
    fastStorageKey,
  );

  const standardHead = await fetch(`${origin}${standardPath}`, { method: "HEAD" });

  await disposeTrackedResources();

  return {
    first: {
      fastMode: firstProfile === "fast-mock",
      storageKey: fastStorageKey,
    },
    second: {
      foreignStorageKey,
      productionMode: secondProfile === "production",
    },
    standardUrl: {
      path: standardPath,
      ok: Boolean(standardResponse?.ok() && standardHead.ok),
    },
    dynamicPort: port,
  };
}

/**
 * @param {{ artifactDirFirst: string, artifactDirSecond: string, fastStorageKey?: string }} options
 */
export async function runBrowserAbortIsolationSuite(options) {
  const {
    artifactDirFirst,
    artifactDirSecond,
    fastStorageKey = "f-logic.test.runner-browser.fast-pollution",
  } = options;

  await disposeTrackedResources();
  let firstFingerprint = null;

  try {
    const { origin } = await startTrackedServer();
    const browser = await launchTrackedBrowser();
    const context = await createRunnerBrowserContext(browser, {
      profile: PROFILE_FAST_MOCK,
      localStorage: { [fastStorageKey]: "polluted" },
    });
    activeResources.contexts.add(context);
    const page = await context.newPage();
    await page.goto(`${origin}/dev/smoke/`, { waitUntil: "domcontentloaded" });
    firstFingerprint = writeArtifactMarker(artifactDirFirst, "aborted");
    throw new Error("Симулированное прерывание RUN-04.02");
  } catch {
    /* abort */
  } finally {
    await disposeTrackedResources();
  }

  const afterAbort = {
    leakedServers: activeResources.servers.size,
    openContexts: activeResources.contexts.size,
    pendingTimers: activeResources.timers.size,
  };

  const secondFingerprint = writeArtifactMarker(artifactDirSecond, "recovery");

  let secondSession = { storageKeys: [], foreignStorageKey: null };
  try {
    const { origin } = await startTrackedServer();
    const browser = await launchTrackedBrowser();
    const context = await createRunnerBrowserContext(browser, { profile: PROFILE_PRODUCTION });
    activeResources.contexts.add(context);
    const page = await context.newPage();
    await page.goto(`${origin}/dev/smoke/`, { waitUntil: "domcontentloaded" });
    secondSession = await page.evaluate((pollutionKey) => ({
      storageKeys: Object.keys(localStorage),
      foreignStorageKey: localStorage.getItem(pollutionKey) ? pollutionKey : null,
    }), fastStorageKey);
  } finally {
    await disposeTrackedResources();
  }

  return {
    afterAbort,
    secondSession,
    artifactsDisjoint: firstFingerprint !== secondFingerprint,
    firstArtifactFingerprint: firstFingerprint,
    secondArtifactFingerprint: secondFingerprint,
  };
}