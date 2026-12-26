// Демонстрация состояний UI. Не запускает пользовательский код и движок.
import { createWorkViews } from "./workbench-views.js";
import { mountSimulationToolbar } from "./simulation-toolbar.js";

const DEMO_SESSION = "00000000-0000-4000-8000-000000000001";

const STATIC_TOOLBAR_STATES = new Set(["pause-dash", "pause-0", "play-999", "tick-1000", "tick-long"]);

const GALLERY_SNAPSHOTS = {
  pending: {
    sessionId: DEMO_SESSION,
    version: 1,
    analysis: "pending",
    playback: "paused",
    tick: 0,
    failedTick: null,
    canBack: false,
    speed: 10,
  },
  error: {
    sessionId: DEMO_SESSION,
    version: 1,
    analysis: "ready",
    playback: "error",
    tick: 14,
    failedTick: 15,
    canBack: false,
    speed: 10,
  },
  lost: {
    sessionId: DEMO_SESSION,
    version: 1,
    analysis: "ready",
    playback: "lost",
    tick: null,
    failedTick: null,
    canBack: false,
    speed: 10,
  },
};

function demoInitial() {
  return {
    sessionId: DEMO_SESSION,
    version: 1,
    analysis: "ready",
    playback: "paused",
    tick: 0,
    failedTick: null,
    canBack: false,
    speed: 10,
  };
}

function applyDemoCommand(snapshot, command) {
  const next = { ...snapshot, version: snapshot.version + 1, failedTick: null };
  switch (command.type) {
    case "play":
      next.playback = "playing";
      break;
    case "pause":
      next.playback = "paused";
      break;
    case "step":
      next.playback = "paused";
      next.tick = (next.tick ?? 0) + 1;
      next.canBack = next.tick > 0;
      break;
    case "back":
      if (snapshot.playback === "error") {
        next.playback = "paused";
        next.tick = snapshot.tick;
        next.failedTick = null;
      } else if (snapshot.canBack && typeof snapshot.tick === "number" && snapshot.tick > 0) {
        next.tick = snapshot.tick - 1;
        next.canBack = next.tick > 0;
      }
      break;
    case "reset":
      return {
        sessionId: DEMO_SESSION,
        version: snapshot.version + 1,
        analysis: "ready",
        playback: "idle",
        tick: null,
        failedTick: null,
        canBack: false,
        speed: snapshot.speed,
      };
    case "speed":
      next.speed = command.value;
      break;
    default:
      return snapshot;
  }
  return next;
}

function mountToolbar(toolbar) {
  if (toolbar.dataset.simulationToolbarReady === "true") return;
  const state = toolbar.dataset.toolbarState;
  if (state && STATIC_TOOLBAR_STATES.has(state)) return;
  if (state && GALLERY_SNAPSHOTS[state]) {
    mountSimulationToolbar(toolbar, GALLERY_SNAPSHOTS[state], () => ({ ok: true }));
    return;
  }
  let snapshot = demoInitial();
  const api = mountSimulationToolbar(toolbar, snapshot, command => {
    snapshot = applyDemoCommand(snapshot, command);
    api.update(snapshot);
    return { ok: true };
  });
}

function errorLabel(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  const word = mod10 === 1 && mod100 !== 11
    ? "ошибка"
    : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
      ? "ошибки"
      : "ошибок";
  return `${count} ${word}`;
}

function mountDiagnosticMenus(root) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  root.querySelectorAll("[data-diagnostic]").forEach(host => {
    if (host.dataset.diagnosticReady) return;
    const trigger = host.querySelector(".fl-diagnostic__trigger");
    const panel = host.querySelector(".fl-diagnostic__panel");
    if (!trigger || !panel) return;
    host.dataset.diagnosticReady = "true";
    let closeTimer = 0;
    const setOpen = open => {
      window.clearTimeout(closeTimer);
      if (host.dataset.count === "0") open = false;
      trigger.setAttribute("aria-expanded", String(open));
      if (open) {
        panel.hidden = false;
        if (reduced.matches) {
          host.dataset.open = "true";
          return;
        }
        host.dataset.open = "false";
        window.requestAnimationFrame(() => { host.dataset.open = "true"; });
        return;
      }
      host.dataset.open = "false";
      if (reduced.matches) {
        panel.hidden = true;
        return;
      }
      const finish = event => {
        if (event.target !== panel) return;
        panel.hidden = host.dataset.open !== "true";
        panel.removeEventListener("transitionend", finish);
      };
      panel.addEventListener("transitionend", finish);
      closeTimer = window.setTimeout(() => {
        if (host.dataset.open !== "true") panel.hidden = true;
      }, 250);
    };
    if (trigger.getAttribute("aria-expanded") === "true") {
      host.dataset.open = "true";
      panel.hidden = false;
    } else {
      host.dataset.open = "false";
      panel.hidden = true;
    }
    trigger.addEventListener("click", () => setOpen(trigger.getAttribute("aria-expanded") !== "true"));
    host.addEventListener("keydown", event => {
      if (event.key !== "Escape" || trigger.getAttribute("aria-expanded") !== "true") return;
      event.preventDefault();
      setOpen(false);
      trigger.focus();
    });
    host.addEventListener("fl-diagnostic-toggle", event => setOpen(Boolean(event.detail?.open)));
  });
}

export function mountCompact(root = document) {
  mountDiagnosticMenus(root);
  root.querySelectorAll(
    "[data-compact-toolbar], [data-toolbar-state=pending], [data-toolbar-state=error], [data-toolbar-state=lost]",
  ).forEach(mountToolbar);
  root.querySelectorAll("[data-compact-workbench]").forEach(work => {
    if (work.dataset.compactReady) return;
    work.dataset.compactReady = "true";
    const area = work.querySelector("#compact-source, .fl-compact-editor textarea");
    const eventArea = work.querySelector("[data-event-source]");
    const gutter = work.querySelector(".fl-compact-editor .fl-editor__gutter");
    const status = work.querySelector("[data-compact-status]");
    const diagnostic = work.querySelector("[data-diagnostic-state='live']");
    const trigger = diagnostic.querySelector(".fl-diagnostic__trigger");
    const summary = diagnostic.querySelector("[data-diagnostic-summary]");
    const countNode = diagnostic.querySelector("[data-diagnostic-count]");
    const list = diagnostic.querySelector("[data-diagnostic-list]");
    const live = diagnostic.querySelector("[data-diagnostic-live]");
    const jump = work.querySelector("[data-demo-jump]");
    const format = work.querySelector("[data-demo-format]");
    const undo = work.querySelector("[data-demo-undo]");
    const redo = work.querySelector("[data-demo-redo]");
    const cases = [
      [],
      [{ text: "Строка 2: сеть red_1 не объявлена. Добавьте её в networks.", jump: true }],
      [
        { text: "Строка 2: сеть red_1 не объявлена. Добавьте её в networks.", jump: true },
        { text: "Строка 4: ожидается объект или null.", jump: true },
        { text: "Остановлено. Место в коде не указано.", jump: false },
      ],
    ];
    let demoCase = 0;
    const histories = new Map([
      ["code", { area, values: [area.value], index: 0 }],
      ["events", { area: eventArea, values: [eventArea.value], index: 0 }],
    ]);
    let views;
    const activeHistory = () => histories.get(views?.primary === "events" ? "events" : "code");
    const showCase = index => {
      demoCase = index;
      const items = cases[index];
      diagnostic.dataset.count = String(items.length);
      status.hidden = items.length > 0;
      trigger.hidden = items.length === 0;
      countNode.textContent = String(items.length);
      jump.hidden = !items.some(item => item.jump);
      list.replaceChildren();
      for (const item of items) {
        const row = document.createElement("p");
        row.textContent = item.text;
        list.append(row);
      }
      if (items.length === 0) {
        summary.textContent = "";
        trigger.removeAttribute("aria-label");
        live.textContent = "";
        diagnostic.dispatchEvent(new CustomEvent("fl-diagnostic-toggle", { detail: { open: false } }));
        return;
      }
      const headline = items.length === 1 ? items[0].text : errorLabel(items.length);
      summary.textContent = "";
      trigger.setAttribute("aria-label", items.length === 1 ? `${errorLabel(1)}. ${items[0].text}` : errorLabel(items.length));
      live.textContent = items.length === 1 ? `${errorLabel(1)}. ${headline}` : headline;
      diagnostic.dispatchEvent(new CustomEvent("fl-diagnostic-toggle", { detail: { open: true } }));
    };
    const refresh = () => {
      const history = activeHistory();
      gutter.textContent = area.value.split("\n").map((_, i) => String(i + 1).padStart(2, "0")).join("\n");
      gutter.scrollTop = area.scrollTop;
      gutter.scrollLeft = 0;
      undo.disabled = history.index === 0;
      redo.disabled = history.index === history.values.length - 1;
      format.disabled = views?.primary === "events";
    };
    views = createWorkViews(work, {
      stateTarget: work.querySelector(".fl-compact-stage"),
      onChange: refresh,
    });
    for (const [name, history] of histories) {
      history.area.addEventListener("input", () => {
        if (history.writing) return;
        history.values.splice(history.index + 1);
        history.values.push(history.area.value);
        history.index += 1;
        if (name === "code") {
          status.hidden = false;
          status.textContent = "Изменено · требуется проверка";
          showCase(0);
        }
        refresh();
      });
    }
    [[undo, -1], [redo, 1]].forEach(([button, delta]) => button.addEventListener("click", () => {
      const history = activeHistory();
      const next = history.index + delta;
      if (next < 0 || next >= history.values.length) return;
      history.index = next;
      history.writing = true;
      history.area.value = history.values[next];
      history.writing = false;
      if (history.area === area) {
        status.hidden = false;
        status.textContent = "Изменено · требуется проверка";
        showCase(0);
      }
      refresh();
    }));
    format.addEventListener("click", () => {
      if (format.disabled || views?.primary === "events") return;
      if (diagnostic.dataset.count === "0") {
        status.hidden = false;
        status.textContent = "Форматирование · образец";
        live.textContent = status.textContent;
      }
    });
    work.querySelector("[data-demo-error]").addEventListener("click", () => {
      showCase((demoCase + 1) % cases.length);
    });
    jump.addEventListener("click", () => {
      area.focus();
      const start = area.value.indexOf("red_1");
      area.setSelectionRange(Math.max(0, start), Math.max(0, start) + 5);
    });
    const eventStatus = work.querySelector("[data-event-status]");
    const stop = work.querySelector("[data-demo-stop]");
    work.querySelector("[data-demo-check]").addEventListener("click", () => { eventStatus.textContent = "Проверка · демонстрация без Worker"; stop.disabled = false; });
    stop.addEventListener("click", () => { eventStatus.textContent = "Проверка остановлена · демонстрация"; stop.disabled = true; });
    refresh();
  });
}
