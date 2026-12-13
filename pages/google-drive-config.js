const GITHUB_PAGES_ORIGIN = "https://x0tta6bl4.github.io";

// Публичные браузерные параметры. Ключ ограничен Picker API и разрешёнными сайтами.
const GITHUB_PAGES_CONFIG = Object.freeze({
  clientId: "1046847949746-j99dvttf32pgrh4odkarv42umvjebkmf.apps.googleusercontent.com",
  apiKey: "AIzaSyDIQWSOhR1SP_F-1B-9M-kn-K5DrM0HcG8",
  appId: "1046847949746",
});

export function readGoogleDrivePageConfig(doc = document) {
  const defaults = doc.location?.origin === GITHUB_PAGES_ORIGIN ? GITHUB_PAGES_CONFIG : {};
  const readMeta = (name, fallback = "") =>
    doc.querySelector(`meta[name="${name}"]`)?.getAttribute("content")?.trim() ?? fallback;

  return {
    clientId: readMeta("google-drive-client-id", defaults.clientId),
    apiKey: readMeta("google-drive-api-key", defaults.apiKey),
    appId: readMeta("google-drive-app-id", defaults.appId),
  };
}
