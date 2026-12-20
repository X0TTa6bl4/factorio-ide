#!/usr/bin/env node
/** Wall-серии на изолированной копии. --metadata-only / --retargeted-run=1 без пересъёмки full и run 2/3. */

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, openSync, closeSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const isoTree = path.join(here, "isolated-snapshot", "tree");
const targetedList = ".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/targeted-browser-list.txt";
const includeFull = process.argv.includes("--full") || process.env.BASELINE_REQUIRE_3X_FULL === "1";
const skipTargeted = process.argv.includes("--skip-targeted");
const metadataOnly = process.argv.includes("--metadata-only");
const retargetArg = process.argv.find((a) => /^--retargeted-run=/u.test(a) || /^--targeted-run=/u.test(a));
const retargetRun = retargetArg ? Number(retargetArg.split("=")[1]) : null;
const seriesPath = path.join(here, "wall-time-isolated-series.json");
const uid = spawnSync("id", ["-u"], { encoding: "utf8" }).stdout.trim();
const gid = spawnSync("id", ["-g"], { encoding: "utf8" }).stdout.trim();
const image = "f-logic-dev:1.56.1";

function captureDockerPs() {
  const result = spawnSync("docker", ["ps", "--no-trunc"], { encoding: "utf8" });
  return {
    capturedAt: new Date().toISOString(),
    exitCode: result.status ?? 1,
    text: `${result.stdout ?? ""}${result.stderr ?? ""}`.trim(),
  };
}

function docker(args, logPath, dockerPsBefore) {
  const cmd = [
    "docker", "run", "--rm", "--init", "--ipc=host",
    "--user", `${uid}:${gid}`,
    "-e", "HOME=/tmp",
    "-e", "npm_config_cache=/tmp/npm-cache",
    "-e", "F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json",
    "-v", `${isoTree}:/workspace`,
    "-w", "/workspace",
    image,
    ...args,
  ];
  const fd = openSync(logPath, "w");
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const result = spawnSync(cmd[0], cmd.slice(1), { stdio: ["ignore", fd, fd] });
  closeSync(fd);
  return {
    wallSeconds: Math.round((Date.now() - t0) / 10) / 100,
    exitCode: result.status ?? 1,
    logPath,
    intervalStartedAt: startedAt,
    intervalEndedAt: new Date().toISOString(),
    dockerPsBefore,
    chromiumDockerInvocations: 1,
    browserContextsPerInvocation: "playwright.launch ×1 на docker run (runner внутри)",
  };
}

function parseSummary(logPath) {
  const text = readFileSync(logPath, "utf8");
  return {
    pass: Number(text.match(/ℹ pass (\d+)/)?.[1] ?? 0),
    fail: Number(text.match(/ℹ fail (\d+)/)?.[1] ?? 0),
    durationMs: Number(text.match(/ℹ duration_ms ([\d.]+)/)?.[1] ?? 0),
  };
}

function enrichSeriesRow(row, defaults = {}) {
  return {
    chromiumDockerInvocations: 1,
    browserContextsPerInvocation: "playwright.launch ×1 на docker run",
    ...defaults,
    ...row,
    chromiumDockerInvocations: row.chromiumDockerInvocations ?? defaults.chromiumDockerInvocations ?? 1,
    browserContextsPerInvocation: row.browserContextsPerInvocation ?? defaults.browserContextsPerInvocation,
    intervalStartedAt: row.intervalStartedAt ?? defaults.intervalStartedAt ?? null,
    intervalEndedAt: row.intervalEndedAt ?? defaults.intervalEndedAt ?? null,
  };
}

const previous = existsSync(seriesPath) ? JSON.parse(readFileSync(seriesPath, "utf8")) : {};
const dockerPsBefore = captureDockerPs();

const runDir = path.join(isoTree, "dev/artifacts/pilot-baseline-0023-runs");
mkdirSync(runDir, { recursive: true });

let targetedSeries = (previous.targetedSeries ?? []).map((r) => enrichSeriesRow(r));
let fullSeries = (previous.fullSeries ?? []).map((r) => enrichSeriesRow(r));

if (retargetRun != null && Number.isInteger(retargetRun) && retargetRun >= 1 && retargetRun <= 3) {
  const ps = captureDockerPs();
  const logPath = path.join(runDir, `targeted-run${retargetRun}.log`);
  const row = docker(["node", "dev/run-targeted-browser.mjs", targetedList], logPath, ps);
  const summary = parseSummary(logPath);
  const fresh = enrichSeriesRow({
    run: retargetRun,
    source: "isolated-copy-retarget",
    ...row,
    ...summary,
    integrity: summary.pass >= 161 && summary.fail === 0 ? "ok" : "damaged",
  });
  const others = targetedSeries.filter((r) => r.run !== retargetRun);
  targetedSeries = [...others, fresh].sort((a, b) => a.run - b.run);
} else if (metadataOnly) {
  // preserve series
} else if (skipTargeted && targetedSeries.length) {
  // preserve
} else if (!metadataOnly && retargetRun == null) {
  targetedSeries = [];
  for (let run = 1; run <= 3; run += 1) {
    const ps = captureDockerPs();
    const logPath = path.join(runDir, `targeted-run${run}.log`);
    const row = docker(["node", "dev/run-targeted-browser.mjs", targetedList], logPath, ps);
    targetedSeries.push(enrichSeriesRow({ run, source: "isolated-copy", ...row, ...parseSummary(logPath) }));
  }
}

if (includeFull) {
  fullSeries = [];
  for (let run = 1; run <= 3; run += 1) {
    const ps = captureDockerPs();
    const logPath = path.join(runDir, `test-full-run${run}.log`);
    const row = docker(["node", "dev/commands.mjs", "test:full"], logPath, ps);
    const summary = parseSummary(logPath);
    fullSeries.push(enrichSeriesRow({ run, source: "isolated-copy-test-full", ...row, ...summary }));
    if (summary.fail > 0 || summary.pass < 1160) {
      console.error(`test:full run ${run}: pass=${summary.pass} fail=${summary.fail}`);
      process.exit(1);
    }
  }
} else if (fullSeries.length < 3) {
  if (!previous.fullSeries?.length) {
    console.error("Сохранённые 3× full отсутствуют");
    process.exit(1);
  }
  fullSeries = previous.fullSeries.map((r) => enrichSeriesRow(r));
}

function seriesStats(rows, key) {
  const values = rows.map((r) => r[key]).filter((v) => typeof v === "number");
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const p95 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)];
  return { n: values.length, median, p95, max: Math.max(...values), values };
}

const dockerPsAfter = captureDockerPs();
const chromiumDockerInvocations = {
  targeted: targetedSeries.reduce((n, r) => n + (r.chromiumDockerInvocations ?? 0), 0),
  full: fullSeries.reduce((n, r) => n + (r.chromiumDockerInvocations ?? 0), 0),
};

const out = {
  ...previous,
  capturedAt: new Date().toISOString(),
  isolatedTree: isoTree,
  artifactsRoot: "dev/artifacts/pilot-baseline-0023-runs (inside isolated tree only)",
  runTelemetry: {
    dockerPsBefore,
    dockerPsAfter,
    chromiumDockerInvocations,
    browserContextsNote: "chromiumDockerInvocations на уровне docker run; контексты — внутри runner.",
    metadataOnly: metadataOnly || false,
    retargetedRun: retargetRun,
  },
  fullSeries,
  targetedSeries,
  wallSecondsSummary: {
    targeted: seriesStats(targetedSeries, "wallSeconds"),
    full: seriesStats(fullSeries, "wallSeconds"),
  },
};

writeFileSync(seriesPath, `${JSON.stringify(out, null, 2)}\n`);

writeFileSync(path.join(here, "wall-time-full-host.json"), `${JSON.stringify({
  series: fullSeries,
  protocolNote: "Для трёх полных серий на одном снимке запустите этот скрипт с --full в изолированной копии.",
}, null, 2)}\n`);

console.log(JSON.stringify({
  targetedWall: targetedSeries.map((r) => r.wallSeconds),
  fullWall: fullSeries.map((r) => r.wallSeconds),
  telemetry: out.runTelemetry?.dockerPsBefore?.capturedAt,
  retargetedRun: retargetRun,
}));