/** Выбор при открытии файла Google Диска без права перезаписи. */

import { showPageDialog } from "../ui/scripts/page-dialog.js";

const sessions = new WeakMap();

function session(doc) {
  let entry = sessions.get(doc);
  if (entry) return entry;
  const dialog = doc.createElement("dialog");
  dialog.className = "fl-dialog fl-dialog--app";
  dialog.dataset.appDialog = "drive-readonly-open";
  dialog.setAttribute("aria-labelledby", "drive-readonly-open-title");
  dialog.setAttribute("aria-describedby", "drive-readonly-open-text");
  dialog.innerHTML = `
    <form class="fl-app-dialog-form" action="#">
      <div class="fl-panel__head">
        <h2 id="drive-readonly-open-title">Файл только для чтения</h2>
      </div>
      <div class="fl-panel__body">
        <p id="drive-readonly-open-text"></p>
      </div>
      <div class="fl-panel__foot fl-dialog__actions">
        <button class="fl-button" type="button" data-drive-readonly-cancel>Отмена</button>
        <button class="fl-button" type="button" data-drive-readonly-local>Открыть без синхронизации</button>
        <button class="fl-button fl-button--primary" type="button" data-drive-readonly-copy>Сохранить копию на Диск</button>
      </div>
    </form>`;
  dialog.querySelector("form").addEventListener("submit", (event) => event.preventDefault());
  doc.body.append(dialog);
  entry = { dialog, text: dialog.querySelector("#drive-readonly-open-text") };
  sessions.set(doc, entry);
  return entry;
}

/**
 * @returns {Promise<"local"|"save-copy"|"cancel">}
 */
export function showDriveReadonlyOpenDialog(doc, { fileName, message } = {}) {
  const ui = session(doc);
  const name = fileName ? `«${fileName}»` : "этот файл";
  ui.text.textContent = message
    ?? `${name} можно прочитать, но приложение не может обновлять исходник на Google Диске. Откройте проект только локально или сохраните свою копию в выбранную папку.`;
  ui.dialog.returnValue = "";
  return new Promise((resolve) => {
    const finish = (value) => {
      ui.dialog.removeEventListener("close", onClose);
      for (const button of buttons) button.removeEventListener("click", onClick);
      resolve(value);
    };
    const onClose = () => finish("cancel");
    const onClick = (event) => {
      const target = event.currentTarget;
      if (target.matches("[data-drive-readonly-copy]")) {
        ui.dialog.close("copy");
        finish("save-copy");
        return;
      }
      if (target.matches("[data-drive-readonly-local]")) {
        ui.dialog.close("local");
        finish("local");
        return;
      }
      ui.dialog.close("cancel");
      finish("cancel");
    };
    const buttons = [...ui.dialog.querySelectorAll("button")];
    for (const button of buttons) button.addEventListener("click", onClick);
    ui.dialog.addEventListener("close", onClose);
    showPageDialog(ui.dialog);
    ui.dialog.querySelector("[data-drive-readonly-cancel]")?.focus();
  });
}