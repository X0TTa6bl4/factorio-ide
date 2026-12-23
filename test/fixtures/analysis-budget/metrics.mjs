/** Чтение восьми счётчиков main/Worker и независимого журнала (CUT-06). */

import assert from "node:assert/strict";
import {
  CONFIG_CHECK_URL,
  SECTION_COMPILE_URL,
  assertMainPathWithinBudget,
  counterDelta,
} from "../analysis-draft/observe.mjs";
import { BUDGET_COUNTER_KEYS } from "./expected.mjs";

export async function readBudgetSensors(page, phase = "sample") {
  return page.evaluate(async ({ sectionUrl, checkUrl, keys, phase }) => {
    const compileMod = await import(sectionUrl);
    const checkMod = await import(checkUrl);
    const hosted = window.__flAnalysisBudgetMetrics ?? null;
    const workerHosted = window.__flAnalysisBudgetWorkerMetrics ?? null;
    const journal = globalThis.__flAnalysisBudgetJournal ?? [];
    const schemeInput = document.__flSchemeInputMetrics ?? null;

    const mapped = {
      configurationCheck: typeof checkMod.configurationCheckCount === "function"
        ? checkMod.configurationCheckCount()
        : null,
      sectionVisits: hosted?.sectionVisits ?? null,
      fullTreeScans: hosted?.fullTreeScans ?? compileMod.inspectSectionsWorkCount(),
      fullGraphKeys: hosted?.fullGraphKeys ?? null,
      projectSerializations: hosted?.projectSerializations ?? null,
      topologyBuilds: hosted?.topologyBuilds ?? compileMod.buildPlanCount(),
      contributionAggregations: hosted?.contributionAggregations ?? null,
      viewModelFullBuilds: hosted?.viewModelFullBuilds ?? schemeInput?.renderViewCalls ?? null,
    };
    const workerBag = workerHosted && typeof workerHosted === "object"
      ? workerHosted
      : null;
    return {
      main: mapped,
      worker: workerBag,
      journal,
      keys,
    };
  }, {
    sectionUrl: SECTION_COMPILE_URL,
    checkUrl: CONFIG_CHECK_URL,
    keys: [...BUDGET_COUNTER_KEYS],
    phase,
  });
}

export function assertAllSensorsConnected(snapshot, stream = "main") {
  const bag = stream === "worker" ? snapshot.worker : snapshot.main;
  const missing = [];
  for (const key of snapshot.keys) {
    const value = bag?.[key];
    if (value === null || value === undefined) missing.push(key);
  }
  if (missing.length > 0) {
    return { ok: false, missing, stream };
  }
  return { ok: true };
}

/** Каждый счётчик подключён на потоке владельца (0700 / review 6 CUT-06-TICK). */
export function assertOwnerStreamSensorsConnected(snapshot) {
  const missing = [];
  for (const key of snapshot.keys ?? BUDGET_COUNTER_KEYS) {
    const stream = COUNTER_OWNER_STREAM[key];
    const bag = stream === "worker" ? snapshot.worker : snapshot.main;
    const value = bag?.[key];
    if (value === null || value === undefined) {
      missing.push({ key, stream });
    }
  }
  if (missing.length > 0) {
    return { ok: false, missing };
  }
  return { ok: true };
}

/** Запрещённые на main метрики наблюдаемы через штатный section-compile (нуль ≠ отсутствие). */
export function assertMainForbiddenSensorsConnected(snapshot) {
  const missing = [];
  for (const key of MAIN_FORBIDDEN_AFTER_PORT_OR_TICK) {
    const value = snapshot.main?.[key];
    if (value === null || value === undefined) missing.push(key);
  }
  if (missing.length > 0) {
    return { ok: false, missing };
  }
  return { ok: true };
}

export function budgetJournalInitScript() {
  window.__flAnalysisBudgetJournal = [];
  const appendJournal = (entry) => {
    window.__flAnalysisBudgetJournal.push({ at: Date.now(), ...entry });
  };
  const record = (stream, phase, name, detail = null) => {
    appendJournal({ stream, phase, name, detail });
  };
  window.__flRecordAnalysisBudget = record;
  if (!window.__flAnalysisBudgetMetrics || typeof window.__flAnalysisBudgetMetrics !== "object") {
    window.__flAnalysisBudgetMetrics = {
      sectionVisits: null,
      fullTreeScans: null,
      fullGraphKeys: null,
      projectSerializations: null,
      topologyBuilds: null,
      contributionAggregations: null,
      viewModelFullBuilds: null,
    };
  }
}

export async function installBudgetObserve(context) {
  await context.addInitScript(budgetJournalInitScript);
}

const CONTRIBUTORS_URL = "/factorio-ide/src/signal-contributors.js";

/** Пассивный счётчик агрегации каналов на main (Simulation / describeNetworkSignals). */
export async function installContributionBudgetProbe(page) {
  await page.evaluate(async (contributorsUrl) => {
    if (globalThis.__flContributionBudgetPatched) return;
    if (!globalThis.__flAnalysisBudgetMetrics) {
      globalThis.__flAnalysisBudgetMetrics = { contributionAggregations: 0 };
    }
    const mod = await import(contributorsUrl);
    const original = mod.describeNetworkSignals;
    if (typeof original !== "function") return;
    globalThis.__flDescribeNetworkSignalsOriginal = original;
    globalThis.__flDescribeNetworkSignalsWrapped = function describeNetworkSignalsPatched(...args) {
      const bag = globalThis.__flAnalysisBudgetMetrics ?? {};
      bag.contributionAggregations = (bag.contributionAggregations ?? 0) + 1;
      globalThis.__flAnalysisBudgetMetrics = bag;
      return globalThis.__flDescribeNetworkSignalsOriginal.apply(this, args);
    };
    try {
      Object.defineProperty(mod, "describeNetworkSignals", {
        configurable: true,
        writable: true,
        value: globalThis.__flDescribeNetworkSignalsWrapped,
      });
      globalThis.__flContributionBudgetPatched = true;
    } catch {
      globalThis.__flContributionBudgetPatchFailed = true;
    }
  }, CONTRIBUTORS_URL);
}

/**
 * Изолированная копия обработчика применения на отдельной странице малого D.
 * Без вставки детектор U проходит; с одним реальным inspectSections тот же assert называет +1.
 */
export async function runIsolatedApplyCopy(page, pathname, { extraFullScan = false } = {}) {
  const { draftStorageKey } = await import("../analysis-draft/draft-storage-key.mjs");
  const storageKey = draftStorageKey(pathname);
  return page.evaluate(async ({ sectionUrl, key, insertScan }) => {
    const compileMod = await import(sectionUrl);
    const raw = localStorage.getItem(key);
    if (!raw) throw new Error("isolated apply: пустой storage");
    const body = JSON.parse(String(raw));
    const snapshot = {
      scheme: body.scheme,
      scenario: body.scenario,
      active: body.active,
      tree: body.tree,
    };
    const accepted = window.__analysisEditorBridge?.readAcceptedRevision?.() ?? null;
    if (insertScan) {
      compileMod.resetInspectSectionsMemo?.();
      compileMod.inspectSections(snapshot, { profile: "base", engineHref: "./index.js" });
    }
    return { accepted, inserted: insertScan === true };
  }, { sectionUrl: SECTION_COMPILE_URL, key: storageKey, insertScan: extraFullScan === true });
}

function assertPhaseUDetector(beforeMain, afterMain, label) {
  const scan = counterDelta(beforeMain, afterMain, "fullTreeScans");
  if (!scan.connected) {
    throw new Error(`${label}: датчик fullTreeScans не подключён`);
  }
  if ((scan.delta ?? 0) !== 0) {
    throw new Error(`${label}: M.fullTreeScans +${scan.delta}, ожидалось 0`);
  }
}

export async function assertSpuriousPassDetected(page, pathname) {
  const beforeClean = await readBudgetSensors(page, "spurious-clean-before");
  const scan = beforeClean.main?.fullTreeScans;
  assert.equal(
    scan !== null && scan !== undefined,
    true,
    "spurious: датчик fullTreeScans не подключён",
  );
  await runIsolatedApplyCopy(page, pathname, { extraFullScan: false });
  const afterClean = await readBudgetSensors(page, "spurious-clean-after");
  try {
    assertPhaseUDetector(beforeClean.main, afterClean.main, "spurious baseline U");
  } catch (error) {
    throw new Error(`spurious: без вставки бюджет U не проходит: ${error.message}`);
  }
  const beforeInsert = await readBudgetSensors(page, "spurious-insert-before");
  await runIsolatedApplyCopy(page, pathname, { extraFullScan: true });
  const afterInsert = await readBudgetSensors(page, "spurious-insert-after");
  let violation = null;
  try {
    assertPhaseUDetector(beforeInsert.main, afterInsert.main, "лишний полный обход (фаза U)");
    violation = new Error(
      "контроль лишнего обхода не чувствителен: после реального inspectSections бюджет U прошёл",
    );
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    if (!/fullTreeScans \+1/.test(error.message)) {
      throw new Error(`spurious: ожидали нарушение fullTreeScans +1, получено: ${error.message}`);
    }
  }
  if (violation) throw violation;
}

/** Холодное O: ровно одна сериализация полного запроса на main. */
export function assertColdOpenSerialization(openedMain, label = "холодное O") {
  const value = openedMain?.projectSerializations;
  if (value === null || value === undefined) {
    throw new Error(`${label}: датчик projectSerializations не подключён`);
  }
  if (value !== 1) {
    throw new Error(`${label}: M.P=${value}, ожидалась 1`);
  }
}

/** Законный поток положительного контроля каждой из восьми метрик. */
export const COUNTER_OWNER_STREAM = Object.freeze({
  configurationCheck: "worker",
  sectionVisits: "worker",
  fullTreeScans: "worker",
  fullGraphKeys: "worker",
  projectSerializations: "main",
  topologyBuilds: "worker",
  contributionAggregations: "main",
  viewModelFullBuilds: "main",
});

export const MAIN_FORBIDDEN_AFTER_PORT_OR_TICK = Object.freeze([
  "fullTreeScans",
  "fullGraphKeys",
  "topologyBuilds",
]);

export function assertPositiveOwnerDelta(before, after, keys) {
  for (const key of keys) {
    const { delta, connected } = counterDelta(before, after, key);
    if (!connected) {
      return { ok: false, key, reason: "missing-sensor" };
    }
    if ((delta ?? 0) <= 0) {
      return { ok: false, key, reason: "no-positive-delta", delta };
    }
  }
  return { ok: true };
}

export function assertPositiveOwnerDeltaByStream(before, after, keys = BUDGET_COUNTER_KEYS) {
  for (const key of keys) {
    const stream = COUNTER_OWNER_STREAM[key];
    const bagBefore = before?.[stream];
    const bagAfter = after?.[stream];
    const { delta, connected } = counterDelta(bagBefore, bagAfter, key);
    if (!connected) {
      return { ok: false, key, stream, reason: "missing-sensor" };
    }
    if ((delta ?? 0) <= 0) {
      return { ok: false, key, stream, reason: "no-positive-delta", delta };
    }
  }
  return { ok: true };
}

/** Положительные контроли смены порта: тяжёлые F/K/T сверяются с эталоном повторного входа. */
export function assertPortChangeOwnerDeltas(before, after, portRef, label = "port") {
  if (!portRef || portRef.observerConnected !== true || portRef.keyBound !== true) {
    return { ok: false, reason: "port-ref-invalid", label };
  }
  for (const key of ["fullTreeScans", "fullGraphKeys", "topologyBuilds"]) {
    if (!Number.isInteger(portRef[key]) || portRef[key] < 0) {
      return { ok: false, key, reason: "port-ref-not-integer", label };
    }
  }
  if (portRef.topologyBuilds > 1) {
    return { ok: false, key: "topologyBuilds", reason: "port-ref-t-above-max", label };
  }
  const expected = {
    configurationCheck: { min: 1 },
    sectionVisits: 1 + portRef.sectionVisits,
    fullTreeScans: portRef.fullTreeScans,
    fullGraphKeys: portRef.fullGraphKeys,
    projectSerializations: 1,
    topologyBuilds: portRef.topologyBuilds,
  };
  for (const [key, spec] of Object.entries(expected)) {
    const stream = COUNTER_OWNER_STREAM[key];
    const { delta, connected } = counterDelta(before?.[stream], after?.[stream], key);
    if (!connected) {
      return { ok: false, key, stream, reason: "missing-sensor", label };
    }
    if (key === "configurationCheck") {
      if ((delta ?? 0) < spec.min) {
        return { ok: false, key, stream, reason: "no-positive-delta", delta, label };
      }
      continue;
    }
    if (delta !== spec) {
      return { ok: false, key, stream, reason: "delta-mismatch", delta, expected: spec, label };
    }
  }
  return { ok: true };
}

export function assertMainForbiddenStayZero(beforeMain, afterMain, keys = MAIN_FORBIDDEN_AFTER_PORT_OR_TICK) {
  for (const key of keys) {
    const { delta, connected } = counterDelta(beforeMain, afterMain, key);
    if (!connected) {
      return { ok: false, key, reason: "missing-sensor" };
    }
    if ((delta ?? 0) !== 0) {
      return { ok: false, key, reason: "main-forbidden-growth", delta };
    }
  }
  return { ok: true };
}

export function budgetDelta(before, after, stream = "main") {
  const bagBefore = before[stream];
  const bagAfter = after[stream];
  const out = {};
  for (const key of before.keys ?? BUDGET_COUNTER_KEYS) {
    out[key] = counterDelta(bagBefore, bagAfter, key);
  }
  return out;
}