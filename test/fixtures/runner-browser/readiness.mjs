/**
 * Помощник готовности RUN-F5/F6 без ожидания planner.current в dev/runner-browser-env.mjs.
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { startServer } from "../../../dev/server.mjs";
import { draftStorageKey } from "../../../src/draft-store.js";
import {
  PROFILE_FAST_MOCK,
  PROFILE_PRODUCTION,
  createPlaywrightChromium,
  createRunnerBrowserContext,
} from "../../../dev/browser-test-profile.mjs";
import { rejectWrongBrowserProfile } from "../../browser/analysis-topology-readiness.mjs";
import { splitAcceptedToken } from "../analysis-worker/harness.mjs";
import {
  assertNoLegacyPlannerReads,
  legacyPlannerGuardInitScript,
  readLegacyPlannerGuard,
  setLegacyPlannerReadGuard,
} from "./planner-control.mjs";
import { acceptedRevisionMatchesDocument } from "./readiness-control.mjs";
import {
  FAST_POLLUTION_STORAGE_KEY,
  STANDARD_CONFIGURE_PATH,
  STANDARD_DEBOUNCE_MS,
} from "./constants.mjs";
import {
  installWorkerTransportGate,
  waitForOutboundKind,
  waitHeldInspectDelivery,
} from "../analysis-worker/transport-gate.mjs";

const OPEN_BUDGET_MS = 30_000;
const RUNNER_DRAFT_WIRE = "red_1";

const minimalDraftScenario = {
  source: "",
  everyTick: true,
  inputChanged: false,
  stateText: "{}",
  timeoutMs: "1000",
};

const minimalDraftScheme = `Constant(
\tenabled: true,
\tred_output: red_1,
\tsignals: [{ signal: Signal.Signals.signal_clock, constant: 1 }]
)`;

const minimalDraftTree = [
  {
    id: "s1",
    type: "section",
    name: "A",
    scheme: minimalDraftScheme,
    scenario: minimalDraftScenario,
  },
];

function minimalDraftLocalStorageBody() {
  return JSON.stringify({
    version: 1,
    revision: 1,
    active: "s1",
    scheme: minimalDraftScheme,
    tree: minimalDraftTree,
    scenario: minimalDraftScenario,
  });
}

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

async function readWorkerTransportObservation(page) {
  return page.evaluate(() => {
    const probe = globalThis.__flWorkerMessageProbe;
    const outbound = probe?.outbound ?? [];
    const inbound = probe?.inbound ?? [];
    return {
      noWorker: window.__configAnalysisNoWorker === true,
      outboundInspect: outbound.filter((row) => row.kind === "inspect-project").length,
      inboundInspect: inbound.filter((row) => row.inspected).length,
    };
  });
}

/** Черновик RUN-F5: Constant с red_1, без стартового Decider(red_input). */
export function isRunnerMinimalDraftScheme(schemeText) {
  if (!schemeText || !schemeText.includes(`red_output: ${RUNNER_DRAFT_WIRE}`)) {
    return false;
  }
  if (schemeText.includes("Decider(") && /red_input:\s*red_1/u.test(schemeText)) {
    return false;
  }
  return true;
}

function acceptedWireMatchesDraft(acceptedRevision, schemeText) {
  if (!acceptedRevision || !isRunnerMinimalDraftScheme(schemeText)) {
    return false;
  }
  const { graphKey, sourceRevision } = splitAcceptedToken(acceptedRevision);
  if (!sourceRevision || !isRunnerMinimalDraftScheme(sourceRevision)) {
    return false;
  }
  if (!sourceRevision.includes(`red_output: ${RUNNER_DRAFT_WIRE}`)) {
    return false;
  }
  return graphKey.includes(RUNNER_DRAFT_WIRE) || graphKey.includes("red:red_1");
}

/**
 * Предикат того же ожидания RUN-F5/F6: мост, isReady, нет pending, ревизия текущего входа.
 * Кнопку #step не требует. Сериализуется в Playwright waitForFunction.
 * @param {boolean} requireEnabledStep
 */
function pageRunnerBridgeReady(requireEnabledStep) {
  if (requireEnabledStep === true && document.querySelector("#step")?.disabled !== false) {
    return false;
  }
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
}

/** T05b: тот же критерий моста при нативно выключенной #step (playback/settling). */
function pageRunnerBridgeReadyWhenStepDisabled() {
  if (document.querySelector("#step")?.disabled !== true) {
    return false;
  }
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
}

/**
 * @param {import('playwright').Page} page
 * @param {{ touchLegacyPlanner?: boolean }} [options]
 */
export async function readRunnerReadinessProbe(page, { touchLegacyPlanner = true } = {}) {
  return page.evaluate((readPlanner) => {
    const bridge = window.__analysisEditorBridge;
    const metrics = document.__flProjectAnalysisMetrics;
    const revision = Number(document.querySelector("#editor-status")?.dataset.revision ?? 0);
    const guard = globalThis.__flRunnerPlannerReadGuard;
    let plannerCurrent = null;
    if (readPlanner && !guard?.enabled) {
      plannerCurrent = document.__topologyPlanner?.current ?? null;
    }
    const acceptedRevision = bridge?.readAcceptedRevision?.() ?? null;
    const sourceText = document.querySelector("#document")?.value ?? "";
    const escaped = sourceText ? JSON.stringify(sourceText).slice(1, -1) : "";
    const currentInputMatchesAccepted = Boolean(
      acceptedRevision
      && sourceText
      && (acceptedRevision.includes(sourceText) || (escaped && acceptedRevision.includes(escaped))),
    );
    const wireMatch = sourceText.match(/red_output:\s*(red_\d+)/u);
    const step = document.querySelector("#step");
    return {
      stepDisabled: step?.disabled ?? null,
      stepDisabledNative: step != null && Object.getOwnPropertyDescriptor(step, "disabled") == null,
      metricsPending: metrics?.pendingTopology?.() ?? null,
      bridgeInstalled: Boolean(bridge),
      bridgeReady: bridge?.isReady?.() ?? null,
      acceptedRevision,
      currentInputMatchesAccepted,
      documentRedWire: wireMatch ? wireMatch[1] : null,
      sourceHead: sourceText.slice(0, 160),
      editorRevision: revision,
      networkBlocks: document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length,
      plannerCurrent,
      configAnalysisNoWorker: window.__configAnalysisNoWorker === true,
      topologyDebounceMs:
        typeof window.__topologyDebounceMs === "number" ? window.__topologyDebounceMs : 1000,
      workerCreated: false,
    };
  }, touchLegacyPlanner);
}

async function readTopologyPublicationProof(page) {
  const probe = await readRunnerReadinessProbe(page, { touchLegacyPlanner: false });
  const worker = await readWorkerTransportObservation(page);
  const schemeText = await page.locator("#document").inputValue();
  const journalLen = await page.evaluate(
    () => window.__analysisEditorBridge?.readJournal?.()?.requests?.length ?? 0,
  );
  const acceptedMatchesDraft = acceptedWireMatchesDraft(probe.acceptedRevision, schemeText)
    && acceptedRevisionMatchesDocument(probe.acceptedRevision, schemeText);
  return {
    ...probe,
    draftWire: RUNNER_DRAFT_WIRE,
    schemeIsMinimalDraft: isRunnerMinimalDraftScheme(schemeText),
    schemeHasDraftWire: schemeText.includes(`red_output: ${RUNNER_DRAFT_WIRE}`),
    acceptedMatchesDraft,
    analysisMessageReceived: journalLen > 0 && acceptedMatchesDraft,
    workerCreated: worker.outboundInspect > 0 && worker.inboundInspect > 0,
    workerObserved: worker,
  };
}

async function runGuardedBridgeWait(page, {
  timeoutMs = OPEN_BUDGET_MS,
  requireEnabledStep = false,
  controlPlannerRead = false,
} = {}) {
  await rejectWrongBrowserProfile(page);
  await setLegacyPlannerReadGuard(page, true);
  let waitError = null;
  try {
    if (controlPlannerRead) {
      await page.evaluate(() => {
        void document.__topologyPlanner.current;
      });
    }
    try {
      await page.waitForFunction(pageRunnerBridgeReady, requireEnabledStep === true, {
        timeout: timeoutMs,
      });
    } catch (error) {
      waitError = error;
    }
  } finally {
    await setLegacyPlannerReadGuard(page, false);
  }
  if (waitError) {
    const probe = await readRunnerReadinessProbe(page, { touchLegacyPlanner: false });
    const message = waitError instanceof Error ? waitError.message : String(waitError);
    throw new Error(`${message} probe=${JSON.stringify({
      stepDisabled: probe.stepDisabled,
      metricsPending: probe.metricsPending,
      bridgeInstalled: probe.bridgeInstalled,
      bridgeReady: probe.bridgeReady,
      currentInputMatchesAccepted: probe.currentInputMatchesAccepted,
      acceptedRevision: probe.acceptedRevision,
      sourceHead: probe.sourceHead,
    })}`);
  }
  await assertNoLegacyPlannerReads(page);
}

/**
 * Ожидание готовности configure через мост; legacy planner читать нельзя.
 * @param {import('playwright').Page} page
 * @param {{ timeoutMs?: number, requireEnabledStep?: boolean, controlPlannerRead?: boolean }} [options]
 */
export async function waitRunnerBridgeReady(page, options = {}) {
  await runGuardedBridgeWait(page, options);
  return readTopologyPublicationProof(page);
}

async function openRunnerMinimalDraftPage(context, origin, standardPath) {
  const page = await context.newPage();
  const draftKey = draftStorageKey(standardPath);
  await page.addInitScript(
    ({ key, body }) => {
      localStorage.setItem(key, body);
    },
    { key: draftKey, body: minimalDraftLocalStorageBody() },
  );
  await page.goto(`${origin}${standardPath}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelector("#step") != null);
  const openedScheme = await page.locator("#document").inputValue();
  if (!isRunnerMinimalDraftScheme(openedScheme)) {
    throw new Error(
      `ожидался черновик RUN-F5, открыто: ${JSON.stringify({ head: openedScheme.slice(0, 240) })}`,
    );
  }
  return page;
}

/**
 * Живой T05b: запуск playback до/вокруг готовности моста, без подмены #step.
 * @param {import('playwright').Page} page
 */
export async function captureLiveStepDisabledReady(page) {
  await rejectWrongBrowserProfile(page);
  await page.waitForFunction(
    () => {
      const play = document.querySelector("#play");
      return play != null && play.disabled === false;
    },
    undefined,
    { timeout: OPEN_BUDGET_MS },
  );
  await page.click("#play");
  await setLegacyPlannerReadGuard(page, true);
  let waitError = null;
  try {
    await page.waitForFunction(pageRunnerBridgeReadyWhenStepDisabled, undefined, {
      timeout: OPEN_BUDGET_MS,
    });
  } catch (error) {
    waitError = error;
  } finally {
    await setLegacyPlannerReadGuard(page, false);
  }
  if (waitError) {
    const probe = await readRunnerReadinessProbe(page, { touchLegacyPlanner: false });
    const toolbarPlayback = await page.evaluate(
      () => document.querySelector("#toolbar")?.dataset.playback ?? null,
    );
    const message = waitError instanceof Error ? waitError.message : String(waitError);
    throw new Error(`${message} T05b probe=${JSON.stringify({
      stepDisabled: probe.stepDisabled,
      metricsPending: probe.metricsPending,
      bridgeReady: probe.bridgeReady,
      currentInputMatchesAccepted: probe.currentInputMatchesAccepted,
      playback: toolbarPlayback,
    })}`);
  }
  await assertNoLegacyPlannerReads(page);
  return readTopologyPublicationProof(page);
}

/**
 * @param {import('playwright').Page} page
 * @param {number} [timeoutMs]
 * @param {{ requireEnabledStep?: boolean, controlPlannerRead?: boolean }} [options]
 */
export async function attemptRunnerBridgeReady(page, timeoutMs = OPEN_BUDGET_MS, options = {}) {
  try {
    const snap = await waitRunnerBridgeReady(page, { ...options, timeoutMs });
    return { ok: true, ...snap };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      probe: await readRunnerReadinessProbe(page),
    };
  }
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

async function createProductionContext(browser, { localStorage = {} } = {}) {
  const context = await createRunnerBrowserContext(browser, {
    profile: PROFILE_PRODUCTION,
    localStorage,
  });
  await context.addInitScript(legacyPlannerGuardInitScript);
  await installWorkerTransportGate(context);
  activeResources.contexts.add(context);
  return context;
}

/**
 * @param {{ artifactDir: string, standardPath?: string, fastStorageKey?: string }} options
 */
export async function runRunnerBridgeIsolationSuite(options) {
  const {
    artifactDir,
    standardPath = STANDARD_CONFIGURE_PATH,
    fastStorageKey = FAST_POLLUTION_STORAGE_KEY,
  } = options;

  await disposeTrackedResources();
  try {
  const { origin, port } = await startTrackedServer();
  const browser = await launchTrackedBrowser();

  const firstContext = await createRunnerBrowserContext(browser, {
    profile: PROFILE_FAST_MOCK,
    localStorage: { [fastStorageKey]: "polluted" },
  });
  await installWorkerTransportGate(firstContext);
  activeResources.contexts.add(firstContext);
  const firstPage = await firstContext.newPage();
  await firstPage.goto(`${origin}/dev/smoke/`, { waitUntil: "domcontentloaded" });
  const firstFlags = await readFastFlags(firstPage);
  const firstWorker = await readWorkerTransportObservation(firstPage);
  writeArtifactMarker(artifactDir, "first-fast");
  await firstContext.close();
  activeResources.contexts.delete(firstContext);

  const secondContext = await createProductionContext(browser);
  const configureResponse = await fetch(`${origin}${standardPath}`, { method: "HEAD" });
  const secondPage = await openRunnerMinimalDraftPage(secondContext, origin, standardPath);
  const earlyProbe = await readRunnerReadinessProbe(secondPage);
  const secondSignals = await waitRunnerBridgeReady(secondPage);
  const t05bPage = await openRunnerMinimalDraftPage(secondContext, origin, standardPath);
  const liveStepDisabledReady = await captureLiveStepDisabledReady(t05bPage);
  const plannerGuard = await readLegacyPlannerGuard(secondPage);
  const enabledStepAttempt = await attemptRunnerBridgeReady(t05bPage, DENY_PROBE_MS, {
    requireEnabledStep: true,
  });
  let plannerControl = { refused: false, reads: [], error: null };
  try {
    await waitRunnerBridgeReady(secondPage, { controlPlannerRead: true });
  } catch (error) {
    plannerControl.error = error instanceof Error ? error.message : String(error);
    plannerControl.refused = plannerControl.error.includes("запрещено чтение legacy planner");
  }
  plannerControl.reads = (await readLegacyPlannerGuard(secondPage)).reads;
  const foreignStorageKey = await secondPage.evaluate(
    (key) => (localStorage.getItem(key) ? key : null),
    fastStorageKey,
  );

  const standardHead = await fetch(`${origin}${standardPath}`, { method: "HEAD" });

  return {
    profiles: {
      first: PROFILE_FAST_MOCK,
      second: PROFILE_PRODUCTION,
    },
    first: {
      fastMode: firstFlags.configAnalysisNoWorker && firstFlags.topologyDebounceMs === 0,
      storageKey: fastStorageKey,
      workerRequired: !(firstWorker.noWorker && firstWorker.outboundInspect === 0),
      workerCreated: firstWorker.outboundInspect > 0,
      workerObserved: firstWorker,
    },
    earlyOpen: earlyProbe,
    liveStepDisabledReady,
    enabledStepRefused: enabledStepAttempt.ok === false,
    plannerControl,
    second: {
      foreignStorageKey,
      topologyDebounceMs: secondSignals.topologyDebounceMs,
      configAnalysisNoWorker: secondSignals.configAnalysisNoWorker,
      workerCreated: secondSignals.workerCreated,
      workerObserved: secondSignals.workerObserved,
      schemeIsMinimalDraft: secondSignals.schemeIsMinimalDraft,
      schemeHasDraftWire: secondSignals.schemeHasDraftWire,
      acceptedMatchesDraft: secondSignals.acceptedMatchesDraft,
      analysisMessageReceived: secondSignals.analysisMessageReceived,
      bridgeReady: secondSignals.bridgeReady,
      bridgeInstalled: secondSignals.bridgeInstalled,
      metricsPending: secondSignals.metricsPending,
      acceptedRevision: secondSignals.acceptedRevision,
      editorRevision: secondSignals.editorRevision,
      stepDisabled: secondSignals.stepDisabled,
      stepDisabledNative: secondSignals.stepDisabledNative,
      currentInputMatchesAccepted: secondSignals.currentInputMatchesAccepted,
      plannerReadsDuringWait: plannerGuard.reads,
    },
    standardUrl: {
      path: standardPath,
      ok: Boolean(configureResponse?.ok && standardHead.ok),
    },
    dynamicPort: port,
    dispose: { leakedServers: 0, openContexts: 0 },
  };
  } finally {
    await disposeTrackedResources();
  }
}

/**
 * @param {{ artifactDirFirst: string, artifactDirSecond: string, fastStorageKey?: string }} options
 */
export async function runRunnerReadinessAbortSuite(options) {
  const {
    artifactDirFirst,
    artifactDirSecond,
    fastStorageKey = FAST_POLLUTION_STORAGE_KEY,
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
    throw new Error("Симулированное прерывание RUN-F6");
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
    const { origin, port } = await startTrackedServer();
    const browser = await launchTrackedBrowser();
    const context = await createProductionContext(browser);
    activeResources.contexts.add(context);
    const page = await context.newPage();
    await page.goto(`${origin}/dev/smoke/`, { waitUntil: "domcontentloaded" });
    secondSession = await page.evaluate(
      ({ pollutionKey, recoveryPort }) => ({
        storageKeys: Object.keys(localStorage),
        foreignStorageKey: localStorage.getItem(pollutionKey) ? pollutionKey : null,
        port: recoveryPort,
      }),
      { pollutionKey: fastStorageKey, recoveryPort: port },
    );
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

const DENY_PROBE_MS = 2_500;

export async function probeRunnerBridgeReadyDenied(page, timeoutMs = DENY_PROBE_MS) {
  const attempt = await attemptRunnerBridgeReady(page, timeoutMs);
  return {
    denied: attempt.ok === false,
    probe: attempt.ok ? attempt : attempt.probe,
  };
}

/**
 * Открывает configure, удерживает свежий inspect, отклоняет stale replay, затем release B.
 */
/** Живой отказ: после инициализации configure старая панель без моста. */
export async function runRunnerNoBridgeLiveDeny() {
  await disposeTrackedResources();
  try {
    const { origin, port } = await startTrackedServer();
    const browser = await launchTrackedBrowser();
    const context = await createProductionContext(browser);
    const page = await context.newPage();
    const draftKey = draftStorageKey(STANDARD_CONFIGURE_PATH);
    await page.addInitScript(
      ({ key, body }) => {
        localStorage.setItem(key, body);
      },
      { key: draftKey, body: minimalDraftLocalStorageBody() },
    );
    await page.goto(`${origin}${STANDARD_CONFIGURE_PATH}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      () =>
        document.querySelector("#step")?.disabled === false
        && document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length > 0,
      undefined,
      { timeout: OPEN_BUDGET_MS },
    );
    await page.evaluate(() => {
      delete window.__analysisEditorBridge;
    });
    const misleading = await readRunnerReadinessProbe(page);
    const deny = await attemptRunnerBridgeReady(page, DENY_PROBE_MS);

    const recoveryPage = await context.newPage();
    await recoveryPage.addInitScript(
      ({ key, body }) => {
        localStorage.setItem(key, body);
      },
      { key: draftKey, body: minimalDraftLocalStorageBody() },
    );
    await recoveryPage.goto(`${origin}${STANDARD_CONFIGURE_PATH}`, { waitUntil: "domcontentloaded" });
    const fresh = await waitRunnerBridgeReady(recoveryPage);

    return {
      port,
      misleading,
      noBridgeDenied: deny.ok === false,
      freshReady: fresh.bridgeReady === true && fresh.acceptedMatchesDraft === true,
      fresh,
    };
  } finally {
    await disposeTrackedResources();
  }
}

export async function runRunnerHeldThenFreshSuite() {
  await disposeTrackedResources();
  try {
  const { origin, port } = await startTrackedServer();
  const browser = await launchTrackedBrowser();
  const context = await createProductionContext(browser);
  const page = await context.newPage();
  const draftKey = draftStorageKey(STANDARD_CONFIGURE_PATH);
  await page.addInitScript(
    ({ key, body }) => {
      localStorage.setItem(key, body);
    },
    { key: draftKey, body: minimalDraftLocalStorageBody() },
  );
  await page.goto(`${origin}${STANDARD_CONFIGURE_PATH}`, { waitUntil: "domcontentloaded" });
  await waitRunnerBridgeReady(page);
  const baseline = await readRunnerReadinessProbe(page);
  const baselineSource = await page.locator("#document").inputValue();

  // Чужая ревизия при settled: текст входа сменён, анализ не запускаем, pending остаётся false.
  await page.locator("#document").evaluate((area) => {
    area.value = area.value.replace(/red_output:\s*red_\d+/u, "red_output: red_9");
  });
  const foreignDeny = await probeRunnerBridgeReadyDenied(page);
  const foreignSnap = await readRunnerReadinessProbe(page);
  await page.locator("#document").evaluate((area, original) => {
    area.value = original;
  }, baselineSource);

  await page.evaluate(() => globalThis.__flWorkerTransportGate?.setHoldInspectProject(true));
  const editAt = Date.now();
  await page.locator("#document").evaluate((area) => {
    area.value = area.value.replace(/red_output:\s*red_\d+/u, "red_output: red_9");
    area.focus();
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  });
  await waitForOutboundKind(page, "inspect-project", { sinceMs: editAt, timeoutMs: 35_000 });
  await waitHeldInspectDelivery(page, { minCount: 1, timeoutMs: 15_000 });
  const pendingDeny = await probeRunnerBridgeReadyDenied(page);
  const pendingSnap = pendingDeny.probe;
  const replay = await page.evaluate(
    () => globalThis.__flWorkerTransportGate?.replayLastInspectResult?.() ?? { ok: false },
  );
  const staleDeny = await probeRunnerBridgeReadyDenied(page);

  await page.evaluate(() => {
    globalThis.__flWorkerTransportGate?.setHoldInspectProject(false);
    return globalThis.__flWorkerTransportGate?.releaseHeld();
  });
  const prevAccepted = pendingSnap.acceptedRevision ?? baseline.acceptedRevision ?? "";
  await page.waitForFunction(
    (prev) => {
      const bridge = window.__analysisEditorBridge;
      const accepted = bridge?.readAcceptedRevision?.() ?? null;
      return bridge?.isReady?.() === true && accepted && accepted !== prev;
    },
    prevAccepted,
    { timeout: OPEN_BUDGET_MS },
  );
  const fresh = await waitRunnerBridgeReady(page);
  return {
    port,
    baseline,
    foreignSnap,
    foreignDenied: foreignDeny.denied,
    pendingSnap,
    pendingDenied: pendingDeny.denied,
    staleDenied: staleDeny.denied,
    replayRefused: replay.refused === true,
    fresh,
  };
  } finally {
    await disposeTrackedResources();
  }
}

export { disposeTrackedResources as disposeRunnerReadinessResources };