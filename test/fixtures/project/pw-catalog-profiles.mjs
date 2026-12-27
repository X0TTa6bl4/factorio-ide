import { check } from "../workers/observe.mjs";
import { CATALOG_PAIR_PATHS } from "./pw-catalog-meta.mjs";
import { exact } from "./pw-product-expectations.mjs";

export async function assertCatalog(env, profile, offset = 0) {
  const requests = (await env.probe("Project", "catalog")).slice(offset);
  for (const path of Object.values(CATALOG_PAIR_PATHS[profile])) {
    const found = requests.find((entry) => entry.path === env.prefix + "/" + path);
    check(found, "Worker не загрузил " + path);
    exact(found.method, "GET", path);
    exact(found.status, 200, path);
  }
  return requests;
}

export async function damageCandidate(env, mode) {
  const path = CATALOG_PAIR_PATHS["space-age"][mode === "missing" ? "qualities" : "main"];
  const before = (await env.probe("Project", "catalog")).length;
  await env.probe("Project", "spoil", { file: path, fault: mode });
  return async () => {
    const gets = (await env.probe("Project", "catalog")).slice(before);
    const hit = gets.find((entry) => entry.path === env.prefix + "/" + path && entry.fault === mode);
    check(hit, "нарушение только при загрузке кандидата " + path);
    if (mode === "profile") exact(hit.original, "space-age", "исходный профиль");
    return hit;
  };
}
