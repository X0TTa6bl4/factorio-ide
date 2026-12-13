/** Браузерные адаптеры GIS и Picker; в тестах подменяются заглушками. */

import { GOOGLE_DRIVE_SCOPES, scopesString } from "../src/google-drive-connection.js";

function loadScript(view, src) {
  const doc = view.document;
  const existing = doc.querySelector(`script[data-fl-google-src="${src}"]`);
  if (existing) {
    return existing.dataset.loaded === "true"
      ? Promise.resolve()
      : new Promise((resolve, reject) => {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error(`Не удалось загрузить ${src}`)), { once: true });
      });
  }
  return new Promise((resolve, reject) => {
    const script = doc.createElement("script");
    script.src = src;
    script.async = true;
    script.defer = true;
    script.dataset.flGoogleSrc = src;
    script.addEventListener("load", () => {
      script.dataset.loaded = "true";
      resolve();
    }, { once: true });
    script.addEventListener("error", () => reject(new Error(`Не удалось загрузить ${src}`)), { once: true });
    doc.head.append(script);
  });
}

async function ensureGis(view) {
  await loadScript(view, "https://accounts.google.com/gsi/client");
  if (!view.google?.accounts?.oauth2?.initTokenClient) {
    throw new Error("Google Identity Services недоступен");
  }
}

async function ensurePicker(view) {
  await loadScript(view, "https://apis.google.com/js/api.js");
  await new Promise((resolve, reject) => {
    if (!view.gapi?.load) {
      reject(new Error("Google API недоступен"));
      return;
    }
    view.gapi.load("picker", {
      callback: resolve,
      onerror: () => reject(new Error("Не удалось загрузить Google Picker")),
    });
  });
}

export function createBrowserGoogleAuth(view, clientId, scopes = GOOGLE_DRIVE_SCOPES) {
  const scope = scopesString(scopes);
  let client = null;

  async function ensureClient() {
    if (!clientId) return { ok: false, reason: "misconfigured", message: "Не задан OAuth Client ID." };
    await ensureGis(view);
    if (client) return { ok: true };
    client = view.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope,
      callback: () => {},
    });
    return { ok: true };
  }

  async function requestToken({ prompt = "consent" } = {}) {
    const ready = await ensureClient();
    if (!ready.ok) return ready;
    return new Promise((resolve) => {
      client.callback = (response) => {
        if (response?.error) {
          const cancelled = response.error === "popup_closed" || response.error === "access_denied";
          resolve({
            ok: false,
            reason: cancelled ? "cancelled" : "error",
            message: response.error_description || response.error,
          });
          return;
        }
        if (!response?.access_token) {
          resolve({ ok: false, reason: "error", message: "Пустой ответ Google OAuth." });
          return;
        }
        resolve({
          ok: true,
          accessToken: response.access_token,
          expiresIn: Number(response.expires_in) > 0 ? Number(response.expires_in) : 3600,
        });
      };
      try {
        client.requestAccessToken({ prompt });
      } catch (error) {
        resolve({ ok: false, reason: "error", message: String(error?.message ?? error) });
      }
    });
  }

  async function revokeToken(accessToken) {
    if (!clientId || !accessToken) return;
    await ensureGis(view);
    await new Promise((resolve) => {
      view.google.accounts.oauth2.revoke(accessToken, () => resolve());
    });
  }

  return { requestToken, revokeToken };
}

export function createBrowserFolderPicker(view, { apiKey, appId } = {}) {
  return {
    async pickFolder(accessToken) {
      if (!apiKey) {
        throw new Error("Не задан ключ Google Picker API.");
      }
      await ensurePicker(view);
      const google = view.google;
      const picker = google?.picker;
      if (!picker) return null;

      return new Promise((resolve) => {
        const folderView = new picker.DocsView(picker.ViewId.FOLDERS)
          .setIncludeFolders(true)
          .setSelectFolderEnabled(true);
        const builder = new picker.PickerBuilder()
          .setOAuthToken(accessToken)
          .setDeveloperKey(apiKey)
          .addView(folderView)
          .setCallback((data) => {
            // Picker сначала сообщает loaded, когда окно открылось. Это не отмена.
            if (data.action === picker.Action.LOADED) return;
            if (data.action !== picker.Action.PICKED) {
              resolve(null);
              return;
            }
            const doc = data.docs?.[0];
            if (!doc?.id) {
              resolve(null);
              return;
            }
            resolve({ id: doc.id, label: doc.name || doc.id });
          });
        if (appId) builder.setAppId(appId);
        builder.build().setVisible(true);
      });
    },
  };
}

export function createBrowserAccountProfile(view) {
  return {
    async fetchAccount(accessToken) {
      const response = await view.fetch("https://openidconnect.googleapis.com/v1/userinfo", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Не удалось получить данные аккаунта Google.");
      const body = await response.json();
      return {
        email: body.email ?? "",
        sub: body.sub ?? "",
      };
    },
  };
}
