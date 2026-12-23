#!/usr/bin/env node
/** Полный браузерный замер perform/render схемы (200 и 1000 блоков). Вне test:full. */

import { createRequire } from "node:module";
import { startServer } from "../../../../dev/server.mjs";
import { chooseSelect } from "../../choose-select.mjs";
import { REVISION_PROFILE, constantsSource, summarize } from "../../../unit/editor/revision-profile.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const PERFORM_TARGET = 1 + REVISION_PROFILE.warmup + REVISION_PROFILE.repetitions;
const POLL_MS = 500;
const MAX_WAIT_MS = 180_000;

function hasFlag(name) {
  return process.argv.includes(name);
}

function snapshot(page) {
  return page.evaluate(() => {
    const perform = performance.getEntriesByName("fl-editor-perform");
    const render = performance.getEntriesByName("fl-editor-render");
    return {
      tick: document.querySelector("#tick-value")?.textContent ?? null,
      playback: document.querySelector("#toolbar")?.dataset.playback ?? null,
      ariaBusy: document.querySelector("#toolbar")?.getAttribute("aria-busy") ?? null,
      playDisabled: document.querySelector("#play")?.disabled ?? null,
      performCount: perform.length,
      renderCount: render.length,
      lastPerformMs: perform.length ? perform[perform.length - 1].duration : null,
      lastRenderMs: render.length ? render[render.length - 1].duration : null,
    };
  });
}

async function waitForPerformMarks(page, { onSample } = {}) {
  const started = Date.now();
  let lastSample = null;
  while (Date.now() - started < MAX_WAIT_MS) {
    const elapsed = Date.now() - started;
    const sample = await snapshot(page);
    lastSample = sample;
    if (onSample) await onSample(elapsed, sample);
    if (sample.performCount >= PERFORM_TARGET) {
      return { elapsed, sample, reached: true };
    }
    await page.waitForTimeout(POLL_MS);
  }
  return { elapsed: Date.now() - started, sample: lastSample, reached: false };
}

async function measureSize(page, size, diagnostic) {
  const text = constantsSource(size);
  const timeline = [];
  await page.evaluate((source) => {
    const area = document.querySelector("#document");
    area.value = source;
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: source }));
  }, text);
  await page.waitForFunction(() => document.querySelector("#play")?.disabled === false);
  await page.evaluate(() => performance.clearMeasures());
  await page.locator("#play").click();

  let markAt30s = null;
  const wait = await waitForPerformMarks(page, {
    onSample: diagnostic
      ? async (elapsed, sample) => {
          timeline.push({ elapsedMs: elapsed, ...sample });
          if (markAt30s == null && elapsed >= 30_000) {
            markAt30s = { elapsedMs: elapsed, ...sample };
          }
        }
      : undefined,
  });

  if (!wait.reached) {
    throw new Error(
      `Размер ${size}: за ${wait.elapsed} мс набрано ${wait.sample?.performCount ?? 0}/${PERFORM_TARGET} perform`,
    );
  }

  await page.locator("#play").click();
  await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused");
  const measured = await page.evaluate(() => ({
    perform: performance.getEntriesByName("fl-editor-perform").map((entry) => entry.duration),
    render: performance.getEntriesByName("fl-editor-render").map((entry) => entry.duration),
    tick: document.querySelector("#tick-value")?.textContent,
  }));
  await page.locator("#reset").click();
  await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—");

  return {
    size,
    textLength: text.length,
    tick: measured.tick,
    waitMs: wait.elapsed,
    markAt30s,
    timeline: diagnostic ? timeline : undefined,
    launchPerform: summarize(measured.perform.slice(0, 1)),
    laterPerform: summarize(measured.perform.slice(1 + REVISION_PROFILE.warmup, PERFORM_TARGET)),
    render: summarize(measured.render),
  };
}

async function main() {
  const diagnostic = hasFlag("--diagnostic");
  const server = await startServer({ host: "127.0.0.1", port: 0 });
  const port = server.address().port;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const rows = [];

  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
    await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
      && document.querySelector("#toolbar")?.dataset.playback === "paused");
    await chooseSelect(page, "speed", "10");
    for (const size of REVISION_PROFILE.sizes) {
      rows.push(await measureSize(page, size, diagnostic));
    }
    console.log(JSON.stringify({
      phase: process.env.REVISION_PROFILE_PHASE ?? "revision-schema-perform",
      performTarget: PERFORM_TARGET,
      diagnostic,
      rows,
    }, null, 2));
  } finally {
    await context.close();
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});