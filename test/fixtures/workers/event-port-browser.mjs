import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { createPlaywrightChromium, createRunnerBrowserContext } from "../../../dev/browser-test-profile.mjs";
import { locate } from "../../../dev/server.mjs";
import { limit } from "./browser.mjs";
import { probeStandHttp } from "./event-port-http.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const viewport = { width: 1440, height: 900 };
const workerScriptCsp = "script-src 'self'; connect-src 'none'; default-src 'none'";

const mediatorCore = [
  "/test/fixtures/workers/event-port-mediator.html",
  "/test/fixtures/workers/event-port-mediator.mjs",
  "/test/fixtures/workers/event-port-inert-worker.mjs",
  "/test/fixtures/workers/event-port-contract.mjs",
  "/test/fixtures/workers/event-port-establish.mjs",
  "/test/fixtures/workers/event-port-port-log.mjs",
  "/test/fixtures/workers/event-port-stand.mjs",
  "/test/fixtures/workers/observe.mjs",
];

const workerModules = [
  "/src/workers/index.js",
  "/src/workers/protocol.js",
  "/src/workers/lifecycle.js",
  "/src/workers/cancellation.js",
];

const appCore = [
  ...workerModules,
  "/test/fixtures/workers/event-port-app.html",
  "/test/fixtures/workers/event-port-contract.mjs",
  "/test/fixtures/workers/event-port-control.mjs",
  "/test/fixtures/workers/event-port-page.mjs",
  "/test/fixtures/workers/event-port-runner.mjs",
  "/test/fixtures/workers/event-port-scenarios.mjs",
  "/test/fixtures/workers/event-port-establish.mjs",
  "/test/fixtures/workers/event-port-port-log.mjs",
  "/test/fixtures/workers/event-port-stand.mjs",
  "/test/fixtures/workers/observe.mjs",
];

function normalize(pathname) {
  return pathname.split("?")[0].replace(/^\/factorio-ide\//, "/");
}

function expandAllow(prefix, paths) {
  const out = new Set();
  for (const item of paths) {
    out.add(item);
    if (item.startsWith(prefix)) {
      out.add(item.slice(prefix.length));
    }
  }
  return out;
}

function ancestorFromRequest(rawUrl) {
  const query = rawUrl.includes("?") ? rawUrl.split("?")[1] : "";
  return new URLSearchParams(query).get("parent");
}

function applyCrossOriginHeaders(res, isolated, path) {
  if (isolated) {
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  }
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  if (path.endsWith("event-port-inert-worker.mjs") || path.endsWith("event-port-mediator.mjs")) {
    res.setHeader("Content-Security-Policy", workerScriptCsp);
  }
}

async function startServer(host, allow, isolated, journal, options = {}) {
  const { frameSrc } = options;
  const server = createServer(async (req, res) => {
    try {
      const rawUrl = req.url ?? "";
      const path = normalize(rawUrl);
      const allowed = allow.has(path);
      if (req.method !== "GET" || !allowed) {
        journal.push({ host, path, method: req.method, allowed: false, status: 403, bodyLength: 0 });
        return res.writeHead(403).end();
      }
      const resource = await locate(root, path);
      if (resource.status !== 200) {
        journal.push({ host, path, status: resource.status, bodyLength: 0 });
        return res.writeHead(resource.status).end();
      }
      applyCrossOriginHeaders(res, isolated, path);
      if (path.endsWith("event-port-mediator.html")) {
        const parent = ancestorFromRequest(rawUrl);
        if (parent) {
          res.setHeader("Content-Security-Policy",
            "frame-ancestors " + parent + "; script-src 'self'; connect-src 'none'; default-src 'none'");
        }
      }
      if (frameSrc && path.endsWith("event-port-app.html")) {
        res.setHeader("Content-Security-Policy", "frame-src " + frameSrc + "; default-src 'self'");
      }
      const type = path.endsWith(".html") ? "text/html"
        : path.endsWith(".json") ? "application/json" : "text/javascript";
      res.setHeader("Content-Type", type + "; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(resource.body);
      journal.push({
        host, path, status: 200, bodyLength: resource.body?.length ?? 0,
        coop: isolated ? "same-origin" : null,
        coep: isolated ? "require-corp" : null,
        corp: "cross-origin",
        csp: res.getHeader("Content-Security-Policy") ?? null,
      });
    } catch {
      res.writeHead(500).end();
    }
  });
  server.listen(0, host);
  await once(server, "listening");
  return server;
}

async function openContext(browser, profile) {
  return Object.hasOwn(browser, "newContext")
    ? browser.newContext({ flBrowserProfile: profile, viewport })
    : createRunnerBrowserContext(browser, { profile, viewport });
}

async function contextRun(browser, variant, exercise) {
  const { mode, profile = "production", prefix = "/factorio-ide", extras = [], test: testId } = variant;
  const deadline = Date.now() + 60_000;
  const isolated = mode === "atomic";
  const journal = [];
  const appAllow = expandAllow(prefix, [...appCore, ...extras]);
  const mediatorAllow = new Set(mediatorCore);
  let appServer;
  let mediatorServer;
  let context;
  try {
    mediatorServer = await startServer("127.0.0.2", mediatorAllow, isolated, journal, {});
    const mediatorOrigin = "http://127.0.0.2:" + mediatorServer.address().port;
    appServer = await startServer("127.0.0.1", appAllow, isolated, journal, { frameSrc: mediatorOrigin });
    const appOrigin = "http://127.0.0.1:" + appServer.address().port;
    const httpProbe = await probeStandHttp(appOrigin, mediatorOrigin, prefix);

    context = await openContext(browser, profile);
    context.setDefaultTimeout(15_000);
    context.setDefaultNavigationTimeout(30_000);
    const page = await context.newPage();
    const response = await page.goto(appOrigin + prefix + "/test/fixtures/workers/event-port-app.html");
    assert.equal(response.status(), 200);
    const shell = await page.evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { isolated: crossOriginIsolated, width: innerWidth, height: innerHeight };
    });
    assert.equal(shell.isolated, isolated);
    assert.equal(shell.width, viewport.width);
    const stand = { journal, httpProbe, appOrigin, mediatorOrigin, prefix, isolated, workerScriptCsp };
    const result = await limit(
      exercise(page, { ...variant, appOrigin, mediatorOrigin, prefix, testId }, stand),
      deadline - Date.now(),
      variant.name ?? testId,
    );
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

export async function runEventBrowser(t, variants, exercise) {
  const browser = await createPlaywrightChromium().launch({ headless: true, timeout: 30_000 });
  try {
    const results = [];
    const failures = [];
    for (const variant of variants) {
      const name = [variant.test ?? t.name, variant.mode, variant.name, variant.profile ?? "production"]
        .filter(Boolean).join(" ");
      try {
        const outcome = await contextRun(browser, { ...variant, test: variant.test ?? t.name }, exercise);
        results.push(outcome.result);
        t.diagnostic(name + " ok");
      } catch (error) {
        t.diagnostic(name + " FAIL — " + error.message);
        failures.push(error);
      }
    }
    if (failures.length) throw failures[0];
    assert.equal(results.length, variants.length);
    return results;
  } finally {
    await browser.close();
  }
}