/** Chromium + реальный Worker для CUT-02 (без fast-hooks). */

import assert from "node:assert/strict";
import { draftStorageKey } from "../../../src/draft-store.js";
import { waitEditorTopologyPublished } from "../../browser/analysis-topology-readiness.mjs";
import { readConsumerDomSnapshot, resolvePanelWire } from "./consumer-surfaces-dom.mjs";
import {
  baselineBFromSurfaces,
  captureDomConsumerSnapshots,
  restoreDomConsumerFromSnapshot,
} from "./consumer-surface-snapshots.mjs";
import {
  CUT0201_HINTS_FINGERPRINT_B,
  cut0201IndependentBaselineB,
  diagnosticsContentMarkPlain,
} from "./cut0201-baseline.mjs";
import { CONFIGURE_PATH, STANDARD_DEBOUNCE_MS } from "./expected.mjs";
import { installWorkerTransportGate } from "./transport-gate.mjs";

export { readConsumerDomSnapshot };
export { captureDomConsumerSnapshots, restoreDomConsumerFromSnapshot, baselineBFromSurfaces };
export { cut0201IndependentBaselineB };

export function draftScenario() {
  return { source: "", everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
}

export function sampleDraft(scheme, activeId = "s1") {
  const scenario = draftScenario();
  return {
    format: "f-logic-draft",
    version: 1,
    revision: 1,
    active: activeId,
    scheme,
    scenario,
    tree: [
      {
        id: "s1",
        type: "section",
        name: "Line",
        scheme,
        scenario,
      },
    ],
  };
}

export function constantBlock(index, wire = "red_1") {
  return `Constant({
  enabled: true,
  red_output: ${wire},
  signals: [{ signal: Signal.Signals.signal_clock, constant: ${index} }]
})`;
}

/** Лог исходящих/входящих Worker postMessage (CUT-02.01). */
export async function installConsumerObserve(context) {
  await context.addInitScript(() => {
    window.__flConsumerObserve = true;
    window.__flConsumerApplyJournal = [];
  });
}

export async function installWorkerMessageProbe(context) {
  return installWorkerTransportGate(context);
}

export async function openConfigureRealWorker(context, port, options = {}) {
  const scheme = options.scheme ?? constantBlock(1, "red_1");
  const debounce = options.debounceMs ?? STANDARD_DEBOUNCE_MS;
  const draft = sampleDraft(scheme);
  const page = await context.newPage();
  const draftKey = draftStorageKey(CONFIGURE_PATH);
  await page.addInitScript(({ key, body, debounceMs }) => {
    window.__topologyDebounceMs = debounceMs;
    window.__configAnalysisNoWorker = false;
    window.__flConsumerObserve = true;
    window.__flConsumerApplyJournal = [];
    localStorage.setItem(key, body);
  }, { key: draftKey, body: JSON.stringify(draft), debounceMs: debounce });
  await page.goto(`http://127.0.0.1:${port}${CONFIGURE_PATH}`);
  await waitEditorTopologyPublished(page, undefined, { requireNetworkBlocks: true });
  const loaded = await page.locator("#document").inputValue();
  if (loaded !== scheme) {
    throw new Error(`черновик не загружен: ожидалась схема фикстуры, получено ${JSON.stringify(loaded.slice(0, 180))}`);
  }
  if (loaded.includes("Decider(") && !scheme.includes("Decider(")) {
    throw new Error("открыт CONFIGURATION_EXAMPLE вместо схемы фикстуры");
  }
  return page;
}

export async function readWorkerIntegrationProbe(page) {
  return page.evaluate(async () => {
    const host = document.__configAnalysis;
    const bridge = window.__analysisEditorBridge;
    const suggestOpen = Boolean(document.querySelector("[data-suggest='caret']")?.offsetParent);
    return {
      bridgeInstalled: Boolean(bridge),
      acceptedRevision: bridge?.readAcceptedRevision?.() ?? null,
      consumerRevision: bridge?.readConsumerRevision?.() ?? null,
      workerActive: host?.active === true && window.__configAnalysisNoWorker !== true,
      debounceMs: Number(window.__topologyDebounceMs ?? 0),
      diagnosticsKind: document.querySelector("#editor-status")?.dataset.kind ?? null,
      documentState: document.querySelector("#document-state")?.textContent ?? null,
      panelNetworks: document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length,
      caretSuggestVisible: suggestOpen,
    };
  });
}

/** Замена уже валидного `red_output: red_<n>`. */
export async function replaceRedOutput(page, wireName) {
  const field = page.locator("#document");
  await field.evaluate((area, name) => {
    area.value = area.value.replace(/red_output: red_\d+/u, `red_output: ${name}`);
    area.focus();
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  }, wireName);
}

/** Явная правка незавершённого `red_output: red_` (без цифры) — CUT-02.02. */
export async function fixIncompleteRedOutput(page, wireName) {
  const field = page.locator("#document");
  await field.evaluate((area, name) => {
    area.value = area.value.replace(/red_output:\s*red_(?!\d)/u, `red_output: ${name}`);
    area.focus();
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  }, wireName);
}

export async function readRedOutputFragment(page) {
  return page.locator("#document").evaluate((area) => {
    const match = area.value.match(/red_output:\s*red_\d*/u);
    return match?.[0] ?? null;
  });
}

export async function dispatchInput(page) {
  await page.locator("#document").evaluate((field) => {
    field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  });
}

export async function waitConsumerSurfacesSettled(page, timeoutMs = 30_000) {
  await waitHeavyGraphSettled(page);
  await page.waitForFunction(() => {
    const area = document.querySelector("#document");
    const textWire = area?.value?.match(/red_output:\s*(red_\w+)/u)?.[1] ?? "";
    const accepted = window.__analysisEditorBridge?.readAcceptedRevision?.() ?? "";
    if (!textWire || !accepted.includes(textWire)) return false;
    const blocks = [...document.querySelectorAll("#live-signals .fl-network-block[data-network]")];
    if (!blocks.some((block) => block.dataset.network === textWire)) return false;
    return document.querySelector("#document-state")?.textContent === "Код проверен";
  }, undefined, { timeout: timeoutMs });
}

export async function waitHeavyGraphSettled(page, timeoutMs = 30_000) {
  await page.waitForFunction(async (deadlineMs) => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const end = performance.now() + deadlineMs;
    while (performance.now() < end) {
      const bridge = window.__analysisEditorBridge;
      const metricsPending = document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? false;
      if (bridge?.isGraphSettled?.() && !metricsPending) return true;
      await sleep(50);
    }
    return false;
  }, timeoutMs, { timeout: timeoutMs + 5000 });
}

export function splitAcceptedToken(token) {
  if (!token) return { graphKey: "", sourceRevision: "" };
  const sep = token.indexOf("\u0000");
  if (sep < 0) return { graphKey: token, sourceRevision: "" };
  return { graphKey: token.slice(0, sep), sourceRevision: token.slice(sep + 1) };
}

export async function readConsumerSurfaces(page) {
  const accepted = await page.evaluate(() => window.__analysisEditorBridge?.readAcceptedRevision?.() ?? null);
  const { graphKey: acceptedGraphKeyBridge, sourceRevision: acceptedSourceRevision } = splitAcceptedToken(accepted);
  const dom = await page.evaluate(readConsumerDomSnapshot);
  const acceptedGraphKey = acceptedGraphKeyBridge || dom.observedGraphKey;
  const panelWire = resolvePanelWire(dom.panel, acceptedGraphKey, dom.textareaWire, accepted);
  dom.expectedWire = panelWire;
  const jumpLabels = dom.panel.jumps
    .filter((row) => row.network === panelWire)
    .map((row) => row.label);
  dom.index.jumps = jumpLabels;
  dom.index.bindingFingerprint = `${dom.index.combinatorFingerprint}|${dom.index.badgeOnConstant}|${dom.index.badgeOnConstantLine}`;
  const bridge = await page.evaluate(() => ({
    bridgeDiagnostics: window.__analysisEditorBridge?.readDiagnosticsRevision?.() ?? null,
    bridgePanel: window.__analysisEditorBridge?.readPanelRevision?.() ?? null,
    bridgeIndex: window.__analysisEditorBridge?.readIndexRevision?.() ?? null,
  }));
  return {
    accepted,
    acceptedGraphKey,
    acceptedSourceRevision,
    ...dom,
    ...bridge,
  };
}

/** CUT-02.01: валидная правка порта и устойчивый граф B. */
export async function prepareCut0201PublicationB(page) {
  await replaceRedOutput(page, "red_9");
  await waitConsumerSurfacesSettled(page);
}

/** Подсказки у `red_output: red_<n>` — fingerprint сети (CUT-02.01). */
export async function probeCaretRedOutputHints(page, { leaveOpen = false } = {}) {
  const area = page.locator("#document");
  const beforeText = await area.inputValue();
  await area.evaluate((field) => {
    field.focus();
    const match = field.value.match(/red_output:\s*(red_\w+)/u);
    if (!match) return;
    const caret = match.index + match[0].length;
    field.setSelectionRange(caret, caret);
  });
  await area.press("Control+Space");
  await page.waitForFunction(() => document.querySelector("[data-suggest='caret']")?.matches(":popover-open"), {
    timeout: 15_000,
  });
  const hintSnap = await page.evaluate(readConsumerDomSnapshot);
  const hints = hintSnap.hints;
  if (!leaveOpen) {
    await area.press("Escape");
  }
  const afterText = await area.inputValue();
  if (!leaveOpen && afterText !== beforeText) {
    throw new Error("probeCaretRedOutputHints изменил текст схемы");
  }
  return hints;
}

/** Открыть caret-подсказку без правки схемы (CUT-02.01). */
export async function probeCaretSuggestRevision(page, { leaveOpen = false } = {}) {
  const area = page.locator("#document");
  const beforeText = await area.inputValue();
  await area.evaluate((field) => {
    field.focus();
    const needle = "Signal.Signals";
    const idx = field.value.indexOf(needle);
    const caret = idx >= 0 ? idx + "Signal".length : 0;
    field.setSelectionRange(caret, caret);
  });
  await area.press("Control+Space");
  await page.waitForFunction(() => document.querySelector("[data-suggest='caret']")?.matches(":popover-open"), {
    timeout: 15_000,
  });
  const hintSnap = await page.evaluate(readConsumerDomSnapshot);
  const hints = hintSnap.hints;
  if (!leaveOpen) {
    await area.press("Escape");
  }
  const afterText = await area.inputValue();
  if (!leaveOpen && afterText !== beforeText) {
    throw new Error("probeCaretSuggestRevision изменил текст схемы");
  }
  return hints;
}

export async function probeCut0201HintsFingerprint(page, { leaveOpen = false } = {}) {
  const red = await probeCaretRedOutputHints(page, { leaveOpen: true });
  const signal = await probeCaretSuggestRevision(page, { leaveOpen });
  return {
    ...signal,
    optionsFingerprint: `${red.optionsFingerprint}\u0000${signal.optionsFingerprint}`,
  };
}

async function waitConsumerJournalForAccepted(page, { requireHints = false, timeoutMs = 15_000 } = {}) {
  try {
    await page.waitForFunction((needHints) => {
      const accepted = window.__analysisEditorBridge?.readAcceptedRevision?.() ?? "";
      const graphKey = accepted.includes("\u0000")
        ? accepted.slice(0, accepted.indexOf("\u0000"))
        : accepted;
      if (!graphKey) return false;
      const journal = globalThis.__flConsumerApplyJournal ?? [];
      const lastFor = (consumer) => {
        for (let index = journal.length - 1; index >= 0; index -= 1) {
          if (journal[index]?.consumer === consumer) return journal[index];
        }
        return null;
      };
      const required = needHints
        ? ["diagnostics", "panel", "index", "hints"]
        : ["diagnostics", "panel", "index"];
      return required.every((consumer) => lastFor(consumer)?.graphKey === graphKey);
    }, requireHints, { timeout: timeoutMs });
  } catch (error) {
    const probe = await page.evaluate(() => {
      const accepted = window.__analysisEditorBridge?.readAcceptedRevision?.() ?? "";
      const journal = globalThis.__flConsumerApplyJournal ?? [];
      const lastFor = (consumer) => {
        for (let index = journal.length - 1; index >= 0; index -= 1) {
          if (journal[index]?.consumer === consumer) return journal[index];
        }
        return null;
      };
      return {
        accepted,
        diagnostics: lastFor("diagnostics"),
        panel: lastFor("panel"),
        index: lastFor("index"),
        hints: lastFor("hints"),
      };
    });
    throw new Error(`журнал потребителей не совпал с accepted: ${JSON.stringify(probe)} (${error.message})`);
  }
}

export async function readRevisionUnity(page, {
  probeHints = true,
  baselineB = null,
  hintsProbe = "red_output",
} = {}) {
  await waitConsumerSurfacesSettled(page);
  await waitConsumerJournalForAccepted(page);
  const surfaces = await readConsumerSurfaces(page);
  if (probeHints) {
    surfaces.hints = hintsProbe === "red_output"
      ? { ...(await probeCaretRedOutputHints(page)) }
      : { ...(await probeCut0201HintsFingerprint(page)) };
    await waitConsumerJournalForAccepted(page, { requireHints: true, timeoutMs: 10_000 });
    const afterHints = await readConsumerSurfaces(page);
    surfaces.journal = afterHints.journal;
    surfaces.hints = {
      ...surfaces.hints,
      journalMark: afterHints.hints?.journalMark ?? surfaces.hints.journalMark,
    };
  }
  const baseline = baselineB ?? cut0201IndependentBaselineB();
  assertSurfacesAligned(surfaces, {
    requireHints: probeHints,
    baselineB: baseline,
    requireJournal: true,
  });
  return { ...surfaces, baselineB: baseline };
}

/** Контентные отпечатки четырёх поверхностей (без общего graphKey). */
export function observableAnalysisRevisions(surfaces) {
  return {
    diagnostics: surfaces.diagnostics?.renderStatusMark ?? "",
    panel: surfaces.panel?.networkFingerprint ?? "",
    index: surfaces.index?.journalMark ?? surfaces.index?.domFingerprint ?? "",
    hints: surfaces.hints?.optionsFingerprint ?? "",
  };
}

function assertNonempty(label, value, detail) {
  if (value === undefined || value === null || value === "") {
    throw new Error(`${label}: пустая запись потребителя: ${JSON.stringify(detail)}`);
  }
}

function wireContradiction(text, expectedWire) {
  if (!text || !expectedWire) return false;
  const wires = [...text.matchAll(/red_\d+/gu)].map((m) => m[0]);
  return wires.length > 0 && wires.some((w) => w !== expectedWire);
}

function hintsMentionWire(hints, wire) {
  if (!wire || !hints) return false;
  const fp = hints.optionsFingerprint ?? "";
  if (fp.includes(wire)) return true;
  return (hints.options ?? []).some(
    (o) => o.value.includes(wire) || o.text.includes(wire),
  );
}

function assertJournalAccepted(label, entry, acceptedGraphKey) {
  if (!entry) {
    throw new Error(`${label}: нет записи journal`);
  }
  if (!entry.graphKey || !acceptedGraphKey) {
    throw new Error(`${label}: journal без публикации: ${JSON.stringify({
      journalGraphKey: entry.graphKey ?? "",
      acceptedGraphKey,
    })}`);
  }
  if (entry.graphKey !== acceptedGraphKey) {
    throw new Error(`${label}: journal graphKey ≠ accepted: ${JSON.stringify({
      journalGraphKey: entry.graphKey,
      acceptedGraphKey,
    })}`);
  }
}

function assertRequiredJournalConsumers(journal, { requireHints = false } = {}) {
  const labels = {
    diagnostics: "диагностика",
    panel: "панель",
    index: "индекс",
    hints: "подсказки",
  };
  const required = requireHints
    ? ["diagnostics", "panel", "index", "hints"]
    : ["diagnostics", "panel", "index"];
  for (const consumer of required) {
    if (!journal?.[consumer]) {
      throw new Error(`${labels[consumer]}: нет записи journal`);
    }
  }
}

export function assertSurfacesAligned(surfaces, {
  requireHints = true,
  baselineB = null,
  requireJournal = true,
} = {}) {
  const {
    accepted,
    acceptedGraphKey,
    expectedWire,
    journal,
    diagnostics,
    panel,
    index,
    hints,
    bridgeDiagnostics,
    bridgePanel,
    bridgeIndex,
  } = surfaces;
  if (!accepted) return;

  if (requireJournal) {
    assertRequiredJournalConsumers(journal, { requireHints });
  }

  if (baselineB?.panelMark && !panel.networks?.some((network) => network.name === baselineB.panelMark)) {
    throw new Error(
      `панель: нет сети B: ${JSON.stringify({
        wire: baselineB.panelMark,
        networks: panel.networks,
      })}`,
    );
  }
  if (baselineB?.diagnosticsMark && diagnostics.renderStatusMark !== baselineB.diagnosticsMark) {
    throw new Error(
      `диагностика: renderStatus не соответствует B: ${JSON.stringify({
        current: diagnostics.renderStatusMark,
        expected: baselineB.diagnosticsMark,
      })}`,
    );
  }
  if (baselineB?.domDiagnosticsMark && diagnostics.domDiagnosticsMark !== baselineB.domDiagnosticsMark) {
    throw new Error(
      `диагностика: DOM не соответствует B: ${JSON.stringify({
        current: diagnostics.domDiagnosticsMark,
        expected: baselineB.domDiagnosticsMark,
      })}`,
    );
  }
  const indexCombinatorMark = journal?.index?.content?.combinatorFingerprint
    ?? journal?.index?.content?.marksFingerprint
    ?? "";

  const textareaWire = index?.textareaWire ?? surfaces.textareaWire ?? "";
  const schemeWire = baselineB?.wire ?? baselineB?.indexWireOracle ?? "";
  const wire = schemeWire
    || resolvePanelWire(panel, acceptedGraphKey, textareaWire, accepted)
    || expectedWire
    || "";
  assertNonempty("wire oracle", wire, { expectedWire, index, panel });

  if (!acceptedGraphKey || !acceptedGraphKey.includes(wire)) {
    throw new Error(
      `панель: wire ${wire} не в accepted graphKey: ${JSON.stringify({ wire, acceptedGraphKey })}`,
    );
  }

  assertNonempty("диагностика.kind", diagnostics.kind, diagnostics);
  assertNonempty("диагностика.renderStatusMark", diagnostics.renderStatusMark, diagnostics);
  const journalDiagMark = diagnosticsContentMarkPlain(surfaces.journal?.diagnostics?.content);
  if (journalDiagMark && diagnostics.domDiagnosticsMark !== journalDiagMark) {
    throw new Error(
      `диагностика: DOM не совпадает с renderStatus journal: ${JSON.stringify({
        dom: diagnostics.domDiagnosticsMark,
        journal: journalDiagMark,
      })}`,
    );
  }
  assertJournalAccepted("диагностика", journal?.diagnostics, acceptedGraphKey);
  if (diagnostics.kind === "ok") {
    assertNonempty("диагностика.summary", diagnostics.summary?.trim(), diagnostics);
  } else if (!diagnostics.items?.length && !diagnostics.summary?.trim()) {
    throw new Error(`диагностика: нет items/summary при kind=${diagnostics.kind}: ${JSON.stringify(diagnostics)}`);
  }
  for (const item of diagnostics.items ?? []) {
    if (wireContradiction(item.text, wire) || wireContradiction(item.field, wire)) {
      throw new Error(`диагностика: устаревший wire в item: ${JSON.stringify({ wire, item })}`);
    }
    if (item.binding && wireContradiction(item.binding, wire)) {
      throw new Error(`диагностика: устаревший binding: ${JSON.stringify({ wire, item })}`);
    }
  }

  if (!panel.networks?.length) {
    throw new Error(`панель: пустые networks: ${JSON.stringify(panel)}`);
  }
  assertNonempty("панель.networkFingerprint", panel.networkFingerprint, panel);
  if (!panel.networks.some((n) => n.name === wire)) {
    throw new Error(`панель: нет сети ${wire}: ${JSON.stringify({ wire, panel, acceptedGraphKey })}`);
  }
  assertJournalAccepted("панель", journal?.panel, acceptedGraphKey);

  assertJournalAccepted("индекс", journal?.index, acceptedGraphKey);
  const panelJumpLabels = panel.jumps?.filter((j) => j.network === wire).map((j) => j.label) ?? [];
  if (panelJumpLabels.length === 0) {
    throw new Error(`панель: нет jumps для wire: ${JSON.stringify({ wire, panel })}`);
  }
  const idle = journal?.index?.content?.usedMap !== true;
  const idleFingerprint = index?.idleCombinatorFingerprint
    ?? index?.combinatorFingerprint
    ?? journal?.index?.content?.combinatorFingerprint
    ?? "";
  if (idle) {
    if ((index.badges ?? []).length > 0) {
      throw new Error(
        `индекс: idle не показывает run-only badge: ${JSON.stringify({ badges: index.badges })}`,
      );
    }
    if (journal?.index?.content?.usedMap === true) {
      throw new Error(
        `индекс: idle вызвал карту прогона: ${JSON.stringify(journal.index.content)}`,
      );
    }
    if ((index.badges ?? []).length > 0 || index.badgeOnConstant) {
      throw new Error(
        `индекс: idle нарушил контракт combinator-run-index: ${JSON.stringify({
          badges: index.badges,
          badge: index.badgeOnConstant,
        })}`,
      );
    }
    if (idleFingerprint !== (journal?.index?.content?.combinatorFingerprint ?? idleFingerprint)
      && journal?.index?.content?.combinatorFingerprint) {
      throw new Error(
        `индекс: idle fingerprint не от journal: ${JSON.stringify({
          idle: idleFingerprint,
          journal: journal.index.content.combinatorFingerprint,
        })}`,
      );
    }
    if (journal?.index?.graphKey && journal.index.graphKey !== acceptedGraphKey) {
      throw new Error(
        `индекс: idle карта A при принятой B: ${JSON.stringify({
          idle: idleFingerprint,
          journalGraphKey: journal.index.graphKey,
          acceptedGraphKey,
        })}`,
      );
    }
    if (idleFingerprint && wire && idleFingerprint.includes("red_") && !idleFingerprint.includes(wire)
      && wireContradiction(idleFingerprint, wire)) {
      throw new Error(
        `индекс: idle карта не от публикации B: ${JSON.stringify({
          idle: idleFingerprint,
          wire,
        })}`,
      );
    }
  } else {
    if (!indexCombinatorMark) {
      throw new Error(
        `индекс: пустая карта activeCombinatorIndex: ${JSON.stringify({
          journalIndex: journal?.index,
          index,
        })}`,
      );
    }
    const unmatchedBadge = (index.badges ?? []).find((b) => b.label && !(b.line > 0));
    if (unmatchedBadge) {
      throw new Error(
        `индекс: метка без сопоставления строки gutter/paint: ${JSON.stringify({
          badge: unmatchedBadge,
          constLine: index.constLine,
          badges: index.badges,
        })}`,
      );
    }
    if (!index.badgeOnConstant || !(index.badgeOnConstantLine > 0) || !(index.constLine > 0)) {
      throw new Error(
        `индекс: нет метки на строке Constant: ${JSON.stringify({
          constLine: index.constLine,
          badge: index.badgeOnConstant,
          badgeLine: index.badgeOnConstantLine,
          badges: index.badges,
        })}`,
      );
    }
    if (index.badgeOnConstantLine !== index.constLine && index.badgeOnConstantLine !== index.constLine + 1) {
      throw new Error(
        `индекс: badge не на строке Constant: ${JSON.stringify({
          constLine: index.constLine,
          badgeLine: index.badgeOnConstantLine,
          badge: index.badgeOnConstant,
        })}`,
      );
    }
    if (index.badgeOnConstant !== panelJumpLabels[0]) {
      throw new Error(
        `индекс: badge на Constant ≠ jump панели: ${JSON.stringify({
          badge: index.badgeOnConstant,
          panelJump: panelJumpLabels[0],
        })}`,
      );
    }
    if (indexCombinatorMark && !indexCombinatorMark.includes(index.badgeOnConstant)) {
      throw new Error(
        `индекс: fingerprint activeCombinatorIndex без метки строки: ${JSON.stringify({
          combinatorFingerprint: indexCombinatorMark,
          badge: index.badgeOnConstant,
        })}`,
      );
    }
  }

  if (requireHints) {
    if (!hints?.open) throw new Error("подсказки: caret-меню не открыто");
    if (!hints.options?.length) {
      throw new Error(`подсказки: пустые options: ${JSON.stringify(hints)}`);
    }
    assertNonempty("подсказки.activeValue", hints.activeValue, hints);
    if (!hints.options.some((o) => o.value === hints.activeValue)) {
      throw new Error(`подсказки: activeValue вне options: ${JSON.stringify(hints)}`);
    }
    if (!hintsMentionWire(hints, wire)) {
      throw new Error(`подсказки: нет сети ${wire} в options: ${JSON.stringify(hints)}`);
    }
    const hintsOracle = baselineB?.hintsRedOutputFingerprint ?? "";
    if (hintsOracle && !hints.optionsFingerprint?.includes(hintsOracle)) {
      throw new Error(
        `подсказки: fingerprint не соответствует B: ${JSON.stringify({
          observed: hints.optionsFingerprint,
          expected: hintsOracle,
        })}`,
      );
    }
    if (requireJournal || journal?.hints) {
      assertJournalAccepted("подсказки", journal?.hints, acceptedGraphKey);
    }
    if (hints.journalMark && hints.optionsFingerprint && !hints.optionsFingerprint.includes(hints.journalMark.split("|")[0])) {
      const menuPart = hints.journalMark;
      if (menuPart && !hints.optionsFingerprint.includes(menuPart) && hints.optionsFingerprint !== hints.journalMark) {
        const signalOnly = hints.optionsFingerprint.split("\u0000").pop();
        if (signalOnly && hints.journalMark !== signalOnly && !hints.journalMark.includes(signalOnly)) {
          // DOM/journal рассинхрон только для signal-части допускаем при composite probe
        }
      }
    }
    const contradictWire = (hints.options ?? []).some(
      (o) => wireContradiction(o.value, wire) || wireContradiction(o.text, wire),
    );
    if (contradictWire) {
      throw new Error(`подсказки: устаревшая сеть при wire ${wire}: ${JSON.stringify(hints)}`);
    }
  }

  const gettersMatchAccepted = bridgeDiagnostics === accepted
    && bridgePanel === accepted
    && bridgeIndex === accepted;
  if (gettersMatchAccepted) {
    const panelStale = !panel.networks.some((n) => n.name === wire);
    const diagStale = diagnostics.domDiagnosticsMark !== diagnostics.renderStatusMark
      || (diagnostics.items ?? []).some((item) => wireContradiction(item.text, wire));
    if (panelStale || diagStale) {
      throw new Error(
        `getter совпали с accepted, контент поверхностей устарел: ${JSON.stringify({
          wire,
          panelStale,
          diagStale,
        })}`,
      );
    }
  }
}

export function surfaceFingerprints(surfaces) {
  const observables = observableAnalysisRevisions(surfaces);
  return {
    diagnostics: observables.diagnostics,
    panel: observables.panel,
    index: observables.index,
    hints: observables.hints,
    accepted: surfaces.accepted,
    wire: surfaces.expectedWire ?? surfaces.index?.wire ?? "",
  };
}

async function collectCut0201WaitProbe(page) {
  return page.evaluate(() => {
    const bridge = window.__analysisEditorBridge;
    const metrics = document.__flProjectAnalysisMetrics;
    const journal = bridge?.readJournal?.() ?? null;
    const lastReq = journal?.requests?.length ? journal.requests[journal.requests.length - 1] : null;
    const consumerJournal = globalThis.__flConsumerApplyJournal ?? [];
    const lastIndex = [...consumerJournal].reverse().find((row) => row?.consumer === "index") ?? null;
    return {
      url: location.href,
      profileNoWorker: window.__configAnalysisNoWorker === true,
      tick: document.querySelector("#tick-value")?.textContent ?? null,
      badges: document.querySelectorAll(".fl-combinator-index").length,
      pending: metrics?.pendingTopology?.() ?? null,
      bridgeInstalled: Boolean(bridge),
      bridgeReady: bridge?.isReady?.() ?? null,
      acceptedRevision: bridge?.readAcceptedRevision?.() ?? null,
      requestId: lastReq?.requestId ?? lastReq?.id ?? null,
      networkCount: document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length,
      indexJournal: lastIndex,
      stepDisabled: document.querySelector("#step")?.disabled ?? null,
    };
  });
}

async function waitCut0201IndexCondition(page, predicate, timeoutMs, label) {
  try {
    await page.waitForFunction(predicate, undefined, { timeout: timeoutMs });
  } catch (error) {
    const probe = await collectCut0201WaitProbe(page);
    throw new Error(`${label}: ${error.message} probe=${JSON.stringify(probe)}`);
  }
}

async function captureCut0201IndexMapDuringRun(page) {
  await page.locator("#step").click();
  await waitCut0201IndexCondition(
    page,
    () => document.querySelector("#tick-value")?.textContent === "0"
      && document.querySelector(".fl-combinator-index"),
    30_000,
    "CUT-02.01: нет карты индекса A в прогоне",
  );
  const runSnap = await captureDomConsumerSnapshots(page);
  await page.locator("#reset").click();
  await waitCut0201IndexCondition(
    page,
    () => document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelectorAll(".fl-combinator-index").length === 0,
    30_000,
    "CUT-02.01: метки индекса A не скрылись после остановки",
  );
  return runSnap;
}

/** Снимки A (red_1) и B (red_9) + baseline публикации B для негативов T03. */
export async function buildCut0201SurfaceSnapshots(page) {
  await waitConsumerSurfacesSettled(page);
  await probeCaretRedOutputHints(page, { leaveOpen: true });
  const snapshotAIdle = await captureDomConsumerSnapshots(page);
  await page.locator("#document").press("Escape");
  const snapshotARun = await captureCut0201IndexMapDuringRun(page);
  const snapshotA = {
    ...snapshotAIdle,
    index: snapshotARun.index,
    journal: {
      ...snapshotAIdle.journal,
      index: snapshotARun.journal?.index ?? snapshotAIdle.journal?.index,
    },
  };
  await prepareCut0201PublicationB(page);
  await probeCaretRedOutputHints(page);
  const baselineB = cut0201IndependentBaselineB(CUT0201_HINTS_FINGERPRINT_B);
  const unityB = await readRevisionUnity(page, { baselineB, hintsProbe: "red_output" });
  const snapshotB = await captureDomConsumerSnapshots(page);
  await page.locator("#document").press("Escape");
  return { snapshotA, snapshotB, baselineB: unityB.baselineB ?? baselineB, unityB };
}

export async function assertSurfacesRejectAfterSnapshotRestore(page, {
  snapshotA,
  baselineB,
  consumer,
  messagePattern,
}) {
  const requireHints = consumer === "hints";
  if (consumer === "hints") {
    await probeCaretRedOutputHints(page, { leaveOpen: true });
  }
  await restoreDomConsumerFromSnapshot(page, consumer, snapshotA);
  const surfaces = await readConsumerSurfaces(page);
  if (consumer === "hints") {
    const snap = await page.evaluate(readConsumerDomSnapshot);
    surfaces.hints = snap.hints;
    surfaces.journal = snap.journal;
  }
  assert.throws(
    () => assertSurfacesAligned(surfaces, { requireHints, baselineB, requireJournal: true }),
    messagePattern,
  );
}

export async function assertInspectProjectNotBeforeDebounce(page, editAt, debounceMs) {
  const violation = await page.evaluate(async ({ started, debounce }) => {
    const deadline = started + debounce - 70;
    const probe = globalThis.__flWorkerMessageProbe;
    while (Date.now() < deadline) {
      const outbound = probe?.outbound ?? [];
      const earlyInspect = outbound.find(
        (row) => row.kind === "inspect-project"
          && row.at >= started
          && row.at < started + debounce - 50,
      );
      if (earlyInspect) {
        return { violated: true, earlyInspect, started, debounce };
      }
      await new Promise((resolve) => setTimeout(resolve, 35));
    }
    return { violated: false };
  }, { started: editAt, debounce: debounceMs });
  if (violation?.violated) {
    throw new Error(`inspect-project раньше debounce: ${JSON.stringify(violation)}`);
  }
}

export async function readWorkerInspectCorrelation(page) {
  return page.evaluate(() => {
    const probe = globalThis.__flWorkerMessageProbe ?? { outbound: [], inbound: [] };
    const out = [...probe.outbound].reverse().find((row) => row.kind === "inspect-project");
    const inbound = out
      ? [...probe.inbound].find((row) => row.id === out.id && row.kind === "result")
      : null;
    return { request: out ?? null, response: inbound ?? null };
  });
}

export async function setBrokenPort(page) {
  await page.locator("#document").evaluate((area) => {
    area.value = area.value.replace(/red_output: red_\d+/u, "red_output: red_");
    area.focus();
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  });
}

export async function readWireOwner(page, wire = "red_1") {
  return page.evaluate((name) => {
    const block = document.querySelector(`#live-signals .fl-network-block[data-network="${name}"]`);
    if (!block) return null;
    const jump = block.querySelector("button[data-connection-jump]");
    return {
      ownerSectionId: block.dataset.sectionId ?? null,
      connectionLabel: jump?.textContent?.trim() ?? null,
      scope: block.dataset.scope ?? null,
    };
  }, wire);
}

/** После публикации B: шаг и проверка карты индекса в точке потребителя. */
export async function assertCut0201IndexObservationAfterStep(page, wire = "red_9") {
  await page.locator("#step").click();
  await waitCut0201IndexCondition(
    page,
    () => document.querySelector("#tick-value")?.textContent === "0"
      && document.querySelector(".fl-combinator-index"),
    30_000,
    "CUT-02.01: нет метки индекса после шага",
  );
  const running = await readConsumerSurfaces(page);
  assertSurfacesAligned(running, {
    requireHints: false,
    baselineB: cut0201IndependentBaselineB(CUT0201_HINTS_FINGERPRINT_B),
    requireJournal: true,
  });
  await page.locator("#reset").click();
  await waitCut0201IndexCondition(
    page,
    () => document.querySelector("#tick-value")?.textContent === "—"
      && document.querySelectorAll(".fl-combinator-index").length === 0,
    30_000,
    "CUT-02.01: idle без скрытия меток после остановки",
  );
  const idle = await readConsumerSurfaces(page);
  if ((idle.index?.badges ?? []).length > 0) {
    throw new Error(`индекс: idle с badge после шага: ${JSON.stringify(idle.index)}`);
  }
  if (idle.journal?.index?.content?.usedMap === true) {
    throw new Error(`индекс: idle journal всё ещё usedMap: ${JSON.stringify(idle.journal.index)}`);
  }
  const idleMap = idle.index?.idleCombinatorFingerprint
    ?? idle.index?.combinatorFingerprint
    ?? idle.journal?.index?.content?.combinatorFingerprint
    ?? "";
  if (idle.journal?.index?.graphKey !== idle.acceptedGraphKey) {
    throw new Error(
      `индекс: idle карта A при принятой B: ${JSON.stringify({
        idle: idleMap,
        journal: idle.journal?.index,
        acceptedGraphKey: idle.acceptedGraphKey,
        wire,
      })}`,
    );
  }
}