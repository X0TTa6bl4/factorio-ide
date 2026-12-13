/** Модалка расхождения локальной и облачной версии проекта. */

import { showPageDialog } from "../ui/scripts/page-dialog.js";

const sessions = new WeakMap();

function session(doc) {
  let entry = sessions.get(doc);
  if (entry) return entry;
  const dialog = doc.createElement("dialog");
  dialog.className = "fl-dialog fl-dialog--app";
  dialog.dataset.appDialog = "drive-conflict";
  dialog.setAttribute("aria-labelledby", "drive-conflict-title");
  dialog.setAttribute("aria-describedby", "drive-conflict-text");
  dialog.innerHTML = `
    <form class="fl-app-dialog-form" action="#">
      <div class="fl-panel__head">
        <h2 id="drive-conflict-title">Версии проекта разошлись</h2>
      </div>
      <div class="fl-panel__body">
        <p id="drive-conflict-text"></p>
      </div>
      <div class="fl-panel__foot fl-dialog__actions">
        <button class="fl-button" type="button" data-drive-conflict-dismiss>Оставить мою версию</button>
        <button class="fl-button" type="button" data-drive-conflict-open>Открыть облачную версию</button>
        <button class="fl-button fl-button--primary" type="button" data-drive-conflict-copy>Сохранить мою версию как копию</button>
      </div>
    </form>`;
  dialog.querySelector("form").addEventListener("submit", (event) => event.preventDefault());
  doc.body.append(dialog);
  entry = { dialog, text: dialog.querySelector("#drive-conflict-text") };
  sessions.set(doc, entry);
  return entry;
}

/**
 * @returns {Promise<"open-cloud"|"save-copy"|"dismiss">}
 */
export function showDriveConflictDialog(doc, { message } = {}) {
  const ui = session(doc);
  ui.text.textContent = message
    ?? "Файл на Google Диске изменился в другом месте. Можно открыть облачную версию, сохранить текущую как отдельный файл или оставить локальный текст без изменений.";
  ui.dialog.returnValue = "";
  return new Promise((resolve) => {
    const finish = (value) => {
      ui.dialog.removeEventListener("close", onClose);
      for (const button of buttons) button.removeEventListener("click", onClick);
      resolve(value);
    };
    const onClose = () => finish("dismiss");
    const onClick = (event) => {
      const target = event.currentTarget;
      if (target.matches("[data-drive-conflict-open]")) {
        ui.dialog.close("open");
        finish("open-cloud");
        return;
      }
      if (target.matches("[data-drive-conflict-copy]")) {
        ui.dialog.close("copy");
        finish("save-copy");
        return;
      }
      ui.dialog.close("dismiss");
      finish("dismiss");
    };
    const buttons = [...ui.dialog.querySelectorAll("button")];
    for (const button of buttons) button.addEventListener("click", onClick);
    ui.dialog.addEventListener("close", onClose);
    showPageDialog(ui.dialog);
    ui.dialog.querySelector("[data-drive-conflict-dismiss]")?.focus();
  });
}