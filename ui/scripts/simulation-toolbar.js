// Пульт симуляции: отображение подтверждённого снимка и команды без обратной связи по return.
import { mountWidgets } from "./widgets.js";

const SPEEDS = new Set([1, 2, 4, 10]);
const ANALYSIS = new Set(["ready", "empty", "pending", "invalid"]);
const PLAYBACK = new Set(["idle", "paused", "playing", "error", "lost"]);
const PLAY_PATH = "m8 5 11 7-11 7Z";
const PAUSE_PATH = "M8 5v14M16 5v14";

const REASON = {
  empty: "Схема не загружена",
  pending: "Ожидание проверки схемы",
  invalid: "Ошибка анализа схемы",
  lost: "Требуется сброс симуляции",
};

function isSafeInt(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateSnapshot(model) {
  if (!model || typeof model !== "object") throw new TypeError("model");
  if (typeof model.sessionId !== "string" || !UUID_RE.test(model.sessionId)) throw new TypeError("sessionId");
  if (!isSafeInt(model.version)) throw new TypeError("version");
  if (!ANALYSIS.has(model.analysis)) throw new TypeError("analysis");
  if (!PLAYBACK.has(model.playback)) throw new TypeError("playback");
  if (typeof model.canBack !== "boolean") throw new TypeError("canBack");
  if (!SPEEDS.has(model.speed)) throw new TypeError("speed");
  const tick = model.tick;
  const failedTick = model.failedTick;
  if (model.playback === "idle" || model.playback === "lost") {
    if (tick !== null) throw new TypeError("tick");
  } else if (model.playback === "paused" || model.playback === "playing" || model.playback === "error") {
    if (!isSafeInt(tick)) throw new TypeError("tick");
  }
  if (model.playback === "error") {
    if (!isSafeInt(failedTick) || failedTick !== tick + 1) throw new TypeError("failedTick");
  } else if (failedTick !== null) throw new TypeError("failedTick");
}

function analysisReady(model) {
  return model.analysis === "ready";
}

function commandAllowed(model, type) {
  if (!analysisReady(model)) return false;
  const { playback } = model;
  if (type === "reset") return playback !== "idle";
  if (playback === "lost") return type === "reset";
  if (playback === "error") return type === "back" || type === "reset";
  if (playback === "playing") return type === "pause" || type === "reset" || type === "speed";
  if (playback === "idle") return type === "play" || type === "step" || type === "speed";
  if (playback === "paused") {
    if (type === "back") return model.canBack;
    return type === "play" || type === "step" || type === "reset" || type === "speed";
  }
  return false;
}

function tickLabel(model) {
  if (!analysisReady(model)) return "—";
  if (model.playback === "idle" || model.playback === "lost") return "—";
  if (model.playback === "error") return `${model.failedTick} ERR`;
  return String(model.tick);
}

const TOOLBAR_ROOT = "[data-compact-toolbar], [data-toolbar-state=pending], [data-toolbar-state=error], [data-toolbar-state=lost]";

export function mountSimulationToolbar(root, initial, onCommand) {
  validateSnapshot(initial);
  if (!root?.matches?.(TOOLBAR_ROOT)) throw new TypeError("root");
  mountWidgets(root);

  let model = structuredClone(initial);
  let version = initial.version;
  let disposed = false;

  const byDemo = (name) => root.querySelector(`[data-demo-${name}]`);
  const byLabel = (label) => [...root.querySelectorAll("button")].find((node) => node.getAttribute("aria-label") === label) ?? null;
  const play = byDemo("play") ?? byLabel("Запустить") ?? byLabel("Приостановить");
  const back = byDemo("back") ?? byLabel("Шаг назад");
  const step = byDemo("step") ?? byLabel("Шаг вперёд");
  const reset = byDemo("reset") ?? byLabel("Сбросить симуляцию");
  const tick = byDemo("tick") ?? root.querySelector("output.fl-compact-tick, output");
  const runStatus = byDemo("run-status") ?? root.querySelector('[role="status"]');
  const speedSelect = root.querySelector("[data-value-only]");
  const speedHidden = speedSelect?.querySelector("[data-select-value]");
  const playIcon = play?.querySelector("path");

  let reasonNode = root.querySelector("[data-toolbar-reason]");
  if (!reasonNode) {
    reasonNode = document.createElement("span");
    reasonNode.className = "fl-compact-toolbar__reason";
    reasonNode.setAttribute("data-toolbar-reason", "");
    root.append(reasonNode);
  }
  let tickData = root.querySelector("[data-toolbar-tick-data]");
  if (!tickData) {
    tickData = document.createElement("span");
    tickData.className = "fl-compact-toolbar__tick-data";
    tickData.setAttribute("data-toolbar-tick-data", "");
    tick?.insertAdjacentElement("afterend", tickData);
  }

  if (!root.hasAttribute("tabindex")) root.setAttribute("tabindex", "-1");

  const actionButtons = () => [back, play, step, speedSelect?.querySelector("button"), reset].filter(Boolean);

  function syncKeyboardDomId(button) {
    if (!button || document.querySelectorAll(TOOLBAR_ROOT).length > 1) return;
    const label = button.getAttribute("aria-label");
    if (label) button.id = label;
  }

  function syncKeyboardDomIds() {
    for (const button of actionButtons()) syncKeyboardDomId(button);
  }

  function syncSpeedDisplay() {
    if (speedSelect) {
      speedSelect.value = String(model.speed);
      return;
    }
    const speedStatic = root.querySelector(".fl-compact-speed");
    if (speedStatic) {
      const label = speedStatic.querySelector(".fl-sr");
      speedStatic.replaceChildren(label ?? document.createComment(""), document.createTextNode(String(model.speed)));
      if (label) speedStatic.prepend(label);
    }
  }

  function setDisabled(button, disabled) {
    if (!button) return;
    button.disabled = disabled;
    if (speedSelect?.querySelector("button") === button) speedSelect.disabled = disabled;
  }

  function paintPlay() {
    const playing = analysisReady(model) && model.playback === "playing";
    const label = playing ? "Приостановить" : "Запустить";
    play.setAttribute("aria-pressed", String(playing));
    play.setAttribute("aria-label", label);
    play.title = label;
    if (playIcon) playIcon.setAttribute("d", playing ? PAUSE_PATH : PLAY_PATH);
    syncKeyboardDomId(play);
    if (runStatus) {
      runStatus.textContent = playing ? "Запущено · демонстрация" : "Приостановлено";
    }
  }

  function paint() {
    const ready = analysisReady(model);
    tick.textContent = tickLabel(model);
    const reason = ready ? (model.playback === "lost" ? REASON.lost : "") : REASON[model.analysis];
    reasonNode.textContent = reason;
    reasonNode.hidden = !reason;
    if (model.playback === "error" && ready) {
      tickData.textContent = `Данные тика ${model.tick}`;
      tickData.hidden = false;
    } else {
      tickData.textContent = "";
      tickData.hidden = true;
    }
    syncSpeedDisplay();
    paintPlay();
  }

  function applyAvailability() {
    const ready = analysisReady(model);
    const { playback } = model;
    setDisabled(back, !ready || !commandAllowed(model, "back"));
    setDisabled(play, !ready || (!commandAllowed(model, "play") && !commandAllowed(model, "pause")));
    setDisabled(step, !ready || !commandAllowed(model, "step"));
    setDisabled(reset, !ready || !commandAllowed(model, "reset"));
    setDisabled(speedSelect?.querySelector("button"), !ready || !commandAllowed(model, "speed"));
  }

  let lastFocusedInToolbar = null;
  const onToolbarFocusIn = (event) => {
    if (root.contains(event.target)) lastFocusedInToolbar = event.target;
    else lastFocusedInToolbar = null;
  };
  const onPointerOutsideToolbar = (event) => {
    if (!root.contains(event.target)) lastFocusedInToolbar = null;
  };
  document.addEventListener("focusin", onToolbarFocusIn, true);
  document.addEventListener("pointerdown", onPointerOutsideToolbar, true);

  function focusAfterUpdate() {
    const active = document.activeElement;
    const buttons = actionButtons();
    const inToolbar = root.contains(active);
    if (!inToolbar && active && active !== document.body && active !== document.documentElement) return;

    const hint = inToolbar ? active : lastFocusedInToolbar;
    if (!analysisReady(model)) {
      if (inToolbar || lastFocusedInToolbar) root.focus();
      return;
    }
    if (hint && hint !== root && buttons.includes(hint) && !hint.disabled) {
      if (inToolbar) return;
      return;
    }
    if (!inToolbar && !lastFocusedInToolbar) return;
    const first = buttons.find((btn) => !btn.disabled);
    if (first) first.focus();
    else if (inToolbar || lastFocusedInToolbar) root.focus();
  }

  function render() {
    paint();
    applyAvailability();
    focusAfterUpdate();
  }

  async function dispatch(type, extra) {
    if (disposed) return;
    const command = extra ? { type, ...extra } : { type };
    if (!commandAllowed(model, type)) return;
    const before = model.version;
    try {
      await onCommand(command);
    } catch {
      return;
    }
    if (disposed || model.version === before) syncSpeedDisplay();
  }

  const onPlay = () => {
    if (model.playback === "playing") dispatch("pause");
    else dispatch("play");
  };

  const onStepKeys = (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (document.activeElement !== step) return;
    event.preventDefault();
    event.stopPropagation();
    void dispatch("step");
    step?.focus({ preventScroll: true });
  };

  const listeners = [
    [play, "click", onPlay],
    [step, "keydown", onStepKeys],
    [step, "click", () => dispatch("step")],
    [back, "click", () => dispatch("back")],
    [reset, "click", () => dispatch("reset")],
    [speedHidden, "change", () => {
      const requested = Number(speedHidden.value);
      if (!SPEEDS.has(requested) || requested === model.speed) {
        syncSpeedDisplay();
        return;
      }
      const shown = speedSelect?.querySelector(".fl-selectbox__value")?.textContent?.trim();
      if (shown !== String(requested)) {
        syncSpeedDisplay();
        return;
      }
      const prev = model.speed;
      void (async () => {
        const versionBefore = model.version;
        try {
          await onCommand({ type: "speed", value: requested });
        } catch {
          syncSpeedDisplay();
          return;
        }
        if (disposed || (model.version === versionBefore && model.speed === prev)) syncSpeedDisplay();
      })();
    }],
  ];

  for (const [node, type, handler] of listeners) node?.addEventListener(type, handler);

  function update(next) {
    if (disposed) return "ignored";
    try {
      validateSnapshot(next);
    } catch {
      return "resync";
    }
    if (next.sessionId !== model.sessionId) return "ignored";
    if (next.version <= version) return "ignored";
    model = structuredClone(next);
    version = next.version;
    render();
    return "applied";
  }

  let domObserver;
  function dispose() {
    if (disposed) return;
    disposed = true;
    domObserver?.disconnect();
    document.removeEventListener("focusin", onToolbarFocusIn, true);
    document.removeEventListener("pointerdown", onPointerOutsideToolbar, true);
    for (const [node, type, handler] of listeners) node?.removeEventListener(type, handler);
    delete root.dataset.simulationToolbarReady;
  }

  domObserver = new MutationObserver(() => {
    if (!root.isConnected) dispose();
  });
  domObserver.observe(document.documentElement, { childList: true, subtree: true });

  syncKeyboardDomIds();
  render();
  root.dataset.simulationToolbarReady = "true";

  return { update, dispose };
}