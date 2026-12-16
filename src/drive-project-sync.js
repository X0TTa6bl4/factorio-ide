/** Отложенная запись проекта на Google Диск. Не хранит токен. */

import { bindingConfigured, normalizeDriveBinding } from "./drive-binding.js";
import {
  createProjectFile,
  downloadFileText,
  getFileMetadata,
  listChildFileNames,
  updateProjectFile,
} from "./drive-files-api.js";
import {
  decodeWorkbenchProject,
  encodeWorkbenchProject,
  forkProjectIdentity,
  suggestProjectFileName,
} from "./project-identity.js";

export const DRIVE_SYNC_DELAY_MS = 400;

export const DRIVE_SYNC_NOTICE = Object.freeze({
  network: "В Google Диск не записано: сеть недоступна.",
  auth: "В Google Диск не записано: нужно переподключить аккаунт.",
  folder: "В Google Диск не записано: папка недоступна.",
  quota: "В Google Диск не записано: превышен лимит Google.",
  deleted: "Файл на Диске удалён или недоступен.",
  conflict: "На Диске более новая версия. Выберите действие.",
  disabled: "Синхронизация этого проекта выключена.",
  connection: "Подключите Google Диск в настройках.",
});

const SYNC_STATE_VERSION = 1;

export function driveSyncStateKey(deploymentPath, projectId) {
  return `f-logic.drive-sync-state.v1:${deploymentPath}:${projectId}`;
}

function readSyncState(local, key) {
  if (!local) return null;
  try {
    const raw = local.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.version !== SYNC_STATE_VERSION) return null;
    if (typeof parsed.md5Checksum === "string") return parsed;
  } catch {
    return null;
  }
  return null;
}

function writeSyncState(local, key, md5Checksum, savedAt, renamePending) {
  if (!local) return;
  try {
    local.setItem(key, JSON.stringify({
      version: SYNC_STATE_VERSION,
      md5Checksum,
      savedAt,
      renamePending,
    }));
  } catch {
    /* статус в памяти остаётся */
  }
}

function formatSavedAt(ms) {
  if (!ms) return "";
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return "";
  }
}

export function createDriveProjectSync(options) {
  const identitySession = options.identitySession;
  const bindingSession = options.bindingSession;
  const connection = options.connection;
  const http = options.fetch;
  const local = options.local ?? null;
  const deploymentPath = options.deploymentPath ?? "/";
  const delay = options.delay ?? DRIVE_SYNC_DELAY_MS;
  const schedule = options.schedule ?? ((fn, ms) => setTimeout(fn, ms));
  const cancel = options.cancel ?? ((id) => clearTimeout(id));
  const onConflict = options.onConflict ?? (async () => "dismiss");
  const onApplyRemote = options.onApplyRemote ?? (async () => {});
  const listeners = new Set();

  let timer = 0;
  let uploadChain = Promise.resolve();
  let targetRevision = 0;

  let localPhase = "saved";
  let localDetail = "Локально сохранено";
  let cloudPhase = "disabled";
  let cloudDetail = "";
  let lastCloudSavedAt = 0;
  let errorCode = "";
  let errorMessage = "";
  let conflictOpen = false;
  let remoteMd5 = "";
  let lastSnapshot = null;
  let forceNext = false;
  let clearBusy = false;
  let boundFolderId = normalizeDriveBinding(bindingSession.load().binding).folderId;
  let generation = 0;
  let knownIdentity = currentIdentity();
  let renamePending = false;

  function currentIdentity() {
    return identitySession.snapshot().identity;
  }

  function stateKey() {
    return driveSyncStateKey(deploymentPath, currentIdentity().projectId);
  }

  function refreshPersistedState() {
    const state = readSyncState(local, stateKey());
    remoteMd5 = state?.md5Checksum ?? "";
    lastCloudSavedAt = Number(state?.savedAt) || 0;
    renamePending = state?.renamePending === true;
  }

  function persistCloudSuccess(md5Checksum) {
    remoteMd5 = md5Checksum ?? "";
    writeSyncState(local, stateKey(), remoteMd5, lastCloudSavedAt, renamePending);
  }

  function needsDriveAuth() {
    const id = currentIdentity();
    if (!id.syncEnabled) return false;
    const binding = normalizeDriveBinding(bindingSession.load().binding);
    if (!bindingConfigured(binding) || !binding.enabled) return false;
    return !connection.cloudRequestsAllowed();
  }

  function cloudReady() {
    const id = currentIdentity();
    if (!id.syncEnabled) return false;
    const binding = normalizeDriveBinding(bindingSession.load().binding);
    if (!bindingConfigured(binding) || !binding.enabled || !binding.folderId) return false;
    return connection.cloudRequestsAllowed();
  }

  function emit() {
    const id = currentIdentity();
    const snapshot = {
      syncEnabled: id.syncEnabled,
      localPhase,
      cloudPhase,
      localDetail,
      cloudDetail,
      savedAtLabel: lastCloudSavedAt ? formatSavedAt(lastCloudSavedAt) : "",
      errorCode,
      errorMessage,
      showRetry: errorCode === "network",
      showReconnect: errorCode === "auth" || needsDriveAuth(),
      showSyncNow: id.syncEnabled && cloudPhase !== "uploading" && !conflictOpen,
      conflictDeferred: conflictOpen,
    };
    for (const listener of listeners) listener(snapshot);
    return snapshot;
  }

  function setCloudIdle() {
    const id = currentIdentity();
    if (!id.syncEnabled) {
      cloudPhase = "disabled";
      cloudDetail = DRIVE_SYNC_NOTICE.disabled;
      return;
    }
    if (!bindingConfigured(bindingSession.load().binding)) {
      cloudPhase = "idle";
      cloudDetail = DRIVE_SYNC_NOTICE.connection;
      return;
    }
    if (!connection.cloudRequestsAllowed()) {
      cloudPhase = "idle";
      cloudDetail = DRIVE_SYNC_NOTICE.auth;
      return;
    }
    if (conflictOpen) {
      cloudPhase = "conflict";
      cloudDetail = DRIVE_SYNC_NOTICE.conflict;
      return;
    }
    if (errorCode) {
      cloudPhase = "error";
      cloudDetail = errorMessage;
      return;
    }
    if (lastCloudSavedAt) {
      cloudPhase = "saved";
      cloudDetail = "Записано в Google Диск";
      return;
    }
    cloudPhase = "idle";
    cloudDetail = "Ожидает первой записи";
  }

  function cancelTimer() {
    if (timer) cancel(timer);
    timer = 0;
  }

  function scheduleUpload() {
    if (!currentIdentity().syncEnabled || conflictOpen || !lastSnapshot) {
      setCloudIdle();
      emit();
      return;
    }
    cancelTimer();
    cloudPhase = "pending";
    cloudDetail = "Ожидает отправки";
    emit();
    timer = schedule(() => {
      timer = 0;
      void flush();
    }, forceNext ? 0 : delay);
    forceNext = false;
  }

  function applyError(kind, message) {
    errorCode = kind;
    errorMessage = message ?? DRIVE_SYNC_NOTICE[kind] ?? "";
    cloudPhase = "error";
    cloudDetail = errorMessage;
    emit();
  }

  async function handleConflict(remoteText, isCurrent, metadata) {
    conflictOpen = true;
    cloudPhase = "conflict";
    cloudDetail = DRIVE_SYNC_NOTICE.conflict;
    emit();
    const choice = await onConflict({ remoteText, localSnapshot: lastSnapshot });
    if (!isCurrent()) return;
    if (choice === "open-cloud") {
      const decoded = decodeWorkbenchProject(remoteText);
      if (!decoded.ok) {
        applyError("deleted", "Облачный файл повреждён.");
        return;
      }
      await onApplyRemote(decoded);
      if (!isCurrent()) return;
      identitySession.replace({
        ...decoded.identity,
        driveFileId: metadata.id,
        syncEnabled: true,
      });
      lastSnapshot = decoded.snapshot;
      renamePending = false;
      lastCloudSavedAt = Date.now();
      persistCloudSuccess(metadata.md5Checksum ?? "");
      conflictOpen = false;
      errorCode = "";
      errorMessage = "";
      setCloudIdle();
      emit();
      return;
    }
    if (choice === "save-copy") {
      const copyIdentity = forkProjectIdentity(currentIdentity());
      const snapshot = lastSnapshot;
      const content = encodeWorkbenchProject(copyIdentity, snapshot);
      const token = connection.getAccessToken();
      const binding = bindingSession.load().binding;
      const listed = await listChildFileNames({
        fetch: http,
        accessToken: token,
        folderId: binding.folderId,
      });
      if (!isCurrent()) return;
      if (!listed.ok) {
        applyError(listed.kind, listed.message);
        conflictOpen = true;
        return;
      }
      const fileName = suggestProjectFileName(copyIdentity.name, listed.names);
      const created = await createProjectFile({
        fetch: http,
        accessToken: token,
        folderId: binding.folderId,
        name: fileName,
        content,
      });
      if (!isCurrent()) return;
      if (!created.ok) {
        applyError(created.kind, created.message);
        conflictOpen = true;
        return;
      }
      identitySession.replace({ ...copyIdentity, driveFileId: created.file.id, syncEnabled: true });
      lastSnapshot = snapshot;
      remoteMd5 = created.file.md5Checksum ?? "";
      lastCloudSavedAt = Date.now();
      persistCloudSuccess(remoteMd5);
      conflictOpen = false;
      errorCode = "";
      errorMessage = "";
      setCloudIdle();
      emit();
      return;
    }
    conflictOpen = true;
    cloudPhase = "conflict";
    cloudDetail = DRIVE_SYNC_NOTICE.conflict;
    emit();
  }

  async function createOrReuseFile(token, binding, id, content, isCurrent) {
    if (id.driveFileId) return { ok: true, fileId: id.driveFileId, created: false };
    const listed = await listChildFileNames({
      fetch: http,
      accessToken: token,
      folderId: binding.folderId,
    });
    if (!isCurrent()) return { ok: false, code: "project-changed" };
    if (!listed.ok) return listed;
    const fileName = suggestProjectFileName(id.name, listed.names);
    const created = await createProjectFile({
      fetch: http,
      accessToken: token,
      folderId: binding.folderId,
      name: fileName,
      content,
    });
    if (!isCurrent()) return { ok: false, code: "project-changed" };
    if (!created.ok) return created;
    const bound = identitySession.update({ driveFileId: created.file.id });
    if (!bound.ok) return { ok: false, kind: "storage", message: bound.notice };
    return { ok: true, fileId: created.file.id, created: true, file: created.file };
  }

  async function runUpload(revision, isCurrent) {
    if (!isCurrent()) return { ok: false, code: "project-changed" };
    if (!cloudReady() || !lastSnapshot || conflictOpen) {
      setCloudIdle();
      emit();
      return { ok: false, code: "skipped" };
    }
    const token = connection.getAccessToken();
    if (!token) {
      applyError("auth", DRIVE_SYNC_NOTICE.auth);
      return { ok: false, code: "auth" };
    }
    const binding = normalizeDriveBinding(bindingSession.load().binding);
    const identity = currentIdentity();
    const content = encodeWorkbenchProject(identity, lastSnapshot);
    cloudPhase = "uploading";
    cloudDetail = "Отправка на Google Диск";
    emit();

    const ensured = await createOrReuseFile(token, binding, identity, content, isCurrent);
    if (!isCurrent()) return { ok: false, code: "project-changed" };
    if (!ensured.ok) {
      if (revision === targetRevision) {
        applyError(ensured.kind ?? "http", ensured.message);
      }
      return ensured;
    }
    let name;
    if (!ensured.created) {
      const meta = await getFileMetadata({ fetch: http, accessToken: token, fileId: ensured.fileId });
      if (!isCurrent()) return { ok: false, code: "project-changed" };
      if (!meta.ok) {
        if (revision === targetRevision) applyError(meta.kind, meta.message);
        return meta;
      }
      if (meta.metadata.trashed) {
        if (revision === targetRevision) applyError("deleted", DRIVE_SYNC_NOTICE.deleted);
        return { ok: false, kind: "deleted" };
      }
      const checksum = meta.metadata.md5Checksum ?? "";
      if (remoteMd5 && checksum && checksum !== remoteMd5) {
        const remoteBody = await downloadFileText({
          fetch: http,
          accessToken: token,
          fileId: ensured.fileId,
        });
        if (!isCurrent()) return { ok: false, code: "project-changed" };
        if (!remoteBody.ok) {
          if (revision === targetRevision) applyError(remoteBody.kind, remoteBody.message);
          return remoteBody;
        }
        if (revision === targetRevision) {
          await handleConflict(remoteBody.text, isCurrent, meta.metadata);
        }
        return { ok: false, code: "conflict" };
      }
      if (renamePending) {
        const listed = await listChildFileNames({ fetch: http, accessToken: token, folderId: binding.folderId });
        if (!isCurrent()) return { ok: false, code: "project-changed" };
        if (!listed.ok) {
          if (revision === targetRevision) applyError(listed.kind, listed.message);
          return listed;
        }
        const taken = listed.files.filter((file) => file.id !== ensured.fileId);
        name = suggestProjectFileName(identity.name, taken.map((file) => file.name));
      }
    }

    const saved = ensured.created
      ? { ok: true, file: ensured.file }
      : await updateProjectFile({
        fetch: http,
        accessToken: token,
        fileId: ensured.fileId,
        name,
        content,
      });

    if (!isCurrent()) return { ok: false, code: "project-changed" };

    if (!saved.ok) {
      if (revision === targetRevision) {
        applyError(saved.kind ?? "http", saved.message);
      }
      return saved;
    }

    remoteMd5 = saved.file.md5Checksum ?? remoteMd5;
    if (currentIdentity().name === identity.name && (name !== undefined || ensured.created)) renamePending = false;
    if (revision < targetRevision) {
      persistCloudSuccess(remoteMd5);
      return { ok: false, code: "stale" };
    }

    lastCloudSavedAt = Date.now();
    persistCloudSuccess(remoteMd5);
    errorCode = "";
    errorMessage = "";
    conflictOpen = false;
    setCloudIdle();
    emit();
    return { ok: true };
  }

  function enqueueUpload() {
    const revision = targetRevision;
    const scheduledGeneration = generation;
    const isCurrent = () => generation === scheduledGeneration;
    uploadChain = uploadChain.then(() => runUpload(revision, isCurrent)).then((result) => {
      if (result?.code === "stale" && targetRevision > revision) {
        forceNext = true;
        scheduleUpload();
      }
      return result;
    });
    return uploadChain;
  }

  async function flush() {
    cancelTimer();
    if (!currentIdentity().syncEnabled || conflictOpen || !lastSnapshot) {
      setCloudIdle();
      emit();
      return { ok: true, code: "idle" };
    }
    return enqueueUpload();
  }

  refreshPersistedState();
  setCloudIdle();
  emit();

  identitySession.subscribe(({ identity }) => {
    const previous = knownIdentity;
    knownIdentity = identity;
    const projectChanged = previous.projectId !== identity.projectId;
    if (projectChanged) {
      generation += 1;
      cancelTimer();
      lastSnapshot = null;
      forceNext = false;
      refreshPersistedState();
    }
    if (!identity.syncEnabled || projectChanged) {
      cancelTimer();
      conflictOpen = false;
      errorCode = "";
      errorMessage = "";
    }
    if (!projectChanged && previous.name !== identity.name) {
      renamePending = true;
      persistCloudSuccess(remoteMd5);
      if (identity.syncEnabled && lastSnapshot && !conflictOpen) {
        scheduleUpload();
        return;
      }
    }
    setCloudIdle();
    emit();
  });

  bindingSession.subscribe(() => {
    const nextFolder = normalizeDriveBinding(bindingSession.load().binding).folderId;
    if (boundFolderId && nextFolder && nextFolder !== boundFolderId) {
      const hadPendingUpload = Boolean(timer || cloudPhase === "pending" || cloudPhase === "uploading");
      cancelTimer();
      generation += 1;
      if (currentIdentity().driveFileId) {
        identitySession.update({ driveFileId: "" });
      }
      remoteMd5 = "";
      lastCloudSavedAt = 0;
      renamePending = false;
      persistCloudSuccess(remoteMd5);
      targetRevision += 1;
      errorCode = "";
      errorMessage = "";
      conflictOpen = false;
      if (currentIdentity().syncEnabled && lastSnapshot && hadPendingUpload) {
        forceNext = true;
        scheduleUpload();
      }
    }
    boundFolderId = nextFolder;
    setCloudIdle();
    emit();
  });

  connection.subscribe(() => {
    setCloudIdle();
    emit();
  });

  return {
    subscribe(listener) {
      listeners.add(listener);
      listener(emit());
      return () => listeners.delete(listener);
    },
    snapshot: emit,
    noteWorkbenchChange(snapshot, revision) {
      lastSnapshot = snapshot;
      targetRevision = typeof revision === "number" ? revision : targetRevision + 1;
      localPhase = "pending";
      localDetail = "Локально сохраняется";
      if (currentIdentity().syncEnabled && !conflictOpen) scheduleUpload();
      else emit();
    },
    primeSnapshot(snapshot, revision) {
      if (!snapshot) return;
      lastSnapshot = snapshot;
      if (typeof revision === "number") targetRevision = revision;
      if (currentIdentity().syncEnabled && !conflictOpen) scheduleUpload();
      else emit();
    },
    onLocalDraftResult(result, snapshot) {
      if (snapshot) lastSnapshot = snapshot;
      if (!result || result.ok || result.code === "idle") {
        localPhase = "saved";
        localDetail = "Локально сохранено";
      } else {
        localPhase = "error";
        localDetail = "Локально не сохранено";
      }
      emit();
    },
    syncNow() {
      forceNext = true;
      cancelTimer();
      cloudPhase = "pending";
      cloudDetail = "Ожидает отправки";
      emit();
      return flush();
    },
    retry() {
      errorCode = "";
      errorMessage = "";
      forceNext = true;
      cancelTimer();
      return flush();
    },
    afterReconnect() {
      setCloudIdle();
      if (currentIdentity().syncEnabled && lastSnapshot) return syncNow();
      emit();
      return Promise.resolve({ ok: true, code: "idle" });
    },
    afterOpenFromDrive({ md5Checksum, modifiedTime } = {}) {
      generation += 1;
      conflictOpen = false;
      errorCode = "";
      errorMessage = "";
      cancelTimer();
      if (md5Checksum) {
        renamePending = false;
        remoteMd5 = md5Checksum;
        const parsed = Date.parse(modifiedTime ?? "");
        lastCloudSavedAt = Number.isFinite(parsed) && parsed > 0 ? parsed : Date.now();
        persistCloudSuccess(remoteMd5);
      } else {
        remoteMd5 = "";
        refreshPersistedState();
      }
      setCloudIdle();
      emit();
    },
    isClearBusy() {
      return clearBusy;
    },
    isConflictDeferred() {
      return conflictOpen;
    },
    async syncBeforeClear({ revision, projectId }) {
      if (clearBusy) return { ok: false, code: "busy" };
      if (!currentIdentity().syncEnabled) return { ok: false, code: "not-synced" };
      if (currentIdentity().projectId !== projectId) return { ok: false, code: "project-changed" };
      if (typeof revision === "number" && targetRevision > revision) {
        return { ok: false, code: "stale" };
      }
      if (!lastSnapshot) return { ok: false, code: "idle", message: DRIVE_SYNC_NOTICE.connection };
      if (!cloudReady()) {
        const binding = normalizeDriveBinding(bindingSession.load().binding);
        if (!bindingConfigured(binding) || !binding.enabled || !binding.folderId) {
          return { ok: false, code: "connection", message: DRIVE_SYNC_NOTICE.connection };
        }
        if (!connection.cloudRequestsAllowed()) {
          return { ok: false, code: "auth", message: DRIVE_SYNC_NOTICE.auth };
        }
        return { ok: false, code: "connection", message: DRIVE_SYNC_NOTICE.connection };
      }
      clearBusy = true;
      try {
        forceNext = true;
        cancelTimer();
        cloudPhase = "pending";
        cloudDetail = "Сохранение перед очисткой";
        emit();
        const result = await flush();
        if (currentIdentity().projectId !== projectId) {
          return { ok: false, code: "project-changed" };
        }
        if (typeof revision === "number" && targetRevision > revision) {
          return { ok: false, code: "stale" };
        }
        if (result?.ok === true) return { ok: true };
        const code = result?.code ?? result?.kind ?? "http";
        return {
          ok: false,
          code,
          message: errorMessage || DRIVE_SYNC_NOTICE[code] || DRIVE_SYNC_NOTICE.network,
        };
      } finally {
        clearBusy = false;
      }
    },
    afterLocalClear(snapshot, revision) {
      generation += 1;
      cancelTimer();
      lastSnapshot = snapshot;
      if (typeof revision === "number") targetRevision = revision;
      conflictOpen = false;
      errorCode = "";
      errorMessage = "";
      refreshPersistedState();
      setCloudIdle();
      emit();
    },
  };
}
