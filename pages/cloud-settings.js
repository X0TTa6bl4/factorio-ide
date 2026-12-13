/** Раздел «Облако» на экране настроек: Google OAuth и папка проектов. */

import { bindingConfigured, createDriveBindingSession, driveFolderUrl } from "../src/drive-binding.js";
import { verifyDriveFolderAccess } from "../src/drive-files-api.js";
import { deploymentId } from "../src/draft-store.js";
import { createGoogleDriveConnection, driveTokenStorageKey } from "../src/google-drive-connection.js";
import {
  defaultProjectIdentity,
  readProjectName,
} from "../src/project-identity.js";
import { browserDraftAccess } from "./browser-storage.js";
import { browserProjectIdentity } from "./project-identity-browser.js";
import { installSettingsScreen } from "./settings-screen.js";
import { readGoogleDrivePageConfig } from "./google-drive-config.js";
import {
  createBrowserAccountProfile,
  createBrowserGoogleAuth,
  createBrowserFolderPicker,
} from "./google-drive-adapters.js";
import { createDriveOpenPanel } from "./drive-project-open-browser.js";

function field(className, text) {
  const node = document.createElement("p");
  node.className = className;
  node.textContent = text;
  return node;
}

function labelField(text, control) {
  const wrap = document.createElement("label");
  wrap.className = "fl-field fl-stack";
  const head = document.createElement("span");
  head.className = "fl-field__label";
  head.textContent = text;
  wrap.append(head, control);
  return wrap;
}

export function createCurrentProjectPanel(identitySession, panelOptions = {}) {
  const block = document.createElement("section");
  block.className = "fl-stack";
  block.dataset.cloudProject = "true";

  const heading = document.createElement("h3");
  heading.className = "fl-settings__heading";
  heading.textContent = "Текущий проект";

  const projectNotice = field("fl-error", "");
  projectNotice.dataset.projectNotice = "true";
  projectNotice.setAttribute("role", "status");
  projectNotice.hidden = true;

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "fl-field__control";
  nameInput.autocomplete = "off";
  nameInput.dataset.projectName = "true";
  nameInput.maxLength = 120;

  const sync = document.createElement("input");
  sync.type = "checkbox";
  sync.dataset.projectSync = "true";

  const syncLabel = document.createElement("label");
  syncLabel.className = "fl-field fl-field--row";
  const syncText = document.createElement("span");
  syncText.textContent = "Синхронизировать этот проект";
  syncLabel.append(sync, syncText);

  const syncHint = field("fl-field__hint", "Новый проект по умолчанию хранится только локально. Синхронизация с Google Диском включается отдельно для каждого проекта.");

  const localStatus = field("fl-field__hint", "");
  localStatus.dataset.projectLocalStatus = "true";

  const cloudStatus = field("fl-field__hint", "");
  cloudStatus.dataset.projectCloudStatus = "true";

  const cloudSavedAt = field("fl-field__hint", "");
  cloudSavedAt.dataset.projectCloudSavedAt = "true";
  cloudSavedAt.hidden = true;

  const cloudError = field("fl-error", "");
  cloudError.dataset.projectCloudError = "true";
  cloudError.hidden = true;
  cloudError.setAttribute("role", "status");

  const syncActions = document.createElement("div");
  syncActions.className = "fl-panel__foot";

  const syncNow = document.createElement("button");
  syncNow.type = "button";
  syncNow.className = "fl-button";
  syncNow.dataset.projectSyncNow = "true";
  syncNow.textContent = "Синхронизировать сейчас";
  syncNow.hidden = true;

  const syncRetry = document.createElement("button");
  syncRetry.type = "button";
  syncRetry.className = "fl-button";
  syncRetry.dataset.projectSyncRetry = "true";
  syncRetry.textContent = "Повторить";
  syncRetry.hidden = true;

  const syncReconnect = document.createElement("button");
  syncReconnect.type = "button";
  syncReconnect.className = "fl-button";
  syncReconnect.dataset.projectSyncReconnect = "true";
  syncReconnect.textContent = "Переподключить";
  syncReconnect.hidden = true;

  syncActions.append(syncNow, syncRetry, syncReconnect);

  block.append(
    heading,
    projectNotice,
    labelField("Имя проекта", nameInput),
    syncLabel,
    syncHint,
    localStatus,
    cloudStatus,
    cloudSavedAt,
    cloudError,
    syncActions,
  );

  function setProjectNotice(text) {
    projectNotice.hidden = !text;
    projectNotice.textContent = text || "";
  }

  function readIdentity() {
    const state = identitySession.load();
    if (state.identity) return state.identity;
    return defaultProjectIdentity();
  }

  function paintIdentity() {
    const identity = readIdentity();
    nameInput.value = identity.name;
    sync.checked = identity.syncEnabled;
    const sessionNotice = identitySession.load().notice;
    setProjectNotice(sessionNotice || "");
  }

  nameInput.addEventListener("change", () => {
    try {
      const name = readProjectName(nameInput.value.trim());
      const result = identitySession.update({ name });
      if (!result.ok) setProjectNotice(result.notice || "");
      else setProjectNotice(identitySession.load().notice || "");
    } catch (error) {
      paintIdentity();
      setProjectNotice(error.message || "Имя проекта недопустимо.");
    }
  });

  function driveSync() {
    return panelOptions.getDriveSync?.() ?? null;
  }

  function paintSyncState(state) {
    if (!state) {
      localStatus.textContent = "";
      cloudStatus.textContent = "";
      cloudSavedAt.hidden = true;
      cloudError.hidden = true;
      syncNow.hidden = true;
      syncRetry.hidden = true;
      syncReconnect.hidden = true;
      return;
    }
    localStatus.textContent = `Локально: ${state.localDetail}`;
    let cloudLine = `Google Диск: ${state.cloudDetail}`;
    if (state.localPhase === "saved" && state.cloudPhase === "error") {
      cloudLine = `Google Диск: ${state.cloudDetail}. Изменения сохранены только локально.`;
    }
    cloudStatus.textContent = cloudLine;
    if (state.savedAtLabel) {
      cloudSavedAt.hidden = false;
      cloudSavedAt.textContent = `Последняя облачная запись: ${state.savedAtLabel}`;
    } else {
      cloudSavedAt.hidden = true;
      cloudSavedAt.textContent = "";
    }
    const errText = state.errorMessage && state.cloudPhase === "error" ? state.errorMessage : "";
    cloudError.hidden = !errText;
    cloudError.textContent = errText;
    syncNow.hidden = !state.showSyncNow;
    syncRetry.hidden = !state.showRetry;
    syncReconnect.hidden = !state.showReconnect;
  }

  sync.addEventListener("change", () => {
    const result = identitySession.update({ syncEnabled: sync.checked });
    if (!result.ok) {
      sync.checked = readIdentity().syncEnabled;
      setProjectNotice(result.notice || "");
      return;
    }
    setProjectNotice(identitySession.load().notice || "");
    const session = driveSync();
    if (sync.checked && session) void session.syncNow();
    else session?.snapshot();
  });

  syncNow.addEventListener("click", () => {
    void driveSync()?.syncNow();
  });
  syncRetry.addEventListener("click", () => {
    void driveSync()?.retry();
  });
  syncReconnect.addEventListener("click", () => {
    const reconnect = panelOptions.onReconnect;
    if (typeof reconnect === "function") {
      void reconnect().then(() => driveSync()?.afterReconnect());
      return;
    }
    void driveSync()?.afterReconnect();
  });

  identitySession.subscribe(paintIdentity);
  paintIdentity();

  const syncSession = driveSync();
  if (syncSession) {
    syncSession.subscribe(paintSyncState);
  } else {
    paintSyncState(null);
  }

  return {
    block,
    paintIdentity,
    bindDriveSync(session) {
      if (!session) return;
      session.subscribe(paintSyncState);
      paintSyncState(session.snapshot());
    },
  };
}

export function createCloudSettingsPanel(connection, options = {}) {
  const panel = document.createElement("div");
  panel.className = "fl-settings fl-stack";
  panel.dataset.cloudSettings = "true";

  const title = document.createElement("h2");
  title.id = "cloud-settings-title";
  title.className = "fl-sr";
  title.textContent = "Облако";

  const intro = field("fl-field__hint", "Подключите Google Диск, выберите папку для проектов и синхронизации.");
  const notice = field("fl-error", "");
  notice.dataset.cloudNotice = "true";
  notice.setAttribute("role", "status");
  notice.hidden = true;

  const status = document.createElement("div");
  status.className = "fl-stack";
  status.dataset.cloudStatus = "true";

  const accountLine = field("fl-field__hint", "");
  accountLine.dataset.cloudAccount = "true";
  const folderLine = field("fl-field__hint", "");
  folderLine.dataset.cloudFolder = "true";

  const folderLink = document.createElement("a");
  folderLink.className = "fl-button fl-button--quiet";
  folderLink.target = "_blank";
  folderLink.rel = "noopener noreferrer";
  folderLink.textContent = "Открыть папку в Google Диске";
  folderLink.hidden = true;
  folderLink.dataset.cloudFolderLink = "true";

  const folderHint = field(
    "fl-field__hint",
    "После смены папки список «Открыть» и новые записи используют новое место. Файлы в прежней папке остаются на Google Диске. Для синхронизируемого проекта следующая запись создаст отдельный файл в новой папке.",
  );
  folderHint.dataset.cloudFolderHint = "true";
  folderHint.hidden = true;

  const actions = document.createElement("div");
  actions.className = "fl-panel__foot";

  const connect = document.createElement("button");
  connect.type = "button";
  connect.className = "fl-button fl-button--primary";
  connect.dataset.cloudConnect = "true";
  connect.textContent = "Синхронизировать с облаком";

  const reconnect = document.createElement("button");
  reconnect.type = "button";
  reconnect.className = "fl-button";
  reconnect.dataset.cloudReconnect = "true";
  reconnect.textContent = "Переподключить";
  reconnect.hidden = true;

  const changeFolder = document.createElement("button");
  changeFolder.type = "button";
  changeFolder.className = "fl-button";
  changeFolder.dataset.cloudChangeFolder = "true";
  changeFolder.textContent = "Изменить папку";
  changeFolder.hidden = true;

  const disconnect = document.createElement("button");
  disconnect.type = "button";
  disconnect.className = "fl-button";
  disconnect.dataset.cloudDisconnect = "true";
  disconnect.textContent = "Отключить Google Диск";
  disconnect.hidden = true;

  actions.append(connect, changeFolder, reconnect, disconnect);
  status.append(accountLine, folderLine, folderLink, folderHint);

  const parts = [title, intro];
  let projectPanel = null;
  if (options.identitySession) {
    projectPanel = createCurrentProjectPanel(options.identitySession, {
      getDriveSync: options.getDriveSync,
      onReconnect: options.onReconnect ?? (() => connection.reconnect()),
    });
    parts.push(projectPanel.block);
  }
  let openPanel = null;
  if (options.bindingSession) {
    openPanel = createDriveOpenPanel(panel.ownerDocument, {
      connection,
      bindingSession: options.bindingSession,
      getHandlers: options.getDriveOpenHandlers ?? (() => panel.ownerDocument.flDriveProjectOpen),
    });
    parts.push(notice, status, openPanel.block, actions);
  } else {
    parts.push(notice, status, actions);
  }
  panel.append(...parts);

  let busy = false;
  let actionNotice = "";

  function setNotice(text) {
    notice.hidden = !text;
    notice.textContent = text || "";
  }

  function paint(state) {
    const { binding, phase, notice: bindingNotice } = state ?? connection.snapshot();
    const configured = bindingConfigured(binding);
    setNotice(actionNotice || bindingNotice || "");

    accountLine.hidden = !configured;
    folderLine.hidden = !configured;
    folderLink.hidden = !configured || !binding.folderId;
    folderHint.hidden = !configured;

    if (configured) {
      accountLine.textContent = `Аккаунт: ${binding.accountEmail || binding.accountSub}`;
      folderLine.textContent = `Папка: ${binding.folderLabel || binding.folderId}`;
      const href = driveFolderUrl(binding.folderId);
      folderLink.href = href || "#";
    }

    const showConnect = phase === "unconfigured" || phase === "disconnected";
    connect.hidden = !showConnect;
    connect.disabled = busy;

    const showReconnect = configured && (phase === "needs-auth" || phase === "disconnected");
    reconnect.hidden = !showReconnect;
    reconnect.disabled = busy;

    changeFolder.hidden = !configured;
    changeFolder.disabled = busy;

    const showDisconnect = configured && binding.enabled;
    disconnect.hidden = !showDisconnect;
    disconnect.disabled = busy;

    options.onPhase?.(phase);
  }

  async function run(action) {
    if (busy) return;
    busy = true;
    actionNotice = "";
    paint(connection.snapshot());
    try {
      const result = await action();
      if (!result?.ok) actionNotice = result?.message ?? "";
    } catch (error) {
      actionNotice = String(error?.message ?? error);
    } finally {
      busy = false;
      paint(connection.snapshot());
    }
  }

  connect.addEventListener("click", () => run(() => connection.connectCloud()));
  changeFolder.addEventListener("click", () => run(() => connection.changeCloudFolder()));
  reconnect.addEventListener("click", () => run(() => connection.reconnect()));
  disconnect.addEventListener("click", () => run(() => connection.disconnect()));

  connection.subscribe(paint);
  paint(connection.snapshot());

  projectPanel?.bindDriveSync?.(options.getDriveSync?.());

  return { panel, title, paint, projectPanel };
}

function readDriveTestStub(view) {
  const stub = view.__FL_GOOGLE_DRIVE_STUB__;
  return stub && typeof stub === "object" ? stub : null;
}

export function resolveDriveServices(view, overrides = {}) {
  if (overrides.connection) {
    return { connection: overrides.connection, bindingSession: overrides.bindingSession };
  }
  const stub = overrides.stub ?? readDriveTestStub(view);
  if (stub?.connection) {
    return { connection: stub.connection, bindingSession: stub.bindingSession };
  }
  const shared = view.document?.flGoogleDriveConnection;
  if (shared && !overrides.bindingSession && !overrides.auth && !overrides.picker && !overrides.profile) {
    return {
      connection: shared,
      bindingSession: overrides.bindingSession ?? view.document.flDriveBindingSession,
    };
  }
  const config = overrides.config ?? stub?.config ?? readGoogleDrivePageConfig(view.document);
  const access = overrides.access ?? browserDraftAccess(view);
  const bindingSession = overrides.bindingSession ?? createDriveBindingSession({
    local: access.local,
    localError: access.localError,
    pathname: overrides.pathname ?? view.location.pathname,
  });
  const auth = overrides.auth ?? stub?.auth ?? createBrowserGoogleAuth(view, config.clientId);
  const picker = overrides.picker ?? stub?.picker ?? createBrowserFolderPicker(view, config);
  const profile = overrides.profile ?? stub?.profile ?? createBrowserAccountProfile(view);
  const fetchDrive = overrides.fetchDrive ?? ((url, init) => view.fetch(url, init));
  const pathname = overrides.pathname ?? view.location.pathname;
  const connection = createGoogleDriveConnection({
    bindingSession,
    tokenStorage: access.local,
    tokenKey: driveTokenStorageKey(deploymentId(pathname)),
    folderAccess: overrides.folderAccess ?? stub?.folderAccess ?? {
      verify: (token, folderId) => verifyDriveFolderAccess({
        fetch: fetchDrive,
        accessToken: token,
        folderId,
      }),
    },
    auth: {
      async requestToken(options) {
        const result = await auth.requestToken(options);
        if (!result.ok && !config.clientId) {
          return { ...result, reason: "misconfigured", message: "Не задан OAuth Client ID для Google." };
        }
        return result;
      },
      revokeToken: (token) => auth.revokeToken(token),
    },
    picker: {
      pickFolder: (token) => picker.pickFolder(token),
    },
    profile,
  });
  if (view.document) {
    view.document.flGoogleDriveConnection = connection;
    view.document.flDriveBindingSession = bindingSession;
  }
  return { connection, bindingSession };
}

let cloudMounted = false;

export function mountCloudSettings(options = {}) {
  const view = options.view ?? globalThis;
  if (options.force) cloudMounted = false;
  if (cloudMounted && !options.force) return view.document.querySelector("[data-cloud-settings]");
  installSettingsScreen(view, { deferSync: true });
  const mount = view.document.querySelector("[data-settings-mount='cloud']");
  if (!mount) return null;

  const { connection, bindingSession } = resolveDriveServices(view, options);
  const identitySession = options.identitySession
    ?? view.document.flProjectIdentity
    ?? browserProjectIdentity(view, options.pathname ?? view.location.pathname);
  mount.replaceChildren();
  const viewRef = view;
  const { panel, projectPanel } = createCloudSettingsPanel(connection, {
    ...options,
    identitySession,
    bindingSession,
    getDriveOpenHandlers: () => viewRef.document.flDriveProjectOpen,
    getDriveSync: () => viewRef.document.flDriveProjectSync,
    onReconnect: () => connection.reconnect(),
  });
  projectPanel?.bindDriveSync?.(viewRef.document.flDriveProjectSync);
  view.document.flProjectIdentity = identitySession;
  view.document.flBindCloudDriveSync = (session) => projectPanel?.bindDriveSync?.(session);
  mount.append(panel);
  cloudMounted = true;
  view.document.settingsScreen?.syncFromLocation?.();
  view.document.flGoogleDriveConnection = connection;
  return panel;
}

export function bindCloudSettingsMenu(options = {}) {
  const view = options.view ?? globalThis;
  const menu = options.menu ?? view.document.querySelector("[data-topbar-menu]");
  if (!menu || menu.dataset.cloudSettingsBound === "true") return null;
  menu.dataset.cloudSettingsBound = "true";
  const cloudTab = view.document.querySelector("[data-settings-section='cloud']");
  cloudTab?.addEventListener("click", () => {
    mountCloudSettings({ ...options, view });
  });

  return mountCloudSettings({ ...options, view });
}

const topbarMenu = document.querySelector("[data-topbar-menu]");
if (topbarMenu && !topbarMenu.dataset.cloudSettingsBound) {
  bindCloudSettingsMenu();
}
