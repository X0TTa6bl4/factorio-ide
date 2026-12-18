#!/usr/bin/env node
/** Замер 0006: 3 локальных + 1 глобальный × 30 Constant; ввод и строка перед декларацией. */

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";

import { startServer } from "../../../../dev/server.mjs";
import {
  inspectSections,
  inspectSectionsWorkCount,
  resetInspectSectionsMemo,
  resetSectionBundleCache,
  sectionSourceKey,
} from "../../../../src/section-compile.js";
import { median, p95 } from "./stats.mjs";

const REPS = Number(process.env.EDITOR_TIMING_REPS ?? 17);
const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const here = path.dirname(fileURLToPath(import.meta.url));
const taskMedia = path.resolve(here, "../../../../.cursor/tasks/0020-epic-_-global-sections-and-networks/0006-task-_-incremental-editor-analysis/media/timing.json");

function constant(name, index) {
  return `Constant(
\tenabled: true,
\tred_output: red_1,
\tsignals: [{ signal: Signal.Signals.signal_clock, constant: ${index} }]
)`;
}

function manyConstants(prefix, count) {
  return Array.from({ length: count }, (_, index) => constant(`${prefix}_${index + 1}`, index + 1)).join("\n\n");
}

function snapshot(scheme, activeId = "s1") {
  const schemes = {
    s1: activeId === "s1" ? scheme : manyConstants("a", 30),
    s2: activeId === "s2" ? scheme : manyConstants("b", 30),
    s3: activeId === "s3" ? scheme : manyConstants("c", 30),
    g1: activeId === "g1" ? scheme : manyConstants("g", 30),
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

function simulateRenderPass(snap) {
  resetInspectSectionsMemo();
  const workBefore = inspectSectionsWorkCount();
  const t0 = performance.now();
  for (let index = 0; index < 22; index += 1) inspectSections(snap, {});
  const handlerMs = performance.now() - t0;
  return { handlerMs, inspectWork: inspectSectionsWorkCount() - workBefore };
}

function summarize(rows, field) {
  const values = rows.map((row) => row[field]);
  return { median: median(values), p95: p95(values), n: values.length };
}

async function browserScenarios(origin, browser) {
  const draftKey = "f-logic.draft.v1:/factorio-ide:workbench";
  const baseScheme = manyConstants("a", 30);
  const draft = {
    format: "f-logic-draft",
    version: 1,
    active: "s1",
    scheme: baseScheme,
    tree: snapshot(baseScheme, "s1").tree,
  };
  const measureScenario = async (label, scenarioKind) => {
    const handlerVals = [];
    const renderVals = [];
    const inspectWorkVals = [];
    for (let rep = 0; rep < REPS; rep += 1) {
      const context = await browser.newContext({ viewport: { width: 1024, height: 900 } });
      const page = await context.newPage();
      await page.addInitScript((entry) => {
        localStorage.setItem(entry.key, entry.body);
      }, { key: draftKey, body: JSON.stringify(draft) });
      await page.goto(`${origin}/factorio-ide/pages/configure/`);
      await page.waitForFunction(() => {
        const status = document.querySelector("#editor-status");
        return status?.dataset.kind === "ok" && status.dataset.revision !== "";
      });
      const row = await page.evaluate(async (kind) => {
        const mod = await import(`/factorio-ide/src/section-compile.js?${Date.now()}`);
        mod.resetInspectSectionsMemo();
        mod.resetSectionBundleCache?.();
        const field = document.querySelector("#document");
        const startWork = mod.inspectSectionsWorkCount();
        performance.clearMeasures("fl-editor-render");
        const t0 = performance.now();
        if (kind === "space-input") {
          const end = field.value.length;
          field.focus();
          field.setSelectionRange(end, end);
          field.setRangeText(" ", end, end, "end");
          field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: " " }));
        } else if (kind === "line-before-declaration") {
          field.focus();
          field.setSelectionRange(0, 0);
          field.setRangeText("\n", 0, 0, "end");
          field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertLineBreak", data: null }));
        }
        const handlerMs = performance.now() - t0;
        const render = performance.getEntriesByName("fl-editor-render").reduce((sum, entry) => sum + entry.duration, 0);
        const inspectWork = mod.inspectSectionsWorkCount() - startWork;
        return { handlerMs, renderMs: render, inspectWork };
      }, scenarioKind);
      handlerVals.push(row.handlerMs);
      renderVals.push(row.renderMs);
      inspectWorkVals.push(row.inspectWork);
      await context.close();
    }
    return {
      label,
      handlerMs: { median: median(handlerVals), p95: p95(handlerVals), n: handlerVals.length },
      renderMs: { median: median(renderVals), p95: p95(renderVals), n: renderVals.length },
      inspectWork: { median: median(inspectWorkVals), p95: p95(inspectWorkVals), n: inspectWorkVals.length },
    };
  };

  const spaceInput = await measureScenario("space-input", "space-input");
  const lineBeforeDecl = await measureScenario("line-before-declaration", "line-before-declaration");

  return { spaceInput, lineBeforeDecl };
}

async function main() {
  const base = manyConstants("a", 30);
  const nodeRows = [];
  resetSectionBundleCache();
  for (let index = 0; index < REPS; index += 1) {
    nodeRows.push(simulateRenderPass(snapshot(base, "s1")));
  }
  const nodeSpaceRow = simulateRenderPass(snapshot(`${base} `, "s1"));
  const nodeLineRow = simulateRenderPass(snapshot(`\n${base}`, "s1"));

  const server = await startServer({ host: "127.0.0.1", port: 0 });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  let ui;
  try {
    ui = await browserScenarios(origin, browser);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  const payload = {
    updated: new Date().toISOString(),
    fixture: "3 local + 1 global × 30 Constant",
    repetitions: REPS,
    documentedBefore: {
      inspectCallsPerInput: 22,
      handlerMsChromium: { median: 104, p95: 123 },
    },
    nodeSimulatedRenderPass: {
      handlerMs: summarize(nodeRows, "handlerMs"),
      inspectWork: { median: median(nodeRows.map((row) => row.inspectWork)), p95: p95(nodeRows.map((row) => row.inspectWork)) },
    },
    nodeAfterSpace: nodeSpaceRow,
    nodeAfterLineBeforeDecl: nodeLineRow,
    browserConfigure: ui,
    revisionSample: sectionSourceKey(snapshot(base, "s1")).length,
    handlerMsDeltaNote: "Node — 22×inspectSections; browser — handler+fl-editor-render на одном input",
  };

  await writeFile(taskMedia, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(JSON.stringify(payload, null, 2));
}

await main();