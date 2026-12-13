/** Ожидание облачной записи и сбой перед очисткой проекта. */

import { showAppConfirm } from "../ui/scripts/app-dialog.js";
import { showPageDialog } from "../ui/scripts/page-dialog.js";

const sessions = new WeakMap();

function waitSession(doc) {
  let entry = sessions.get(doc);
  if (entry) return entry;
  const dialog = doc.createElement("dialog");
  dialog.className = "fl-dialog fl-dialog--app";
  dialog.dataset.appDialog = "drive-clear-wait";
  dialog.setAttribute("aria-labelledby", "drive-clear-wait-title");
  dialog.setAttribute("aria-describedby", "drive-clear-wait-text");
  dialog.innerHTML = `
    <form class="fl-app-dialog-form" action="#">
      <div class="fl-panel__head">
        <h2 id="drive-clear-wait-title">Сохранение проекта</h2>
      </div>
      <div class="fl-panel__body">
        <p id="drive-clear-wait-text"></p>
      </div>
    </form>`;
  dialog.querySelector("form").addEventListener("submit", (event) => event.preventDefault());
  doc.body.append(dialog);
  entry = { dialog, text: dialog.querySelector("#drive-clear-wait-text") };
  sessions.set(doc, entry);
  return entry;
}

export function showClearSyncWait(doc, sync) {
  const ui = waitSession(doc);
  const fallback = "Сохраняем проект в Google Диск перед очисткой…";
  ui.text.textContent = fallback;
  const unsubscribe = sync?.subscribe?.((state) => {
    const detail = state?.cloudDetail?.trim();
    ui.text.textContent = detail || fallback;
  });
  showPageDialog(ui.dialog);
  return {
    close() {
      unsubscribe?.();
      if (ui.dialog.open) ui.dialog.close();
    },
  };
}

export function showClearWithoutSaveConfirm(doc, { message } = {}) {
  const reason = message?.trim() || "В Google Диск не записано.";
  return showAppConfirm(doc, {
    title: "Не удалось сохранить в Google Диск",
    message: `${reason} Очистить локальный проект без сохранения на Диск?`,
    confirmLabel: "Очистить без сохранения",
    danger: true,
  });
}