#!/usr/bin/env node
/** UI baseline: раскрытие до rAF, MutationObserver при одном изменении (10×10 и крупная схема). */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { startServer } from "../../../../../dev/server.mjs";
import { schemeCombinators } from "../../../../../test/browser/performance/editor-timing/fixtures.mjs";
import { median, p95 } from "../../../../../test/browser/performance/editor-timing/stats.mjs";
import { draftStorageKey } from "../../../../../src/draft-store.js";

const REPS = Number(process.env.BASELINE_UI_REPS ?? 30);
const WARMUP = Number(process.env.BASELINE_UI_WARMUP ?? 3);
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

function summarize(values) {
  if (!values.length) return { n: 0, median: null, p95: null, max: null, raw: [] };
  return {
    n: values.length,
    median: median(values),
    p95: p95(values),
    max: Math.max(...values),
    raw: values,
  };
}

function makeDraft(scheme) {
  return JSON.stringify({
    format: "f-logic-draft",
    version: 1,
    active: "s1",
    scheme,
    tree: [{ id: "s1", type: "section", name: "Main", scheme, children: [] }],
  });
}

async function measureExpandToRaf(page, selector) {
  return page.evaluate(async (sel) => {
    const target = document.querySelector(sel);
    if (!target) return { ok: false, reason: "missing-target" };
  const start = performance.now();
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    const before = performance.now();
    if (target instanceof HTMLDetailsElement) target.open = !target.open;
    else target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    const after = performance.now();
    return { ok: true, expandToFirstRafMs: after - before, prepMs: before - start };
  }, selector);
}

async function measureMutationOnSingleEdit(page) {
  return page.evaluate(async () => {
    const panel = document.querySelector("#live-signals");
    if (!panel) return { ok: false, reason: "no-panel" };
    let count = 0;
    const observer = new MutationObserver(() => { count += 1; });
    observer.observe(panel, { childList: true, subtree: true, attributes: true });
    const field = document.querySelector("#document");
    const at = Math.max(1, Math.floor(field.value.length / 2));
    const t0 = performance.now();
    field.focus();
    field.setSelectionRange(at, at);
    field.setRangeText(" ", at, at, "end");
    field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: " " }));
    await new Promise((resolve) => setTimeout(resolve, 150));
    observer.disconnect();
    return { ok: true, mutationCount: count, handlerMs: performance.now() - t0 };
  });
}

async function runViewport(browser, origin, { width, schemeLabel, scheme }) {
  const key = draftStorageKey("/factorio-ide/pages/configure/");
  const body = makeDraft(scheme);
  const expandSamples = [];
  const mutationSamples = [];
  for (let rep = 0; rep < WARMUP + REPS; rep += 1) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    await page.addInitScript((entry) => localStorage.setItem(entry.key, entry.body), { key, body });
    await page.goto(`${origin}/factorio-ide/pages/configure/`);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен", { timeout: 240_000 });
    await page.waitForFunction(() => Boolean(document.__topologyPlanner?.current), { timeout: 60_000 });
    const expand = await measureExpandToRaf(page, "#live-signals details.fl-network-block__links, #live-signals details.fl-network-block__signal");
    const mutation = await measureMutationOnSingleEdit(page);
    await context.close();
    if (rep < WARMUP) continue;
    if (expand.ok) expandSamples.push(expand.expandToFirstRafMs);
    if (mutation.ok) mutationSamples.push(mutation.mutationCount);
  }
  return {
    width,
    schemeLabel,
    expandToFirstRafMs: summarize(expandSamples),
    mutationCountOnSpace: summarize(mutationSamples),
  };
}

async function main() {
  const server = await startServer({ host: "127.0.0.1", port: 0 });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const tenByTen = schemeCombinators(10);
  const large = schemeCombinators(800);
  const rows = [];
  rows.push(await runViewport(browser, origin, { width: 390, schemeLabel: "10x10", scheme: tenByTen }));
  rows.push(await runViewport(browser, origin, { width: 1440, schemeLabel: "10x10", scheme: tenByTen }));
  rows.push(await runViewport(browser, origin, { width: 1440, schemeLabel: "~1000-lines", scheme: large }));
  await browser.close();
  await new Promise((resolve) => server.close(resolve));

  const payload = {
    capturedAt: new Date().toISOString(),
    warmup: WARMUP,
    reps: REPS,
    productionProfile: { debounceMs: 1000, fastAnalysisHooks: false },
    limitation:
      "Счётчики Simulation→Networks→Presentation→DOM на продукте ещё не инструментированы; вместо них mutationCount и раскрытие до rAF.",
    scenarios: rows,
  };
  writeFileSync(path.join(here, "ui-timing-raw.json"), `${JSON.stringify(payload, null, 2)}\n`);
  console.log(JSON.stringify({ scenarios: rows.map((row) => ({ width: row.width, scheme: row.schemeLabel, expand: row.expandToFirstRafMs, mutation: row.mutationCountOnSpace })) }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});