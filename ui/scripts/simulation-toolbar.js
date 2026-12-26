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

function paintSignature(model) {
  return `${model.analysis}|${model.playback}|${model.tick}|${model.failedTick}|${model.canBack}|${model.speed}`;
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
  const speedControl = () => speedSelect?.querySelector(".fl-selectbox__control");
  const playIcon = play?.querySelector("path");

  let reasonNode = root.querySelector("[data-toolbar-reason]");
  if (!reasonNode) {
    reasonNode = document.createElement("span");
    reasonNode.className = "fl-compact-toolbar__reason";
    reasonNode.setAttribute("data-toolbar-reason", "");
    reasonNode.hidden = true;
    root.append(reasonNode);
  }
  let tickData = root.querySelector("[data-toolbar-tick-data]");
  if (!tickData) {
    tickData = document.createElement("span");
    tickData.className = "fl-compact-toolbar__tick-data";
    tickData.setAttribute("data-toolbar-tick-data", "");
    tickData.hidden = true;
    tick?.insertAdjacentElement("afterend", tickData);
  }
  const tickValue = tick?.querySelector("[data-tick-value]") ?? tick;

  if (!root.hasAttribute("tabindex")) root.setAttribute("tabindex", "-1");

  const actionButtons = () => [back, play, step, speedControl(), reset].filter(Boolean);

  const view = {
    tick: null,
    reason: null,
    tickDataText: null,
    speed: null,
    staticSpeed: null,
    playState: null,
    runStatus: null,
    paintSig: null,
    availabilityKey: null,
  };

  function syncSpeedDisplay() {
    if (speedSelect) {
      if (speedSelect.value !== String(model.speed)) speedSelect.value = String(model.speed);
      const button = speedControl();
      const label = `Скорость ${model.speed}`;
      if (button && button.getAttribute("aria-label") !== label) button.setAttribute("aria-label", label);
      view.speed = model.speed;
      return;
    }
    const speedStatic = root.querySelector(".fl-compact-speed");
    if (!speedStatic) return;
    const text = String(model.speed);
    if (view.staticSpeed === text) return;
    const label = speedStatic.querySelector(".fl-sr");
    speedStatic.replaceChildren(label ?? document.createComment(""), document.createTextNode(text));
    if (label) speedStatic.prepend(label);
    view.staticSpeed = text;
  }

  function setDisabled(button, disabled) {
    if (!button) return;
    if (button.disabled === disabled) return;
    button.disabled = disabled;
    if (speedControl() === button) speedSelect.disabled = disabled;
  }

  function paintPlay() {
    const playing = analysisReady(model) && model.playback === "playing";
    const label = playing ? "Приостановить" : "Запустить";
    const pressed = String(playing);
    if (play.getAttribute("aria-pressed") !== pressed) play.setAttribute("aria-pressed", pressed);
    if (play.getAttribute("aria-label") !== label) {
      play.setAttribute("aria-label", label);
      play.title = label;
    }
    const path = playing ? PAUSE_PATH : PLAY_PATH;
    if (playIcon && playIcon.getAttribute("d") !== path) playIcon.setAttribute("d", path);
    const status = playing ? "Запущено · демонстрация" : "Приостановлено";
    if (runStatus && runStatus.textContent !== status) runStatus.textContent = status;
    view.runStatus = status;
  }

  function paint() {
    const ready = analysisReady(model);
    const nextTick = tickLabel(model);
    if (view.tick !== nextTick) {
      tickValue.textContent = nextTick;
      view.tick = nextTick;
    }
    const reason = ready ? (model.playback === "lost" ? REASON.lost : "") : REASON[model.analysis];
    if (reason) {
      if (reasonNode.textContent !== reason) reasonNode.textContent = reason;
      if (reasonNode.hidden) reasonNode.hidden = false;
    } else if (reasonNode.textContent !== "" || !reasonNode.hidden) {
      reasonNode.textContent = "";
      reasonNode.hidden = true;
    }
    view.reason = reason;
    const showTickData = model.playback === "error" && ready;
    const tickDataText = showTickData ? `Данные тика ${model.tick}` : "";
    if (showTickData) {
      if (tickData.textContent !== tickDataText) tickData.textContent = tickDataText;
      if (tickData.hidden) tickData.hidden = false;
    } else if (tickData.textContent !== "" || !tickData.hidden) {
      tickData.textContent = "";
      tickData.hidden = true;
    }
    view.tickDataText = tickDataText;
    if (view.speed !== model.speed) syncSpeedDisplay();
    const playState = `${ready}|${model.playback}`;
    if (view.playState !== playState) {
      paintPlay();
      view.playState = playState;
    }
  }

  function availabilityKeyFor(m) {
    return `${m.analysis}|${m.playback}|${m.canBack}`;
  }

  function applyAvailability() {
    const ready = analysisReady(model);
    setDisabled(back, !ready || !commandAllowed(model, "back"));
    setDisabled(play, !ready || (!commandAllowed(model, "play") && !commandAllowed(model, "pause")));
    setDisabled(step, !ready || !commandAllowed(model, "step"));
    setDisabled(reset, !ready || !commandAllowed(model, "reset"));
    setDisabled(speedControl(), !ready || !commandAllowed(model, "speed"));
  }

  function focusIsExternal(element) {
    if (!element || element === document.body || element === document.documentElement) return true;
    return !root.contains(element);
  }

  function focusAfterUpdate(focusBefore) {
    if (focusIsExternal(focusBefore)) return;

    if (!analysisReady(model)) {
      if (root.contains(focusBefore)) root.focus();
      return;
    }

    if (focusBefore !== root && actionButtons().includes(focusBefore)) {
      if (!focusBefore.disabled) return;
      const first = actionButtons().find((btn) => !btn.disabled);
      if (first) first.focus();
      else root.focus();
    }
  }

  function renderFrom(focusBefore) {
    const nextSig = paintSignature(model);
    const nextAvail = availabilityKeyFor(model);
    const paintChanged = view.paintSig !== nextSig;
    const availChanged = view.availabilityKey !== nextAvail;

    if (paintChanged) {
      paint();
      view.paintSig = nextSig;
    }
    if (availChanged) {
      applyAvailability();
      view.availabilityKey = nextAvail;
    }
    if (paintChanged || availChanged) focusAfterUpdate(focusBefore);
  }

  async function dispatch(type, extra) {
    if (disposed) return;
    const command = extra ? { type, ...extra } : { type };
    if (!commandAllowed(model, type)) return;
    try {
      await onCommand(command);
    } catch {
      return;
    }
  }

  const onPlay = () => {
    if (model.playback === "playing") dispatch("pause");
    else dispatch("play");
  };

  const onSpeedChange = () => {
    const requested = Number(speedHidden.value);
    if (!SPEEDS.has(requested)) {
      syncSpeedDisplay();
      return;
    }
    if (requested === model.speed) {
      syncSpeedDisplay();
      return;
    }
    const shown = speedSelect?.querySelector(".fl-selectbox__value")?.textContent?.trim();
    if (shown !== String(requested)) {
      syncSpeedDisplay();
      return;
    }
    syncSpeedDisplay();
    void dispatch("speed", { value: requested });
  };

  const listeners = [
    [play, "click", onPlay],
    [step, "click", () => dispatch("step")],
    [back, "click", () => dispatch("back")],
    [reset, "click", () => dispatch("reset")],
    [speedHidden, "change", onSpeedChange],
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
    const focusBefore = document.activeElement;
    model = structuredClone(next);
    version = next.version;
    renderFrom(focusBefore);
    return "applied";
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const [node, type, handler] of listeners) node?.removeEventListener(type, handler);
    delete root.dataset.simulationToolbarReady;
  }

  renderFrom(document.activeElement);
  root.dataset.simulationToolbarReady = "true";

  return { update, dispose };
}