import assert from "node:assert/strict";
import test from "node:test";
import os from "node:os";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { runBrowser } from "./browser.mjs";
import { files, N, verifySample } from "./summation.mjs";

const modes = ["atomic", "cooperative"];

function summary(values) {
  const sorted = [...values].sort((a, b) => a - b);
  assert.equal(sorted.length, 60);
  return { median: (sorted[29] + sorted[30]) / 2, p95: sorted[Math.ceil(0.95 * sorted.length) - 1],
    max: sorted.at(-1) };
}

// Два прогретых контекста с разными заголовками. Запросы идут строго
// последовательно. При смене порядка пары другой Worker остаётся свободен.
function session(t, mode) {
  const ready = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const running = runBrowser(t, [{ mode, name: "P05", extras: files }], async (page) => {
    const environment = await page.evaluate(async (mode) => {
      const { measurement } = await import("./cancellation-page.mjs");
      globalThis.bench = await measurement(mode);
      return {
        browser: navigator.userAgent, size: [innerWidth, innerHeight], cores: navigator.hardwareConcurrency,
        scale: devicePixelRatio, isolated: crossOriginIsolated,
      };
    }, mode);
    t.diagnostic(JSON.stringify({ mode, environment }));
    ready.resolve(page);
    try {
      await finish.promise;
      return { starts: 1 };
    } finally {
      await page.evaluate(() => globalThis.bench.close());
    }
  });
  running.catch((e) => ready.reject(e));
  return { ready: ready.promise, stop: finish.resolve, running };
}

test("WM-01", async (t) => {
  const declared = await readFile(new URL("../../../dev/versions.env", import.meta.url), "utf8");
  const image = Object.fromEntries(declared.trim().split("\n").map((line) => line.split("=")));
  const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE);
  const playwright = require("playwright/package.json").version;
  assert.equal(image.NODE, process.version);
  assert.equal(image.PLAYWRIGHT, playwright);
  assert.equal(image.LOCAL_TAG, "f-logic-dev:" + playwright);
  assert.ok(!process.env.NODE_V8_COVERAGE && !process.execArgv.some((arg) => arg.includes("inspect")));
  t.diagnostic(JSON.stringify({
    image, node: process.version, playwright, platform: os.platform(), release: os.release(),
    arch: os.arch(), cpu: os.cpus()[0].model, cores: os.availableParallelism(), memory: os.totalmem(),
    profile: "production", N, power: "нет данных хоста", refreshHz: "не измерена",
    wraps: "текста нет", phone: "не проверен", background: "проверяется снаружи контейнера",
  }));

  const sessions = Object.fromEntries(modes.map((m) => [m, session(t, m)]));
  const observations = { atomic: [], cooperative: [] };
  const rejected = [];
  let number = 0;
  try {
    const pages = {};
    for (const mode of modes) pages[mode] = await sessions[mode].ready;
    async function pair(series, index) {
      for (let attempt = 1; attempt <= 3; attempt++) {
        const order = number % 2 === 0 ? modes : [...modes].reverse();
        number++;
        const kept = {};
        const reasons = [];
        for (const mode of order) {
          const sample = await pages[mode].evaluate(async () => {
            const visible = !document.hidden;
            const item = await globalThis.bench.once();
            return { ...item, visible: visible && !document.hidden };
          });
          t.diagnostic(JSON.stringify({ series, index, attempt, mode, sample }));
          if (sample.processed === N && sample.signals === 0 && sample.status === undefined) {
            reasons.push(mode + " — A завершён до замены");
            continue;
          }
          const latency = verifySample(sample);
          if (series === "контроль") {
            assert.throws(() => verifySample({ ...sample, firstA: undefined }), /потеря метки/);
            assert.throws(() => verifySample({ ...sample, result: N }), /итог B/);
          }
          if (!sample.visible) reasons.push(mode + " — скрытая вкладка");
          kept[mode] = latency;
        }
        if (!reasons.length) {
          if (typeof series === "number") {
            for (const m of modes) observations[m].push(kept[m]);
          }
          return;
        }
        rejected.push({ series, index, attempt, reasons });
        t.diagnostic(JSON.stringify({ rejected: rejected.at(-1) }));
      }
      assert.fail("три несопоставимые пары");
    }

    await pair("контроль", 0);
    for (let i = 1; i <= 5; i++) await pair("прогрев", i);
    for (let series = 1; series <= 3; series++) {
      t.diagnostic(JSON.stringify({ series, start: new Date(), load: os.loadavg() }));
      for (let i = 1; i <= 20; i++) await pair(series, i);
      t.diagnostic(JSON.stringify({ series, end: new Date(), load: os.loadavg() }));
    }
    const atomic = summary(observations.atomic);
    const cooperative = summary(observations.cooperative);
    t.diagnostic(JSON.stringify({
      unit: "ms", atomic, cooperative, rejected,
      absoluteDifference: Object.fromEntries(Object.keys(atomic).map((key) =>
        [key, Math.abs(atomic[key] - cooperative[key])])),
      indicativeP95: 25, calibrated: false,
    }));
  } finally {
    for (const s of Object.values(sessions)) s.stop();
    await Promise.all(Object.values(sessions).map((s) => s.running));
  }
});
