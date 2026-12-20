/** Граница страницы: геттер Storage не вызывает getItem и не бросает наружу. */

import assert from "node:assert/strict";
import test from "node:test";
import { browserDraftAccess, openBrowserStorage } from "../../../pages/browser-storage.js";

function storage() {
  return {
    reads: 0,
    getItem() {
      this.reads += 1;
      return null;
    },
    setItem() {},
  };
}

test("бросающий геттер отдаёт ошибку и не читает запись", () => {
  const session = storage();
  const view = {};
  Object.defineProperty(view, "localStorage", {
    get() {
      throw Object.assign(new Error("blocked"), { name: "SecurityError" });
    },
  });
  Object.defineProperty(view, "sessionStorage", {
    get() {
      return session;
    },
  });
  const access = browserDraftAccess(view);
  assert.equal(access.local, null);
  assert.equal(access.localError.name, "SecurityError");
  assert.equal(access.session, session);
  assert.equal(access.sessionError, null);
  assert.equal(session.reads, 0);
  const again = openBrowserStorage(view, "localStorage");
  assert.equal(again.storage, null);
  assert.equal(again.error.name, "SecurityError");
});

test("доступные хранилища передаются без подмены", () => {
  const local = storage();
  const session = storage();
  const access = browserDraftAccess({ localStorage: local, sessionStorage: session });
  assert.equal(access.local, local);
  assert.equal(access.session, session);
  assert.equal(access.localError, null);
  assert.equal(access.sessionError, null);
  assert.equal(local.reads, 0);
  assert.equal(session.reads, 0);
});
