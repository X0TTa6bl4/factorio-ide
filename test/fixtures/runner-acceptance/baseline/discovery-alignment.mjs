/** Сверка discovery registry ↔ executable (BASE-01.02). */

import { createHash } from "node:crypto";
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

export function executablePassRows(executable) {
  return executable.testFull?.rows?.filter((r) => r.status === "pass") ?? [];
}

export function executablePassTitles(executable) {
  return executablePassRows(executable).map((r) => r.title);
}

/** Runtime PAINT-01 ~500 start → шаблон PAINT-01 ${label} ${place}: … */
export function registryCoversExecutableTitle(title, registryTitles) {
  if (registryTitles.includes(title)) return true;
  const paint01Runtime = title.match(/^PAINT-01 ~\d+ (start|middle|end):/u);
  if (paint01Runtime) {
    return registryTitles.some(
      (t) => t.includes("PAINT-01 ${label}") && t.includes("локальная правка ограничена окном"),
    );
  }
  const paint03 = title.match(/^PAINT-03 \d+ px:/u);
  if (paint03) {
    return registryTitles.some((t) => t.startsWith("PAINT-03") && t.includes("${width}") && t.includes("px"));
  }
  const runtimeProfile = title.match(/^runtime 2\.1\.24 [\w-]+:/u);
  if (runtimeProfile) {
    return registryTitles.some((t) => t.includes("runtime 2.1.24 ${profile}"));
  }
  if (title.startsWith("адресная команда даёт один тик руды на посту ")) {
    return registryTitles.some((t) => t.includes("адресная команда") && t.includes("${readyPosts"));
  }
  if (title.startsWith("очередь сдвигается по нулевой фазе таймера с периодом ")) {
    return registryTitles.some((t) => t.includes("очередь сдвигается") && t.includes("${period}"));
  }
  return false;
}

export function runtimeMatchesStaticTemplate(runtimeTitle, templateTitle) {
  if (runtimeTitle === templateTitle) return true;
  return registryCoversExecutableTitle(runtimeTitle, [templateTitle]);
}

export function isParameterizedTemplate(title) {
  return title.includes("${");
}

export function isExplainedStaticOnlyTitle(title) {
  if (isParameterizedTemplate(title)) return true;
  return false;
}

export function unexplainedStaticOnlyTitles(deltaExplain) {
  const list = deltaExplain?.onlyInStaticNotInFull ?? [];
  const falsePos = new Set(deltaExplain?.falsePositiveStatic ?? []);
  return list.filter((t) => !isExplainedStaticOnlyTitle(t) && !falsePos.has(t));
}

export function unexplainedExecutableGaps(executableTitles, registryTitles, runtimeOnlyTitles) {
  const runtimeSet = new Set(runtimeOnlyTitles);
  return executableTitles.filter(
    (title) => !runtimeSet.has(title) && !registryCoversExecutableTitle(title, registryTitles),
  );
}

export function registryMultiset(registry) {
  const map = new Map();
  for (const file of registry.files ?? []) {
    for (const c of file.cases ?? []) {
      if (c.skip || c.todo) continue;
      const key = `${file.file}\0${c.title}`;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
  }
  return map;
}

/**
 * Привязка pass к file+title: spec-лог без путей; кратность и дубли заголовков в разных файлах
 * сопоставляются по порядку registry (файлы test:full) и порядку строк ✔ в журнале.
 */
export function assignExecutablePasses(registry, passRows) {
  const passes = passRows.filter((r) => r.status === "pass");
  const logIndicesByTitle = new Map();
  for (let i = 0; i < passes.length; i += 1) {
    const title = passes[i].title;
    if (!logIndicesByTitle.has(title)) logIndicesByTitle.set(title, []);
    logIndicesByTitle.get(title).push(i);
  }
  const usedLogIndices = new Set();
  const assignments = [];
  const staticEntries = [];

  for (const fileEntry of registry.files ?? []) {
    for (const c of (fileEntry.cases ?? []).filter((row) => !row.skip && !row.todo)) {
      if (isParameterizedTemplate(c.title)) continue;
      staticEntries.push({ file: fileEntry.file, title: c.title, line: c.line });
    }
  }

  for (const entry of staticEntries) {
    const pool = logIndicesByTitle.get(entry.title) ?? [];
    const logIndex = pool.find((idx) => !usedLogIndices.has(idx));
    if (logIndex === undefined) continue;
    usedLogIndices.add(logIndex);
    assignments.push({ file: entry.file, title: entry.title, line: entry.line, logIndex });
  }

  for (const fileEntry of registry.files ?? []) {
    for (const c of (fileEntry.cases ?? []).filter((row) => !row.skip && !row.todo)) {
      if (!isParameterizedTemplate(c.title)) continue;
      for (let i = 0; i < passes.length; i += 1) {
        if (usedLogIndices.has(i)) continue;
        if (!runtimeMatchesStaticTemplate(passes[i].title, c.title)) continue;
        usedLogIndices.add(i);
        assignments.push({
          file: fileEntry.file,
          title: passes[i].title,
          line: c.line,
          logIndex: i,
        });
      }
    }
  }

  assignments.sort((a, b) => a.logIndex - b.logIndex);
  return {
    assignments,
    consumedPassCount: usedLogIndices.size,
    totalPassCount: passes.length,
    mismatch: usedLogIndices.size === passes.length ? null : { unconsumedPassCount: passes.length - usedLogIndices.size },
  };
}

export function executableMultiset(assignments) {
  const map = new Map();
  for (const a of assignments) {
    const key = `${a.file}\0${a.title}`;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

export function multisetAlignsForNonTemplates(registry, assignments) {
  const reg = registryMultiset(registry);
  const exe = executableMultiset(assignments);
  const gaps = [];
  for (const [key, regCount] of reg) {
    const title = key.split("\0")[1];
    if (isParameterizedTemplate(title)) continue;
    const exeCount = exe.get(key) ?? 0;
    if (exeCount !== regCount) gaps.push({ key, regCount, exeCount });
  }
  return gaps;
}

const DUPLICATE_TITLE_SAMPLE =
  "пробел перед переносимой скобкой не требует второго форматирования";

export function duplicateTitleCoverage(assignments, title = DUPLICATE_TITLE_SAMPLE) {
  const hits = assignments.filter((a) => a.title === title);
  const files = [...new Set(hits.map((a) => a.file))].sort();
  return {
    title,
    count: hits.length,
    files,
    expectedCount: 2,
    expectedFiles: [
      "test/browser/event-page.test.mjs",
      "test/browser/events-editor-ui.test.mjs",
    ],
    aligned:
      hits.length === 2
      && files.length === 2
      && files.every((f) => [
        "test/browser/event-page.test.mjs",
        "test/browser/events-editor-ui.test.mjs",
      ].includes(f)),
  };
}

export function detectsDuplicateTitleGap(assignments, title = DUPLICATE_TITLE_SAMPLE) {
  const full = duplicateTitleCoverage(assignments, title);
  if (!full.aligned) return true;
  const pruned = assignments.filter(
    (a) => !(a.title === title && a.file === "test/browser/event-page.test.mjs"),
  );
  return !duplicateTitleCoverage(pruned, title).aligned;
}

export function stableRegistryContentHash(registryPayload) {
  const payload = typeof registryPayload === "string"
    ? JSON.parse(registryPayload)
    : structuredClone(registryPayload);
  delete payload.capturedAt;
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export function hashRegistryFile(registryPath) {
  return stableRegistryContentHash(readFileSync(registryPath, "utf8"));
}

export function hashIsolatedSnapshotRegistry(here) {
  return hashRegistryFile(path.join(here, "discovery-registry-isolated-snapshot.json"));
}

export function loadDiscoveryAlignmentInputs(here) {
  const deltaPath = path.join(here, "discovery-delta.md");
  const executable = JSON.parse(readFileSync(path.join(here, "discovery-executable.json"), "utf8"));
  let reproIsolated = { reproMatch: false };
  try {
    reproIsolated = JSON.parse(readFileSync(path.join(here, "discovery-repro-isolated.json"), "utf8"));
  } catch {
    reproIsolated = { reproMatch: false };
  }
  return {
    runtimeOnlyTitles: loadRuntimeOnlyTitles(deltaPath),
    registry: JSON.parse(readFileSync(path.join(here, "discovery-registry.json"), "utf8")),
    executable,
    deltaExplain: executable.deltaExplain ?? {},
    reproIsolated,
  };
}