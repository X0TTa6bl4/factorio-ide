#!/usr/bin/env node
/** Исполняемый discovery из журналов spec (полные заголовки, включая «(» в тексте). */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** spec: `✔ title (12.3ms)` — тайминг только в конце строки. */
function parseSpecTitle(line) {
  const pass = line.match(/^✔ (.+) \(([\d.]+m?s)\)\s*$/);
  if (pass) return { status: "pass", title: pass[1], duration: pass[2] };
  const fail = line.match(/^✖ (.+) \(([\d.]+m?s)\)\s*$/);
  if (fail) return { status: "fail", title: fail[1], duration: fail[2] };
  const skip = line.match(/^﹣ (.+) \(([\d.]+m?s)\)\s*$/);
  if (skip) return { status: "skip", title: skip[1], duration: skip[2] };
  return null;
}

function parseSpecLog(text, source) {
  const rows = [];
  for (const line of text.split("\n")) {
    const hit = parseSpecTitle(line);
    if (hit) rows.push({ ...hit, source });
  }
  const summary = text.match(/ℹ pass (\d+)[\s\S]*?ℹ fail (\d+)[\s\S]*?ℹ skipped (\d+)/);
  return {
    rows,
    summary: summary
      ? { pass: Number(summary[1]), fail: Number(summary[2]), skipped: Number(summary[3]) }
      : null,
  };
}

function readLog(preferred, fallback) {
  if (existsSync(preferred)) return readFileSync(preferred, "utf8");
  return readFileSync(fallback, "utf8");
}

const isolatedFull = path.join(here, "isolated-snapshot/tree/dev/artifacts/pilot-baseline-0023-runs/test-full-isolated-final.log");
const hostFull = path.join(here, "test-full.log");
const fullSource = existsSync(isolatedFull) ? isolatedFull : hostFull;
const full = parseSpecLog(readLog(fullSource, hostFull), existsSync(isolatedFull) ? "isolated-copy-test:full" : "host-test:full");

const targetedLog = path.join(here, "targeted-browser.log");
const targeted = existsSync(targetedLog)
  ? parseSpecLog(readFileSync(targetedLog, "utf8"), "targeted-browser")
  : { rows: [], summary: null };

const staticRegistry = JSON.parse(readFileSync(path.join(here, "discovery-registry.json"), "utf8"));
const staticTitles = new Set();
for (const file of staticRegistry.files) {
  for (const row of file.cases) staticTitles.add(row.title);
}

const executedTitles = new Set(full.rows.filter((r) => r.status === "pass").map((r) => r.title));
const onlyRuntime = [...executedTitles].filter((title) => !staticTitles.has(title)).sort();
const onlyStatic = [...staticTitles].filter((title) => !executedTitles.has(title)).sort();

const paintRuntime = onlyRuntime.filter((t) => t.startsWith("PAINT-"));
const trainZero = full.rows.filter((r) => r.title.includes("TrainZero"));
const parseConfigComment = full.rows.filter((r) => r.title.includes("parseConfiguration"));
const globalSections = full.rows.filter((r) => r.title.includes("сквозной сценарий глобальных"));

const deltaExplain = {
  staticCaseCount: staticRegistry.discovery.totalCases,
  executedPassCount: full.summary?.pass ?? full.rows.filter((r) => r.status === "pass").length,
  delta: (full.summary?.pass ?? 0) - staticRegistry.discovery.totalCases,
  onlyInRuntime: onlyRuntime,
  onlyInStaticNotInFull: onlyStatic.slice(0, 60),
  buckets: {
    paintParameterized: paintRuntime,
    trainZero: trainZero.map((r) => r.title),
    parseConfigurationTests: parseConfigComment.map((r) => r.title),
    globalSectionsLong: globalSections.map((r) => r.title),
    note: "Статика раскрывает прямые test(\"…\") и шаблоны; for-of с test(`…${…}`) остаётся parameterizedLoops; исполняемый journal — источник истины для test:full.",
  },
};

const payload = {
  capturedAt: new Date().toISOString(),
  sources: [path.basename(fullSource), "targeted-browser.log"].filter(Boolean),
  testFull: full,
  targetedBrowser: targeted,
  deltaExplain,
};

writeFileSync(path.join(here, "discovery-executable.json"), `${JSON.stringify(payload, null, 2)}\n`);
writeFileSync(path.join(here, "discovery-delta.md"), `# ${staticRegistry.discovery.totalCases} static vs ${full.summary?.pass ?? "?"} executed

| Слой | Число |
|---|---:|
| Файловый discovery (\`discovery-registry.json\`) | ${staticRegistry.discovery.totalCases} объявлений \`test(\` |
| Исполняемый test:full | ${full.summary?.pass ?? "?"} pass (источник: ${existsSync(isolatedFull) ? "изолированная копия" : "host"}) |
| Targeted browser | ${targeted.summary?.pass ?? targeted.rows.filter((r) => r.status === "pass").length} pass |

## Имена только в runtime (${onlyRuntime.length})

${onlyRuntime.map((t) => `- ${t}`).join("\n")}

## Ключевые кейсы

- **TrainZero (inventory → 0010):** ${trainZero.map((r) => r.title).join("; ") || "—"}
- **parseConfiguration:** ${parseConfigComment.map((r) => r.title).join("; ") || "—"}
- **PAINT параметризованные:** ${paintRuntime.length} заголовков
- **Глобальные сети:** ${globalSections.map((r) => r.title).join("; ") || "—"}

См. [discovery-executable.json](./discovery-executable.json).
`);

console.log(`executable pass=${full.summary?.pass} static=${staticRegistry.discovery.totalCases} runtime-only=${onlyRuntime.length}`);