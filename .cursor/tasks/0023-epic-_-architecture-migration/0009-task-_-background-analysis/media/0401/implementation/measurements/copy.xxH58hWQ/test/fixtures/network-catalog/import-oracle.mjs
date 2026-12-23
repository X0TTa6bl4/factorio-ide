/** Канонический URL модуля панели сетей (CAT-04.01). */

import { readFileSync } from "node:fs";
import path from "node:path";

export const NETWORK_PANEL_MODULE_URL = "/ui/widgets/network-panel/index.mjs";

const ISOLATED_REL = path.join("test", "fixtures", "network-widget", "isolated.html");
const STAND_REL = path.join("ui", "scripts", "network-catalog-stand.mjs");

const MODULE_IMPORT_RE = /from\s+"([^"]+network-panel\/index\.mjs)"/;

export function canonicalImportFromIsolated(repoRoot) {
  const html = readFileSync(path.join(repoRoot, ISOLATED_REL), "utf8");
  const match = html.match(MODULE_IMPORT_RE);
  if (!match) throw new Error("isolated.html: import createNetworkPanel not found");
  return match[1];
}

export function canonicalImportFromCatalogStandSource(repoRoot) {
  const src = readFileSync(path.join(repoRoot, STAND_REL), "utf8");
  const match = src.match(MODULE_IMPORT_RE);
  if (!match) throw new Error("network-catalog-stand.mjs: import createNetworkPanel not found");
  const relative = match[1];
  if (relative.startsWith("/")) return relative;
  if (relative.startsWith("../")) {
    return `/ui/${relative.replace(/^\.\.\//, "")}`;
  }
  return relative;
}