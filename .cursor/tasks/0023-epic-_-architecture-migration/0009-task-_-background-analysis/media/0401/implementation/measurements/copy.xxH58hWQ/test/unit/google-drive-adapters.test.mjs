import assert from "node:assert/strict";
import test from "node:test";
import {
  createBrowserAccountProfile,
  createBrowserFolderPicker,
  createBrowserGoogleAuth,
} from "../../pages/google-drive-adapters.js";

function pickerDouble(events) {
  const state = { callback: null, visible: false };
  const view = {
    document: {
      querySelector: () => ({ dataset: { loaded: "true" } }),
      createElement: () => ({ dataset: {}, addEventListener() {} }),
      head: { append() {} },
    },
    gapi: {
      load(_name, options) {
        options.callback();
      },
    },
    google: {
      picker: {
        Action: { PICKED: "picked", CANCEL: "cancel", LOADED: "loaded" },
        ViewId: { FOLDERS: "folders" },
        DocsView: class {
          setIncludeFolders() { return this; }
          setSelectFolderEnabled() { return this; }
        },
        PickerBuilder: class {
          setOAuthToken() { return this; }
          setDeveloperKey() { return this; }
          addView() { return this; }
          setAppId() { return this; }
          setCallback(fn) { state.callback = fn; return this; }
          build() {
            return {
              setVisible(visible) {
                state.visible = visible;
                for (const event of events) state.callback(event);
              },
            };
          }
        },
      },
    },
  };
  return { view, state };
}

test("браузерный OAuth запрашивает идентификатор аккаунта, email и разрешения Drive", async () => {
  let requestedScopes;
  const view = {
    document: { querySelector: () => ({ dataset: { loaded: "true" } }) },
    google: {
      accounts: {
        oauth2: {
          initTokenClient({ scope }) {
            requestedScopes = scope.split(" ");
            return {
              requestAccessToken() {
                this.callback({ access_token: "test-token" });
              },
            };
          },
        },
      },
    },
  };

  await createBrowserGoogleAuth(view, "test-client").requestToken();
  assert.deepEqual(requestedScopes, [
    "openid",
    "email",
    "https://www.googleapis.com/auth/drive.file",
    "https://www.googleapis.com/auth/drive.readonly",
  ]);
});

test("профиль Google читается через UserInfo с токеном в заголовке", async () => {
  const profile = createBrowserAccountProfile({
    async fetch(url, options) {
      assert.equal(url, "https://openidconnect.googleapis.com/v1/userinfo");
      assert.equal(options.headers.Authorization, "Bearer test-token");
      return Response.json({ sub: "test-account", email: "tester@example.test" });
    },
  });

  assert.deepEqual(await profile.fetchAccount("test-token"), {
    sub: "test-account",
    email: "tester@example.test",
  });
});

test("открытие Picker не отменяет выбор: папка берётся из picked после loaded", async () => {
  const { view, state } = pickerDouble([
    { action: "loaded" },
    { action: "picked", docs: [{ id: "folder-flogic", name: "FLogic" }] },
  ]);
  const picked = await createBrowserFolderPicker(view, { apiKey: "key", appId: "app" }).pickFolder("token");
  assert.equal(state.visible, true);
  assert.deepEqual(picked, { id: "folder-flogic", label: "FLogic" });
});

test("отмена Picker после loaded возвращает пустой выбор", async () => {
  const { view } = pickerDouble([
    { action: "loaded" },
    { action: "cancel" },
  ]);
  const picked = await createBrowserFolderPicker(view, { apiKey: "key" }).pickFolder("token");
  assert.equal(picked, null);
});
