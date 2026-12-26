import { mountWidgets } from "./widgets.js";

const FIELDS = new Set(["sessionId", "version", "analysis", "playback", "tick", "failedTick", "canBack", "speed"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SPEEDS = [1, 2, 4, 10];
const REASON = {
  empty: "Схема не загружена",
  pending: "Ожидание проверки схемы",
  invalid: "Ошибка анализа схемы",
  lost: "Требуется сброс симуляции",
};

function isNatural(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function validHeader(data) {
  return typeof data === "object" && data !== null && !Array.isArray(data)
    && typeof data.sessionId === "string" && UUID.test(data.sessionId) && isNatural(data.version);
}

function validBody(data) {
  const keys = Object.keys(data);
  if (keys.length !== FIELDS.size || !keys.every(key => FIELDS.has(key))) return false;
  if (!["ready", "empty", "pending", "invalid"].includes(data.analysis)) return false;
  if (typeof data.canBack !== "boolean" || !SPEEDS.includes(data.speed)) return false;

  const { playback, tick, failedTick } = data;
  switch (playback) {
    case "idle":
    case "lost":
      return tick === null && failedTick === null;
    case "paused":
    case "playing":
      return isNatural(tick) && failedTick === null;
    case "error":
      return isNatural(tick) && isNatural(failedTick) && failedTick === tick + 1;
    default:
      return false;
  }
}

function availability({ analysis, playback, canBack }) {
  const ready = analysis === "ready";
  const playable = ready && playback !== "error" && playback !== "lost";
  return {
    back: ready && (playback === "error" || (playback === "paused" && canBack)),
    play: playable,
    step: playable && playback !== "playing",
    speed: playable,
    reset: ready && playback !== "idle",
  };
}

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function showMessage(node, text) {
  setText(node, text);
  const hidden = text === "";
  if (node.hidden !== hidden) node.hidden = hidden;
}

export function mountSimulationToolbar(root, initial, onCommand) {
  if (!validHeader(initial) || !validBody(initial)) throw new TypeError("Некорректный снимок пульта");
  if (!root?.matches?.("[data-simulation-toolbar]")) {
    throw new TypeError("Некорректный корень пульта");
  }
  if (typeof onCommand !== "function") throw new TypeError("onCommand");

  mountWidgets(root);
  root.tabIndex = -1;
  const back = root.querySelector("[data-demo-back]");
  const play = root.querySelector("[data-demo-play]");
  const step = root.querySelector("[data-demo-step]");
  const reset = root.querySelector("[data-demo-reset]");
  const icon = play.querySelector("path");
  const status = root.querySelector('[role="status"]');
  const tick = root.querySelector("[data-demo-tick]");
  const reason = root.querySelector("[data-toolbar-reason]");
  const tickData = root.querySelector("[data-toolbar-tick-data]");
  const speed = root.querySelector("[data-select]");
  const speedButton = speed?.querySelector("button");
  const staticSpeed = root.querySelector("[data-speed-value]");
  const controls = { back, play, step, reset, speed };
  const buttons = [back, play, step, speedButton, reset].filter(Boolean);
  const events = new AbortController();
  const { signal } = events;

  // Все поля снимка скалярные. Изменения объекта у владельца не затрагивают пульт.
  let model = { ...initial };

  function renderControls() {
    const focused = document.activeElement;
    const enabled = availability(model);
    const playing = enabled.play && model.playback === "playing";
    const label = playing ? "Приостановить" : "Запустить";
    if (play.getAttribute("aria-pressed") !== String(playing)) {
      play.setAttribute("aria-pressed", String(playing));
      icon.setAttribute("d", playing ? "M8 5v14M16 5v14" : "m8 5 11 7-11 7Z");
    }
    if (play.getAttribute("aria-label") !== label) {
      play.setAttribute("aria-label", label);
      play.title = label;
    }
    setText(status, playing ? "Запущено · демонстрация" : "Приостановлено");

    for (const [name, control] of Object.entries(controls)) {
      const disabled = !enabled[name];
      if (control && control.disabled !== disabled) control.disabled = disabled;
    }
    if (buttons.includes(focused) && focused.disabled) {
      const first = buttons.find(button => !button.disabled);
      (first ?? root).focus();
    }
  }

  function render(previous) {
    const { analysis, playback, failedTick, speed: rate } = model;
    const stateChanged = analysis !== previous?.analysis || playback !== previous?.playback;
    const ready = analysis === "ready";
    const error = ready && playback === "error";
    if (stateChanged || model.tick !== previous?.tick) {
      const value = ready && model.tick !== null ? String(model.tick) : "—";
      setText(tick, error ? `${failedTick} ERR` : value);
      if (stateChanged || error) showMessage(tickData, error ? `Данные тика ${model.tick}` : "");
    }
    if (stateChanged) showMessage(reason, REASON[ready ? playback : analysis] ?? "");
    if (rate !== previous?.speed) {
      if (speed) {
        if (speed.value !== String(rate)) speed.value = String(rate);
        speedButton.setAttribute("aria-label", `Скорость ${rate}`);
      } else {
        setText(staticSpeed, String(rate));
      }
    }
    if (stateChanged || model.canBack !== previous?.canBack) renderControls();
  }

  function update(next) {
    if (signal.aborted) return "ignored";
    if (!validHeader(next)) return "resync";
    if (next.sessionId !== model.sessionId || next.version <= model.version) return "ignored";
    if (!validBody(next)) return "resync";

    const previous = model;
    model = { ...next };
    render(previous);
    return "applied";
  }

  async function send(control, value) {
    if (!availability(model)[control]) return;
    const type = control === "play" && model.playback === "playing" ? "pause" : control;
    try {
      await onCommand(type === "speed" ? { type, value } : { type });
    } catch {
      // Отказ сохраняет подтверждённый снимок. Только update меняет модель.
    }
  }

  function selectSpeed() {
    // Список уже применил выбор. Восстанавливаем подтверждённое значение до
    // вызова владельца, поскольку он может синхронно прислать новый снимок.
    const requested = Number(speed.dataset.value);
    speed.value = String(model.speed);
    if (requested !== model.speed && SPEEDS.includes(requested)) {
      send("speed", requested);
    }
  }

  for (const name of ["back", "play", "step", "reset"]) {
    controls[name].addEventListener("click", () => send(name), { signal });
  }
  speed?.addEventListener("change", selectSpeed, { signal });

  function dispose() {
    if (signal.aborted) return;
    events.abort();
    delete root.dataset.simulationToolbarReady;
  }

  render();
  root.dataset.simulationToolbarReady = "true";
  return { update, dispose };
}
