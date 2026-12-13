import assert from "node:assert/strict";
import { test } from "node:test";
import { readGoogleDrivePageConfig } from "../../pages/google-drive-config.js";

function documentAt(origin, metadata = {}) {
  return {
    location: { origin },
    querySelector(selector) {
      const name = selector.match(/^meta\[name="([^"]+)"\]$/)[1];
      return Object.hasOwn(metadata, name) ? { getAttribute: () => metadata[name] } : null;
    },
  };
}

test("читает браузерную конфигурацию на GitHub Pages", () => {
  const config = readGoogleDrivePageConfig(documentAt("https://x0tta6bl4.github.io"));

  assert.match(config.clientId, /^1046847949746-[a-z0-9]+\.apps\.googleusercontent\.com$/);
  assert.match(config.apiKey, /^AIza[\w-]+$/);
  assert.equal(config.appId, "1046847949746");
});

test("на другом origin конфигурация задаётся meta-тегами", () => {
  const origin = "http://127.0.0.1:4173";
  assert.deepEqual(readGoogleDrivePageConfig(documentAt(origin)), {
    clientId: "",
    apiKey: "",
    appId: "",
  });
  assert.deepEqual(readGoogleDrivePageConfig(documentAt(origin, {
    "google-drive-client-id": " local-client ",
    "google-drive-api-key": " local-key ",
    "google-drive-app-id": " 123 ",
  })), {
    clientId: "local-client",
    apiKey: "local-key",
    appId: "123",
  });
});
