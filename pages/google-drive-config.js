/** OAuth Client ID и ключ Picker из meta-тегов страницы. */

export function readGoogleDrivePageConfig(doc = document) {
  const readMeta = (name) => doc.querySelector(`meta[name="${name}"]`)?.getAttribute("content")?.trim() ?? "";
  return {
    clientId: readMeta("google-drive-client-id"),
    apiKey: readMeta("google-drive-api-key"),
    appId: readMeta("google-drive-app-id"),
  };
}