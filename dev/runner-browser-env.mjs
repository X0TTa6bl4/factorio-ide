/**
 * Изолированные браузерные профили раннера (0023/0002/0300).
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { startServer } from "./server.mjs";
import { draftStorageKey } from "../src/draft-store.js";
import {
  PROFILE_FAST_MOCK,
  PROFILE_PRODUCTION,
  createPlaywrightChromium,
  createRunnerBrowserContext,
} from "./browser-test-profile.mjs";

const minimalDraft = {
  format: "f-logic-draft",
  version: 1,
  active: "s1",
  scheme: `Constant(
\tenabled: true,
\tred_output: red_1,
\tsignals: [{ signal: Signal.Signals.signal_clock, constant: 1 }]
)`,
  tree: [
    {
      id: "s1",
      type: "section",
      name: "A",
      scheme: `Constant(
\tenabled: true,
\tred_output: red_1,
\tsignals: [{ signal: Signal.Signals.signal_clock, constant: 1 }]
)`,
      children: [],
    },
  ],
};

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

async function readFastFlags(page) {
  return page.evaluate(() => ({
    configAnalysisNoWorker: window.__configAnalysisNoWorker === true,
    topologyDebounceMs:
      typeof window.__topologyDebounceMs === "number" ? window.__topologyDebounceMs : 1000,
  }));
}

async function readProductionSignals(page) {
  return page.evaluate(async () => {
    const flags = {
      configAnalysisNoWorker: window.__configAnalysisNoWorker === true,
      topologyDebounceMs:
        typeof window.__topologyDebounceMs === "number" ? window.__topologyDebounceMs : 1000,
      workerCreated:
        document.__configAnalysis?.active === true && window.__configAnalysisNoWorker !== true,
    };
    let analysisMessageReceived = false;
    const host = document.__configAnalysis;
    if (host?.active) {
      const revision = Number(document.querySelector("#editor-status")?.dataset.revision ?? 0);
      try {
        const outcome = await host.inspectProject({ revision });
        analysisMessageReceived = outcome != null && typeof outcome.revision === "number";
      } catch {
        analysisMessageReceived = false;
      }
    }
    return { ...flags, analysisMessageReceived };
  });
}

/** Бюджет открытия configure с Worker и debounce 1000 (0401 §1). */
const CONFIGURE_OPEN_BUDGET_MS = 30_000;

async function waitForConfigureReady(page) {
  await page.waitForFunction(
    () => {
      const pending = document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? true;
      if (pending !== false) return false;
      const bridge = window.__analysisEditorBridge;
      if (!bridge || bridge.isReady?.() !== true) return false;
      const accepted = bridge.readAcceptedRevision?.() ?? "";
      const source = document.querySelector("#document")?.value ?? "";
      if (!accepted || !source) return false;
      if (accepted.includes(source)) return true;
      const escaped = JSON.stringify(source).slice(1, -1);
      return Boolean(escaped) && accepted.includes(escaped);
    },
    null,
    { timeout: CONFIGURE_OPEN_BUDGET_MS },
  );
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
    standardPath = "/factorio-ide/pages/configure/",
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
  const firstFlags = await readFastFlags(firstPage);
  writeArtifactMarker(artifactDir, "first");
  await firstContext.close();
  activeResources.contexts.delete(firstContext);

  const secondContext = await createRunnerBrowserContext(browser, {
    profile: PROFILE_PRODUCTION,
  });
  activeResources.contexts.add(secondContext);
  const secondPage = await secondContext.newPage();
  const draftKey = draftStorageKey("/factorio-ide/pages/configure/");
  await secondPage.addInitScript(
    ({ key, body }) => {
      localStorage.setItem(key, body);
    },
    { key: draftKey, body: JSON.stringify(minimalDraft) },
  );
  const configureResponse = await secondPage.goto(`${origin}${standardPath}`, {
    waitUntil: "domcontentloaded",
  });
  await waitForConfigureReady(secondPage);
  const secondSignals = await readProductionSignals(secondPage);
  const foreignStorageKey = await secondPage.evaluate(
    (key) => (localStorage.getItem(key) ? key : null),
    fastStorageKey,
  );

  const standardHead = await fetch(`${origin}${standardPath}`, { method: "HEAD" });

  await disposeTrackedResources();

  return {
    first: {
      fastMode: firstFlags.configAnalysisNoWorker && firstFlags.topologyDebounceMs === 0,
      storageKey: fastStorageKey,
    },
    second: {
      foreignStorageKey,
      topologyDebounceMs: secondSignals.topologyDebounceMs,
      configAnalysisNoWorker: secondSignals.configAnalysisNoWorker,
      workerCreated: secondSignals.workerCreated,
      analysisMessageReceived: secondSignals.analysisMessageReceived,
    },
    standardUrl: {
      path: standardPath,
      ok: Boolean(configureResponse?.ok() && standardHead.ok),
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