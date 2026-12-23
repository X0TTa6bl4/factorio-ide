/** Наблюдение записи черновика и тяжёлого анализа без доступа к памяти редактора. */

import { draftRecoveryStorageKey, draftStorageKey } from "./draft-storage-key.mjs";
import { BUDGET_COUNTER_KEYS } from "../analysis-budget/expected.mjs";
import { CONFIGURE_PATH } from "./expected.mjs";

export const SECTION_COMPILE_URL = "/factorio-ide/src/section-compile.js";
export const CONFIG_CHECK_URL = "/factorio-ide/src/config-check.js";

export function draftObserveInitScript() {
  window.__flDraftObserve = {
    writes: [],
    writeAttempts: [],
    flushStarts: [],
    reportDraftCalls: [],
    portInputs: [],
    inputRevisionTargets: [],
    workbenchRevisions: [],
    editorRevisions: [],
    pagehideEvents: [],
  };
  window.addEventListener("pagehide", () => {
    window.__flDraftObserve.pagehideEvents.push({ at: Date.now() });
  }, true);
  const keyPrefix = "f-logic.draft.v1:";
  const storage = window.localStorage;
  const originalSet = storage.setItem.bind(storage);
  storage.setItem = (key, value) => {
    if (typeof key === "string" && key.startsWith(keyPrefix) && !key.endsWith(":input-revision")) {
      let revision = null;
      try {
        revision = JSON.parse(String(value)).revision ?? null;
      } catch {
        revision = null;
      }
      let scheme = null;
      let active = null;
      try {
        const body = JSON.parse(String(value));
        scheme = body.scheme ?? null;
        active = body.active ?? null;
      } catch {
        scheme = null;
      }
      const beforeRaw = storage.getItem(key);
      let vBefore = null;
      let schemeBefore = null;
      try {
        const prev = beforeRaw ? JSON.parse(String(beforeRaw)) : null;
        vBefore = prev?.revision ?? null;
        schemeBefore = prev?.scheme ?? null;
      } catch {
        vBefore = null;
      }
      const statusRev = document.querySelector("#editor-status")?.dataset?.revision;
      const outbound = globalThis.__flWorkerMessageProbe?.outbound ?? [];
      let outboundRevision = null;
      for (let index = outbound.length - 1; index >= 0; index -= 1) {
        if (outbound[index]?.kind === "check-section" && outbound[index].revision != null) {
          outboundRevision = outbound[index].revision;
          break;
        }
      }
      const editorRevision = (statusRev != null && statusRev !== "" ? statusRev : null)
        ?? window.__flDraftObserve.editorRevisions.at(-1)?.revision
        ?? outboundRevision;
      const lastPagehide = window.__flDraftObserve.pagehideEvents.at(-1)?.at ?? null;
      const now = Date.now();
      const attempt = {
        at: now,
        session: window.__analysisEditorBridge?.readAcceptedRevision?.() ?? null,
        section: active,
        r: editorRevision,
        key,
        vBefore,
        vAfter: revision,
        schemeBefore,
        schemeAfter: scheme,
        source: lastPagehide != null && now - lastPagehide <= 500 ? "pagehide" : "autosave",
      };
      window.__flDraftObserve.writeAttempts.push(attempt);
      window.__flDraftObserve.writes.push({
        at: Date.now(),
        key,
        revision,
        r: editorRevision,
        vBefore,
        schemeSample: String(value).slice(0, 120),
      });
    }
    return originalSet(key, value);
  };
  const nativeSetTimeout = window.setTimeout.bind(window);
  const nativeClearTimeout = window.clearTimeout.bind(window);
  let clockArmed = false;
  let fakeNow = Date.now();
  const timers = new Map();
  let nextTimerId = 1;
  const scheduleNative = (handler, delay, ...args) => nativeSetTimeout(handler, delay, ...args);
  const drainTimersUntil = (target) => {
    fakeNow = target;
    const pending = [...timers.entries()].sort((left, right) => left[1].at - right[1].at);
    for (const [id, timer] of pending) {
      if (timer.at > fakeNow) break;
      timers.delete(id);
      timer.fn(...timer.args);
    }
  };
  const nativeDateNow = Date.now.bind(Date);
  window.__flDraftClock = {
    arm() {
      clockArmed = true;
      fakeNow = nativeDateNow();
      Date.now = () => fakeNow;
    },
    advance(ms) {
      if (!clockArmed) return { armed: false };
      drainTimersUntil(fakeNow + Math.max(0, Number(ms) || 0));
      return { armed: true, now: fakeNow };
    },
    isArmed: () => clockArmed,
  };
  window.setTimeout = (handler, delay, ...args) => {
    const ms = Number(delay) || 0;
    if (ms >= 350 && ms <= 450) {
      window.__flDraftObserve.flushStarts.push({ at: clockArmed ? fakeNow : Date.now(), delayMs: ms });
    }
    if (!clockArmed || ms < 200) {
      return scheduleNative(handler, delay, ...args);
    }
    const id = nextTimerId++;
    timers.set(id, { at: fakeNow + ms, fn: handler, args });
    return id;
  };
  window.clearTimeout = (id) => {
    if (!clockArmed) {
      return nativeClearTimeout(id);
    }
    if (id != null && timers.has(id)) {
      timers.delete(id);
      return;
    }
    return nativeClearTimeout(id);
  };
  const readStorageRevision = (storageKey) => {
    const raw = storage.getItem(storageKey);
    if (!raw) return 0;
    try {
      return JSON.parse(String(raw)).revision ?? 0;
    } catch {
      return 0;
    }
  };
  document.addEventListener("input", (event) => {
    const target = event.target;
    if (!target || target.id !== "document") return;
    let storageKey = null;
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(keyPrefix)) {
        storageKey = key;
        break;
      }
    }
    const statusRev = document.querySelector("#editor-status")?.dataset?.revision;
    const editorRevision = statusRev != null && statusRev !== "" ? statusRev : null;
    if (editorRevision != null) {
      window.__flDraftObserve.editorRevisions.push({ at: Date.now(), revision: editorRevision });
    }
    if (storageKey) {
      window.__flDraftObserve.inputRevisionTargets.push({
        at: Date.now(),
        revision: editorRevision,
        editorRevision,
        storageKey,
        text: String(target.value ?? ""),
      });
    }
  }, true);

  const attachWorkbenchHook = () => {
    const sync = document.flDriveProjectSync;
    if (!sync || typeof sync.noteWorkbenchChange !== "function" || sync.__flDraftRevisionHook) {
      return Boolean(sync?.__flDraftRevisionHook);
    }
    const original = sync.noteWorkbenchChange.bind(sync);
    sync.noteWorkbenchChange = (snapshot, revision) => {
      window.__flDraftObserve.workbenchRevisions.push({ at: Date.now(), revision });
      const statusRev = document.querySelector("#editor-status")?.dataset?.revision;
      if (statusRev != null && statusRev !== "") {
        window.__flDraftObserve.editorRevisions.push({ at: Date.now(), revision: statusRev });
        const rows = window.__flDraftObserve.inputRevisionTargets;
        const last = rows[rows.length - 1];
        if (last && last.editorRevision == null) {
          last.editorRevision = statusRev;
          last.revision = statusRev;
        }
      }
      return original(snapshot, revision);
    };
    sync.__flDraftRevisionHook = true;
    return true;
  };
  const attachReportHook = () => {
    const sync = document.flDriveProjectSync;
    if (!sync || typeof sync.onLocalDraftResult !== "function" || sync.__flDraftReportHook) {
      return Boolean(sync?.__flDraftReportHook);
    }
    const original = sync.onLocalDraftResult.bind(sync);
    sync.onLocalDraftResult = (result, snapshot) => {
      window.__flDraftObserve.reportDraftCalls.push({
        at: Date.now(),
        ok: result?.ok ?? null,
        v: result?.revision ?? result?.snapshot?.revision ?? null,
        scheme: snapshot?.scheme ?? result?.snapshot?.scheme ?? null,
      });
      return original(result, snapshot);
    };
    sync.__flDraftReportHook = true;
    return true;
  };
  if (!attachWorkbenchHook() || !attachReportHook()) {
    const hookInterval = nativeSetTimeout(() => {
      const timer = setInterval(() => {
        if (attachWorkbenchHook() && attachReportHook()) clearInterval(timer);
      }, 50);
    }, 0);
    void hookInterval;
  }
}

export async function armDraftClock(page) {
  return page.evaluate(() => {
    window.__flDraftClock.arm();
    return { armed: window.__flDraftClock.isArmed() };
  });
}

export async function advanceDraftClock(page, ms) {
  return page.evaluate((advanceMs) => window.__flDraftClock.advance(advanceMs), ms);
}

export async function readDraftObserve(page) {
  return page.evaluate(() => ({ ...window.__flDraftObserve }));
}

export async function armHoldNextDraftWrite(page) {
  return page.evaluate(() => {
    const storage = window.localStorage;
    if (!window.__flDraftHoldOriginal) {
      window.__flDraftHoldOriginal = storage.setItem.bind(storage);
      storage.setItem = (key, value) => {
        if (window.__flDraftHold?.armed && typeof key === "string" && key.startsWith("f-logic.draft.v1:")) {
          window.__flDraftHold.held = { key, value: String(value), at: Date.now() };
          window.__flDraftHold.armed = false;
          return;
        }
        return window.__flDraftHoldOriginal(key, value);
      };
    }
    window.__flDraftHold = { armed: true, held: null };
    return { armed: true };
  });
}

export async function releaseHeldDraftWrite(page) {
  return page.evaluate(() => {
    const held = window.__flDraftHold?.held ?? null;
    const original = window.__flDraftHoldOriginal;
    if (!held || typeof original !== "function") return { released: false, held };
    original(held.key, held.value);
    window.__flDraftHold.held = null;
    return { released: true, key: held.key };
  });
}

export async function readHeldDraftWrite(page) {
  return page.evaluate(() => window.__flDraftHold?.held ?? null);
}

export async function readStoredRecovery(page, pathname = CONFIGURE_PATH) {
  const key = draftRecoveryStorageKey(pathname);
  return page.evaluate((storageKey) => {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return { corrupt: true, raw: raw.slice(0, 200) };
    }
  }, key);
}

export async function assertRecoveryKeyAbsent(page, pathname = CONFIGURE_PATH, label = "recovery") {
  const key = draftRecoveryStorageKey(pathname);
  const present = await page.evaluate((storageKey) => localStorage.getItem(storageKey) != null, key);
  if (present) {
    throw new Error(`${label}: ключ :recovery не должен существовать (${key})`);
  }
}

export async function readStoredDraft(page, pathname = CONFIGURE_PATH) {
  const key = draftStorageKey(pathname);
  return page.evaluate((storageKey) => {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    try {
      const body = JSON.parse(raw);
      return {
        revision: body.revision ?? null,
        scheme: body.scheme ?? null,
        active: body.active ?? null,
        tree: body.tree ?? null,
      };
    } catch {
      return { corrupt: true, raw: raw.slice(0, 200) };
    }
  }, key);
}

export async function waitStoredNetworkOwner(page, wire, pathname = CONFIGURE_PATH, timeoutMs = 45_000) {
  const key = draftStorageKey(pathname);
  await page.waitForFunction(({ storageKey, wireName }) => {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return false;
    try {
      const body = JSON.parse(raw);
      const nodes = [...(body.tree ?? [])];
      const activeId = body.active ?? null;
      nodes.sort((left, right) => {
        if (left.id === activeId) return -1;
        if (right.id === activeId) return 1;
        return 0;
      });
      for (const node of nodes) {
        if (!Array.isArray(node.networks)) continue;
        if (node.networks.some((row) => row.name === wireName)) return true;
      }
    } catch {
      return false;
    }
    return false;
  }, { storageKey: key, wireName: wire }, { timeout: timeoutMs });
  return readStoredNetworkOwner(page, wire, pathname);
}

export async function readStoredNetworkOwner(page, wire, pathname = CONFIGURE_PATH) {
  const key = draftStorageKey(pathname);
  return page.evaluate(({ storageKey, wireName }) => {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return { corrupt: true };
    }
    const nodes = [...(body.tree ?? [])];
    const matches = [];
    for (const node of nodes) {
      if (!Array.isArray(node.networks)) continue;
      const network = node.networks.find((row) => row.name === wireName);
      if (network) {
        matches.push({
          wire: wireName,
          ownerSectionId: network.ownerSectionId ?? null,
          hostSectionId: node.id,
          networks: node.networks.map((row) => ({
            name: row.name,
            ownerSectionId: row.ownerSectionId ?? null,
          })),
        });
      }
    }
    return matches.find((row) => row.ownerSectionId) ?? matches[0] ?? null;
  }, { storageKey: key, wireName: wire });
}

export async function readMainBudgetCounters(page) {
  return page.evaluate(async ({ sectionUrl, checkUrl, keys }) => {
    const compileMod = await import(sectionUrl);
    const checkMod = await import(checkUrl);
    const hosted = window.__flAnalysisBudgetMetrics ?? null;
    const schemeInput = document.__flSchemeInputMetrics ?? null;
    const main = {
      configurationCheck: checkMod.configurationCheckCount(),
      sectionVisits: hosted?.sectionVisits ?? null,
      fullTreeScans: hosted?.fullTreeScans ?? compileMod.inspectSectionsWorkCount(),
      fullGraphKeys: hosted?.fullGraphKeys ?? null,
      projectSerializations: hosted?.projectSerializations ?? null,
      topologyBuilds: hosted?.topologyBuilds ?? compileMod.buildPlanCount(),
      contributionAggregations: hosted?.contributionAggregations ?? null,
      viewModelFullBuilds: hosted?.viewModelFullBuilds ?? schemeInput?.renderViewCalls ?? null,
    };
    return { main, keys };
  }, {
    sectionUrl: SECTION_COMPILE_URL,
    checkUrl: CONFIG_CHECK_URL,
    keys: [...BUDGET_COUNTER_KEYS],
  });
}

export async function resetMainBudgetCounters(page) {
  return page.evaluate(async ({ sectionUrl }) => {
    const compileMod = await import(sectionUrl);
    compileMod.resetInspectSectionsMemo?.();
    compileMod.resetSectionBundleCache?.();
    compileMod.resetBuildPlanCount?.();
    compileMod.resetSectionSourceKeyCount?.();
    return {
      fullTreeScans: compileMod.inspectSectionsWorkCount(),
      topologyBuilds: compileMod.buildPlanCount(),
    };
  }, { sectionUrl: SECTION_COMPILE_URL });
}

/** @deprecated используй readMainBudgetCounters */
export async function readMainDraftCostCounters(page) {
  const { main } = await readMainBudgetCounters(page);
  return {
    inspectWork: main.fullTreeScans ?? 0,
    inspectCalls: main.fullTreeScans ?? 0,
    buildPlan: main.topologyBuilds ?? 0,
    sourceKeys: null,
  };
}

/** @deprecated используй resetMainBudgetCounters */
export async function resetMainDraftCostCounters(page) {
  return resetMainBudgetCounters(page);
}

export function assertStoredSchemeMatchesInput(stored, expectedScheme, label = "storage") {
  if (!stored || stored.corrupt) {
    throw new Error(`${label}: битая или пустая запись ${JSON.stringify(stored)}`);
  }
  if (stored.scheme !== expectedScheme) {
    throw new Error(`${label}: текст не совпал с вводом: ${JSON.stringify({
      expectedHead: expectedScheme.slice(0, 160),
      storedHead: String(stored.scheme ?? "").slice(0, 160),
      revision: stored.revision,
    })}`);
  }
}

export function assertStoredRevisionMatches(stored, expectedRevision, label = "storage") {
  if (!stored || stored.corrupt) {
    throw new Error(`${label}: битая или пустая запись ${JSON.stringify(stored)}`);
  }
  if (stored.revision !== expectedRevision) {
    throw new Error(`${label}: ревизия не совпала: ${JSON.stringify({
      expected: expectedRevision,
      stored: stored.revision,
    })}`);
  }
}

/** Связь r (ревизия редактора) и v (физическая запись v1) через обязательный журнал записи. */
export function assertDraftStorageLinksInputRevision(
  observe,
  inputRevision,
  stored,
  expectedScheme,
  label = "storage",
) {
  assertStoredSchemeMatchesInput(stored, expectedScheme, label);
  if (inputRevision == null || inputRevision === "") {
    throw new Error(`${label}: не задана ревизия ввода r`);
  }
  const attempts = observe?.writeAttempts ?? [];
  if (attempts.length === 0) {
    throw new Error(`${label}: нет журнала записи (session, r, vдо→vпосле)`);
  }
  const lastAttempt = attempts[attempts.length - 1];
  if (lastAttempt?.r == null || lastAttempt.r === "") {
    throw new Error(`${label}: журнал записи не содержит r редактора: ${JSON.stringify(lastAttempt)}`);
  }
  if (String(lastAttempt.r) !== String(inputRevision)) {
    throw new Error(`${label}: журнал записи r не совпал с ревизией редактора: ${JSON.stringify({
      expected: inputRevision,
      journalR: lastAttempt.r,
      storedV: stored?.revision,
    })}`);
  }
  if (stored?.revision !== lastAttempt.vAfter) {
    throw new Error(`${label}: v storage не совпала с журналом записи: ${JSON.stringify({
      storedV: stored?.revision,
      journalV: lastAttempt.vAfter,
    })}`);
  }
  if (lastAttempt.schemeAfter !== expectedScheme) {
    throw new Error(`${label}: журнал записи содержит другой текст`);
  }
  const reports = observe?.reportDraftCalls ?? [];
  if (reports.length === 0) {
    throw new Error(`${label}: нет журнала reportDraft`);
  }
}

/** Контроль ложного успеха: «успешная» запись со старым текстом должна провалиться. */
export function assertFalseStorageControl(stored, staleScheme, freshScheme) {
  if (stored?.scheme === staleScheme && freshScheme !== staleScheme) {
    return true;
  }
  return false;
}

export function counterDelta(before, after, key) {
  const left = before?.[key];
  const right = after?.[key];
  if (left === null || left === undefined || right === null || right === undefined) {
    return { delta: null, connected: false };
  }
  return { delta: right - left, connected: true };
}

/** Нулевая дельта fullTreeScans на main между снимками. */
export function assertMainFullTreeScansUnchanged(beforeMain, afterMain, label = "fullTreeScans") {
  const { delta, connected } = counterDelta(beforeMain, afterMain, "fullTreeScans");
  if (!connected) {
    throw new Error(`${label}: датчик fullTreeScans не подключён`);
  }
  if ((delta ?? 0) !== 0) {
    throw new Error(`${label}: fullTreeScans +${delta} > 0`);
  }
}

export function assertMainBudgetZeroWindow(beforeMain, afterMain, label) {
  for (const key of BUDGET_COUNTER_KEYS) {
    const { delta, connected } = counterDelta(beforeMain, afterMain, key);
    if (!connected) {
      throw new Error(`${label}: датчик ${key} не подключён`);
    }
    if ((delta ?? 0) !== 0) {
      throw new Error(`${label}: ${key} +${delta} > 0`);
    }
  }
}

export function assertLastWriteSource(observe, source, label = "запись") {
  const attempts = observe?.writeAttempts ?? [];
  const last = attempts.filter((row) => !String(row.key ?? "").endsWith(":recovery")).at(-1);
  if (!last || last.source !== source) {
    throw new Error(`${label}: ожидали source=${source}, получили ${JSON.stringify(last)}`);
  }
}

export function assertMainPathWithinBudget(before, after, label, limits = {}) {
  const {
    fullTreeScans = 0,
    projectSerializations = 0,
    topologyBuilds = null,
    configurationCheck = null,
    requireConnectedSensors = true,
  } = limits;
  for (const key of BUDGET_COUNTER_KEYS) {
    const { delta, connected } = counterDelta(before, after, key);
    if (!connected) {
      if (requireConnectedSensors) {
        throw new Error(`${label}: датчик ${key} не подключён`);
      }
      continue;
    }
    let ceiling = null;
    if (key === "fullTreeScans") ceiling = fullTreeScans;
    if (key === "projectSerializations") ceiling = projectSerializations;
    if (key === "topologyBuilds" && topologyBuilds != null) ceiling = topologyBuilds;
    if (key === "configurationCheck" && configurationCheck != null) ceiling = configurationCheck;
    if (ceiling == null) continue;
    if (delta > ceiling) {
      throw new Error(`${label}: ${key} +${delta} > ${ceiling}`);
    }
  }
}