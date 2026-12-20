/** Имя проекта и облачное состояние в шапке редактора. */

import { resolveDriveServices } from "./cloud-settings.js";

export function mountEditorProjectChrome(doc, options = {}) {
  const root = doc.querySelector("[data-editor-project-chrome]");
  if (!root || root.dataset.bound === "true") return null;
  root.dataset.bound = "true";

  const nameEl = root.querySelector("[data-project-chrome-name]");
  const metaEl = root.querySelector("[data-project-chrome-meta]");
  const retry = root.querySelector("[data-project-chrome-retry]");
  const reconnect = root.querySelector("[data-project-chrome-reconnect]");

  const identitySession = options.identitySession ?? doc.flProjectIdentity;
  if (!identitySession) return null;

  function paintIdentity() {
    const { identity } = identitySession.snapshot();
    if (nameEl && identity?.name) nameEl.textContent = identity.name;
  }

  function paintSync(state) {
    if (!metaEl) return;
    const identity = identitySession.snapshot().identity;
    const bound = Boolean(identity?.driveFileId && identity.syncEnabled);
    if (!bound) {
      metaEl.textContent = "Локальный черновик";
      retry.hidden = true;
      reconnect.hidden = true;
      return;
    }
    if (!state) {
      metaEl.textContent = "Google Диск";
      retry.hidden = true;
      reconnect.hidden = true;
      return;
    }
    const parts = ["Google Диск"];
    if (state.cloudPhase === "pending" || state.cloudPhase === "uploading") {
      parts.push("сохранение…");
    } else if (state.cloudPhase === "error") {
      parts.push(state.cloudDetail || "ошибка");
    } else if (state.conflictDeferred) {
      parts.push("конфликт версий");
    } else if (state.savedAtLabel) {
      parts.push(`запись ${state.savedAtLabel}`);
    } else if (state.cloudDetail) {
      parts.push(state.cloudDetail);
    }
    metaEl.textContent = parts.join(" · ");
    retry.hidden = !state.showRetry;
    reconnect.hidden = !state.showReconnect;
  }

  retry?.addEventListener("click", () => {
    void doc.flDriveProjectSync?.retry();
  });
  reconnect?.addEventListener("click", () => {
    const { connection } = resolveDriveServices(doc.defaultView, {});
    void connection.reconnect().then(() => doc.flDriveProjectSync?.afterReconnect());
  });

  identitySession.subscribe(paintIdentity);
  paintIdentity();

  const sync = options.getDriveSync?.() ?? doc.flDriveProjectSync;
  if (sync) {
    sync.subscribe(paintSync);
    paintSync(sync.snapshot());
  } else {
    paintSync(null);
  }

  return {
    bindDriveSync(session) {
      session?.subscribe(paintSync);
      paintSync(session?.snapshot() ?? null);
    },
  };
}