/** Устарело: используйте playwright-session.mjs и shell-harness.mjs */
export { withAppBrowser, withUiServer } from "./playwright-session.mjs";
export {
  hostA,
  hostB,
  mountDualShell,
  openCatalogDocument,
  readNodeJournal,
  remountShellInstance,
  confirmIconCaller,
  documentDialog,
} from "./shell-harness.mjs";