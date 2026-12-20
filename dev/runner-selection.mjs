/**
 * Выбор тестов по реестру и карте зависимостей (0023/0002/0100).
 */

const FAST_LEVELS = new Set(["unit", "module", "viewmodel", "contract"]);
const PROFILE_ISOLATED = "isolated";
const PROFILE_BROWSER = "browser";
const PROFILE_SMOKE = "performance-smoke";

function sortPaths(paths) {
  return [...new Set(paths)].sort((a, b) => a.localeCompare(b, "en"));
}

function isFastEntry(entry) {
  if (entry.executionProfile === PROFILE_BROWSER) return false;
  if (entry.executionProfile === PROFILE_SMOKE) return false;
  if (entry.executionProfile === PROFILE_ISOLATED) return false;
  return FAST_LEVELS.has(entry.level);
}

function fullDeterministicEntries(entries) {
  return entries.filter((entry) => entry.executionProfile !== PROFILE_ISOLATED);
}

function selectionResult(files, query, extra = {}) {
  const listOnly = Boolean(query.list);
  return {
    files: sortPaths(files),
    listOnly,
    ranTests: listOnly ? false : undefined,
    launchedBrowser: listOnly ? false : undefined,
    wroteReports: listOnly ? false : undefined,
    ...extra,
  };
}

export function createRunnerRegistry(entries) {
  const errors = [];
  const seen = new Set();
  const normalized = [];

  for (const raw of entries) {
    const entry = {
      ...raw,
      areas: Array.isArray(raw.areas) ? [...raw.areas] : [],
    };
    if (seen.has(entry.path)) {
      errors.push({
        path: entry.path,
        message: `Дубликат регистрации для пути ${entry.path}`,
      });
      continue;
    }
    seen.add(entry.path);
    normalized.push(entry);
  }

  const registry = {
    entries: normalized,
    byPath: new Map(normalized.map((entry) => [entry.path, entry])),
  };
  return { registry, errors };
}

export function validateRunnerRegistry(registry, options = {}) {
  const errors = [];
  const pathsOnDisk = options.pathsOnDisk ?? [];
  for (const path of pathsOnDisk) {
    if (!registry.byPath.has(path)) {
      errors.push({
        path,
        message: `Тест не зарегистрирован в реестре: ${path}`,
      });
    }
  }
  return { errors };
}

function resolveChangedSelection(changed, dependencyMap, entries) {
  const unknown = changed.filter((path) => !Object.hasOwn(dependencyMap, path));
  if (unknown.length > 0) {
    const files = fullDeterministicEntries(entries).map((entry) => entry.path);
    const label = unknown.join(", ");
    return {
      files,
      reason: `Неизвестный изменённый путь (${label}): полный детерминированный набор`,
    };
  }

  const files = [];
  for (const path of changed) {
    const impact = dependencyMap[path];
    files.push(impact.producer, ...impact.contracts, ...impact.consumers);
  }
  return { files };
}

export function selectRunnerTests(registry, query = {}, dependencyMap = {}) {
  const { entries } = registry;

  if (query.changed?.length) {
    const { files, reason } = resolveChangedSelection(query.changed, dependencyMap, entries);
    return selectionResult(files, query, reason ? { reason } : {});
  }

  if (query.suite === "fast") {
    return selectionResult(
      entries.filter(isFastEntry).map((entry) => entry.path),
      query,
    );
  }

  if (query.suite === "full") {
    return selectionResult(
      fullDeterministicEntries(entries).map((entry) => entry.path),
      query,
    );
  }

  if (query.files?.length) {
    const selected = [...new Set(query.files)].filter((path) => registry.byPath.has(path));
    return selectionResult(selected, query);
  }

  let pool = entries;
  if (query.levels?.length) {
    const levels = new Set(query.levels);
    pool = pool.filter((entry) => levels.has(entry.level));
  }
  if (query.areas?.length) {
    const areas = new Set(query.areas);
    pool = pool.filter((entry) => entry.areas.some((area) => areas.has(area)));
  }
  return selectionResult(
    pool.map((entry) => entry.path),
    query,
  );
}