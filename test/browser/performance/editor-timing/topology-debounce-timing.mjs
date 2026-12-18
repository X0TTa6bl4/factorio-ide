#!/usr/bin/env node
/** Замер 0007: debounce 1s vs 0; пробелы и смена порта на схеме 0006. */

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";

import { startServer } from "../../../../dev/server.mjs";
import {
  inspectSectionsWorkCount,
  resetInspectSectionsMemo,
  resetSectionBundleCache,
} from "../../../../src/section-compile.js";
import { createEditorTopologyPlanner } from "../../../../src/incremental-topology.js";
import { draftStorageKey } from "../../../../src/draft-store.js";
import { median, p95 } from "./stats.mjs";

const REPS = Number(process.env.EDITOR_TIMING_REPS ?? 9);
const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const here = path.dirname(fileURLToPath(import.meta.url));
const taskMedia = path.resolve(
  here,
  "../../../../.cursor/tasks/0020-epic-_-global-sections-and-networks/0007-task-_-incremental-network-topology/media/timing.json",
);

function constant(index, wire = "red_1") {
  return `Constant(
\tenabled: true,
\tred_output: ${wire},
\tsignals: [{ signal: Signal.Signals.signal_clock, constant: ${index} }]
)`;
}

function manyConstants(count, wire = "red_1") {
  return Array.from({ length: count }, (_, index) => constant(index + 1, wire)).join("\n\n");
}

function snapshot(scheme, activeId = "s1") {
  const schemes = {
    s1: activeId === "s1" ? scheme : manyConstants(30),
    s2: activeId === "s2" ? scheme : manyConstants(30),
    s3: activeId === "s3" ? scheme : manyConstants(30),
    g1: activeId === "g1" ? scheme : manyConstants(30),
  };
  return {
    active: activeId,
    scheme,
    tree: [
      { id: "s1", type: "section", name: "A", scheme: schemes.s1, children: [] },
      { id: "s2", type: "section", name: "B", scheme: schemes.s2, children: [] },
      { id: "s3", type: "section", name: "C", scheme: schemes.s3, children: [] },
      { id: "g1", type: "global-section", name: "Global", scheme: schemes.g1, children: [] },
    ],
  };
}

function nodeSimulateWhitespacePasses(baseScheme, passes = 22) {
  resetSectionBundleCache();
  resetInspectSectionsMemo();
  const planner = createEditorTopologyPlanner();
  const snap = snapshot(baseScheme, "s1");
  planner.applyHeavyLocal(snap);
  resetInspectSectionsMemo();
  const workBefore = inspectSectionsWorkCount();
  const t0 = performance.now();
  let scheme = baseScheme;
  for (let index = 0; index < passes; index += 1) {
    scheme = `${scheme} `;
    planner.sync(snapshot(scheme, "s1"));
  }
  return {
    syncMs: performance.now() - t0,
    inspectWork: inspectSectionsWorkCount() - workBefore,
    topologyRecalc: planner.recalcCount,
  };
}

function nodePortChangeSeries(baseScheme, edits = 4) {
  resetSectionBundleCache();
  resetInspectSectionsMemo();
  const planner = createEditorTopologyPlanner();
  planner.applyHeavyLocal(snapshot(baseScheme, "s1"));
  let scheme = baseScheme;
  for (let index = 0; index < edits; index += 1) {
    const wire = `red_${index + 2}`;
    scheme = scheme.replace(/red_output: red_\d+/u, `red_output: ${wire}`);
    const sync = planner.sync(snapshot(scheme, "s1"));
    if (sync.needsHeavy) planner.applyHeavyLocal(snapshot(scheme, "s1"));
  }
  return { topologyRecalc: planner.recalcCount, edits };
}

function summarize(rows, field) {
  const values = typeof field === "string" ? rows.map((row) => row[field]) : rows;
  return { median: median(values), p95: p95(values), n: values.length };
}

async function browserScenario(origin, browser, debounceMs, kind) {
  const draftKey = draftStorageKey("/factorio-ide/pages/configure/");
  const baseScheme = manyConstants(30);
  const draft = {
    format: "f-logic-draft",
    version: 1,
    active: "s1",
    scheme: baseScheme,
    tree: snapshot(baseScheme, "s1").tree,
  };
  const rows = [];
  for (let rep = 0; rep < REPS; rep += 1) {
    const context = await browser.newContext({ viewport: { width: 1024, height: 900 } });
    const page = await context.newPage();
    await page.addInitScript(({ key, body, debounce }) => {
      window.__topologyDebounceMs = debounce;
      localStorage.setItem(key, body);
    }, { key: draftKey, body: JSON.stringify(draft), debounce: debounceMs });
    await page.goto(`${origin}/factorio-ide/pages/configure/`);
    await page.waitForFunction(() => document.querySelector("#editor-status")?.dataset.kind === "ok");
    await page.waitForFunction(
      () => !document.__topologyPlanner?.pendingRevision?.()
        && document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length > 0,
      undefined,
      { timeout: 20000 },
    );
    const row = await page.evaluate(async ({ debounceMs, kind }) => {
      const mod = await import(`/factorio-ide/src/section-compile.js?${Date.now()}`);
      mod.resetInspectSectionsMemo();
      mod.resetSectionBundleCache?.();
      const startWork = mod.inspectSectionsWorkCount();
      const planner = document.__topologyPlanner;
      const recalcBefore = planner?.recalcCount ?? 0;
      const blockSelector = "#live-signals [data-signal-body] .fl-network-block";
      const blocksBefore = document.querySelectorAll(blockSelector).length;
      performance.clearMeasures("fl-editor-render");
      const field = document.querySelector("#document");
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const countBlocks = () => document.querySelectorAll(blockSelector).length;
      const waitTopologyIdle = async (deadlineMs = 6000) => {
        const deadline = performance.now() + deadlineMs;
        while (performance.now() < deadline) {
          const pending = planner?.pendingRevision?.() ?? "";
          if (!pending) return true;
          await sleep(40);
        }
        return false;
      };
      const emitInput = () => field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: " " }));
      const t0 = performance.now();
      if (kind === "space") {
        for (let index = 0; index < 5; index += 1) {
          const end = field.value.length;
          field.focus();
          field.setSelectionRange(end, end);
          field.setRangeText(" ", end, end, "end");
          emitInput();
          await sleep(debounceMs === 0 ? 0 : 120);
        }
      } else {
        for (let index = 0; index < 4; index += 1) {
          const wire = `red_${index + 2}`;
          field.value = field.value.replace(/red_output: red_\d+/u, `red_output: ${wire}`);
          field.focus();
          emitInput();
          await sleep(debounceMs === 0 ? 0 : 120);
        }
      }
      await sleep(debounceMs > 0 ? debounceMs + 120 : 120);
      await waitTopologyIdle();
      const handlerMs = performance.now() - t0;
      const renderAfterSilence = performance.getEntriesByName("fl-editor-render").reduce((sum, entry) => sum + entry.duration, 0);
      const blocksAfter = countBlocks();
      return {
        handlerMs,
        renderMsAfterSilence: renderAfterSilence,
        inspectWork: mod.inspectSectionsWorkCount() - startWork,
        topologyRecalc: (planner?.recalcCount ?? 0) - recalcBefore,
        networkBlocks: { before: blocksBefore, after: blocksAfter },
      };
    }, { debounceMs, kind });
    rows.push(row);
    await context.close();
  }
  return rows;
}

async function main() {
  const baseScheme = manyConstants(30);
  const nodeWhitespace = [];
  const nodePort = [];
  for (let index = 0; index < REPS; index += 1) {
    nodeWhitespace.push(nodeSimulateWhitespacePasses(baseScheme));
    nodePort.push(nodePortChangeSeries(baseScheme));
  }

  const server = await startServer({ host: "127.0.0.1", port: 0 });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const spaceDebounced = await browserScenario(origin, browser, 1000, "space");
  const spaceImmediate = await browserScenario(origin, browser, 0, "space");
  const portDebounced = await browserScenario(origin, browser, 1000, "port");
  const portImmediate = await browserScenario(origin, browser, 0, "port");
  await browser.close();
  await new Promise((resolve) => server.close(resolve));

  const payload = {
    task: "0007-incremental-network-topology",
    captured: new Date().toISOString(),
    debounceMs: 1000,
    node: {
      whitespacePasses: 22,
      whitespace: {
        syncMs: summarize(nodeWhitespace, "syncMs"),
        inspectWork: summarize(nodeWhitespace, "inspectWork"),
        topologyRecalc: summarize(nodeWhitespace, "topologyRecalc"),
      },
      portChange: {
        edits: 4,
        topologyRecalc: summarize(nodePort, "topologyRecalc"),
      },
    },
    browser: {
      spaceInput: {
        debounce1000: {
          handlerMs: summarize(spaceDebounced, "handlerMs"),
          renderMsAfterSilence: summarize(spaceDebounced, "renderMsAfterSilence"),
          inspectWork: summarize(spaceDebounced, "inspectWork"),
          topologyRecalc: summarize(spaceDebounced, "topologyRecalc"),
          networkBlocksAfter: summarize(spaceDebounced.map((row) => row.networkBlocks.after)),
        },
        debounce0: {
          handlerMs: summarize(spaceImmediate, "handlerMs"),
          renderMsAfterSilence: summarize(spaceImmediate, "renderMsAfterSilence"),
          inspectWork: summarize(spaceImmediate, "inspectWork"),
          topologyRecalc: summarize(spaceImmediate, "topologyRecalc"),
          networkBlocksAfter: summarize(spaceImmediate.map((row) => row.networkBlocks.after)),
        },
      },
      portChange: {
        debounce1000: {
          handlerMs: summarize(portDebounced, "handlerMs"),
          renderMsAfterSilence: summarize(portDebounced, "renderMsAfterSilence"),
          topologyRecalc: summarize(portDebounced, "topologyRecalc"),
          networkBlocksAtLeastInitial: portDebounced.every((row) => row.networkBlocks.after >= row.networkBlocks.before),
        },
        debounce0: {
          handlerMs: summarize(portImmediate, "handlerMs"),
          renderMsAfterSilence: summarize(portImmediate, "renderMsAfterSilence"),
          topologyRecalc: summarize(portImmediate, "topologyRecalc"),
          networkBlocksAtLeastInitial: portImmediate.every((row) => row.networkBlocks.after >= row.networkBlocks.before),
        },
      },
    },
    delayRule: "Задержка 1 с: пробелы не растят inspectSectionsWork; серия смен порта при debounce 1000мс даёт меньше topologyRecalc, чем при debounce 0; метрики renderMsAfterSilence — после тишины; DOM `#live-signals [data-signal-body] .fl-network-block` стабилен в sync-mode.",
  };
  await writeFile(taskMedia, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(JSON.stringify(payload, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});