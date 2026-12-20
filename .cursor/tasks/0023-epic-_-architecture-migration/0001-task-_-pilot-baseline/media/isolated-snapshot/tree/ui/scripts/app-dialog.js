/** Предупреждения и подтверждения приложения вместо системных alert/confirm. */

import { ensurePageDialog, showPageDialog } from "./page-dialog.js";

export const LEAVE_DRAFT_MESSAGE = "Не удалось сохранить черновик. Уйти и потерять несохранённый текст?";

const sessions = new WeakMap();

function dismissOpenMenu(doc) {
  const menu = doc.querySelector("[data-topbar-menu]");
  if (!menu?.open) return;
  menu.open = false;
  menu.dispatchEvent(new Event("toggle"));
}

function session(doc) {
  let entry = sessions.get(doc);
  if (entry) return entry;
  const alertDialog = doc.createElement("dialog");
  alertDialog.className = "fl-dialog fl-dialog--app";
  alertDialog.dataset.appDialog = "alert";
  alertDialog.setAttribute("aria-labelledby", "app-alert-title");
  alertDialog.setAttribute("aria-describedby", "app-alert-text");
  alertDialog.innerHTML = `
    <form class="fl-app-dialog-form" action="#">
      <div class="fl-panel__head">
        <h2 id="app-alert-title"></h2>
      </div>
      <div class="fl-panel__body">
        <p id="app-alert-text"></p>
      </div>
      <div class="fl-panel__foot fl-dialog__actions">
        <button class="fl-button fl-button--primary" id="app-alert-ok" type="button">Понятно</button>
      </div>
    </form>`;
  const confirmDialog = doc.createElement("dialog");
  confirmDialog.className = "fl-dialog fl-dialog--app";
  confirmDialog.dataset.appDialog = "confirm";
  confirmDialog.setAttribute("aria-labelledby", "app-confirm-title");
  confirmDialog.setAttribute("aria-describedby", "app-confirm-text");
  confirmDialog.innerHTML = `
    <form class="fl-app-dialog-form" action="#">
      <div class="fl-panel__head">
        <h2 id="app-confirm-title"></h2>
      </div>
      <div class="fl-panel__body">
        <p id="app-confirm-text"></p>
      </div>
      <div class="fl-panel__foot fl-dialog__actions">
        <button class="fl-button" id="app-confirm-cancel" type="button">Отмена</button>
        <button class="fl-button" id="app-confirm-ok" type="button">Продолжить</button>
      </div>
    </form>`;
  const alertOk = alertDialog.querySelector("#app-alert-ok");
  const confirmCancel = confirmDialog.querySelector("#app-confirm-cancel");
  const confirmOk = confirmDialog.querySelector("#app-confirm-ok");
  for (const form of [alertDialog.querySelector("form"), confirmDialog.querySelector("form")]) {
    form.addEventListener("submit", (event) => event.preventDefault());
  }
  alertOk.addEventListener("click", () => alertDialog.close("ok"));
  confirmCancel.addEventListener("click", () => confirmDialog.close("cancel"));
  confirmOk.addEventListener("click", () => confirmDialog.close("ok"));
  for (const dialog of [alertDialog, confirmDialog]) {
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      if (dialog.open) dialog.close(dialog === confirmDialog ? "cancel" : "ok");
    });
  }
  doc.body.append(alertDialog, confirmDialog);
  ensurePageDialog(alertDialog);
  ensurePageDialog(confirmDialog);
  entry = {
    alertDialog,
    alertTitle: alertDialog.querySelector("#app-alert-title"),
    alertText: alertDialog.querySelector("#app-alert-text"),
    alertOk,
    confirmDialog,
    confirmTitle: confirmDialog.querySelector("#app-confirm-title"),
    confirmText: confirmDialog.querySelector("#app-confirm-text"),
    confirmCancel,
    confirmOk,
  };
  sessions.set(doc, entry);
  return entry;
}

function waitClose(dialog) {
  return new Promise((resolve) => {
    const finish = () => {
      dialog.removeEventListener("close", finish);
      resolve(dialog.returnValue === "ok");
    };
    dialog.addEventListener("close", finish);
  });
}

export function showAppAlert(doc, { title = "Сообщение", message = "", okLabel = "Понятно" } = {}) {
  dismissOpenMenu(doc);
  const ui = session(doc);
  ui.alertTitle.textContent = title;
  ui.alertText.textContent = message;
  ui.alertOk.textContent = okLabel;
  ui.alertDialog.returnValue = "";
  const result = waitClose(ui.alertDialog);
  showPageDialog(ui.alertDialog);
  ui.alertOk.focus();
  return result.then(() => undefined);
}

export function showAppConfirm(
  doc,
  {
    title = "Подтвердите действие",
    message = "",
    confirmLabel = "Продолжить",
    cancelLabel = "Отмена",
    danger = false,
  } = {},
) {
  dismissOpenMenu(doc);
  const ui = session(doc);
  ui.confirmTitle.textContent = title;
  ui.confirmText.textContent = message;
  ui.confirmCancel.textContent = cancelLabel;
  ui.confirmOk.textContent = confirmLabel;
  ui.confirmOk.classList.toggle("fl-button--danger", danger);
  ui.confirmOk.classList.toggle("fl-button--primary", !danger);
  ui.confirmDialog.returnValue = "";
  const result = waitClose(ui.confirmDialog);
  showPageDialog(ui.confirmDialog);
  ui.confirmCancel.focus();
  return result;
}