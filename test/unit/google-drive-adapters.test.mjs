import assert from "node:assert/strict";
import test from "node:test";
import { createBrowserAccountProfile, createBrowserGoogleAuth } from "../../pages/google-drive-adapters.js";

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
