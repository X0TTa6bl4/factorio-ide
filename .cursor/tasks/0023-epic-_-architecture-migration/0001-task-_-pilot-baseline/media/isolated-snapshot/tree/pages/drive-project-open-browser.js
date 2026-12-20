/** Открытие проекта из Google Диска в настройках «Облако». */

import { bindingConfigured } from "../src/drive-binding.js";
import {
  createProjectFile,
  listChildFileNames,
} from "../src/drive-files-api.js";
import { createDriveProjectOpen, DRIVE_OPEN_NOTICE } from "../src/drive-project-open.js";
import {
  encodeWorkbenchProject,
  forkProjectIdentity,
  suggestProjectFileName,
} from "../src/project-identity.js";
import { showDriveReadonlyOpenDialog } from "./drive-readonly-open-dialog.js";
import { resolveDriveServices } from "./cloud-settings.js";
import { showAppConfirm } from "../ui/scripts/app-dialog.js";
import { sameSnapshot } from "../src/draft-store.js";

const REPLACE_CONFIRM = "Заменить текущий проект выбранным с Google Диска? Несохранённые правки будут потеряны.";

export function createDriveOpenPanel(doc, options) {
  const { connection, bindingSession } = options;
  const getHandlers = options.getHandlers ?? (() => doc.flDriveProjectOpen);

  const block = document.createElement("section");
  block.className = "fl-stack";
  block.dataset.cloudOpen = "true";
  block.hidden = true;

  const heading = document.createElement("h3");
  heading.className = "fl-settings__heading";
  heading.textContent = "Открыть";

  const hint = document.createElement("p");
  hint.className = "fl-field__hint";
  hint.textContent = "Проекты из выбранной папки. Файлы в подпапках и корзине не показываются.";

  const notice = document.createElement("p");
  notice.className = "fl-error";
  notice.dataset.cloudOpenNotice = "true";
  notice.hidden = true;
  notice.setAttribute("role", "status");

  const status = document.createElement("p");
  status.className = "fl-field__hint";
  status.dataset.cloudOpenStatus = "true";
  status.hidden = true;
  status.setAttribute("role", "status");

  const actions = document.createElement("div");
  actions.className = "fl-panel__foot";

  const refresh = document.createElement("button");
  refresh.type = "button";
  refresh.className = "fl-button";
  refresh.dataset.cloudOpenRefresh = "true";
  refresh.textContent = "Обновить список";

  actions.append(refresh);

  const list = document.createElement("div");
  list.className = "fl-stack";
  list.dataset.cloudOpenList = "true";
  list.setAttribute("role", "list");

  block.append(heading, hint, notice, status, list, actions);

  const opener = createDriveProjectOpen({
    connection,
    bindingSession,
    fetch: (url, init) => doc.defaultView.fetch(url, init),
  });

  let busy = false;
  let refreshQueued = false;
  let listedFolderId = "";
  let entries = [];

  function setNotice(text) {
    notice.hidden = !text;
    notice.textContent = text || "";
  }

  function setStatus(text) {
    status.hidden = !text;
    status.textContent = text || "";
  }

  function paintList(items) {
    list.replaceChildren();
    for (const entry of items) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "fl-button fl-button--quiet";
      row.dataset.cloudOpenItem = "true";
      row.dataset.fileId = entry.id;
      row.setAttribute("role", "listitem");
      row.textContent = entry.label ?? entry.name;
      row.title = entry.label ?? entry.name;
      list.append(row);
    }
  }

  function paintVisibility(state) {
    const configured = bindingConfigured(state?.binding);
    block.hidden = !configured;
    if (!configured) {
      setNotice("");
      setStatus("");
      list.replaceChildren();
      opener.cancelAll();
    }
  }

  function finishOperation() {
    busy = false;
    refresh.disabled = false;
    if (refreshQueued) {
      refreshQueued = false;
      void refreshList();
    }
  }

  async function ensureReplaceConfirm(handlers) {
    if (!handlers?.isDirty?.()) return true;
    const stamp = handlers.snapshot?.();
    const confirmed = handlers.confirm
      ? await handlers.confirm(REPLACE_CONFIRM)
      : await showAppConfirm(doc, {
        title: "Заменить проект",
        message: REPLACE_CONFIRM,
        confirmLabel: "Заменить",
        danger: true,
      });
    if (!confirmed) return false;
    const now = handlers.snapshot?.();
    if (stamp && now && !sameSnapshot(stamp, now)) return false;
    if (stamp === undefined && now !== undefined) return false;
    return true;
  }

  async function saveReadonlyCopy(payload, handlers) {
    const token = connection.getAccessToken();
    const binding = bindingSession.load().binding;
    if (!token || !binding?.folderId) {
      setNotice(DRIVE_OPEN_NOTICE.auth);
      return false;
    }
    const copyIdentity = forkProjectIdentity(payload.decoded.identity);
    const content = encodeWorkbenchProject(copyIdentity, payload.decoded.snapshot);
    const listed = await listChildFileNames({
      fetch: (url, init) => doc.defaultView.fetch(url, init),
      accessToken: token,
      folderId: binding.folderId,
    });
    if (!listed.ok) {
      setNotice(listed.message ?? DRIVE_OPEN_NOTICE.network);
      return false;
    }
    const fileName = suggestProjectFileName(copyIdentity.name, listed.names);
    const created = await createProjectFile({
      fetch: (url, init) => doc.defaultView.fetch(url, init),
      accessToken: token,
      folderId: binding.folderId,
      name: fileName,
      content,
    });
    if (!created.ok) {
      setNotice(created.message ?? DRIVE_OPEN_NOTICE.network);
      return false;
    }
    const applied = await handlers.applyOpened?.({
      decoded: { ...payload.decoded, identity: copyIdentity },
      fileId: created.file.id,
      writable: true,
      md5Checksum: created.file.md5Checksum,
      modifiedTime: created.file.modifiedTime,
    });
    if (applied?.ok) {
      return {
        ...applied,
        notice: `Открыта копия «${fileName}». Синхронизация привязана к новому файлу.`,
      };
    }
    return applied;
  }

  async function applyPayload(payload, handlers, mode) {
    if (mode === "local") {
      const applied = await handlers.applyOpened?.({
        decoded: payload.decoded,
        fileId: payload.fileId,
        writable: false,
        md5Checksum: payload.metadata?.md5Checksum,
        modifiedTime: payload.metadata?.modifiedTime,
      });
      if (applied?.ok) {
        return {
          ...applied,
          notice: "Проект открыт без привязки к файлу на Диске. Синхронизация выключена.",
        };
      }
      return applied;
    }
    return handlers.applyOpened?.({
      decoded: payload.decoded,
      fileId: payload.fileId,
      writable: true,
      md5Checksum: payload.metadata?.md5Checksum,
      modifiedTime: payload.metadata?.modifiedTime,
    });
  }

  async function openEntry(fileId) {
    if (busy) return;
    const handlers = getHandlers();
    if (!handlers?.applyOpened) {
      setNotice("Откройте редактор конфигурации, чтобы загрузить проект.");
      return;
    }
    busy = true;
    setNotice("");
    refresh.disabled = true;
    setStatus("Загрузка файла…");
    try {
      const payload = await opener.loadFile(fileId);
      if (!payload.ok) {
        if (payload.kind !== "cancelled") setNotice(payload.message ?? DRIVE_OPEN_NOTICE.network);
        return;
      }
      const okReplace = await ensureReplaceConfirm(handlers);
      if (!okReplace) return;
      if (!payload.writable) {
        const choice = await showDriveReadonlyOpenDialog(doc, { fileName: payload.metadata?.name });
        if (choice === "cancel") return;
        if (choice === "save-copy") {
          const applied = await saveReadonlyCopy(payload, handlers);
          if (!applied?.ok) setNotice(applied?.notice ?? "Не удалось сохранить копию на Диск.");
          else {
            if (applied.notice) setNotice(applied.notice);
            void refreshList();
          }
          return;
        }
        const applied = await applyPayload(payload, handlers, "local");
        if (!applied?.ok) setNotice(applied?.notice ?? "Не удалось заменить текущий проект.");
        else if (applied.notice) setNotice(applied.notice);
        return;
      }
      const applied = await applyPayload(payload, handlers, "sync");
      if (!applied?.ok) setNotice(applied?.notice ?? "Не удалось заменить текущий проект.");
      else if (applied.notice) setNotice(applied.notice);
    } finally {
      setStatus("");
      finishOperation();
    }
  }

  async function refreshList() {
    if (busy) {
      refreshQueued = true;
      return;
    }
    busy = true;
    setNotice("");
    setStatus("Чтение папки…");
    refresh.disabled = true;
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
      if (result.empty) setStatus(DRIVE_OPEN_NOTICE.empty);
      else setStatus(`Найдено файлов: ${entries.length}`);
    } finally {
      finishOperation();
    }
  }

  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-cloud-open-item]");
    if (!button) return;
    const fileId = button.dataset.fileId;
    if (fileId) void openEntry(fileId);
  });

  refresh.addEventListener("click", () => {
    void refreshList();
  });

  function syncList(state) {
    paintVisibility(state);
    const folderId = state.phase === "active" ? state.binding?.folderId ?? "" : "";
    if (folderId !== listedFolderId) {
      listedFolderId = folderId;
      opener.cancelAll();
      refreshQueued = false;
      if (folderId) void refreshList();
    }
  }
  connection.subscribe(syncList);
  syncList(connection.snapshot());

  return { block, refreshList };
}

export function installDriveProjectOpen(view, options = {}) {
  const doc = view.document;
  if (doc.flDriveProjectOpenPanel) return doc.flDriveProjectOpenPanel;
  const { connection, bindingSession } = resolveDriveServices(view, options);
  const panel = createDriveOpenPanel(doc, { connection, bindingSession, ...options });
  doc.flDriveProjectOpenPanel = panel;
  return panel;
}
