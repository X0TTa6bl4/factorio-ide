/** Chromium: черновик configure с наблюдением autosave (BG-DRAFT). */

import { draftStorageKey } from "./draft-storage-key.mjs";
import { waitEditorTopologyPublished } from "../../browser/analysis-topology-readiness.mjs";
import { productionBrowserContextOptions } from "../../browser/editor-browser-profile.mjs";
import { CONFIGURE_PATH, HEAVY_DEBOUNCE_MS } from "./expected.mjs";
import { draftObserveInitScript } from "./observe.mjs";
import { constant as namedConstant, project, section } from "../publications/scenarios.mjs";

export function draftScenario() {
  return { source: "", everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
}

function constant(index, wire = "red_1") {
  return `Constant(
\tenabled: true,
\tred_output: ${wire},
\tsignals: [{ signal: Signal.Signals.signal_clock, constant: ${index} }]
)`;
}

export function manyConstants(count, wire = "red_1") {
  return Array.from({ length: count }, (_, index) => constant(index + 1, wire)).join("\n\n");
}

function ownerWireInScheme(sectionScheme, fallback = "red_1") {
  const match = sectionScheme.match(/red_output:\s*(red_\w+)/u);
  return match?.[1] ?? fallback;
}

function treeSection(id, type, name, sectionScheme, scenario, ownerWire, withOwner) {
  const wire = ownerWire ?? ownerWireInScheme(sectionScheme);
  const row = {
    id,
    type,
    name,
    scheme: sectionScheme,
    scenario,
  };
  if (withOwner) {
    row.networks = [{ name: wire, color: "red", ownerSectionId: id }];
  }
  return row;
}

function asDraftRecord(snapshot) {
  return {
    format: "f-logic-draft",
    version: 1,
    revision: 1,
    ...snapshot,
  };
}

/** Проект A из 0500: s1 global с constant a/red_1, s2 обычный с b/red_1. */
export function projectA() {
  return asDraftRecord(project(
    [
      section({
        id: "s1",
        type: "global-section",
        name: "A",
        scheme: namedConstant("a", "red_1", 1),
        networks: [{ name: "red_1", color: "red", ownerSectionId: "s1" }],
      }),
      section({
        id: "s2",
        type: "section",
        name: "B",
        scheme: namedConstant("b", "red_1", 2),
      }),
    ],
    "s1",
  ));
}

/** BG-DRAFT.03: s1 обычный red_1→s1, активный global s3 с x/y на red_9. */
export function projectDraft03() {
  return asDraftRecord(project(
    [
      section({
        id: "s1",
        type: "section",
        name: "A",
        scheme: namedConstant("a", "red_1", 1),
        networks: [{ name: "red_1", color: "red", ownerSectionId: "s1" }],
      }),
      section({
        id: "s3",
        type: "global-section",
        name: "Global",
        scheme: `${namedConstant("x", "red_9", 1)}\n\n${namedConstant("y", "red_9", 2)}`,
        networks: [{ name: "red_9", color: "red", ownerSectionId: "s3" }],
      }),
    ],
    "s3",
  ));
}

export function projectBOnly() {
  return asDraftRecord(project(
    [
      section({
        id: "s1",
        type: "section",
        name: "B",
        scheme: namedConstant("other", "green_7", 7),
      }),
    ],
    "s1",
  ));
}

export function multiDraft(scheme, activeId = "s1", ownerWire = null) {
  const scenario = draftScenario();
  const schemes = {
    s1: activeId === "s1" ? scheme : manyConstants(8),
    s2: activeId === "s2" ? scheme : manyConstants(8),
    s3: activeId === "s3" ? scheme : manyConstants(8),
  };
  const wire = ownerWire ?? ownerWireInScheme(scheme);
  const resolvedActive = activeId === "g1" ? "s3" : activeId;
  return {
    format: "f-logic-draft",
    version: 1,
    revision: 1,
    active: resolvedActive,
    scheme,
    scenario,
    tree: [
      treeSection("s1", "section", "A", schemes.s1, scenario, wire, resolvedActive === "s1"),
      treeSection("s2", "section", "B", schemes.s2, scenario, wire, resolvedActive === "s2"),
      treeSection("s3", "global-section", "Global", schemes.s3, scenario, wire, resolvedActive === "s3"),
    ],
  };
}

export async function installDraftObserve(context) {
  await context.addInitScript(draftObserveInitScript);
}

export async function openDraftPage(context, port, draft, options = {}) {
  const debounce = options.debounceMs ?? HEAVY_DEBOUNCE_MS;
  const page = await context.newPage();
  const draftKey = draftStorageKey(CONFIGURE_PATH);
  await page.addInitScript(({ key, body, debounceMs }) => {
    window.__topologyDebounceMs = debounceMs;
    delete window.__configAnalysisNoWorker;
    localStorage.setItem(key, body);
  }, { key: draftKey, body: JSON.stringify(draft), debounceMs: debounce });
  await page.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
  await waitEditorTopologyPublished(page, options.readyTimeoutMs ?? 45_000);
  const loaded = await page.locator("#document").inputValue();
  if (loaded !== draft.scheme) {
    throw new Error(`черновик не загружен: ${JSON.stringify(loaded.slice(0, 160))}`);
  }
  return page;
}

export function productionDraftContext(browser, viewport = { width: 1280, height: 900 }) {
  return browser.newContext(productionBrowserContextOptions({ viewport }));
}

export async function dispatchDocumentInput(page) {
  await page.locator("#document").evaluate((field) => {
    field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  });
}

export async function appendSpace(page) {
  await page.locator("#document").evaluate((area) => {
    area.focus();
    const end = area.value.length;
    area.setSelectionRange(end, end);
    area.setRangeText(" ", end, end, "end");
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: " " }));
  });
}

export async function replaceFirstPort(page, wire) {
  await page.locator("#document").evaluate((area, name) => {
    area.value = area.value.replace(/red_output: red_\d+/u, `red_output: ${name}`);
    area.focus();
    window.__flDraftObserve?.portInputs?.push({ at: Date.now(), wire: name });
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  }, wire);
}

export async function replaceNamedPort(page, constantName, wire) {
  const next = await page.locator("#document").evaluate((area, args) => {
    const pattern = new RegExp(`(constant ${args.constantName} = new Constant\\([\\s\\S]*?red_output: )red_\\d+`, "u");
    if (!pattern.test(area.value)) {
      throw new Error(`нет порта ${args.constantName}`);
    }
    window.__flDraftObserve?.portInputs?.push({ at: Date.now(), wire: args.wire, constant: args.constantName });
    return area.value.replace(pattern, `$1${args.wire}`);
  }, { constantName, wire });
  await page.locator("#document").fill(next);
}

export async function shortenNamedPort(page, constantName = "a") {
  const next = await page.locator("#document").evaluate((area, name) => {
    const pattern = new RegExp(`(constant ${name} = new Constant\\([\\s\\S]*?red_output: )red_\\d+`, "u");
    if (!pattern.test(area.value)) {
      throw new Error(`нет порта ${name}`);
    }
    return area.value.replace(pattern, "$1red_");
  }, constantName);
  await page.locator("#document").fill(next);
}

function sectionSchemeForNode(draft, node) {
  const activeId = draft.active ?? null;
  if (node.id === activeId && typeof draft.scheme === "string") {
    return draft.scheme;
  }
  return node.scheme ?? "";
}

function wireDeclaredInScheme(sectionScheme, wireName) {
  const escaped = wireName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`red_output:\\s*${escaped}\\b`, "u").test(sectionScheme);
}

/** Эталон владельца сети из текста схемы и дерева черновика (без памяти редактора). */
export function referenceNetworkOwner(draft, wireName) {
  const activeId = draft.active ?? null;
  const nodes = [...(draft.tree ?? [])];
  nodes.sort((left, right) => {
    if (left.id === activeId) return -1;
    if (right.id === activeId) return 1;
    return 0;
  });
  for (const node of nodes) {
    const sectionScheme = sectionSchemeForNode(draft, node);
    if (!wireDeclaredInScheme(sectionScheme, wireName) && !sectionScheme.includes(wireName)) {
      continue;
    }
    if (Array.isArray(node.networks)) {
      const network = node.networks.find((row) => row.name === wireName);
      if (network?.ownerSectionId) {
        return {
          wire: wireName,
          ownerSectionId: network.ownerSectionId,
          hostSectionId: node.id,
        };
      }
    }
    return {
      wire: wireName,
      ownerSectionId: node.id,
      hostSectionId: node.id,
    };
  }
  return null;
}

export async function readBridgeTelemetry(page) {
  return page.evaluate(() => {
    const bridge = window.__analysisEditorBridge;
    return {
      accepted: bridge?.readAcceptedRevision?.() ?? null,
      ready: bridge?.isReady?.() ?? false,
      pending: document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? null,
      telemetry: bridge?.controller?.readTelemetry?.() ?? null,
      journalLen: (bridge?.readJournal?.()?.requests ?? []).length,
    };
  });
}

/** BG-DRAFT.04 / BG-04: незавершённый порт обработан, новый граф не требуется. */
export async function waitIncompletePortHandled(page, deadlineMs = 30_000, options = {}) {
  const requireBridge = options.requireBridge !== false;
  try {
    await page.waitForFunction(({ needBridge }) => {
      const pending = document.__flProjectAnalysisMetrics?.pendingTopology?.();
      const state = document.querySelector("#document-state")?.textContent ?? "";
      const unsuitable = /незаверш|непригод|unavailable|ошиб/i.test(state);
      if (needBridge) {
        if (pending !== false) return false;
        return Boolean(window.__analysisEditorBridge);
      }
      if (unsuitable) return true;
      if (pending === false) return true;
      return false;
    }, { needBridge: requireBridge }, { timeout: deadlineMs, polling: 50 });
  } catch (error) {
    const probe = await page.evaluate(() => ({
      pending: document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? null,
      bridgeInstalled: Boolean(window.__analysisEditorBridge),
      bridgeReady: window.__analysisEditorBridge?.isReady?.() ?? null,
      documentState: document.querySelector("#document-state")?.textContent ?? "",
      fragment: document.querySelector("#document")?.value?.match(/red_output:\s*red_\d*/u)?.[0] ?? null,
    }));
    throw new Error(`${error.message} lastWaitProbe=${JSON.stringify(probe)}`);
  }
}

export async function readEditorInputRevision(page, pathname = CONFIGURE_PATH) {
  const key = draftStorageKey(pathname);
  try {
    await page.waitForFunction(() => {
      const statusRev = document.querySelector("#editor-status")?.dataset?.revision;
      if (statusRev != null && statusRev !== "") return true;
      const outbound = globalThis.__flWorkerMessageProbe?.outbound ?? [];
      return outbound.some((row) => row.kind === "check-section" && row.revision != null && row.revision !== "");
    }, undefined, { timeout: 8_000 });
  } catch {
    /* ревизия редактора может остаться недоступной — вызывающий проверяет null */
  }
  return page.evaluate((storageKey) => {
    const statusRev = document.querySelector("#editor-status")?.dataset?.revision;
    if (statusRev != null && statusRev !== "") return statusRev;
    const editorRows = window.__flDraftObserve?.editorRevisions ?? [];
    for (let index = editorRows.length - 1; index >= 0; index -= 1) {
      if (editorRows[index]?.revision != null && editorRows[index].revision !== "") {
        return editorRows[index].revision;
      }
    }
    const outbound = globalThis.__flWorkerMessageProbe?.outbound ?? [];
    for (let index = outbound.length - 1; index >= 0; index -= 1) {
      const row = outbound[index];
      if (row.kind === "check-section" && row.revision != null && row.revision !== "") {
        return row.revision;
      }
    }
    const rows = window.__flDraftObserve?.inputRevisionTargets ?? [];
    for (let index = rows.length - 1; index >= 0; index -= 1) {
      const row = rows[index];
      if ((row.storageKey === storageKey || row.storageKey == null) && row.editorRevision != null) {
        return row.editorRevision;
      }
    }
    return null;
  }, key);
}

export async function readWorkerHeavyStarts(page) {
  return page.evaluate(() => {
    const probe = globalThis.__flWorkerMessageProbe;
    const outbound = probe?.outbound ?? [];
    return outbound.filter((row) => row.kind === "inspect-project");
  });
}

export { readPackagingOutbound as readWorkerDraftPackagingOutbound, waitForPackagingOutbound as waitForDraftPackagingOutbound } from "./packaging.mjs";

export async function dispatchPagehide(page) {
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
  });
}

/** Блокировать только запись :recovery (BG-DRAFT.04c). */
export async function installRecoveryWriteFailure(context) {
  await context.addInitScript(() => {
    if (window.__flRecoveryWriteGuard) return;
    window.__flRecoveryWriteGuard = true;
    const original = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (key, value) => {
      if (typeof key === "string" && key.endsWith(":recovery")) {
        throw new DOMException("QuotaExceededError", "QuotaExceededError");
      }
      return original(key, value);
    };
  });
}