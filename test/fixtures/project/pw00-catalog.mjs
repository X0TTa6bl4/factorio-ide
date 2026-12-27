import { openCatalogVersion } from "./pw-catalog-open.mjs";

export async function openBaseCatalog(prefix = "") {
  return { version: await openCatalogVersion(prefix, "base") };
}
