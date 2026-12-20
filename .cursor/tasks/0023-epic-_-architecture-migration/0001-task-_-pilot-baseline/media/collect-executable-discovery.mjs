#!/usr/bin/env node
/** Исполняемый discovery из журналов spec + привязка pass к файлу (порядок test:full). */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { assignExecutablePasses } from "./discovery-alignment.mjs";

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
const { assignments, consumedPassCount, totalPassCount, mismatch } = assignExecutablePasses(staticRegistry, full.rows);

for (let i = 0; i < full.rows.length; i += 1) {
  const row = full.rows[i];
  if (row.status !== "pass") continue;
  const hit = assignments.find((a) => a.logIndex === i);
  if (hit) row.file = hit.file;
}

const staticTitles = new Set();
for (const file of staticRegistry.files) {
  for (const row of file.cases) staticTitles.add(row.title);
}

const executedTitles = new Set(full.rows.filter((r) => r.status === "pass").map((r) => r.title));
const onlyRuntime = [...executedTitles].filter((title) => !staticTitles.has(title)).sort();
const onlyStatic = [...staticTitles].filter((title) => !executedTitles.has(title)).sort();

const falsePositiveStatic = [
  {
    file: "test/unit/editor/event-editing.test.mjs",
    title: "aa",
    lines: [155],
    reason: "RegExp.prototype.test('aa'), не node:test",
  },
  {
    file: "test/unit/editor/event-editing.test.mjs",
    title: "an  b",
    lines: [149, 152],
    reason: "RegExp.prototype.test(`a\\n  b`), не node:test",
  },
];

const templateStaticOnly = onlyStatic.filter((t) => t.includes("${"));
const staticRawCaseCount = staticRegistry.discovery.rawCaseCountBeforeFilter
  ?? staticRegistry.discovery.totalCases;
const falsePositiveCount = staticRegistry.discovery.falsePositiveRegexTestCount ?? 0;
const executablePassCount = full.summary?.pass ?? full.rows.filter((r) => r.status === "pass").length;
const runtimeOnlyCount = onlyRuntime.length;
const templateCount = templateStaticOnly.length;

const paintRuntime = onlyRuntime.filter((t) => t.startsWith("PAINT-"));
const trainZero = full.rows.filter((r) => r.title.includes("TrainZero"));
const parseConfigComment = full.rows.filter((r) => r.title.includes("parseConfiguration"));
const globalSections = full.rows.filter((r) => r.title.includes("сквозной сценарий глобальных"));

const deltaExplain = {
  staticCaseCount: staticRegistry.discovery.totalCases,
  staticRawCaseCount,
  falsePositiveRegexTestCount: falsePositiveCount,
  falsePositiveStatic: falsePositiveStatic.map((r) => r.title),
  falsePositiveStaticDetail: falsePositiveStatic,
  executedPassCount: executablePassCount,
  delta: executablePassCount - staticRegistry.discovery.totalCases,
  balanceFormula:
    `${staticRawCaseCount} − ${falsePositiveCount} − ${templateCount} + ${runtimeOnlyCount} = ${executablePassCount}`,
  onlyInRuntime: onlyRuntime,
  onlyInStaticNotInFull: onlyStatic.slice(0, 60),
  parameterizedTemplatesOnly: templateStaticOnly,
  assignment: {
    consumedPassCount,
    totalPassCount,
    fullyConsumed: consumedPassCount === totalPassCount,
    mismatch,
  },
  buckets: {
    paintParameterized: paintRuntime,
    trainZero: trainZero.map((r) => r.title),
    parseConfigurationTests: parseConfigComment.map((r) => r.title),
    globalSectionsLong: globalSections.map((r) => r.title),
    note:
      "Статика: прямые test(\"…\") и шаблоны ${}; ложные .test( исключены collector; journal test:full — источник истины.",
  },
};

const payload = {
  capturedAt: new Date().toISOString(),
  sources: [path.basename(fullSource), "targeted-browser.log"].filter(Boolean),
  testFull: full,
  targetedBrowser: targeted,
  deltaExplain,
  passAssignments: assignments,
};

writeFileSync(path.join(here, "discovery-executable.json"), `${JSON.stringify(payload, null, 2)}\n`);

const deltaMd = `# ${staticRegistry.discovery.totalCases} static vs ${executablePassCount} executed

| Слой | Число |
|---|---:|
| Файловый discovery (\`discovery-registry.json\`), после фильтра \`.test(\` | ${staticRegistry.discovery.totalCases} node:test объявлений |
| Сырой collector (до фильтра RegExp.test) | ${staticRawCaseCount} |
| Ложные \`RegExp.prototype.test\` (не node:test) | ${falsePositiveCount} |
| Шаблоны только в статике (\`\${…}\`) | ${templateCount} |
| Исполняемый test:full | ${executablePassCount} pass (источник: ${existsSync(isolatedFull) ? "изолированная копия" : "host"}) |
| Targeted browser | ${targeted.summary?.pass ?? targeted.rows.filter((r) => r.status === "pass").length} pass |

## Баланс имён

\`${deltaExplain.balanceFormula}\`

- **Статика минус ложные:** ${staticRawCaseCount} − ${falsePositiveCount} = ${staticRegistry.discovery.totalCases} реальных объявлений node:test.
- **Минус шаблоны:** не исполняются под шаблонным title (раскрываются в runtime).
- **Плюс runtime-only:** параметризация и циклы for-of, см. список ниже.

## Ложные static (исключены collector)

${falsePositiveStatic.map((r) => `- \`${r.file}\` L${r.lines.join("/")}: \`${r.title}\` — ${r.reason}`).join("\n")}

## Шаблоны только в static (\`${templateCount}\`)

${templateStaticOnly.map((t) => `- ${t}`).join("\n")}

## Имена только в runtime (${onlyRuntime.length})

${onlyRuntime.map((t) => `- ${t}`).join("\n")}

## Ключевые кейсы

- **TrainZero (inventory → 0010):** ${trainZero.map((r) => r.title).join("; ") || "—"}
- **parseConfiguration:** ${parseConfigComment.map((r) => r.title).join("; ") || "—"}
- **PAINT параметризованные:** ${paintRuntime.length} заголовков
- **Дубль заголовка:** «пробел перед переносимой скобкой…» → \`event-page.test.mjs\` и \`events-editor-ui.test.mjs\` (кратность 2)
- **Глобальные сети:** ${globalSections.map((r) => r.title).join("; ") || "—"}

См. [discovery-executable.json](./discovery-executable.json).
`;

writeFileSync(path.join(here, "discovery-delta.md"), deltaMd);
console.log(
  `executable pass=${executablePassCount} static=${staticRegistry.discovery.totalCases} runtime-only=${onlyRuntime.length} assigned=${consumedPassCount}/${totalPassCount}`,
);