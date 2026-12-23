/** Экран «События» редактора: блок, провода и пример. */

import { parseEventDeclarations } from "../../src/event-declarations.js";
import { inspectEventSource } from "../../src/event-editing.js";
import { SECTION_SCENARIO_SOURCE } from "./defaults.js";
import { scenarioTemplate } from "../../src/scenario-examples.js";
import { suggestLocalWireName } from "../../src/wire-scope.js";
import { countLabel, presentDiagnostic, triggerView } from "../editor-status.js";
import { setSelectOptions } from "../../ui/scripts/widgets.js";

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
  const settingsButton = root.querySelector("[data-event-open-settings]");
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
  const eventsView = root.querySelector("#events-view");
  const codehead = root.querySelector("[data-event-codehead]");
  const actionRow = root.querySelector("[data-event-actions]");
  const actionButtons = [...root.querySelectorAll("[data-event-codehead] [data-event-action]")];
  const menuOverflow = root.querySelector("[data-event-menu-overflow]");

  const carets = new Map();
  const actionWidth = new Map();
  let shownId = null;
  let direction = "in";
  let diagnosticOpen = false;
  let diagnosticIndex = 0;
  let opener = null;
  let pendingFocus = null;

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

  function bound(block, dir) {
    return (block?.bindings ?? []).filter((item) => item.direction === dir).sort((left, right) => left.network.localeCompare(right.network));
  }

  function paintSummary(block) {
    if (!summary) return;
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

  let inspectedSource = null;
  let sourceIssues = [];

  function issuesFor(block) {
    if (inspectedSource !== source.value) {
      inspectedSource = source.value;
      sourceIssues = inspectEventSource(inspectedSource);
    }
    const list = [];
    for (const item of sourceIssues) {
      list.push({
        ...item,
        block: item.block ?? null,
        view: "events",
        binding: item.binding ?? (item.range ? "value" : "document"),
        precise: Boolean(item.range),
      });
    }
    for (const item of book()?.diagnostics(catalog()) ?? []) {
      if (block && item.block && item.block !== block.id) continue;
      list.push({
        code: item.code ?? "",
        message: item.message,
        range: null,
        block: block?.name || item.field || null,
        view: "events",
        binding: item.binding ?? "block",
        precise: false,
      });
    }
    const playback = options.playbackIssue?.() ?? null;
    if (playback && (!block || !playback.block || playback.block === block.id)) {
      list.push({
        code: playback.code ?? "script-error",
        message: playback.message,
        range: playback.range ?? null,
        block: block?.name || playback.block || null,
        view: "events",
        phase: playback.phase,
        binding: playback.binding,
        precise: playback.precise,
        tick: playback.tick,
      });
    }
    return list;
  }

  function jumpTo(range) {
    const start = range?.start ?? 0;
    const end = range?.end ?? start;
    source.focus();
    source.setSelectionRange(start, end);
    const line = source.value.slice(0, start).split("\n").length;
    const unit = Number.parseFloat(getComputedStyle(source).lineHeight);
    const step = Number.isFinite(unit) && unit > 0 ? unit : 22;
    source.scrollTop = Math.max(0, (line - 3) * step);
  }

  function issueMarks(items, active) {
    return items.map((item, index) => {
      if (!item.range) return null;
      const blockBinding = item.binding === "block" || item.precise === false;
      return {
        range: item.range,
        precise: !blockBinding,
        selected: index === active,
        binding: item.binding ?? "value",
        links: blockBinding ? [{ role: "block", start: item.range.start, end: item.range.end }] : [],
      };
    }).filter(Boolean);
  }

  function paintDiagnostics(block) {
    const raw = issuesFor(block);
    const list = raw.map((item) => {
      const shown = presentDiagnostic(item, source.value);
      if (item.tick !== undefined && item.tick !== null && item.tick !== "") {
        shown.place = `${shown.place} · тик ${item.tick}`;
      }
      return shown;
    });
    if (diagnosticIndex >= list.length) diagnosticIndex = 0;
    const open = list.length > 0 && diagnosticOpen;
    const active = document.activeElement;
    const focused = [...diagnosticList.querySelectorAll("[data-notice]")].indexOf(active?.closest?.("[data-notice]") ?? active);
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
    const summary = list.length === 1
      ? (list[0].line ? `Строка ${list[0].line}: ${list[0].sentence}` : list[0].sentence)
      : countLabel(list.length);
    const face = triggerView({
      kind: list.length === 1 ? "error" : "errors",
      count: list.length,
      summary,
      list: list.length > 0,
    });
    statusLine.hidden = face.text === "";
    statusLine.textContent = face.text;
    diagnosticToggle.setAttribute("aria-label", list.length > 0 ? face.label : "Замечания");
    diagnosticList.replaceChildren();
    list.forEach((item, index) => {
      const notice = document.createElement("div");
      notice.className = "fl-notice fl-notice--error";
      notice.dataset.notice = "true";
      notice.dataset.code = raw[index].code;
      notice.tabIndex = 0;
      if (index === diagnosticIndex) notice.classList.add("fl-notice--selected");
      const meta = document.createElement("p");
      meta.className = "fl-notice__meta";
      meta.textContent = item.place || (item.line ? `Строка ${item.line}` : "События");
      const text = document.createElement("p");
      text.textContent = item.sentence;
      notice.append(meta, text);
      if (item.range) {
        const jump = document.createElement("button");
        jump.type = "button";
        jump.className = "fl-button fl-button--small";
        jump.dataset.jump = "true";
        jump.textContent = item.jumpLabel || "К месту";
        jump.addEventListener("click", () => {
          diagnosticIndex = index;
          jumpTo(item.range);
          paintDiagnostics(selected());
        });
        notice.append(jump);
      }
      diagnosticList.append(notice);
    });
    options.paintIssues?.(issueMarks(list, diagnosticIndex));
    if (focused >= 0 && open) diagnosticList.querySelectorAll("[data-notice]")[focused]?.focus();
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
    const hasSide = work.querySelector(".fl-event-side") !== null;
    work.dataset.eventLayout = hasSide && width >= 720 ? "split" : "stack";
    fitActions();
  }

  function refresh() {
    const currentBook = book();
    if (!currentBook) return;
    const block = currentBook.ensure(catalog());
    const events = catalog().events ?? [];
    const sectionMode = events.length === 0;
    if (codehead) codehead.hidden = sectionMode;
    if (sectionMode && document.activeElement !== source) {
      const text = options.sectionSource?.();
      if (typeof text === "string" && source.value !== text) options.onQuietSource?.(text);
    }
    const blank = sectionMode && source.value.trim() === "" && document.activeElement !== source;
    if (empty) empty.hidden = !blank;
    if (work) work.hidden = blank;
    if (select) select.hidden = sectionMode;
    if (settingsButton) settingsButton.hidden = sectionMode;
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
    layoutEvents();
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
  root.querySelector("[data-event-example-bindings]")?.addEventListener("click", (event) => {
    openSheet(root.querySelector("#event-bindings-dialog"), event.currentTarget);
  });
  root.querySelector("[data-event-create]")?.addEventListener("click", () => {
    closeSheets();
    if (empty) empty.hidden = true;
    if (work) work.hidden = false;
    source.value = SECTION_SCENARIO_SOURCE;
    source.focus();
    source.dispatchEvent(new InputEvent("input", { bubbles: true }));
    const nameAt = source.value.indexOf("Block");
    source.focus();
    source.setSelectionRange(nameAt, nameAt + "Block".length);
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
  wireSearch?.addEventListener("input", () => paintWireList(selected()));
  exampleOutput.addEventListener("change", () => paintExample(selected()));
  exampleTemplate?.addEventListener("change", () => paintExample(selected()));
  insertExample.addEventListener("click", placeExample);
  diagnosticToggle.addEventListener("click", () => {
    diagnosticOpen = !diagnosticOpen;
    diagnosticIndex = 0;
    paintDiagnostics(selected());
  });
  diagnosticList.addEventListener("keydown", (event) => {
    const items = [...diagnosticList.querySelectorAll("[data-notice]")];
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
    diagnosticIndex = next;
    if (event.key === "Enter") {
      items[next].querySelector("[data-jump]")?.click();
      return;
    }
    paintDiagnostics(selected());
    diagnosticList.querySelectorAll("[data-notice]")[next]?.focus();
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
    const currentBook = book();
    const current = selected();
    if (currentBook && current) currentBook.setSource(current.id, source.value);
    if (current) saveCaret(current.id);
    refresh();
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
    source.dataset.eventPort = port;
    source.dataset.eventDirection = "out";
    source.focus();
  }

  return { refresh, rememberCaret, forgetBlock, focusOutput };
}
