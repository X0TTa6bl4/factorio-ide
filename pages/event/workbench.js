/** Экран «События» редактора: блок, провода, пример и сигналы общего прогона. */

import { annotateChannels } from "../../src/channel-view.js";
import { compileScenarioSource } from "../../src/event-script.js";
import { scenarioTemplate } from "../../src/scenario-examples.js";
import { suggestLocalWireName } from "../../src/wire-scope.js";
import { setSelectOptions } from "../../ui/scripts/widgets.js";

const ENGINE = "https://f-logic.invalid/engine.js";

function inspectSyntax(source) {
  if (typeof source !== "string" || source.trim() === "") return { ok: true };
  const prepared = compileScenarioSource(source, ENGINE);
  if (!prepared.ok) return prepared;
  const text = source.replace(/^([ \t]*)export([ \t]+class\b)/m, "$1class");
  try {
    new Function(`"use strict";\n${text}\n`);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      code: "invalid-script",
      message: error instanceof Error ? error.message : "Синтаксическая ошибка",
    };
  }
}

function colorWord(color) {
  if (color === "red") return "Красный";
  if (color === "green") return "Зелёный";
  return "Провод";
}

function chip(binding) {
  const item = document.createElement("span");
  item.className = `fl-port ${binding.color === "red" ? "fl-red" : "fl-green"}`;
  item.dataset.eventPort = binding.port;
  item.dataset.eventDirection = binding.direction;
  item.tabIndex = -1;
  item.textContent = binding.network;
  if (binding.port && binding.port !== binding.network) {
    item.append(document.createTextNode(" · "));
    const mark = document.createElement("span");
    mark.dataset.eventPortLabel = "true";
    mark.textContent = binding.port;
    item.append(mark);
  }
  return item;
}

export function mountEventWorkbench(root, options) {
  const source = root.querySelector("[data-event-source]");
  const select = root.querySelector("[data-event-block]");
  const empty = root.querySelector("[data-event-empty]");
  const work = root.querySelector("[data-event-work]");
  const summary = root.querySelector("[data-event-wire-summary]");
  const wireList = root.querySelector("[data-event-wire-list]");
  const wireSearch = root.querySelector("[data-event-wire-search]");
  const wireMissing = root.querySelector("[data-event-wire-missing]");
  const exampleOutput = root.querySelector("[data-event-example-output]");
  const exampleTemplate = root.querySelector("[data-event-example-template]");
  const exampleTitle = root.querySelector("#event-example-title");
  const exampleHint = root.querySelector("[data-event-example-hint]");
  const examplePick = root.querySelector("[data-event-example-pick]");
  const exampleEmpty = root.querySelector("[data-event-example-empty]");
  const exampleCode = root.querySelector("[data-event-example-code]");
  const exampleBindings = root.querySelector("[data-event-example-bindings]");
  const insertExample = root.querySelector("[data-event-insert-example]");
  const stateError = root.querySelector("[data-event-state-error]");
  const stateJson = root.querySelector("[data-event-state]");
  const debugEmpty = root.querySelector("[data-event-debug-empty]");
  const deviceState = root.querySelector("[data-event-device-state]");
  const messageWrap = root.querySelector("[data-event-message-wrap]");
  const messageBody = root.querySelector("[data-event-messages]");
  const diagnosticRoot = root.querySelector("[data-event-diagnostic-root]");
  const editStatus = root.querySelector("[data-event-edit-status]");
  const diagnosticToggle = root.querySelector("[data-event-diagnostic-toggle]");
  const diagnostic = root.querySelector("[data-event-diagnostic]");
  const diagnosticList = root.querySelector("[data-event-diagnostic-list]");
  const diagnosticCount = root.querySelector("[data-event-diagnostic-count]");
  const statusLine = root.querySelector("[data-event-status-line]");
  const editorStatus = root.querySelector("[data-event-editor-status]");
  const sheets = [...root.querySelectorAll("[data-event-sheet], [data-event-settings]")];
  const directionButtons = [...root.querySelectorAll("[data-event-direction]")];
  const debugTabs = [...root.querySelectorAll("[data-event-debug-tab]")];
  const eventsView = root.querySelector("#events-view");
  const codehead = root.querySelector("[data-event-codehead]");
  const actionRow = root.querySelector("[data-event-actions]");
  const actionButtons = [...root.querySelectorAll("[data-event-codehead] [data-event-action]")];
  const menuOverflow = root.querySelector("[data-event-menu-overflow]");
  const signalPanel = root.querySelector("#signal-panel");
  const signalScroll = root.querySelector("#signal-scroll");
  const bindingsView = root.querySelector("[data-event-bindings-view]");
  const signalModeSwitch = root.querySelector("[data-signal-mode-switch]");

  const carets = new Map();
  const actionWidth = new Map();
  let shownId = null;
  let direction = "in";
  let debugTab = "state";
  let signalMode = "section";
  let diagnosticOpen = false;
  let opener = null;
  let pendingFocus = null;
  let prior = null;
  let lastDiff = new Map();
  let lastTick = null;

  function book() {
    return options.book();
  }

  function catalog() {
    return options.catalog();
  }

  function selected() {
    return book()?.selected() ?? null;
  }

  function saveCaret(id) {
    carets.set(id, {
      start: source.selectionStart,
      end: source.selectionEnd,
      scroll: source.scrollTop,
    });
  }

  function rememberCaret() {
    const current = selected();
    if (!current || document.activeElement !== source) return;
    saveCaret(current.id);
  }

  function closeSheets() {
    for (const sheet of sheets) {
      if (sheet.open) sheet.close();
    }
  }

  function openSheet(dialog, button) {
    const menu = button?.closest?.("details");
    if (menu?.open) menu.open = false;
    closeSheets();
    opener = menu?.querySelector("summary") ?? button ?? null;
    if (!dialog.open) dialog.show();
    dialog.querySelector("[data-event-wire-search], [data-event-state], button")?.focus();
  }

  function bundle() {
    const view = options.publication?.() ?? null;
    if (!view) return null;
    if (view.publication) return { run: "current", data: view.publication };
    if (view.staleRun) return { run: "stale", data: view.staleRun };
    return null;
  }

  function signalMap(data) {
    const values = new Map();
    for (const network of data?.networks ?? []) {
      for (const signal of network.signals ?? []) {
        values.set(`${network.name}:${signal.type}:${signal.name}:${signal.quality}`, {
          network: network.name,
          color: network.color,
          type: signal.type,
          name: signal.name,
          quality: signal.quality,
          constant: signal.constant,
        });
      }
    }
    return values;
  }

  function diffFor(data) {
    const tick = data?.tick ?? null;
    if (tick === lastTick) return lastDiff;
    const current = signalMap(data);
    const next = new Map();
    if (prior && data) {
      const keys = new Set([...prior.values.keys(), ...current.keys()]);
      for (const key of keys) {
        const before = prior.values.get(key)?.constant ?? 0;
        const after = current.get(key)?.constant ?? 0;
        if (before === after) continue;
        const sample = current.get(key) ?? prior.values.get(key);
        next.set(key, { ...sample, before, after });
      }
    }
    prior = data ? { tick, values: current } : null;
    lastDiff = next;
    lastTick = tick;
    return next;
  }

  function resetDiff() {
    prior = null;
    lastDiff = new Map();
    lastTick = null;
  }

  function bound(block, dir) {
    return (block?.bindings ?? []).filter((item) => item.direction === dir).sort((left, right) => left.network.localeCompare(right.network));
  }

  function paintSummary(block) {
    summary.replaceChildren();
    summary.append(wireGroup("Читает из", bound(block, "in")), wireGroup("Пишет в", bound(block, "out")));
  }

  function wireGroup(title, items) {
    const wrap = document.createElement("div");
    wrap.className = "fl-event-wire-group";
    const heading = document.createElement("p");
    heading.className = "fl-field__hint";
    heading.textContent = title;
    const row = document.createElement("div");
    row.className = "fl-row";
    if (items.length === 0) {
      const note = document.createElement("span");
      note.textContent = "Нет подключений";
      row.append(note);
    } else {
      for (const binding of items) row.append(chip(binding));
    }
    wrap.append(heading, row);
    return wrap;
  }

  function paintWireList(block) {
    const networks = catalog().networks ?? [];
    const query = wireSearch.value.trim().toLowerCase();
    const active = new Set(bound(block, direction).map((item) => item.networkId));
    const rows = networks
      .filter((network) => !query || network.name.toLowerCase().includes(query))
      .sort((left, right) => {
        const chosen = Number(active.has(right.id)) - Number(active.has(left.id));
        if (chosen !== 0) return chosen;
        return left.name.localeCompare(right.name);
      });
    wireMissing.hidden = networks.length > 0;
    wireList.hidden = networks.length === 0;
    const focusId = document.activeElement?.dataset?.wireId ?? "";
    wireList.replaceChildren();
    for (const network of rows) {
      const row = document.createElement("div");
      row.className = "fl-event-wire-row";
      const label = document.createElement("label");
      label.className = "fl-check";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.dataset.wireId = network.id;
      input.checked = active.has(network.id);
      input.addEventListener("change", () => toggleWire(block, network, input.checked));
      const dot = document.createElement("span");
      dot.className = "fl-wire-dot";
      dot.dataset.color = network.color || "";
      dot.setAttribute("aria-hidden", "true");
      const text = document.createElement("span");
      text.className = network.scope === "global" ? "fl-wire-name fl-wire-name--global" : "fl-wire-name";
      text.textContent = network.name;
      const note = document.createElement("span");
      note.textContent = network.scope === "global"
        ? ` · ${colorWord(network.color)} · Глобальная сеть`
        : ` · ${colorWord(network.color)}`;
      label.append(input, dot, text, note);
      row.append(label);
      if (input.checked) {
        const insert = document.createElement("button");
        insert.type = "button";
        insert.className = "fl-button fl-button--quiet";
        insert.textContent = "Вставить имя в код";
        insert.addEventListener("click", () => insertName(network.name));
        row.append(insert);
      }
      wireList.append(row);
    }
    if (focusId) wireList.querySelector(`[data-wire-id="${CSS.escape(focusId)}"]`)?.focus();
    paintWireCreate();
  }

  function paintWireCreate() {
    const host = root.querySelector("[data-event-wire-create]");
    if (!host) return;
    const names = [
      ...(catalog().networks ?? []).map((network) => network.name),
      ...(options.reservedNames?.() ?? []),
    ];
    host.replaceChildren();
    for (const color of ["green", "red"]) {
      const suggested = suggestLocalWireName(color, names);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "fl-button";
      button.dataset.wireCreate = color;
      button.textContent = `Новый провод ${suggested}`;
      button.addEventListener("click", () => createLocalWire(color, suggested));
      host.append(button);
    }
  }

  function createLocalWire(color, name) {
    const current = book();
    const block = selected();
    if (!current || !block) return;
    const base = catalog();
    const network = { id: `new:${name}`, name, color, scope: "local" };
    const extended = { ...base, networks: [...(base.networks ?? []), network] };
    if (!current.addBinding(block.id, { direction, network: name }, extended)?.ok) return;
    options.onBindings?.();
    refresh();
  }

  function toggleWire(block, network, on) {
    const current = book();
    if (!current || !block) return;
    if (on) current.addBinding(block.id, { direction, network: network.name }, catalog());
    else {
      const binding = bound(book().selected(), direction).find((item) => item.networkId === network.id);
      if (binding) current.removeBinding(block.id, binding.id);
    }
    options.onBindings?.();
    refresh();
  }

  function insertName(name) {
    const current = selected();
    const caret = current ? carets.get(current.id) : null;
    const dialog = root.querySelector("#event-bindings-dialog");
    pendingFocus = source;
    if (dialog?.open) dialog.close();
    const start = caret?.start ?? source.selectionStart;
    const end = caret?.end ?? source.selectionEnd;
    source.focus();
    source.setSelectionRange(start, end);
    const applied = document.execCommand("insertText", false, name);
    if (!applied) {
      source.setRangeText(name, start, end, "end");
      source.dispatchEvent(new InputEvent("input", { bubbles: true }));
    }
    rememberCaret();
    queueMicrotask(() => source.focus());
  }

  function outputs(block) {
    return bound(block, "out");
  }

  function chosenTemplate() {
    return scenarioTemplate(exampleTemplate?.value || "pulse");
  }

  function paintExample(block) {
    const template = chosenTemplate();
    const list = outputs(block);
    if (exampleTitle) exampleTitle.textContent = template.title;
    if (exampleHint) exampleHint.textContent = template.hint;
    exampleEmpty.hidden = !template.needsOutput || list.length > 0;
    examplePick.hidden = !template.needsOutput || list.length === 0;
    exampleBindings.hidden = !template.needsOutput || list.length > 0;
    insertExample.disabled = template.needsOutput && list.length === 0;
    const previous = exampleOutput.value;
    const preferred = list.some((item) => item.network === previous) ? previous : (list[0]?.network ?? "");
    setSelectOptions(exampleOutput, list.map((binding) => ({ value: binding.network, label: binding.network })), preferred);
    const network = template.needsOutput ? exampleOutput.value : "";
    exampleCode.textContent = template.needsOutput && !network ? "" : `${template.text(network)}\n`;
  }

  function placeExample() {
    const template = chosenTemplate();
    const network = template.needsOutput ? exampleOutput.value : "";
    if (template.needsOutput && !network) return;
    const text = `${template.text(network)}\n`;
    const dialog = root.querySelector("#event-example-dialog");
    const blank = source.value.trim() === "";
    pendingFocus = source;
    if (dialog?.open) dialog.close();
    source.focus();
    if (blank) source.setSelectionRange(0, source.value.length);
    else {
      const current = selected();
      const caret = current ? carets.get(current.id) : null;
      const start = caret?.start ?? source.selectionStart;
      const end = caret?.end ?? source.selectionEnd;
      source.setSelectionRange(start, end);
    }
    const applied = document.execCommand("insertText", false, text);
    if (!applied) source.setRangeText(text, source.selectionStart, source.selectionEnd, "end");
    rememberCaret();
    queueMicrotask(() => source.focus());
  }

  function labeled(data, names) {
    const rows = [];
    for (const network of data?.networks ?? []) {
      if (!names.has(network.name)) continue;
      const annotated = annotateChannels(network.signals ?? []);
      if (annotated.length === 0) {
        rows.push({ network: network.name, color: network.color, label: "пусто", value: "—", key: "" });
        continue;
      }
      for (const signal of annotated) {
        rows.push({
          network: network.name,
          color: network.color,
          label: signal.label,
          value: String(signal.constant),
          key: `${network.name}:${signal.type}:${signal.name}:${signal.quality}`,
          constant: signal.constant,
        });
      }
    }
    return rows;
  }

  function paintSignals(block) {
    const names = new Set((block?.bindings ?? []).map((item) => item.network));
    const published = bundle();
    const notes = [...root.querySelectorAll("[data-event-signal-note]")];
    const bodies = [...root.querySelectorAll("[data-event-signals]")];
    let note = "Запустите схему, чтобы увидеть сигналы";
    let rows = [];
    let changes = [];
    if (!block || names.size === 0) note = "Нет подключённых сетей";
    else if (published?.data) {
      const diff = diffFor(published.data);
      rows = labeled(published.data, names);
      changes = [...diff.values()].filter((item) => names.has(item.network));
      const filter = root.querySelector("#signal-filter")?.value.trim().toLowerCase() ?? "";
      if (filter) {
        rows = rows.filter((row) => `${row.network} ${row.label}`.toLowerCase().includes(filter));
        changes = changes.filter((item) => `${item.network} ${item.name ?? ""}`.toLowerCase().includes(filter));
      }
      if (rows.length === 0 && filter) note = "Нет сигналов по фильтру";
      else note = changes.length === 0 ? "Без изменений" : "";
    } else resetDiff();
    for (const item of notes) {
      item.hidden = note === "";
      item.textContent = note;
    }
    for (const body of bodies) {
      body.replaceChildren();
      if (!published?.data || names.size === 0) continue;
      for (const row of rows) {
        const line = document.createElement("tr");
        const change = row.key ? lastDiff.get(row.key) : null;
        if (change) line.className = "fl-event-signal--changed";
        const network = document.createElement("th");
        network.scope = "row";
        network.textContent = row.network;
        const signal = document.createElement("td");
        signal.textContent = row.label;
        const value = document.createElement("td");
        value.className = "fl-mono";
        value.textContent = change ? `${change.before} → ${change.after}` : row.value;
        line.append(network, signal, value);
        body.append(line);
      }
    }
  }

  function paintDebug(block) {
    const view = block ? options.device?.(block.id) : null;
    const running = Boolean(view);
    debugEmpty.hidden = running;
    debugEmpty.textContent = "Запустите схему, чтобы увидеть состояние";
    const showState = running && debugTab === "state";
    const showMessages = running && debugTab === "messages";
    deviceState.hidden = !showState;
    messageWrap.hidden = !showMessages;
    if (!running) return;
    deviceState.textContent = view.state === null ? "—" : JSON.stringify(view.state, null, 2);
    messageBody.replaceChildren();
    const messages = view.messages ?? [];
    if (messages.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 2;
      cell.textContent = "Нет сообщений";
      row.append(cell);
      messageBody.append(row);
      return;
    }
    for (const message of messages) {
      const row = document.createElement("tr");
      const type = document.createElement("th");
      type.scope = "row";
      type.textContent = message.type;
      const delivery = document.createElement("td");
      delivery.className = "fl-mono";
      delivery.textContent = String(message.deliveryTick);
      row.append(type, delivery);
      messageBody.append(row);
    }
  }

  function issuesFor(block) {
    const list = [];
    const syntax = inspectSyntax(source.value);
    if (!syntax.ok) list.push({ message: syntax.message, range: null, title: "Ошибка сценария" });
    for (const item of book()?.diagnostics(catalog()) ?? []) {
      if (block && item.block && item.block !== block.id) continue;
      list.push({ message: item.message, range: null, title: block?.name || "Сценарий" });
    }
    const playback = options.playbackIssue?.() ?? null;
    if (playback && (!block || !playback.block || playback.block === block.id)) {
      const bits = [block?.name || playback.block || "Сценарий"];
      if (playback.tick !== undefined && playback.tick !== null && playback.tick !== "") bits.push(`тик ${playback.tick}`);
      list.push({ message: playback.message, range: playback.range ?? null, title: bits.join(" · ") });
    }
    return list;
  }

  function paintDiagnostics(block) {
    const list = issuesFor(block);
    const open = list.length > 0 && diagnosticOpen;
    diagnosticRoot.dataset.count = String(list.length);
    diagnosticRoot.dataset.open = String(open);
    editorStatus.hidden = list.length === 0;
    editorStatus.dataset.kind = list.length > 0 ? "error" : "ok";
    editStatus.hidden = list.length > 0;
    editStatus.textContent = "Код проверен";
    diagnosticToggle.hidden = list.length === 0;
    diagnosticToggle.setAttribute("aria-expanded", String(open));
    diagnostic.hidden = !open;
    diagnosticCount.textContent = String(list.length);
    statusLine.textContent = list.length === 1 ? "Ошибки · 1" : `Ошибки · ${list.length}`;
    diagnosticList.replaceChildren();
    for (const item of list) {
      const title = document.createElement("p");
      title.textContent = item.title;
      const message = document.createElement("p");
      message.textContent = item.message;
      diagnosticList.append(title, message);
      if (!item.range) continue;
      const jump = document.createElement("button");
      jump.type = "button";
      jump.className = "fl-button fl-button--small";
      jump.textContent = "К месту";
      jump.addEventListener("click", () => {
        const start = item.range.start ?? 0;
        const end = item.range.end ?? start;
        source.focus();
        source.setSelectionRange(start, end);
        const line = source.value.slice(0, start).split("\n").length;
        source.scrollTop = Math.max(0, (line - 3) * 22);
      });
      diagnosticList.append(jump);
    }
  }

  function paintStateError() {
    let bad = false;
    const text = stateJson.value;
    if (text.trim() !== "") {
      try {
        JSON.parse(text);
      } catch {
        bad = true;
      }
    }
    stateError.hidden = !bad;
  }

  function fillSelect(events, id) {
    const current = select?.value ?? "";
    const preferred = id || (events.some((event) => event.id === current) ? current : "");
    setSelectOptions(select, events.map((event) => ({ value: event.id, label: event.name })), preferred);
  }

  function headerFits() {
    return codehead.scrollWidth <= codehead.clientWidth + 1;
  }

  function rememberActionWidths() {
    for (const button of actionRow?.querySelectorAll("[data-event-action]") ?? []) {
      actionWidth.set(button, button.getBoundingClientRect().width);
    }
  }

  function fitActions() {
    if (!codehead || !actionRow || !menuOverflow) return;
    rememberActionWidths();
    const gap = Number.parseFloat(getComputedStyle(codehead).columnGap || getComputedStyle(codehead).gap) || 0;
    let guard = actionButtons.length + 1;
    while (guard > 0 && actionRow.querySelector("[data-event-action]") && !headerFits()) {
      const row = [...actionRow.querySelectorAll("[data-event-action]")];
      menuOverflow.insertBefore(row.at(-1), menuOverflow.firstChild);
      guard -= 1;
    }
    guard = actionButtons.length + 1;
    while (guard > 0 && menuOverflow.firstElementChild) {
      const button = menuOverflow.firstElementChild;
      const need = (actionWidth.get(button) ?? button.getBoundingClientRect().width) + gap;
      if (codehead.clientWidth - codehead.scrollWidth < need) break;
      actionRow.append(button);
      if (!headerFits()) {
        menuOverflow.insertBefore(button, menuOverflow.firstChild);
        break;
      }
      guard -= 1;
    }
  }

  function layoutEvents() {
    if (!eventsView || !work) return;
    const width = eventsView.getBoundingClientRect().width;
    if (width < 1) return;
    work.dataset.eventLayout = width >= 720 ? "split" : "stack";
    fitActions();
  }

  function paintSignalMode() {
    const events = signalPanel?.dataset.source === "events";
    const bindings = events && signalMode === "bindings";
    if (signalModeSwitch) signalModeSwitch.hidden = !events;
    if (signalScroll) signalScroll.hidden = bindings;
    if (bindingsView) bindingsView.hidden = !bindings;
    if (signalPanel) signalPanel.dataset.mode = bindings ? "bindings" : "section";
    for (const button of root.querySelectorAll("[data-signal-mode]")) {
      const on = button.dataset.signalMode === (bindings ? "bindings" : "section");
      button.setAttribute("aria-pressed", String(on));
    }
  }

  function refresh() {
    const currentBook = book();
    if (!currentBook) return;
    const block = currentBook.ensure(catalog());
    const events = catalog().events ?? [];
    const showEmpty = options.schemeReady?.() === true && events.length === 0;
    empty.hidden = !showEmpty;
    work.hidden = false;
    fillSelect(events, block?.id ?? "");
    if (block && block.id !== shownId) {
      shownId = block.id;
      if (source.value !== block.source) options.onQuietSource?.(block.source);
      const caret = carets.get(block.id);
      if (caret && document.activeElement !== source) {
        const end = Math.min(caret.end, source.value.length);
        source.setSelectionRange(Math.min(caret.start, end), end);
        source.scrollTop = caret.scroll ?? 0;
      }
    } else if (block && document.activeElement !== source && source.value !== block.source) {
      options.onQuietSource?.(block.source);
    }
    if (!block) shownId = null;
    paintSummary(block);
    paintWireList(block);
    paintExample(block);
    paintSignalMode();
    paintSignals(block);
    layoutEvents();
    paintDebug(block);
    paintDiagnostics(block);
    paintStateError();
  }

  select.addEventListener("change", () => {
    const currentBook = book();
    const previous = currentBook?.selected();
    if (!currentBook || previous?.id === select.value) return;
    if (previous) {
      saveCaret(previous.id);
      currentBook.setSource(previous.id, source.value);
    }
    const picked = currentBook.select(select.value);
    if (!picked.ok) return;
    shownId = select.value;
    options.onQuietSource?.(picked.source);
    const caret = carets.get(select.value);
    if (caret) {
      source.setSelectionRange(caret.start, Math.min(caret.end, source.value.length));
      source.scrollTop = caret.scroll ?? 0;
    }
    refresh();
  });

  for (const button of root.querySelectorAll("[data-event-edit-bindings]")) {
    button.addEventListener("click", () => openSheet(root.querySelector("#event-bindings-dialog"), button));
  }
  for (const button of root.querySelectorAll("[data-event-example]")) {
    button.addEventListener("click", () => openSheet(root.querySelector("#event-example-dialog"), button));
  }
  for (const button of root.querySelectorAll("[data-event-open-settings]")) {
    button.addEventListener("click", () => openSheet(root.querySelector("#event-settings"), button));
  }
  for (const button of root.querySelectorAll("[data-event-open-debug]")) {
    button.addEventListener("click", () => openSheet(root.querySelector("#event-debug-dialog"), button));
  }
  root.querySelector("[data-event-example-bindings]")?.addEventListener("click", (event) => {
    openSheet(root.querySelector("#event-bindings-dialog"), event.currentTarget);
  });
  for (const button of root.querySelectorAll("[data-event-add], [data-event-open-scheme]")) {
    button.addEventListener("click", () => {
      closeSheets();
      options.showCode?.();
    });
  }
  for (const button of directionButtons) {
    button.addEventListener("click", () => {
      direction = button.dataset.eventDirection;
      for (const item of directionButtons) item.setAttribute("aria-pressed", String(item === button));
      paintWireList(selected());
    });
  }
  for (const button of debugTabs) {
    button.addEventListener("click", () => {
      debugTab = button.dataset.eventDebugTab;
      for (const item of debugTabs) item.setAttribute("aria-pressed", String(item === button));
      paintDebug(selected());
    });
  }
  for (const button of root.querySelectorAll("[data-signal-mode]")) {
    button.addEventListener("click", () => {
      signalMode = button.dataset.signalMode === "bindings" ? "bindings" : "section";
      paintSignalMode();
      paintSignals(selected());
    });
  }
  wireSearch.addEventListener("input", () => paintWireList(selected()));
  exampleOutput.addEventListener("change", () => paintExample(selected()));
  exampleTemplate?.addEventListener("change", () => paintExample(selected()));
  insertExample.addEventListener("click", placeExample);
  diagnosticToggle.addEventListener("click", () => {
    diagnosticOpen = !diagnosticOpen;
    paintDiagnostics(selected());
  });
  stateJson.addEventListener("input", paintStateError);
  source.addEventListener("input", () => {
    rememberCaret();
    paintDiagnostics(selected());
    paintExample(selected());
  });
  source.addEventListener("keyup", rememberCaret);
  source.addEventListener("mouseup", rememberCaret);
  source.addEventListener("blur", () => {
    const current = selected();
    if (current) saveCaret(current.id);
  });
  for (const sheet of sheets) {
    sheet.addEventListener("close", () => {
      const back = pendingFocus || opener;
      pendingFocus = null;
      opener = null;
      if (back && document.contains(back)) back.focus();
    });
    sheet.querySelector("form")?.addEventListener("submit", (event) => {
      if (event.submitter?.value === "cancel") return;
      event.preventDefault();
    });
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      const sheet = sheets.find((item) => item.open);
      if (sheet) {
        event.preventDefault();
        sheet.close();
        return;
      }
    }
    if (event.key !== "Escape" || !diagnosticOpen) return;
    const openSheetNow = sheets.some((sheet) => sheet.open);
    if (openSheetNow) return;
    if (document.activeElement !== diagnosticToggle && !diagnostic.contains(document.activeElement)) return;
    event.preventDefault();
    diagnosticOpen = false;
    paintDiagnostics(selected());
    diagnosticToggle.focus();
  });

  function forgetBlock() {
    shownId = null;
  }

  if (eventsView && typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(() => layoutEvents());
    observer.observe(eventsView);
  }
  layoutEvents();

  function focusOutput(port) {
    refresh();
    const chosen = [...summary.querySelectorAll("[data-event-port]")].find((item) => (
      item.dataset.eventPort === port && item.dataset.eventDirection === "out"
    ));
    if (!chosen) return;
    for (const item of summary.querySelectorAll(".fl-port--current")) item.classList.remove("fl-port--current");
    chosen.classList.add("fl-port--current");
    chosen.tabIndex = 0;
    chosen.focus();
  }

  return { refresh, resetDiff, rememberCaret, forgetBlock, focusOutput };
}
