#!/usr/bin/env node
/** BASE-02: протокол UI (390/1440, тик, порт, 1000 ключей сетей, ten-by-ten одной сети). */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { startServer } from "../../../../../dev/server.mjs";
import { draftStorageKey } from "../../../../../src/draft-store.js";
import { median, p95 } from "../../../../../test/browser/performance/editor-timing/stats.mjs";
import {
  NETWORK_BLOCK_SELECTOR,
  domProbeScript,
  topologyFingerprintScript,
  topologyNetworkNamesScript,
  wireLinkCountScript,
} from "./baseline-protocol-dom.mjs";
import {
  validateScaleJournal,
  validatePortJournal,
  validateSpaceJournal,
  validateTenByTenJournal,
  topologyStructuralDigest,
  creditSampleFromMeasurement,
} from "./baseline-protocol-validation.mjs";
import {
  SCALE_STEP_SCENARIO,
  INVALID_TWO_CHANNEL_SCENARIO,
  schemeTwoNetworksDualEvent,
  SCALE_STEP_TARGET_CHANNEL,
  SCALE_STEP_TARGET_CHANNEL_DOM,
  SCALE_STEP_TARGET_NETWORK,
  configureDraft,
  expectedNetworkKeyCount,
  schemeDistinctNetworkKeysWithEvent,
  schemeOneNetworkTenByTen,
  schemePortChangeBase,
} from "./baseline-protocol-fixtures.mjs";
import {
  installInspectProjectCapture,
  pollPublicationTimings,
  readWorkerProfile,
  collectRailPortEditEvidence,
} from "./baseline-rail-worker-evidence.mjs";

const CONTROL = process.env.BASELINE_CONTROL_MODE === "1";
const REPS = Number(process.env.BASELINE_UI_REPS ?? (CONTROL ? 1 : 30));
const WARMUP = Number(process.env.BASELINE_UI_WARMUP ?? (CONTROL ? 1 : 3));
const PORT_REPS = Number(process.env.BASELINE_PORT_DEBOUNCE_REPS ?? (CONTROL ? 1 : 30));
const PORT_WARMUP = Number(process.env.BASELINE_PORT_WARMUP ?? (CONTROL ? 0 : 3));
const here = path.dirname(fileURLToPath(import.meta.url));
const RAIL = path.resolve(here, "../../../../../data/examples/rail-stations-dispatcher.f-logic-draft.json");
const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

function summarizeCredit(values, { warmupExcluded = true, excludedAttempts = [] } = {}) {
  const excluded = [...excludedAttempts];
  if (!values.length) {
    return {
      n: 0,
      median: null,
      p95: null,
      max: null,
      min: null,
      spread: null,
      values: [],
      warmupExcluded,
      excludedAttempts: excluded,
      excludedCount: excluded.length,
    };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  return {
    n: values.length,
    median: median(values),
    p95: p95(values),
    max,
    min,
    spread: max - min,
    values: [...values],
    warmupExcluded,
    excludedAttempts: excluded,
    excludedCount: excluded.length,
  };
}

function protocolScriptAttestation() {
  const selfPath = path.join(here, "baseline-performance-protocol.mjs");
  const buf = readFileSync(selfPath);
  return {
    protocolScriptPath: "baseline-performance-protocol.mjs",
    protocolScriptSha256: createHash("sha256").update(buf).digest("hex"),
    protocolScriptBytes: buf.length,
  };
}

function captureDockerPs() {
  const artifact = path.join(here, "docker-ps-control-tests.txt");
  if (process.env.SKIP_DOCKER_PS === "1" || process.env.F_LOGIC_IN_DOCKER === "1") {
    if (existsSync(artifact)) {
      return { capturedAt: new Date().toISOString(), source: "host-artifact", text: readFileSync(artifact, "utf8") };
    }
    return { capturedAt: new Date().toISOString(), source: "skipped", note: "docker ps пишется с хоста вне контейнера f-logic-dev" };
  }
  try {
    return {
      capturedAt: new Date().toISOString(),
      source: "host-exec",
      text: execFileSync("docker", ["ps", "--no-trunc"], { encoding: "utf8" }),
    };
  } catch (error) {
    if (existsSync(artifact)) {
      return { capturedAt: new Date().toISOString(), source: "host-artifact-fallback", text: readFileSync(artifact, "utf8") };
    }
    return { capturedAt: new Date().toISOString(), error: String(error) };
  }
}

async function showSignals(page) {
  const narrow = await page.evaluate(() => window.matchMedia("(max-width: 900px)").matches);
  if (narrow) await page.locator("[data-work-view='networks']").click();
  await page.locator("#live-signals").waitFor({ state: "attached" });
  await page.evaluate(() => {
    for (const node of document.querySelectorAll(".fl-network-panel__group")) {
      if (node instanceof HTMLDetailsElement) node.open = true;
    }
  });
}

async function waitForTopologyQuiet(page, timeoutMs = 300_000) {
  await page.waitForFunction(() => {
    const pending = document.__topologyPlanner?.pendingRevision?.() ?? "";
    const kind = document.querySelector("#editor-status")?.dataset.kind;
    return pending === "" && kind === "ok";
  }, null, { timeout: timeoutMs });
}

async function waitForEditorReady(page, { minUniqueNetworks = 1, networkName = null } = {}) {
  const loadTimeout = minUniqueNetworks >= 500 ? 600_000 : 300_000;
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен", { timeout: loadTimeout });
  await page.waitForFunction(() => document.querySelector("#editor-status")?.dataset.kind === "ok", { timeout: loadTimeout });
  await page.waitForFunction(
    ({ selector, min, name }) => {
      const domKeys = [...new Set(
        [...document.querySelectorAll(selector)].map((n) => n.getAttribute("data-network")).filter(Boolean),
      )];
      if (name) return domKeys.includes(name);
      return domKeys.length >= min;
    },
    { selector: NETWORK_BLOCK_SELECTOR, min: minUniqueNetworks, name: networkName },
    { timeout: loadTimeout },
  );
  await waitForTopologyQuiet(page, loadTimeout);
}

async function advanceTick(page) {
  const tickBefore = await page.locator("#tick-value").textContent();
  await page.locator("#step").click();
  await page.waitForFunction((prev) => {
    const tick = document.querySelector("#tick-value")?.textContent ?? "";
    return tick !== prev && tick !== "";
  }, tickBefore, { timeout: 60_000 });
  return tickBefore;
}

async function runProductionPage(browser, origin, width, draftBody) {
  const key = draftStorageKey("/factorio-ide/pages/configure/");
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript(({ k, b }) => localStorage.setItem(k, b), { k: key, b: draftBody });
  await page.goto(`${origin}/factorio-ide/pages/configure/`);
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен", { timeout: 240_000 });
  return { page, context };
}

async function openTargetNetworkSignals(page, networkName) {
  await page.evaluate((net) => {
    const block = document.querySelector(`#live-signals .fl-network-block[data-network='${net}']`);
    if (!block) return;
    for (const details of block.querySelectorAll("details")) {
      if (details instanceof HTMLDetailsElement) details.open = true;
    }
  }, networkName);
}

async function measureTenByTen(page, collectJournal) {
  await showSignals(page);
  if ((await page.locator("#tick-value").textContent()) === "—") await advanceTick(page);
  const composition = await page.evaluate(() => {
    const block = document.querySelector("#live-signals .fl-network-block[data-network='green_1']");
    const connectionCount = block?.querySelectorAll("details.fl-network-block__links ul.fl-network-panel__connections > li").length ?? 0;
    const signalCount = block?.querySelectorAll(".fl-network-block__signals .fl-live-signals__row:not(.fl-network-block__empty)").length ?? 0;
    const signalKeyRow = block?.querySelector(".fl-live-signals__row[data-channel='signal-A']");
    return {
      connectionCount,
      signalCount,
      networkKey: "green_1",
      signalKeyDom: signalKeyRow?.dataset.channel ?? null,
      signalRowVisible: Boolean(signalKeyRow),
    };
  });
  const expandLinksMs = await page.evaluate(async () => {
    const details = document.querySelector("#live-signals .fl-network-block[data-network='green_1'] > details.fl-network-block__links");
    if (!(details instanceof HTMLDetailsElement)) return { ok: false, reason: "missing-links-control" };
    details.open = false;
    const t0 = performance.now();
    details.open = true;
    await new Promise((r) => requestAnimationFrame(() => r()));
    const listVisible = Boolean(details.querySelector("ul.fl-network-panel__connections"));
    const ms = performance.now() - t0;
    return { ok: listVisible, ms, listVisible };
  });
  const signalRowSel =
    "#live-signals .fl-network-block[data-network='green_1'] .fl-live-signals__row[data-channel='signal-A']";
  const signalDetails = page.locator(signalRowSel);
  await signalDetails.evaluate((node) => {
    if (node instanceof HTMLDetailsElement) node.open = false;
  });
  const toggle = signalDetails.locator("[data-signal-disclosure]");
  const controlFound = (await toggle.count()) === 1;
  const signalT0 = Date.now();
  if (controlFound) await toggle.click();
  else await signalDetails.evaluate((node) => {
    if (node instanceof HTMLDetailsElement) node.open = true;
  });
  await page.waitForFunction((sel) => {
    const d = document.querySelector(sel);
    if (!(d instanceof HTMLDetailsElement)) return false;
    const sources = d.querySelector(".fl-live-signals__sources");
    const disclosure = d.querySelector("[data-signal-disclosure]");
    return d.open && Boolean(sources) && disclosure?.getAttribute("aria-expanded") === "true";
  }, signalRowSel, { timeout: 15_000 });
  const expandSignalMs = await signalDetails.evaluate((d) => {
    if (!(d instanceof HTMLDetailsElement)) return { ok: false, reason: "missing-signal-control" };
    const sources = d.querySelector(".fl-live-signals__sources");
    const disclosure = d.querySelector("[data-signal-disclosure]");
    const listVisible = Boolean(sources);
    const ariaExpanded = disclosure?.getAttribute("aria-expanded") === "true";
    return {
      ok: listVisible && ariaExpanded,
      listVisible,
      controlFound: Boolean(disclosure),
      ariaExpanded,
    };
  });
  expandSignalMs.ms = Date.now() - signalT0;
  expandSignalMs.controlFound = controlFound;
  if (collectJournal) {
    const journal = { composition, expandLinksMs, expandSignalMs };
    journal.tenByTenValidation = validateTenByTenJournal(journal);
    return journal;
  }
  const payload = {
    expandMs: (expandLinksMs.ok ? expandLinksMs.ms : NaN) + (expandSignalMs.ms ?? 0),
    compositionOk: composition.connectionCount === 10 && composition.signalCount === 10,
    composition,
    expandLinksMs,
    expandSignalMs,
  };
  const credit = creditSampleFromMeasurement({ ...payload, label: "ten-by-ten-one-network" }, "ten-by-ten-one-network");
  payload.valid = credit.included;
  payload.creditExcluded = !credit.included;
  if (credit.reason) payload.creditExcludeReason = credit.reason;
  return payload;
}

async function readDomProbe(page) {
  return page.evaluate(domProbeScript(), {
    net: SCALE_STEP_TARGET_NETWORK,
    channel: SCALE_STEP_TARGET_CHANNEL_DOM,
    selector: NETWORK_BLOCK_SELECTOR,
  });
}

async function measureScaleStep(page, collectJournal) {
  const stepT0 = Date.now();
  await showSignals(page);
  let tickStart = await page.locator("#tick-value").textContent();
  if (tickStart === "—") await advanceTick(page);
  await openTargetNetworkSignals(page, SCALE_STEP_TARGET_NETWORK);
  const before = await readDomProbe(page);
  const stepObs = await page.evaluate(async ({ net, channel, valuesBefore, selector, expectedTarget }) => {
    const panel = document.querySelector("#live-signals");
    const domMutations = [];
    const obs = new MutationObserver((records) => {
      for (const record of records) {
        const target = record.target;
        domMutations.push({
          type: record.type,
          target: target instanceof Element
            ? `${target.tagName}.${target.className?.toString().slice(0, 80) ?? ""}`
            : String(target?.nodeName ?? ""),
          attribute: record.attributeName ?? null,
        });
      }
    });
    obs.observe(panel, { childList: true, subtree: true, attributes: true, characterData: true });
    const readValue = (network) => {
      const row = document.querySelector(`#live-signals .fl-live-signals__row[data-network='${network}'][data-signal='${channel}']`)
        ?? document.querySelector(`#live-signals .fl-live-signals__row[data-network='${network}'][data-channel='signal_A']`);
      return row?.dataset.value ?? row?.querySelector(".fl-live-signals__value")?.textContent?.trim() ?? null;
    };
    const tickBefore = document.querySelector("#tick-value")?.textContent ?? null;
    document.querySelector("#step")?.click();
    await new Promise((resolve, reject) => {
      const deadline = performance.now() + 60_000;
      const check = () => {
        const tick = document.querySelector("#tick-value")?.textContent ?? "";
        if (tick !== tickBefore && tick !== "" && tick !== "—") {
          resolve();
          return;
        }
        if (performance.now() > deadline) reject(new Error("tick-timeout"));
        else requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
    const applyDeadline = performance.now() + 90_000;
    let targetAfter = readValue(net);
    while (targetAfter !== String(expectedTarget) && performance.now() < applyDeadline) {
      await new Promise((r) => requestAnimationFrame(r));
      targetAfter = readValue(net);
    }
    const appliedTarget = targetAfter === String(expectedTarget);
    const keys = [...new Set(
      [...document.querySelectorAll(selector)].map((n) => n.getAttribute("data-network")).filter(Boolean),
    )].sort();
    const afterValues = Object.fromEntries(keys.map((k) => [k, readValue(k)]));
    const changed = keys.filter((k) => afterValues[k] !== valuesBefore[k]);
    obs.disconnect();
    return {
      tickBefore,
      tickAfterStep: document.querySelector("#tick-value")?.textContent ?? null,
      targetAfter,
      appliedTarget,
      domMutationCount: domMutations.length,
      domMutations,
      observerThroughApply: appliedTarget && domMutations.length > 0,
      changedNetworks: changed,
      valuesAfter: afterValues,
    };
  }, {
    net: SCALE_STEP_TARGET_NETWORK,
    channel: SCALE_STEP_TARGET_CHANNEL_DOM,
    valuesBefore: before.valuesSnapshot,
    selector: NETWORK_BLOCK_SELECTOR,
    expectedTarget: 9999,
  });

  await openTargetNetworkSignals(page, SCALE_STEP_TARGET_NETWORK);
  const after = await readDomProbe(page);
  const changedNetworks = Object.keys(before.valuesSnapshot)
    .filter((k) => after.valuesSnapshot[k] !== before.valuesSnapshot[k]);

  const payload = {
    label: "scale-1000-network-keys",
    networkKeyCount: before.networkKeyCount,
    domKeysOnly: true,
    expectedNetworkKeys: 1000,
    tickBefore: stepObs.tickBefore ?? before.tick,
    tickAfterStep: stepObs.tickAfterStep ?? after.tick,
    targetNetwork: SCALE_STEP_TARGET_NETWORK,
    targetChannel: SCALE_STEP_TARGET_CHANNEL,
    targetChannelDom: SCALE_STEP_TARGET_CHANNEL_DOM,
    portValueBefore: before.targetBefore,
    portValueAfter: after.targetBefore ?? stepObs.targetAfter,
    changedNetworkCount: changedNetworks.length,
    changedNetworks,
    usedDomFallback: false,
    valuesSnapshotBefore: before.valuesSnapshot,
    valuesSnapshotAfter: after.valuesSnapshot,
    domMutations: stepObs.domMutations ?? [],
    domMutationCount: (stepObs.domMutations ?? []).length,
    observerThroughApply: stepObs.observerThroughApply === true,
    stepApplyMs: Date.now() - stepT0,
  };
  payload.scaleValidation = validateScaleJournal(payload);
  if (collectJournal) return payload;
  const credit = creditSampleFromMeasurement(payload, "scale-1000-network-keys");
  return {
    valid: credit.included,
    creditExcluded: !credit.included,
    creditExcludeReason: credit.reason ?? null,
    stepApplyMs: payload.stepApplyMs,
    scaleValidation: payload.scaleValidation,
  };
}

async function waitForPortPublication(page, revisionBefore, debounceMs) {
  const timeout = debounceMs + 240_000;
  await page.waitForFunction(({ revBefore }) => {
    const rev = Number(document.querySelector("#editor-status")?.dataset.revision ?? 0);
    const pending = document.__topologyPlanner?.pendingRevision?.() ?? "";
    return rev > revBefore && pending === "";
  }, { revBefore: revisionBefore }, { timeout });
}

async function measurePortChange(page, width, debounceMs) {
  await installInspectProjectCapture(page);
  const graphBefore = await page.evaluate(topologyFingerprintScript());
  const redBefore = await page.evaluate(wireLinkCountScript(), "red_1");
  const evidence = await page.evaluate(({ debounce }) => {
    const field = document.querySelector("#document");
    const readPort = () => field.value.match(/red_output:\s*(red_\d+)/u)?.[1] ?? null;
    const revision = () => Number(document.querySelector("#editor-status")?.dataset.revision ?? 0);
    const inputStartedAt = performance.now();
    const beforePort = readPort();
    const revBefore = revision();
    field.value = field.value.replace(/red_output:\s*red_1/u, "red_output: red_2");
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    const afterEditPort = readPort();
    window.__baselineInputEndWall = Date.now();
    return {
      beforePort,
      afterEditPort,
      revisionBefore: revBefore,
      inputMs: performance.now() - inputStartedAt,
      debounceMs: debounce,
    };
  }, { debounce: debounceMs });
  const timing = await pollPublicationTimings(page, evidence.revisionBefore);
  const worker = await readWorkerProfile(page);
  const graphAfter = await page.evaluate(topologyFingerprintScript());
  const redAfter = await page.evaluate(wireLinkCountScript(), "red_2");
  const tail = await page.evaluate(() => ({
    revisionAfter: Number(document.querySelector("#editor-status")?.dataset.revision ?? 0),
    afterSilencePort: document.querySelector("#document")?.value.match(/red_output:\s*(red_\d+)/u)?.[1] ?? null,
    topologyPendingAfter: (document.__topologyPlanner?.pendingRevision?.() ?? "") !== "",
  }));
  const row = {
    width,
    kind: "port",
    debounceMs,
    ...evidence,
    debounceWaitMs: timing.debounceWaitMs,
    publicationWaitMs: timing.publicationWaitMs,
    heavyInvoked: timing.heavyInvoked,
    inspectProjectCount: timing.inspectProjectCount,
    inspectProjectRevisionMatch: timing.revisionMatch,
    inspectDurationMs: timing.inspectDurationMs,
    ...worker,
    graphDigestBefore: graphBefore.ok ? graphBefore.digest : null,
    graphDigestAfter: graphAfter.ok ? graphAfter.digest : null,
    topologyPendingAfter: tail.topologyPendingAfter,
    revisionAfter: tail.revisionAfter,
    afterSilencePort: tail.afterSilencePort,
    red1LinksBefore: redBefore.domLinkCount,
    red2LinksAfter: redAfter.domLinkCount,
    plannerRed2After: redAfter.plannerConnectionCount,
    acceptedLinkOnRed2: redAfter.domLinkCount > 0 || (redAfter.plannerConnectionCount ?? 0) > 0,
    portChanged: evidence.beforePort !== evidence.afterEditPort && evidence.afterEditPort === "red_2",
    handlerMs: evidence.inputMs + timing.debounceWaitMs + timing.publicationWaitMs,
  };
  row.portValidation = validatePortJournal(row);
  return row;
}

async function measureSpaceChange(page, width, debounceMs) {
  await installInspectProjectCapture(page);
  const graphBefore = await page.evaluate(topologyFingerprintScript());
  const revBefore = await page.evaluate(() => Number(document.querySelector("#editor-status")?.dataset.revision ?? 0));
  const inputMs = await page.evaluate(async ({ debounce }) => {
    const field = document.querySelector("#document");
    const t0 = performance.now();
    for (let i = 0; i < 3; i += 1) {
      const end = field.value.length;
      field.setRangeText(" ", end, end, "end");
      field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: " " }));
      if (debounce === 0) await new Promise((r) => requestAnimationFrame(r));
    }
    window.__baselineInputEndWall = Date.now();
    return performance.now() - t0;
  }, { debounce: debounceMs });
  const timing = await pollPublicationTimings(page, revBefore);
  const worker = await readWorkerProfile(page);
  const graphAfter = await page.evaluate(topologyFingerprintScript());
  const revisionAfter = await page.evaluate(() => Number(document.querySelector("#editor-status")?.dataset.revision ?? 0));
  const pendingAfter = await page.evaluate(() => (document.__topologyPlanner?.pendingRevision?.() ?? "") !== "");
  const connectionDigestBefore = graphBefore.ok ? graphBefore.connectionKeys.join("\n") : null;
  const connectionDigestAfter = graphAfter.ok ? graphAfter.connectionKeys.join("\n") : null;
  const topologyStructuralBefore = topologyStructuralDigest(graphBefore);
  const topologyStructuralAfter = topologyStructuralDigest(graphAfter);
  const row = {
    width,
    kind: "space",
    debounceMs,
    inputMs,
    debounceWaitMs: timing.debounceWaitMs,
    publicationWaitMs: timing.publicationWaitMs,
    heavyInvoked: timing.heavyInvoked,
    inspectProjectCount: timing.inspectProjectCount,
    revisionBefore: revBefore,
    revisionAfter,
    handlerMs: inputMs + timing.debounceWaitMs + timing.publicationWaitMs,
    graphDigestBefore: graphBefore.ok ? graphBefore.digest : null,
    graphDigestAfter: graphAfter.ok ? graphAfter.digest : null,
    connectionDigestBefore,
    connectionDigestAfter,
    topologyStructuralBefore,
    topologyStructuralAfter,
    graphUnchanged: topologyStructuralBefore != null && topologyStructuralBefore === topologyStructuralAfter,
    topologyPendingAfter: pendingAfter,
    ...worker,
    spaceValidation: null,
  };
  row.spaceValidation = validateSpaceJournal(row);
  return row;
}

async function runInvalidRepeatProbes(browser, origin, portDraft, portKey) {
  const probes = [];
  const scaleDraft = configureDraft(schemeDistinctNetworkKeysWithEvent(1000), SCALE_STEP_SCENARIO);
  const twoNetDraft = configureDraft(schemeTwoNetworksDualEvent(), INVALID_TWO_CHANNEL_SCENARIO);
  const scaleKey = draftStorageKey("/factorio-ide/pages/configure/");

  async function probePage(width, body, key, options = {}) {
    const { debounce = null } = options ?? {};
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    await page.addInitScript(({ k, b, debounceMs }) => {
      if (typeof debounceMs === "number") window.__topologyDebounceMs = debounceMs;
      localStorage.setItem(k, b);
    }, { k: key, b: body, debounceMs: debounce });
    await page.goto(`${origin}/factorio-ide/pages/configure/`);
    await page.waitForFunction(() => document.querySelector("#editor-status")?.dataset.kind === "ok", { timeout: 180_000 });
    return { page, context };
  }

  {
    const { page, context } = await probePage(1440, portDraft, portKey, { debounce: 0 });
    await waitForTopologyQuiet(page);
    const revBefore = await page.evaluate(() => Number(document.querySelector("#editor-status")?.dataset.revision ?? 0));
    const red1LinksBefore = await page.evaluate(
      () => document.querySelectorAll("#live-signals .fl-network-block[data-network='red_1'] details.fl-network-block__links ul.fl-network-panel__connections > li").length,
    );
    const row = await page.evaluate(() => {
      const field = document.querySelector("#document");
      const readPort = () => field.value.match(/red_output:\s*(red_\d+)/u)?.[1] ?? null;
      const beforePort = readPort();
      field.value = field.value.replace(/red_output:\s*red_1/u, "red_output: 1");
      field.dispatchEvent(new InputEvent("input", { bubbles: true }));
      return {
        beforePort,
        afterEditPort: readPort(),
        afterEditLiteral: field.value.match(/red_output:\s*([^\n,]+)/u)?.[1]?.trim() ?? null,
      };
    });
    await page.waitForFunction(
      () => document.querySelector("[data-code='invalid-port']") || document.querySelector("#editor-status")?.dataset.kind === "error",
      { timeout: 60_000 },
    );
    const tail = await page.evaluate(() => ({
      revisionAfter: Number(document.querySelector("#editor-status")?.dataset.revision ?? 0),
      topologyPendingAfter: (document.__topologyPlanner?.pendingRevision?.() ?? "") !== "",
      editorKind: document.querySelector("#editor-status")?.dataset.kind ?? null,
      hasInvalidPortDiagnostic: Boolean(document.querySelector("[data-code='invalid-port']")),
      badNetworkLinks: document.querySelectorAll("#live-signals .fl-network-block[data-network='1'] details.fl-network-block__links ul.fl-network-panel__connections > li").length,
      red1LinksAfter: document.querySelectorAll("#live-signals .fl-network-block[data-network='red_1'] details.fl-network-block__links ul.fl-network-panel__connections > li").length,
    }));
    const portRejected = tail.hasInvalidPortDiagnostic
      && tail.badNetworkLinks === 0
      && tail.red1LinksAfter >= red1LinksBefore;
    probes.push({
      case: "missing-port",
      liveProbe: true,
      observed: true,
      synthetic: false,
      valid: false,
      reason: portRejected ? "red_output: 1 → invalid-port, связи не приняты" : "порт не отвергнут",
      revisionBefore: revBefore,
      ...row,
      afterEditPort: row.afterEditLiteral && !/^red_\d+$/u.test(row.afterEditLiteral) ? null : row.afterEditPort,
      ...tail,
      portRejected,
      invalidPortAccepted: !portRejected,
      red1LinksBefore,
    });
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(({ k, b }) => {
      localStorage.setItem(k, b);
      window.__baselineUnchangedTickProbe = { armed: false, attempted: false };
      document.addEventListener("click", (event) => {
        if (!window.__baselineUnchangedTickProbe?.armed) return;
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (target.id !== "step" && !target.closest("#step")) return;
        window.__baselineUnchangedTickProbe.attempted = true;
        event.stopImmediatePropagation();
      }, true);
    }, { k: scaleKey, b: scaleDraft });
    const page = await context.newPage();
    await page.goto(`${origin}/factorio-ide/pages/configure/`);
    await waitForEditorReady(page, { minUniqueNetworks: 1000 });
    if ((await page.locator("#tick-value").textContent()) === "—") await advanceTick(page);
    if (await page.evaluate(() => document.querySelector("#toolbar")?.dataset.playback === "running")) {
      await page.locator("#play").click();
      await page.waitForFunction(
        () => document.querySelector("#toolbar")?.dataset.playback === "paused",
        { timeout: 60_000 },
      );
    }
    await page.evaluate(() => {
      window.__baselineUnchangedTickProbe.armed = true;
      window.__baselineUnchangedTickProbe.attempted = false;
    });
    const tickBefore = await page.locator("#tick-value").textContent();
    const stepDisabled = await page.locator("#step").isDisabled();
    const playbackMode = await page.evaluate(() => document.querySelector("#toolbar")?.dataset.playback ?? null);
    const attemptT0 = Date.now();
    await page.locator("#step").click({ timeout: 5000 });
    await page.waitForTimeout(250);
    const tickAfterStep = await page.locator("#tick-value").textContent();
    const stepAttempted = await page.evaluate(() => window.__baselineUnchangedTickProbe?.attempted === true);
    await page.evaluate(() => {
      window.__baselineUnchangedTickProbe.armed = false;
    });
    const tickSame = tickBefore === tickAfterStep
      && Number.isFinite(Number(tickBefore))
      && Number.isFinite(Number(tickAfterStep));
    probes.push({
      case: "unchanged-tick",
      liveProbe: true,
      observed: true,
      synthetic: false,
      valid: false,
      reason: tickSame && stepAttempted
        ? `числовой тик не изменился после попытки шага: ${tickBefore}→${tickAfterStep}`
        : !stepAttempted
          ? "клик по #step не зафиксирован"
          : `тик изменился после попытки шага: ${tickBefore}→${tickAfterStep}`,
      tickBefore,
      tickAfterStep,
      stepAttempted,
      stepProbeCaptureBlock: true,
      stepDisabled,
      playbackModeDuringAttempt: playbackMode,
      tickRereadAfterMs: Date.now() - attemptT0,
    });
    await context.close();
  }

  {
    const { page, context } = await probePage(1440, scaleDraft, scaleKey, null);
    await waitForEditorReady(page, { minUniqueNetworks: 1000 });
    if ((await page.locator("#tick-value").textContent()) === "—") await advanceTick(page);
    while (Number(await page.locator("#tick-value").textContent()) < 1) await advanceTick(page);
    await openTargetNetworkSignals(page, SCALE_STEP_TARGET_NETWORK);
    const before = await readDomProbe(page);
    await advanceTick(page);
    const after = await readDomProbe(page);
    const changedNetworks = Object.keys(before.valuesSnapshot ?? {})
      .filter((k) => after.valuesSnapshot?.[k] !== before.valuesSnapshot[k]);
    const validation = validateScaleJournal({
      networkKeyCount: before.networkKeyCount,
      domKeysOnly: true,
      tickBefore: before.tick,
      tickAfterStep: after.tick,
      targetNetwork: SCALE_STEP_TARGET_NETWORK,
      portValueBefore: before.targetBefore,
      portValueAfter: after.targetBefore,
      changedNetworkCount: changedNetworks.length,
      changedNetworks,
      usedDomFallback: false,
    });
    probes.push({
      case: "zero-channels-changed",
      liveProbe: true,
      observed: true,
      synthetic: false,
      valid: false,
      reason: validation.reasons.join("; "),
      tickBefore: before.tick,
      tickAfterStep: after.tick,
      changedNetworkCount: changedNetworks.length,
      changedNetworks,
      scaleValidation: validation,
    });
    await context.close();
  }

  {
    const { page, context } = await probePage(1440, twoNetDraft, scaleKey, null);
    await waitForEditorReady(page, { minUniqueNetworks: 2, networkName: "green_1" });
    if ((await page.locator("#tick-value").textContent()) === "—") await advanceTick(page);
    const readPair = async () => page.evaluate(() => {
      const read = (net) => document.querySelector(`#live-signals .fl-live-signals__row[data-network='${net}'][data-signal='signal-A']`)?.dataset.value ?? null;
      return { green_1: read("green_1"), green_2: read("green_2"), tick: document.querySelector("#tick-value")?.textContent ?? null };
    });
    const before = await readPair();
    await advanceTick(page);
    const after = await readPair();
    const changed = ["green_1", "green_2"].filter((k) => before[k] !== after[k]);
    probes.push({
      case: "two-channels-changed",
      liveProbe: true,
      observed: true,
      synthetic: false,
      valid: false,
      reason: `измерено changedNetworkCount=${changed.length}`,
      changedNetworkCount: changed.length,
      changedNetworks: changed,
      valuesBefore: before,
      valuesAfter: after,
    });
    await context.close();
  }

  {
    const { page, context } = await probePage(1440, scaleDraft, scaleKey, null);
    await waitForEditorReady(page, { minUniqueNetworks: 1000 });
    if ((await page.locator("#tick-value").textContent()) === "—") await advanceTick(page);
    const tickBefore = await page.locator("#tick-value").textContent();
    let timedOut = false;
    const waitT0 = Date.now();
    try {
      await page.waitForFunction(
        () => document.querySelector("#tick-value")?.textContent === "99999",
        { timeout: 2000 },
      );
    } catch {
      timedOut = true;
    }
    const waitMs = Date.now() - waitT0;
    const tickAfter = await page.locator("#tick-value").textContent();
    probes.push({
      case: "publication-timeout",
      liveProbe: true,
      observed: true,
      synthetic: false,
      valid: false,
      reason: timedOut ? `тик 99999 не наступил за ${waitMs}ms` : "тайм-аут не зафиксирован",
      timedOut,
      waitMs,
      tickBefore,
      tickAfter,
    });
    await context.close();
  }

  {
    const { page, context } = await probePage(1440, portDraft, portKey, { debounce: 0 });
    await waitForTopologyQuiet(page);
    await page.evaluate(() => {
      const field = document.querySelector("#document");
      field.value = field.value.replace(/red_output:\s*red_1/u, "red_output: 1");
      field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    });
    await page.waitForFunction(
      () => document.querySelector("[data-code='invalid-port']") && document.querySelector("#step")?.disabled,
      { timeout: 60_000 },
    );
    const tickBefore = await page.locator("#tick-value").textContent();
    const stepDisabled = await page.locator("#step").isDisabled();
    let clickRejected = false;
    let tickUnchanged = true;
    try {
      await page.locator("#step").click({ timeout: 2000 });
      clickRejected = false;
      const tickAfter = await page.locator("#tick-value").textContent();
      tickUnchanged = tickAfter === tickBefore;
    } catch {
      clickRejected = true;
      tickUnchanged = (await page.locator("#tick-value").textContent()) === tickBefore;
    }
    probes.push({
      case: "step-click-blocked",
      liveProbe: true,
      observed: true,
      synthetic: false,
      valid: false,
      reason: clickRejected ? "клик по #step отклонён при disabled" : "клик прошёл при disabled",
      stepDisabled,
      clickRejected,
      tickBefore,
      tickUnchanged,
    });
    await context.close();
  }

  return probes;
}

async function main() {
  const dockerPs = CONTROL ? captureDockerPs() : null;
  const server = await startServer({ host: "127.0.0.1", port: 0 });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const railBody = readFileSync(RAIL, "utf8");

  const workerEvidence = await (async () => {
    const { page, context } = await runProductionPage(browser, origin, 1440, railBody);
    await waitForTopologyQuiet(page);
    const data = await collectRailPortEditEvidence(page);
    await context.close();
    if (data.ok === false) throw new Error(data.reason ?? "rail worker evidence failed");
    return {
      profile: "production-ui-debounce-1000",
      ...data,
      workerActive: data.workerCreated,
      debounceMs: data.effectiveDebounceMs,
      noWorker: data.noWorkerFlag === true,
    };
  })();

  const visibleJournal = [];
  const invalidRepeatJournal = [];

  const portDebounceByViewport = {};
  const portScheme = schemePortChangeBase();
  const portDraft = configureDraft(portScheme);
  const portKey = draftStorageKey("/factorio-ide/pages/configure/");

  for (const width of [390, 1440]) {
    const debounceBuckets = {
      space1000: { values: [], excludedAttempts: [] },
      space0: { values: [], excludedAttempts: [] },
      port1000: { values: [], excludedAttempts: [] },
      port0: { values: [], excludedAttempts: [] },
    };
    for (let rep = 0; rep < PORT_WARMUP + PORT_REPS; rep += 1) {
      const portCreditRep = rep >= PORT_WARMUP;
      const collectJournal = rep === PORT_WARMUP;
      for (const [debounceMs, bucket, kind] of [[1000, "space1000", "space"], [0, "space0", "space"], [1000, "port1000", "port"], [0, "port0", "port"]]) {
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        const page = await context.newPage();
        await page.addInitScript(({ k, b, debounce }) => {
          window.__topologyDebounceMs = debounce;
          localStorage.setItem(k, b);
        }, { k: portKey, b: portDraft, debounce: debounceMs });
        await page.goto(`${origin}/factorio-ide/pages/configure/`);
        await waitForEditorReady(page, { minUniqueNetworks: 1 });
        if (kind === "space") {
          const row = await measureSpaceChange(page, width, debounceMs);
          if (portCreditRep) {
            if (row.spaceValidation?.valid) debounceBuckets[bucket].values.push(row.handlerMs);
            else {
              debounceBuckets[bucket].excludedAttempts.push({
                rep,
                reason: row.spaceValidation?.reasons?.join("; ") ?? "spaceValidation invalid",
              });
            }
          }
          if (collectJournal) {
            visibleJournal.push({ label: "space-input", creditSeriesFirstObservation: !CONTROL, ...row });
          }
        } else {
          const row = await measurePortChange(page, width, debounceMs);
          if (portCreditRep) {
            if (row.portValidation?.valid) {
              debounceBuckets[bucket].values.push(row.inputMs + row.publicationWaitMs);
            } else {
              debounceBuckets[bucket].excludedAttempts.push({
                rep,
                reason: row.portValidation?.reasons?.join("; ") ?? "portValidation invalid",
              });
            }
          }
          if (collectJournal) {
            visibleJournal.push({ label: "port-change", creditSeriesFirstObservation: !CONTROL, ...row });
          }
        }
        await context.close();
      }
    }
    portDebounceByViewport[width] = {
      reps: PORT_REPS,
      portWarmup: PORT_WARMUP,
      portTotalIterations: PORT_WARMUP + PORT_REPS,
      creditSeriesReps: PORT_REPS,
      spaceHandlerMs: {
        debounce1000: summarizeCredit(debounceBuckets.space1000.values, { excludedAttempts: debounceBuckets.space1000.excludedAttempts }),
        debounce0: summarizeCredit(debounceBuckets.space0.values, { excludedAttempts: debounceBuckets.space0.excludedAttempts }),
      },
      portHandlerMs: {
        debounce1000: summarizeCredit(debounceBuckets.port1000.values, { excludedAttempts: debounceBuckets.port1000.excludedAttempts }),
        debounce0: summarizeCredit(debounceBuckets.port0.values, { excludedAttempts: debounceBuckets.port0.excludedAttempts }),
      },
    };
  }

  const uiScenarios = [
    { label: "ten-by-ten-one-network", widths: [390, 1440], scheme: schemeOneNetworkTenByTen(), scenario: "", minNetworks: 1, networkName: "green_1" },
    { label: "scale-1000-network-keys", widths: [390, 1440], scheme: schemeDistinctNetworkKeysWithEvent(1000), scenario: SCALE_STEP_SCENARIO, minNetworks: 1000 },
  ];

  const creditSeriesSampling = {
    tenByTen: {},
    scale: {},
  };

  for (const scenario of uiScenarios) {
    for (const width of scenario.widths) {
      const expandSamples = [];
      const expandExcluded = [];
      const scaleStepSamples = [];
      const scaleExcluded = [];
      const body = configureDraft(scenario.scheme, scenario.scenario);
      const key = draftStorageKey("/factorio-ide/pages/configure/");
      for (let rep = 0; rep < WARMUP + REPS; rep += 1) {
        const isWarmupRep = rep < WARMUP;
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        const page = await context.newPage();
        await page.addInitScript(({ k, b }) => localStorage.setItem(k, b), { k: key, b: body });
        await page.goto(`${origin}/factorio-ide/pages/configure/`);
        await waitForEditorReady(page, {
          minUniqueNetworks: scenario.minNetworks ?? 1,
          networkName: scenario.networkName ?? null,
        });
        const collectJournal = rep === WARMUP;
        if (scenario.label === "ten-by-ten-one-network") {
          const sample = await measureTenByTen(page, collectJournal);
          if (!isWarmupRep) {
            let ms = null;
            let included = false;
            if (collectJournal && sample.tenByTenValidation?.valid) {
              ms = (sample.expandLinksMs?.ms ?? 0) + (sample.expandSignalMs?.ms ?? 0);
              included = typeof ms === "number" && !Number.isNaN(ms);
            } else if (!collectJournal && sample.valid === true) {
              ms = sample.expandMs;
              included = typeof ms === "number" && !Number.isNaN(ms);
            }
            if (included) expandSamples.push(ms);
            else {
              expandExcluded.push({
                rep,
                reason: sample.creditExcludeReason
                  ?? sample.tenByTenValidation?.reasons?.join("; ")
                  ?? (sample.valid === false ? "valid=false" : "expand не зачтён"),
              });
            }
          }
          if (collectJournal) {
            visibleJournal.push({
              label: scenario.label,
              width,
              expectedNetworks: expectedNetworkKeyCount(scenario.label),
              ...sample,
            });
          }
        } else {
          const sample = await measureScaleStep(page, collectJournal);
          if (!isWarmupRep) {
            const validation = collectJournal ? validateScaleJournal(sample) : { valid: sample.valid === true, reasons: [] };
            if (validation.valid && typeof sample.stepApplyMs === "number") scaleStepSamples.push(sample.stepApplyMs);
            else {
              scaleExcluded.push({
                rep,
                reason: validation.reasons?.length
                  ? validation.reasons.join("; ")
                  : sample.creditExcludeReason ?? "scale не зачтён",
              });
            }
          }
          if (collectJournal) {
            visibleJournal.push({
              label: "scale-1000-network-keys",
              width,
              creditSeriesFirstObservation: !CONTROL,
              ...sample,
            });
          }
        }
        await context.close();
      }
      if (scenario.label === "ten-by-ten-one-network") {
        const stats = summarizeCredit(expandSamples, { excludedAttempts: expandExcluded });
        creditSeriesSampling.tenByTen[width] = {
          metric: "expandMs",
          uiWarmup: WARMUP,
          creditRepsConfigured: REPS,
          invalidRepeatRunsExcluded: true,
          ...stats,
        };
        visibleJournal.push({
          label: scenario.label,
          width,
          expandToFirstRafMs: stats,
        });
      }
      if (scenario.label === "scale-1000-network-keys") {
        const stats = summarizeCredit(scaleStepSamples, { excludedAttempts: scaleExcluded });
        creditSeriesSampling.scale[width] = {
          metric: "stepApplyMs",
          uiWarmup: WARMUP,
          creditRepsConfigured: REPS,
          invalidRepeatRunsExcluded: true,
          ...stats,
        };
        visibleJournal.push({
          label: "scale-credit-sampling",
          width,
          stepApplyMs: stats,
          creditSamplesExcludedWhenInvalid: true,
        });
      }
    }
  }

  if (CONTROL) {
    invalidRepeatJournal.push(...await runInvalidRepeatProbes(browser, origin, portDraft, portKey));
  }

  await browser.close();
  await new Promise((r) => server.close(r));

  const methodologyAttestation = protocolScriptAttestation();
  const payload = {
    capturedAt: new Date().toISOString(),
    mode: CONTROL ? "control" : "credit-series",
    methodologyAttestation,
    dockerPs,
    alignment0012: {
      publicFixture: "data/examples/rail-stations-dispatcher.f-logic-draft.json",
      fixturesModule: "./baseline-protocol-fixtures.mjs",
      viewports: [390, 1440],
      productionDebounceMs: 1000,
      warmup: WARMUP,
      reps: REPS,
      portDebounceReps: PORT_REPS,
      creditSeries: { uiReps: 30, warmup: 3, portDebounceReps: 30, wallFullSeries: 3, wallTargetedSeries: 3 },
      excludes0020InputBudget: true,
    },
    workerProduction: {
      ...workerEvidence,
      workerModeProbeRef: "./worker-mode-probe.json",
      note: "rail port edit; inspectProject request/response revision при workerCreated",
    },
    visibleChangeJournal: visibleJournal,
    invalidRepeatRuns: invalidRepeatJournal,
    creditSeriesSampling,
    creditExclusionPolicy: "Повторы с valid!==true или scale/port/space/tenten validation.valid===false не входят в выборку (handlerMs/expandMs). invalidRepeatRuns не входят в credit n.",
    invalidRepeatRules: [
      { case: "missing-port", valid: false, reason: "red_output: 1 → invalid-port" },
      { case: "unchanged-tick", valid: false, reason: "числовой тик не изменился после попытки шага" },
      { case: "zero-channels-changed", valid: false, reason: "changedNetworkCount=0" },
      { case: "two-channels-changed", valid: false, reason: "changedNetworkCount=2" },
      { case: "step-click-blocked", valid: false, reason: "клик при disabled" },
      { case: "publication-timeout", valid: false, reason: "ожидание невозможного тика истекло" },
    ],
    portDebounceByViewport,
    stageCountersLimitation: "Стадийные счётчики Simulation→DOM в продукте недоступны; публикация — ревизия+pendingRevision, граф — digest planner.current.",
    topologyDebounceStandRef: "./topology-debounce-timing.json",
    runContext: process.env.BASELINE_ISOLATED_COPY === "1" ? "isolated-snapshot/tree" : "host-working-tree",
  };
  const outName = process.env.BASELINE_PROTOCOL_OUT ?? (CONTROL ? "baseline-performance-protocol-control.json" : "baseline-performance-protocol.json");
  writeFileSync(path.join(here, outName), `${JSON.stringify(payload, null, 2)}\n`);
  console.log(JSON.stringify({ mode: payload.mode, worker: workerEvidence, journalEntries: visibleJournal.length, invalidProbes: invalidRepeatJournal.length, out: outName }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});