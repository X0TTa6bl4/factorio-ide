/** Окно «Проекты»: черновик, список Drive, создание и импорт. */

import { bindingConfigured } from "../src/drive-binding.js";
import { saveDraftAsCloudFile, DRIVE_DRAFT_SAVE_NOTICE } from "../src/drive-draft-save.js";
import {
  createProjectFile,
  listChildFileNames,
  trashDriveFile,
  updateProjectFile,
} from "../src/drive-files-api.js";
import { createDriveProjectOpen, DRIVE_OPEN_NOTICE } from "../src/drive-project-open.js";
import { decodeDraftFile, sameSnapshot } from "../src/draft-store.js";
import {
  createProjectId,
  decodeWorkbenchProject,
  encodeWorkbenchProject,
  identityFromDraft,
  projectFileBaseName,
  readProjectName,
  suggestProjectFileName,
} from "../src/project-identity.js";
import {
  encodeProjectDownload,
  projectDownloadFileName,
  triggerBrowserDownload,
} from "../src/project-json-export.js";
import { showDriveReadonlyOpenDialog } from "./drive-readonly-open-dialog.js";
import { resolveDriveServices } from "./cloud-settings.js";
import { ensurePageDialog, showPageDialog } from "../ui/scripts/page-dialog.js";
import { showAppAlert, showAppConfirm } from "../ui/scripts/app-dialog.js";

const REPLACE_CONFIRM = "Заменить текущий проект? Несохранённые правки будут потеряны, если их не сохранить.";
const DRAFT_LABEL = "Текущий черновик";

function promptName(doc, { title, label, value, confirmLabel }) {
  const dialog = doc.createElement("dialog");
  dialog.className = "fl-dialog fl-dialog--name";
  dialog.innerHTML = `
    <form class="fl-app-dialog-form" method="dialog">
      <div class="fl-panel__head"><h2>${title}</h2></div>
      <div class="fl-panel__body fl-stack">
        <label class="fl-field fl-stack"><span class="fl-field__label">${label}</span>
          <input class="fl-field__control" name="name" maxlength="120" required autocomplete="off" /></label>
        <p class="fl-error" data-name-error hidden></p>
      </div>
      <div class="fl-panel__foot fl-dialog__actions">
        <button class="fl-button" type="button" data-cancel>Отмена</button>
        <button class="fl-button fl-button--primary" type="submit">${confirmLabel}</button>
      </div>
    </form>`;
  const form = dialog.querySelector("form");
  const input = form.querySelector("input[name='name']");
  const err = form.querySelector("[data-name-error]");
  input.value = value ?? "";
  doc.body.append(dialog);
  ensurePageDialog(dialog);
  form.addEventListener("submit", (event) => event.preventDefault());
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (dialog.open) dialog.close();
      dialog.remove();
      resolve(result);
    };
    dialog.addEventListener("close", () => finish(null), { once: true });
    dialog.querySelector("[data-cancel]")?.addEventListener("click", () => finish(null));
    form.addEventListener("submit", () => {
      try {
        const name = readProjectName(input.value.trim());
        err.hidden = true;
        finish(name);
      } catch (error) {
        err.hidden = false;
        err.textContent = error.message ?? DRIVE_DRAFT_SAVE_NOTICE.name;
      }
    });
    showPageDialog(dialog);
    input.focus();
    input.select();
  });
}

function promptDelete(doc, fileName) {
  return showAppConfirm(doc, {
    title: "Удалить проект",
    message: `Отправить «${fileName}» в корзину Google Диска?`,
    confirmLabel: "Удалить",
    danger: true,
  });
}

function rowMenu(doc, actions) {
  return new Promise((resolve) => {
    const dialog = doc.createElement("dialog");
    dialog.className = "fl-dialog fl-dialog--app";
    const list = doc.createElement("div");
    list.className = "fl-stack";
    for (const item of actions) {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "fl-button fl-button--quiet";
      button.textContent = item.label;
      button.dataset.action = item.id;
      if (item.danger) button.classList.add("fl-button--danger");
      list.append(button);
    }
    const foot = doc.createElement("div");
    foot.className = "fl-panel__foot";
    const cancel = doc.createElement("button");
    cancel.type = "button";
    cancel.className = "fl-button";
    cancel.textContent = "Отмена";
    foot.append(cancel);
    dialog.append(list, foot);
    doc.body.append(dialog);
    const close = (value) => {
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    list.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;
      close(button.dataset.action);
    });
    cancel.addEventListener("click", () => close(null));
    ensurePageDialog(dialog);
    showPageDialog(dialog);
  });
}

export function createDriveProjectsDialog(doc, options) {
  const { connection, bindingSession } = options;
  const handlers = () => options.getHandlers?.() ?? doc.flDriveProjects;

  const dialog = doc.createElement("dialog");
  dialog.className = "fl-dialog fl-dialog--page fl-drive-projects";
  dialog.dataset.driveProjects = "true";
  dialog.setAttribute("aria-labelledby", "drive-projects-title");
  dialog.innerHTML = `
    <form class="fl-app-dialog-form" method="dialog">
      <div class="fl-panel__head">
        <h2 id="drive-projects-title">Проекты</h2>
        <button class="fl-button fl-button--icon" type="button" data-drive-projects-close aria-label="Закрыть">×</button>
      </div>
      <div class="fl-panel__body fl-stack">
        <div class="fl-panel__foot">
          <button class="fl-button fl-button--primary" type="button" data-drive-project-create>Создать проект</button>
          <button class="fl-button" type="button" data-drive-project-import>Импортировать JSON</button>
        </div>
        <p class="fl-error" data-drive-projects-notice hidden role="status"></p>
        <section class="fl-stack" data-drive-draft-section>
          <h3 class="fl-settings__heading">${DRAFT_LABEL}</h3>
          <p data-drive-draft-title class="fl-field__hint"></p>
          <div class="fl-panel__foot" data-drive-draft-actions></div>
        </section>
        <section class="fl-stack" data-drive-list-section hidden>
          <h3 class="fl-settings__heading">Google Диск</h3>
          <p class="fl-field__hint" data-drive-list-hint>Проекты из выбранной папки.</p>
          <p class="fl-field__hint" data-drive-list-status hidden role="status"></p>
          <div class="fl-stack" data-drive-list role="list"></div>
          <div class="fl-panel__foot">
            <button class="fl-button" type="button" data-drive-list-refresh>Обновить список</button>
          </div>
        </section>
      </div>
    </form>`;
  dialog.querySelector("form")?.addEventListener("submit", (event) => event.preventDefault());
  doc.body.append(dialog);
  ensurePageDialog(dialog);

  const notice = dialog.querySelector("[data-drive-projects-notice]");
  const draftTitle = dialog.querySelector("[data-drive-draft-title]");
  const draftActions = dialog.querySelector("[data-drive-draft-actions]");
  const listSection = dialog.querySelector("[data-drive-list-section]");
  const listStatus = dialog.querySelector("[data-drive-list-status]");
  const listEl = dialog.querySelector("[data-drive-list]");

  const opener = createDriveProjectOpen({ connection, bindingSession, fetch: (url, init) => doc.defaultView.fetch(url, init) });
  const importInput = doc.createElement("input");
  importInput.type = "file";
  importInput.accept = "application/json,.json";
  importInput.hidden = true;
  dialog.append(importInput);

  let listBusy = false;
  let actionBusy = false;
  let entries = [];
  let createInFlight = "";

  function setNotice(text) {
    notice.hidden = !text;
    notice.textContent = text || "";
  }

  function setListStatus(text) {
    listStatus.hidden = !text;
    listStatus.textContent = text || "";
  }

  function closeDialog() {
    if (dialog.open) dialog.close();
  }

  function openDialog(openerEl) {
    paintDraft();
    paintDriveVisibility(connection.snapshot());
    setNotice("");
    if (openerEl) dialog.dataset.openerRef = "true";
    showPageDialog(dialog);
    if (bindingConfigured(connection.snapshot().binding)) void refreshList();
  }

  function paintDriveVisibility(state) {
    const show = bindingConfigured(state?.binding);
    listSection.hidden = !show;
    if (!show) {
      listEl.replaceChildren();
      setListStatus("");
      opener.cancelAll();
    }
  }

  function paintDraft() {
    const h = handlers();
    const identity = h?.identity?.() ?? { name: DRAFT_LABEL };
    draftTitle.textContent = identity.name || DRAFT_LABEL;
    draftActions.replaceChildren();
    const unbound = !identity.driveFileId || !identity.syncEnabled;
    if (unbound && bindingConfigured(connection.snapshot().binding)) {
      const saveDrive = doc.createElement("button");
      saveDrive.type = "button";
      saveDrive.className = "fl-button";
      saveDrive.textContent = "Сохранить на Диск";
      saveDrive.dataset.draftSaveDrive = "true";
      saveDrive.addEventListener("click", () => void saveDraftToDrive());
      draftActions.append(saveDrive);
    }
    const download = doc.createElement("button");
    download.type = "button";
    download.className = "fl-button";
    download.textContent = "Скачать JSON";
    download.addEventListener("click", () => {
      const snap = h?.snapshot?.();
      if (!snap) return;
      const id = h.identity?.() ?? null;
      const text = encodeProjectDownload(id, snap, { draftOnly: unbound });
      triggerBrowserDownload(doc, projectDownloadFileName(id?.name ?? "project"), text);
    });
    draftActions.append(download);
  }

  async function ensureCanReplace() {
    const h = handlers();
    if (!h) return false;
    if (doc.flDriveProjectSync?.isConflictDeferred?.()) {
      setNotice("Сначала разрешите конфликт версий текущего проекта.");
      return false;
    }
    if (!h.isDirty?.()) return true;
    const stamp = h.snapshot?.();
    const identity = h.identity?.();
    const unbound = !identity?.driveFileId || !identity?.syncEnabled;
    if (unbound) {
      const saveFirst = bindingConfigured(connection.snapshot().binding)
        ? await rowMenu(doc, [
          { id: "drive", label: "Сохранить на Диск" },
          { id: "download", label: "Скачать JSON" },
          { id: "discard", label: "Заменить без сохранения", danger: true },
        ])
        : await rowMenu(doc, [
          { id: "download", label: "Скачать JSON" },
          { id: "discard", label: "Заменить без сохранения", danger: true },
        ]);
      if (!saveFirst) return false;
      if (saveFirst === "drive") {
        return saveDraftToDrive({ silent: true });
      }
      if (saveFirst === "download") {
        const text = encodeProjectDownload(identity, stamp, { draftOnly: true });
        triggerBrowserDownload(doc, projectDownloadFileName(identity.name), text);
      }
      if (saveFirst === "discard") return true;
    }
    const confirmed = await showAppConfirm(doc, {
      title: "Заменить проект",
      message: REPLACE_CONFIRM,
      confirmLabel: "Заменить",
      danger: true,
    });
    if (!confirmed) return false;
    const now = h.snapshot?.();
    if (stamp && now && !sameSnapshot(stamp, now)) return false;
    return true;
  }

  async function applyOpenResult(payload, mode) {
    const h = handlers();
    if (!h?.applyOpened) return false;
    if (mode === "local") {
      const applied = await h.applyOpened({
        decoded: payload.decoded,
        fileId: payload.fileId,
        writable: false,
        md5Checksum: payload.metadata?.md5Checksum,
        modifiedTime: payload.metadata?.modifiedTime,
      });
      return applied?.ok === true;
    }
    const applied = await h.applyOpened({
      decoded: payload.decoded,
      fileId: payload.fileId,
      writable: true,
      md5Checksum: payload.metadata?.md5Checksum,
      modifiedTime: payload.metadata?.modifiedTime,
    });
    return applied?.ok === true;
  }

  async function saveDraftToDrive({ silent } = {}) {
    const h = handlers();
    if (!h || actionBusy) return false;
    const snap = h.snapshot?.();
    const identity = h.identity?.();
    if (!snap || !identity) return false;
    let name = identity.name;
    if (!name || name === "Локальный проект") {
      const picked = await promptName(doc, {
        title: "Имя на Диске",
        label: "Имя проекта",
        value: name || "",
        confirmLabel: "Сохранить",
      });
      if (!picked) return false;
      name = picked;
    }
    actionBusy = true;
    setNotice("");
    try {
      const saved = await saveDraftAsCloudFile({
        connection,
        bindingSession,
        fetch: (url, init) => doc.defaultView.fetch(url, init),
        identity: { ...identity, name },
        snapshot: snap,
      });
      if (!saved.ok) {
        if (saved.kind === "taken") {
          const alt = await promptName(doc, {
            title: "Имя занято",
            label: "Другое имя проекта",
            value: name,
            confirmLabel: "Сохранить",
          });
          if (!alt) return false;
          return saveDraftAsCloudFile({
            connection,
            bindingSession,
            fetch: (url, init) => doc.defaultView.fetch(url, init),
            identity: { ...identity, name: alt },
            snapshot: snap,
          }).then(async (retry) => {
            if (!retry.ok) {
              if (!silent) setNotice(retry.message ?? DRIVE_DRAFT_SAVE_NOTICE.network);
              return false;
            }
            const applied = await h.applyOpened?.({
              decoded: { identity: retry.identity, snapshot: snap },
              fileId: retry.file.id,
              writable: true,
              md5Checksum: retry.file.md5Checksum,
              modifiedTime: retry.file.modifiedTime,
            });
            if (applied?.ok) {
              paintDraft();
              void refreshList();
            }
            return applied?.ok === true;
          });
        }
        if (!silent) setNotice(saved.message ?? DRIVE_DRAFT_SAVE_NOTICE.network);
        return false;
      }
      const applied = await h.applyOpened?.({
        decoded: { identity: saved.identity, snapshot: snap },
        fileId: saved.file.id,
        writable: true,
        md5Checksum: saved.file.md5Checksum,
        modifiedTime: saved.file.modifiedTime,
      });
      if (applied?.ok) {
        paintDraft();
        void refreshList();
      } else if (!silent) setNotice(applied?.notice ?? "Не удалось привязать проект.");
      return applied?.ok === true;
    } finally {
      actionBusy = false;
    }
  }

  async function createProject() {
    if (actionBusy || createInFlight) return;
    if (!(await ensureCanReplace())) return;
    const cloudReady = bindingConfigured(connection.snapshot().binding);
    const place = cloudReady
      ? await rowMenu(doc, [
        { id: "cloud", label: "На Google Диск (текущая папка)" },
        { id: "local", label: "Локально в браузере" },
      ])
      : "local";
    if (!place) return;
    const name = await promptName(doc, {
      title: "Новый проект",
      label: "Имя проекта",
      value: "",
      confirmLabel: "Создать",
    });
    if (!name) return;
    if (createInFlight === name) return;
    createInFlight = name;
    actionBusy = true;
    setNotice("");
    try {
      const h = handlers();
      const initial = h.initialSnapshot?.() ?? h.snapshot?.();
      if (!initial) return;
      if (place === "local") {
        const id = identityFromDraft(initial, { name });
        await h.replaceProject?.({ identity: id, snapshot: initial });
        paintDraft();
        closeDialog();
        return;
      }
      const token = connection.getAccessToken();
      const folderId = bindingSession.load().binding?.folderId;
      if (!token || !folderId) {
        setNotice(DRIVE_OPEN_NOTICE.auth);
        return;
      }
      const listed = await listChildFileNames({
        fetch: (url, init) => doc.defaultView.fetch(url, init),
        accessToken: token,
        folderId,
      });
      if (!listed.ok) {
        setNotice(listed.message ?? DRIVE_OPEN_NOTICE.network);
        return;
      }
      const baseFile = `${projectFileBaseName(name)}.json`;
      if (listed.names.includes(baseFile)) {
        setNotice(DRIVE_DRAFT_SAVE_NOTICE.taken);
        return;
      }
      const identity = identityFromDraft(initial, { name });
      identity.projectId = createProjectId();
      identity.syncEnabled = true;
      const content = encodeWorkbenchProject(identity, initial);
      const created = await createProjectFile({
        fetch: (url, init) => doc.defaultView.fetch(url, init),
        accessToken: token,
        folderId,
        name: baseFile,
        content,
      });
      if (!created.ok) {
        setNotice(created.message ?? DRIVE_OPEN_NOTICE.network);
        return;
      }
      const applied = await h.applyOpened?.({
        decoded: { identity: { ...identity, driveFileId: created.file.id }, snapshot: initial },
        fileId: created.file.id,
        writable: true,
        md5Checksum: created.file.md5Checksum,
        modifiedTime: created.file.modifiedTime,
      });
      if (applied?.ok) {
        paintDraft();
        void refreshList();
        closeDialog();
      } else setNotice(applied?.notice ?? "Не удалось открыть новый проект.");
    } finally {
      actionBusy = false;
      createInFlight = "";
    }
  }

  function decodeImport(text) {
    const wb = decodeWorkbenchProject(text);
    if (wb.ok) return { ok: true, identity: wb.identity, snapshot: wb.snapshot };
    const draft = decodeDraftFile(text);
    if (!draft.ok) return draft;
    return {
      ok: true,
      identity: identityFromDraft(draft.snapshot),
      snapshot: draft.snapshot,
    };
  }

  async function importJson() {
    if (actionBusy) return;
    importInput.value = "";
    importInput.click();
  }

  async function onImportFile(file) {
    if (!file || actionBusy) return;
    let text = "";
    try {
      text = await file.text();
    } catch {
      await showAppAlert(doc, { title: "Импорт", message: "Не удалось прочитать файл." });
      return;
    }
    const decoded = decodeImport(text);
    if (!decoded.ok) {
      await showAppAlert(doc, {
        title: "Импорт",
        message: decoded.message || DRIVE_OPEN_NOTICE.invalid,
      });
      return;
    }
    if (!(await ensureCanReplace())) return;
    const snapshot = decoded.snapshot;
    let identity = decoded.identity ?? identityFromDraft(snapshot);
    const name = await promptName(doc, {
      title: "Импорт проекта",
      label: "Имя нового проекта",
      value: identity.name || "",
      confirmLabel: "Продолжить",
    });
    if (!name) return;
    const cloudReady = bindingConfigured(connection.snapshot().binding);
    const place = cloudReady
      ? await rowMenu(doc, [
        { id: "cloud", label: "Сохранить в текущую папку Google Диск" },
        { id: "local", label: "Открыть локально" },
      ])
      : "local";
    if (!place) return;
    actionBusy = true;
    try {
      identity = identityFromDraft(snapshot, { name });
      if (place === "local") {
        await handlers()?.replaceProject?.({ identity, snapshot });
        paintDraft();
        closeDialog();
        return;
      }
      const saved = await saveDraftAsCloudFile({
        connection,
        bindingSession,
        fetch: (url, init) => doc.defaultView.fetch(url, init),
        identity,
        snapshot,
      });
      if (!saved.ok) {
        setNotice(saved.message ?? DRIVE_DRAFT_SAVE_NOTICE.network);
        return;
      }
      const applied = await handlers()?.applyOpened?.({
        decoded: { identity: saved.identity, snapshot },
        fileId: saved.file.id,
        writable: true,
        md5Checksum: saved.file.md5Checksum,
        modifiedTime: saved.file.modifiedTime,
      });
      if (applied?.ok) {
        paintDraft();
        void refreshList();
        closeDialog();
      } else setNotice(applied?.notice ?? "Не удалось импортировать проект.");
    } finally {
      actionBusy = false;
    }
  }

  function paintList(items) {
    listEl.replaceChildren();
    for (const entry of items) {
      const row = doc.createElement("div");
      row.className = "fl-drive-projects__row";
      row.setAttribute("role", "listitem");
      const open = doc.createElement("button");
      open.type = "button";
      open.className = "fl-button fl-button--quiet fl-drive-projects__open";
      open.textContent = entry.label ?? entry.name;
      open.title = entry.label ?? entry.name;
      open.dataset.fileId = entry.id;
      const menuBtn = doc.createElement("button");
      menuBtn.type = "button";
      menuBtn.className = "fl-button fl-button--icon";
      menuBtn.setAttribute("aria-label", "Действия");
      menuBtn.textContent = "⋯";
      menuBtn.dataset.fileMenu = entry.id;
      row.append(open, menuBtn);
      listEl.append(row);
    }
  }

  async function openEntry(fileId) {
    if (actionBusy) return;
    if (!(await ensureCanReplace())) return;
    actionBusy = true;
    setNotice("");
    setListStatus("Загрузка…");
    try {
      const payload = await opener.loadFile(fileId);
      if (!payload.ok) {
        if (payload.kind !== "cancelled") setNotice(payload.message ?? DRIVE_OPEN_NOTICE.network);
        return;
      }
      if (!payload.writable) {
        const choice = await showDriveReadonlyOpenDialog(doc, { fileName: payload.metadata?.name });
        if (choice === "cancel") return;
        if (choice === "save-copy") {
          setNotice("Сохранение копии…");
          const h = handlers();
          const token = connection.getAccessToken();
          const folderId = bindingSession.load().binding?.folderId;
          const listed = await listChildFileNames({
            fetch: (url, init) => doc.defaultView.fetch(url, init),
            accessToken: token,
            folderId,
          });
          const copyIdentity = identityFromDraft(payload.decoded.snapshot, { name: `${payload.decoded.identity.name} (копия)` });
          const fileName = suggestProjectFileName(copyIdentity.name, listed.names ?? []);
          const content = encodeWorkbenchProject(copyIdentity, payload.decoded.snapshot);
          const created = await createProjectFile({
            fetch: (url, init) => doc.defaultView.fetch(url, init),
            accessToken: token,
            folderId,
            name: fileName,
            content,
          });
          if (!created.ok) {
            setNotice(created.message ?? DRIVE_OPEN_NOTICE.network);
            return;
          }
          const ok = await h?.applyOpened?.({
            decoded: { identity: { ...copyIdentity, driveFileId: created.file.id, syncEnabled: true }, snapshot: payload.decoded.snapshot },
            fileId: created.file.id,
            writable: true,
            md5Checksum: created.file.md5Checksum,
            modifiedTime: created.file.modifiedTime,
          });
          if (ok?.ok) {
            closeDialog();
            void refreshList();
          }
          return;
        }
        const ok = await applyOpenResult(payload, "local");
        if (ok) closeDialog();
        return;
      }
      const ok = await applyOpenResult(payload, "sync");
      if (ok) closeDialog();
    } finally {
      setListStatus("");
      actionBusy = false;
    }
  }

  async function renameEntry(entry) {
    const h = handlers();
    const current = h?.identity?.();
    const display = entry.name?.replace(/\.json$/i, "") ?? entry.label ?? "";
    const newName = await promptName(doc, {
      title: "Переименовать",
      label: "Имя проекта",
      value: current?.driveFileId === entry.id ? current.name : display,
      confirmLabel: "Сохранить",
    });
    if (!newName) return;
    if (current?.driveFileId === entry.id) {
      h.identitySession?.update?.({ name: newName });
      void doc.flDriveProjectSync?.syncNow();
      void refreshList();
      return;
    }
    const token = connection.getAccessToken();
    const folderId = bindingSession.load().binding?.folderId;
    if (!token || !folderId) {
      setNotice(DRIVE_OPEN_NOTICE.auth);
      return;
    }
    const listed = await listChildFileNames({
      fetch: (url, init) => doc.defaultView.fetch(url, init),
      accessToken: token,
      folderId,
    });
    const baseFile = `${projectFileBaseName(newName)}.json`;
    const others = (listed.files ?? []).filter((f) => f.id !== entry.id).map((f) => f.name);
    if (others.includes(baseFile)) {
      setNotice(DRIVE_DRAFT_SAVE_NOTICE.taken);
      return;
    }
    const payload = await opener.loadFile(entry.id);
    if (!payload.ok) {
      setNotice(payload.message ?? DRIVE_OPEN_NOTICE.network);
      return;
    }
    const identity = {
      ...payload.decoded.identity,
      name: newName,
      driveFileId: entry.id,
      syncEnabled: payload.decoded.identity.syncEnabled === false ? false : true,
    };
    const saved = await updateProjectFile({
      fetch: (url, init) => doc.defaultView.fetch(url, init),
      accessToken: token,
      fileId: entry.id,
      name: baseFile,
      content: encodeWorkbenchProject(identity, payload.decoded.snapshot),
    });
    if (!saved.ok) {
      setNotice(saved.message ?? DRIVE_OPEN_NOTICE.network);
      return;
    }
    void refreshList();
  }

  async function deleteEntry(entry) {
    const ok = await promptDelete(doc, entry.label ?? entry.name);
    if (!ok) return;
    const token = connection.getAccessToken();
    if (!token) {
      setNotice(DRIVE_OPEN_NOTICE.auth);
      return;
    }
    const trashed = await trashDriveFile({
      fetch: (url, init) => doc.defaultView.fetch(url, init),
      accessToken: token,
      fileId: entry.id,
    });
    if (!trashed.ok) {
      setNotice(trashed.message ?? DRIVE_OPEN_NOTICE.network);
      return;
    }
    const h = handlers();
    if (h?.identity?.()?.driveFileId === entry.id) {
      const initial = h.initialSnapshot?.();
      const fresh = identityFromDraft(initial, { name: "Локальный проект" });
      await h.replaceProject?.({ identity: fresh, snapshot: initial });
      paintDraft();
    }
    void refreshList();
  }

  async function refreshList() {
    if (listBusy) return;
    listBusy = true;
    setListStatus("Чтение папки…");
    try {
      const result = await opener.refreshList();
      if (!result.ok) {
        entries = [];
        paintList(entries);
        if (result.kind !== "cancelled") setNotice(result.message ?? DRIVE_OPEN_NOTICE.auth);
        return;
      }
      entries = result.entries ?? [];
      paintList(entries);
      if (result.empty) setListStatus(DRIVE_OPEN_NOTICE.empty);
      else setListStatus(`Найдено файлов: ${entries.length}`);
    } finally {
      setListStatus("");
      listBusy = false;
    }
  }

  dialog.querySelector("[data-drive-projects-close]")?.addEventListener("click", closeDialog);
  dialog.querySelector("[data-drive-project-create]")?.addEventListener("click", () => void createProject());
  dialog.querySelector("[data-drive-project-import]")?.addEventListener("click", () => void importJson());
  dialog.querySelector("[data-drive-list-refresh]")?.addEventListener("click", () => void refreshList());
  importInput.addEventListener("change", () => {
    const file = importInput.files?.[0];
    importInput.value = "";
    void onImportFile(file);
  });
  listEl.addEventListener("click", (event) => {
    const openBtn = event.target.closest(".fl-drive-projects__open");
    if (openBtn?.dataset.fileId) {
      void openEntry(openBtn.dataset.fileId);
      return;
    }
    const menuBtn = event.target.closest("[data-file-menu]");
    if (!menuBtn) return;
    const entry = entries.find((item) => item.id === menuBtn.dataset.fileMenu);
    if (!entry) return;
    void rowMenu(doc, [
      { id: "rename", label: "Переименовать" },
      { id: "download", label: "Скачать JSON" },
      { id: "delete", label: "Удалить", danger: true },
    ]).then((action) => {
      if (action === "rename") void renameEntry(entry);
      if (action === "delete") void deleteEntry(entry);
      if (action === "download") {
        void opener.loadFile(entry.id).then((payload) => {
          if (!payload.ok) {
            setNotice(payload.message ?? DRIVE_OPEN_NOTICE.network);
            return;
          }
          const id = payload.decoded.identity;
          const snap = payload.decoded.snapshot;
          const h = handlers();
          const useCurrent = h?.identity?.()?.driveFileId === entry.id;
          const exportSnap = useCurrent ? (h.snapshot?.() ?? snap) : snap;
          const text = encodeProjectDownload(id, exportSnap);
          triggerBrowserDownload(doc, projectDownloadFileName(id.name), text);
        });
      }
    });
  });

  connection.subscribe((state) => {
    paintDriveVisibility(state);
    if (dialog.open && bindingConfigured(state?.binding)) void refreshList();
  });

  return { dialog, openDialog, refreshList };
}

export function installDriveProjectsDialog(view, options = {}) {
  const doc = view.document;
  if (doc.flDriveProjectsDialog) return doc.flDriveProjectsDialog;
  const { connection, bindingSession } = resolveDriveServices(view, options);
  const ui = createDriveProjectsDialog(doc, { connection, bindingSession, ...options });
  doc.flDriveProjectsDialog = ui;
  return ui;
}