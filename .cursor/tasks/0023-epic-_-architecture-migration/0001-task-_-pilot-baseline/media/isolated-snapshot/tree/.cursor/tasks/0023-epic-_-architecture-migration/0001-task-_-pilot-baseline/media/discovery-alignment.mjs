/** Сверка discovery registry ↔ executable с объяснёнными runtime-именами (BASE-01.02). */

import { readFileSync } from "node:fs";
import path from "node:path";

export function loadRuntimeOnlyTitles(discoveryDeltaPath) {
  const md = readFileSync(discoveryDeltaPath, "utf8");
  const chunk = md.split("## Имена только в runtime")[1]?.split("##")[0] ?? "";
  return chunk
    .split("\n")
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2).trim())
    .filter(Boolean);
}

export function registryCaseTitles(registry) {
  const titles = [];
  for (const file of registry.files ?? []) {
    for (const c of file.cases ?? []) titles.push(c.title);
  }
  return titles;
}

export function executablePassTitles(executable) {
  return executable.testFull?.rows?.filter((r) => r.status === "pass").map((r) => r.title) ?? [];
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Runtime PAINT-01 ~500 start → шаблон PAINT-01 ${label} в registry. */
export function registryCoversExecutableTitle(title, registryTitles) {
  if (registryTitles.includes(title)) return true;
  const runtimeOnly = title.match(/^PAINT-01 ~(\d+) (start|middle|end):/u);
  if (runtimeOnly) {
    const phase = runtimeOnly[2];
    return registryTitles.some((t) => t.includes("PAINT-01 ${label}") && t.includes(phase));
  }
  const paint03 = title.match(/^PAINT-03 (\d+) px:/u);
  if (paint03) {
    return registryTitles.some((t) => t.startsWith("PAINT-03") && t.includes("px"));
  }
  return false;
}

export function unexplainedExecutableGaps(executableTitles, registryTitles, runtimeOnlyTitles) {
  const runtimeSet = new Set(runtimeOnlyTitles);
  return executableTitles.filter(
    (title) => !runtimeSet.has(title) && !registryCoversExecutableTitle(title, registryTitles),
  );
}

export function loadDiscoveryAlignmentInputs(here) {
  const deltaPath = path.join(here, "discovery-delta.md");
  return {
    runtimeOnlyTitles: loadRuntimeOnlyTitles(deltaPath),
    registry: JSON.parse(readFileSync(path.join(here, "discovery-registry.json"), "utf8")),
    executable: JSON.parse(readFileSync(path.join(here, "discovery-executable.json"), "utf8")),
    repro: JSON.parse(readFileSync(path.join(here, "discovery-repro.json"), "utf8")),
  };
}