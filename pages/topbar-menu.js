/** Меню шапки: руководство, резервная копия и замена рабочего черновика. */

import { CONFIGURATION_EXAMPLE } from "../src/config-editor.js";
import {
  DRAFT_NOTICE,
  LEGACY_DRAFT_KEY,
  createDraftSession,
  decodeDraftFile,
  encodeDraftFile,
  sameSnapshot,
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
export const IMPORT_CONFIRM = "Заменить текущий черновик текстом из файла? Текущая работа будет потеряна.";
export const IMPORT_APPLIED = "Черновик заменён текстом из файла. Код не запускался.";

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

function ensureFileActions(menu) {
  const items = menu.querySelector(".fl-menu__items");
  const clear = menu.querySelector("[data-clear-project]");
  if (!items || !clear || menu.querySelector("[data-draft-export]")) return;
  const download = document.createElement("button");
  download.type = "button";
  download.dataset.draftExport = "true";
  download.textContent = "Сохранить";
  const upload = document.createElement("button");
  upload.type = "button";
  upload.dataset.draftImport = "true";
  upload.textContent = "Загрузить";
  clear.before(download, upload);
  const file = document.createElement("input");
  file.type = "file";
  file.accept = "application/json,.json";
  file.hidden = true;
  file.dataset.draftFile = "true";
  menu.append(file);
}

export function mountTopbarMenu(options = {}) {
  const menu = document.querySelector("[data-topbar-menu]");
  if (!menu || menu.dataset.clearBound === "app") return;
  menu.dataset.clearBound = "app";
  mountDetailsMenu(menu);
  if (!menu.querySelector("[data-clear-project]")) return;
  ensureFileActions(menu);
  const session = options.session ?? browserSession();

  function snapshot() {
    if (options.snapshot) return options.snapshot();
    const loaded = session.load();
    if (loaded.status === "ok") return { scheme: loaded.scheme, scenario: loaded.scenario };
    if (loaded.status === "empty") return initialSnapshot();
    notify(options, loaded.notice);
    return null;
  }

  menu.querySelector("[data-draft-export]")?.addEventListener("click", () => {
    const current = snapshot();
    closeMenu(menu);
    if (!current) return;
    downloadSnapshot(current);
  });

  const file = menu.querySelector("[data-draft-file]");
  menu.querySelector("[data-draft-import]")?.addEventListener("click", () => {
    closeMenu(menu);
    file?.click();
  });
  file?.addEventListener("change", async () => {
    const picked = file.files?.[0];
    file.value = "";
    if (!picked) return;
    let text = "";
    try {
      text = await picked.text();
    } catch {
      await notify(options, DRAFT_NOTICE.invalid, "Ошибка импорта");
      return;
    }
    const decoded = decodeDraftFile(text);
    if (!decoded.ok) {
      await notify(
        options,
        decoded.message || DRAFT_NOTICE[decoded.code] || DRAFT_NOTICE.invalid,
        "Ошибка импорта",
      );
      return;
    }
    const needsReplaceConfirm = () => {
      const current = snapshot();
      return !current || !sameSnapshot(current, decoded.snapshot);
    };
    if (needsReplaceConfirm()) {
      const stamp = snapshot();
      const confirmed = options.confirm
        ? await options.confirm(IMPORT_CONFIRM)
        : await showAppConfirm(document, {
          title: "Заменить черновик",
          message: IMPORT_CONFIRM,
          confirmLabel: "Заменить",
          danger: true,
        });
      if (!confirmed) return;
      const now = snapshot();
      if (stamp && now && !sameSnapshot(stamp, now)) return;
      if (stamp === null && now !== null) return;
      if (stamp !== null && now === null) return;
    }
    if (options.replace) {
      options.replace(decoded.snapshot);
      return;
    }
    const written = session.writeNow(decoded.snapshot);
    if (!written.ok) {
      await notify(options, DRAFT_NOTICE[written.code] ?? WRITE_FAILURE, "Не удалось записать");
      return;
    }
    await notify(options, IMPORT_APPLIED, "Черновик загружен");
  });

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
