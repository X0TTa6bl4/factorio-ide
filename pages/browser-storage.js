/** Безопасное чтение Storage на границе страницы. Ядро черновика window не видит. */

export function openBrowserStorage(view, name) {
  try {
    const storage = view[name];
    if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
      return { storage: null, error: accessError(name) };
    }
    return { storage, error: null };
  } catch (error) {
    return { storage: null, error };
  }
}

export function openBrowserStorages(view = globalThis) {
  return {
    local: openBrowserStorage(view, "localStorage"),
    session: openBrowserStorage(view, "sessionStorage"),
  };
}

export function browserDraftAccess(view = globalThis) {
  const access = openBrowserStorages(view);
  return {
    local: access.local.storage,
    session: access.session.storage,
    localError: access.local.error,
    sessionError: access.session.error,
  };
}

export function removeLegacySessionDraft(view = globalThis, key) {
  const { storage } = openBrowserStorage(view, "sessionStorage");
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    /* запись localStorage уже обновлена */
  }
}

function accessError(name) {
  const error = new Error(`${name} недоступен`);
  error.name = "SecurityError";
  return error;
}
