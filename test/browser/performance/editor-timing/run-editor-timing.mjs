#!/usr/bin/env node
/** Ручной прогон матрицы замеров редакторов (не входит в test:full). */

import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../../../../dev/server.mjs";
import { checkConfiguration } from "../../../../src/config-check.js";
import { formatConfiguration } from "../../../../src/config-format.js";
import { formatEventSource } from "../../../../src/event-editing.js";
import {
  applyViewport,
  installTimingHelpers,
  measureIdleFrames,
  measureView,
  waitForConfigureEditor,
} from "./browser-measure.mjs";
import {
  EVENT_GROUPS,
  SCHEME_COMBINATORS,
  eventSource,
  lineCount,
  schemeCombinators,
} from "./fixtures.mjs";
import { buildBeforeMarkdown } from "./format-report.mjs";
import { measurePureCode, measurePureEvents } from "./pure-timing.mjs";
import { median, timings } from "./stats.mjs";
import { ISOLATED_STORAGE_INIT } from "./storage-init.mjs";

const HARNESS_VERSION = "0016-0001-2";
const DEFAULT_REPS = 7;
const QUICK_REPS = 2;

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const artifactsDir = path.join(root, "dev/artifacts/editor-timing");

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

function readArg(name) {
  const hit = process.argv.find((item) => item.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : null;
}

function hasFlag(name) {
  return process.argv.includes(name);
}

function gitSha() {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

function canonicalText(view, source) {
  const caret = { start: source.length >> 1, end: source.length >> 1 };
  if (view === "code") {
    const checked = checkConfiguration(source);
    if (checked.diagnostics?.length) {
      throw new Error(`Схема не проходит проверку: ${checked.diagnostics[0].message}`);
    }
    const formatted = formatConfiguration(source, caret, checked);
    if (!formatted.changed && formatted.text === source) {
      throw new Error("Форматирование схемы не меняет текст");
    }
    return formatted.text;
  }
  const formatted = formatEventSource(source, caret);
  if (formatted.text === source) throw new Error("Форматирование событий не меняет текст");
  return formatted.text;
}

function parseNumberList(raw, label) {
  if (!raw) return null;
  const values = raw.split(",").map((item) => Number(item.trim()));
  if (values.some((value) => !Number.isFinite(value))) {
    throw new Error(`Некорректный список ${label}: ${raw}`);
  }
  return values;
}

async function openFreshPage(browser, origin, height) {
  const context = await browser.newContext({ viewport: { width: 1280, height } });
  await context.addInitScript(ISOLATED_STORAGE_INIT);
  const page = await context.newPage();
  await page.goto(`${origin}/factorio-ide/pages/configure/`);
  await waitForConfigureEditor(page);
  await installTimingHelpers(page, origin);
  return { context, page };
}

async function main() {
  const quick = hasFlag("--quick") || process.env.EDITOR_TIMING_QUICK === "1";
  const phase = readArg("--phase") ?? "all";
  const uiMax = Number(readArg("--ui-max") ?? (quick ? 60 : 1200));
  const reps = Number(readArg("--reps") ?? (quick ? QUICK_REPS : DEFAULT_REPS));
  const attemptTimeoutMs = Number(readArg("--attempt-timeout-ms") ?? (quick ? 0 : 900_000));
  const filterSizes = parseNumberList(readArg("--sizes"), "sizes");
  const filterWidths = parseNumberList(readArg("--widths"), "widths");

  const codeSizes = (filterSizes ?? (quick ? [10] : SCHEME_COMBINATORS))
    .filter((size) => phase === "all" || phase === "code");
  const eventGroups = (filterSizes ?? (quick ? [2] : EVENT_GROUPS))
    .filter(() => phase === "all" || phase === "events");

  const viewports = [
    { width: 1024, wrap: false, height: 900 },
    { width: 1024, wrap: true, height: 900 },
    { width: 390, wrap: true, height: 700 },
  ].filter(({ width }) => !filterWidths || filterWidths.includes(width));

  const server = await startServer({ host: "127.0.0.1", port: 0 });
  const port = server.address().port;
  const origin = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  const samples = [];
  const skipped = [];
  const appSha = gitSha();
  let idle = [];

  try {
    const metaContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await metaContext.addInitScript(ISOLATED_STORAGE_INIT);
    const metaPage = await metaContext.newPage();
    await metaPage.goto(`${origin}/factorio-ide/pages/configure/`);
    await waitForConfigureEditor(metaPage);
    idle = await measureIdleFrames(metaPage, reps);
    const userAgent = await metaPage.evaluate(() => navigator.userAgent);
    await metaContext.close();

    samples.push({
      kind: "meta",
      browser: userAgent,
      idleToSecondFrame: timings(idle),
      reps,
      harnessVersion: HARNESS_VERSION,
      appSha,
    });

    const cases = [];
    if (phase === "all" || phase === "code") {
      for (const size of codeSizes) cases.push(["code", schemeCombinators(size), size]);
    }
    if (phase === "all" || phase === "events") {
      for (const groups of eventGroups) cases.push(["events", eventSource(groups), groups]);
    }

    for (const [view, source, sizeKey] of cases) {
      const lines = lineCount(source);
      const neat = canonicalText(view, source);
      const pure = view === "code"
        ? measurePureCode(source, reps)
        : measurePureEvents(source, reps);
      samples.push({
        kind: "pure",
        view,
        sizeKey,
        lines,
        chars: source.length,
        formattedLines: lineCount(neat),
        pure,
      });

      if (lines > uiMax) {
        skipped.push(`UI для ${view} на ${lines} строках пропущен (ui-max=${uiMax}).`);
        continue;
      }

      for (const viewport of viewports) {
        const label = `${view}/${lines}/${viewport.width}/${viewport.wrap ? "wrap" : "nowrap"}`;
        try {
          const { context, page } = await openFreshPage(browser, origin, viewport.height);
          try {
            const ui = await measureView(page, {
              view,
              original: source,
              canonical: neat,
              wrap: viewport.wrap,
              width: viewport.width,
              height: viewport.height,
              reps,
              attemptTimeoutMs,
            });
            samples.push({
              kind: "ui",
              view,
              sizeKey,
              lines,
              chars: source.length,
              wrap: viewport.wrap,
              width: viewport.width,
              ...ui,
            });
          } finally {
            await context.close();
          }
        } catch (error) {
          skipped.push(`${label}: ${error.message}`);
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  await mkdir(artifactsDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const jsonPath = path.join(artifactsDir, `run-${stamp}.json`);
  const latestPath = path.join(artifactsDir, "latest.json");
  const payload = {
    generatedAt: new Date().toISOString(),
    harnessVersion: HARNESS_VERSION,
    appSha,
    quick,
    phase,
    uiMax,
    reps,
    samples,
    skipped,
  };
  const jsonText = `${JSON.stringify(payload, null, 2)}\n`;
  await writeFile(jsonPath, jsonText);
  await writeFile(latestPath, jsonText);

  const command = quick
    ? "./dev/f-logic test:editor-timing -- --quick"
    : "./dev/f-logic test:editor-timing";
  const environment = {
    browser: samples.find((row) => row.kind === "meta")?.browser ?? "unknown",
    node: process.version,
    playwright: require("playwright/package.json").version,
    reps,
    pureWarm: "2 или 5 на 4800 строках",
  };
  const markdown = buildBeforeMarkdown({
    command,
    appSha,
    harnessVersion: HARNESS_VERSION,
    environment,
    samples,
    skipped,
  });

  if (hasFlag("--write-before")) {
    const beforePath = path.join(
      root,
      ".cursor/tasks/0016-epic-_-editor-formatting-performance/0001-task-_-editor-performance-baseline/media/before.md",
    );
    await mkdir(path.dirname(beforePath), { recursive: true });
    await writeFile(beforePath, markdown);
    console.log(`before: ${beforePath}`);
  }

  console.log(`json: ${jsonPath}`);
  console.log(`idle median: ${median(idle)} ms`);
  console.log(`skipped: ${skipped.length}`);
  if (skipped.length) {
    for (const item of skipped) console.log(`- ${item}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});