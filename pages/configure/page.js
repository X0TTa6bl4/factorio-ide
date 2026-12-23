/** Редактор обычных комбинаторов: код, общий playback и сигналы сетей. */

import { CONFIGURATION_EXAMPLE, createConfigurationEditor } from "../../src/config-editor.js";
import { DISPLAY_PREFERENCES_EVENT, createPreferencesSession } from "../../src/preferences.js";
import { adoptPairs, planStructuralInput } from "../../src/config-structure.js";
import {
  DRAFT_NOTICE,
  DRAFT_SNAPSHOT_NOT_READY,
  LEGACY_DRAFT_KEY,
  createDraftSession,
  deploymentId,
  packWorkbenchDraft,
} from "../../src/draft-store.js";
import { createAnalysisBudgetMetrics } from "../../src/analysis-budget-metrics.js";
import {
  PROJECT_IDENTITY_NOTICE,
  createProjectIdentitySession,
  identityFromDraft,
} from "../../src/project-identity.js";
import { declareDraftNetwork, findTreeNode, focusDraftSection, normalizeDraftSnapshot } from "../../src/project-sections.js";
import { checkConfiguration } from "../../src/config-check.js";
import { attachSectionDeclarations, attachSectionScenario, countProjectSections, createSectionRun, inspectedForEditorTopology, inspectSections, primeInspectSectionsMemo, projectEventCatalog, resetInspectSectionsMemo, schemeRevisionKey, sectionSourceKey, stabilizeNetworkRecords, treeSectionLayoutKey } from "../../src/section-compile.js";
import { createConfigAnalysisHost } from "../../src/config-analysis-host.js";
import { createAnalysisEditorBridge } from "../../src/modules/analysis-editor-bridge/application/index.mjs";
import { createEditorTopologyPlanner, projectGraphStamp, wirePlanFromTopology } from "../../src/incremental-topology.js";
import { editorTopologyForRevision } from "../../src/editor-topology.js";
import {
  networkRowKey,
  partitionNetworks,
  renderNetworkGroup,
  signalKey,
  syncNetworkGroupBody,
  syncSignalRunValues,
} from "./network-panel.js";
import { parseNetworkName } from "../../src/network-document.js";
import { projectWireScope } from "../../src/wire-scope.js";
import { mountProjectTree } from "./project-tree.js";
import { RuntimeError } from "../../src/errors.js";
import { compileBoundSources, compileDeclarationModule, formatDiagnostic, readTimeoutMs } from "../../src/event-script.js";
import { parseEventDeclarations } from "../../src/event-declarations.js";
import { createScenarioBook, readEventSettings } from "../../src/scenario-book.js";
import { browserDraftAccess, removeLegacySessionDraft } from "../browser-storage.js";
import { mountCaretComplete } from "../caret-complete.js";
import { mountCodePaint, paintConfiguration } from "../code-paint.js";
import { createPlayback, intervalForSpeed, paintPlaybackButton } from "../debugger/playback.js";
import { bindPlaybackLeave } from "../debugger/playback-leave.js";
import { isFormatShortcut, usesMacShortcut } from "../editor-keys.js";
import { statusView, triggerView } from "../editor-status.js";
import { pristineScenario } from "../event/defaults.js";
import { mountEventSession, openScenarioWorker } from "../event/session-ui.js";
import { mountEventWorkbench } from "../event/workbench.js";
import { mountVisibleViewport } from "../../ui/scripts/visible-viewport.js";
import { createWorkViews } from "../../ui/scripts/workbench-views.js";
import {
  chooseView,
  diagnosticMatches,
  editionOf,
  layoutStorageKey,
  readLayout,
  writeLayout,
} from "./panel-state.js";
import { LEAVE_DRAFT_MESSAGE, showAppConfirm } from "../../ui/scripts/app-dialog.js";
import { CLEAR_MESSAGE, downloadDraftFile, mountTopbarMenu } from "../topbar-menu.js";
import { showClearSyncWait, showClearWithoutSaveConfirm } from "../drive-clear-sync-dialog.js";
import { installDriveProjectSync } from "../drive-project-sync-browser.js";
import { installDriveProjectsDialog } from "../drive-projects-dialog.js";
import { mountEditorProjectChrome } from "../editor-project-chrome.js";
import { identityAfterDriveOpen } from "../../src/drive-open-identity.js";
import {
  createConfigureNavigationOpenPort,
  createConfigurePageNavigationHost,
} from "../../src/modules/navigation/infrastructure/browser-open-port.mjs";
import { createWorkbenchDraftSaveBridge, mergeRecoveryIntoSeed } from "./draft-save-bridge.js";

const engineHref = new URL("../../src/index.js", import.meta.url).href;
if (typeof window !== "undefined") {
  window.__flAnalysisBudgetMetrics = createAnalysisBudgetMetrics();
}
const storageAccess = browserDraftAccess(window);
const workspaceLayout = readLayout(storageAccess.session, window.location.pathname);
let draftSaveBridge = null;
const draft = createDraftSession({
  ...storageAccess,
  pathname: window.location.pathname,
  slot: "workbench",
  pristineScenario,
  packager: (snapshot) => (
    draftSaveBridge
      ? draftSaveBridge.packager(snapshot)
      : Promise.resolve({ ok: false, code: "unavailable" })
  ),
  onResult: reportDraft,
  schedule(fn, delay) {
    return setTimeout(fn, delay);
  },
  cancel(id) {
    clearTimeout(id);
  },
});
const openedDraft = draft.load();
function readDraftStorageRevision() {
  try {
    const raw = storageAccess.local?.getItem?.(draft.key);
    if (raw) return JSON.parse(String(raw))?.revision ?? draft.savedRevision();
  } catch {
    /* оставляем savedRevision сессии */
  }
  return draft.savedRevision();
}
const openedSeedRaw = openedDraft.scheme === null
  ? { scheme: CONFIGURATION_EXAMPLE, scenario: openedDraft.scenario ?? pristineScenario() }
  : {
    scheme: openedDraft.scheme,
    scenario: openedDraft.scenario,
    active: openedDraft.active,
    tree: openedDraft.tree,
  };
if (openedDraft.book) openedSeedRaw.book = openedDraft.book;
const openedSeed = mergeRecoveryIntoSeed(openedSeedRaw, {
  draft,
  readStorageRevision: readDraftStorageRevision,
});
let sections = normalizeDraftSnapshot(openedSeed)
  ?? normalizeDraftSnapshot({ scheme: CONFIGURATION_EXAMPLE, scenario: pristineScenario() });
let workbenchRevision = 0;
let draftInputRevision = "";
const projectIdentitySession = createProjectIdentitySession({
  local: storageAccess.local,
  localError: storageAccess.localError,
  pathname: window.location.pathname,
});
projectIdentitySession.ensureFromDraft(sections);
document.flProjectIdentity = projectIdentitySession;
const preferenceSession = createPreferencesSession({
  local: storageAccess.local,
  localError: storageAccess.localError,
  pathname: window.location.pathname,
});
const openedPreferences = preferenceSession.load();
function draftEditorRevisionSessionKey() {
  return `${draft.key}:input-revision`;
}
function readPersistedEditorRevision() {
  if (!storageAccess.local) return null;
  try {
    const raw = storageAccess.local.getItem(draftEditorRevisionSessionKey());
    if (raw == null || raw === "") return null;
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}
function rememberEditorInputRevision() {
  if (!storageAccess.local) return;
  try {
    storageAccess.local.setItem(draftEditorRevisionSessionKey(), String(editor.revision ?? ""));
  } catch {
    /* storage недоступен */
  }
}
const persistedEditorRevision = readPersistedEditorRevision();
const storageRevisionForEditor = readDraftStorageRevision();
const editorStartRevision = persistedEditorRevision
  ?? (storageRevisionForEditor != null ? Number(storageRevisionForEditor) + 1 : null);
const editor = createConfigurationEditor({
  text: sections.scheme,
  formats: openedPreferences.preferences.formats,
  ...(Number.isInteger(editorStartRevision) && editorStartRevision > 0
    ? { initialRevision: editorStartRevision }
    : {}),
});
const editorBootstrapRevision = editor.revision;
function publishedWirePlan() {
  return editorWirePlan();
}

function publishedWireScope(snapshot = wireSnapshot()) {
  const plan = publishedWirePlan();
  return projectWireScope(snapshot, sections.active, plan ? { plan } : {});
}

editor.setWireScope(() => publishedWireScope(wireSnapshot()));
editor.setSectionContext(() => {
  const node = findTreeNode(sections.tree, sections.active);
  return {
    id: sections.active,
    name: typeof node?.name === "string" ? node.name : "",
  };
});
const projectRun = createSectionRun({ engineHref });
const topologyPlanner = createEditorTopologyPlanner();
if (typeof document !== "undefined") document.__topologyPlanner = topologyPlanner;
const configAnalysis = createConfigAnalysisHost(
  typeof window !== "undefined" && window.__configAnalysisNoWorker === true
    ? { worker: false, engineHref, productionMode: true }
    : { engineHref },
);
draftSaveBridge = createWorkbenchDraftSaveBridge({
  draft,
  configAnalysis,
  readSnapshot: () => currentSnapshot({ forDraft: true }),
  readEditorRevision: () => (
    draftInputRevision !== ""
      ? String(draftInputRevision)
      : String(editor.revision ?? "")
  ),
  manySections,
  readSavedRevision: () => draft.savedRevision(),
  readStorageRevision: () => {
    try {
      const raw = storageAccess.local?.getItem?.(draft.key);
      if (raw) return JSON.parse(String(raw))?.revision ?? draft.savedRevision();
    } catch {
      /* оставляем savedRevision сессии */
    }
    return draft.savedRevision();
  },
  hasIncompleteScheme: () => hasIncompleteRedOutput(),
  syncBeforePagehide: () => {
    if (source.value !== editor.text) commitSourceIfDiverged();
  },
});
draftSaveBridge.rememberConfirmedTree(sections.tree);
editor.setAnalysisHost(configAnalysis);
editor.setAnalysisAppliedListener(() => {
  if (source.value !== editor.text) return;
  if (topologyUsesAnalysisBridge()) {
    analysisBridge?.publishLightCheckConsumers?.();
  }
  const view = projectView(editor.view());
  paintEditorSurface();
  renderPlaybackControls(view);
  if (
    !hasIncompleteRedOutput()
    && editor.view().diagnostics.length === 0
    && (editorStatus?.dataset?.kind ?? "") === "ok"
    && (
      analysisBridge?.isTopologyPublicationReady?.()
      || (!configAnalysis.active && editor.view().diagnostics.length === 0)
    )
  ) {
    ensureDocumentStateLabel("Код проверен", { force: true });
  }
});
let publishedProjectRevision = "";
let publishedProjectGraphKey = "";
let publishedProjectToken = "";
let publishedProjectDiagnostics = [];
let analysisBridge = null;
let analysisBootstrapPending = false;
let deferredHeavyInspected = null;
const analysisGraphMetrics = {
  fullGraphKeys: 0,
  probeSectionBundles: 0,
  inspectSectionsOnMain: 0,
  acceptedRequestIds: [],
};
const projectAnalysisMetrics = {
  topologyRecalc: () => topologyPlanner.recalcCount,
  pendingTopology: () => {
    if (topologyPlaybackGate && topologyUsesAnalysisBridge()) return false;
    if (configAnalysis.active && analysisBridge && topologyUsesAnalysisBridge()) {
      if (analysisBridge.readPendingTopology?.()) return true;
      const telemetry = analysisBridge.controller?.readTelemetry?.();
      if (telemetry?.heavyTimerPending) return true;
      return false;
    }
    if (configAnalysis.active && analysisBridge) {
      if (analysisBridge.readPendingTopology?.()) return true;
      const telemetry = analysisBridge.controller?.readTelemetry?.();
      if (telemetry?.heavyTimerPending) return true;
      return Boolean(topologyPlanner.pendingRevision());
    }
    return Boolean(topologyDelay) || Boolean(topologyPlanner.pendingRevision());
  },
};
if (typeof document !== "undefined") {
  document.__flProjectAnalysisMetrics = projectAnalysisMetrics;
  document.__configAnalysis = configAnalysis;
}

function editorProjectToken() {
  return `${editor.revision}\0${sections.active}\0${treeSectionLayoutKey(sections.tree)}\0${workbenchRevision}`;
}

function editorDependencyRevision() {
  return `${editor.revision}\0${sections.active}\0${treeSectionLayoutKey(sections.tree)}`;
}

function topologyUsesAnalysisBridge() {
  return configAnalysis.active
    && analysisBridge
    && !(typeof window !== "undefined" && window.__configAnalysisNoWorker === true);
}
const TOPOLOGY_DEBOUNCE_OVERRIDE = typeof window !== "undefined" ? window.__topologyDebounceMs : undefined;
const TOPOLOGY_DEBOUNCE_MS = TOPOLOGY_DEBOUNCE_OVERRIDE !== undefined
  && TOPOLOGY_DEBOUNCE_OVERRIDE !== null
  && Number.isFinite(Number(TOPOLOGY_DEBOUNCE_OVERRIDE))
  ? Number(TOPOLOGY_DEBOUNCE_OVERRIDE)
  : 1000;
let topologyDelay = null;
let topologySerial = 0;
let topologyPlaybackGate = false;
let lastPublishedInspected = null;
let topologySyncMode = "full";
let renderEditorTopo = null;
let projectSchemeKey = "";
let projectIssues = [];
let networkIssueKey = "";
let networkIssues = [];
document.addEventListener(DISPLAY_PREFERENCES_EVENT, (event) => {
  editor.setFormatting(event.detail?.formats);
});
const source = document.querySelector("#document");
const gutter = document.querySelector("#gutter");
const editorStatus = document.querySelector("#editor-status");
const documentDiagnostic = document.querySelector("#document-diagnostic");
const statusOk = documentDiagnostic.querySelector("[data-status-ok]");
const statusLine = documentDiagnostic.querySelector("[data-status-line]");
const statusCount = document.querySelector("#status-count");
const documentLive = document.querySelector("#document-live");
const statusList = document.querySelector("#status-list");
const toolbar = document.querySelector("#toolbar");
const tickValue = document.querySelector("#tick-value");
const playButton = document.querySelector("#play");
const playbackStatus = document.querySelector("#playback-status");
const stepButton = document.querySelector("#step");
const backButton = document.querySelector("#back");
const resetButton = document.querySelector("#reset");
const formatButton = document.querySelector("#format");
const undoButton = document.querySelector("#undo");
const redoButton = document.querySelector("#redo");
const formatTip = document.querySelector("#format-tip");
const undoTip = document.querySelector("#undo-tip");
const redoTip = document.querySelector("#redo-tip");
const speed = document.querySelector("#speed");
const diagnostics = document.querySelector("#diagnostics");
const diagnosticsList = document.querySelector("#diagnostics-list");
const signalScroll = document.querySelector("#signal-scroll");
const signalBands = {
  global: document.querySelector("#signal-band-global"),
  local: document.querySelector("#signal-band-local"),
};
const signalBodies = {
  global: document.querySelector("[data-signal-body='global']"),
  local: document.querySelector("[data-signal-body='local']"),
};
const signalFilter = document.querySelector("#signal-filter");
const signalPanel = document.querySelector("#signal-panel");
const signalGroupButtons = {
  global: document.querySelector("#signal-group-global"),
  local: document.querySelector("#signal-group-local"),
};
const openSignals = new Set();
const openNetworkLinks = new Set();
const disclosureIds = new Map();
let disclosureSerial = 0;
const workbench = document.querySelector("[data-workbench]");
let workPrimary = "code";
let eventUi = null;
let scenarioBook = null;
let implicitEventId = null;
let applyingSettings = false;
let eventSlots = new Map();
let eventPast = [{ text: "", start: 0, end: 0 }];
let eventAt = 0;
let eventWriting = false;
let eventWorkbench = null;
let views = null;
let projectTree = null;
const sectionPlaces = new Map();

let writing = false;
let inputCaret = null;
let autoPairs = [];
let composing = false;
let echo = false;
let schemeSerial = 0;
let heldSchemeSerial = null;
let playbackError = "";
let playbackItem = null;
let selectedDiagnostic = 0;
let checking = false;
let runEpoch = 0;
let signalFocusFallback = null;
let listOpen = false;
let diagnosticApplied = false;
let layoutApplied = false;
let appliedList = false;
let panelTimer = 0;
let announced = "";
let pendingLive = "";
let announceTimer = 0;
let codePaint = () => {};
let indexNote = "";
const schemePaintOptions = { globalNames: [], indexes: [], expandIndexViewport: "near" };

/** TESTS only: пассивный журнал применения потребителей (__flConsumerObserve). */
function consumerPublication(explicit = null) {
  return {
    graphKey: explicit?.graphKey ?? "",
    sourceRevision: explicit?.sourceRevision ?? "",
    sessionId: explicit?.sessionId
      ?? projectIdentitySession?.snapshot?.()?.identity?.projectId
      ?? "",
    sectionId: explicit?.sectionId ?? sections?.active ?? "",
  };
}

/** Источник среза на потребителя — фиксируется при создании/отрисовке среза, не общая метка. */
const consumerSurfacePublication = {
  panel: { graphKey: "", sourceRevision: "" },
  diagnostics: { graphKey: "", sourceRevision: "" },
  hints: { graphKey: "", sourceRevision: "" },
  index: { graphKey: "", sourceRevision: "" },
};

function rememberConsumerSurfaceSource(consumer, publication) {
  if (!consumerSurfacePublication[consumer] || !publication) return;
  consumerSurfacePublication[consumer] = {
    graphKey: publication.graphKey ?? "",
    sourceRevision: publication.sourceRevision ?? "",
  };
}

function surfaceRevisionToken(publication) {
  if (!publication?.graphKey) return null;
  return `${publication.graphKey}\u0000${publication.sourceRevision ?? ""}`;
}

function confirmedConsumerPublication(fresh) {
  if (typeof editor.hasPendingWorkerCheck === "function" && editor.hasPendingWorkerCheck()) {
    if (publishedProjectGraphKey) {
      return {
        graphKey: publishedProjectGraphKey,
        sourceRevision: publishedProjectRevision,
      };
    }
    return { graphKey: "", sourceRevision: "" };
  }
  return fresh;
}

function bridgeConsumerSurfaceRevision(consumer) {
  return surfaceRevisionToken(consumerSurfacePublication[consumer]);
}

function bridgeDiagnosticsSurfaceRevision() {
  return bridgeConsumerSurfaceRevision("diagnostics");
}

function bridgePanelSurfaceRevision() {
  return bridgeConsumerSurfaceRevision("panel");
}

function bridgeIndexSurfaceRevision() {
  return bridgeConsumerSurfaceRevision("index");
}

function syncBridgeSurfaceRevisionsFromConsumers() {
  analysisBridge?.markSurfaceRevisions?.({
    panel: bridgeConsumerSurfaceRevision("panel"),
    diagnostics: bridgeConsumerSurfaceRevision("diagnostics"),
    index: bridgeConsumerSurfaceRevision("index"),
    hints: bridgeConsumerSurfaceRevision("hints"),
  });
}

/** Публикация анализа, которую потребитель взял в этом вызове (не bridge accepted). */
function analysisCallPublication(extra = null) {
  return {
    graphKey: extra?.graphKey ?? "",
    sourceRevision: extra?.sourceRevision ?? "",
    sessionId: extra?.sessionId
      ?? projectIdentitySession?.snapshot?.()?.identity?.projectId
      ?? "",
    sectionId: extra?.sectionId ?? sections?.active ?? "",
  };
}

function observeConsumerApply(consumer, content, publication = null) {
  if (typeof window === "undefined" || window.__flConsumerObserve !== true) return;
  const published = consumerPublication(publication);
  const graphKey = published.graphKey;
  const sourceRevision = published.sourceRevision;
  const accepted = graphKey ? `${graphKey}\u0000${sourceRevision}` : "";
  const contentKey = JSON.stringify(content);
  const journal = window.__flConsumerApplyJournal;
  const prev = Array.isArray(journal) ? journal[journal.length - 1] : null;
  if (prev?.consumer === consumer && prev.graphKey === graphKey && JSON.stringify(prev.content) === contentKey) {
    return;
  }
  const entry = {
    at: Date.now(),
    consumer,
    sessionId: published.sessionId,
    sectionId: published.sectionId,
    graphKey,
    sourceRevision,
    accepted,
    content,
  };
  if (Array.isArray(journal)) {
    journal.push(entry);
    if (journal.length > 240) journal.splice(0, journal.length - 240);
  } else window.__flConsumerApplyJournal = [entry];
}
if (typeof window !== "undefined") {
  window.__flObserveConsumerApply = observeConsumerApply;
}

function syncSchemePaintOptions(snapshot = wireSnapshot()) {
  schemePaintOptions.globalNames = publishedWireScope(snapshot).shared.map((item) => item.name);
  schemePaintOptions.indexes = visibleIndexMarks();
  schemePaintOptions.expandIndexViewport = runningPublication() ? "full" : "near";
}
source.value = editor.text;

const playback = createPlayback({
  perform,
  prepare: () => runEpoch,
  schedule(delay, fn) {
    const id = setTimeout(() => {
      fn();
    }, delay);
    return { cancel() { clearTimeout(id); } };
  },
  interval: () => intervalForSpeed(speed.value),
  onChange() {
    if (playback.mode === "running" && document.hidden) {
      playback.pause();
    }
    if (heldSchemeSerial !== null || schemeRunInvalidated) {
      renderPlaybackControls();
      return;
    }
    render();
  },
});
bindPlaybackLeave(playback);

function initialSnapshot() {
  return normalizeDraftSnapshot({ scheme: CONFIGURATION_EXAMPLE, scenario: pristineScenario() });
}

function wireSnapshot() {
  const book = scenarioBook ? scenarioBook.persistent() : sections.book;
  const snapshot = {
    scheme: editor.text,
    scenario: sections.scenario,
    active: sections.active,
    tree: sections.tree,
  };
  if (book) snapshot.book = book;
  return snapshot;
}

function projectWirePlanStamp(snapshot) {
  let draft = snapshot;
  if (Array.isArray(snapshot?.tree)) draft = stabilizeNetworkRecords(structuredClone(snapshot)) ?? snapshot;
  const inspected = primeInspectSectionsMemo(draft, { profile: "base", engineHref });
  return (inspected.plan?.wires ?? [])
    .map((wire) => `${wire.color}/${wire.name}:${wire.scope}:${wire.ownerSectionId ?? wire.sectionId ?? ""}`)
    .sort()
    .join("\n");
}

function inspectSnapshotForWireIssues() {
  const book = scenarioBook ? scenarioBook.persistent() : sections.book;
  const snapshot = {
    scheme: editor.text,
    scenario: eventScenarioForSnapshot(),
    active: sections.active,
    tree: sections.tree,
  };
  if (book) snapshot.book = book;
  return normalizeDraftSnapshot(snapshot) ?? snapshot;
}

function eventSectionNames() {
  return projectEventCatalog(wireSnapshot()).sections.map((section) => section.name);
}

function eventAddressCatalog() {
  const snapshot = wireSnapshot();
  const scenario = snapshot.scenario
    ? { ...snapshot.scenario, source: eventUi?.source?.value ?? snapshot.scenario.source }
    : { source: eventUi?.source?.value ?? "" };
  return projectEventCatalog({ ...snapshot, scenario });
}

function activeCatalog() {
  return catalogForSection(editor.text, scenarioBook?.persistent());
}

function pruneBookToScheme(book, schemeText) {
  if (!book || !Array.isArray(book.blocks) || typeof schemeText !== "string") return book;
  const events = catalogForSection(schemeText, book).events ?? [];
  if (events.length === 0) return book.blocks.length === 0 ? book : { ...book, blocks: [] };
  const names = new Set(events.map((event) => event.name));
  const ids = new Set(events.map((event) => event.id));
  const blocks = book.blocks.filter((block) => names.has(block.name) || ids.has(block.id));
  if (blocks.length === book.blocks.length) return book;
  return { ...book, blocks };
}

function pruneTreeBooks(nodes) {
  if (!Array.isArray(nodes)) return nodes;
  return nodes.map((node) => {
    let next = node;
    if ((node.type === "section" || node.type === "global-section") && node.book && typeof node.scheme === "string") {
      const book = pruneBookToScheme(node.book, node.scheme);
      if (book !== node.book) next = { ...node, book };
    }
    if (Array.isArray(node.children)) {
      const children = pruneTreeBooks(node.children);
      if (children !== node.children) next = next === node ? { ...node, children } : { ...next, children };
    }
    return next;
  });
}

function catalogForSection(schemeText, book) {
  const base = catalog();
  if (typeof schemeText !== "string" || schemeText === "") return base;
  if (draftSaveBridge?.isPagehideFlushActive?.()) return base;
  const checked = checkConfiguration(schemeText, "base");
  if (checked.diagnostics?.length > 0 || !Array.isArray(checked.prepared)) return base;
  const names = checked.prepared
    .filter((item) => item.kind === "event" && typeof item.name === "string" && item.name !== "")
    .map((item) => item.name);
  if (names.length === 0) return base;
  const events = names.map((name) => {
    const block = book?.blocks?.find((item) => item.name === name);
    const indexed = base.events.find((item) => item.name === name);
    const id = block?.id ?? indexed?.id;
    return typeof id === "string" && id !== "" ? { id, name } : null;
  }).filter(Boolean);
  return events.length > 0 ? { ...base, events } : base;
}

function catalog() {
  const index = editor.index();
  const scope = publishedWireScope(wireSnapshot());
  const networks = index.networks.map((network) => ({ id: network.id, name: network.name, color: network.color }));
  const seen = new Set(networks.map((network) => network.id));
  const named = new Set(networks.map((network) => network.name));
  const sharedNames = new Set(scope.shared.map((wire) => wire.name));
  for (const wire of scope.shared) {
    if (named.has(wire.name)) {
      const existing = networks.find((network) => network.name === wire.name);
      if (existing) existing.scope = "global";
      continue;
    }
    let id = wire.id;
    if (!id || seen.has(id)) id = `global:${wire.name}`;
    seen.add(id);
    named.add(wire.name);
    networks.push({ id, name: wire.name, color: wire.color, scope: "global" });
  }
  for (const wire of scope.local) {
    if (named.has(wire.name)) continue;
    let id = wire.id;
    if (!id || seen.has(id)) id = `local:${wire.name}`;
    seen.add(id);
    named.add(wire.name);
    networks.push({ id, name: wire.name, color: wire.color, scope: "local" });
  }
  const book = scenarioBook?.persistent();
  for (const block of book?.blocks ?? []) {
    for (const binding of block.bindings ?? []) {
      const parsed = parseNetworkName(binding?.network);
      if (!parsed || named.has(binding.network)) continue;
      let id = typeof binding.networkId === "string" && binding.networkId !== "" ? binding.networkId : `bind:${binding.network}`;
      if (seen.has(id)) id = `bind:${binding.network}`;
      seen.add(id);
      named.add(binding.network);
      networks.push({
        id,
        name: binding.network,
        color: parsed.color,
        scope: sharedNames.has(binding.network) ? "global" : "local",
      });
    }
  }
  return {
    events: index.devices
      .filter((device) => device.kind === "event" && device.id)
      .map((device) => ({ id: device.id, name: device.name })),
    networks,
    settings(name) {
      return readEventSettings(editor.text, name);
    },
  };
}

function eventScenarioForSnapshot() {
  if (!eventUi) return sections.scenario ?? pristineScenario();
  const snap = eventUi.scenarioSnapshot();
  const schemeEvents = catalogForSection(editor.text, scenarioBook?.persistent()).events ?? [];
  if (workPrimary === "events") {
    const picked = scenarioBook?.selected();
    if (
      schemeEvents.length > 0
      && picked
      && typeof picked.source === "string"
      && picked.source !== ""
      && snap.source === ""
    ) {
      return { ...snap, source: picked.source };
    }
    return snap;
  }
  const selected = scenarioBook?.selected();
  if (
    schemeEvents.length > 0
    && selected
    && typeof selected.source === "string"
    && selected.source !== ""
  ) {
    return { ...snap, source: selected.source };
  }
  const legacy = sections.scenario?.source;
  if (
    schemeEvents.length > 0
    && typeof legacy === "string"
    && legacy !== ""
    && snap.source === ""
  ) {
    return { ...snap, source: legacy };
  }
  return snap;
}

function syncEventFormFromBook() {
  if (!scenarioBook || !eventUi || workPrimary !== "events") return;
  const picked = scenarioBook.selected();
  if (!picked || typeof picked.source !== "string" || picked.source === "") return;
  if (eventUi.source.value !== "") return;
  eventWriting = true;
  eventUi.showSource(picked.source);
  eventWriting = false;
}

function rememberEventSourceInBook() {
  if (!scenarioBook || !eventUi) return;
  const picked = scenarioBook.selected();
  if (!picked) return;
  const text = eventUi.source.value;
  if (typeof text === "string") scenarioBook.setSource(picked.id, text);
}

function mergeBookSourcesFromTree() {
  if (!scenarioBook || !sections.active || typeof editor.text !== "string") return;
  const stored = findTreeNode(sections.tree, sections.active)?.book;
  if (!stored || !Array.isArray(stored.blocks)) return;
  const events = catalogForSection(editor.text, stored).events ?? [];
  if (events.length === 0) return;
  const linkedNames = new Set(events.map((event) => event.name));
  const linkedIds = new Set(events.map((event) => event.id));
  for (const saved of stored.blocks) {
    if (!saved || typeof saved.source !== "string" || saved.source === "") continue;
    if (!linkedNames.has(saved.name) && !linkedIds.has(saved.id)) continue;
    const live = scenarioBook.persistent().blocks.find((item) => item.id === saved.id
      || (item.name && saved.name && item.name === saved.name));
    if (!live || (typeof live.source === "string" && live.source !== "")) continue;
    scenarioBook.setSource(live.id, saved.source);
  }
}

function currentSnapshot({ forDraft = false } = {}) {
  if (scenarioBook && eventUi && !forDraft) {
    mergeBookSourcesFromTree();
    rememberEventSourceInBook();
    syncEventFormFromBook();
    scenarioBook.consumeForm(eventUi.scenarioSnapshot(), { includeSource: workPrimary === "events" });
  }
  const patch = {
    scheme: editor.text,
    scenario: eventScenarioForSnapshot(),
    active: sections.active,
    tree: pruneTreeBooks(sections.tree),
  };
  if (scenarioBook) {
    patch.book = pruneBookToScheme(scenarioBook.persistent(), editor.text);
    const storedNode = findTreeNode(patch.tree, sections.active);
    const storedBook = storedNode?.book;
    if (storedBook && Array.isArray(storedBook.blocks) && Array.isArray(patch.book?.blocks)) {
      for (const block of patch.book.blocks) {
        if (typeof block.source === "string" && block.source !== "") continue;
        const saved = storedBook.blocks.find((item) => item.id === block.id)
          ?? (block.name ? storedBook.blocks.find((item) => item.name === block.name) : null);
        if (saved && typeof saved.source === "string" && saved.source !== "") block.source = saved.source;
      }
    }
    if (!forDraft) {
      const blocks = patch.book?.blocks ?? [];
      const schemeEvents = catalogForSection(editor.text, patch.book).events ?? [];
      if (
        schemeEvents.length > 0
        && blocks.length === 1
        && typeof blocks[0]?.source === "string"
        && blocks[0].source !== ""
      ) {
        patch.scenario = { ...patch.scenario, source: blocks[0].source };
      }
    }
  }
  const next = normalizeDraftSnapshot(patch) ?? sections;
  sections = next;
  const snapshot = {
    scheme: next.scheme,
    scenario: next.scenario,
    active: next.active,
    tree: next.tree,
  };
  if (next.book) snapshot.book = next.book;
  return snapshot;
}

function showDraftNote(text) {
  let note = document.querySelector("[data-draft-note]");
  if (!note) {
    note = document.createElement("p");
    note.dataset.draftNote = "true";
    note.setAttribute("role", "status");
    note.className = "fl-muted";
    editorStatus.insertAdjacentElement("afterend", note);
  }
  note.hidden = !text;
  note.textContent = text || "";
}

function manySections(snapshot = sections) {
  return countProjectSections(snapshot?.tree) > 1;
}

function draftTreeOwnerSignature(snapshot) {
  const packed = packWorkbenchDraft(snapshot);
  if (!packed?.tree) return "";
  const parts = [];
  const walk = (nodes) => {
    for (const node of nodes) {
      if (Array.isArray(node.networks)) {
        for (const net of node.networks) {
          parts.push(`${node.id}\0${net.name}\0${net.ownerSectionId ?? ""}`);
        }
      }
      if (Array.isArray(node.children)) walk(node.children);
    }
  };
  walk(packed.tree);
  return parts.sort().join("\n");
}

/** Карта «секция×имя сети» → ownerSectionId для сравнения без лишней v при переименовании сети. */
function draftNetworkOwnerBindings(snapshot) {
  const packed = packWorkbenchDraft(snapshot);
  const map = new Map();
  if (!packed?.tree) return map;
  const walk = (nodes) => {
    for (const node of nodes) {
      if (Array.isArray(node.networks)) {
        for (const net of node.networks) {
          map.set(`${node.id}\0${net.name}`, net.ownerSectionId ?? "");
        }
      }
      if (Array.isArray(node.children)) walk(node.children);
    }
  };
  walk(packed.tree);
  return map;
}

function draftNetworkOwnerBindingsChanged(before, after) {
  for (const [key, owner] of after) {
    if (before.has(key) && before.get(key) !== owner) return true;
  }
  return false;
}

function draftNetworkOwnersStaleInStorage(storageMap, liveMap) {
  for (const [key, owner] of liveMap) {
    if (storageMap.has(key) && storageMap.get(key) !== owner) return true;
  }
  return false;
}

function projectIssuesCacheKey(snapshot) {
  return `${sectionSourceKey(snapshot)}\u0000${treeSectionLayoutKey(snapshot?.tree)}`;
}

function isWireScopeDiagnostic(item) {
  return item?.code === "unknown-network" || item?.code === "undeclared-global-network";
}

function publishedWireDiagnostics() {
  if (publishedProjectToken === "" || editorProjectToken() !== publishedProjectToken) {
    if (publishedProjectGraphKey !== ""
      && topologyPlanner.current?.graphKey === publishedProjectGraphKey) {
      return publishedProjectDiagnostics;
    }
    return [];
  }
  return publishedProjectDiagnostics;
}

function ingestPublishedInspection(revision, inspected, graphKey = "") {
  publishedProjectRevision = revision;
  publishedProjectGraphKey = graphKey ?? "";
  publishedProjectToken = editorProjectToken();
  publishedProjectDiagnostics = Array.isArray(inspected?.diagnostics) ? inspected.diagnostics : [];
  if (source.value !== editor.text) return;
  issueKey = editorProjectToken();
  projectIssues = publishedProjectDiagnostics;
  networkIssueKey = "";
}

function activeNetworkIssues() {
  const key = editorProjectToken();
  if (key === networkIssueKey) return networkIssues;
  networkIssueKey = key;
  networkIssues = publishedWireDiagnostics().filter((item) => (
    item.sectionId === sections.active && isWireScopeDiagnostic(item)
  ));
  return networkIssues;
}

function projectDiagnostics(view) {
  const localItems = activeNetworkIssues();
  for (const item of projectIssues) {
    if (item.sectionId !== sections.active) continue;
    if (!isWireScopeDiagnostic(item)) continue;
    if (localItems.some((entry) => entry.code === item.code && entry.message === item.message)) continue;
    localItems.push(item);
  }
  const local = localItems.map((item) => ({ ...item, home: false, revision: view.revision }));
  const merged = [...view.diagnostics, ...local];
  const seen = new Set(merged.map((item) => `${item.code}\u0000${item.sectionId ?? ""}\u0000${item.message}`));
  for (const item of publishedWireDiagnostics()) {
    if (!isWireScopeDiagnostic(item)) continue;
    const wireKey = `${item.code}\u0000${item.sectionId ?? ""}\u0000${item.message}`;
    if (seen.has(wireKey)) continue;
    seen.add(wireKey);
    merged.push({ ...item, home: false, revision: view.revision });
  }
  if (!manySections()) {
    const inspected = inspectSections(inspectSnapshotForWireIssues(), { profile: "base", engineHref });
    for (const item of inspected.diagnostics ?? []) {
      if (!isWireScopeDiagnostic(item)) continue;
      const wireKey = `${item.code}\u0000${item.sectionId ?? ""}\u0000${item.message}`;
      if (seen.has(wireKey)) continue;
      seen.add(wireKey);
      merged.push({ ...item, home: false, revision: view.revision });
    }
    return merged;
  }
  const foreign = projectIssues
    .filter((item) => item.sectionId && item.sectionId !== sections.active)
    .map((item) => ({ ...item, home: false, revision: view.revision }));
  for (const item of foreign) {
    const wireKey = `${item.code}\u0000${item.sectionId ?? ""}\u0000${item.message}`;
    if (seen.has(wireKey)) continue;
    seen.add(wireKey);
    merged.push(item);
  }
  return merged;
}

function projectView(view) {
  const diagnostics = projectDiagnostics(view);
  if (!manySections()) return { ...view, diagnostics };
  const publication = projectRun.publication;
  const staleRun = publication ? null : projectRun.staleRun;
  return {
    ...view,
    publication,
    staleRun,
    canStepBack: Boolean(publication && publication.history >= 2),
    current: publication !== null,
    diagnostics,
  };
}

function runningPublication() {
  return manySections() ? projectRun.publication : editor.view().publication;
}

function rememberPlace(id = sections.active) {
  if (!id) return;
  const previous = sectionPlaces.get(id);
  const codeHidden = document.querySelector("#scheme-view")?.hidden === true;
  const eventHidden = document.querySelector("#events-view")?.hidden === true;
  const eventSource = document.querySelector("#event-source");
  sectionPlaces.set(id, {
    start: codeHidden && previous ? previous.start : (source.selectionStart ?? 0),
    end: codeHidden && previous ? previous.end : (source.selectionEnd ?? 0),
    scrollTop: codeHidden && previous ? previous.scrollTop : (source.scrollTop ?? 0),
    scrollLeft: codeHidden && previous ? previous.scrollLeft : (source.scrollLeft ?? 0),
    blockId: scenarioBook?.selected()?.id ?? previous?.blockId ?? null,
    blockName: scenarioBook?.selected()?.name ?? previous?.blockName ?? null,
    eventStart: eventHidden && previous ? previous.eventStart : (eventSource?.selectionStart ?? 0),
    eventEnd: eventHidden && previous ? previous.eventEnd : (eventSource?.selectionEnd ?? 0),
    eventScroll: eventHidden && previous ? previous.eventScroll : (eventSource?.scrollTop ?? 0),
  });
}

function applyCodePlace(id = sections.active) {
  const place = sectionPlaces.get(id);
  if (!place) return;
  const length = source.value.length;
  const start = Math.max(0, Math.min(place.start, length));
  const end = Math.max(start, Math.min(place.end, length));
  const visible = document.querySelector("#scheme-view")?.hidden !== true;
  if (visible) source.focus();
  source.setSelectionRange(start, end);
  source.scrollTop = place.scrollTop;
  source.scrollLeft = place.scrollLeft;
}

function restorePlace(id) {
  const place = sectionPlaces.get(id);
  applyCodePlace(id);
  const events = catalog().events ?? [];
  const match = events.find((event) => event.id === place?.blockId)
    ?? events.find((event) => place?.blockName && event.name === place.blockName);
  if (!place || !match || !scenarioBook?.select(match.id)?.ok) return;
  eventWorkbench?.refresh();
  const eventSource = document.querySelector("#event-source");
  if (!eventSource) return;
  const eventLength = eventSource.value.length;
  eventSource.setSelectionRange(Math.min(place.eventStart, eventLength), Math.min(place.eventEnd, eventLength));
  eventSource.scrollTop = place.eventScroll;
}

function reloadScenario(snapshot) {
  if (!scenarioBook) return;
  if (typeof snapshot.scheme === "string") showEditorText(snapshot.scheme);
  const node = findTreeNode(snapshot.tree, snapshot.active);
  const book = pruneBookToScheme(node?.book ?? snapshot.book, snapshot.scheme);
  const opened = scenarioBook.open({
    stored: Boolean(book),
    scenario: snapshot.scenario,
    book,
    catalog: catalogForSection(snapshot.scheme, book),
  });
  mergeBookSourcesFromTree();
  if (opened?.form && eventUi) eventUi.applyRunState(opened.form);
}

function showEditorText(text) {
  if (editor.text === text) return;
  editor.showText(text);
  writing = true;
  source.value = editor.text;
  writing = false;
}

function adoptSnapshot(next) {
  if (!next) return false;
  const moving = next.active !== sections.active;
  if (moving) rememberPlace(sections.active);
  if (manySections()) {
    const merged = normalizeDraftSnapshot(next) ?? next;
    const revisionBefore = schemeRevisionKey(currentSnapshot());
    const revisionAfter = schemeRevisionKey(merged);
    const stampBefore = projectWirePlanStamp(currentSnapshot());
    const stampAfter = projectWirePlanStamp(merged);
    if (revisionBefore !== revisionAfter || stampBefore !== stampAfter) {
      resetInspectSectionsMemo();
      if (projectRun.publication) {
        projectRun.retire();
      } else {
        projectRun.abandon();
      }
      stopPlayback();
      projectSchemeKey = "";
      topologySyncMode = "full";
      renderEditorTopo = null;
      openSignals.clear();
      openNetworkLinks.clear();
    }
  }
  sections = next;
  showEditorText(next.scheme);
  if (moving) {
    reloadScenario(next);
    eventWorkbench?.forgetBlock();
  }
  render();
  storeDraft();
  if (moving) restorePlace(next.active);
  return true;
}

function showProjectSection(id, { jump = false } = {}) {
  if (!id) return false;
  const saved = currentSnapshot();
  const focused = focusDraftSection(saved, id);
  if (!focused) return false;
  if (focused.active === sections.active) return true;
  rememberPlace(sections.active);
  sections = focused;
  showEditorText(focused.scheme);
  reloadScenario(focused);
  eventWorkbench?.forgetBlock();
  if (runningPublication()) topologySyncMode = "full";
  render();
  storeDraft();
  if (!jump) restorePlace(focused.active);
  return true;
}

function storeDraft() {
  const snapshot = currentSnapshot({ forDraft: true });
  draftInputRevision = editor.revision;
  if (manySections(snapshot) && projectRun.publication) {
    const schemeKey = schemeRevisionKey(snapshot);
    if (projectSchemeKey && schemeKey !== projectSchemeKey) {
      projectRun.retire();
      stopPlayback();
      projectSchemeKey = "";
    }
  } else if (manySections(snapshot) && projectRun.sourceKey && projectRun.sourceKey !== sectionSourceKey(snapshot)) {
    projectRun.retire();
    stopPlayback();
  }
  workbenchRevision += 1;
  const revision = workbenchRevision;
  draft.note(snapshot);
  document.flDriveProjectSync?.noteWorkbenchChange(snapshot, revision);
}

function reportDraft(result, { pagehide = false } = {}) {
  if (!pagehide) {
    document.flDriveProjectSync?.onLocalDraftResult(result, currentSnapshot({ forDraft: true }));
  }
  if (result?.ok && result.snapshot?.tree) {
    draftSaveBridge?.rememberConfirmedTree(result.snapshot.tree);
    if (!pagehide && !manySections()) {
      const liveRun = projectRun.sourceKey;
      if (!liveRun) {
        const merged = normalizeDraftSnapshot({
          ...currentSnapshot({ forDraft: true }),
          tree: result.snapshot.tree,
        });
        if (merged) sections = merged;
      }
    }
  }
  if (result?.ok && scenarioBook) scenarioBook.markSaved();
  if (result?.ok) rememberEditorInputRevision();
  if (!result || result.ok || result.code === "idle") {
    if (result?.ok || result?.code === "idle") showDraftNote("");
    return true;
  }
  showDraftNote(DRAFT_NOTICE[result.code] ?? DRAFT_NOTICE.unavailable);
  if (result.code === "conflict") showConflict(result);
  return false;
}

function clearPlaybackNote() {
  playbackError = "";
  playbackItem = null;
}

function stopPlayback() {
  playback.pause();
  playback.clearFailure();
  clearPlaybackNote();
  checking = false;
}

function shown(node) {
  return node instanceof HTMLElement && node.disabled !== true && node.hidden !== true && !node.closest("[hidden]");
}

function placeRemovedSignalFocus() {
  const target = signalFocusFallback;
  signalFocusFallback = null;
  if (!target) return false;
  if (target === "playback") {
    const control = [playButton, resetButton, stepButton].find((button) => shown(button));
    (control ?? playButton)?.focus();
    return true;
  }
  if (shown(target)) {
    target.focus();
    if (document.activeElement === target) return true;
  }
  if (shown(signalFilter)) {
    signalFilter.focus();
    return true;
  }
  return false;
}

let schemeRunInvalidated = false;
const schemeInputMetrics = {
  renderViewCalls: 0,
  runChromeCalls: 0,
  workbenchRefreshCalls: 0,
};
if (typeof document !== "undefined") document.__flSchemeInputMetrics = schemeInputMetrics;

function invalidateSharedRun(focusTarget = "playback") {
  const hadRun = Boolean(runningPublication())
    || Boolean(manySections() ? projectRun.staleRun : editor.view().staleRun)
    || openSignals.size > 0;
  const removed = captureSignalFocus();
  runEpoch += 1;
  editor.abandonRun();
  projectRun.abandon();
  projectSchemeKey = "";
  openSignals.clear();
  signalFocusFallback = removed ? focusTarget : null;
  stopPlayback();
  if (hadRun) schemeRunInvalidated = true;
  return hadRun;
}

function refreshIdleProjectTopology() {
  if (!manySections() || source.value !== editor.text) return;
  const snap = currentSnapshot();
  if (Array.isArray(snap.tree)) stabilizeNetworkRecords(snap);
  const revision = sectionSourceKey(snap);
  if (configAnalysis.active) {
    prepareEditorTopology({ immediateHeavy: true });
    return;
  }
  topologyPlanner.applyHeavyLocal(snap);
  topologySyncMode = "sync";
  renderEditorTopo = topologyPlanner.current;
  ingestPublishedInspection(revision, inspectSections(snap, { profile: "base", engineHref }));
  paintSignalTable();
  renderLines();
}

function releaseSharedRun(focusTarget = "playback") {
  const hadRun = invalidateSharedRun(focusTarget);
  render();
  if (hadRun) refreshIdleProjectTopology();
  schemeRunInvalidated = false;
}

function revealPlace(item) {
  if (!item?.range) return;
  const events = item.view === "events";
  views?.show(events ? "events" : "code");
  if (events && item.block && scenarioBook) {
    const match = (catalog().events ?? []).find((event) => event.id === item.block || event.name === item.block);
    if (match) {
      scenarioBook.select(match.id);
      eventWorkbench?.refresh();
    }
  }
  const field = events ? document.querySelector("#event-source") : source;
  if (!field) return;
  const start = Math.max(0, item.range.start ?? 0);
  const end = Math.max(start, Math.min(field.value.length, item.range.end ?? start));
  const caretOnly = item.binding === "insert" || item.binding === "block";
  field.focus();
  field.setSelectionRange(start, caretOnly ? start : end);
  const line = field.value.slice(0, start).split("\n").length;
  field.scrollTop = Math.max(0, (line - 3) * 22);
}

function currentDiagnostics() {
  if (source.value !== editor.text) return [];
  return editor.diagnostics.filter((item) => item.revision == null || item.revision === editor.revision);
}

function topologyCombinatorIndex() {
  if (source.value !== editor.text) return null;
  return renderEditorTopo?.combinatorIndex ?? topologyPlanner.current?.combinatorIndex ?? null;
}

function activeCombinatorIndex() {
  let map = null;
  if (runningPublication()) {
    const fromTopology = topologyCombinatorIndex();
    map = manySections()
      ? (projectRun.combinatorIndex ?? fromTopology)
      : (editor.combinatorIndex() ?? fromTopology);
  }
  const combinatorFingerprint = (map?.entries ?? [])
    .filter((entry) => entry.sectionId === sections.active)
    .map((entry) => `${entry.anchor}:${entry.indexLabel ?? entry.label}:${entry.line ?? ""}`)
    .sort()
    .join("|");
  const marks = (map?.entries ?? [])
    .filter((entry) => entry.sectionId === sections.active)
    .map((entry) => `${entry.anchor}:${entry.indexLabel ?? entry.label}`);
  const indexPublication = confirmedConsumerPublication(map
    ? {
      graphKey: map.graphKey ?? publishedProjectGraphKey,
      sourceRevision: editorProjectToken(),
    }
    : publishedProjectGraphKey
      ? {
        graphKey: publishedProjectGraphKey,
        sourceRevision: editorProjectToken(),
      }
      : { graphKey: "", sourceRevision: "" });
  rememberConsumerSurfaceSource("index", indexPublication);
  observeConsumerApply("index", {
    marksFingerprint: marks.join("|"),
    combinatorFingerprint,
    indexNote,
    usedMap: Boolean(map),
    idleBadgesExpected: !runningPublication(),
  }, analysisCallPublication(indexPublication));
  return map;
}

function visibleIndexMarks() {
  const map = activeCombinatorIndex();
  if (!map) return [];
  return map.entries
    .filter((entry) => entry.sectionId === sections.active)
    .map((entry) => ({ anchor: entry.anchor, label: entry.indexLabel ?? entry.label }));
}

function renderLines() {
  const items = currentDiagnostics();
  if (selectedDiagnostic >= items.length) selectedDiagnostic = 0;
  const marks = visibleIndexMarks();
  const snap = wireSnapshot();
  const plan = editorWirePlan();
  const globals = projectWireScope(snap, sections.active, plan ? { plan } : {}).shared.map((item) => item.name).sort();
  indexNote = `${marks.map((item) => `${item.anchor}:${item.label}`).join("|")}\u0000${globals.join(",")}`;
  syncSchemePaintOptions(snap);
  codePaint(items.map((item, index) => ({ ...item, selected: index === selectedDiagnostic })));
}

function cell(tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}

function contributionText(value) {
  if (!Number.isInteger(value)) return String(value);
  if (value > 0) return `+${value}`;
  if (value < 0) return `\u2212${Math.abs(value)}`;
  return "0";
}

function disclosureElementId(key) {
  let id = disclosureIds.get(key);
  if (!id) {
    disclosureSerial += 1;
    id = `signal-detail-${disclosureSerial}`;
    disclosureIds.set(key, id);
  }
  return id;
}

function namedEventAddress(row) {
  const address = row?.address;
  if (row?.kind !== "event" || !address) return null;
  if (typeof address.sectionName !== "string" || address.sectionName === "") return null;
  if (typeof address.blockName !== "string" || address.blockName === "") return null;
  return address;
}

function declarationHeader(text, blockName) {
  const parsed = parseEventDeclarations(text);
  if (parsed.kind !== "declarations") return null;
  const header = parsed.declarations.find((item) => item.name === blockName)?.header;
  if (!header || !Number.isInteger(header.start) || !Number.isInteger(header.end)) return null;
  if (text.slice(header.start, header.end) !== blockName) return null;
  return header;
}

function revealEventName(row) {
  const field = document.querySelector("#event-source");
  const live = field?.value ?? "";
  views?.show("events");
  if (!field) return;
  if (field.value !== live && eventUi) {
    eventWriting = true;
    eventUi.showSource(live);
    eventWriting = false;
  }
  const header = declarationHeader(field.value, row.address.blockName);
  field.focus();
  delete field.dataset.eventPort;
  delete field.dataset.eventDirection;
  if (!header) return;
  field.setSelectionRange(header.start, header.end);
  const line = field.value.slice(0, header.start).split("\n").length;
  field.scrollTop = Math.max(0, (line - 3) * 22);
}

function showContributor(row) {
  const switched = row.sectionId && row.sectionId !== sections.active
    ? showProjectSection(row.sectionId, { jump: true })
    : false;
  if (namedEventAddress(row)) {
    if (switched) {
      window.requestAnimationFrame(() => revealEventName(row));
    } else {
      revealEventName(row);
    }
    return;
  }
  if (row.view === "events") {
    const openEvents = () => {
      views?.show("events");
      const match = (catalog().events ?? []).find((event) => event.name === row.name || event.id === row.name);
      if (match && scenarioBook) {
        scenarioBook.select(match.id);
        eventWorkbench?.refresh();
      }
      eventWorkbench?.focusOutput?.(row.port);
    };
    if (switched) window.requestAnimationFrame(openEvents);
    else openEvents();
    return;
  }
  views?.show("code");
  revealPlace({ view: "code", range: row.range, block: row.name });
}

function handleSignalToggle(key, details) {
  const group = details.closest(".fl-network-panel__group");
  if (group instanceof HTMLDetailsElement) {
    group.open = true;
    const summary = group.querySelector("summary");
    if (summary) summary.setAttribute("aria-expanded", "true");
  }
  const trigger = details.querySelector("[data-signal-disclosure]");
  if (trigger) trigger.setAttribute("aria-expanded", details.open ? "true" : "false");
  if (details.open) openSignals.add(key);
  else openSignals.delete(key);
}

function signalScrollers() {
  return [signalScroll].filter(Boolean);
}

function replaceSignalBody(scope, fragment) {
  const body = signalBodies[scope];
  if (!body) return;
  body.replaceChildren(fragment);
}

function resetEditorTopology() {
  clearTimeout(topologyDelay);
  topologyDelay = null;
  topologySerial += 1;
  configAnalysis.reset();
  topologyPlanner.reset();
  topologySyncMode = "full";
  renderEditorTopo = null;
  publishedProjectRevision = "";
  publishedProjectGraphKey = "";
  publishedProjectToken = "";
  publishedProjectDiagnostics = [];
  issueKey = "";
  networkIssueKey = "";
}

function editorWirePlan() {
  return topologyPlanner.wirePlan() ?? wirePlanFromTopology(renderEditorTopo);
}

function scheduleTopologyHeavy(sync, { immediate = false, whenSettled = null } = {}) {
  if (topologyUsesAnalysisBridge()) {
    clearTimeout(topologyDelay);
    topologyDelay = null;
    void analysisBridge.notifyTopologySync(sync, {
      immediate: immediate || !topologyPlanner.current,
      whenSettled,
    });
    return;
  }
  const stale = sync.topology;
  const scheduledRevision = sync.sourceRevision;
  const serial = ++topologySerial;
  const runHeavy = () => {
    const settle = () => {
      if (typeof whenSettled === "function") whenSettled();
    };
    if (serial !== topologySerial) {
      settle();
      return;
    }
    const snap = wireSnapshot();
    const targetRevision = sectionSourceKey(snap);
    const pendingToken = editorProjectToken();
    if (source.value !== editor.text) {
      settle();
      return;
    }
    if (topologyPlanner.pendingRevision() && topologyPlanner.pendingRevision() !== pendingToken) {
      settle();
      return;
    }
    const finishHeavy = (inspected) => {
      if (serial !== topologySerial) {
        settle();
        return;
      }
      if (sectionSourceKey(wireSnapshot()) !== targetRevision) {
        settle();
        return;
      }
      topologyPlanner.applyHeavy(snap, inspected);
      topologySyncMode = "sync";
      renderEditorTopo = topologyPlanner.current;
      ingestPublishedInspection(targetRevision, inspected, topologyPlanner.current?.graphKey ?? sync.graphKey);
      paintSignalTable();
      renderLines();
      settle();
    };
    if (configAnalysis.active) {
      void configAnalysis.inspectProject({
        revision: targetRevision,
        snapshot: snap,
      }).then((outcome) => {
        if (serial !== topologySerial || outcome.revision !== targetRevision) {
          settle();
          return;
        }
        finishHeavy(outcome.inspected);
      }).catch((error) => {
        if (serial !== topologySerial) {
          settle();
          return;
        }
        if (source.value !== editor.text || sectionSourceKey(wireSnapshot()) !== targetRevision) {
          settle();
          return;
        }
        if (error?.message === "analysis-reset" || error?.message === "analysis-disposed") {
          settle();
          return;
        }
        if (!configAnalysis.active) {
          const fallbackSnap = wireSnapshot();
          topologyPlanner.applyHeavyLocal(fallbackSnap);
          topologySyncMode = "sync";
          renderEditorTopo = topologyPlanner.current;
          ingestPublishedInspection(targetRevision, inspectSections(fallbackSnap, { profile: "base", engineHref }));
          paintSignalTable();
          renderLines();
          settle();
          return;
        }
        const retrySnap = wireSnapshot();
        void configAnalysis.inspectProject({
          revision: targetRevision,
          snapshot: retrySnap,
        }).then((outcome) => {
          if (serial !== topologySerial || outcome.revision !== targetRevision) {
            settle();
            return;
          }
          finishHeavy(outcome.inspected);
        }).catch(() => settle());
      });
      return;
    }
    if (!configAnalysis.active) {
      topologyPlanner.applyHeavyLocal(snap);
    } else {
      settle();
      return;
    }
    if (serial !== topologySerial || sectionSourceKey(wireSnapshot()) !== targetRevision) {
      settle();
      return;
    }
    topologySyncMode = "sync";
    renderEditorTopo = topologyPlanner.current;
    ingestPublishedInspection(targetRevision, inspectSections(snap, { profile: "base", engineHref }));
    paintSignalTable();
    renderLines();
    settle();
  };
  clearTimeout(topologyDelay);
  if (immediate || !stale) runHeavy();
  else topologyDelay = setTimeout(runHeavy, TOPOLOGY_DEBOUNCE_MS);
}

function waitBridgeTopologyIdle(timeoutMs = 30_000) {
  if (!topologyUsesAnalysisBridge() || !analysisBridge?.readPendingTopology) return Promise.resolve();
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const tick = () => {
      const telemetry = analysisBridge.controller?.readTelemetry?.();
      const debouncePending = telemetry?.heavyTimerPending === true;
      const pipelinePending = analysisBridge.readPendingTopology();
      const settled = analysisBridge.isReady?.() === true;
      if (!pipelinePending && !debouncePending && settled) {
        resolve();
        return;
      }
      if (Date.now() >= deadline) {
        resolve();
        return;
      }
      globalThis.setTimeout(tick, 40);
    };
    tick();
  });
}

async function awaitPublishedTopology() {
  if (source.value !== editor.text) return;
  const snapshot = wireSnapshot();
  const revision = sectionSourceKey(snapshot);
  if (topologyUsesAnalysisBridge() && analysisBridge?.awaitSyncSettled) {
    await analysisBridge.awaitSyncSettled();
  }
  const telemetry = topologyUsesAnalysisBridge()
    ? analysisBridge?.controller?.readTelemetry?.()
    : null;
  const debouncePending = telemetry?.heavyDueAt != null && telemetry.heavyDueAt > Date.now();
  const bridgePending = topologyUsesAnalysisBridge()
    && (analysisBridge?.readPendingTopology?.() || debouncePending);
  if (
    publishedProjectRevision === revision
    && topologyPlanner.current
    && (!topologyUsesAnalysisBridge() || analysisBridge?.isReady?.() === true)
  ) {
    await waitBridgeTopologyIdle();
    return;
  }
  if (bridgePending) {
    await waitBridgeTopologyIdle();
    if (
      publishedProjectRevision === revision
      && topologyPlanner.current
      && (!topologyUsesAnalysisBridge() || analysisBridge?.isReady?.() === true)
    ) {
      return;
    }
  }
  const sync = topologyPlanner.sync(snapshot, topologySyncOptions({ lightSync: true }));
  if (!sync.needsHeavy && topologyPlanner.current) {
    await waitBridgeTopologyIdle();
    return;
  }
  await new Promise((resolve) => {
    scheduleTopologyHeavy(sync, {
      immediate: true,
      whenSettled: resolve,
    });
  });
  await waitBridgeTopologyIdle();
}

function topologySyncOptions({ lightSync = false } = {}) {
  const snapshot = wireSnapshot();
  return {
    sourceRevision: lightSync ? editorProjectToken() : sectionSourceKey(snapshot),
    pendingRevision: editorProjectToken(),
    refreshPresentation: lightSync ? "light" : true,
  };
}

function presentationEditorTopology() {
  if (source.value !== editor.text) {
    renderEditorTopo = null;
    return null;
  }
  renderEditorTopo = topologyPlanner.current;
  return renderEditorTopo;
}

function commitEditorTopologyFromInput({ immediateHeavy = false } = {}) {
  if (source.value !== editor.text) {
    renderEditorTopo = null;
    return null;
  }
  const snapshot = wireSnapshot();
  const withholdHeavy = hasIncompleteRedOutput();
  if (withholdHeavy && topologyPlanner.current) {
    if (statusOk?.id === "document-state") statusOk.removeAttribute("id");
    const sync = {
      topology: topologyPlanner.current,
      graphChanged: false,
      needsHeavy: false,
      sourceRevision: sectionSourceKey(snapshot),
      graphKey: topologyPlanner.current.graphKey ?? "",
    };
    if (topologyUsesAnalysisBridge()) {
      void analysisBridge.notifyTopologySync(sync);
    }
    renderEditorTopo = topologyPlanner.current;
    return renderEditorTopo;
  }
  const sync = topologyPlanner.sync(snapshot, topologySyncOptions({ lightSync: false }));
  topologySyncMode = sync.needsHeavy ? "full" : "sync";
  if (sync.needsHeavy) {
    scheduleTopologyHeavy(sync, { immediate: immediateHeavy || !topologyPlanner.current });
  } else {
    clearTimeout(topologyDelay);
    topologyDelay = null;
    if (topologyUsesAnalysisBridge()) {
      void analysisBridge.notifyTopologySync(sync);
    }
    if (publishedProjectGraphKey !== "" && sync.graphKey === publishedProjectGraphKey) {
      publishedProjectRevision = sync.sourceRevision;
      publishedProjectToken = editorProjectToken();
      if (manySections()) issueKey = publishedProjectToken;
    }
  }
  renderEditorTopo = sync.topology ?? topologyPlanner.current;
  return renderEditorTopo;
}

function prepareEditorTopology({ immediateHeavy = false, lightSync = false } = {}) {
  if (source.value !== editor.text) {
    renderEditorTopo = null;
    return null;
  }
  const snapshot = wireSnapshot();
  const sync = topologyPlanner.sync(snapshot, topologySyncOptions({ lightSync }));
  topologySyncMode = sync.needsHeavy ? "full" : "sync";
  if (sync.needsHeavy) {
    scheduleTopologyHeavy(sync, { immediate: immediateHeavy || !topologyPlanner.current });
  } else {
    clearTimeout(topologyDelay);
    topologyDelay = null;
    if (topologyUsesAnalysisBridge()) {
      void analysisBridge.notifyTopologySync(sync);
    }
    if (publishedProjectGraphKey !== "" && sync.graphKey === publishedProjectGraphKey) {
      publishedProjectRevision = sync.sourceRevision;
      publishedProjectToken = editorProjectToken();
      if (manySections()) issueKey = publishedProjectToken;
    }
  }
  renderEditorTopo = sync.topology ?? topologyPlanner.current;
  return renderEditorTopo;
}

function activeEditorTopology() {
  const prepared = prepareEditorTopology({ immediateHeavy: !topologyPlanner.current });
  if (!prepared) return null;
  const revision = sectionSourceKey(wireSnapshot());
  return editorTopologyForRevision(prepared, revision) ?? prepared;
}

function publicationPanelTopology(bundle, runState) {
  if (runState !== "current" || !bundle?.networks?.length) return null;
  const revision = bundle.revision ?? null;
  const combinatorIndex = manySections()
    ? (revision && revision === projectRun.sourceKey
      ? projectRun.combinatorIndex
      : activeCombinatorIndex())
    : (revision && revision === editor.view().revision
      ? editor.combinatorIndex()
      : activeCombinatorIndex());
  const editorTopo = renderEditorTopo ?? (source.value === editor.text ? topologyPlanner.current : null);
  return {
    revision,
    networks: bundle.networks.map((wire) => ({
      id: wire.id,
      name: wire.name,
      color: wire.color,
      scope: wire.scope,
      sectionId: wire.sectionId ?? null,
      engineName: wire.engineName,
      ownerSectionId: wire.ownerSectionId ?? null,
      declared: true,
      sections: Array.isArray(wire.sections) ? wire.sections.slice() : [],
    })),
    connections: editorTopo?.connections ?? [],
    combinatorIndex,
  };
}

function signalPanelTopology(bundle, runState) {
  if (manySections() && runState === "current" && bundle?.networks?.length) {
    return publicationPanelTopology(bundle, runState);
  }
  const editorTopo = renderEditorTopo ?? (source.value === editor.text ? topologyPlanner.current : null);
  if (editorTopo) return editorTopo;
  return publicationPanelTopology(bundle, runState);
}

function bundleSignalKeys(bundle) {
  const networks = bundle?.networks ?? [];
  const keys = new Set();
  for (const network of networks ?? []) {
    for (const signal of network.signals ?? []) {
      if (!signal || typeof signal.type !== "string" || typeof signal.name !== "string") continue;
      keys.add(signalKey(network, signal));
    }
  }
  return keys;
}

function syncOpenSignals(bundle, runState) {
  if (runState !== "current") {
    openSignals.clear();
    return;
  }
  const live = bundleSignalKeys(bundle);
  for (const key of openSignals) {
    if (!live.has(key)) openSignals.delete(key);
  }
}

function syncOpenNetworkLinks(topology) {
  const live = new Set((topology?.networks ?? []).map(networkRowKey));
  for (const key of openNetworkLinks) {
    if (!live.has(key)) openNetworkLinks.delete(key);
  }
}

function visibleDisclosure(key) {
  const details = [...document.querySelectorAll("#live-signals details.fl-network-block__signal[data-signal-key]")]
    .find((node) => node.dataset.signalKey === key) ?? null;
  if (!details) return null;
  const group = details.closest(".fl-network-panel__group");
  if (group instanceof HTMLDetailsElement && !group.open) return null;
  if (details.closest("[hidden]")) return null;
  return details.querySelector("[data-signal-disclosure]") ?? details.querySelector("summary");
}

function captureSignalFocus() {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !signalPanel?.contains(active)) return null;
  if (active.matches("[data-connection-jump]")) {
    const line = active.closest(".fl-network-panel__connections li");
    const list = active.closest(".fl-network-panel__connections");
    const index = line && list ? [...list.children].indexOf(line) : -1;
    return {
      kind: "connection",
      blockId: active.closest(".fl-network-block")?.dataset.networkId ?? "",
      index,
      label: active.textContent ?? "",
    };
  }
  const host = active.closest("[data-signal-key]");
  if (!host?.dataset.signalKey) return null;
  return {
    kind: active.matches("[data-source-jump]") ? "source" : "toggle",
    key: host.dataset.signalKey,
    deviceId: active.dataset.deviceId || "",
    port: active.dataset.port || "",
    order: [...document.querySelectorAll("#live-signals details.fl-network-block__signal[data-signal-key]")]
      .map((node) => node.dataset.signalKey),
  };
}

function restoreSignalFocus(captured) {
  if (!captured) return;
  if (captured.kind === "connection") {
    const block = captured.blockId
      ? document.querySelector(`#live-signals .fl-network-block[data-network-id="${captured.blockId}"]`)
      : null;
    const list = block?.querySelector(".fl-network-panel__connections");
    const jump = list?.children[captured.index]?.querySelector("[data-connection-jump]")
      ?? [...(list?.querySelectorAll("[data-connection-jump]") ?? [])].find((node) => node.textContent === captured.label);
    if (jump) {
      jump.focus();
      return;
    }
    if (placeRemovedSignalFocus()) return;
    signalFilter?.focus();
    return;
  }
  const toggle = visibleDisclosure(captured.key);
  if (toggle) {
    if (captured.kind === "source") {
      const details = toggle.closest("details.fl-network-block__signal");
      const jump = [...(details?.querySelectorAll("[data-source-jump]") ?? [])].find((node) => (
        node.dataset.deviceId === captured.deviceId && node.dataset.port === captured.port
      ));
      (jump ?? toggle).focus();
      return;
    }
    toggle.focus();
    return;
  }
  const order = captured.order ?? [];
  const index = order.indexOf(captured.key);
  const later = order.slice(index + 1).map(visibleDisclosure).find(Boolean);
  const earlier = order.slice(0, Math.max(index, 0)).reverse().map(visibleDisclosure).find(Boolean);
  if (later || earlier) {
    (later ?? earlier).focus();
    return;
  }
  if (placeRemovedSignalFocus()) return;
  signalFilter?.focus();
}

function renderSignals(bundle, runState) {
  ensureSignalGroupUi();
  const captured = captureSignalFocus();
  const scrolls = signalScrollers();
  const tops = scrolls.map((node) => node.scrollTop);
  signalPanel.dataset.run = runState;
  syncOpenSignals(bundle, runState);
  const topology = signalPanelTopology(bundle, runState);
  syncOpenNetworkLinks(topology);
  const split = Boolean(topology?.networks?.some((network) => network.scope === "global" || network.scope === "local")
    || manySections());
  if (signalScroll) {
    signalScroll.dataset.split = split ? "true" : "false";
    signalScroll.dataset.signalLayout = "";
  }
  const filter = signalFilter.value.trim().toLowerCase();
  const { globalList, localList } = partitionNetworks(topology?.networks ?? [], sections.active);
  const combinatorIndex = topology?.combinatorIndex ?? activeCombinatorIndex();
  const common = {
    bundle: runState === "current" ? bundle : null,
    runState,
    filter,
    openSignals,
    openNetworkLinks,
    combinatorIndex,
    signalKey,
    onJump: showContributor,
    onSignalToggle: handleSignalToggle,
    disclosureId: disclosureElementId,
  };
  const globalOpts = {
    scope: "global",
    networks: globalList,
    connections: topology?.connections ?? [],
    emptyText: topology ? null : "",
    ...common,
  };
  const localOpts = {
    scope: "local",
    networks: localList,
    connections: topology?.connections ?? [],
    emptyText: topology ? "Нет сетей раздела" : "",
    ...common,
  };
  if (topologySyncMode === "sync" && signalBodies.global?.childElementCount > 0) {
    syncNetworkGroupBody(signalBodies.global, globalOpts);
    syncNetworkGroupBody(signalBodies.local, localOpts);
  } else {
    replaceSignalBody("global", renderNetworkGroup(globalOpts));
    replaceSignalBody("local", renderNetworkGroup(localOpts));
  }
  if (topologySyncMode === "sync" && runState === "current" && bundle) {
    syncSignalRunValues(signalBodies.global, { ...globalOpts, bundle });
    syncSignalRunValues(signalBodies.local, { ...localOpts, bundle });
  }
  applySignalGroups();
  scrolls.forEach((node, index) => {
    if (tops[index]) node.scrollTop = tops[index];
  });
  restoreSignalFocus(captured);
  const networkFingerprint = [...document.querySelectorAll("#live-signals .fl-network-block[data-network]")]
    .map((node) => node.dataset.network ?? "")
    .filter(Boolean)
    .sort()
    .join("|");
  const panelPublication = confirmedConsumerPublication({
    graphKey: topology?.graphKey ?? "",
    sourceRevision: topology?.sourceRevision ?? "",
  });
  rememberConsumerSurfaceSource("panel", panelPublication);
  observeConsumerApply("panel", {
    runState,
    networkFingerprint,
    connectionCount: topology?.connections?.length ?? 0,
  }, analysisCallPublication(panelPublication));
}

function recordDiagnosticsObserve(model, dirty, viewRevision, statusDiagnostics) {
  const pendingCheck = typeof editor.hasPendingWorkerCheck === "function" && editor.hasPendingWorkerCheck();
  const withheld = dirty || pendingCheck;
  const itemsFingerprint = (statusDiagnostics ?? [])
    .map((item) => `${item.code ?? ""}:${item.field ?? ""}:${item.sentence ?? ""}`)
    .join("|");
  const documentState = document.querySelector("#document-state")?.textContent?.trim() ?? "";
  const diagnosticsPublication = withheld
    ? confirmedConsumerPublication({ graphKey: "", sourceRevision: "" })
    : {
      graphKey: publishedProjectGraphKey,
      sourceRevision: publishedProjectRevision,
    };
  rememberConsumerSurfaceSource("diagnostics", diagnosticsPublication);
  observeConsumerApply("diagnostics", {
    kind: model.kind,
    summary: model.summary,
    documentState,
    itemsFingerprint,
    viewRevision: withheld ? null : viewRevision,
    diagnosticsSource: manySections() ? "view.diagnostics" : "editor.view().diagnostics",
  }, analysisCallPublication(diagnosticsPublication));
}

function paintDiagnosticList(items, revision) {
  const active = document.activeElement;
  const jumps = [...diagnosticsList.querySelectorAll("[data-notice]")];
  const activeIndex = jumps.indexOf(active);
  diagnosticsList.replaceChildren();
  let marked = false;
  items.forEach((item, index) => {
    const notice = document.createElement("div");
    notice.className = "fl-notice fl-notice--error";
    notice.dataset.notice = "true";
    notice.dataset.code = item.code;
    notice.dataset.field = item.field ?? "";
    notice.dataset.expected = item.expected ?? "";
    notice.dataset.binding = item.binding ?? "";
    notice.dataset.view = item.view ?? "code";
    notice.tabIndex = 0;
    if (index === selectedDiagnostic) notice.classList.add("fl-notice--selected");
    const meta = document.createElement("p");
    meta.className = "fl-notice__meta";
    meta.textContent = item.place || (item.line ? `Строка ${item.line}` : "Код");
    const text = document.createElement("p");
    text.textContent = item.sentence;
    notice.append(meta, text);
    const go = () => {
      selectedDiagnostic = index;
      const switched = Boolean(item.sectionId) && item.sectionId !== sections.active;
      if (switched) showProjectSection(item.sectionId, { jump: true });
      if (!switched && (source.value !== editor.text || String(editor.revision) !== revision)) return;
      render();
      const place = item.range ?? (item.sectionId ? item.sourceRange : null);
      if (place && source.value === editor.text) revealPlace({ ...item, range: place });
    };
    notice.addEventListener("click", (event) => {
      if (event.target instanceof HTMLButtonElement) return;
      go();
    });
    notice.addEventListener("focus", () => {
      if (selectedDiagnostic === index) return;
      selectedDiagnostic = index;
      renderLines();
    });
    if (item.range || (item.sectionId && item.sourceRange)) {
      const jump = document.createElement("button");
      jump.type = "button";
      jump.className = "fl-button";
      jump.dataset.jump = "true";
      jump.dataset.revision = revision;
      if (!marked) {
        jump.id = "status-jump";
        marked = true;
      }
      jump.textContent = item.jumpLabel || "К месту";
      jump.addEventListener("click", () => {
        go();
      });
      notice.append(jump);
    }
    diagnosticsList.append(notice);
  });
  if (activeIndex >= 0 && !diagnostics.hidden) diagnosticsList.querySelectorAll("[data-notice]")[activeIndex]?.focus();
}

function hasIncompleteRedOutput(text = editor.text) {
  const body = (source.value !== editor.text && typeof source.value === "string")
    ? source.value
    : text;
  return /red_output:\s*red_(?=\s*[,}\n]|$)/u.test(body ?? "");
}

function publicationDocumentReady() {
  if (!topologyUsesAnalysisBridge()) return true;
  return analysisBridge.isTopologyPublicationReady?.() ?? analysisBridge.isGraphSettled();
}

function ensureDocumentStateLabel(text = "Код проверен", { force = false } = {}) {
  if (!force) {
    if (hasIncompleteRedOutput()) {
      if (statusOk?.id === "document-state") statusOk.removeAttribute("id");
      return;
    }
    if (!publicationDocumentReady()) {
      if (statusOk?.id === "document-state") statusOk.removeAttribute("id");
      return;
    }
  }
  statusList.hidden = true;
  statusLine.hidden = false;
  statusLine.textContent = "";
  if (statusLine.id === "document-state") statusLine.removeAttribute("id");
  statusOk.hidden = false;
  statusOk.id = "document-state";
  statusOk.textContent = text;
}

function placeSummary(model) {
  documentDiagnostic.dataset.count = String(model.count);
  statusCount.textContent = String(model.count);
  const face = triggerView(model);
  if (model.list) {
    statusOk.hidden = true;
    statusOk.textContent = "";
    if (statusOk.id === "document-state") statusOk.removeAttribute("id");
    if (statusLine.id === "document-state") statusLine.removeAttribute("id");
    statusLine.hidden = face.text === "";
    statusLine.textContent = face.text;
    statusList.hidden = false;
    statusList.setAttribute("aria-label", face.label);
    return;
  }
  statusList.hidden = true;
  statusLine.hidden = false;
  statusLine.textContent = "";
  if (statusLine.id === "document-state") statusLine.removeAttribute("id");
  statusOk.hidden = false;
  statusOk.id = "document-state";
  statusOk.textContent = model.summary;
  statusList.setAttribute("aria-label", "Замечания");
}

function syncDiagnosticPanel(open) {
  if (open === appliedList) return;
  window.clearTimeout(panelTimer);
  appliedList = open;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (open) {
    diagnostics.hidden = false;
    if (reduced) {
      documentDiagnostic.dataset.open = "true";
      return;
    }
    documentDiagnostic.dataset.open = "false";
    window.requestAnimationFrame(() => {
      if (appliedList) documentDiagnostic.dataset.open = "true";
    });
    return;
  }
  documentDiagnostic.dataset.open = "false";
  if (reduced || diagnostics.hidden) {
    diagnostics.hidden = true;
    return;
  }
  const finish = (event) => {
    if (event.target !== diagnostics) return;
    if (!appliedList) diagnostics.hidden = true;
    diagnostics.removeEventListener("transitionend", finish);
  };
  diagnostics.addEventListener("transitionend", finish);
  panelTimer = window.setTimeout(() => {
    if (!appliedList) diagnostics.hidden = true;
  }, 280);
}

function queueAnnouncement(text, immediate) {
  if (!immediate && text === announced && documentLive.textContent === text) return;
  if (!immediate && text === pendingLive) return;
  clearTimeout(announceTimer);
  pendingLive = text;
  const publish = () => {
    pendingLive = "";
    if (documentLive.textContent !== text) documentLive.textContent = text;
    announced = text;
  };
  if (immediate) publish();
  else announceTimer = setTimeout(publish, 700);
}

function renderStatus(view) {
  const dirty = source.value !== editor.text;
  const statusDiagnostics = dirty
    ? []
    : (manySections() ? view.diagnostics : editor.view().diagnostics);
  const model = statusView({
    text: editor.text,
    dirty,
    checking: checking && !dirty,
    failed: playback.mode === "failed",
    playbackError: dirty ? "" : playbackError,
    playbackItem: dirty ? null : playbackItem,
    diagnostics: statusDiagnostics,
    revision: dirty ? null : view.revision,
  });
  if (!diagnosticApplied) {
    diagnosticApplied = true;
    const hasErrors = !dirty && (model.kind === "error" || model.kind === "errors");
    if (diagnosticMatches(workspaceLayout.diagnostic, {
      section: sections.active,
      text: editor.text,
      revision: editor.revision,
      hasErrors,
    })) listOpen = true;
  }
  editorStatus.dataset.kind = model.kind;
  editorStatus.dataset.revision = dirty ? "" : String(view.revision);
  if (model.kind === "ok") {
    if (hasIncompleteRedOutput() || !publicationDocumentReady()) {
      listOpen = false;
      editorStatus.hidden = false;
      editorStatus.dataset.kind = "checking";
      if (statusOk?.id === "document-state") statusOk.removeAttribute("id");
      placeSummary({ ...model, kind: "checking" });
      statusList.setAttribute("aria-expanded", "false");
      syncDiagnosticPanel(false);
      paintDiagnosticList([], "");
      recordDiagnosticsObserve(model, dirty, view.revision, statusDiagnostics);
      queueAnnouncement(model.summary, false);
      return;
    }
    listOpen = false;
    editorStatus.hidden = true;
    placeSummary(model);
    ensureDocumentStateLabel(model.summary, {
      force: !hasIncompleteRedOutput() && publicationDocumentReady(),
    });
    statusList.setAttribute("aria-expanded", "false");
    syncDiagnosticPanel(false);
    paintDiagnosticList([], "");
    recordDiagnosticsObserve(model, dirty, view.revision, statusDiagnostics);
    queueAnnouncement(model.summary, false);
    return;
  }
  editorStatus.hidden = false;
  if (model.kind === "checking" || model.kind === "dirty") {
    listOpen = false;
    placeSummary(model);
    statusList.setAttribute("aria-expanded", "false");
    syncDiagnosticPanel(false);
    paintDiagnosticList([], "");
    recordDiagnosticsObserve(model, dirty, view.revision, statusDiagnostics);
    queueAnnouncement(model.summary, false);
    return;
  }
  if (!model.list) listOpen = false;
  placeSummary(model);
  statusList.setAttribute("aria-expanded", listOpen ? "true" : "false");
  syncDiagnosticPanel(listOpen);
  paintDiagnosticList(model.items, dirty ? "" : String(view.revision));
  recordDiagnosticsObserve(model, dirty, view.revision, statusDiagnostics);
  queueAnnouncement(model.summary, model.kind === "stopped");
}

function recordDuration(name, started) {
  try {
    performance.measure(name, { start: started, end: performance.now() });
  } catch {
    // Замер не меняет прогон.
  }
}

function render() {
  const started = performance.now();
  try {
    renderView();
  } finally {
    recordDuration("fl-editor-render", started);
  }
}

function paintEditorSurface() {
  if (topologyUsesAnalysisBridge()) {
    presentationEditorTopology();
  } else {
    prepareEditorTopology({ immediateHeavy: false, lightSync: true });
  }
  renderLines();
  paintSignalTable();
  renderStatus(projectView(editor.view()));
  const panelKind = editorStatus.dataset.kind;
  if (panelKind === "ok" && editor.view().diagnostics?.length === 0) {
    ensureDocumentStateLabel();
  }
  if (
    configAnalysis.active
    && analysisBridge?.isTopologyPublicationReady?.()
    && !hasIncompleteRedOutput()
    && editor.view().diagnostics?.length === 0
    && source.value === editor.text
    && (editorStatus?.dataset?.kind ?? "") === "ok"
  ) {
    ensureDocumentStateLabel("Код проверен", { force: true });
  }
  paintHistoryButtons();
}

function renderEditorSurface() {
  const started = performance.now();
  try {
    paintEditorSurface();
  } finally {
    recordDuration("fl-editor-render", started);
  }
}

let issueKey = "";
let paintedTree = "";
let viewedSection = null;
const sectionViews = new Map();

function currentSectionView() {
  if (!views) return "code";
  if (window.matchMedia("(max-width: 900px)").matches && views.narrowView === "networks") return "networks";
  return views.primary;
}

function syncSectionView(_global) {
  if (!views) return;
  if (!layoutApplied) {
    layoutApplied = true;
    const choice = chooseView({
      primary: workspaceLayout.primary,
      narrow: workspaceLayout.narrow,
    });
    views.restore({
      primary: choice.primary,
      narrowView: choice.narrow,
      networksOpen: workspaceLayout.networks !== false,
    });
    viewedSection = sections.active;
    sectionViews.set(sections.active, views.primary);
    return;
  }
  if (viewedSection && viewedSection !== sections.active) sectionViews.set(viewedSection, currentSectionView());
  if (viewedSection === sections.active) return;
  viewedSection = sections.active;
  const stored = sectionViews.get(sections.active);
  if (stored === "overview") views.show("code");
  else if (stored) views.show(stored);
  else if (views.primary === "overview") views.show("code");
}

function outlineTree(nodes) {
  return (nodes ?? []).map((node) => `${node.id}:${node.type}:${node.name}[${node.children ? outlineTree(node.children) : ""}]`).join("|");
}

function refreshProjectIssues() {
  if (!manySections()) {
    projectIssues = [];
    issueKey = "";
    return;
  }
  const key = editorProjectToken();
  if (key === issueKey) return;
  if (key === publishedProjectToken
    || (publishedProjectGraphKey !== "" && topologyPlanner.current?.graphKey === publishedProjectGraphKey)) {
    issueKey = key;
    projectIssues = publishedProjectDiagnostics;
  }
}

function paintSectionChrome() {
  const node = findTreeNode(sections.tree, sections.active);
  const global = node?.type === "global-section";
  syncSectionView(global);
  const stamp = `${sections.active}|${outlineTree(sections.tree)}`;
  if (!projectTree || stamp === paintedTree) return;
  paintedTree = stamp;
  projectTree.refresh();
}

function renderPlaybackControls(view = null) {
  const model = view ?? projectView(editor.view());
  const currentText = source.value === editor.text;
  const publication = model.publication;
  const runnable = currentText && model.canLaunch && playback.mode !== "failed";
  playButton.disabled = playback.mode === "running" ? false : !(currentText && model.canLaunch);
  paintPlaybackButton(playButton, playback.mode === "running", { paused: "Запустить", running: "Приостановить" });
  playbackStatus.textContent = playback.mode === "running"
    ? "Запущено"
    : playback.mode === "failed"
      ? "Остановлено"
      : "Приостановлено";
  const stepSettling = playback.mode === "running" || Boolean(playback.pending) || checking;
  stepButton.disabled = !runnable || stepSettling;
  backButton.disabled = !model.canStepBack || playback.mode !== "paused" || Boolean(playback.pending) || checking;
  const resetSettling = playback.mode === "running" || Boolean(playback.pending) || checking;
  resetButton.disabled = !currentText || !model.canLaunch || resetSettling;
  paintHistoryButtons();
  toolbar.dataset.playback = playback.mode;
  toolbar.setAttribute("aria-busy", playback.pending || checking ? "true" : "false");
  const shownTick = publication ? publication.tick : model.staleRun?.tick;
  tickValue.textContent = shownTick === undefined || shownTick === null ? "—" : String(shownTick);
  tickValue.dataset.current = publication ? "true" : "false";
}

function renderRunChrome(view = null) {
  schemeInputMetrics.runChromeCalls += 1;
  const model = view ?? projectView(editor.view());
  renderPlaybackControls(model);
  paintSignalTable(model);
  schemeInputMetrics.workbenchRefreshCalls += 1;
  eventWorkbench?.refresh();
}

function renderView() {
  schemeInputMetrics.renderViewCalls += 1;
  if (topologyUsesAnalysisBridge()) {
    if (!topologyPlanner.current && source.value === editor.text && !analysisBootstrapPending) {
      prepareEditorTopology({
        immediateHeavy: true,
        lightSync: false,
      });
    } else {
      presentationEditorTopology();
    }
  } else {
    prepareEditorTopology({ immediateHeavy: false });
  }
  refreshProjectIssues();
  paintSectionChrome();
  const view = projectView(editor.view());
  const holdingField = heldSchemeSerial !== null && heldSchemeSerial === schemeSerial;
  if (!holdingField && document.activeElement !== source && source.value !== view.text) source.value = view.text;
  renderLines();
  renderRunChrome(view);
  renderStatus(view);
}

function renderSchemeTypingSurface({ runChrome = false } = {}) {
  const started = performance.now();
  try {
    if (runChrome) {
      schemeRunInvalidated = false;
      renderRunChrome();
    } else renderPlaybackControls();
    paintEditorSurface();
  } finally {
    recordDuration("fl-editor-render", started);
  }
}

function rejected(message) {
  const error = new Error(message);
  error.code = "rejected";
  return error;
}

function eventLineRange(line) {
  const text = eventUi?.source.value ?? "";
  if (!Number.isInteger(line) || line < 1) return null;
  const rows = text.split("\n");
  if (line > rows.length) return null;
  let start = 0;
  for (let index = 0; index < line - 1; index += 1) start += rows[index].length + 1;
  return { start, end: start + rows[line - 1].length };
}

function notePlaybackError(revision, error) {
  if (revision !== editor.revision || source.value !== editor.text) {
    clearPlaybackNote();
    return;
  }
  const mapped = formatDiagnostic(error, editor.scriptBlocks());
  playbackError = mapped.message || (error instanceof Error ? error.message : "Запуск остановлен");
  const phase = mapped.phase || (error?.phase === "init" || error?.phase === "main" ? error.phase : "");
  const block = mapped.deviceId || (error?.deviceId !== undefined && error?.deviceId !== null && error?.deviceId !== ""
    ? String(error.deviceId)
    : "");
  const sourceLine = Number.isInteger(error?.sourceLine) ? error.sourceLine : mapped.sourceLine;
  const selected = scenarioBook?.selected();
  const range = error?.range
    ?? (sourceLine && (!block || !selected || selected.id === block) ? eventLineRange(sourceLine) : null);
  if (!phase && !block && !range) {
    playbackItem = null;
    return;
  }
  const code = mapped.code && mapped.code !== "rejected" ? mapped.code : "script-error";
  playbackItem = {
    code,
    message: playbackError || "Сценарий остановился. Причина не распознана; проверьте init, before и after.",
    field: "",
    block,
    view: "events",
    phase,
    binding: range ? "value" : "block",
    precise: Boolean(range),
    range,
    tick: error?.tick ?? "",
  };
}

function failureOf(result) {
  const item = result?.diagnostics?.[0];
  const place = item?.place ? `${item.place}: ` : "";
  const error = rejected(place + (result?.message || item?.message || "Запуск не выполнен"));
  error.code = result?.code || item?.code || "rejected";
  const block = result?.deviceId || item?.block;
  if (block) error.deviceId = block;
  const phase = result?.phase || item?.phase;
  if (phase === "init" || phase === "main") error.phase = phase;
  const sourceLine = Number.isInteger(result?.sourceLine) ? result.sourceLine : item?.sourceLine;
  if (Number.isInteger(sourceLine)) error.sourceLine = sourceLine;
  else if (Number.isInteger(item?.line)) error.sourceLine = item.line;
  if (item?.range) error.range = item.range;
  return error;
}

function retireSchemeDraft() {
  const field = document.querySelector("#event-source");
  releaseSharedRun(field instanceof HTMLElement ? field : "playback");
}

function scriptDiagnostic(code, message, block = null, extra = {}) {
  const range = extra.range ?? null;
  return {
    ok: false,
    diagnostics: [{
      code,
      message,
      field: block,
      block,
      view: "events",
      binding: range ? "value" : "block",
      precise: Boolean(range),
      range,
      line: extra.line ?? null,
    }],
  };
}

function scenarioNetworkNames() {
  const scope = publishedWireScope(wireSnapshot());
  return [...scope.local, ...scope.shared].map((wire) => wire.name);
}

function schemeRuntime() {
  if (scenarioBook && eventUi) {
    scenarioBook.consumeForm(eventUi.scenarioSnapshot(), { includeSource: workPrimary === "events" });
  }
  implicitEventId = null;
  const events = editor.index().devices.filter((device) => device.kind === "event" && device.id);
  const scenario = eventUi?.scenarioSnapshot() ?? null;
  const blocks = events.map((device) => ({
    id: device.id,
    source: scenarioBook ? scenarioBook.sourceOf(device.id) : "",
  }));
  const eventText = typeof scenario?.source === "string" ? scenario.source : "";
  const eventDocument = events.length === 0 ? parseEventDeclarations(eventText) : null;
  if (eventDocument?.kind === "declarations" && !eventDocument.ok) {
    const item = eventDocument.diagnostics[0];
    const line = item.range ? eventText.slice(0, item.range.start).split("\n").length : null;
    return scriptDiagnostic(item.code, item.message, item.block, { range: item.range, line });
  }
  const sectionDeclarations = eventDocument?.kind === "declarations" && eventDocument.ok;
  const sectionClass = events.length === 0
    && !sectionDeclarations
    && /export[ \t]+class[ \t]+[A-Za-z_$][\w$]*[ \t]+extends[ \t]+EventCombinator\b/.test(eventText);
  const compiled = sectionClass || sectionDeclarations
    ? { ok: true, mode: "worker", moduleSource: "", blocks: [] }
    : compileBoundSources(blocks, engineHref);
  if (!compiled.ok) return scriptDiagnostic(compiled.code, compiled.message, compiled.block ?? null);
  if (compiled.mode !== "worker") return { ok: true, mode: "plain" };
  const timeout = readTimeoutMs(Number(scenario?.timeoutMs));
  if (!timeout.ok) return scriptDiagnostic(timeout.code, timeout.message);
  const held = { moduleSource: compiled.moduleSource, blocks: compiled.blocks.map((block) => ({ ...block })) };
  return {
    ok: true,
    mode: "worker",
    blocks: held.blocks,
    open(circuit) {
      if (sectionDeclarations) {
        const attached = attachSectionDeclarations(circuit, scenario, scenarioNetworkNames(), {
          sectionName: findTreeNode(sections.tree, sections.active)?.name ?? "",
        });
        if (!attached.ok) {
          const error = new Error(attached.message);
          error.code = attached.code;
          throw error;
        }
        if (!attached.attached) return openCompiledWorker(held.moduleSource, timeout.timeoutMs, circuit);
        const bound = compileDeclarationModule(attached.source, attached.devices, engineHref, eventSectionNames());
        if (!bound.ok) {
          const error = new Error(bound.message);
          error.code = bound.code;
          throw error;
        }
        implicitEventId = attached.devices[0]?.id ?? null;
        held.moduleSource = bound.moduleSource;
        held.blocks.splice(0, held.blocks.length, ...bound.blocks);
        return openCompiledWorker(held.moduleSource, timeout.timeoutMs, circuit);
      }
      if (!sectionClass) return openCompiledWorker(held.moduleSource, timeout.timeoutMs, circuit);
      const attached = attachSectionScenario(circuit, scenario, scenarioNetworkNames());
      if (!attached.ok) {
        const error = new Error(attached.message);
        error.code = attached.code;
        throw error;
      }
      if (!attached.attached) return openCompiledWorker(held.moduleSource, timeout.timeoutMs, circuit);
      const bound = compileBoundSources([{ id: attached.id, source: attached.source }], engineHref);
      if (!bound.ok) {
        const error = new Error(bound.message);
        error.code = bound.code;
        error.deviceId = attached.id;
        throw error;
      }
      implicitEventId = attached.id;
      held.moduleSource = bound.moduleSource;
      held.blocks.splice(0, held.blocks.length, ...bound.blocks);
      return openCompiledWorker(held.moduleSource, timeout.timeoutMs, circuit);
    },
  };
}

async function openCompiledWorker(moduleSource, timeoutMs, circuit) {
  const opened = await openScenarioWorker(moduleSource, timeoutMs);
  let stopped = false;
  const facade = {
    replayInit: true,
    ...(Array.isArray(opened.executor.phases) ? { phases: opened.executor.phases } : {}),
    prepare(request) {
      return Promise.resolve(opened.executor.prepare(request)).then((response) => {
        if (stopped) throw new RuntimeError("worker-stopped", "Исполнитель сценария остановлен");
        return response;
      });
    },
    stop() {
      stopped = true;
      opened.executor.stop?.();
    },
  };
  try {
    const simulation = await circuit.createSimulation({ executor: facade });
    return {
      simulation,
      stop() {
        stopped = true;
        opened.executor.stop?.();
        opened.release?.();
      },
    };
  } catch (error) {
    stopped = true;
    opened.executor.stop?.();
    opened.release?.();
    throw error;
  }
}

async function openProject(compiled) {
  const timeout = readTimeoutMs(Number(eventUi?.scenarioSnapshot().timeoutMs));
  if (!timeout.ok) {
    const error = new Error(timeout.message);
    error.code = timeout.code;
    throw error;
  }
  return openCompiledWorker(compiled.moduleSource, timeout.timeoutMs, compiled.circuit);
}

async function launchProject() {
  const snapshot = currentSnapshot();
  const launched = await projectRun.launch(snapshot, { engineHref, open: openProject });
  if (!launched.applied) {
    projectIssues = launched.diagnostics ?? [];
    return launched;
  }
  projectIssues = [];
  projectSchemeKey = schemeRevisionKey(snapshot);
  return launched;
}

function settledRun(scheduledEpoch) {
  return scheduledEpoch === runEpoch;
}

async function perform(scheduledEpoch) {
  const started = performance.now();
  try {
    if (!settledRun(scheduledEpoch)) return;
    if (manySections()) {
      if (!projectRun.publication) {
        const launched = await launchProject();
        if (!settledRun(scheduledEpoch)) return;
        if (!launched.applied) {
          if (launched.stale) return;
          throw failureOf(launched);
        }
        paintEditorSurface();
        return;
      }
      const stepped = await projectRun.step();
      if (!settledRun(scheduledEpoch)) return;
      if (!stepped.applied) {
        if (stepped.stale) return;
        throw failureOf(stepped);
      }
      return;
    }
    if (!editor.view().publication) {
      if (scenarioBook) {
        const gate = scenarioBook.launchGate(catalog());
        if (gate.ok === false) throw rejected(gate.diagnostics[0]?.message || "Привязки сценария не готовы к запуску");
      }
      const launched = await editor.launch();
      if (!settledRun(scheduledEpoch)) return;
      if (!launched.applied) {
        if (launched.stale) return;
        throw failureOf(launched);
      }
      return;
    }
    const stepped = await editor.step();
    if (!settledRun(scheduledEpoch)) return;
    if (!stepped.applied) {
      if (stepped.stale) return;
      throw failureOf(stepped);
    }
  } catch (error) {
    if (!settledRun(scheduledEpoch)) return;
    if (error?.code !== "step-busy") notePlaybackError(editor.revision, error);
    throw error;
  } finally {
    recordDuration("fl-editor-perform", started);
  }
}

let allowLeave = false;

function draftNeedsConfirm(result) {
  const previous = draft.savedSnapshot();
  const current = currentSnapshot();
  if (previous && draft.same(current, previous)) return false;
  if (!previous && draft.same(current, initialSnapshot())) return false;
  if (result?.ok && result.code !== "idle") return false;
  return true;
}

function leaveEditor(event) {
  const link = event.currentTarget;
  const targetHref = link instanceof HTMLAnchorElement ? link.href : null;
  const result = draftSaveBridge ? draftSaveBridge.flushPagehide() : draft.flush();
  if (result?.code === "recovery") {
    allowLeave = true;
    return;
  }
  if (!draftNeedsConfirm(result)) {
    reportDraft(result);
    allowLeave = true;
    return;
  }
  event.preventDefault();
  reportDraft(result);
  void confirmLeaveEditor(targetHref);
}

async function confirmLeaveEditor(targetHref) {
  const stamp = currentSnapshot();
  const leave = await showAppConfirm(document, {
    title: "Несохранённый черновик",
    message: LEAVE_DRAFT_MESSAGE,
    confirmLabel: "Уйти",
    danger: true,
  });
  if (!leave) return;
  const now = currentSnapshot();
  if (!draft.same(stamp, now)) return;
  allowLeave = true;
  if (targetHref) window.location.assign(targetHref);
}

function saveWorkspace() {
  writeLayout(storageAccess.session, window.location.pathname, workspaceLayout);
}

function rememberViews(state) {
  workspaceLayout.primary = state.primary;
  workspaceLayout.networks = state.networksOpen;
  workspaceLayout.narrow = state.narrowView;
  saveWorkspace();
}

function rememberSignals() {
  workspaceLayout.signals = {
    global: signalGroupOpen.global !== false,
    local: signalGroupOpen.local !== false,
  };
  saveWorkspace();
}

function rememberDiagnostic() {
  workspaceLayout.diagnostic = listOpen ? {
    open: true,
    section: sections.active,
    edition: editionOf(editor.text),
    revision: editor.revision,
  } : null;
  saveWorkspace();
}

function forgetBoundLayout() {
  workspaceLayout.folders = null;
  workspaceLayout.diagnostic = null;
  sectionViews.clear();
  projectTree?.restoreFolders(null);
  saveWorkspace();
}

const layoutStorageKeyPath = layoutStorageKey(window.location.pathname);
const hasSavedSignalLayout = (() => {
  try {
    const raw = storageAccess.session?.getItem?.(layoutStorageKeyPath);
    return raw !== null && raw !== "";
  } catch {
    return false;
  }
})();
const signalGroupOpen = {
  global: hasSavedSignalLayout ? workspaceLayout.signals.global !== false : true,
  local: hasSavedSignalLayout ? workspaceLayout.signals.local !== false : true,
};

function applySignalGroup(scope) {
  const open = signalGroupOpen[scope] !== false;
  const band = signalBands[scope];
  const summary = signalGroupButtons[scope];
  if (band) {
    band.open = open;
    band.dataset.open = open ? "true" : "false";
  }
  if (summary && band) summary.setAttribute("aria-expanded", band.open ? "true" : "false");
}

function refreshSignalBandNodes() {
  signalBands.global = document.querySelector("#signal-band-global");
  signalBands.local = document.querySelector("#signal-band-local");
  signalGroupButtons.global = document.querySelector("#signal-group-global");
  signalGroupButtons.local = document.querySelector("#signal-group-local");
  signalBodies.global = document.querySelector("[data-signal-body='global']");
  signalBodies.local = document.querySelector("[data-signal-body='local']");
}

function applySignalGroups() {
  refreshSignalBandNodes();
  applySignalGroup("global");
  applySignalGroup("local");
}

let signalGroupsBound = false;
function ensureSignalGroupUi() {
  refreshSignalBandNodes();
  if (!signalGroupsBound) {
    signalGroupsBound = true;
    for (const scope of ["global", "local"]) {
      const band = signalBands[scope];
      const summary = signalGroupButtons[scope];
      const syncGroupChrome = () => {
        if (!band) return;
        signalGroupOpen[scope] = band.open;
        band.dataset.open = band.open ? "true" : "false";
        summary?.setAttribute("aria-expanded", band.open ? "true" : "false");
      };
      band?.addEventListener("toggle", () => {
        syncGroupChrome();
        rememberSignals();
      });
      summary?.addEventListener("click", (event) => {
        event.preventDefault();
        band.open = !band.open;
        syncGroupChrome();
        rememberSignals();
      });
    }
  }
  applySignalGroups();
}

ensureSignalGroupUi();
signalFilter?.addEventListener("input", render);
source.addEventListener("keydown", (event) => {
  if (!isFormatShortcut(event)) return;
  event.preventDefault();
  formatDocument();
});

source.addEventListener("compositionstart", () => {
  composing = true;
});
source.addEventListener("compositionend", () => {
  composing = false;
});

source.addEventListener("beforeinput", (event) => {
  if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
    event.preventDefault();
    return;
  }
  if (event.isComposing || composing) return;
  const lineBreak = event.inputType === "insertLineBreak" || event.inputType === "insertParagraph";
  if (lineBreak && source.getAttribute("aria-expanded") === "true") return;
  inputCaret = { start: source.selectionStart, end: source.selectionEnd };
  const plan = planStructuralInput(source.value, {
    inputType: event.inputType,
    data: event.data,
    start: source.selectionStart,
    end: source.selectionEnd,
  }, autoPairs, editor.formatting(), source.value === editor.text ? editor.reading() : null);
  if (!plan) return;
  event.preventDefault();
  applyStructural(plan);
});

function copyPairs(pairs) {
  return (pairs ?? []).map((pair) => ({ open: pair.open, close: pair.close }));
}

function replacedEntireDocument(previousText, nextText) {
  if (typeof previousText !== "string" || typeof nextText !== "string") return false;
  if (previousText === nextText || nextText.length < 40) return false;
  const head = Math.min(24, previousText.length, nextText.length);
  return head < 8 || previousText.slice(0, head) !== nextText.slice(0, head);
}

function commitSchemeInputLegacy(operation) {
  if (operation.serial !== schemeSerial) return;
  const superseded = editor.revision !== operation.revision
    && editor.text !== operation.text
    && source.value !== operation.text;
  if (superseded) {
    if (heldSchemeSerial === operation.serial) heldSchemeSerial = null;
    return;
  }
  clearPlaybackNote();
  const runChrome = schemeRunInvalidated;
  if (operation.text !== editor.text) {
    const replaced = editor.replace(operation.text, {
      before: operation.before,
      after: operation.after,
      pairs: operation.pairs,
    });
    if (replaced?.pairs) autoPairs = replaced.pairs;
  }
  if (heldSchemeSerial === operation.serial) heldSchemeSerial = null;
  followScheme();
  storeDraft(editor.text);
  if (source.value !== editor.text) {
    writing = true;
    source.value = editor.text;
    placeCaret(operation.after);
    writing = false;
  }
  renderSchemeTypingSurface({ runChrome });
}

function commitSchemeInput(operation) {
  if (!topologyUsesAnalysisBridge()) {
    commitSchemeInputLegacy(operation);
    return;
  }
  if (operation.serial !== schemeSerial) return;
  const superseded = editor.revision !== operation.revision
    && editor.text !== operation.text
    && source.value !== operation.text;
  if (superseded) {
    if (heldSchemeSerial === operation.serial) heldSchemeSerial = null;
    return;
  }
  clearPlaybackNote();
  const runChrome = schemeRunInvalidated;
  if (operation.text !== editor.text) {
    const previousText = editor.text;
    const entireDocument = replacedEntireDocument(previousText, operation.text);
    const replaced = editor.replace(operation.text, {
      before: operation.before,
      after: operation.after,
      pairs: operation.pairs,
    });
    if (replaced?.pairs) autoPairs = replaced.pairs;
    if (source.value !== editor.text) {
      writing = true;
      source.value = editor.text;
      writing = false;
    }
    commitEditorTopologyFromInput({
      immediateHeavy: !topologyPlanner.current || entireDocument,
    });
  }
  if (heldSchemeSerial === operation.serial) heldSchemeSerial = null;
  followScheme();
  storeDraft(editor.text);
  if (source.value !== editor.text) {
    writing = true;
    source.value = editor.text;
    placeCaret(operation.after);
    writing = false;
  }
  renderSchemeTypingSurface({ runChrome });
}

source.addEventListener("input", (event) => {
  if (writing || echo) return;
  if (source.value === editor.text) return;
  // Стенд и прочие bulk-правки: value меняют до synthetic input (isTrusted === false).
  if (event.isTrusted) return;
  if (source.value.length === editor.text.length && source.value !== editor.text) {
    inputCaret = null;
    commitSourceIfDiverged();
    event.stopImmediatePropagation();
    return;
  }
  const typedEdit = inputCaret != null
    && Math.abs(source.value.length - editor.text.length) <= 2
    && (source.value.startsWith(editor.text) || editor.text.startsWith(source.value));
  if (!typedEdit) {
    inputCaret = null;
    commitSourceIfDiverged();
    event.stopImmediatePropagation();
  }
}, true);

source.addEventListener("input", (event) => {
  topologyPlaybackGate = false;
  if (writing || echo) return;
  if (!event.isComposing && inputCaret && editor.text !== source.value) {
    autoPairs = adoptPairs(autoPairs, editor.text, source.value);
  }
  const pending = playback.pending;
  const schemeInputText = source.value;
  const operation = {
    serial: ++schemeSerial,
    revision: editor.revision,
    text: schemeInputText,
    before: inputCaret,
    after: { start: source.selectionStart, end: source.selectionEnd },
    pairs: copyPairs(autoPairs),
    inputType: event.inputType,
    deferred: Boolean(pending),
  };
  inputCaret = null;
  if (operation.text !== editor.text) {
    heldSchemeSerial = operation.serial;
    invalidateSharedRun(source);
  } else stopPlayback();
  const finish = () => commitSchemeInput(operation);
  if (pending) pending.then(finish, finish);
  else finish();
});

function commitSourceIfDiverged() {
  if (writing || echo || source.value === editor.text) return;
  const operation = {
    serial: ++schemeSerial,
    revision: editor.revision,
    text: source.value,
    before: inputCaret,
    after: { start: source.selectionStart, end: source.selectionEnd },
    pairs: copyPairs(autoPairs),
    inputType: "insertReplacementText",
    deferred: false,
  };
  inputCaret = null;
  if (operation.text !== editor.text) {
    heldSchemeSerial = operation.serial;
    invalidateSharedRun(source);
  }
  commitSchemeInput(operation);
}

playButton.addEventListener("click", () => {
    if (playback.mode === "running") {
    playback.pause();
    checking = false;
    render();
    if (manySections() && projectRun.publication) paintEditorSurface();
    return;
  }
  playback.clearFailure();
  clearPlaybackNote();
  commitSourceIfDiverged();
  const revision = editor.revision;
  render();
  void awaitPublishedTopology().then(() => {
    checking = true;
    if (topologyUsesAnalysisBridge()) topologyPlaybackGate = true;
    render();
    if (revision !== editor.revision || source.value !== editor.text) return;
    return playback.start();
  }).catch((error) => {
    notePlaybackError(revision, error);
  }).finally(() => {
    checking = false;
    render();
  });
});

stepButton.addEventListener("click", async () => {
  if (playback.mode === "running") return;
  commitSourceIfDiverged();
  if (source.value !== editor.text) return;
  playback.clearFailure();
  clearPlaybackNote();
  const revision = editor.revision;
  const epoch = runEpoch;
  render();
  try {
    await awaitPublishedTopology();
    checking = true;
    if (topologyUsesAnalysisBridge()) topologyPlaybackGate = true;
    render();
    if (epoch !== runEpoch || revision !== editor.revision || source.value !== editor.text) return;
    if (!runningPublication()) {
      const launched = manySections() ? await launchProject() : await editor.launch();
      if (epoch !== runEpoch || revision !== editor.revision || source.value !== editor.text) return;
      if (!launched.applied) {
        if (launched.stale) return;
        throw failureOf(launched);
      }
    } else await playback.step();
  } catch (error) {
    if (epoch !== runEpoch || revision !== editor.revision || source.value !== editor.text) return;
    notePlaybackError(revision, error);
  } finally {
    checking = false;
    render();
  }
});

backButton.addEventListener("click", async () => {
  const outcome = manySections() ? await projectRun.back() : await editor.back();
  clearPlaybackNote();
  if (!outcome.applied) playbackError = outcome.message || "";
  render();
});

resetButton.addEventListener("click", () => {
  if (resetButton.disabled) return;
  releaseSharedRun("playback");
});

undoButton.addEventListener("click", () => applyHistory("undo"));
redoButton.addEventListener("click", () => applyHistory("redo"));

document.addEventListener("keydown", (event) => {
  const action = historyAction(event);
  if (!action || keepsLocalHistory(document.activeElement)) return;
  event.preventDefault();
  applyHistory(action);
});

if (usesMacShortcut()) {
  formatTip.textContent = "Форматировать код · ⌥⌘L";
  undoTip.textContent = "Отменить правку · ⌘Z";
  redoTip.textContent = "Повторить правку · ⇧⌘Z";
}

function historyAction(event) {
  if (event.isComposing || event.keyCode === 229 || event.altKey) return null;
  const key = typeof event.key === "string" && event.key.length === 1 ? event.key.toLowerCase() : "";
  const undoKey = event.code === "KeyZ" || key === "z" || key === "я";
  const redoKey = event.code === "KeyY" || key === "y" || key === "н";
  if (usesMacShortcut()) {
    if (!event.metaKey || event.ctrlKey) return null;
    if (undoKey && event.shiftKey) return "redo";
    if (undoKey && !event.shiftKey) return "undo";
    return null;
  }
  if (!event.ctrlKey || event.metaKey) return null;
  if (undoKey && event.shiftKey) return "redo";
  if (undoKey && !event.shiftKey) return "undo";
  if (redoKey && !event.shiftKey) return "redo";
  return null;
}

function keepsLocalHistory(node) {
  if (!node || node === source) return false;
  if (node.isContentEditable) return true;
  const tag = node.tagName;
  if (tag === "TEXTAREA") return !node.disabled && !node.readOnly;
  if (tag !== "INPUT") return false;
  const type = (node.type || "text").toLowerCase();
  const textual = ["text", "search", "url", "tel", "email", "password", "number"].includes(type);
  return textual && !node.disabled && !node.readOnly;
}

function applyHistory(action) {
  if (workPrimary === "events") {
    applyEventHistory(action);
    return;
  }
  const available = action === "redo" ? editor.canRedo : editor.canUndo;
  if (!available) return;
  releaseSharedRun(source);
  restoreHistory(action === "redo" ? editor.redo() : editor.undo());
}

function applyStructural(plan) {
  const before = inputCaret ?? { start: source.selectionStart, end: source.selectionEnd };
  autoPairs = plan.pairs ?? [];
  if (plan.text === source.value) {
    source.setSelectionRange(plan.caret, plan.caret);
    editor.rememberPairs(autoPairs);
    echo = true;
    source.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
    echo = false;
    return;
  }
  invalidateSharedRun(source);
  writing = true;
  source.value = plan.text;
  source.setSelectionRange(plan.caret, plan.caret);
  writing = false;
  editor.replace(plan.text, { before, after: { start: plan.caret, end: plan.caret }, pairs: autoPairs });
  if (source.value !== editor.text) {
    writing = true;
    source.value = editor.text;
    source.setSelectionRange(plan.caret, plan.caret);
    writing = false;
  }
  storeDraft(editor.text);
  renderSchemeTypingSurface({ runChrome: schemeRunInvalidated });
  echo = true;
  source.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  echo = false;
}

function formatDocument() {
  if (workPrimary === "events") return eventUi.formatSource();
  const caret = { start: source.selectionStart, end: source.selectionEnd };
  const reading = source.value === editor.text ? editor.reading() : null;
  const preview = editor.format(caret, {
    previewOnly: true,
    tokens: reading?.tokens,
    structure: reading?.structure,
  });
  if (preview.changed || source.value !== editor.text) releaseSharedRun(source);
  else stopPlayback();
  const scroll = source.scrollTop;
  const beforeLine = source.value.slice(0, source.selectionStart).split("\n").length;
  const line = Number.parseFloat(getComputedStyle(source).lineHeight) || 22;
  const outcome = editor.format(caret, {
    computed: preview.computed,
    boundText: preview.boundText,
    boundRevision: preview.boundRevision,
    boundFormats: preview.boundFormats,
    boundSelection: preview.boundSelection,
  });
  autoPairs = outcome.pairs ?? autoPairs;
  if (!outcome.applied) {
    renderEditorSurface();
    return;
  }
  const cursor = outcome.cursor ?? { start: 0, end: 0 };
  writing = true;
  source.value = editor.text;
  placeCaret(cursor);
  writing = false;
  storeDraft(editor.text);
  renderEditorSurface();
  placeCaret(cursor);
  const afterLine = source.value.slice(0, cursor.start).split("\n").length;
  const max = Math.max(0, source.scrollHeight - source.clientHeight);
  source.scrollTop = Math.min(max, Math.max(0, scroll + (afterLine - beforeLine) * line));
}

function valuesMatch(left, right) {
  if (!left || !right) return false;
  if (left === right) return true;
  try {
    return JSON.stringify(JSON.parse(left)) === JSON.stringify(JSON.parse(right));
  } catch {
    return false;
  }
}

function followScheme() {
  if (applyingSettings || !scenarioBook || !eventUi) return;
  scenarioBook.reconcile(catalog());
  const patch = scenarioBook.formPatch(catalog());
  if (!patch) return;
  const current = eventUi.scenarioSnapshot();
  if (current.everyTick === patch.everyTick
    && current.inputChanged === patch.inputChanged
    && (current.stateText === patch.stateText || valuesMatch(current.stateText, patch.stateText))) return;
  eventUi.applyRunState(patch);
}

function restoreHistory(outcome) {
  autoPairs = outcome?.pairs ?? [];
  writing = true;
  source.focus();
  if (source.value !== editor.text) source.value = editor.text;
  placeCaret(outcome?.cursor);
  writing = false;
  followScheme();
  storeDraft(editor.text);
  render();
  placeCaret(outcome?.cursor);
}

function placeCaret(cursor) {
  if (!cursor || !Number.isInteger(cursor.start) || !Number.isInteger(cursor.end)) return;
  const end = Math.min(source.value.length, Math.max(cursor.start, cursor.end));
  const start = Math.min(end, Math.max(0, cursor.start));
  source.setSelectionRange(start, end);
}

formatButton.addEventListener("click", () => formatDocument());

statusList.addEventListener("click", () => {
  if (statusList.hidden) return;
  listOpen = !listOpen;
  rememberDiagnostic();
  render();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !listOpen) return;
  if (document.activeElement !== statusList && !diagnostics.contains(document.activeElement)) return;
  event.preventDefault();
  listOpen = false;
  rememberDiagnostic();
  render();
  statusList.focus();
});

diagnosticsList.addEventListener("keydown", (event) => {
  const items = [...diagnosticsList.querySelectorAll("[data-notice]")];
  if (items.length === 0) return;
  if (!["ArrowDown", "ArrowUp", "Home", "End", "Enter"].includes(event.key)) return;
  const current = document.activeElement?.closest("[data-notice]");
  const index = Math.max(0, items.indexOf(current));
  event.preventDefault();
  let next = index;
  if (event.key === "ArrowDown") next = Math.min(items.length - 1, index + 1);
  if (event.key === "ArrowUp") next = Math.max(0, index - 1);
  if (event.key === "Home") next = 0;
  if (event.key === "End") next = items.length - 1;
  selectedDiagnostic = next;
  if (event.key === "Enter") {
    items[next].querySelector("[data-jump]")?.click();
    return;
  }
  items.forEach((item, index) => {
    item.classList.toggle("fl-notice--selected", index === next);
  });
  items[next].focus();
  renderLines();
});

function paintSnapshot(snapshot) {
  resetEditorTopology();
  stopPlayback();
  clearPlaybackNote();
  checking = false;
  listOpen = false;
  forgetBoundLayout();
  const next = normalizeDraftSnapshot(snapshot);
  if (next) sections = next;
  const replaced = editor.replace(next?.scheme ?? snapshot.scheme, { pairs: [] });
  autoPairs = replaced?.changed === false ? editor.pairs : [];
  editor.clearRun();
  writing = true;
  if (source.value !== editor.text) source.value = editor.text;
  writing = false;
  eventWriting = true;
  eventUi.applyScenario(next?.scenario ?? snapshot.scenario);
  openScenarioBook(true, next?.scenario ?? snapshot.scenario, next?.book ?? snapshot.book ?? null);
  eventSlots = new Map();
  sectionPlaces.clear();
  useHistory();
  eventWriting = false;
  render();
  paintHistoryButtons();
}

function applyProjectClear() {
  resetEditorTopology();
  const initial = initialSnapshot();
  const previousIdentity = projectIdentitySession.snapshot().identity;
  const freshIdentity = identityFromDraft(initial);
  const replaced = projectIdentitySession.replace(freshIdentity);
  if (!replaced.ok) {
    projectIdentitySession.load();
    showDraftNote(PROJECT_IDENTITY_NOTICE[replaced.code] ?? "Не удалось сбросить сведения о проекте.");
    return false;
  }
  const result = draft.clear(initial);
  if (!result.ok) {
    projectIdentitySession.replace(previousIdentity);
    document.flDriveProjectSync?.primeSnapshot(currentSnapshot(), workbenchRevision);
    showDraftNote(DRAFT_NOTICE[result.code] ?? DRAFT_NOTICE.unavailable);
    return false;
  }
  showDraftNote("");
  workbenchRevision += 1;
  document.flDriveProjectSync?.afterLocalClear(initial, workbenchRevision);
  paintSnapshot(initial);
  return true;
}

async function onClearProject() {
  const driveSync = document.flDriveProjectSync;
  const identity = projectIdentitySession.snapshot().identity;
  const dirty = draftDirtyForMenu();

  const finishClear = () => {
    const ok = applyProjectClear();
    if (!ok) return false;
    try {
      removeLegacySessionDraft(window, LEGACY_DRAFT_KEY);
    } catch {
      /* localStorage уже обновлён */
    }
    return true;
  };

  if (!identity.syncEnabled || !driveSync) {
    if (dirty) {
      const confirmed = await showAppConfirm(document, {
        title: "Очистить черновик",
        message: CLEAR_MESSAGE,
        confirmLabel: "Очистить",
        danger: true,
      });
      if (!confirmed) return;
    }
    finishClear();
    return;
  }

  if (driveSync.isClearBusy?.()) return;

  const revision = workbenchRevision;
  const projectId = identity.projectId;
  const flushed = draft.flush();
  const snapshot = currentSnapshot();
  driveSync.onLocalDraftResult(flushed, snapshot);
  if (!flushed.ok) {
    showDraftNote(DRAFT_NOTICE[flushed.code] ?? DRAFT_NOTICE.unavailable);
    return;
  }
  if (projectIdentitySession.snapshot().identity.projectId !== projectId) return;

  const wait = showClearSyncWait(document, driveSync);
  let syncResult;
  try {
    syncResult = await driveSync.syncBeforeClear({ revision, projectId });
  } finally {
    wait.close();
  }

  if (!syncResult.ok) {
    if (syncResult.code === "stale" || syncResult.code === "project-changed" || syncResult.code === "busy") {
      return;
    }
    const confirmed = await showClearWithoutSaveConfirm(document, { message: syncResult.message });
    if (!confirmed) return;
    if (workbenchRevision > revision || projectIdentitySession.snapshot().identity.projectId !== projectId) {
      return;
    }
  }

  finishClear();
}

function applyImported(snapshot) {
  const result = draft.writeNow(snapshot);
  if (!result.ok) {
    showDraftNote(DRAFT_NOTICE[result.code] ?? DRAFT_NOTICE.unavailable);
    return false;
  }
  showDraftNote("");
  paintSnapshot(snapshot);
  return true;
}

document.querySelectorAll("a[href]").forEach((link) => {
  link.addEventListener("click", leaveEditor);
});
window.addEventListener("pagehide", () => {
  if (draftSaveBridge) {
    const result = draftSaveBridge.flushPagehide();
    if (result?.ok || result?.code === "recovery") {
      if (result?.ok) showDraftNote("");
      return;
    }
    reportDraft(result, { pagehide: true });
    return;
  }
  reportDraft(draft.flush(), { pagehide: true });
});
window.addEventListener("beforeunload", (event) => {
  if (allowLeave) return;
  if (draftSaveBridge) {
    if (draft.readRecoveryRaw?.()) return;
    return;
  }
  const result = draft.flush();
  if (!draftNeedsConfirm(result)) return;
  event.preventDefault();
  event.returnValue = "";
});

mountCaretComplete(source, {
  suggest(selectionStart, selectionEnd) {
    if (source.value !== editor.text) {
      releaseSharedRun(source);
      editor.replace(source.value);
      autoPairs = editor.pairs;
    }
    const listed = editor.suggestions({
      offset: selectionStart,
      selectionEnd,
      revision: editor.revision,
    });
    const presentationTopo = listed.revision === editor.revision ? (renderEditorTopo ?? null) : null;
    const hintsPublicationData = presentationTopo
      ? {
        graphKey: presentationTopo.graphKey ?? "",
        sourceRevision: presentationTopo.sourceRevision ?? "",
      }
      : { graphKey: "", sourceRevision: "" };
    rememberConsumerSurfaceSource("hints", hintsPublicationData);
    const hintsPublication = analysisCallPublication(hintsPublicationData);
    if (typeof window !== "undefined") window.__flLastHintsPublication = hintsPublication;
    observeConsumerApply("hints", {
      suggestionRevision: listed.revision,
      contextKind: listed.context?.kind ?? "none",
      optionsFingerprint: (listed.items ?? []).slice(0, 12).map(
        (item) => item.insert ?? item.value ?? item.name ?? "",
      ).join("|"),
    }, hintsPublication);
    return listed;
  },
  finish(reason, area) {
    if (area.value !== editor.text) {
      releaseSharedRun(area);
      editor.replace(area.value);
      autoPairs = editor.pairs;
    }
    if (reason === "comma") {
      const listed = editor.suggestions({
        offset: area.selectionStart,
        selectionEnd: area.selectionEnd,
        revision: editor.revision,
      });
      if (listed.context?.kind === "key" && Array.isArray(listed.context.keys) && listed.items.length > 0) {
        return { applied: false, handled: true, list: listed };
      }
      return { applied: false, handled: false };
    }
    if (area.value !== editor.text) return { applied: false, reason: "stale", handled: reason === "tab" };
    const listed = editor.suggestions({
      offset: area.selectionStart,
      selectionEnd: area.selectionEnd,
      revision: editor.revision,
    });
    if (!listed.applied || listed.context?.kind !== "network") {
      return { applied: false, handled: false };
    }
    const outcome = editor.finishNetwork({
      revision: listed.revision,
      color: listed.context.color,
      name: listed.context.slice,
      range: listed.context.range,
      anchor: listed.anchor,
      selectionStart: area.selectionStart,
      selectionEnd: area.selectionEnd,
      tab: reason === "tab",
    });
    if (outcome.applied) {
      releaseSharedRun(area);
      autoPairs = editor.pairs;
      const cursor = outcome.cursor ?? listed.context.range.start + outcome.text.length;
      writing = true;
      area.value = editor.text;
      area.setSelectionRange(cursor, cursor);
      writing = false;
      storeDraft(editor.text);
      render();
    }
    return { applied: outcome.applied === true, handled: reason === "tab", reason: outcome.reason };
  },
  insertTab(area) {
    if (area.value !== editor.text) {
      releaseSharedRun(area);
      editor.replace(area.value);
    }
    releaseSharedRun(area);
    const outcome = editor.replaceRange(
      { start: area.selectionStart, end: area.selectionEnd },
      "\t",
    );
    autoPairs = editor.pairs;
    if (!outcome.applied) return;
    writing = true;
    area.value = editor.text;
    const cursor = outcome.cursor ?? { start: area.value.length, end: area.value.length };
    area.setSelectionRange(cursor.start, cursor.end);
    writing = false;
    storeDraft(editor.text);
    render();
  },
  commit(item, suggestion) {
    if (source.value !== editor.text) {
      releaseSharedRun(source);
      editor.replace(source.value);
      autoPairs = editor.pairs;
      storeDraft(editor.text);
      render();
      return { applied: false, reason: "stale" };
    }
    releaseSharedRun(source);
    const token = item.insert ?? item.value ?? item.name;
    const beforeText = source.value;
    const outcome = editor.applySuggestion({
      revision: suggestion.revision,
      kind: suggestionKind(item),
      choice: suggestionChoice(item),
      name: token,
      color: suggestion.context.color,
      range: suggestion.context.range,
      use: suggestionUse(item, token),
      leaf: item.leaf,
      anchor: suggestion.anchor,
      selectionStart: source.selectionStart,
      selectionEnd: source.selectionEnd,
    });
    if (!outcome.applied) return outcome;
    autoPairs = outcome.pairs ?? adoptPairs(autoPairs, beforeText, editor.text);
    const cursor = Number.isInteger(outcome.cursor)
      ? outcome.cursor
      : suggestion.context.range.start + outcome.text.length;
    writing = true;
    source.value = editor.text;
    source.setSelectionRange(cursor, cursor);
    writing = false;
    storeDraft(editor.text);
    render();
    return { ...outcome, reopen: outcome.reopen === true };
  },
});

function paintSignalTable(view = null) {
  const events = workPrimary === "events";
  signalPanel.dataset.source = events ? "events" : "scheme";
  const current = view ?? projectView(editor.view());
  if (current.publication) renderSignals(current.publication, "current");
  else if (current.staleRun) renderSignals(current.staleRun, "stale");
  else renderSignals(null, "none");
}

function paintHistoryButtons() {
  if (workPrimary === "events") {
    undoButton.disabled = eventAt <= 0;
    redoButton.disabled = eventAt >= eventPast.length - 1;
    return;
  }
  undoButton.disabled = !editor.canUndo;
  redoButton.disabled = !editor.canRedo;
}

function historyKey() {
  const block = scenarioBook?.selected()?.id || "pending";
  return `${sections.active}:${block}`;
}

function eventEntryText(entry) {
  return typeof entry === "string" ? entry : entry.text;
}

function eventEntrySelection(entry, text) {
  if (typeof entry === "string") {
    const end = text.length;
    return { start: end, end };
  }
  const end = text.length;
  const start = Math.min(entry.start ?? end, end);
  const selectionEnd = Math.min(entry.end ?? start, end);
  return { start, end: Math.max(start, selectionEnd) };
}

function readEventEntry(field = eventUi.source) {
  return {
    text: field.value,
    start: field.selectionStart,
    end: field.selectionEnd,
  };
}

function useHistory(id = historyKey()) {
  let slot = eventSlots.get(id);
  if (!slot) {
    slot = { past: [readEventEntry()], at: 0 };
    eventSlots.set(id, slot);
  }
  eventPast = slot.past;
  eventAt = slot.at;
  return slot;
}

function rememberSlot() {
  const slot = eventSlots.get(historyKey());
  if (slot) slot.at = eventAt;
}

function rememberEventText(event) {
  if (eventWriting) return;
  if (eventUi.source.formatBatch) return;
  useHistory();
  const value = eventUi.source.value;
  if (eventEntryText(eventPast[eventAt]) === value) return;
  if (event?.inputType === "historyUndo" && eventEntryText(eventPast[eventAt - 1]) === value) {
    eventAt -= 1;
    rememberSlot();
    paintHistoryButtons();
    return;
  }
  if (event?.inputType === "historyRedo" && eventEntryText(eventPast[eventAt + 1]) === value) {
    eventAt += 1;
    rememberSlot();
    paintHistoryButtons();
    return;
  }
  eventPast = eventPast.slice(0, eventAt + 1);
  eventPast.push(readEventEntry());
  eventAt = eventPast.length - 1;
  const slot = eventSlots.get(historyKey());
  if (slot) {
    slot.past = eventPast;
    slot.at = eventAt;
  }
  paintHistoryButtons();
}

function applyEventHistory(action) {
  useHistory();
  const next = eventAt + (action === "undo" ? -1 : 1);
  if (next < 0 || next >= eventPast.length) return;
  eventAt = next;
  eventWriting = true;
  eventUi.source.focus();
  const entry = eventPast[eventAt];
  const text = eventEntryText(entry);
  const selection = eventEntrySelection(entry, text);
  eventUi.source.value = text;
  eventUi.source.setSelectionRange(selection.start, selection.end);
  eventUi.source.dispatchEvent(new InputEvent("input", { bubbles: true }));
  eventWriting = false;
  rememberSlot();
  paintHistoryButtons();
}

function pushEventSettings(action) {
  if (!action?.config) return;
  const current = readEventSettings(editor.text, action.config.name);
  const same = current
    && current.everyTick === action.config.everyTick
    && current.inputChanged === action.config.inputChanged
    && valuesMatch(current.stateText, action.config.stateText);
  if (same) return;
  releaseSharedRun(source);
  applyingSettings = true;
  const result = editor.applyEventSettings(action.config.name, action.config);
  if (result.ok && result.changed) {
    writing = true;
    if (source.value !== editor.text) source.value = editor.text;
    writing = false;
    scenarioBook.noteSettings(action.config.name, readEventSettings(editor.text, action.config.name));
  }
  applyingSettings = false;
}

function openScenarioBook(stored, scenario, book) {
  scenarioBook = createScenarioBook();
  const opened = scenarioBook.open({ stored, scenario, book, catalog: catalog() });
  editor.setEventBindingSource(() => scenarioBook.launchGate(catalog()));
  editor.setEventRuntime(schemeRuntime);
  if (opened.form) eventUi.applyRunState(opened.form);
  if (!stored) eventUi.setBaseline(eventUi.scenarioSnapshot());
}

eventUi = mountEventSession(document, {
  embedded: true,
  suggest: "event-caret",
  initialScenario: openedDraft.scenario ?? sections.scenario,
  onChange(detail) {
    if (detail?.settings && scenarioBook && !applyingSettings) {
      pushEventSettings(scenarioBook.consumeForm(eventUi.scenarioSnapshot(), { includeSource: workPrimary === "events" }));
    }
    if (detail?.source) storeDraft();
    if (detail?.source) retireSchemeDraft();
    else storeDraft();
    if (detail?.source) render();
  },
  onFormatSnapshot(before) {
    useHistory();
    const current = eventPast[eventAt];
    if (eventEntryText(current) !== eventUi.source.value) return;
    eventPast[eventAt] = {
      text: eventEntryText(current),
      start: before.start,
      end: before.end,
    };
    const slot = eventSlots.get(historyKey());
    if (slot) slot.past[eventAt] = eventPast[eventAt];
  },
  networks() {
    const scope = publishedWireScope(wireSnapshot());
    return [...scope.local, ...scope.shared];
  },
  addresses() {
    return eventAddressCatalog();
  },
  onCreateNetwork(name) {
    const next = declareDraftNetwork(currentSnapshot(), sections.active, name);
    if (!next) return false;
    sections = next;
    networkIssueKey = "";
    return true;
  },
  paintNetworks() {
    if (workPrimary !== "events") return;
    paintSignalTable();
  },
});
eventWorkbench = mountEventWorkbench(document, {
  catalog: activeCatalog,
  book: () => scenarioBook,
  reservedNames: () => publishedWireScope(wireSnapshot()).reserved,
  schemeReady: () => source.value === editor.text && editor.diagnostics.length === 0,
  device: (id) => editor.publishedEvent(id || implicitEventId || ""),
  sectionSource: () => sections.scenario?.source ?? "",
  playbackIssue: () => playbackItem,
  paintIssues(marks) {
    eventUi.showIssues(marks);
  },
  onQuietSource(text) {
    eventWriting = true;
    eventUi.showSource(text);
    eventWriting = false;
    useHistory();
    paintHistoryButtons();
  },
  onBindings() {
    retireSchemeDraft();
    storeDraft();
    render();
  },
  showCode() {
    views?.show("code");
    source.focus();
  },
});
useHistory();
openScenarioBook(openedDraft.status === "ok", eventUi.scenarioSnapshot(), openedDraft.status === "ok" ? (sections.book ?? null) : null);
useHistory();
eventUi.source.addEventListener("input", rememberEventText);
eventUi.source.addEventListener("compositionend", () => {
  storeDraft();
});
function draftDirtyForMenu() {
  return !draft.same(currentSnapshot(), initialSnapshot());
}

async function applyProjectIdentitySnapshot({ identity, snapshot, md5Checksum, modifiedTime }) {
  const replaced = projectIdentitySession.replace(identity);
  if (!replaced.ok) {
    return { ok: false, notice: "Не удалось записать сведения о проекте." };
  }
  const result = draft.writeNow(snapshot);
  if (!result.ok) {
    showDraftNote(DRAFT_NOTICE[result.code] ?? DRAFT_NOTICE.unavailable);
    return { ok: false, notice: DRAFT_NOTICE[result.code] ?? DRAFT_NOTICE.unavailable };
  }
  showDraftNote("");
  paintSnapshot(snapshot);
  workbenchRevision += 1;
  document.flDriveProjectSync?.afterOpenFromDrive?.({ md5Checksum, modifiedTime });
  document.flDriveProjectSync?.noteWorkbenchChange(snapshot, workbenchRevision);
  return { ok: true };
}

document.flDriveProjects = {
  snapshot: currentSnapshot,
  isDirty: draftDirtyForMenu,
  identity: () => projectIdentitySession.snapshot().identity,
  identitySession: projectIdentitySession,
  initialSnapshot,
  async replaceProject({ identity, snapshot }) {
    return applyProjectIdentitySnapshot({ identity, snapshot });
  },
  async applyOpened({ decoded, fileId, writable, md5Checksum, modifiedTime }) {
    const identity = identityAfterDriveOpen(decoded, fileId, writable);
    return applyProjectIdentitySnapshot({
      identity,
      snapshot: decoded.snapshot,
      md5Checksum,
      modifiedTime,
    });
  },
};

const driveProjectsUi = installDriveProjectsDialog(window, {
  getHandlers: () => document.flDriveProjects,
});

document.flDriveProjectOpen = document.flDriveProjects;

mountTopbarMenu({
  session: draft,
  changed: draftDirtyForMenu,
  snapshot: currentSnapshot,
  clear: applyProjectClear,
  replace: applyImported,
  notify: showDraftNote,
  beforeExport: () => {
    if (draftSaveBridge?.snapshotReadyForExport()) return true;
    showDraftNote(DRAFT_SNAPSHOT_NOT_READY);
    return false;
  },
  onClearProject,
  openProjects: () => driveProjectsUi?.openDialog(),
});

const restoredLayout = chooseView({
  primary: workspaceLayout.primary,
  narrow: workspaceLayout.narrow,
});
views = createWorkViews(workbench, {
  initial: {
    primary: restoredLayout.primary,
    networksOpen: workspaceLayout.networks !== false,
    narrowView: restoredLayout.narrow,
  },
  onChange(state) {
    if (workPrimary === "code" && state.primary !== "code") rememberPlace();
    workPrimary = state.primary;
    if (state.primary === "code") applyCodePlace();
    paintSignalTable();
    eventWorkbench?.refresh();
    paintHistoryButtons();
  },
  onSelect: rememberViews,
});

let lastNavigationOpenPlan = null;
const configureNavigationHost = createConfigurePageNavigationHost({
  getSessionId: () => String(workbenchRevision),
  getActiveSectionId: () => sections.active,
  getActiveView: () => views.primary,
  showProjectSection,
  views,
  revealPlace,
});
const configureNavigationOpenPort = createConfigureNavigationOpenPort(configureNavigationHost);
document.flNavigationBrowser = {
  openPort(plan) {
    lastNavigationOpenPlan = plan ? structuredClone(plan) : null;
    configureNavigationOpenPort.openPort(plan);
  },
  restoreEditorFocus() {
    if (lastNavigationOpenPlan) configureNavigationOpenPort.restoreEditorFocus(lastNavigationOpenPlan);
  },
};

syncSchemePaintOptions();
codePaint = mountCodePaint(
  source,
  (text, diagnostics) => paintConfiguration(text, diagnostics, schemePaintOptions),
  gutter,
  {
    signature: () => indexNote,
    paintOptions: () => schemePaintOptions,
    syncPaintOptions: () => syncSchemePaintOptions(),
  },
);
showDraftNote(openedDraft.notice);
projectTree = mountProjectTree(document, {
  nodes: () => sections.tree,
  active: () => sections.active,
  snapshot: currentSnapshot,
  open: (id) => showProjectSection(id),
  apply: adoptSnapshot,
  onFolders(ids) {
    const current = workspaceLayout.folders;
    const same = Array.isArray(current) && current.length === ids.length && current.every((id, index) => id === ids[index]);
    if (same) return;
    workspaceLayout.folders = ids;
    saveWorkspace();
  },
  onIssue(issue) {
    if (issue?.sectionId) showProjectSection(issue.sectionId, { jump: true });
    revealPlace(issue);
  },
});
projectTree.restoreFolders(workspaceLayout.folders);
let incoming = null;
const conflictDialog = document.createElement("dialog");
conflictDialog.id = "draft-conflict";
conflictDialog.className = "fl-dialog";
const conflictTitle = document.createElement("h2");
conflictTitle.id = "draft-conflict-title";
conflictTitle.textContent = "Две версии черновика";
const conflictText = document.createElement("p");
conflictText.textContent = DRAFT_NOTICE.conflict;
const conflictKeep = document.createElement("button");
conflictKeep.type = "button";
conflictKeep.className = "fl-button";
conflictKeep.dataset.draftKeep = "true";
conflictKeep.textContent = "Оставить этот текст";
const conflictTake = document.createElement("button");
conflictTake.type = "button";
conflictTake.className = "fl-button";
conflictTake.dataset.draftTake = "true";
conflictTake.textContent = "Взять другую версию";
const conflictDownload = document.createElement("button");
conflictDownload.type = "button";
conflictDownload.className = "fl-button";
conflictDownload.dataset.draftDownload = "true";
conflictDownload.textContent = "Скачать текущий текст";
const conflictBody = document.createElement("div");
conflictBody.className = "fl-panel__body fl-stack";
const conflictActions = document.createElement("div");
conflictActions.className = "fl-row";
conflictActions.append(conflictKeep, conflictTake, conflictDownload);
conflictBody.append(conflictTitle, conflictText, conflictActions);
conflictDialog.append(conflictBody);
conflictDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
});
document.body.append(conflictDialog);

function showConflict(result, { modal = true } = {}) {
  if (result && Object.hasOwn(result, "snapshot")) {
    incoming = { snapshot: result.snapshot, revision: result.revision ?? null };
  }
  showDraftNote(DRAFT_NOTICE.conflict);
  if (modal && !conflictDialog.open) conflictDialog.showModal();
}

conflictKeep.addEventListener("click", () => {
  const rawRecovery = draft.readRecoveryRaw?.();
  if (rawRecovery && draftSaveBridge) {
  const recoveryOpened = draftSaveBridge.tryApplyRecoveryOnLoad({
    scheme: sections.scheme,
    scenario: sections.scenario,
    active: sections.active,
    tree: sections.tree,
    revision: draft.savedRevision(),
  });
    if (recoveryOpened.kind === "recovery-conflict" && recoveryOpened.record) {
      const record = recoveryOpened.record;
      const sectionId = record.sectionId ?? record.activeSection ?? record.active;
      const scheme = String(record.scheme ?? record.sectionScheme ?? record.text ?? "");
      if (scheme && sectionId) {
        const tree = structuredClone(sections.tree ?? []);
        const node = findTreeNode(tree, sectionId);
        if (node) node.scheme = scheme;
        const snap = normalizeDraftSnapshot({
          ...currentSnapshot({ forDraft: true }),
          scheme: sectionId === sections.active ? scheme : sections.scheme,
          tree,
        });
        if (snap) {
          sections = snap;
          editor.replace(sections.scheme);
          source.value = sections.scheme;
          draftInputRevision = String(editor.revision ?? "");
          const result = draft.writeNow(snap);
          if (!result.ok) {
            showDraftNote(DRAFT_NOTICE[result.code] ?? DRAFT_NOTICE.unavailable);
            return;
          }
          draft.clearRecovery?.();
          incoming = null;
          showDraftNote("");
          conflictDialog.close();
          rememberEditorInputRevision();
          render();
          return;
        }
      }
    }
  }
  const result = draft.writeNow(currentSnapshot());
  if (!result.ok) {
    showDraftNote(DRAFT_NOTICE[result.code] ?? DRAFT_NOTICE.unavailable);
    return;
  }
  incoming = null;
  showDraftNote("");
  conflictDialog.close();
});
conflictTake.addEventListener("click", () => {
  const chosen = incoming?.snapshot ?? initialSnapshot();
  if (!incoming?.snapshot) {
    if (!applyImported(initialSnapshot())) return;
  } else {
    const adopted = draft.adopt(chosen, incoming.revision);
    if (!adopted.ok) return;
    paintSnapshot(chosen);
    showDraftNote("");
  }
  draft.clearRecovery?.();
  incoming = null;
  conflictDialog.close();
});
conflictDownload.addEventListener("click", () => {
  downloadDraftFile(currentSnapshot());
});

window.addEventListener("storage", (event) => {
  if (event.key?.endsWith(":recovery")) return;
  if (event.key !== draft.key) return;
  const outcome = draft.observe(event.newValue, currentSnapshot());
  if (outcome.kind === "conflict") {
    incoming = { snapshot: outcome.snapshot, revision: outcome.revision };
    const crossTabModal = editor.revision > editorBootstrapRevision;
    showConflict({ snapshot: outcome.snapshot, revision: outcome.revision }, { modal: crossTabModal });
    return;
  }
  if (outcome.notice) showDraftNote(outcome.notice);
});

source.addEventListener("compositionend", () => {
  if (writing) return;
  editor.replace(source.value);
  autoPairs = editor.pairs;
  storeDraft();
  render();
});

const stopVisibleViewport = mountVisibleViewport(window, {
  fields: () => [source, document.querySelector("#event-source")],
  header: () => document.querySelector("#code-panel > .fl-panel__head"),
});
window.addEventListener("pagehide", stopVisibleViewport, { once: true });

function closeTransient() {
  for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
  for (const menu of document.querySelectorAll("details[open]")) {
    if (menu.closest("#live-signals")) continue;
    menu.open = false;
  }
  const rowMenu = document.querySelector("#tree-row-menu");
  if (rowMenu) rowMenu.hidden = true;
  const tree = document.querySelector("#project-tree");
  if (tree?.dataset.open === "true" && window.matchMedia("(max-width: 900px)").matches) projectTree?.closePanel();
}

window.addEventListener("pageshow", () => {
  closeTransient();
});

const editorProjectChrome = mountEditorProjectChrome(document, {
  identitySession: projectIdentitySession,
});
document.flBindEditorProjectChrome = (session) => editorProjectChrome?.bindDriveSync?.(session);

const driveSync = installDriveProjectSync(window, {
  identitySession: projectIdentitySession,
  access: storageAccess,
  pathname: window.location.pathname,
  onApplyRemote: async (decoded) => {
    const next = normalizeDraftSnapshot(decoded.snapshot);
    if (next) adoptSnapshot(next);
  },
});
driveSync?.primeSnapshot(currentSnapshot(), workbenchRevision);
document.flBindCloudDriveSync?.(driveSync);
editorProjectChrome?.bindDriveSync?.(driveSync);

if (configAnalysis.active && !(typeof window !== "undefined" && window.__configAnalysisNoWorker === true)) {
  analysisBootstrapPending = true;
  analysisBridge = createAnalysisEditorBridge({
    host: configAnalysis,
    graphMetrics: analysisGraphMetrics,
    heavyDebounceMs: TOPOLOGY_DEBOUNCE_MS,
    sessionId: () => projectIdentitySession.snapshot().identity.projectId,
    hooks: {
      readSnapshot: () => wireSnapshot(),
      readTopology: () => topologyPlanner.current,
      hasTopologyCurrent: () => Boolean(topologyPlanner.current),
      shouldWithholdLightConsumerMark: () => (
        source.value !== editor.text
        || (typeof editor.hasPendingWorkerCheck === "function" && editor.hasPendingWorkerCheck())
      ),
      readSectionSourceKey: (snapshot) => sectionSourceKey(snapshot),
      readEditorProjectToken: () => editorProjectToken(),
      readDependencyRevision: () => editorDependencyRevision(),
      readTreeRevision: (snapshot) => treeSectionLayoutKey(snapshot?.tree),
      syncTopology: (snapshot, options = {}) => topologyPlanner.sync(snapshot, {
        sourceRevision: options.sourceRevision ?? sectionSourceKey(snapshot),
        pendingRevision: options.pendingRevision ?? editorProjectToken(),
        refreshPresentation: options.refreshPresentation ?? true,
      }),
      isTextSynced: () => source.value === editor.text,
      isEditorDocumentChecked: () => {
        const kind = editorStatus?.dataset?.kind ?? "ok";
        if (kind === "error" || kind === "errors") return false;
        if (kind === "dirty" || source.value !== editor.text) return false;
        if (checking) return false;
        if (editor.view().diagnostics?.length > 0) return false;
        if (hasIncompleteRedOutput()) return false;
        return true;
      },
      awaitEditorAnalysisSettled: async () => {
        const deadline = performance.now() + 8000;
        while (performance.now() < deadline) {
          if (source.value !== editor.text || checking) {
            await new Promise((resolve) => {
              globalThis.setTimeout(resolve, 30);
            });
            continue;
          }
          if (editor.view().diagnostics?.length > 0) return;
          if (hasIncompleteRedOutput()) return;
          return;
        }
      },
      shouldPublishHeavy: () => {
        if (editor.view().diagnostics?.length > 0) return false;
        if (hasIncompleteRedOutput()) return false;
        return true;
      },
      validateHeavyInspect: (snapshot, inspected) => {
        if (!inspected?.plan) return false;
        const live = topologyPlanner.sync(snapshot, topologySyncOptions({ lightSync: false }));
        if (live.needsHeavy !== true) return true;
        const local = inspectSections(snapshot, {});
        return JSON.stringify(local?.plan ?? null) === JSON.stringify(inspected?.plan ?? null);
      },
      readDiagnosticsRevision: () => bridgeDiagnosticsSurfaceRevision(),
      readPanelRevision: () => bridgePanelSurfaceRevision(),
      readIndexRevision: () => bridgeIndexSurfaceRevision(),
      applyHeavyResult: ({ snapshot, inspected, sync, revisionEnvelope }) => {
        const targetRevision = revisionEnvelope.sourceRevision;
        if (source.value !== editor.text) return;
        topologyPlanner.applyHeavy(snapshot, inspected);
        deferredHeavyInspected = inspected;
        const nextCount = topologyPlanner.current?.networks?.length ?? 0;
        if (nextCount === 0) return;
        lastPublishedInspected = inspected;
        topologySyncMode = "sync";
        renderEditorTopo = topologyPlanner.current;
        ingestPublishedInspection(
          targetRevision,
          inspected,
          sync.graphKey ?? revisionEnvelope.graphKey ?? "",
        );
        paintSignalTable();
        renderLines();
        const editorView = editor.view();
        const panelView = projectView(editorView);
        renderStatus({ ...panelView, diagnostics: editorView.diagnostics });
        syncBridgeSurfaceRevisionsFromConsumers();
        if (editorView.diagnostics.length === 0) {
          editorStatus.dataset.kind = "ok";
          editorStatus.hidden = true;
          ensureDocumentStateLabel("Код проверен", { force: !hasIncompleteRedOutput() });
          globalThis.requestAnimationFrame(() => {
            if (editor.view().diagnostics?.length === 0) {
              ensureDocumentStateLabel("Код проверен", { force: !hasIncompleteRedOutput() });
            }
          });
        }
      },
      onHeavyConsumersMarked: () => {
        let consumersMarked = false;
        if (deferredHeavyInspected) {
          const snapBeforeOwners = currentSnapshot({ forDraft: true });
          const ownerBindingsBefore = draftNetworkOwnerBindings(snapBeforeOwners);
          draftSaveBridge?.applyOwnersFromInspection(sections, deferredHeavyInspected);
          deferredHeavyInspected = null;
          analysisBridge?.confirmCurrentGraphFromPage?.();
          consumersMarked = true;
          const liveSnap = currentSnapshot({ forDraft: true });
          const ownerBindingsAfter = draftNetworkOwnerBindings(liveSnap);
          const ownersAfter = draftTreeOwnerSignature(liveSnap);
          const savedSnap = draft.savedSnapshot?.();
          const ownersInStorage = savedSnap
            ? draftTreeOwnerSignature({ ...liveSnap, tree: savedSnap.tree })
            : "";
          const ownerBindingsChanged = draftNetworkOwnerBindingsChanged(
            ownerBindingsBefore,
            ownerBindingsAfter,
          );
          const ownerBindingsStale = savedSnap
            ? draftNetworkOwnersStaleInStorage(
              draftNetworkOwnerBindings({ ...liveSnap, tree: savedSnap.tree }),
              ownerBindingsAfter,
            )
            : false;
          if (ownerBindingsChanged) {
            const flushOwnersNow = analysisBridge?.consumeImmediateOwnerFlush?.() === true;
            draftSaveBridge?.rememberConfirmedTree(sections.tree);
            draftSaveBridge?.syncLastPacked?.();
            const packedFlight = draftSaveBridge?.readLastPacked?.();
            const persistOwnersNow = Boolean(
              packedFlight?.snapshot
              && (flushOwnersNow || ownerBindingsStale),
            );
            if (persistOwnersNow) {
              const written = draft.writeNow(packedFlight.snapshot, { prepacked: true });
              if (written?.ok) rememberEditorInputRevision();
            } else {
              storeDraft();
            }
          } else if (ownersInStorage && ownersAfter === ownersInStorage) {
            draftSaveBridge?.rememberConfirmedTree(sections.tree);
            draftSaveBridge?.syncLastPacked?.();
          } else if (savedSnap) {
            const packedLive = packWorkbenchDraft(liveSnap);
            if (packedLive && draft.same?.(packedLive, savedSnap)) {
              draftSaveBridge?.rememberConfirmedTree(sections.tree);
              draftSaveBridge?.syncLastPacked?.();
            } else {
              storeDraft();
            }
          } else {
            storeDraft();
          }
        }
        if (editor.view().diagnostics?.length > 0) return consumersMarked;
        if (hasIncompleteRedOutput()) return consumersMarked;
        editorStatus.dataset.kind = "ok";
        editorStatus.hidden = true;
        ensureDocumentStateLabel("Код проверен", { force: true });
        return consumersMarked;
      },
    },
  });
  if (typeof window !== "undefined") {
    window.__analysisEditorBridge = analysisBridge;
  }
  if (topologyUsesAnalysisBridge()) {
    void analysisBridge.bootstrapFromPage().finally(() => {
      analysisBootstrapPending = false;
      applyOpenedRecovery();
      render();
    });
  }
}

function applyOpenedRecovery() {
  if (!draftSaveBridge) return;
  const rawRecovery = draft.readRecoveryRaw?.();
  if (rawRecovery) {
    let record;
    try {
      record = JSON.parse(String(rawRecovery));
    } catch {
      record = null;
    }
    const base = record?.baseRevision ?? record?.baseDraftRevision ?? null;
    let storageRev = draft.savedRevision();
    if (storageAccess.local) {
      try {
        const fullRaw = storageAccess.local.getItem(draft.key);
        if (fullRaw) storageRev = JSON.parse(fullRaw)?.revision ?? storageRev;
      } catch {
        /* оставляем savedRevision сессии */
      }
    }
    if (
      record
      && !record.crossTabRecovery
      && base != null
      && storageRev != null
      && String(base) === String(storageRev)
    ) {
      const sectionId = record.sectionId ?? record.activeSection ?? record.active;
      const scheme = String(record.scheme ?? record.sectionScheme ?? record.text ?? "");
      if (scheme && sectionId === sections.active) {
        const tree = structuredClone(sections.tree ?? []);
        const node = findTreeNode(tree, sectionId);
        if (node) node.scheme = scheme;
        const snap = normalizeDraftSnapshot({
          scheme,
          scenario: sections.scenario,
          active: sections.active,
          tree,
        });
        if (snap) {
          sections = snap;
          editor.replace(sections.scheme);
          source.value = sections.scheme;
          draftInputRevision = String(editor.revision ?? "");
          draft.clearRecovery?.();
          return;
        }
      }
    }
  }
  const recoveryOpened = draftSaveBridge.tryApplyRecoveryOnLoad({
    scheme: sections.scheme,
    scenario: sections.scenario,
    active: sections.active,
    tree: sections.tree,
    revision: draft.savedRevision(),
  });
  if (recoveryOpened.kind === "recovery-conflict") {
    incoming = { snapshot: recoveryOpened.snapshot, revision: recoveryOpened.snapshot?.revision ?? null };
    showDraftNote(DRAFT_NOTICE.conflict);
    if (conflictDialog && !conflictDialog.open) conflictDialog.showModal();
    return;
  }
  if (!recoveryOpened.snapshot) return;
  const recoveryText = recoveryOpened.snapshot.scheme;
  if (typeof recoveryText !== "string" || recoveryText === "") return;
  if (recoveryText === sections.scheme && recoveryText === editor.text) return;
  const normalized = normalizeDraftSnapshot(recoveryOpened.snapshot);
  if (!normalized) return;
  sections = normalized;
  editor.replace(sections.scheme);
  source.value = sections.scheme;
  draftInputRevision = String(editor.revision ?? "");
  if (recoveryOpened.kind === "ok" && draft.readRecoveryRaw?.()) {
    draft.clearRecovery?.();
  }
}

if (!topologyUsesAnalysisBridge()) {
  applyOpenedRecovery();
  render();
}
ensureSignalGroupUi();

function suggestionChoice(item) {
  if (item.kind === "new") return "new";
  if (item.kind === "create") return "create";
  if (item.kind === "null") return "null";
  if (item.kind === "network") return "network";
  return "item";
}

function suggestionKind(item) {
  if (item.kind === "new" || item.kind === "create" || item.kind === "null") return "network";
  return item.kind;
}

function suggestionUse(item, token = item.value ?? item.name) {
  if (item.kind === "signal") return `signal:${token}`;
  if (item.kind === "operation") return `operation:${token}`;
  if (item.kind === "quality") {
    const name = token.startsWith("Quality.") ? token.slice("Quality.".length) : token;
    return `quality:${name}`;
  }
  if (item.kind === "type") return `type:${token}`;
  if (item.kind === "key") return `key:${token}`;
  if (item.kind === "boolean") return `boolean:${token}`;
  if (item.kind === "peer" || item.kind === "group") return `device:${token}`;
  return undefined;
}
