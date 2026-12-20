#!/usr/bin/env node
/** Строка inventory ↔ static case ↔ executable title (test:full) + строки «Вне пилота». */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const inventoryPath = path.resolve(here, "../../pilot-test-inventory.md");
const registry = JSON.parse(readFileSync(path.join(here, "discovery-registry.json"), "utf8"));
const executable = JSON.parse(readFileSync(path.join(here, "discovery-executable.json"), "utf8"));

const passTitles = new Set(executable.testFull.rows.filter((r) => r.status === "pass").map((r) => r.title));

function casesForFile(filePath) {
  const norm = filePath.replace(/^(\.\.\/)+/, "").replace(/^\.\.\/\.\.\/\.\.\//, "");
  const hit = registry.files.find((f) => f.file.endsWith(norm.replace(/^\//, "")) || norm.endsWith(f.file));
  return hit?.cases ?? [];
}

function registryMetaForFile(filePath) {
  const norm = filePath.replace(/^(\.\.\/)+/, "").replace(/^\.\.\/\.\.\/\.\.\//, "");
  return registry.files.find((f) => f.file.endsWith(norm.replace(/^\//, "")) || norm.endsWith(f.file)) ?? null;
}

function modeForFile(meta) {
  if (!meta) return null;
  if (meta.hooks?.playwrightPreload || meta.hooks?.fastAnalysisLocal) return "test-preload";
  if (meta.level === "unit") return "node-unit";
  return meta.environment ?? null;
}

function splitLevelProperty(text) {
  const trimmed = text.trim();
  const dot = trimmed.indexOf(". ");
  if (dot <= 0) return { level: trimmed, property: "" };
  return { level: trimmed.slice(0, dot), property: trimmed.slice(dot + 2) };
}

const rows = [];
const lines = readFileSync(inventoryPath, "utf8").split("\n");
let currentFile = "";
let section = "";

for (const line of lines) {
  const fileHdr = line.match(/^### (test\/[^\s]+)/);
  if (fileHdr) currentFile = fileHdr[1];
  if (line.startsWith("## ")) section = line.slice(3).trim();

  const special = line.match(/^\| \[([^\]]+)\]\(([^)]+)\) \| ([^|]+) \| ([^|]+) \|$/);
  if (special && line.includes("../../../test/")) {
    const [, label, link, taskCell, levelCol] = special;
    const fileFromLink = link.match(/(test\/[^#]+|ui\/[^#]+|dev\/[^#]+)/)?.[1] ?? label;
    const { level, property } = splitLevelProperty(levelCol);
    const meta = registryMetaForFile(fileFromLink);
    rows.push({
      inventoryCase: label,
      file: fileFromLink,
      consumerFile: fileFromLink,
      task: taskCell.match(/(\d{4})/)?.[1] ?? taskCell.trim(),
      fate: taskCell.includes("переписан") ? "Переписан" : "Потребитель",
      pilotScope: taskCell.includes("пилота") ? "outside" : "consumer",
      owner: taskCell.trim(),
      level,
      mode: modeForFile(meta) ?? (fileFromLink.includes("performance") ? "manual-docker" : "registry"),
      property,
      staticTitle: null,
      executableTitle: null,
      inTestFullPass: false,
      route: property,
    });
    continue;
  }

  if (!line.startsWith("| [")) continue;
  const m = line.match(/\| \[([^\]]+)\]\(([^)]+)\) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|/);
  if (!m) continue;
  const [, caseTitle, link, taskRef, fate, levelCol] = m;
  const fileFromLink = link.match(/(test\/[^#]+)/)?.[1] ?? currentFile;
  const taskId = taskRef.match(/(\d{4})/)?.[1] ?? (taskRef.includes("—") ? null : taskRef.trim());
  const { level, property } = splitLevelProperty(levelCol);
  const meta = registryMetaForFile(fileFromLink);
  const staticCases = casesForFile(fileFromLink);
  const staticMatch = staticCases.find((c) => c.title.includes(caseTitle.slice(0, 40)) || caseTitle.includes(c.title.slice(0, 40)));
  const execMatch = [...passTitles].find((t) => t.includes(caseTitle.slice(0, 35)) || caseTitle.includes(t.slice(0, 35)));
  const outOfPilot = fate.trim() === "Вне пилота";
  rows.push({
    inventoryCase: caseTitle,
    file: fileFromLink,
    task: taskId,
    fate: fate.trim(),
    pilotScope: outOfPilot ? "outside" : "assigned",
    owner: outOfPilot ? "вне пилота" : taskId,
    level,
    mode: modeForFile(meta),
    property,
    staticTitle: staticMatch?.title ?? null,
    executableTitle: execMatch ?? null,
    inTestFullPass: execMatch ? true : passTitles.has(caseTitle) || [...passTitles].some((t) => t === caseTitle),
    route: outOfPilot ? property : undefined,
    section,
  });
}

const legacy = registry.legacyOutsidePilot.map((row) => {
  const fileCases = registry.files.find((f) => f.file === row.file)?.cases ?? [];
  const staticCases = fileCases.filter((c) => !c.skip).map((c) => c.title);
  const cases = (row.cases?.length ? row.cases : staticCases).filter(
    (title) => title && !String(title).includes("discovery в registry"),
  );
  return {
    ...row,
    cases,
    staticCases: staticCases.length ? staticCases : cases,
  };
});

const outside = rows.filter((r) => r.pilotScope === "outside");
const assigned = rows.filter((r) => r.pilotScope === "assigned" || r.pilotScope === "consumer");

writeFileSync(
  path.join(here, "contract-crosswalk-inventory.json"),
  `${JSON.stringify({
    capturedAt: new Date().toISOString(),
    rowCount: rows.length,
    assignedCount: assigned.length,
    outsidePilotCount: outside.length,
    rows,
    legacy,
  }, null, 2)}\n`,
);

const trainZero = rows.filter((r) => r.inventoryCase.includes("TrainZero"));
const md = [
  "# BASE-03: crosswalk по строкам inventory",
  "",
  `Строк inventory: **${rows.length}** (назначено пилоту: ${assigned.length}, вне пилота: ${outside.length}). Артефакт: [contract-crosswalk-inventory.json](./contract-crosswalk-inventory.json).`,
  "",
  "## TrainZero → 0010",
  "",
  ...trainZero.map((r) => `- ${r.inventoryCase} → задача **${r.task ?? "—"}**, exec: \`${r.executableTitle ?? "—"}\``),
  "",
  "## Вне пилота",
  "",
  ...outside.slice(0, 12).map((r) => `- ${r.file}: ${r.inventoryCase.slice(0, 72)}… — ${r.property.slice(0, 80)}`),
  outside.length > 12 ? `- … ещё ${outside.length - 12} строк в JSON` : "",
  "",
  "## Legacy вне пилота (кейсы)",
  "",
  ...legacy.map((l) => {
    const preview = (l.cases ?? []).slice(0, 2).join("; ");
    const more = (l.cases?.length ?? 0) > 2 ? ` … всего ${l.cases.length} кейсов` : "";
    return `- **${l.file}** (${l.owner}): ${preview}${more} — запуск: ${l.route}; снятие: ${l.retirementRoute ?? "—"}`;
  }),
  "",
].join("\n");
writeFileSync(path.join(here, "contract-crosswalk.md"), `${md}\n`);
console.log(`crosswalk rows=${rows.length} assigned=${assigned.length} outside=${outside.length}`);