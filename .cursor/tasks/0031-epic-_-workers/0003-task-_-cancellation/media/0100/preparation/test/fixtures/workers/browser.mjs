import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { createPlaywrightChromium, createRunnerBrowserContext } from "../../../dev/browser-test-profile.mjs";
import { locate } from "../../../dev/server.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const viewport = { width: 1440, height: 900 };
const files = [
  "/test/fixtures/workers/stand.html",
  "/test/fixtures/workers/probe-worker.mjs",
  "/test/fixtures/workers/observe.mjs",
  "/test/fixtures/workers/lifecycle-page.mjs",
  "/test/fixtures/workers/lifecycle-worker.mjs",
  "/src/workers/index.js",
  "/src/workers/protocol.js",
  "/src/workers/lifecycle.js",
  "/src/workers/cancellation.js",
  "/src/workers/recovery.js",
];

async function serve(isolated, extras) {
  const allow = new Set([...files, ...extras]);
  const server = createServer(async (req, res) => {
    try {
      const path = req.url.split("?")[0].replace(/^\/factorio-ide\//, "/");
      if (req.method !== "GET" || !allow.has(path)) return res.writeHead(404).end();
      const resource = await locate(root, path);
      if (resource.status !== 200) return res.writeHead(resource.status).end();
      if (isolated) {
        res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
        res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
      }
      const type = path.endsWith(".html") ? "text/html" : path.endsWith(".json") ?
        "application/json" : "text/javascript";
      res.setHeader("Content-Type", type + "; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(resource.body);
    } catch {
      res.writeHead(500).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
}

export async function limit(work, duration, label) {
  let timer;
  try {
    return await Promise.race([work, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Дедлайн — " + label)), duration);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

async function openContext(browser, profile) {
  return Object.hasOwn(browser, "newContext")
    ? browser.newContext({ flBrowserProfile: profile, viewport })
    : createRunnerBrowserContext(browser, { profile, viewport });
}

// Вызовы addInitScript считаем до навигации. Вторую запись того же значения
// нельзя обнаружить одним чтением window.__flRunnerProfile после загрузки.
async function monitorProfiles(browser) {
  const probe = await openContext(browser, "production");
  const prototype = Object.getPrototypeOf(probe);
  await probe.close();
  const original = prototype.addInitScript;
  const registrations = new WeakMap();
  prototype.addInitScript = function (script, ...args) {
    const body = String(script?.content ?? script);
    if (body.includes("__flRunnerProfile")) {
      const list = registrations.get(this) ?? [];
      list.push(body.includes("fast-mock") ? "fast-mock" : "production");
      registrations.set(this, list);
    }
    return original.call(this, script, ...args);
  };
  return {
    registrations,
    restore() { prototype.addInitScript = original; },
  };
}

async function contextRun(browser, monitor, variant, exercise) {
  const { mode, profile = "production", prefix = "/factorio-ide", extras = [] } = variant;
  const deadline = Date.now() + 60_000;
  const isolated = mode === "atomic";
  const server = await serve(isolated, extras);
  let context;
  try {
    context = await openContext(browser, profile);
    assert.deepEqual(monitor.registrations.get(context), [profile]);
    context.setDefaultTimeout(10_000);
    context.setDefaultNavigationTimeout(30_000);
    const page = await context.newPage();
    const opened = [];
    const closed = [];
    page.on("worker", (worker) => {
      opened.push(worker);
      worker.once("close", () => closed.push(worker));
    });
    const origin = "http://127.0.0.1:" + server.address().port;
    const response = await page.goto(origin + prefix + "/test/fixtures/workers/stand.html");
    assert.equal(response.status(), 200);
    const actual = await page.evaluate(async () => {
      const start = performance.now();
      await new Promise((resolve) => setTimeout(resolve, 20));
      return {
        profile: window.__flRunnerProfile, isolated: crossOriginIsolated,
        width: innerWidth, height: innerHeight, duration: performance.now() - start,
        native: [Worker, MessageChannel, setTimeout, performance.now].every((fn) =>
          Function.prototype.toString.call(fn).includes("[native code]")),
      };
    });
    assert.equal(actual.profile, profile);
    assert.equal(actual.isolated, isolated);
    assert.equal(actual.native, true);
    assert.ok(actual.duration >= 15, "таймер не должен быть ускорен");
    assert.equal(actual.width, viewport.width);
    assert.equal(actual.height, viewport.height);
    const result = await limit(exercise(page, variant), deadline - Date.now(), variant.name);
    const end = Math.min(deadline, Date.now() + 10_000);
    while (opened.length !== closed.length && Date.now() < end) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.equal(opened.length, closed.length, "не все реальные Worker завершены");
    assert.ok(opened.every((worker) => closed.includes(worker)));
    if (result?.starts !== undefined) assert.equal(opened.length, result.starts);
    return { result, opened: opened.length, profile, isolated };
  } finally {
    try {
      await context?.close();
    } finally {
      const stopped = once(server, "close");
      server.close();
      server.closeAllConnections();
      await stopped;
    }
  }
}

export async function runBrowser(t, variants, exercise) {
  const browser = await createPlaywrightChromium().launch({ headless: true, timeout: 30_000 });
  let monitor;
  try {
    monitor = await monitorProfiles(browser);
    t.diagnostic("Профиль Chromium через " + (Object.hasOwn(browser, "newContext") ?
      "preload" : "createRunnerBrowserContext"));
    const results = [];
    const failures = [];
    for (const variant of variants) {
      const name = [t.name, variant.mode, variant.name, variant.profile ?? "production"].join(" ");
      try {
        const outcome = await contextRun(browser, monitor, variant, exercise);
        results.push(outcome.result);
        t.diagnostic(name + " PASS, Worker созданы и завершены " + outcome.opened +
          ", crossOriginIsolated=" + outcome.isolated + ", " + JSON.stringify(outcome.result));
      } catch (error) {
        t.diagnostic(name + " FAIL — " + error.message);
        failures.push(error);
      }
    }
    if (failures.length) throw failures[0];
    assert.equal(results.length, variants.length);
    return results;
  } finally {
    monitor?.restore();
    await browser.close();
  }
}
