/** Монтирование синхронизации проекта с Google Диском в редакторе. */

import { deploymentId } from "../src/draft-store.js";
import { createDriveProjectSync } from "../src/drive-project-sync.js";
import { browserDraftAccess } from "./browser-storage.js";
import { resolveDriveServices } from "./cloud-settings.js";
import { showDriveConflictDialog } from "./drive-conflict-dialog.js";

export function installDriveProjectSync(view, options = {}) {
  const doc = view.document;
  if (doc.flDriveProjectSync) return doc.flDriveProjectSync;

  const identitySession = options.identitySession ?? doc.flProjectIdentity;
  if (!identitySession) return null;

  const { connection, bindingSession } = resolveDriveServices(view, {
    bindingSession: options.bindingSession,
    access: options.access,
    pathname: options.pathname,
  });
  doc.flGoogleDriveConnection = connection;

  const sync = createDriveProjectSync({
    identitySession,
    bindingSession,
    connection,
    local: options.access?.local ?? browserDraftAccess(view).local,
    deploymentPath: deploymentId(options.pathname ?? view.location.pathname),
    fetch: (url, init) => view.fetch(url, init),
    schedule: (fn, ms) => view.setTimeout(fn, ms),
    cancel: (id) => view.clearTimeout(id),
    onConflict: async () => showDriveConflictDialog(doc),
    onApplyRemote: options.onApplyRemote ?? (async () => {}),
    delay: options.delay,
  });

  doc.flDriveProjectSync = sync;
  return sync;
}