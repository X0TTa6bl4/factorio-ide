/** Меню шапки: руководство, резервная копия и замена рабочего черновика. */

import { CONFIGURATION_EXAMPLE } from "../src/config-editor.js";
import {
  DRAFT_NOTICE,
  LEGACY_DRAFT_KEY,
  createDraftSession,
  encodeDraftFile,
} from "../src/draft-store.js";
import { browserDraftAccess } from "./browser-storage.js";
import { pristineScenario } from "./event/defaults.js";
import { showAppAlert, showAppConfirm } from "../ui/scripts/app-dialog.js";
import { mountDetailsMenu } from "../ui/scripts/details-menu.js";
import { forgetDocsPlaceOnReload, holdDocsScroll } from "./docs/place.js";
import "./display-settings.js";
import "./cloud-settings.js";

export const CLEAR_MESSAGE = "Очистить рабочий черновик? Правки схемы и сценария будут удалены из этого браузера для текущего адреса сайта. Сохранённые схемы не удаляются.";
export const WRITE_FAILURE = "Не удалось записать черновик. Проект не очищен.";

export function browserSession(slot = "workbench") {
  return createDraftSession({
    ...browserDraftAccess(window),
    pathname: window.location.pathname,
    slot,
    pristineScenario,
    schedule(fn, delay) {
      return setTimeout(fn, delay);
    },
    cancel(id) {
      clearTimeout(id);
    },
  });
}

function initialSnapshot() {
  return { scheme: CONFIGURATION_EXAMPLE, scenario: pristineScenario() };
}

function scenarioChanged(scenario) {
  const pristine = pristineScenario();
  if (!scenario) return false;
  return scenario.source !== pristine.source
    || scenario.everyTick !== pristine.everyTick
    || scenario.inputChanged !== pristine.inputChanged
    || scenario.stateText !== pristine.stateText
    || scenario.timeoutMs !== pristine.timeoutMs;
}

function readChanged(session) {
  try {
    const raw = localStorage.getItem(session.key);
    if (raw) {
      const live = JSON.parse(raw);
      if (live.scheme !== CONFIGURATION_EXAMPLE) return true;
      if (scenarioChanged(live.scenario)) return true;
    }
  } catch {
    return true;
  }
  let loaded;
  try {
    loaded = session.load();
  } catch {
    return true;
  }
  if (loaded.status === "empty") return false;
  if (loaded.status !== "ok") return true;
  if (loaded.scheme !== CONFIGURATION_EXAMPLE) return true;
  return scenarioChanged(loaded.scenario);
}

function closeMenu(menu) {
  menu.open = false;
  menu.querySelector("summary")?.focus();
}

async function notify(options, text, title = "Сообщение") {
  if (!text) return;
  if (options.notify) {
    await options.notify(text, title);
    return;
  }
  await showAppAlert(document, { title, message: text });
}

function downloadSnapshot(snapshot) {
  const blob = new Blob([encodeDraftFile(snapshot)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "f-logic-draft.json";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function ensureProjectsAction(menu, options) {
  const items = menu.querySelector(".fl-menu__items");
  const clear = menu.querySelector("[data-clear-project]");
  if (!items || !clear || menu.querySelector("[data-open-projects]")) return;
  const projects = document.createElement("button");
  projects.type = "button";
  projects.dataset.openProjects = "true";
  projects.textContent = "Проекты";
  const anchor = items.querySelector("a[href]") ?? clear;
  anchor.after(projects);
  projects.addEventListener("click", () => {
    closeMenu(menu);
    options.openProjects?.();
  });
}

export function mountTopbarMenu(options = {}) {
  const menu = document.querySelector("[data-topbar-menu]");
  if (!menu || menu.dataset.clearBound === "app") return;
  menu.dataset.clearBound = "app";
  mountDetailsMenu(menu);
  if (!menu.querySelector("[data-clear-project]")) return;
  ensureProjectsAction(menu, options);
  const session = options.session ?? browserSession();

  function snapshot() {
    if (options.snapshot) return options.snapshot();
    const loaded = session.load();
    if (loaded.status === "ok") return { scheme: loaded.scheme, scenario: loaded.scenario };
    if (loaded.status === "empty") return initialSnapshot();
    notify(options, loaded.notice);
    return null;
  }

  menu.querySelector("[data-clear-project]")?.addEventListener("click", async () => {
    closeMenu(menu);
    if (options.onClearProject) {
      await options.onClearProject();
      return;
    }
    const dirtyNow = () => (options.changed ? options.changed() : readChanged(session));
    const dirty = dirtyNow();
    if (dirty) {
      const confirmed = options.confirm
        ? await options.confirm(CLEAR_MESSAGE)
        : await showAppConfirm(document, {
          title: "Очистить черновик",
          message: CLEAR_MESSAGE,
          confirmLabel: "Очистить",
          danger: true,
        });
      if (!confirmed) return;
    }
    const ok = options.clear ? options.clear() : session.clear(initialSnapshot()).ok === true;
    if (!ok) {
      await notify(options, WRITE_FAILURE, "Не удалось записать");
      return;
    }
    try {
      window.sessionStorage?.removeItem(LEGACY_DRAFT_KEY);
    } catch {
      /* запись localStorage уже обновлена */
    }
    options.apply?.();
  });
}

export function downloadDraftFile(snapshot) {
  if (snapshot) downloadSnapshot(snapshot);
}

holdDocsScroll();
forgetDocsPlaceOnReload();

const topbarMenu = document.querySelector("[data-topbar-menu]");
if (topbarMenu && !topbarMenu.hasAttribute("data-topbar-owner")) mountTopbarMenu();
