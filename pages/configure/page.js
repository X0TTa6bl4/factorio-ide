/** Редактор обычных комбинаторов: код, общий playback и сигналы сетей. */

import { CONFIGURATION_EXAMPLE, createConfigurationEditor } from "../../src/config-editor.js";
import { DISPLAY_PREFERENCES_EVENT, createPreferencesSession } from "../../src/preferences.js";
import { adoptPairs, planStructuralInput } from "../../src/config-structure.js";
import { annotateChannels } from "../../src/channel-view.js";
import { DRAFT_NOTICE, createDraftSession } from "../../src/draft-store.js";
import { focusDraftSection, normalizeDraftSnapshot } from "../../src/project-sections.js";
import { countProjectSections, createSectionRun, sectionSourceKey } from "../../src/section-compile.js";
import { RuntimeError } from "../../src/errors.js";
import { compileBoundSources, formatDiagnostic, readTimeoutMs } from "../../src/event-script.js";
import { createScenarioBook, readEventSettings } from "../../src/scenario-book.js";
import { browserDraftAccess } from "../browser-storage.js";
import { mountCaretComplete } from "../caret-complete.js";
import { mountCodePaint, paintConfiguration } from "../code-paint.js";
import { createPlayback, intervalForSpeed, paintPlaybackButton } from "../debugger/playback.js";
import { statusView, triggerView } from "../editor-status.js";
import { pristineScenario } from "../event/defaults.js";
import { mountEventSession, openScenarioWorker } from "../event/session-ui.js";
import { mountEventWorkbench } from "../event/workbench.js";
import { mountVisibleViewport } from "../../ui/scripts/visible-viewport.js";
import { createWorkViews } from "../../ui/scripts/workbench-views.js";
import { downloadDraftFile, mountTopbarMenu } from "../topbar-menu.js";

const engineHref = new URL("../../src/index.js", import.meta.url).href;
const storageAccess = browserDraftAccess(window);
const draft = createDraftSession({
  ...storageAccess,
  pathname: window.location.pathname,
  slot: "workbench",
  pristineScenario,
  onResult: reportDraft,
  schedule(fn, delay) {
    return setTimeout(fn, delay);
  },
  cancel(id) {
    clearTimeout(id);
  },
});
const openedDraft = draft.load();
const openedSeed = openedDraft.scheme === null
  ? { scheme: CONFIGURATION_EXAMPLE, scenario: openedDraft.scenario ?? pristineScenario() }
  : {
    scheme: openedDraft.scheme,
    scenario: openedDraft.scenario,
    active: openedDraft.active,
    tree: openedDraft.tree,
  };
if (openedDraft.book) openedSeed.book = openedDraft.book;
let sections = normalizeDraftSnapshot(openedSeed)
  ?? normalizeDraftSnapshot({ scheme: CONFIGURATION_EXAMPLE, scenario: pristineScenario() });
const preferenceSession = createPreferencesSession({
  local: storageAccess.local,
  localError: storageAccess.localError,
  pathname: window.location.pathname,
});
const openedPreferences = preferenceSession.load();
const editor = createConfigurationEditor({
  text: sections.scheme,
  formats: openedPreferences.preferences.formats,
});
const projectRun = createSectionRun();
let projectIssues = [];
document.addEventListener(DISPLAY_PREFERENCES_EVENT, (event) => {
  editor.setFormatting(event.detail?.formats);
});
const source = document.querySelector("#document");
const gutter = document.querySelector("#gutter");
const editorStatus = document.querySelector("#editor-status");
const documentDiagnostic = document.querySelector("#document-diagnostic");
const statusOk = document.querySelector("[data-status-ok]");
const statusLine = document.querySelector("[data-status-line]");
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
const staleNote = document.querySelector("#stale-note");
const diagnostics = document.querySelector("#diagnostics");
const diagnosticsList = document.querySelector("#diagnostics-list");
const liveSignals = document.querySelector("#live-signals");
const signalFilter = document.querySelector("#signal-filter");
const signalPanel = document.querySelector("#signal-panel");
const signalMode = document.querySelector("#signal-mode");
const workbench = document.querySelector("[data-workbench]");
let workPrimary = "code";
let eventUi = null;
let scenarioBook = null;
let applyingSettings = false;
let eventSlots = new Map();
let eventPast = [""];
let eventAt = 0;
let eventWriting = false;
let eventWorkbench = null;
let views = null;

let writing = false;
let inputCaret = null;
let autoPairs = [];
let composing = false;
let echo = false;
let playbackError = "";
let playbackItem = null;
let selectedDiagnostic = 0;
let checking = false;
let listOpen = false;
let appliedList = false;
let panelTimer = 0;
let announced = "";
let pendingLive = "";
let announceTimer = 0;
let codePaint = () => {};
source.value = editor.text;

const playback = createPlayback({
  perform,
  schedule(delay, fn) {
    const id = setTimeout(() => {
      fn();
    }, delay);
    return { cancel() { clearTimeout(id); } };
  },
  interval: () => intervalForSpeed(speed.value),
  onChange: render,
});

function initialSnapshot() {
  return normalizeDraftSnapshot({ scheme: CONFIGURATION_EXAMPLE, scenario: pristineScenario() });
}

function catalog() {
  const index = editor.index();
  return {
    events: index.devices
      .filter((device) => device.kind === "event" && device.id)
      .map((device) => ({ id: device.id, name: device.name })),
    networks: index.networks.map((network) => ({ id: network.id, name: network.name, color: network.color })),
    settings(name) {
      return readEventSettings(editor.text, name);
    },
  };
}

function currentSnapshot() {
  if (scenarioBook && eventUi) scenarioBook.consumeForm(eventUi.scenarioSnapshot());
  const patch = {
    scheme: editor.text,
    scenario: eventUi ? eventUi.scenarioSnapshot() : (sections.scenario ?? pristineScenario()),
    active: sections.active,
    tree: sections.tree,
  };
  if (scenarioBook) patch.book = scenarioBook.persistent();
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

function projectDiagnostics(view) {
  if (!manySections()) return view.diagnostics;
  const foreign = projectIssues
    .filter((item) => item.sectionId && item.sectionId !== sections.active)
    .map((item) => ({ ...item, home: false, revision: view.revision }));
  return [...view.diagnostics, ...foreign];
}

function projectView(view) {
  if (!manySections()) return view;
  const publication = projectRun.publication;
  const staleRun = publication ? null : projectRun.staleRun;
  return {
    ...view,
    publication,
    staleRun,
    canStepBack: Boolean(publication && publication.history >= 2),
    current: publication !== null,
    diagnostics: projectDiagnostics(view),
  };
}

function runningPublication() {
  return manySections() ? projectRun.publication : editor.view().publication;
}

function showProjectSection(id) {
  const saved = currentSnapshot();
  const focused = focusDraftSection(saved, id);
  if (!focused) return false;
  sections = focused;
  if (editor.text !== focused.scheme) editor.showText(focused.scheme);
  source.value = editor.text;
  if (scenarioBook) {
    const opened = scenarioBook.open({
      stored: Boolean(focused.book),
      scenario: focused.scenario,
      book: focused.book,
      catalog: catalog(),
    });
    if (opened?.form && eventUi) eventUi.applyRunState(opened.form);
  }
  draft.note(currentSnapshot());
  return true;
}

function storeDraft() {
  const snapshot = currentSnapshot();
  if (manySections(snapshot) && projectRun.sourceKey && projectRun.sourceKey !== sectionSourceKey(snapshot)) {
    projectRun.retire();
    projectIssues = [];
  }
  draft.note(snapshot);
}

function reportDraft(result) {
  if (result?.ok && scenarioBook) scenarioBook.markSaved();
  if (!result || result.ok || result.code === "idle") {
    if (result?.ok || result?.code === "idle") showDraftNote("");
    return true;
  }
  showDraftNote(DRAFT_NOTICE[result.code] ?? DRAFT_NOTICE.unavailable);
  if (result.code === "conflict") showConflict(result);
  return false;
}

function colorLabel(color) {
  if (color === "red") return "красная";
  if (color === "green") return "зелёная";
  return color || "без цвета";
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

function revealPlace(item) {
  if (!item?.range) return;
  const events = item.view === "events";
  views?.show(events ? "events" : "code");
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

function renderLines() {
  const items = currentDiagnostics();
  if (selectedDiagnostic >= items.length) selectedDiagnostic = 0;
  codePaint(items.map((item, index) => ({ ...item, selected: index === selectedDiagnostic })));
}

function cell(tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}

function noteRow(text) {
  const row = document.createElement("tr");
  const item = document.createElement("td");
  item.colSpan = 3;
  item.textContent = text;
  row.append(item);
  return row;
}

function renderSignals(bundle, runState) {
  liveSignals.replaceChildren();
  signalPanel.dataset.run = runState;
  if (!bundle) {
    liveSignals.append(noteRow("Нет прогона"));
    return;
  }
  const filter = signalFilter.value.trim().toLowerCase();
  const annotated = annotateChannels(bundle.networks.flatMap((network) => network.signals));
  let cursor = 0;
  let shown = 0;
  for (const network of bundle.networks) {
    const labeled = network.signals.map(() => annotated[cursor++]);
    const nameMatch = network.name.toLowerCase().includes(filter);
    const signals = labeled.filter((signal) => !filter || nameMatch || signal.label.toLowerCase().includes(filter));
    if (filter && signals.length === 0 && !nameMatch) continue;
    const label = `${network.name} · ${colorLabel(network.color)}`;
    if (signals.length === 0) {
      const row = document.createElement("tr");
      row.dataset.network = network.name;
      row.dataset.color = network.color || "";
      row.dataset.empty = "true";
      row.dataset.run = runState;
      row.dataset.tick = String(bundle.tick);
      const name = cell("th", label);
      name.scope = "row";
      row.append(name, cell("td", "пусто"), cell("td", "—"));
      liveSignals.append(row);
      shown += 1;
      continue;
    }
    for (const signal of signals) {
      const row = document.createElement("tr");
      row.dataset.network = network.name;
      row.dataset.color = network.color || "";
      row.dataset.signal = signal.label;
      row.dataset.type = signal.type;
      row.dataset.quality = signal.quality;
      row.dataset.channel = signal.name;
      row.dataset.value = String(signal.constant);
      row.dataset.run = runState;
      row.dataset.tick = String(bundle.tick);
      const name = cell("th", label);
      name.scope = "row";
      row.append(name, cell("td", signal.label), cell("td", String(signal.constant)));
      liveSignals.append(row);
      shown += 1;
    }
  }
  if (shown === 0) liveSignals.append(noteRow(filter ? "Нет сигналов по фильтру" : "Нет сетей"));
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
      if (switched) showProjectSection(item.sectionId);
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

function placeSummary(model) {
  documentDiagnostic.dataset.count = String(model.count);
  statusCount.textContent = String(model.count);
  const face = triggerView(model);
  if (model.list) {
    statusOk.hidden = true;
    if (statusOk.id === "document-state") statusOk.removeAttribute("id");
    statusLine.id = "document-state";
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
  const model = statusView({
    text: editor.text,
    dirty,
    checking: checking && !dirty,
    failed: playback.mode === "failed",
    playbackError: dirty ? "" : playbackError,
    playbackItem: dirty ? null : playbackItem,
    diagnostics: dirty ? [] : view.diagnostics,
    revision: dirty ? null : view.revision,
  });
  if (!model.list) listOpen = false;
  editorStatus.dataset.kind = model.kind;
  editorStatus.dataset.revision = dirty ? "" : String(view.revision);
  placeSummary(model);
  statusList.setAttribute("aria-expanded", listOpen ? "true" : "false");
  syncDiagnosticPanel(listOpen);
  paintDiagnosticList(model.items, dirty ? "" : String(view.revision));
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

function renderView() {
  const view = projectView(editor.view());
  if (document.activeElement !== source && source.value !== view.text) source.value = view.text;
  renderLines();
  const currentText = source.value === editor.text;
  const publication = view.publication;
  const runnable = currentText && view.canLaunch && playback.mode !== "failed";
  playButton.disabled = playback.mode === "running" ? false : !(currentText && view.canLaunch);
  paintPlaybackButton(playButton, playback.mode === "running", { paused: "Запустить", running: "Приостановить" });
  playbackStatus.textContent = playback.mode === "running"
    ? "Запущено"
    : playback.mode === "failed"
      ? "Остановлено"
      : "Приостановлено";
  stepButton.disabled = !runnable || playback.mode === "running" || Boolean(playback.pending);
  backButton.disabled = !view.canStepBack || playback.mode !== "paused" || Boolean(playback.pending);
  resetButton.disabled = !currentText || !view.canLaunch || Boolean(playback.pending);
  paintHistoryButtons();
  toolbar.dataset.playback = playback.mode;
  toolbar.setAttribute("aria-busy", playback.pending ? "true" : "false");
  tickValue.textContent = publication ? String(publication.tick) : "—";
  tickValue.dataset.current = publication ? "true" : "false";
  const pendingNote = document.querySelector("[data-run-pending]");
  if (pendingNote) pendingNote.hidden = !(view.staleRun && !view.publication);
  paintSignalTable(view);
  eventWorkbench?.refresh();

  renderStatus(view);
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
  const range = sourceLine && (!block || !selected || selected.id === block) ? eventLineRange(sourceLine) : null;
  if (!phase && !block && !range) {
    playbackItem = null;
    return;
  }
  const code = mapped.code && mapped.code !== "rejected" ? mapped.code : "script-error";
  playbackItem = {
    code,
    message: playbackError || "Сценарий остановился. Причина не распознана; проверьте init и main.",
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
  return error;
}

function retireSchemeDraft() {
  stopPlayback();
  const pending = playback.pending;
  const retire = () => {
    editor.retireRun();
    render();
  };
  if (pending) pending.then(retire, retire);
  else if (editor.view().publication) retire();
}

function schemeRuntime() {
  if (scenarioBook && eventUi) scenarioBook.consumeForm(eventUi.scenarioSnapshot());
  const events = editor.index().devices.filter((device) => device.kind === "event" && device.id);
  const blocks = events.map((device) => ({
    id: device.id,
    source: scenarioBook ? scenarioBook.sourceOf(device.id) : "",
  }));
  const compiled = compileBoundSources(blocks, engineHref);
  if (!compiled.ok) {
    return {
      ok: false,
      diagnostics: [{
        code: compiled.code,
        message: compiled.message,
        field: null,
        block: compiled.block ?? null,
        view: "events",
        binding: "block",
        precise: false,
        range: null,
      }],
    };
  }
  if (compiled.mode !== "worker") return { ok: true, mode: "plain" };
  const timeout = readTimeoutMs(Number(eventUi?.scenarioSnapshot().timeoutMs));
  if (!timeout.ok) {
    return {
      ok: false,
      diagnostics: [{
        code: timeout.code,
        message: timeout.message,
        field: null,
        block: null,
        view: "events",
        binding: "document",
        precise: false,
        range: null,
      }],
    };
  }
  const moduleSource = compiled.moduleSource;
  const scriptBlocks = compiled.blocks;
  return {
    ok: true,
    mode: "worker",
    blocks: scriptBlocks,
    open(circuit) {
      return openCompiledWorker(moduleSource, timeout.timeoutMs, circuit);
    },
  };
}

async function openCompiledWorker(moduleSource, timeoutMs, circuit) {
  const opened = await openScenarioWorker(moduleSource, timeoutMs);
  let stopped = false;
  const facade = {
    replayInit: true,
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
  return launched;
}

async function perform() {
  const started = performance.now();
  try {
    if (manySections()) {
      if (!projectRun.publication) {
        const launched = await launchProject();
        if (!launched.applied) throw failureOf(launched);
        return;
      }
      const stepped = await projectRun.step();
      if (!stepped.applied) throw failureOf(stepped);
      return;
    }
    if (!editor.view().publication) {
      if (scenarioBook) {
        const gate = scenarioBook.launchGate(catalog());
        if (gate.ok === false) throw rejected(gate.diagnostics[0]?.message || "Привязки сценария не готовы к запуску");
      }
      const launched = await editor.launch();
      if (!launched.applied) throw failureOf(launched);
      return;
    }
    const stepped = await editor.step();
    if (!stepped.applied) throw failureOf(stepped);
  } finally {
    recordDuration("fl-editor-perform", started);
  }
}

let allowLeave = false;

function draftNeedsConfirm(result) {
  if (!result || result.ok || result.code === "idle") return false;
  const previous = draft.savedSnapshot();
  const current = currentSnapshot();
  if (previous && draft.same(current, previous)) return false;
  if (!previous && draft.same(current, initialSnapshot())) return false;
  return true;
}

function leaveEditor(event) {
  const result = draft.flush();
  if (!draftNeedsConfirm(result)) {
    reportDraft(result);
    allowLeave = true;
    return;
  }
  reportDraft(result);
  const leave = window.confirm("Не удалось сохранить черновик. Уйти и потерять несохранённый текст?");
  if (!leave) event.preventDefault();
  else allowLeave = true;
}

signalFilter.addEventListener("input", render);
source.addEventListener("keydown", (event) => {
  if (!formatShortcut(event)) return;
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

source.addEventListener("input", (event) => {
  if (writing || echo) return;
  if (!event.isComposing && inputCaret && editor.text !== source.value) {
    autoPairs = adoptPairs(autoPairs, editor.text, source.value);
  }
  stopPlayback();
  const pending = playback.pending;
  const before = inputCaret;
  const after = { start: source.selectionStart, end: source.selectionEnd };
  inputCaret = null;
  const commit = () => {
    clearPlaybackNote();
    const replaced = editor.replace(source.value, { before, after, pairs: autoPairs });
    if (replaced?.pairs) autoPairs = replaced.pairs;
    followScheme();
    storeDraft(editor.text);
    render();
  };
  if (pending) {
    render();
    pending.then(commit, commit);
  } else commit();
});

playButton.addEventListener("click", () => {
  if (playback.mode === "running") {
    playback.pause();
    checking = false;
    render();
    return;
  }
  playback.clearFailure();
  clearPlaybackNote();
  const revision = editor.revision;
  checking = true;
  render();
  playback.start().catch((error) => {
    notePlaybackError(revision, error);
  }).finally(() => {
    checking = false;
    render();
  });
});

stepButton.addEventListener("click", async () => {
  if (playback.mode === "running" || source.value !== editor.text) return;
  playback.clearFailure();
  clearPlaybackNote();
  const revision = editor.revision;
  checking = true;
  render();
  try {
    if (!runningPublication()) {
      const launched = manySections() ? await launchProject() : await editor.launch();
      if (!launched.applied) throw failureOf(launched);
    } else await playback.step();
  } catch (error) {
    notePlaybackError(revision, error);
  }
  checking = false;
  render();
});

backButton.addEventListener("click", async () => {
  const outcome = manySections() ? await projectRun.back() : await editor.back();
  clearPlaybackNote();
  if (!outcome.applied) playbackError = outcome.message || "";
  render();
});

resetButton.addEventListener("click", async () => {
  stopPlayback();
  if (playback.pending) await playback.pending.catch(() => {});
  const revision = editor.revision;
  checking = source.value === editor.text;
  render();
  if (manySections()) await projectRun.reset();
  else await editor.reset();
  if (revision !== editor.revision || source.value !== editor.text) clearPlaybackNote();
  checking = false;
  render();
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

function usesMacShortcut() {
  const platform = navigator.userAgentData?.platform ?? navigator.platform ?? "";
  return /mac/i.test(platform) || /Mac OS X/i.test(navigator.userAgent);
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
  stopPlayback();
  restoreHistory(action === "redo" ? editor.redo() : editor.undo());
}

function formatShortcut(event) {
  const letter = event.code === "KeyL" || event.key.toLowerCase() === "l";
  if (!letter || event.shiftKey || event.repeat) return false;
  if (usesMacShortcut()) return event.metaKey && event.altKey && !event.ctrlKey;
  return event.ctrlKey && event.altKey && !event.metaKey;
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
  stopPlayback();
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
  render();
  echo = true;
  source.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  echo = false;
}

function formatDocument() {
  if (workPrimary === "events") return;
  stopPlayback();
  const scroll = source.scrollTop;
  const beforeLine = source.value.slice(0, source.selectionStart).split("\n").length;
  const line = Number.parseFloat(getComputedStyle(source).lineHeight) || 22;
  const outcome = editor.format({ start: source.selectionStart, end: source.selectionEnd });
  autoPairs = outcome.pairs ?? autoPairs;
  if (!outcome.applied) {
    render();
    return;
  }
  const cursor = outcome.cursor ?? { start: 0, end: 0 };
  writing = true;
  source.value = editor.text;
  placeCaret(cursor);
  writing = false;
  storeDraft(editor.text);
  render();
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
  render();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !listOpen) return;
  if (document.activeElement !== statusList && !diagnostics.contains(document.activeElement)) return;
  event.preventDefault();
  listOpen = false;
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
  items[next].focus();
  render();
});

function paintSnapshot(snapshot) {
  stopPlayback();
  clearPlaybackNote();
  checking = false;
  listOpen = false;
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
  eventWorkbench?.resetDiff();
  useHistory();
  eventWriting = false;
  render();
  paintHistoryButtons();
}

function applyProjectClear() {
  const result = draft.clear(initialSnapshot());
  if (!result.ok) {
    showDraftNote(DRAFT_NOTICE[result.code] ?? DRAFT_NOTICE.unavailable);
    return false;
  }
  showDraftNote("");
  paintSnapshot(initialSnapshot());
  return true;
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
  reportDraft(draft.flush());
});
window.addEventListener("beforeunload", (event) => {
  if (allowLeave) return;
  const result = draft.flush();
  if (!draftNeedsConfirm(result)) return;
  event.preventDefault();
  event.returnValue = "";
});

mountCaretComplete(source, {
  suggest(selectionStart, selectionEnd) {
    return editor.suggestions({
      offset: selectionStart,
      selectionEnd,
      revision: editor.revision,
    });
  },
  finish(reason, area) {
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
      autoPairs = editor.pairs;
      const cursor = outcome.cursor ?? listed.context.range.start + outcome.text.length;
      stopPlayback();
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
      stopPlayback();
      editor.replace(area.value);
    }
    const outcome = editor.replaceRange(
      { start: area.selectionStart, end: area.selectionEnd },
      "\t",
    );
    autoPairs = editor.pairs;
    if (!outcome.applied) return;
    stopPlayback();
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
      stopPlayback();
      editor.replace(source.value);
      autoPairs = editor.pairs;
      storeDraft(editor.text);
      render();
      return { applied: false, reason: "stale" };
    }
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
    stopPlayback();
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
  signalMode.textContent = events ? "События" : "Схема";
  signalPanel.dataset.source = events ? "events" : "scheme";
  const current = view ?? projectView(editor.view());
  if (current.publication) renderSignals(current.publication, "current");
  else if (current.staleRun) renderSignals(current.staleRun, "stale");
  else renderSignals(null, "none");
  staleNote.hidden = !current.staleRun || Boolean(current.publication);
  staleNote.textContent = current.staleRun
    ? `Старый прогон, ревизия ${current.staleRun.revision ?? "—"}, тик ${current.staleRun.tick}. Это не текущий текст.`
    : "";
}

function paintHistoryButtons() {
  formatButton.disabled = workPrimary === "events";
  if (workPrimary === "events") {
    undoButton.disabled = eventAt <= 0;
    redoButton.disabled = eventAt >= eventPast.length - 1;
    return;
  }
  undoButton.disabled = !editor.canUndo;
  redoButton.disabled = !editor.canRedo;
}

function historyKey() {
  return scenarioBook?.selected()?.id || "pending";
}

function useHistory(id = historyKey()) {
  let slot = eventSlots.get(id);
  if (!slot) {
    slot = { past: [eventUi.source.value], at: 0 };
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
  useHistory();
  const value = eventUi.source.value;
  if (eventPast[eventAt] === value) return;
  if (event?.inputType === "historyUndo" && eventPast[eventAt - 1] === value) {
    eventAt -= 1;
    rememberSlot();
    paintHistoryButtons();
    return;
  }
  if (event?.inputType === "historyRedo" && eventPast[eventAt + 1] === value) {
    eventAt += 1;
    rememberSlot();
    paintHistoryButtons();
    return;
  }
  eventPast = eventPast.slice(0, eventAt + 1);
  eventPast.push(value);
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
  eventUi.source.value = eventPast[eventAt];
  const end = eventUi.source.value.length;
  eventUi.source.setSelectionRange(end, end);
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
      pushEventSettings(scenarioBook.consumeForm(eventUi.scenarioSnapshot()));
    }
    if (detail?.source) retireSchemeDraft();
    storeDraft();
  },
  paintNetworks() {
    if (workPrimary !== "events") return;
    paintSignalTable();
  },
});
eventWorkbench = mountEventWorkbench(document, {
  catalog,
  book: () => scenarioBook,
  schemeReady: () => source.value === editor.text && editor.diagnostics.length === 0,
  publication: () => editor.view(),
  device: (id) => editor.publishedEvent(id),
  playbackIssue: () => playbackItem,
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
mountTopbarMenu({
  session: draft,
  changed() {
    return editor.text !== CONFIGURATION_EXAMPLE || eventUi.isPristine() === false;
  },
  snapshot: currentSnapshot,
  clear: applyProjectClear,
  replace: applyImported,
  notify: showDraftNote,
});

views = createWorkViews(workbench, {
  onChange(state) {
    workPrimary = state.primary;
    paintSignalTable();
    paintHistoryButtons();
  },
});

codePaint = mountCodePaint(source, paintConfiguration, gutter);
showDraftNote(openedDraft.notice);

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

function showConflict(result) {
  if (result && Object.hasOwn(result, "snapshot")) {
    incoming = { snapshot: result.snapshot, revision: result.revision ?? null };
  }
  showDraftNote(DRAFT_NOTICE.conflict);
  if (!conflictDialog.open) conflictDialog.showModal();
}

conflictKeep.addEventListener("click", () => {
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
  incoming = null;
  conflictDialog.close();
});
conflictDownload.addEventListener("click", () => {
  downloadDraftFile(currentSnapshot());
});

window.addEventListener("storage", (event) => {
  if (event.key !== draft.key) return;
  const outcome = draft.observe(event.newValue, currentSnapshot());
  if (outcome.kind === "conflict") {
    incoming = { snapshot: outcome.snapshot, revision: outcome.revision };
    showConflict({ snapshot: outcome.snapshot, revision: outcome.revision });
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

render();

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
