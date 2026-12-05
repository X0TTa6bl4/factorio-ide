/** Сессия событийного сценария. Монтируется в свой документ и не ищет чужие id страницы. */

import { eventCompletion } from "../../src/event-complete.js";
import { eventLineBreak, formatEventSource, inspectEventSource } from "../../src/event-editing.js";
import { createWorkerExecutor } from "../../src/event-host.js";
import { createEventScriptSession } from "../../src/event-script.js";
import { mountCaretComplete } from "../caret-complete.js";
import { mountCodePaint, paintJavaScript } from "../code-paint.js";
import { presentDiagnostic } from "../editor-status.js";
import { EVENT_DEMO } from "../release.js";
import { pristineScenario } from "./defaults.js";

const sourceUrl = new URL("../../src/index.js", import.meta.url);
const workerUrl = new URL("../../src/event-worker.js", import.meta.url);

const STATUS_TEXT = {
  idle: "Не проверен",
  busy: "Выполняется",
  ready: "Готово",
  paused: "Пауза",
  failed: "Ошибка",
};

function required(root, name) {
  const element = root.querySelector(`[data-event-${name}]`);
  if (!element) throw new Error(`Нет [data-event-${name}] для сессии сценария`);
  return element;
}

export async function openScenarioWorker(moduleSource, timeoutMs) {
  const scriptUrl = URL.createObjectURL(new Blob([moduleSource], { type: "text/javascript" }));
  const worker = new Worker(workerUrl, { type: "module" });
  let failed = false;
  const failure = new Promise((_, reject) => {
    worker.addEventListener("error", () => {
      failed = true;
      reject(new Error("Не удалось запустить Worker"));
    }, { once: true });
  });
  failure.catch(() => {});
  try {
    const executor = await Promise.race([
      createWorkerExecutor(worker, { scriptUrl, timeoutMs }),
      failure,
    ]);
    if (failed) throw new Error("Не удалось запустить Worker");
    return {
      executor,
      release() {
        URL.revokeObjectURL(scriptUrl);
      },
    };
  } catch (error) {
    worker.terminate();
    URL.revokeObjectURL(scriptUrl);
    throw error;
  }
}

export function mountEventSession(root, {
  paintNetworks,
  suggest = "caret",
  initialScenario,
  onChange,
  pristine = pristineScenario,
  embedded = false,
  networks,
  onCreateNetwork,
  addresses,
} = {}) {
  const source = required(root, "source");
  const gutter = required(root, "gutter");
  const stateJson = required(root, "state");
  const everyTick = required(root, "every");
  const inputChanged = required(root, "changed");
  const timeout = embedded ? root.querySelector("[data-event-timeout]") : required(root, "timeout");
  const checkButton = embedded ? null : required(root, "check");
  const stepButton = embedded ? null : required(root, "step");
  const resetButton = embedded ? null : required(root, "reset");
  const stopButton = embedded ? null : required(root, "stop");
  const status = embedded ? null : required(root, "status");
  const statusText = embedded ? null : required(root, "status-text");
  const tickValue = embedded ? null : required(root, "tick");
  const runMeta = embedded ? null : required(root, "meta");
  const className = embedded ? null : required(root, "class");
  const editorStatus = required(root, "editor-status");
  const editStatus = required(root, "edit-status");
  const diagnostic = required(root, "diagnostic");
  const diagnosticToggle = required(root, "diagnostic-toggle");
  const messageBody = embedded ? root.querySelector("[data-event-messages]") : required(root, "messages");
  const deviceState = embedded ? root.querySelector("[data-event-device-state]") : required(root, "device-state");
  const alive = embedded ? null : required(root, "alive");
  const ping = embedded ? null : required(root, "ping");
  const rememberButton = embedded ? null : required(root, "remember");
  const restoreButton = embedded ? null : required(root, "restore");
  const snapshotSummary = embedded ? null : required(root, "snapshot-summary");
  const dialog = embedded ? null : required(root, "dialog");
  const openSnapshot = embedded ? null : required(root, "open-snapshot");
  const errorIcon = required(root, "error-icon");
  const toolbar = embedded ? null : required(root, "toolbar");
  const demoExpect = root.querySelector("[data-event-demo]");
  if (demoExpect) demoExpect.textContent = EVENT_DEMO.expect;

  let diagnosticOpen = false;
  let issueMarks = [];
  const openedScenario = initialScenario ?? pristine();
  let baseline = null;
  let timeoutMs = openedScenario.timeoutMs;
  source.value = openedScenario.source;
  everyTick.checked = openedScenario.everyTick;
  inputChanged.checked = openedScenario.inputChanged;
  stateJson.value = openedScenario.stateText;
  if (timeout) timeout.value = openedScenario.timeoutMs;

  let codePaint = () => {};
  let checkedSource = null;
  let sourceIssue = null;

  function currentIssue() {
    return session.view().diagnostic ?? sourceIssue;
  }

  function checkSource() {
    if (embedded || checkedSource === source.value) return;
    checkedSource = source.value;
    sourceIssue = inspectEventSource(checkedSource)[0] ?? null;
  }

  function replaceText(start, end, value, cursor = start + value.length, selectionEnd = cursor) {
    source.focus();
    source.setSelectionRange(start, end);
    if (!document.execCommand("insertText", false, value)) {
      source.setRangeText(value, start, end, "end");
      source.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
    }
    source.setSelectionRange(cursor, selectionEnd);
  }

  function formatSource() {
    const formatted = formatEventSource(source.value, { start: source.selectionStart, end: source.selectionEnd });
    if (formatted.text === source.value) return;
    const scroll = source.scrollTop;
    replaceText(0, source.value.length, formatted.text, formatted.start, formatted.end);
    source.scrollTop = scroll;
  }

  function lineRange(text, line) {
    if (!Number.isInteger(line) || line < 1) return null;
    const rows = text.split("\n");
    if (line > rows.length) return null;
    let start = 0;
    for (let index = 0; index < line - 1; index += 1) start += rows[index].length + 1;
    return { start, end: start + rows[line - 1].length };
  }

  function scriptMarks() {
    const item = currentIssue();
    const range = item?.range ?? lineRange(source.value, item?.sourceLine);
    const runtime = range ? [{ range, precise: true, selected: issueMarks.length === 0, links: [] }] : [];
    return [...issueMarks, ...runtime];
  }

  function syncGutter() {
    codePaint(scriptMarks());
  }

  const session = createEventScriptSession({
    engineHref: sourceUrl.href,
    openExecutor: openScenarioWorker,
  });

  function fillMessages(messages) {
    if (!messageBody) return;
    messageBody.replaceChildren();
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

  function showDiagnostic(item) {
    diagnostic.replaceChildren();
    diagnosticToggle.hidden = !item;
    if (!item) diagnosticOpen = false;
    diagnostic.hidden = !item || !diagnosticOpen;
    diagnosticToggle.setAttribute("aria-expanded", String(Boolean(item) && diagnosticOpen));
    if (!item) return;
    const notice = document.createElement("div");
    notice.className = "fl-notice fl-notice--error";
    const icon = errorIcon.content.cloneNode(true);
    const body = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = "Ошибка сценария";
    const meta = document.createElement("p");
    meta.className = "fl-notice__meta";
    const range = item.range ?? lineRange(source.value, item.sourceLine);
    const presented = presentDiagnostic({
      code: item.code,
      message: item.message,
      field: "",
      block: item.deviceId,
      view: "events",
      phase: item.phase,
      binding: range ? "value" : (item.deviceId || item.phase ? "block" : "document"),
      range,
      precise: Boolean(range),
    }, source.value);
    const bits = [`код ${item.code || "script-error"}`, presented.place];
    if (item.tick !== undefined && item.tick !== "") bits.push(`тик ${item.tick}`);
    meta.textContent = bits.join(" · ");
    const message = document.createElement("p");
    message.textContent = presented.sentence;
    body.append(title, meta, message);
    if (range) {
      const jump = document.createElement("button");
      jump.type = "button";
      jump.className = "fl-button";
      jump.dataset.jump = "true";
      jump.textContent = "К месту";
      jump.addEventListener("click", () => {
        source.focus();
        source.setSelectionRange(range.start, range.end);
        const line = source.value.slice(0, range.start).split("\n").length;
        source.scrollTop = Math.max(0, (line - 3) * 22);
      });
      body.append(jump);
    }
    notice.append(icon, body);
    diagnostic.append(notice);
  }

  function render() {
    if (embedded) return;
    const view = session.view();
    status.dataset.status = view.status;
    status.className = view.status === "failed"
      ? "fl-badge fl-badge--error"
      : view.status === "ready"
        ? "fl-badge fl-badge--success"
        : view.status === "paused"
          ? "fl-badge fl-badge--accent"
          : "fl-badge";
    statusText.textContent = STATUS_TEXT[view.status] ?? view.status;
    tickValue.textContent = view.tick === null ? "—" : String(view.tick);
    const revision = view.revision === 0 ? "—" : String(view.revision);
    const runId = view.runId === null ? "—" : String(view.runId);
    runMeta.textContent = `Ревизия сценария ${revision} · прогон ${runId}. Лимит исполнителя не меняет номер тика.`;
    className.textContent = view.className === "" ? "—" : view.className;
    checkSource();
    const issue = currentIssue();
    const summary = issue?.message ?? "";
    editStatus.textContent = summary !== ""
      ? summary
      : view.dirty
        ? "Изменено · нужен новый прогон"
        : STATUS_TEXT[view.status] ?? view.status;
    editorStatus.dataset.kind = summary !== "" ? "error" : "ok";
    toolbar.setAttribute("aria-busy", view.status === "busy" ? "true" : "false");
    checkButton.disabled = !view.canCheck;
    stepButton.disabled = !view.canStep;
    resetButton.disabled = !view.canReset;
    stopButton.disabled = !view.canStop;
    rememberButton.disabled = !view.canRemember;
    restoreButton.disabled = !view.canRestore;
    snapshotSummary.textContent = view.rememberedTick === null
      ? "Снимок ещё не запомнен."
      : `Запомнен тик ${view.rememberedTick}. Восстановление не вызывает init.`;
    fillMessages(view.messages);
    if (deviceState) deviceState.textContent = view.state === null ? "—" : JSON.stringify(view.state, null, 2);
    syncGutter();
    showDiagnostic(issue);
    paintNetworks?.(view);
  }

  function formInput() {
    return {
      source: source.value,
      everyTick: everyTick.checked,
      inputChanged: inputChanged.checked,
      stateText: stateJson.value,
      timeoutMs: Number(timeout ? timeout.value : timeoutMs),
    };
  }

  async function run(start) {
    let pending;
    try {
      pending = start();
    } catch (error) {
      render();
      throw error;
    }
    render();
    try {
      const result = await pending;
      render();
      return result;
    } catch (error) {
      render();
      throw error;
    }
  }

  function launch(start) {
    run(start).catch(() => {});
  }

  source.addEventListener("input", () => {
    syncGutter();
    session.noteEdit();
    render();
    onChange?.({ source: true });
  });
  function sectionWires() {
    const listed = typeof networks === "function" ? networks() : networks;
    return Array.isArray(listed) ? listed : [];
  }

  function addressCatalog() {
    const listed = typeof addresses === "function" ? addresses() : addresses;
    return listed && typeof listed === "object" ? listed : null;
  }

  mountCaretComplete(source, {
    acceptOnTab: true,
    suggest(selectionStart, selectionEnd) {
      return eventCompletion(source.value, selectionStart, selectionEnd, sectionWires(), addressCatalog());
    },
    commit(item, suggestion) {
      const anchor = suggestion.anchor;
      if (source.selectionStart !== anchor.selectionStart || source.selectionEnd !== anchor.selectionEnd) {
        return { applied: false, reason: "stale" };
      }
      if (source.value.slice(anchor.range.start, anchor.range.end) !== anchor.slice) {
        return { applied: false, reason: "stale" };
      }
      const now = eventCompletion(source.value, anchor.selectionStart, anchor.selectionEnd, sectionWires(), addressCatalog());
      if (now.context.kind !== anchor.kind) return { applied: false, reason: "stale" };
      if (item.kind === "create") {
        const created = onCreateNetwork?.(item.value ?? item.insert);
        if (created === false) return { applied: false, reason: "create" };
      }
      let token = item.value ?? item.insert ?? item.name;
      let cursor = token.length;
      let selectionEnd = cursor;
      const start = anchor.range.start;
      const end = anchor.range.end;
      const following = source.value.slice(end);
      if (item.reopen) token += ".";
      if (item.snippet === "method" && !/^[ \t]*\(/u.test(following)) {
        const prefix = source.value.slice(source.value.lastIndexOf("\n", start - 1) + 1, start);
        const indent = /^[ \t]*/u.exec(prefix)[0];
        token += `() {\n${indent}\t`;
        cursor = selectionEnd = token.length;
        token += `\n${indent}}`;
      } else if (item.snippet === "field") {
        cursor = token.lastIndexOf("null");
        selectionEnd = cursor + 4;
      } else if (item.call && !/^[ \t]*\(/u.test(following)) {
        token += "()";
        cursor = selectionEnd = token.length - Number(item.arguments === true);
      } else {
        cursor = selectionEnd = token.length;
      }
      replaceText(start, end, token, start + cursor, start + selectionEnd);
      return { applied: true, text: token, reopen: item.reopen === true };
    },
    insertTab() {
      replaceText(source.selectionStart, source.selectionEnd, "\t");
    },
  }, { suggest });
  source.addEventListener("beforeinput", (event) => {
    if (event.defaultPrevented || event.isComposing || !event.cancelable) return;
    if (event.inputType !== "insertLineBreak" && event.inputType !== "insertParagraph") return;
    event.preventDefault();
    const start = source.selectionStart;
    const edit = eventLineBreak(source.value, start, source.selectionEnd);
    replaceText(start, edit.end, edit.value, start + edit.cursor);
  });
  source.addEventListener("keydown", (event) => {
    if (event.isComposing || event.shiftKey || !event.altKey || event.metaKey === event.ctrlKey) return;
    if (event.code !== "KeyL" && event.key.toLowerCase() !== "l") return;
    event.preventDefault();
    formatSource();
  });
  root.querySelector("[data-event-format]")?.addEventListener("click", formatSource);
  for (const field of [everyTick, inputChanged, stateJson]) {
    field.addEventListener("input", () => {
      session.noteEdit();
      render();
      onChange?.({ settings: true });
    });
    field.addEventListener("change", () => {
      session.noteEdit();
      render();
      onChange?.({ settings: true });
    });
  }
  if (timeout) {
    timeout.addEventListener("input", () => {
      const value = Number(timeout.value);
      timeoutMs = timeout.value;
      if (Number.isSafeInteger(value) && value >= 1) session.setTimeoutMs(value);
      onChange?.();
    });
  }
  if (!embedded) {
    checkButton.addEventListener("click", () => launch(() => session.check(formInput())));
    stepButton.addEventListener("click", () => launch(() => session.step()));
    resetButton.addEventListener("click", () => launch(() => session.reset()));
    stopButton.addEventListener("click", () => launch(() => session.stop()));
    ping.addEventListener("click", () => {
      alive.textContent = "Интерфейс: alive";
    });
    diagnosticToggle.addEventListener("click", () => {
      diagnosticOpen = !diagnosticOpen;
      render();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !diagnosticOpen || dialog.open) return;
      if (document.activeElement !== diagnosticToggle && !diagnostic.contains(document.activeElement)) return;
      event.preventDefault();
      diagnosticOpen = false;
      render();
      diagnosticToggle.focus();
    });
    openSnapshot.addEventListener("click", () => {
      dialog.showModal();
    });
    dialog.addEventListener("close", () => {
      const active = document.activeElement;
      if (active === document.body || active === dialog || !active) openSnapshot.focus();
    });
    rememberButton.addEventListener("click", () => launch(() => Promise.resolve(session.remember())));
    restoreButton.addEventListener("click", () => launch(() => session.restore()));
  }

  codePaint = mountCodePaint(source, paintJavaScript, gutter);
  syncGutter();
  render();

  function scenarioSnapshot() {
    return {
      source: source.value,
      everyTick: everyTick.checked,
      inputChanged: inputChanged.checked,
      stateText: stateJson.value,
      timeoutMs: timeout ? timeout.value : timeoutMs,
    };
  }

  function showSource(text) {
    source.value = text;
    syncGutter();
  }

  function applyRunState(next) {
    everyTick.checked = next.everyTick === true;
    inputChanged.checked = next.inputChanged === true;
    stateJson.value = next.stateText;
  }

  function applyScenario(next) {
    session.discard();
    source.value = next.source;
    everyTick.checked = next.everyTick === true;
    inputChanged.checked = next.inputChanged === true;
    stateJson.value = next.stateText;
    timeoutMs = next.timeoutMs;
    if (timeout) timeout.value = next.timeoutMs;
    diagnosticOpen = false;
    if (dialog?.open) dialog.close();
    syncGutter();
    render();
  }

  function setBaseline(next = scenarioSnapshot()) {
    baseline = {
      source: next.source,
      everyTick: next.everyTick === true,
      inputChanged: next.inputChanged === true,
      stateText: next.stateText,
      timeoutMs: next.timeoutMs,
    };
  }

  function isPristine() {
    const current = scenarioSnapshot();
    const initial = baseline ?? pristine();
    return current.source === initial.source
      && current.everyTick === initial.everyTick
      && current.inputChanged === initial.inputChanged
      && current.stateText === initial.stateText
      && current.timeoutMs === initial.timeoutMs;
  }

  function resetDraft() {
    applyScenario(pristine());
  }

  return {
    source,
    isPristine,
    resetDraft,
    scenarioSnapshot,
    showSource,
    formatSource,
    applyScenario,
    applyRunState,
    setBaseline,
    check: () => run(() => session.check(formInput())),
    step: () => run(() => session.step()),
    reset: () => run(() => session.reset()),
    stop: () => run(() => session.stop()),
    remember: () => run(() => Promise.resolve(session.remember())),
    restore: () => run(() => session.restore()),
    view: () => session.view(),
    showIssues(marks) {
      issueMarks = Array.isArray(marks) ? marks : [];
      syncGutter();
    },
  };
}
