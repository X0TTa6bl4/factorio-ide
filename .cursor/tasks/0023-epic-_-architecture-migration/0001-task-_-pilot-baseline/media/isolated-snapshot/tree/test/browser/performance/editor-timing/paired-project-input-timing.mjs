#!/usr/bin/env node
/** Парный замер ввода на импортированном rail-draft (протокол эпика 0020). */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { confirmAppDialogIfOpen } from "../../app-dialog-helpers.mjs";
import { startServer } from "../../../../dev/server.mjs";
import { median, p95 } from "./stats.mjs";
import { schemeCombinators, schemeLogicalLines } from "./fixtures.mjs";

const REPS = Number(process.env.EDITOR_TIMING_REPS ?? 30);
const WARMUP = Number(process.env.EDITOR_TIMING_WARMUP ?? 3);

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const defaultOutDir = path.join(
  root,
  ".cursor/tasks/0020-epic-_-global-sections-and-networks/0011-task-_-incremental-editor-paint/media",
);
const RAIL_DRAFT = path.join(root, "data/examples/rail-stations-dispatcher.f-logic-draft.json");

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

function readArg(name) {
  const hit = process.argv.find((item) => item.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : null;
}

function gitSha() {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return readArg("--gitSha") ?? "unknown";
  }
}

function summarize(values) {
  if (!values.length) return { n: 0, median: Number.NaN, p95: Number.NaN, max: Number.NaN, raw: [] };
  return {
    n: values.length,
    median: median(values),
    p95: p95(values),
    max: Math.round(Math.max(...values) * 10) / 10,
    raw: values,
  };
}

async function waitSchemeVerified(page) {
  await page.waitForFunction(() => {
    const kind = document.querySelector("#editor-status")?.dataset.kind ?? "ok";
    if (kind === "checking" || kind === "dirty") return false;
    return document.querySelector("#document-state")?.textContent === "Код проверен";
  }, { timeout: 240_000 });
}

async function waitEditorIdle(page) {
  await page.waitForFunction(() => {
    const kind = document.querySelector("#editor-status")?.dataset.kind ?? "ok";
    return kind !== "checking" && kind !== "dirty";
  }, { timeout: 120_000 });
}

async function prepareDocument(page, text, at) {
  await page.evaluate(({ body, offset }) => {
    const field = document.querySelector("#document");
    field.focus({ preventScroll: true });
    field.value = body;
    field.setSelectionRange(offset, offset);
    field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertReplacementText" }));
  }, { body: text, offset: at });
  await waitSchemeVerified(page);
}

const PASTE_CHUNK = "\n// paired-timing paste\n";

async function measureKeystroke(page, { at, kind }) {
  return page.evaluate(({ actionKind, probeAt, pasteChunk }) => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(performance.now())));
    const field = document.querySelector("#document");
    field.focus({ preventScroll: true });
    field.setSelectionRange(probeAt, probeAt);
    performance.clearMeasures("fl-editor-render");
    return frame().then((t0) => {
      if (actionKind === "space") {
        const proceed = field.dispatchEvent(new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType: "insertText",
          data: " ",
        }));
        if (!proceed || !document.execCommand("insertText", false, " ")) throw new Error("space failed");
      } else if (actionKind === "symbol") {
        const proceed = field.dispatchEvent(new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType: "insertText",
          data: "z",
        }));
        if (!proceed || !document.execCommand("insertText", false, "z")) throw new Error("symbol failed");
      } else if (actionKind === "delete") {
        const atDel = field.selectionStart;
        field.setSelectionRange(Math.max(0, atDel - 1), atDel);
        const proceed = field.dispatchEvent(new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType: "deleteContentBackward",
        }));
        if (!proceed || !document.execCommand("delete")) {
          field.setRangeText("", atDel - 1, atDel, "end");
          field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
        }
      } else if (actionKind === "paste") {
        const chunk = pasteChunk;
        const proceed = field.dispatchEvent(new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType: "insertFromPaste",
          data: chunk,
        }));
        if (!proceed) throw new Error("paste beforeinput cancelled");
        field.setRangeText(chunk, probeAt, probeAt, "end");
        field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: chunk }));
      } else if (actionKind === "port") {
        const end = probeAt + 1;
        field.setSelectionRange(probeAt, end);
        const slice = field.value.slice(probeAt, end);
        const replacement = /\d/u.test(slice)
          ? (slice === "1" ? "2" : "1")
          : (slice === "k" ? "l" : "k");
        const proceed = field.dispatchEvent(new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType: "insertText",
          data: replacement,
        }));
        if (!proceed || !document.execCommand("insertText", false, replacement)) {
          field.setRangeText(replacement, probeAt, end, "end");
          field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: replacement }));
        }
      }
      const handler = performance.now() - t0;
      const render = performance.getEntriesByName("fl-editor-render")
        .reduce((total, entry) => total + entry.duration, 0);
      return frame().then((t1) => frame().then((t2) => ({
        handler,
        firstRaf: t1 - t0,
        secondRaf: t2 - t0,
        render,
      })));
    });
  }, { actionKind: kind, probeAt: at ?? 0, pasteChunk: PASTE_CHUNK });
}

async function measureKeydownKeystroke(page, { at, kind }) {
  await page.evaluate(({ probeAt }) => {
    const field = document.querySelector("#document");
    field.focus({ preventScroll: true });
    field.setSelectionRange(probeAt, probeAt);
    window.__flTimingKeydownAt = 0;
    window.__flTimingKeydownRaf = 0;
    const onKeydown = () => {
      window.__flTimingKeydownAt = performance.now();
      field.removeEventListener("keydown", onKeydown, true);
      requestAnimationFrame(() => {
        window.__flTimingKeydownRaf = performance.now();
      });
    };
    field.addEventListener("keydown", onKeydown, true);
  }, { probeAt: at ?? 0 });
  const key = kind === "space" ? " " : kind === "delete" ? "Backspace" : "z";
  if (kind === "delete") {
    await page.keyboard.press("Backspace");
  } else {
    await page.keyboard.press(key === " " ? "Space" : key);
  }
  return page.evaluate(() => ({
    keydownToFirstRaf: window.__flTimingKeydownAt > 0 && window.__flTimingKeydownRaf > 0
      ? window.__flTimingKeydownRaf - window.__flTimingKeydownAt
      : Number.NaN,
  }));
}

async function undoKeystroke(page, { at, kind, restoreChar = " " }) {
  await page.evaluate(({ probeAt, actionKind, pasteChunk, deletedChar }) => {
    const field = document.querySelector("#document");
    field.focus({ preventScroll: true });
    if (actionKind === "space" || actionKind === "symbol") {
      field.setSelectionRange(probeAt + 1, probeAt + 1);
      const start = probeAt;
      field.setSelectionRange(start, start + 1);
      field.setRangeText("", start, start + 1, "end");
      field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
      field.setSelectionRange(probeAt, probeAt);
      return;
    }
    if (actionKind === "delete") {
      field.setSelectionRange(probeAt, probeAt);
      field.setRangeText(deletedChar, probeAt, probeAt, "end");
      field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: deletedChar }));
      field.setSelectionRange(probeAt + deletedChar.length, probeAt + deletedChar.length);
      return;
    }
    if (actionKind === "paste") {
      const start = probeAt;
      const end = probeAt + pasteChunk.length;
      field.setSelectionRange(start, end);
      field.setRangeText("", start, end, "end");
      field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
      field.setSelectionRange(probeAt, probeAt);
      return;
    }
    if (actionKind === "port") {
      const end = probeAt + 1;
      field.setSelectionRange(probeAt, end);
      const slice = field.value.slice(probeAt, end);
      const replacement = /\d/u.test(slice)
        ? (slice === "1" ? "2" : "1")
        : (slice === "k" ? "l" : "k");
      field.setRangeText(replacement, probeAt, end, "end");
      field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: replacement }));
      field.setSelectionRange(probeAt + 1, probeAt + 1);
    }
  }, { probeAt: at ?? 0, actionKind: kind, pasteChunk: PASTE_CHUNK, deletedChar: restoreChar });
}

async function measureSeries(page, { restoreText, at, kind, prepare = false }) {
  if (prepare) {
    await prepareDocument(page, restoreText, at);
  }
  const deletedChar = kind === "delete" ? restoreText.charAt(Math.max(0, at - 1)) : " ";
  const samples = { handler: [], firstRaf: [], secondRaf: [], keydownRaf: [], render: [] };
  for (let round = 0; round < WARMUP + REPS; round += 1) {
    const row = await measureKeystroke(page, { at, kind });
    await undoKeystroke(page, { at, kind, restoreChar: deletedChar });
    await waitEditorIdle(page);
    if (round < WARMUP) continue;
    samples.handler.push(row.handler);
    samples.firstRaf.push(row.firstRaf);
    samples.secondRaf.push(row.secondRaf);
    samples.render.push(row.render);
  }
  for (let round = 0; round < Math.min(3, REPS); round += 1) {
    const row = await measureKeydownKeystroke(page, { at, kind });
    await undoKeystroke(page, { at, kind, restoreChar: deletedChar });
    await waitEditorIdle(page);
    if (Number.isFinite(row.keydownToFirstRaf)) samples.keydownRaf.push(row.keydownToFirstRaf);
  }
  return {
    handler: summarize(samples.handler),
    firstRaf: summarize(samples.firstRaf),
    secondRaf: summarize(samples.secondRaf),
    keydownToFirstRaf: summarize(samples.keydownRaf),
    render: summarize(samples.render),
  };
}

async function expandNetworkPanel(page) {
  await page.locator("[data-work-view='code']").click();
  await page.waitForFunction(() => document.querySelector("#scheme-view")?.hidden !== true);
  const links = page.locator("#live-signals details.fl-network-block__links");
  if (await links.count() > 0) {
    await links.first().evaluate((node) => {
      if (node instanceof HTMLDetailsElement) node.open = true;
    });
  }
  const signals = page.locator("#live-signals details.fl-network-block__signal");
  if (await signals.count() > 0) {
    await signals.first().evaluate((node) => {
      if (node instanceof HTMLDetailsElement) node.open = true;
    });
  }
}

function portRenameProbe(schemeText) {
  const named = [
    "green_dispatcher_clock",
    "red_dispatcher_timer",
    "green_rail_bus",
    "red_rail_bus",
  ];
  for (const wire of named) {
    const idx = schemeText.indexOf(wire);
    if (idx >= 0) {
      const at = idx + wire.length - 1;
      return { at, wire, restoreChar: schemeText[at] };
    }
  }
  const match = schemeText.match(/\t(green|red)_output:\s*((?:green|red)_[\w]+)/u);
  if (!match || match.index == null) return null;
  const wire = match[2];
  const at = match.index + match[0].lastIndexOf(wire) + wire.length - 1;
  return { at, wire, restoreChar: schemeText[at] };
}

async function importDraft(page, draftText) {
  await page.locator("[data-draft-file]").setInputFiles({
    name: "rail-stations-dispatcher.f-logic-draft.json",
    mimeType: "application/json",
    buffer: Buffer.from(draftText),
  });
  await confirmAppDialogIfOpen(page);
  await waitSchemeVerified(page);
}

async function runViewport(browser, origin, options) {
  const { width, height, wrap, sectionName, label, expandPanel = false, includePastePort = false } = options;
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.setDefaultTimeout(240_000);
  try {
    await page.goto(`${origin}/factorio-ide/pages/configure/`);
    await page.evaluate((wrapOn) => {
      document.documentElement.dataset.codeWrap = wrapOn ? "on" : "off";
      for (const area of document.querySelectorAll(".fl-editor textarea")) {
        area.wrap = wrapOn ? "soft" : "off";
      }
      document.dispatchEvent(new CustomEvent("fl-display-preferences", {
        bubbles: true,
        detail: { wrap: wrapOn, fontSize: 12, formats: {} },
      }));
    }, wrap);
    const draftPath = options.draftPath ?? RAIL_DRAFT;
    const draftText = readFileSync(draftPath, "utf8");
    await importDraft(page, draftText);
    if (sectionName !== "Dispatcher") {
      await page.locator(".fl-tree-node__name", { hasText: sectionName }).click();
      await page.waitForFunction((name) => document.querySelector("[data-section-name]")?.textContent === name,
        sectionName);
    }
    if (expandPanel) {
      await expandNetworkPanel(page);
    }
    const schemeText = await page.locator("#document").inputValue();
    const commentAt = Math.max(0, schemeText.indexOf("//"));
    const probeAt = commentAt > 0 ? commentAt + 2 : Math.floor(schemeText.length / 2);

    await prepareDocument(page, schemeText, probeAt);
    const space = await measureSeries(page, { restoreText: schemeText, at: probeAt, kind: "space" });
    const symbol = await measureSeries(page, { restoreText: schemeText, at: probeAt, kind: "symbol" });
    const del = await measureSeries(page, { restoreText: schemeText, at: Math.max(1, probeAt), kind: "delete" });
    const row = {
      label,
      section: sectionName,
      viewport: { width, height, wrap },
      schemeLines: schemeText.split("\n").length,
      probeAt,
      panelExpanded: expandPanel,
      space,
      symbol,
      delete: del,
    };
    if (includePastePort) {
      row.paste = await measureSeries(page, { restoreText: schemeText, at: probeAt, kind: "paste" });
      const portProbe = portRenameProbe(schemeText);
      if (portProbe) {
        row.portRename = {
          wire: portProbe.wire,
          at: portProbe.at,
          ...await measureSeries(page, {
            restoreText: schemeText,
            at: portProbe.at,
            kind: "port",
            restoreChar: portProbe.restoreChar,
          }),
        };
      } else {
        row.portRename = { skipped: "no port line in scheme" };
      }
    }
    return row;
  } finally {
    await context.close();
  }
}

async function main() {
  const label = readArg("--label") ?? "head";
  const outDir = readArg("--outDir") ?? defaultOutDir;
  const section = readArg("--section") ?? "Dispatcher";
  await mkdir(outDir, { recursive: true });

  const server = await startServer({ host: "127.0.0.1", port: 0 });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const mixedBody = schemeLogicalLines(4800);
  const draftOverride = readArg("--draft");
  const results = {
    generatedAt: new Date().toISOString(),
    label,
    gitSha: gitSha(),
    workingTree: "uncommitted overrides in pages/, src/, test/ when label=head*",
    dockerImage: "f-logic-dev:1.56.1",
    warmup: WARMUP,
    reps: REPS,
    note: "Worker включён; симуляция на паузе; rail-stations-dispatcher import; synthetic=schemeLogicalLines(4800); keydown→firstRaf — subsample 3 reps",
    scenarios: [],
  };

  const quick = process.argv.includes("--quick");
  const scenarioMatrix = [
      {
        width: 1440,
        height: 900,
        wrap: false,
        sectionName: section,
        label: `rail-${section}-1440`,
        includePastePort: true,
      },
      {
        width: 1440,
        height: 900,
        wrap: false,
        sectionName: "Dispatcher",
        label: "rail-Dispatcher-1440-panel-expanded",
        expandPanel: true,
        includePastePort: true,
      },
      { width: 1440, height: 900, wrap: false, sectionName: "Depot", label: "rail-Depot-1440" },
      { width: 1440, height: 900, wrap: false, sectionName: "RailNetwork", label: "rail-RailNetwork-1440" },
      { width: 390, height: 800, wrap: true, sectionName: "Dispatcher", label: "rail-Dispatcher-390-wrap" },
    ];
  try {
    for (const scenario of (quick ? scenarioMatrix.slice(0, 1) : scenarioMatrix)) {
      results.scenarios.push(await runViewport(browser, origin, { ...scenario, draftPath: draftOverride ?? RAIL_DRAFT }));
    }

    if (quick) {
      results.note += "; --quick: только rail-Dispatcher-1440";
    } else {
    const synthContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const synthPage = await synthContext.newPage();
    synthPage.setDefaultTimeout(240_000);
    try {
      await synthPage.goto(`${origin}/factorio-ide/pages/configure/`);
      await prepareDocument(synthPage, mixedBody, Math.floor(mixedBody.length / 2));
      const schemeText = await synthPage.locator("#document").inputValue();
      const at = Math.floor(schemeText.length / 2);
      await prepareDocument(synthPage, schemeText, at);
      const symbol = await measureSeries(synthPage, { restoreText: schemeText, at, kind: "symbol" });
      results.scenarios.push({
        label: "synthetic-logical-4800-1440",
        section: "single",
        viewport: { width: 1440, height: 900, wrap: false },
        schemeLines: schemeText.split("\n").length,
        probeAt: at,
        symbol,
      });
    } finally {
      await synthContext.close();
    }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  const outFile = path.join(outDir, `editor-timing-paired-${label}.json`);
  await writeFile(outFile, `${JSON.stringify(results, null, 2)}\n`);
  console.log(outFile);
}

await main();