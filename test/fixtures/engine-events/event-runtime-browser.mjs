import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { createPlaywrightChromium, createRunnerBrowserContext } from "../../../dev/browser-test-profile.mjs";
import { locate } from "../../../dev/server.mjs";
import { limit } from "../workers/browser.mjs";
import {
  EVENT_WORKER_SCRIPT,
  appRuntimeCore,
  mediatorRuntimeCore,
} from "./runtime-allowlist.mjs";
import { randomUUID } from "node:crypto";
import { attachGuestProbe } from "./runtime-isolation.mjs";
import { observeSource } from "./runtime-passive-budget.mjs";
import { supply } from "./trusted-station-bundle.mjs";
import { markApp, cleanApp, controlPath } from "./runtime-ew12-stand.mjs";
import { eventWorkerEntryPresent, proveRegisteredEntry404 } from "./runtime-entry-state.mjs";
import { formatRuntimeStandReport } from "./runtime-stand-report.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const viewport = { width: 1440, height: 900 };
const workerScriptCsp = (blocked) =>
  "script-src 'self'" + (blocked ? "" : " blob:") + "; worker-src 'none'; connect-src 'none'; default-src 'none'";

function normalize(pathname) {
  return pathname.split("?")[0].replace(/^\/factorio-ide\//, "/");
}

function expandAllow(prefix, paths) {
  const out = new Set();
  for (const item of paths) {
    out.add(item);
    if (item.startsWith(prefix)) out.add(item.slice(prefix.length));
  }
  return out;
}

function applyCrossOriginHeaders(res, isolated, path, blocked) {
  if (isolated) {
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  }
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  if (path === EVENT_WORKER_SCRIPT) {
    res.setHeader("Content-Security-Policy", workerScriptCsp(blocked));
  }
}

async function startServer(host, allow, isolated, journal, options = {}) {
  const { frameSrc } = options;
  let listenerOrigin = null;
  const server = createServer(async (req, res) => {
    try {
      const rawUrl = req.url ?? "";
      const path = options.publication ? rawUrl.split("?")[0] : normalize(rawUrl);
      const allowed = allow.has(path) && (!options.publication || rawUrl === path ||
        (path.endsWith("event-runtime-mediator.html") && /^\?attempt=[a-f0-9-]{36}$/.test(rawUrl.slice(path.length))));
      if (req.method !== "GET" || !allowed) {
        journal.push({
          host, origin: listenerOrigin, path, rawUrl, method: req.method, allowed: false, status: 403, bodyLength: 0,
        });
        return res.writeHead(403).end();
      }
      const resource = path === options.dataPath ? { status: 200, body: JSON.stringify(options.publication) }
        : path === controlPath ? { status: 200, body: "export const value = 37;" } : await locate(root, path);
      if (resource.status !== 200) {
        journal.push({
          host, origin: listenerOrigin, path, rawUrl, allowed: true, status: resource.status, bodyLength: 0,
          eventWorkerScript: path === EVENT_WORKER_SCRIPT || path.endsWith("event-worker.js"),
        });
        return res.writeHead(resource.status).end();
      }
      applyCrossOriginHeaders(res, isolated, path, options.blocked);
      let body = resource.body;
      if (options.publication && path.endsWith("event-runtime-mediator.mjs")) {
        const dataPath = options.enabled ? options.dataPath : null;
        body = body.toString().replace("const dataPath = null;", "const dataPath = " + JSON.stringify(dataPath) + ";")
          .replace("const setup = null;", "const setup = " + JSON.stringify(options.bootstrap) + ";");
      }
      if (options.observed && (path === EVENT_WORKER_SCRIPT || path.startsWith("/src/engine/"))) {
        body = observeSource(body.toString(), path === EVENT_WORKER_SCRIPT, options.budget);
      }
      if (path.endsWith("event-runtime-mediator.html")) {
        const parent = options.appOrigin ?? "";
        const resource = options.enabled ? listenerOrigin + options.dataPath : "'none'";
        res.setHeader("Content-Security-Policy", "frame-ancestors " + parent +
          "; script-src 'self'; worker-src 'self'; connect-src " + resource + "; default-src 'none'");
        body = body.toString().replace("<title>", '<meta name="app-origin" content="' + parent + '"><title>');
      }
      if (frameSrc && path.endsWith("event-runtime-app.html")) {
        res.setHeader("Content-Security-Policy", "frame-src " + frameSrc + "; default-src 'self'");
      }
      const type = path.endsWith(".html") ? "text/html"
        : path.endsWith(".json") ? "application/json" : "text/javascript";
      res.setHeader("Content-Type", type + "; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      if (path === controlPath) res.setHeader("Access-Control-Allow-Origin", options.frameSrc);
      if (options.publication && path === options.dataPath) {
        res.setHeader("X-Content-Type-Options", "nosniff");
      }
      res.end(body);
      journal.push({
        host, origin: listenerOrigin, path, rawUrl, status: 200, bodyLength: body.length,
        eventWorkerScript: path === EVENT_WORKER_SCRIPT || path.endsWith("event-worker.js"),
        mediatorHtml: path.endsWith("event-runtime-mediator.html"),
        mediatorModule: path.endsWith("event-runtime-mediator.mjs"),
        coop: res.getHeader("Cross-Origin-Opener-Policy") ?? null,
        coep: res.getHeader("Cross-Origin-Embedder-Policy") ?? null,
        csp: res.getHeader("Content-Security-Policy") ?? null,
      });
    } catch {
      res.writeHead(500).end();
    }
  });
  server.listen(0, host);
  await once(server, "listening");
  const port = server.address().port;
  listenerOrigin = "http://" + host + ":" + port;
  return server;
}

async function openContext(browser, profile) {
  return Object.hasOwn(browser, "newContext")
    ? browser.newContext({ flBrowserProfile: profile, viewport })
    : createRunnerBrowserContext(browser, { profile, viewport });
}

async function productionContext(browser, profile) {
  const probe = await openContext(browser, profile);
  const prototype = Object.getPrototypeOf(probe);
  await probe.close();
  const original = prototype.addInitScript;
  const registrations = [];
  prototype.addInitScript = function (script, ...args) {
    const body = String(script?.content ?? script);
    if (body.includes("__flRunnerProfile")) {
      registrations.push(body.includes("fast-mock") ? "fast-mock" : "production");
    }
    return original.call(this, script, ...args);
  };
  try {
    const context = await openContext(browser, profile);
    return { context, registrations };
  } finally {
    prototype.addInitScript = original;
  }
}

async function contextRun(browser, variant, exercise) {
  const { mode, profile = "production", prefix = "/factorio-ide", test: testId } = variant;
  const deadline = Date.now() + 60_000;
  const isolated = mode === "atomic";
  const journal = [];
  const appAllow = expandAllow(prefix, appRuntimeCore());
  const mediatorAllow = new Set(mediatorRuntimeCore());
  const { kind, observed } = variant;
  const { labels, publication, expectedSeal, dataPath, enabled, bootstrap } = await supply(variant);
  if (enabled) mediatorAllow.add(dataPath);
  let appServer;
  let mediatorServer;
  let context;
  try {
    const mediatorOptions = { bootstrap, dataPath, publication, enabled, observed, blocked: kind === "blocked",
      budget: ["EW-05", "EW-06", "EW-07", "EW-08"].includes(testId) };
    mediatorServer = await startServer("127.0.0.2", mediatorAllow, isolated, journal, mediatorOptions);
    const mediatorOrigin = "http://127.0.0.2:" + mediatorServer.address().port;
    appServer = await startServer("127.0.0.1", appAllow, isolated, journal, { frameSrc: mediatorOrigin });
    const appOrigin = "http://127.0.0.1:" + appServer.address().port;
    mediatorOptions.appOrigin = appOrigin;

    const opened = await productionContext(browser, profile);
    context = opened.context;
    assert.deepEqual(opened.registrations, ["production"]);
    context.setDefaultTimeout(10_000);
    context.setDefaultNavigationTimeout(30_000);
    const page = await context.newPage();
    const pageTrace = { pageerror: [], requestfailed: [], consoleError: [] };
    page.on("pageerror", (message) => pageTrace.pageerror.push(String(message)));
    page.on("requestfailed", (request) => {
      pageTrace.requestfailed.push({
        url: request.url(),
        failure: request.failure()?.errorText ?? "failed",
      });
    });
    page.on("console", (message) => {
      if (message.type() === "error") pageTrace.consoleError.push(message.text());
    });
    const starts = [];
    const stops = [];
    page.on("worker", (worker) => {
      starts.push(worker.url());
      worker.once("close", () => stops.push(worker.url()));
    });
    const expectedGuest = mediatorOrigin + EVENT_WORKER_SCRIPT;
    const response = await page.goto(appOrigin + prefix + "/test/fixtures/engine-events/event-runtime-app.html");
    assert.equal(response.status(), 200);
    const shell = await page.evaluate(async () => ({
      isolated: crossOriginIsolated,
      width: innerWidth,
      height: innerHeight,
      profile: window.__flRunnerProfile,
      native: [window.setTimeout, window.clearTimeout, window.requestAnimationFrame]
        .every((fn) => /\[native code\]/.test(String(fn))),
    }));
    assert.equal(shell.isolated, isolated);
    assert.equal(shell.width, viewport.width);
    assert.equal(shell.height, viewport.height);
    assert.equal(shell.profile, profile);
    assert.equal(shell.native, true);
    assert.equal(response.headers()["content-security-policy"], "frame-src " + mediatorOrigin + "; default-src 'self'");
    const stand = {
      journal,
      pageTrace,
      appOrigin,
      mediatorOrigin,
      prefix,
      isolated,
      starts,
      stops,
      expectedGuest,
      dataPath, enabled,
    };
    const app = testId === "EW-12" && kind === "station" ? await markApp(page) : null;
    const sessions = await attachGuestProbe(browser, page, stand, { variant, publication, bootstrap, app });
    if (testId === "EW-12") {
      for (const path of ["/preparation/" + randomUUID() + ".json", "/index.html",
        "/test/fixtures/engine-events/ew-station-program.mjs", "/data/signal-catalog/2.1.24/base.json",
        "/src/catalog/index.js", "/test/fixtures/workers/event-port-inert-worker.mjs", "/pages/configure/index.html"]) {
        assert.equal((await fetch(mediatorOrigin + path)).status, 403, path);
        assert.ok(journal.some((row) => row.path === path && row.origin === mediatorOrigin && row.status === 403));
      }
    }
    let result;
    try {
      result = await limit(
        exercise(page, { ...variant, appOrigin, mediatorOrigin, prefix, testId, labels, expectedSeal }, stand),
        deadline - Date.now(),
        variant.name ?? testId,
      );
    } catch (exerciseError) {
      const report = formatRuntimeStandReport({
        journal,
        mediatorOrigin,
        appOrigin,
        prefix,
        pageTrace,
        workerStarts: starts,
        entryOnDisk: eventWorkerEntryPresent() ? "present" : "absent",
      });
      const proof = proveRegisteredEntry404(journal, { mediatorOrigin });
      const proofBlock = proof.diagnostics.length ? "\n--- entry proof ---\n" + proof.diagnostics.join("\n") : "";
      throw new Error(exerciseError.message + "\n--- runtime stand ---\n" + report + proofBlock);
    } finally {
      if (app) await cleanApp(page, app.keys);
    }
    const rows = journal.filter((row) => row.origin === mediatorOrigin && row.status === 200);
    assert.ok(rows.every((row) => mediatorAllow.has(row.path)));
    assert.equal(rows.filter((row) => row.path === dataPath).length, enabled ? sessions.size : 0);
    const frames = rows.filter((row) => row.mediatorHtml);
    assert.equal(frames.length, sessions.size);
    assert.ok(sessions.size > 0 && [...sessions.values()].every((session) => session.stopped));
    for (const row of frames) {
      const connect = enabled ? mediatorOrigin + dataPath : "'none'";
      assert.equal(row.csp, "frame-ancestors " + appOrigin +
        "; script-src 'self'; worker-src 'self'; connect-src " + connect + "; default-src 'none'");
      assert.equal(row.coep, isolated ? "require-corp" : null);
    }
    const scripts = rows.filter((row) => row.eventWorkerScript);
    assert.ok(scripts.length >= sessions.size);
    for (const row of scripts) {
      assert.equal(row.csp, workerScriptCsp(kind === "blocked"));
      assert.equal(row.coep, isolated ? "require-corp" : null);
    }
    const end = Date.now() + 9000;
    while (starts.length !== stops.length && Date.now() < end) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.deepEqual([...stops].sort(), [...starts].sort(), "завершение реальных Worker");
    assert.ok(starts.includes(appOrigin + prefix + "/test/fixtures/engine-events/event-runtime-client.mjs"));
    checkGuestTerminated(starts, stops, expectedGuest);
    return { result, stand };
  } finally {
    try {
      await context?.close();
    } finally {
      for (const server of [appServer, mediatorServer].filter(Boolean)) {
        const stopped = once(server, "close");
        server.closeAllConnections?.();
        server.close();
        await stopped;
      }
    }
  }
}

function checkGuestTerminated(starts, stops, url) {
  assert.ok(starts.filter((u) => u === url).length >= 1, "гость создавался");
  assert.equal(stops.filter((u) => u === url).length, starts.filter((u) => u === url).length);
}

export async function runEventRuntimeBrowser(t, variants, exercise) {
  const browser = await createPlaywrightChromium().launch({ headless: true, timeout: 30_000 });
  try {
    const failures = [];
    for (const variant of variants) {
      const name = [variant.test ?? t.name, variant.kind, variant.mode,
        variant.observed ? "observed" : "native", variant.profile ?? "production"].join(" ");
      try {
        const outcome = await contextRun(browser, { ...variant, test: variant.test ?? t.name }, exercise);
        t.diagnostic(name + " ok, Worker " + outcome.stand.starts.length + " " + JSON.stringify(outcome.result));
        if (variant.testId === "EW-12") t.diagnostic(JSON.stringify({
          journal: outcome.stand.journal, violations: outcome.stand.violations,
        }));
      } catch (error) {
        const text = String(error.message ?? error);
        const cut = text.indexOf("\n--- runtime stand ---");
        if (cut >= 0) {
          t.diagnostic(name + " FAIL — " + text.slice(0, cut));
          t.diagnostic(text.slice(cut + 1).trim());
        } else if (text.includes("\n--- entry proof ---")) {
          t.diagnostic(name + " FAIL — " + text.split("\n---")[0]);
          t.diagnostic(text.slice(text.indexOf("--- entry proof ---")).trim());
        } else {
          t.diagnostic(name + " FAIL — " + text);
        }
        failures.push(error);
      }
    }
    if (failures.length) throw failures[0];
  } finally {
    await browser.close();
  }
}