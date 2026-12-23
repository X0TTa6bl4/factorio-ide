/** Редактор конфигурации: индекс подсказок, revision и полная сборка перед запуском. */

import { adoptCheckedTextEdit } from "./config-incremental.js";
import { startsFold } from "./compare.js";
import { completionContext, pathChildren, structuralInsertion } from "./config-completion.js";
import { adoptPairs } from "./config-structure.js";
import { previewAround, previewConfiguration } from "./config-preview.js";
import { formatConfiguration } from "./config-format.js";
import { normalizeFormats } from "./preferences.js";
import { blocksFor } from "./config-blocks.js";
import { checkConfiguration, buildPrepared, listSignalPaths, operationCatalog, qualityCatalog, signalAllowed, compareCatalog } from "./config-check.js";
import { findNode } from "./config-grammar.js";
import { Circuit } from "./circuit.js";
import { ConfigError, RuntimeError } from "./errors.js";
import { formatDiagnostic } from "./event-script.js";
import { networkFinishChoice, nextNetworkName, parseNetworkName, spliceText, suggestionItems } from "./network-document.js";
import { describeNetworkSignals } from "./signal-contributors.js";
import { openProfile } from "./signal-profile.js";
import { writeEventSettings } from "./scenario-book.js";
import { EventCombinator } from "./event.js";
import { indexCombinators } from "./combinator-index.js";

export const CONFIGURATION_EXAMPLE = `Constant(
	enabled: true,
	signals: [{ signal: Signal.Signals.signal_clock, constant: 1 }],
	red_output: red_1
)

Decider(
	red_input: red_1,
	red_output: red_1,
	conditions: [{
		left_operand: { red: true, green: false, signal: Signal.Signals.signal_clock },
		right_operand: { constant: 60 },
		operation: Decider.Operation.LTE
	}],
	when_true: [{ red: true, green: false, signal: Signal.Signals.signal_clock }]
)
`;

function copyDiagnostic(item) {
  const range = item.range && Number.isInteger(item.range.start) && Number.isInteger(item.range.end)
    ? { start: item.range.start, end: item.range.end }
    : null;
  const binding = item.binding ?? (item.precise === false ? "block" : (range ? "value" : "document"));
  return {
    code: item.code,
    message: item.message,
    field: item.field ?? null,
    expected: item.expected ?? null,
    received: item.received ?? null,
    related: [...(item.related ?? [])],
    links: (item.links ?? []).map((link) => ({ ...link })),
    range,
    binding,
    block: item.block ?? null,
    view: item.view === "events" ? "events" : "code",
    phase: item.phase === "init" || item.phase === "main" || item.phase === "before" || item.phase === "after"
      ? item.phase
      : null,
    revision: Number.isInteger(item.revision) ? item.revision : null,
    precise: binding === "block" || binding === "document" ? false : item.precise !== false && range != null,
  };
}

export function createConfigurationEditor(options = {}) {
  if (options === null || typeof options !== "object" || Array.isArray(options)) {
    throw new ConfigError("invalid-editor-options", "Редактор принимает объект настроек");
  }
  const profile = options.profile ?? "base";
  const text = options.text ?? CONFIGURATION_EXAMPLE;
  let launchSerial = 0;
  if (typeof text !== "string") throw new ConfigError("invalid-document", "Документ должен быть строкой");
  let formats = normalizeFormats(options.formats);
  let eventBindingSource = () => ({ ok: true, byId: new Map() });
  let eventRuntime = () => ({ ok: true, mode: "plain" });
  let readWireScope = () => ({ reserved: [], shared: [] });
  let sectionContext = () => ({ id: "", name: "" });
  let analysisHost = options.analysisHost ?? null;
  let analysisSerial = 0;
  let analysisAppliedListener = null;
  const circuit = new Circuit({ profile });
  const editor = {
    get revision() {
      return state.revision;
    },
    get text() {
      return state.text;
    },
    get profile() {
      return profile;
    },
    get diagnostics() {
      return state.diagnostics.map(copyDiagnostic);
    },
    get canLaunch() {
      return state.diagnostics.length === 0;
    },
    get canUndo() {
      return state.undo.length > 0;
    },
    get canRedo() {
      return state.redo.length > 0;
    },
    get pairs() {
      return copyPairs(state.autoPairs);
    },
    model() {
      return state.model;
    },
    locate(device, path) {
      const parts = Array.isArray(path) ? path : String(path).split(".");
      for (const statement of state.statements) {
        if (statement.name !== device && statement.identity !== device) continue;
        const node = findNode(statement, parts);
        if (!node?.range) continue;
        return {
          range: { ...node.range },
          text: state.text.slice(node.range.start, node.range.end),
        };
      }
      return null;
    },
    blocks(revision = state.revision) {
      return blocksFor(state.structure, revision);
    },
    reading() {
      if (!state.tokens || !state.structure || state.structure.revision !== state.revision) return null;
      if (state.readingText !== state.text) return null;
      return {
        revision: state.revision,
        text: state.text,
        tokens: state.tokens,
        structure: state.structure,
      };
    },
    hasPendingWorkerCheck() {
      if (!analysisHost?.active) return false;
      const held = state.checked;
      if (!held) return false;
      return held.text !== state.text || held.revision !== state.revision;
    },
    index() {
      return {
        revision: state.revision,
        networks: [...state.live].map(([name, network]) => ({
          name,
          id: network.id,
          color: network.color,
          mru: state.mru.get(`network:${name}`) ?? 0,
        })),
        devices: state.statements
          .filter((item) => item.type === "device")
          .map((item) => ({
            name: item.name,
            kind: item.kind,
            id: item.identity ?? state.identities.find((known) => known.kind === item.kind && known.name === item.name)?.id ?? null,
          })),
      };
    },
    replace(next, selection) {
      if (typeof next !== "string") throw new ConfigError("invalid-document", "Документ должен быть строкой");
      if (next === state.text) return { changed: false, revision: state.revision };
      const before = caretOf(selection?.before ?? selection);
      const after = caretOf(selection?.after);
      if (before) state.caret = before;
      const explicitPairs = selection?.pairs;
      transact(() => {
        state.text = next;
        if (explicitPairs) state.autoPairs = copyPairs(explicitPairs);
      });
      if (after) state.caret = after;
      return { changed: true, revision: state.revision, pairs: copyPairs(state.autoPairs), diagnostics: editor.diagnostics };
    },
    showText(next) {
      if (typeof next !== "string") throw new ConfigError("invalid-document", "Документ должен быть строкой");
      if (next === state.text) return { changed: false, revision: state.revision };
      dropRun();
      state.text = next;
      state.boundText = null;
      state.identities = [];
      state.undo = [];
      state.redo = [];
      state.caret = { start: 0, end: 0 };
      state.autoPairs = [];
      state.cache = null;
      state.revision += 1;
      commit(false);
      return { changed: true, revision: state.revision, diagnostics: editor.diagnostics };
    },
    rememberPairs(pairs) {
      state.autoPairs = copyPairs(pairs);
      return { pairs: copyPairs(state.autoPairs) };
    },
    splice(range, inserted) {
      if (!range || typeof inserted !== "string") {
        return { applied: false, revision: state.revision };
      }
      transact(() => {
        state.text = spliceText(state.text, [{ start: range.start, end: range.end, text: inserted }]);
      });
      return { applied: true, revision: state.revision, diagnostics: editor.diagnostics };
    },
    replaceRange(range, inserted) {
      if (!range || typeof inserted !== "string") {
        return { applied: false, revision: state.revision };
      }
      const start = clampOffset(state.text, range.start);
      const end = clampOffset(state.text, range.end);
      if (start > end) return { applied: false, revision: state.revision };
      const cursor = start + inserted.length;
      noteCaret({ start, end }, () => {
        state.text = spliceText(state.text, [{ start, end, text: inserted }]);
      });
      state.caret = { start: cursor, end: cursor };
      return { applied: true, revision: state.revision, cursor: state.caret, pairs: copyPairs(state.autoPairs), diagnostics: editor.diagnostics };
    },
    formatting() {
      return normalizeFormats(formats);
    },
    setFormatting(next) {
      formats = normalizeFormats(next);
      return { formats: normalizeFormats(formats) };
    },
    format(caret, options = {}) {
      const before = formatSelection(state.text, caret, state.caret);
      const reading = editor.reading();
      const bound = formatBindingActive(options, state.text, state.revision, formats, before);
      const result = bound
        ? options.computed
        : formatConfiguration(state.text, before, {
          formats,
          tokens: options.tokens ?? reading?.tokens,
          structure: options.structure ?? reading?.structure,
        });
      if (options.previewOnly) {
        return {
          applied: false,
          changed: result.changed,
          computed: result,
          boundText: state.text,
          boundRevision: state.revision,
          boundFormats: normalizeFormats(formats),
          boundSelection: before,
          revision: state.revision,
          reason: result.reason,
          diagnostics: editor.diagnostics,
        };
      }
      if (!result.changed) {
        return {
          applied: false,
          changed: false,
          revision: state.revision,
          reason: result.reason,
          diagnostics: editor.diagnostics,
        };
      }
      noteCaret(before, () => {
        state.text = result.text;
      });
      state.caret = caretOf(result.caret) ?? { start: state.text.length, end: state.text.length };
      return {
        applied: true,
        changed: true,
        revision: state.revision,
        cursor: state.caret,
        pairs: copyPairs(state.autoPairs),
        diagnostics: editor.diagnostics,
      };
    },
    suggestions(request = {}) {
      if (request.revision !== undefined && request.revision !== state.revision) {
        return { applied: false, revision: state.revision, items: [] };
      }
      if (Number.isInteger(request.offset)) {
        const end = Number.isInteger(request.selectionEnd) ? request.selectionEnd : request.offset;
        const context = completionContext(state.text, request.offset, end, editor.reading());
        const items = context.kind === "none" ? [] : suggest(contextRequest(context));
        return {
          applied: true,
          revision: state.revision,
          items: items.map(presentItem),
          preview: context.kind === "none" ? "" : previewAround(state.text, context.caret),
          context,
          anchor: {
            caret: context.caret,
            selectionStart: context.selectionStart,
            selectionEnd: context.selectionEnd,
            slice: context.slice,
            kind: context.kind,
            color: context.color,
            owner: context.owner,
            field: context.field,
            role: context.role,
            range: context.range,
          },
        };
      }
      return { applied: true, revision: state.revision, items: suggest(request).map(presentItem), preview: "" };
    },
    applySuggestion(request = {}) {
      if (request.revision !== undefined && request.revision !== state.revision) {
        return { applied: false, revision: state.revision };
      }
      if (request.anchor && !anchorCurrent(request)) {
        return { applied: false, revision: state.revision, reason: "stale" };
      }
      if (request.kind !== "network" && (request.choice === "new" || request.choice === "create")) {
        return { applied: false, revision: state.revision, reason: "catalog" };
      }
      const range = request.range;
      if (!range || range.start < 0 || range.end > state.text.length || range.start > range.end) {
        return { applied: false, revision: state.revision };
      }
      const selectionStart = request.selectionStart ?? request.anchor?.selectionStart ?? range.start;
      const selectionEnd = request.selectionEnd ?? request.anchor?.selectionEnd ?? range.end;
      const context = completionContext(state.text, selectionStart, selectionEnd, editor.reading());
      let inserted = request.name ?? "";
      let cursor = selectionEnd;
      let reopen = false;
      let pairs = [];
      const previousCaret = state.caret;
      state.caret = { start: selectionStart, end: selectionEnd };
      try {
        transact(() => {
          if (request.kind === "network") inserted = insertNetwork(request);
          const leaf = typeof request.leaf === "boolean" ? request.leaf : inferLeaf(request.kind, inserted);
          const edit = structuralInsertion(state.text, context, { kind: request.kind, name: inserted, leaf }, editor.reading());
          const beforeText = state.text;
          const beforePairs = state.autoPairs;
          if (edit && edit.range.start >= 0 && edit.range.end <= state.text.length && edit.range.start <= edit.range.end) {
            state.text = spliceText(state.text, [{ start: edit.range.start, end: edit.range.end, text: edit.text }]);
            cursor = edit.caret;
            reopen = edit.reopen === true;
            pairs = edit.pairs ?? [];
          } else {
            state.text = spliceText(state.text, [{ start: range.start, end: range.end, text: inserted }]);
            cursor = range.start + inserted.length;
          }
          state.autoPairs = adoptPairs(beforePairs, beforeText, state.text, pairs);
          bump(memoryKey(request.kind, inserted, request.use));
        });
      } catch (error) {
        state.caret = previousCaret;
        throw error;
      }
      state.caret = { start: cursor, end: cursor };
      return {
        applied: true,
        revision: state.revision,
        text: inserted,
        cursor,
        reopen,
        pairs: copyPairs(state.autoPairs),
        diagnostics: editor.diagnostics,
      };
    },
    finishNetwork(request = {}) {
      if (request.revision !== undefined && request.revision !== state.revision) {
        return { applied: false, revision: state.revision };
      }
      if (request.anchor && !anchorCurrent(request)) {
        return { applied: false, revision: state.revision, reason: "stale" };
      }
      const range = request.range;
      if (!range || range.start < 0 || range.end > state.text.length || range.start > range.end) {
        return { applied: false, revision: state.revision };
      }
      const typed = request.name ?? state.text.slice(range.start, range.end);
      const choice = networkFinishChoice(request.color, typed, knownWireNames());
      const tab = request.tab === true;
      if (!choice && !tab) return { applied: false, revision: state.revision, reason: "ignored" };
      if (!choice) {
        const start = request.selectionStart ?? range.end;
        const end = request.selectionEnd ?? start;
        if (start < 0 || end > state.text.length || start > end) {
          return { applied: false, revision: state.revision };
        }
        const cursor = start + 1;
        noteCaret({ start, end }, () => {
          state.text = spliceText(state.text, [{ start, end, text: "\t" }]);
        });
        state.caret = { start: cursor, end: cursor };
        return {
          applied: true,
          revision: state.revision,
          text: "\t",
          cursor,
          diagnostics: editor.diagnostics,
        };
      }
      const current = state.text.slice(range.start, range.end);
      if (choice.choice === "network" && current === choice.name && !tab) {
        return { applied: false, revision: state.revision, reason: "repeat" };
      }
      let inserted = choice.name;
      const before = {
        start: request.selectionStart ?? range.start,
        end: request.selectionEnd ?? range.end,
      };
      noteCaret(before, () => {
        inserted = insertNetwork({ color: request.color, choice: choice.choice, name: choice.name });
        const text = tab ? `${inserted}\t` : inserted;
        state.text = spliceText(state.text, [{ start: range.start, end: range.end, text }]);
        bump(memoryKey("network", inserted));
      });
      const text = tab ? `${inserted}\t` : inserted;
      const cursor = range.start + text.length;
      state.caret = { start: cursor, end: cursor };
      return {
        applied: true,
        revision: state.revision,
        text,
        cursor,
        diagnostics: editor.diagnostics,
      };
    },
    undo() {
      return travel(state.undo, state.redo);
    },
    applyEventSettings(name, settings) {
      const result = writeEventSettings(state.text, name, settings);
      if (!result.ok) return { ...result, revision: state.revision };
      if (result.text === state.text) return { ok: true, changed: false, revision: state.revision };
      const replaced = editor.replace(result.text);
      return { ok: true, changed: replaced.changed === true, revision: replaced.revision };
    },
    setWireScope(source) {
      readWireScope = typeof source === "function" ? source : () => ({ reserved: [], shared: [], local: [] });
    },
    setSectionContext(source) {
      sectionContext = typeof source === "function" ? source : () => ({ id: "", name: "" });
    },
    setAnalysisHost(host) {
      analysisHost = host ?? null;
    },
    setAnalysisAppliedListener(listener) {
      analysisAppliedListener = typeof listener === "function" ? listener : null;
    },
    applyAnalysisResult(revision, checked, bumpUses = false) {
      if (revision !== state.revision || !checked) return { applied: false, revision: state.revision };
      rememberCheck(checked);
      adoptCheck(checked, bumpUses);
      return { applied: true, revision: state.revision, diagnostics: editor.diagnostics };
    },
    combinatorIndex() {
      const map = state.combinatorIndex;
      if (!state.simulation || state.runRevision !== state.revision || !map || map.revision !== state.revision) return null;
      return map;
    },
    setEventBindingSource(source) {
      eventBindingSource = typeof source === "function" ? source : () => ({ ok: true, byId: new Map() });
    },
    setEventRuntime(source) {
      eventRuntime = typeof source === "function" ? source : () => ({ ok: true, mode: "plain" });
    },
    scriptBlocks() {
      return state.scriptBlocks ? state.scriptBlocks.map((block) => ({ ...block })) : null;
    },
    publishedEvent(id) {
      if (!state.simulation || typeof id !== "string" || id === "") return null;
      const device = circuit.devices.find((item) => {
        if (!(item instanceof EventCombinator)) return false;
        try {
          return circuit.deviceId(item) === id;
        } catch {
          return false;
        }
      });
      if (!device) return null;
      const view = state.simulation.device(device);
      return {
        tick: state.simulation.tick,
        state: view.state,
        messages: view.messages.map((message) => ({
          type: message.type,
          deliveryTick: message.deliveryTick,
        })),
      };
    },
    retireRun() {
      if (!state.simulation) return { revision: state.revision, retired: false };
      dropRun();
      state.status = state.diagnostics.length > 0 ? "invalid" : "editing";
      return { revision: state.revision, retired: true, publication: null };
    },
    redo() {
      return travel(state.redo, state.undo);
    },
    completeParse(revision, payload = {}) {
      if (revision !== state.revision) return { applied: false, revision: state.revision };
      state.cache = payload;
      return { applied: true, revision: state.revision };
    },
    async launch() {
      const revision = state.revision;
      const serial = ++launchSerial;
      let checked = validatedCheck(revision);
      if (!checked) {
        if (!ownsLaunch(revision, serial)) return staleLaunch();
        checked = checkConfiguration(state.text, profile);
        if (!ownsLaunch(revision, serial)) return staleLaunch();
        rememberCheck(checked);
        adoptCheck(checked, false);
      }
      if (!ownsLaunch(revision, serial)) return staleLaunch();
      state.cache = null;
      if (checked.diagnostics.length > 0) {
        dropRun();
        state.model = null;
        state.status = "invalid";
        return { applied: false, revision, diagnostics: editor.diagnostics };
      }
      const previous = snapshotRun();
      install(checked, true);
      if (!ownsLaunch(revision, serial)) return staleLaunch();
      const supplied = eventBindingSource() ?? { ok: true, byId: new Map() };
      if (supplied.ok === false) {
        dropRun();
        state.status = "invalid";
        state.diagnostics = (supplied.diagnostics ?? []).map((item) => copyDiagnostic({ ...item, revision }));
        return { applied: false, revision, diagnostics: editor.diagnostics };
      }
      const byId = supplied.byId instanceof Map ? supplied.byId : new Map();
      for (const device of circuit.devices) {
        if (!(device instanceof EventCombinator)) continue;
        circuit.setEventBindings(device, byId.get(circuit.deviceId(device)) ?? []);
        const catalog = [];
        const seen = new Set();
        for (const network of circuit.networks) {
          if (!parseNetworkName(network.name) || seen.has(network.name)) continue;
          seen.add(network.name);
          catalog.push({ name: network.name, network });
        }
        if (catalog.length > 0) circuit.setEventNetworks(device, catalog);
      }
      const runtimePlan = eventRuntime() ?? { ok: true, mode: "plain" };
      if (runtimePlan.ok === false) {
        dropRun();
        state.status = state.diagnostics.length > 0 ? "invalid" : "editing";
        const item = runtimePlan.diagnostics?.[0];
        return {
          applied: false,
          revision,
          code: item?.code,
          message: item?.message,
          deviceId: item?.block ?? "",
          diagnostics: runtimePlan.diagnostics ?? [],
        };
      }
      let opened = null;
      try {
        let simulation;
        if (runtimePlan.mode === "worker") {
          opened = await runtimePlan.open(circuit);
          if (!ownsLaunch(revision, serial)) {
            await Promise.resolve(opened?.stop?.()).catch(() => {});
            return staleLaunch();
          }
          simulation = opened.simulation;
        } else {
          simulation = await circuit.createSimulation();
          if (!ownsLaunch(revision, serial)) return staleLaunch();
        }
        const nextStop = typeof opened?.stop === "function" ? opened.stop : null;
        const previousStop = state.runStop;
        state.simulation = simulation;
        state.runStop = nextStop;
        if (typeof previousStop === "function" && previousStop !== nextStop) {
          void Promise.resolve().then(() => previousStop()).catch(() => {});
        }
        state.scriptBlocks = Array.isArray(runtimePlan.blocks) ? runtimePlan.blocks.map((block) => ({
          id: block.id,
          className: block.className,
          startLine: block.startLine,
          userLines: block.userLines,
          ...(Number.isInteger(block.lineBase) ? { lineBase: block.lineBase } : {}),
        })) : null;
        state.runRevision = revision;
        state.combinatorIndex = combinatorIndexFor(revision);
        state.staleRun = null;
        state.status = "ready";
        return { applied: true, revision, tick: simulation.tick };
      } catch (error) {
        await Promise.resolve(opened?.stop?.()).catch(() => {});
        if (!ownsLaunch(revision, serial)) return staleLaunch();
        releaseHeldRun();
        if (previous) state.staleRun = previous;
        state.status = "invalid";
        if (error instanceof ConfigError) {
          state.diagnostics = [copyDiagnostic({
            code: error.code,
            message: error.message,
            field: null,
            expected: "схема",
            related: [],
            links: [],
            range: null,
            binding: "document",
            block: null,
            view: "code",
            revision: state.revision,
          })];
        }
        const mapped = error instanceof RuntimeError || error instanceof ConfigError
          ? formatDiagnostic(error, runtimePlan.blocks ?? null)
          : null;
        return {
          applied: false,
          revision: state.revision,
          diagnostics: editor.diagnostics,
          code: mapped?.code,
          message: mapped?.message || (error instanceof Error ? error.message : ""),
          deviceId: mapped?.deviceId ?? "",
          phase: mapped?.phase ?? "",
          sourceLine: mapped?.sourceLine ?? null,
        };
      }
    },
    async step() {
      const revision = state.revision;
      if (!state.simulation || state.runRevision !== revision) {
        const launched = await editor.launch();
        if (!launched.applied) return launched;
        if (!state.simulation || state.runRevision !== revision || state.revision !== revision) {
          return staleLaunch();
        }
      }
      const simulation = state.simulation;
      await simulation.step();
      if (state.simulation !== simulation || state.revision !== revision) {
        return staleLaunch();
      }
      state.status = "ready";
      return { applied: true, tick: simulation.tick, revision };
    },
    async back() {
      const simulation = state.simulation;
      const revision = state.revision;
      if (!simulation || state.runRevision !== revision) {
        return { applied: false, revision, reason: "no-run" };
      }
      try {
        await simulation.back();
      } catch (error) {
        if (state.simulation !== simulation || state.revision !== revision) {
          return { applied: false, stale: true, revision: state.revision };
        }
        return {
          applied: false,
          revision,
          code: error.code,
          message: error.message,
        };
      }
      if (state.simulation !== simulation || state.revision !== revision) {
        return { applied: false, stale: true, revision: state.revision };
      }
      state.status = "ready";
      return { applied: true, tick: simulation.tick, revision };
    },
    async reset() {
      const revision = state.revision;
      if (!state.simulation || state.runRevision !== revision) {
        return editor.launch();
      }
      const simulation = state.simulation;
      await simulation.reset();
      if (state.simulation !== simulation || state.revision !== revision) {
        return { applied: false, stale: true, revision: state.revision };
      }
      state.staleRun = null;
      state.status = "ready";
      return { applied: true, tick: simulation.tick, revision };
    },
    resetRun() {
      dropRun();
      state.status = state.diagnostics.length > 0 ? "invalid" : "editing";
      return { revision: state.revision, publication: null };
    },
    clearRun() {
      return discardRun();
    },
    abandonRun() {
      return discardRun();
    },
    publication() {
      if (!state.simulation) return null;
      const snapshot = state.simulation.capture();
      const described = describeNetworkSignals(snapshot, runOutputLinks(), state.combinatorIndex);
      return {
        current: true,
        tick: snapshot.tick,
        history: state.simulation.historyTicks().length,
        networks: circuit.networks.map((network) => ({
          id: network.id,
          name: network.name,
          color: network.color,
          signals: described.get(network.id) ?? [],
        })),
      };
    },
    view() {
      const publication = editor.publication();
      return {
        revision: state.revision,
        text: state.text,
        status: state.status,
        canLaunch: editor.canLaunch,
        diagnostics: editor.diagnostics,
        index: editor.index(),
        model: state.model,
        publication,
        retained: state.retained,
        staleRun: state.staleRun,
        canStepBack: Boolean(publication && publication.history >= 2),
        current: publication !== null,
      };
    },
  };

  const state = {
    revision: Number.isInteger(options.initialRevision) && options.initialRevision > 0
      ? options.initialRevision
      : 1,
    text,
    diagnostics: [],
    statements: [],
    model: null,
    live: new Map(),
    mru: new Map(),
    clock: 0,
    undo: [],
    redo: [],
    simulation: null,
    runStop: null,
    scriptBlocks: null,
    runRevision: null,
    combinatorIndex: null,
    staleRun: null,
    status: "editing",
    cache: null,
    retained: null,
    seenUses: new Set(),
    identities: [],
    boundText: null,
    structure: null,
    tokens: null,
    readingText: null,
    caret: null,
    autoPairs: [],
    checked: null,
  };

  function copySpan(range) {
    if (!range || !Number.isInteger(range.start)) return null;
    return { start: range.start, end: Number.isInteger(range.end) ? range.end : range.start };
  }

  function fieldSpan(statement, field) {
    const found = statement?.object?.fields?.find((item) => item.name === field);
    return copySpan(found?.range) ?? copySpan(statement?.range);
  }

  function runOutputLinks() {
    const section = sectionContext() ?? {};
    const sectionId = typeof section.id === "string" ? section.id : "";
    const statements = new Map();
    for (const statement of state.statements) {
      if (statement.type !== "device" || typeof statement.identity !== "string") continue;
      statements.set(statement.identity, statement);
    }
    const seen = new Set();
    const links = [];
    for (const row of circuit.outputConnections()) {
      const key = row.bindingId == null
        ? `${row.deviceId}\0port\0${row.port}`
        : `${row.deviceId}\0wire\0${row.bindingId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const statement = statements.get(row.deviceId) ?? null;
      links.push({
        deviceId: row.deviceId,
        sectionId,
        path: "",
        name: statement?.name ?? null,
        kind: statement?.kind ?? "event",
        port: row.port,
        bindingId: row.bindingId,
        networkId: row.networkId,
        color: row.color,
        view: row.view,
        range: row.bindingId == null ? fieldSpan(statement, row.port) : copySpan(statement?.range),
        address: row.address,
      });
    }
    return links;
  }

  function snapshotRun() {
    const current = editor.publication();
    if (!current) return null;
    return {
      revision: state.runRevision,
      tick: current.tick,
      networks: current.networks.map((network) => ({
        id: network.id,
        name: network.name,
        color: network.color,
        signals: network.signals.map((signal) => ({
          type: signal.type,
          name: signal.name,
          quality: signal.quality,
          constant: signal.constant,
        })),
      })),
    };
  }

  function combinatorIndexFor(revision) {
    const section = sectionContext() ?? {};
    const statements = state.statements.filter((item) => item.type === "device");
    return indexCombinators([{
      id: typeof section.id === "string" ? section.id : "",
      name: typeof section.name === "string" ? section.name : "",
      text: state.text,
      statements: state.statements,
      devices: statements.map((statement) => ({
        id: statement.identity ?? "",
        kind: statement.kind,
        name: statement.name ?? null,
      })),
    }], revision);
  }

  function releaseHeldRun() {
    const stop = state.runStop;
    state.runStop = null;
    state.simulation = null;
    state.scriptBlocks = null;
    state.runRevision = null;
    state.combinatorIndex = null;
    if (typeof stop !== "function") return;
    void Promise.resolve().then(() => stop()).catch(() => {});
  }

  function discardRun() {
    launchSerial += 1;
    state.staleRun = null;
    releaseHeldRun();
    state.status = state.diagnostics.length > 0 ? "invalid" : "editing";
    return { revision: state.revision, publication: null };
  }

  function dropRun() {
    const snapshot = snapshotRun();
    if (snapshot) state.staleRun = snapshot;
    releaseHeldRun();
  }

  function bump(key) {
    if (!key) return;
    state.clock += 1;
    state.mru.set(key, state.clock);
  }

  function transact(change) {
    const snapshot = snapshotOf();
    const run = snapshotRun();
    const beforeText = state.text;
    const beforePairs = state.autoPairs;
    change();
    if (state.autoPairs === beforePairs && state.text !== beforeText) {
      state.autoPairs = adoptPairs(beforePairs, beforeText, state.text);
    }
    state.revision += 1;
    commit(true);
    state.undo.push(snapshot);
    if (state.undo.length > 100) state.undo.shift();
    state.redo = [];
    if (run) state.staleRun = run;
    releaseHeldRun();
    if (state.status === "ready") state.status = state.diagnostics.length > 0 ? "invalid" : "editing";
  }

  function travel(source, target) {
    if (source.length === 0) return { applied: false, revision: state.revision };
    const current = snapshotOf();
    const run = snapshotRun();
    const snapshot = source.pop();
    const abandoned = state.identities.filter((item) => !snapshot.identities.some((kept) => kept.id === item.id));
    target.push(current);
    restore(snapshot);
    for (const item of abandoned) {
      if (!deviceById(item.id)) circuit.releaseDeviceId(item.id);
    }
    state.revision += 1;
    if (run) state.staleRun = run;
    releaseHeldRun();
    commit(false, { immediateLocal: true });
    return { applied: true, revision: state.revision, cursor: state.caret, pairs: copyPairs(state.autoPairs) };
  };

  function snapshotOf() {
    return {
      text: state.text,
      networks: [...state.live].map(([name, network]) => ({
        name,
        network,
        mru: state.mru.get(`network:${name}`) ?? 0,
      })),
      mru: new Map(state.mru),
      seenUses: new Set(state.seenUses),
      boundText: state.boundText,
      identities: state.identities.map((item) => ({
        id: item.id,
        kind: item.kind,
        name: item.name,
        range: { ...item.range },
      })),
      caret: caretOf(state.caret),
      autoPairs: copyPairs(state.autoPairs),
    };
  }

  function restore(snapshot) {
    state.text = snapshot.text;
    for (const network of [...circuit.networks]) circuit.detachNetwork(network);
    state.live = new Map();
    for (const item of snapshot.networks) {
      circuit.restoreNetwork(item.network, item.name);
      state.live.set(item.name, item.network);
      state.mru.set(`network:${item.name}`, item.mru);
    }
    state.mru = new Map(snapshot.mru);
    state.seenUses = new Set(snapshot.seenUses);
    state.boundText = snapshot.boundText;
    state.identities = snapshot.identities.map((item) => ({
      id: item.id,
      kind: item.kind,
      name: item.name,
      range: { ...item.range },
    }));
    state.caret = caretOf(snapshot.caret);
    state.autoPairs = copyPairs(snapshot.autoPairs);
  }

  function ownsLaunch(revision, serial) {
    return state.revision === revision && launchSerial === serial;
  }

  function staleLaunch() {
    return { applied: false, stale: true, revision: state.revision };
  }

  function rememberCheck(checked) {
    state.checked = { revision: state.revision, profile, text: state.text, result: checked };
    state.tokens = checked?.tokens ?? null;
    state.readingText = state.text;
  }

  function validatedCheck(revision) {
    const held = state.checked;
    if (!held || held.revision !== revision || held.profile !== profile || state.revision !== revision) return null;
    if (held.text !== state.text) return null;
    if (held.result?.adopted === true) return null;
    return held.result;
  }

  function usesAnalysisHostForCommit() {
    return analysisHost?.active === true;
  }

  function commit(bumpUses, { immediateLocal = false } = {}) {
    const adopted = state.checked?.text
      ? adoptCheckedTextEdit(state.checked, state.checked.text, state.text, profile)
      : null;
    if (adopted) {
      rememberCheck(adopted);
      adoptCheck(adopted, bumpUses);
      return;
    }
    if (usesAnalysisHostForCommit()) {
      const revision = state.revision;
      const serial = ++analysisSerial;
      state.model = null;
      if (immediateLocal) {
        const checked = checkConfiguration(state.text, profile);
        rememberCheck(checked);
        adoptCheck(checked, bumpUses);
      } else {
        state.status = state.diagnostics.length > 0 ? "invalid" : "editing";
      }
      const applyWorkerOutcome = (outcome) => {
        if (serial !== analysisSerial || outcome.revision !== state.revision) return false;
        rememberCheck(outcome.checked);
        adoptCheck(outcome.checked, bumpUses);
        if (analysisAppliedListener) analysisAppliedListener();
        return true;
      };
      void analysisHost.checkSection({ revision, text: state.text, profile })
        .then((outcome) => {
          applyWorkerOutcome(outcome);
        })
        .catch(async (error) => {
          if (serial !== analysisSerial || state.revision !== revision) return;
          const message = error?.message ?? "";
          if (message === "analysis-reset" || message === "analysis-disposed") return;
          try {
            const outcome = await analysisHost.checkSection({
              revision: state.revision,
              text: state.text,
              profile,
            });
            applyWorkerOutcome(outcome);
          } catch {
            if (serial !== analysisSerial || state.revision !== revision) return;
            const checked = checkConfiguration(state.text, profile);
            rememberCheck(checked);
            adoptCheck(checked, bumpUses);
            if (analysisAppliedListener) analysisAppliedListener();
          }
        });
      return;
    }
    const checked = checkConfiguration(state.text, profile);
    rememberCheck(checked);
    adoptCheck(checked, bumpUses);
  }

  function adoptCheck(checked, bumpUses) {
    state.structure = checked.structure ?? null;
    if (state.structure) state.structure.revision = state.revision;
    state.tokens = checked.tokens ?? state.tokens;
    state.readingText = state.text;
    state.diagnostics = checked.diagnostics.map((item) => ({
      ...copyDiagnostic(item),
      revision: state.revision,
    }));
    state.statements = checked.statements;
    const structural = checked.diagnostics.some((item) => item.code === "syntax" || item.code === "forbidden-effect");
    if (structural) {
      state.model = null;
      state.status = "invalid";
      return;
    }
    bindIdentities(checked.statements);
    if (checked.diagnostics.length > 0) {
      state.model = null;
      state.status = "invalid";
      return;
    }
    install(checked, bumpUses);
    state.status = "editing";
  }

  function bindIdentities(statements) {
    const devices = statements.filter((item) => item.type === "device");
    const matched = matchIdentities(state.boundText, state.text, state.identities, devices);
    state.identities = devices.map((statement, index) => {
      const previous = matched[index];
      const id = previous?.id ?? circuit.reserveDeviceId();
      statement.identity = id;
      return {
        id,
        kind: statement.kind,
        name: statement.name ?? null,
        range: { ...statement.range },
      };
    });
    state.boundText = state.text;
  }

  function deviceById(id) {
    return circuit.devices.find((device) => circuit.deviceId(device) === id) ?? null;
  }

  function install(checked, bumpUses) {
    ensureNetworks(checked.referenced);
    const built = buildPrepared(checked.prepared, checked.peers, state.live, checked.groups);
    const keep = new Set(state.identities.map((item) => item.id));
    for (const device of [...circuit.devices]) {
      if (!keep.has(circuit.deviceId(device))) circuit.remove(device);
    }
    const fresh = [];
    built.devices.forEach((item, index) => {
      const id = state.identities[index].id;
      const live = deviceById(id);
      if (live) circuit.replaceDevice(live, item.device);
      else circuit.add(item.device, id);
      fresh.push(item.device);
    });
    if (fresh.length > 0) circuit.orderDevices(fresh);
    for (const link of built.links) circuit.setPeers(link.event, { receiver: link.receiver });
    stampStatements(state.statements);
    state.model = checked.model ? {
      ...checked.model,
      devices: checked.model.devices.map((item, index) => ({
        ...item,
        id: state.identities[index].id,
      })),
    } : null;
    state.retained = {
      revision: state.revision,
      networks: [...state.live].map(([name, network]) => ({ name, id: network.id, color: network.color })),
    };
    if (bumpUses) {
      for (const use of checked.uses) {
        if (!state.seenUses.has(use)) bump(use);
      }
    }
    state.seenUses = new Set(checked.uses);
  }

  function ensureNetworks(names) {
    const liveNames = names instanceof Set ? names : new Set(names ?? []);
    for (const name of liveNames) {
      const existing = state.live.get(name);
      if (!existing) {
        const network = circuit.network(name);
        state.live.set(name, network);
      } else if (existing.circuit !== circuit) {
        circuit.restoreNetwork(existing, name);
      }
    }
    for (const [name, network] of [...state.live]) {
      if (liveNames.has(name)) continue;
      if (network.circuit === circuit) circuit.detachNetwork(network);
      state.live.delete(name);
    }
  }

  function scopeList(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter((item) => item && typeof item.name === "string" && (item.color === "red" || item.color === "green"))
      .map((item) => ({
        name: item.name,
        color: item.color,
        id: typeof item.id === "string" && item.id !== "" ? item.id : item.name,
        scope: item.scope === "global" ? "global" : "local",
      }));
  }

  function wireScopeNow() {
    try {
      const value = readWireScope() ?? {};
      const reserved = Array.isArray(value.reserved)
        ? value.reserved.filter((name) => typeof name === "string")
        : [];
      return { reserved, shared: scopeList(value.shared), local: scopeList(value.local) };
    } catch {
      return { reserved: [], shared: [], local: [] };
    }
  }

  function knownWireNames() {
    const names = new Set(state.live.keys());
    const scope = wireScopeNow();
    for (const item of [...scope.shared, ...scope.local]) names.add(item.name);
    return names;
  }

  function insertNetwork(request) {
    const color = request.color;
    if (color !== "red" && color !== "green") {
      throw new ConfigError("wrong-color", "Подсказки сети относятся к красному или зелёному порту");
    }
    if (request.choice === "null") return "null";
    if (request.choice === "new") {
      const blocked = new Set([...state.live.keys(), ...wireScopeNow().reserved]);
      const name = nextNetworkName(color, [...blocked]);
      const network = circuit.network(name);
      state.live.set(name, network);
      return name;
    }
    if (request.choice === "create") {
      const parsed = parseNetworkName(request.name);
      if (!parsed || parsed.color !== color) {
        throw new ConfigError(parsed ? "wrong-color" : "invalid-name", "Нельзя создать это имя для порта");
      }
      if (state.live.has(request.name)) throw new ConfigError("occupied-name", `Имя ${request.name} занято`);
      const network = circuit.network(request.name);
      state.live.set(request.name, network);
      return request.name;
    }
    if (request.choice === "network") {
      if (!state.live.has(request.name)) {
        const scope = wireScopeNow();
        const known = [...scope.shared, ...scope.local].find((item) => item.name === request.name);
        const parsed = parseNetworkName(request.name);
        if (!known || !parsed || parsed.color !== color || known.color !== color) {
          throw new ConfigError("missing-network", "Сеть не создана");
        }
        const network = circuit.network(request.name);
        state.live.set(request.name, network);
        return request.name;
      }
      const network = state.live.get(request.name);
      if (network.color !== color) throw new ConfigError("wrong-color", "Цвет сети не соответствует порту");
      return request.name;
    }
    throw new ConfigError("invalid-choice", "Неизвестное действие подсказки");
  }

  function anchorCurrent(request) {
    const anchor = request.anchor;
    const range = request.range;
    if (!anchor || !range) return false;
    if (range.start !== anchor.range?.start || range.end !== anchor.range?.end) return false;
    if (state.text.slice(range.start, range.end) !== anchor.slice) return false;
    if (request.selectionStart !== undefined && request.selectionStart !== anchor.selectionStart) return false;
    if (request.selectionEnd !== undefined && request.selectionEnd !== anchor.selectionEnd) return false;
    const now = completionContext(state.text, anchor.selectionStart, anchor.selectionEnd, editor.reading());
    return now.kind === anchor.kind
      && now.color === anchor.color
      && now.owner === anchor.owner
      && now.field === anchor.field
      && now.role === anchor.role;
  }

  function suggest(request) {
    const query = request.query ?? "";
    if (request.kind === "type") {
      const pool = request.mode === "new" ? NEW_TYPES : CALL_TYPES;
      return pool
        .filter((item) => startsFold(item.name, query))
        .map((item) => ({
          kind: "type",
          name: item.name,
          label: item.label,
          mru: state.mru.get(`type:${item.name}`) ?? 0,
        }))
        .sort(byUse);
    }
    if (request.kind === "key") {
      return (request.keys ?? [])
        .filter((name) => startsFold(name, query))
        .map((name, index) => ({
          kind: "key",
          name,
          label: "поле",
          mru: state.mru.get(`key:${name}`) ?? 0,
          order: index,
        }))
        .sort((left, right) => (right.mru - left.mru) || (left.order - right.order))
        .map(({ kind, name, label, mru }) => ({ kind, name, label, mru }));
    }
    if (request.kind === "boolean") {
      return ["true", "false"]
        .filter((name) => startsFold(name, query))
        .map((name) => ({
          kind: "boolean",
          name,
          label: "логическое",
          mru: state.mru.get(`boolean:${name}`) ?? 0,
        }))
        .sort(byUse);
    }
    if (request.kind === "literal") {
      return (request.options ?? [])
        .filter((name) => literalMatches(name, query))
        .map((name) => ({ kind: "literal", name, label: "значение", mru: 0 }));
    }
    if (request.kind === "network") {
      const scope = wireScopeNow();
      const sharedByName = new Map(
        scope.shared.filter((item) => item.color === request.color).map((item) => [item.name, item]),
      );
      const entries = [...state.live].map(([name, network]) => ({
        name,
        color: network.color,
        mru: state.mru.get(`network:${name}`) ?? 0,
        label: sharedByName.has(name) ? "Глобальная сеть" : undefined,
      }));
      const seen = new Set(entries.map((entry) => entry.name));
      for (const item of sharedByName.values()) {
        if (seen.has(item.name)) continue;
        seen.add(item.name);
        entries.push({
          name: item.name,
          color: item.color,
          mru: 0,
          id: item.id,
          label: "Глобальная сеть",
        });
      }
      for (const item of scope.local) {
        if (item.color !== request.color || seen.has(item.name)) continue;
        seen.add(item.name);
        entries.push({
          name: item.name,
          color: item.color,
          mru: 0,
          id: item.id,
          label: "Сеть",
        });
      }
      const suggested = nextNetworkName(request.color, [...scope.reserved, ...state.live.keys()]);
      return suggestionItems({ color: request.color, query, entries }).map((item) => {
        if (item.kind === "new") {
          return {
            ...item,
            caption: `Новый провод ${suggested}`,
            label: "",
            scope: "local",
            color: request.color,
          };
        }
        const shared = item.label === "Глобальная сеть";
        return { ...item, scope: shared ? "global" : "local", color: request.color };
      });
    }
    if (request.kind === "signal" || request.kind === "source") {
      const signals = catalogItems(
        listSignalPaths(openProfile(profile))
          .filter((entry) => signalAllowed(entry, request.role ?? "channel", request.context ?? {})),
        query,
        "signal",
        (entry, dotted) => (dotted ? (entry.meta ?? "") : (entry.meta ?? "сигнал")),
        (entry) => state.mru.get(`signal:${entry.path}`) ?? 0,
      );
      const qualities = request.kind === "source"
        ? catalogItems(
          qualityCatalog(openProfile(profile)),
          query,
          "quality",
          () => "качество",
          (entry) => state.mru.get(`quality:${entry.name}`) ?? 0,
        )
        : [];
      const variables = state.statements
        .filter((item) => item.type === "const" && item.name && startsFold(item.name, query))
        .map((item) => ({
          kind: "signal",
          name: item.name,
          caption: item.name,
          label: "переменная",
          leaf: true,
          mru: state.mru.get(`configuration-value:${item.name}`) ?? 0,
        }));
      const items = [...variables, ...signals, ...qualities];
      if (request.nullable && (query === "" || startsFold("null", query))) {
        items.push({ kind: "literal", name: "null", label: "не задан", mru: 0 });
      }
      return items.sort(byUse);
    }
    if (request.kind === "operation") {
      const entries = operationCatalog()
        .filter((entry) => (request.owner ? entry.owner === request.owner : true))
        .filter((entry) => (request.group ? entry.group === request.group : true))
        .filter((entry) => startsFold(entry.path, query));
      const dotted = query.includes(".");
      const children = dotted
        ? pathChildren(entries.map((entry) => entry.path), query)
        : entries.map((entry) => ({ name: entry.path, label: entry.name, leaf: true }));
      return children
        .map((child) => {
          const entry = entries.find((item) => item.path === child.name);
          return {
            kind: "operation",
            name: child.name,
            value: child.name,
            caption: child.label,
            label: operationSign(entry),
            leaf: child.leaf !== false,
            mru: state.mru.get(`operation:${child.name}`) ?? 0,
          };
        })
        .sort(byUse);
    }
    if (request.kind === "quality") {
      return catalogItems(
        qualityCatalog(openProfile(profile)),
        query,
        "quality",
        () => "качество",
        (entry) => state.mru.get(`quality:${entry.name}`) ?? 0,
      ).sort(byUse);
    }
    if (request.kind === "group") {
      return state.statements
        .filter((item) => item.type === "group" && item.name && startsFold(item.name, query))
        .map((item) => ({
          kind: "group",
          name: item.name,
          label: "группа",
          mru: state.mru.get(`device:${item.name}`) ?? 0,
        }))
        .sort(byUse);
    }
    const devices = state.statements.filter((item) => item.type === "device");
    const pool = request.kind === "peer" ? devices.filter((item) => item.kind === "event") : devices;
    return pool
      .filter((item) => item.name && startsFold(item.name, query))
      .map((item) => ({
        kind: request.kind,
        name: item.name,
        label: item.kind,
        mru: state.mru.get(`device:${item.name}`) ?? 0,
      }))
      .sort(byUse);
  }

  function noteCaret(before, change) {
    const previous = state.caret;
    state.caret = before;
    try {
      transact(change);
    } catch (error) {
      state.caret = previous;
      throw error;
    }
  }

  function inferLeaf(kind, name) {
    if (typeof name !== "string" || name === "") return true;
    if (kind === "operation") return !hasChildPath(operationCatalog().map((item) => item.path), name);
    const opened = openProfile(profile);
    if (kind === "quality") return !hasChildPath(qualityCatalog(opened).map((item) => item.path), name);
    if (kind === "signal" || kind === "source") {
      const paths = listSignalPaths(opened).map((item) => item.path);
      if (kind === "source") paths.push(...qualityCatalog(opened).map((item) => item.path));
      return !hasChildPath(paths, name);
    }
    return true;
  }

  function byUse(left, right) {
    return (right.mru - left.mru) || compareCatalog(left.name, right.name);
  }

  function stampStatements(statements) {
    const devices = statements.filter((item) => item.type === "device");
    if (devices.length !== state.identities.length) return;
    devices.forEach((statement, index) => {
      statement.identity = state.identities[index].id;
    });
  }

  commit(true);
  return editor;
}

/** Знак вторичной подписи. У режимов Selector.Operation и Selector.Sort знака нет. */
const OPERATION_SIGNS = new Map([
  ["SUM", "+"],
  ["SUB", "-"],
  ["MUL", "*"],
  ["DIV", "/"],
  ["MOD", "%"],
  ["POW", "^"],
  ["SHL", "<<"],
  ["SHR", ">>"],
  ["AND", "AND"],
  ["OR", "OR"],
  ["XOR", "XOR"],
  ["GT", ">"],
  ["LT", "<"],
  ["EQ", "="],
  ["GTE", ">="],
  ["LTE", "<="],
  ["NEQ", "!="],
]);

function operationSign(entry) {
  if (!entry) return "";
  if (entry.owner === "Selector" && entry.group !== "Compare") return "";
  return OPERATION_SIGNS.get(entry.name) ?? "";
}

function catalogItems(entries, query, kind, detailFor, mruFor) {
  const dotted = query.includes(".");
  const pool = entries.filter((entry) => startsFold(entry.path, query));
  const children = dotted
    ? pathChildren(pool.map((entry) => entry.path), query)
    : pool.map((entry) => ({ name: entry.path, label: "", leaf: true }));
  return children.map((child) => {
    const entry = pool.find((item) => item.path === child.name);
    const item = {
      kind,
      name: child.name,
      value: child.name,
      label: entry ? detailFor(entry, dotted) : "",
      leaf: child.leaf !== false,
      mru: entry ? mruFor(entry) : 0,
    };
    if (dotted) item.caption = child.label;
    return item;
  });
}

const CALL_TYPES = [
  ["Arithmetic", "комбинатор"],
  ["Constant", "комбинатор"],
  ["Decider", "комбинатор"],
  ["Selector", "комбинатор"],
].map(([name, label]) => ({ name, label }));

const NEW_TYPES = [
  ...CALL_TYPES,
  { name: "EventCombinator", label: "сценарий" },
  { name: "Lamp", label: "лампа" },
  { name: "Storage", label: "хранилище" },
  { name: "Station", label: "станция" },
  { name: "Train", label: "поезд" },
  { name: "Constant.Group", label: "группа" },
];

function presentItem(item) {
  const insert = item.value ?? item.name ?? "";
  const visible = item.caption ?? item.name ?? "";
  const display = typeof visible === "string" && /[{}]/u.test(visible) ? previewConfiguration(visible) : visible;
  return { ...item, insert, display };
}

function contextRequest(context) {
  return {
    kind: context.kind,
    query: context.query,
    mode: context.mode,
    keys: context.keys ?? undefined,
    color: context.color ?? undefined,
    owner: context.owner ?? undefined,
    group: context.group ?? undefined,
    role: context.role ?? undefined,
    context: context.signalContext ?? undefined,
    options: context.options ?? undefined,
    nullable: context.nullable,
  };
}

function copyPairs(pairs) {
  return (pairs ?? []).map((pair) => ({ open: pair.open, close: pair.close }));
}

function caretOf(caret) {
  if (!caret || !Number.isInteger(caret.start) || !Number.isInteger(caret.end)) return null;
  return { start: caret.start, end: caret.end };
}

function formatSelection(text, caret, fallback) {
  const current = caretOf(caret) ?? caretOf(fallback) ?? { start: 0, end: 0 };
  const start = clampOffset(text, current.start);
  const end = clampOffset(text, current.end);
  return { start: Math.min(start, end), end: Math.max(start, end) };
}

function formatsMatch(left, right) {
  return JSON.stringify(normalizeFormats(left)) === JSON.stringify(normalizeFormats(right));
}

function boundSelectionMatch(bound, selection) {
  return bound
    && Number.isInteger(bound.start) && Number.isInteger(bound.end)
    && bound.start === selection.start
    && bound.end === selection.end;
}

function formatBindingActive(options, text, revision, currentFormats, selection) {
  if (!options.computed) return false;
  if (options.boundText !== text) return false;
  if (options.boundRevision !== revision) return false;
  if (options.boundFormats === undefined || options.boundSelection === undefined) return false;
  if (!formatsMatch(options.boundFormats, currentFormats)) return false;
  return boundSelectionMatch(options.boundSelection, selection);
}

function clampOffset(text, offset) {
  if (!Number.isInteger(offset)) return 0;
  return Math.min(text.length, Math.max(0, offset));
}

function hasChildPath(paths, name) {
  const prefix = `${name}.`;
  return paths.some((path) => path.startsWith(prefix));
}

function memoryKey(kind, name, use) {
  if (use) return use;
  if (kind === "network") return `network:${name}`;
  if (kind === "signal") return `signal:${name}`;
  if (kind === "operation") return `operation:${name}`;
  if (kind === "quality") return `quality:${name.startsWith("Quality.") ? name.slice("Quality.".length) : name}`;
  if (kind === "type") return `type:${name}`;
  if (kind === "key") return `key:${name}`;
  if (kind === "boolean") return `boolean:${name}`;
  if (kind === "peer" || kind === "group" || kind === "device") return `device:${name}`;
  return name;
}

function literalMatches(option, query) {
  const bare = option.replaceAll("\"", "");
  return startsFold(option, query) || startsFold(bare, query);
}

function editSpan(before, after) {
  let prefix = 0;
  const limit = Math.min(before.length, after.length);
  while (prefix < limit && before[prefix] === after[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < before.length - prefix
    && suffix < after.length - prefix
    && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  ) suffix += 1;
  return { prefix, suffix, oldLength: before.length, delta: after.length - before.length };
}

function translateRange(range, span) {
  const editEnd = span.oldLength - span.suffix;
  if (range.end <= span.prefix) return { start: range.start, end: range.end };
  if (range.start >= editEnd) return { start: range.start + span.delta, end: range.end + span.delta };
  const start = range.start < span.prefix ? range.start : span.prefix;
  const end = range.end + span.delta;
  return { start, end: Math.max(start, end) };
}

function overlapLength(left, right) {
  return Math.max(0, Math.min(left.end, right.end) - Math.max(left.start, right.start));
}

function matchIdentities(previousText, nextText, previous, devices) {
  const matched = new Array(devices.length).fill(null);
  if (previousText == null) return matched;
  const span = editSpan(previousText, nextText);
  const translated = previous.map((item) => ({ ...item, range: translateRange(item.range, span) }));
  const used = new Set();
  devices.forEach((statement, index) => {
    if (!statement.name) return;
    const found = translated.findIndex((item, itemIndex) => (
      !used.has(itemIndex) && item.name === statement.name && item.kind === statement.kind
    ));
    if (found < 0) return;
    used.add(found);
    matched[index] = translated[found];
  });
  const candidates = [];
  devices.forEach((statement, index) => {
    if (matched[index]) return;
    translated.forEach((item, itemIndex) => {
      if (used.has(itemIndex) || item.kind !== statement.kind) return;
      const overlap = overlapLength(item.range, statement.range);
      if (overlap > 0) candidates.push({ index, itemIndex, overlap });
    });
  });
  candidates.sort((left, right) => right.overlap - left.overlap || left.index - right.index || left.itemIndex - right.itemIndex);
  for (const candidate of candidates) {
    if (matched[candidate.index] || used.has(candidate.itemIndex)) continue;
    used.add(candidate.itemIndex);
    matched[candidate.index] = translated[candidate.itemIndex];
  }
  return matched;
}
