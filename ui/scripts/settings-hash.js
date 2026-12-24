const HASH_PREFIX = "#settings";

export function parseSettingsHash(hash) {
  const raw = typeof hash === "string" ? hash : "";
  if (raw === HASH_PREFIX || raw === `${HASH_PREFIX}/`) return { open: true, section: "editor" };
  if (raw === `${HASH_PREFIX}/editor`) return { open: true, section: "editor" };
  if (raw === `${HASH_PREFIX}/cloud`) return { open: true, section: "cloud" };
  return { open: false, section: "editor" };
}
