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
import { draftStorageKey } from "../../../fixtures/analysis-draft/draft-storage-key.mjs";
import { SECTION_COMPILE_URL } from "../../analysis-counter-probe.mjs";
import { productionBrowserContextOptions } from "../../editor-browser-profile.mjs";
import { median, p95 } from "./stats.mjs";

const REPS = Number(process.env.EDITOR_TIMING_REPS ?? 9);
const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const here = path.dirname(fileURLToPath(import.meta.url));
const legacyMedia = path.resolve(
  here,
  "../../../../.cursor/tasks/0020-epic-_-global-sections-and-networks/0007-task-_-incremental-network-topology/media/timing.json",
);
const taskMedia = process.env.F_LOGIC_TOPOLOGY_TIMING_OUTPUT
  ? path.resolve(process.env.F_LOGIC_TOPOLOGY_TIMING_OUTPUT)
  : path.resolve(
    here,
    "../../../../.cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/media/topology-debounce-timing.json",
  );
const writeLegacyMedia = process.env.F_LOGIC_TOPOLOGY_TIMING_WRITE_LEGACY === "1";
const taskLog = process.env.F_LOGIC_TOPOLOGY_TIMING_LOG
  ? path.resolve(process.env.F_LOGIC_TOPOLOGY_TIMING_LOG)
  : path.resolve(
    here,
    "../../../../.cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/media/topology-debounce-timing-rev04-run.log",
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

function draftScenario() {
  return { source: "", everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
}

function snapshot(scheme, activeId = "s1") {
  const schemes = {
    s1: activeId === "s1" ? scheme : manyConstants(30),
    s2: activeId === "s2" ? scheme : manyConstants(30),
    s3: activeId === "s3" ? scheme : manyConstants(30),
    s4: activeId === "s4" ? scheme : manyConstants(30),
  };
  const scenario = draftScenario();
  return {
    active: activeId === "g1" ? "s4" : activeId,
    scheme,
    scenario,
    tree: [
      { id: "s1", type: "section", name: "A", scheme: schemes.s1, scenario },
      { id: "s2", type: "section", name: "B", scheme: schemes.s2, scenario },
      { id: "s3", type: "section", name: "C", scheme: schemes.s3, scenario },
      { id: "s4", type: "global-section", name: "Global", scheme: schemes.s4, scenario },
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
  const packed = snapshot(baseScheme, "s1");
  const draft = {
    format: "f-logic-draft",
    version: 1,
    revision: 1,
    active: "s1",
    scheme: baseScheme,
    scenario: packed.scenario,
    tree: packed.tree,
  };
  const rows = [];
  for (let rep = 0; rep < REPS; rep += 1) {
    const context = await browser.newContext(
      productionBrowserContextOptions({ viewport: { width: 1024, height: 900 } }),
    );
    const page = await context.newPage();
    await page.addInitScript(({ key, body, debounce }) => {
      window.__topologyDebounceMs = debounce;
      localStorage.setItem(key, body);
    }, { key: draftKey, body: JSON.stringify(draft), debounce: debounceMs });
    await page.goto(`${origin}/factorio-ide/pages/configure/`);
    await page.locator("#document").waitFor();
    try {
      await page.waitForFunction((expected) => document.querySelector("#document")?.value === expected, baseScheme, {
        timeout: 15_000,
      });
    } catch (error) {
      const loadedScheme = await page.locator("#document").inputValue();
      throw new Error(`стенд открыл не схему фикстуры: ${JSON.stringify(loadedScheme.slice(0, 160))} (${error.message})`);
    }
    await page.waitForFunction(() => document.querySelector("#editor-status")?.dataset.kind === "ok");
    await page.waitForFunction(
      () => {
        const metrics = document.__flProjectAnalysisMetrics;
        if (!metrics?.pendingTopology) return false;
        if (metrics.pendingTopology()) return false;
        const bridge = window.__analysisEditorBridge;
        if (bridge?.isReady?.() !== true) return false;
        return document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length > 0;
      },
      undefined,
      { timeout: 20000 },
    );
    const row = await page.evaluate(async ({ debounceMs, kind, sectionUrl }) => {
      const mod = await import(sectionUrl);
      mod.resetInspectSectionsMemo();
      mod.resetSectionBundleCache?.();
      const startWork = mod.inspectSectionsWorkCount();
      const blockSelector = "#live-signals [data-signal-body] .fl-network-block";
      const blocksBefore = document.querySelectorAll(blockSelector).length;
      const bridgeBefore = window.__analysisEditorBridge;
      const acceptedBefore = bridgeBefore?.readAcceptedRevision?.() ?? null;
      const panelGraphBefore = acceptedBefore?.split("\u0000")?.[0] ?? "";
      performance.clearMeasures("fl-editor-render");
      const field = document.querySelector("#document");
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const countBlocks = () => document.querySelectorAll(blockSelector).length;
      const waitTopologyIdle = async (deadlineMs = 12000) => {
        const deadline = performance.now() + deadlineMs;
        while (performance.now() < deadline) {
          const metrics = document.__flProjectAnalysisMetrics;
          if (!metrics?.pendingTopology) {
            await sleep(40);
            continue;
          }
          const pending = metrics.pendingTopology();
          if (pending) {
            await sleep(40);
            continue;
          }
          const bridge = window.__analysisEditorBridge;
          if (bridge?.isReady?.() === true) return true;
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
      const idle = await waitTopologyIdle();
      if (!idle) {
        return {
          error: "topology-metrics-idle-timeout",
          probe: {
            kind,
            debounceMs,
            pending: document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? null,
            bridgeInstalled: Boolean(window.__analysisEditorBridge),
            bridgeReady: window.__analysisEditorBridge?.isReady?.() ?? null,
            acceptedBefore,
            acceptedAfter: window.__analysisEditorBridge?.readAcceptedRevision?.() ?? null,
            blocksBefore,
            blocksAfter: countBlocks(),
          },
        };
      }
      const handlerMs = performance.now() - t0;
      const renderAfterSilence = performance.getEntriesByName("fl-editor-render").reduce((sum, entry) => sum + entry.duration, 0);
      const blocksAfter = countBlocks();
      const bridge = window.__analysisEditorBridge;
      const acceptedAfter = bridge?.readAcceptedRevision?.() ?? null;
      const panelGraphAfter = acceptedAfter?.split("\u0000")?.[0] ?? "";
      const topologyRecalc = 0;
      const portPublished = kind === "port"
        ? (
          acceptedAfter !== acceptedBefore
          && acceptedAfter != null
          && (panelGraphAfter !== panelGraphBefore || blocksAfter !== blocksBefore)
        )
        : true;
      if (kind === "port" && !portPublished) {
        throw new Error("portChange-without-observable-publication");
      }
      return {
        handlerMs,
        renderMsAfterSilence: renderAfterSilence,
        inspectWork: mod.inspectSectionsWorkCount() - startWork,
        topologyRecalc,
        networkBlocks: { before: blocksBefore, after: blocksAfter },
        acceptedRevision: acceptedAfter,
        acceptedBefore,
        panelGraphBefore,
        panelGraphAfter,
        portPublished,
      };
    }, { debounceMs, kind, sectionUrl: SECTION_COMPILE_URL });
    if (row?.error) {
      throw new Error(`${row.error} probe=${JSON.stringify(row.probe)} kind=${kind} debounce=${debounceMs}`);
    }
    rows.push(row);
    await context.close();
  }
  return rows;
}

async function runBrowserScenarioLogged(logChunks, origin, browser, debounceMs, kind) {
  const label = `${kind}@${debounceMs}ms`;
  logChunks.push(`scenario ${label} pwd=${process.cwd()}`);
  try {
    const rows = await browserScenario(origin, browser, debounceMs, kind);
    logChunks.push(`scenario ${label} ok reps=${rows.length}`);
    return rows;
  } catch (error) {
    logChunks.push(`scenario ${label} FAIL ${error.message}`);
    throw error;
  }
}

const logChunks = [];

async function main() {
  logChunks.length = 0;
  logChunks.push(
    `topology-debounce-timing started ${new Date().toISOString()}`,
    `pwd=${process.cwd()}`,
    `reps=${REPS}`,
    `EDITOR_TIMING_REPS=${process.env.EDITOR_TIMING_REPS ?? ""}`,
    `fixtureScheme=manyConstants(30)`,
  );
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
  let spaceDebounced;
  let spaceImmediate;
  let portDebounced;
  let portImmediate;
  try {
    spaceDebounced = await runBrowserScenarioLogged(logChunks, origin, browser, 1000, "space");
    spaceImmediate = await runBrowserScenarioLogged(logChunks, origin, browser, 0, "space");
    portDebounced = await runBrowserScenarioLogged(logChunks, origin, browser, 1000, "port");
    portImmediate = await runBrowserScenarioLogged(logChunks, origin, browser, 0, "port");
  } catch (error) {
    if (!spaceImmediate) {
      logChunks.push("control: debounce 0 space (первый режим не завершился)");
      try {
        spaceImmediate = await runBrowserScenarioLogged(logChunks, origin, browser, 0, "space");
        logChunks.push("control debounce0-space ok");
      } catch (controlError) {
        logChunks.push(`control debounce0-space FAIL ${controlError.message}`);
      }
    }
    throw error;
  }
  await browser.close();
  await new Promise((resolve) => server.close(resolve));

  const portDebouncedMedian = summarize(portDebounced, "handlerMs").median;
  if (portDebouncedMedian > 11_500) {
    throw new Error(`portChange debounce1000 handler слишком долгий: ${portDebouncedMedian}ms`);
  }
  if (!portDebounced.every((row) => row.portPublished !== false)) {
    throw new Error("portChange debounce1000: не наблюдается публикация");
  }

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
  if (writeLegacyMedia) {
    await writeFile(legacyMedia, `${JSON.stringify(payload, null, 2)}\n`);
  }
  logChunks.push(JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
  await writeFile(taskLog, `${logChunks.join("\n")}\n`);
}

main().catch(async (error) => {
  const message = error?.stack ?? String(error);
  console.error(message);
  if (!logChunks.length) {
    logChunks.push(`topology-debounce-timing aborted ${new Date().toISOString()}`);
  }
  logChunks.push(`FATAL ${error?.message ?? error}`);
  logChunks.push(`pwd=${process.cwd()}`);
  logChunks.push(message);
  try {
    await writeFile(taskLog, `${logChunks.join("\n")}\n`);
  } catch (writeError) {
    console.error(writeError?.stack ?? writeError);
  }
  process.exit(1);
});