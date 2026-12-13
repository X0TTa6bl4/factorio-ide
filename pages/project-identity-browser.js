/** Сессия идентичности проекта в браузере. */

import { createProjectIdentitySession } from "../src/project-identity.js";
import { browserDraftAccess } from "./browser-storage.js";

export function browserProjectIdentity(view = globalThis, pathname = view.location?.pathname ?? "/") {
  const access = browserDraftAccess(view);
  return createProjectIdentitySession({
    local: access.local,
    localError: access.localError,
    pathname,
  });
}