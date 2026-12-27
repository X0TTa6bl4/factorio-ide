import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { createPlaywrightChromium, createRunnerBrowserContext } from "../../../dev/browser-test-profile.mjs";
import { locate } from "../../../dev/server.mjs";
import { limit } from "../workers/browser.mjs";
import { attachGuestProbe } from "./runtime-isolation.mjs";
import { observeSource } from "./runtime-passive-budget.mjs";
import { EVENT_WORKER_SCRIPT } from "./runtime-allowlist.mjs";
import { turnsAppAllowlist, turnsMediatorAllowlist } from "./turns-allowlist.mjs";
import { supply } from "./trusted-station-bundle.mjs";
import { createFaultsControl } from "./faults-browser-control.mjs";
import { instrumentFaults } from "./faults-hooks.mjs";
import { programForScenario } from "./turns-programs.mjs";
import { resolveTurnsCatalogProfile } from "./turns-catalog-profile.mjs";
import { resolveTurnsBrowserProfile, TURNS_BROWSER_PROFILE } from "./turns-stand-profile.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const viewport = { width: 1440, height: 900 };

function normalize(pathname) {
  return pathname.split("?")[0].replace(/^\/factorio-ide\//, "/");
}

function applyCrossOriginHeaders(res, isolated) {
  if (isolated) {
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  }
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
}

function observeBoundary(source) {
  const read = "function getChanges(base) {";
  assert.ok(source.includes(read), "точка чтения принятой границы");
  // Эта копия модуля видит тот же закрытый run, который читают оба маршрута.
  // До 0200 в run этих полей нет. Наблюдатель оставляет их отсутствующими.
  return source.replace(read, read + `
    {
      const snapshot = { tick: run.tick, version, runId };
      for (const field of ["queue", "error", "lost"]) {
        if (Object.hasOwn(run, field)) snapshot[field] = structuredClone(run[field]);
      }
      console.debug("ev-owner-boundary", JSON.stringify(snapshot));
    }`);
}

function observeEventPort(source, observeGuest) {
  const entry = "if (cleanup) await cleanup;\n      return result;";
  assert.ok(source.includes(entry), "точка принятия ответа EventPort");
  const sampleImport = observeGuest
    ? 'import { host as sampleTurnsGuest } from "../../test/fixtures/workers/event-port-stand.mjs";\n' : "";
  const sample = observeGuest
    ? `if (self.location.pathname.endsWith("/src/application/simulation-worker.js") && op !== "close") {
          const evidence = await sampleTurnsGuest("sample", { attempt: channel.attempt, requestId });
          calls = evidence.calls;
        }` : "";
  return sampleImport + source.replace(entry, `if (cleanup) await cleanup;
      if (item.sent && item.decision) {
        let calls;
        ${sample}
        const args = op === "prepare" ? [payload.runId, null, payload.seed]
          : op === "evaluate" ? [payload.turn, payload.inputs]
          : op === "commit" ? [payload.turn, payload.newVersion]
          : op === "discard" ? [payload.turn]
          : op === "restore" ? [payload.runId, payload.version, null, payload.inbox]
          : [payload.runId];
        console.debug("ev-owner-port", JSON.stringify({
          ...address, attempt: channel.attempt, seq: sequence, generation: 0,
          requestId, op, args, accepted: result.ok, calls,
        }));
      }
      return result;`);
}

async function startServer(host, allow, isolated, journal, options = {}) {
  let listenerOrigin = null;
  const server = createServer(async (req, res) => {
    try {
      const rawUrl = req.url ?? "";
      const path = options.publication ? rawUrl.split("?")[0] : normalize(rawUrl);
      const allowed = allow.has(path) && (!options.publication || rawUrl === path ||
        (path.endsWith("event-runtime-mediator.html") && /^\?attempt=[a-f0-9-]{36}$/.test(rawUrl.slice(path.length))));
      if (req.method !== "GET" || !allowed) {
        journal.push({ host, origin: listenerOrigin, path, rawUrl, status: 403, bodyLength: 0 });
        return res.writeHead(403).end();
      }
      const resource = path === options.dataPath
        ? { status: 200, body: JSON.stringify(options.publication) }
        : await locate(root, path);
      if (resource.status !== 200) {
        journal.push({ host, origin: listenerOrigin, path, rawUrl, status: resource.status, bodyLength: 0 });
        return res.writeHead(resource.status).end();
      }
      applyCrossOriginHeaders(res, isolated);
      let body = resource.body;
      if (options.boundaryObserved && path === "/src/engine/simulation.js") {
        body = observeBoundary(body.toString());
      }
      if (options.portObserved && path === "/src/application/event-port.js") {
        body = observeEventPort(body.toString(), options.observeGuest);
      }
      if (options.nestedControl && path === "/src/application/simulation-worker.js") {
        body = body.toString() + '\nimport "../../test/fixtures/engine-events/event-turns-worker-control.mjs";\n';
      }
      if (options.randomObserved && path === "/src/engine/random.js") {
        const entry = "export function randomUnit({ seed, phase, tick, deviceId, index }) {";
        const source = body.toString();
        assert.ok(source.includes(entry), "вход randomUnit");
        body = source.replace(entry, entry + '\n  console.debug("ev14-random-input", { seed, phase, tick, deviceId, index });');
      }
      if (options.faults) body = instrumentFaults(path, body.toString(), options.faults);
      if (options.observed && path === EVENT_WORKER_SCRIPT) body = observeSource(body.toString(), true, false);
      if (path === EVENT_WORKER_SCRIPT) {
        res.setHeader("Content-Security-Policy",
          "script-src 'self' blob:; worker-src 'none'; connect-src 'none'; default-src 'none'");
      }
      if (path.endsWith("event-runtime-mediator.html")) {
        const { appOrigin } = options;
        const resource = options.enabled ? listenerOrigin + options.dataPath : "'none'";
        res.setHeader("Content-Security-Policy", "frame-ancestors " + appOrigin +
          "; script-src 'self'; worker-src 'self'; connect-src " + resource + "; default-src 'none'");
        body = body.toString().replace("<title>", '<meta name="app-origin" content="' + appOrigin + '"><title>');
      }
      if (options.publication && path.endsWith("event-runtime-mediator.mjs")) {
        const dataPath = options.enabled ? options.dataPath : null;
        body = body.toString()
          .replace("const dataPath = null;", "const dataPath = " + JSON.stringify(dataPath) + ";")
          .replace("const setup = null;", "const setup = " + JSON.stringify(options.bootstrap) + ";");
      }
      if (options.frameSrc && path.endsWith("event-turns-app.html")) {
        res.setHeader("Content-Security-Policy", "frame-src " + options.frameSrc + "; default-src 'self'");
      }
      const type = path.endsWith(".html") ? "text/html"
        : path.endsWith(".json") ? "application/json" : "text/javascript";
      res.setHeader("Content-Type", type + "; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.end(body);
      journal.push({
        host, origin: listenerOrigin, path, rawUrl, status: 200, bodyLength: body.length,
        eventWorkerScript: path === EVENT_WORKER_SCRIPT || path.endsWith("event-worker.js"),
      });
    } catch {
      res.writeHead(500).end();
    }
  });
  server.listen(0, host);
  await once(server, "listening");
  listenerOrigin = "http://" + host + ":" + server.address().port;
  return server;
}

async function openContext(browser, browserProfile) {
  return Object.hasOwn(browser, "newContext")
    ? browser.newContext({ flBrowserProfile: browserProfile, viewport })
    : createRunnerBrowserContext(browser, { profile: browserProfile, viewport });
}

async function productionContext(browser, browserProfile) {
  const probe = await openContext(browser, browserProfile);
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
    const context = await openContext(browser, browserProfile);
    return { context, registrations };
  } finally {
    prototype.addInitScript = original;
  }
}

async function installRandomProbe(page, guestUrl) {
  const observed = new Map();
  await page.exposeFunction("watchTurnRandom", async (attempt) => {
    const worker = page.workers().find((candidate) => candidate.url() === guestUrl);
    assert.ok(worker, "нет EventWorker для наблюдения randomUnit");
    const handle = await worker.evaluateHandle(() => {
      const records = [];
      const debug = console.debug.bind(console);
      console.debug = (label, ...args) => {
        if (label === "ev14-random-input") records.push(structuredClone(args[0]));
        else debug(label, ...args);
      };
      return () => records.splice(0);
    });
    observed.set(attempt, handle);
    worker.once("close", () => observed.delete(attempt));
  });
  await page.exposeFunction("readTurnRandom", (attempt) => {
    const handle = observed.get(attempt);
    assert.ok(handle, "нет наблюдателя для попытки " + attempt);
    return handle.evaluate((read) => read());
  });
}

async function contextRun(browser, variant, exercise) {
  const { mode, prefix = "/factorio-ide" } = variant;
  const catalogProfile = resolveTurnsCatalogProfile(variant);
  const browserProfile = resolveTurnsBrowserProfile(variant);
  const isolated = mode === "atomic";
  const journal = [];
  const appAllow = new Set(turnsAppAllowlist());
  const mediatorAllow = new Set(turnsMediatorAllowlist());
  const bundle = await supply({ testId: "EW-01", kind: "station", executionProfile: variant.executionProfile });
  if (variant.scenario !== "e02") {
    bundle.publication.program = programForScenario(variant.scenario ?? "station", variant.variant);
    mediatorAllow.add(bundle.dataPath);
  } else {
    bundle.enabled = false;
  }
  let appServer;
  let mediatorServer;
  const observed = variant.nestedControl || ["ev01", "ev02", "ev03", "ev13"].includes(variant.scenario);
  let context;
  try {
    const mediatorOptions = {
      bootstrap: bundle.bootstrap,
      dataPath: bundle.dataPath,
      publication: bundle.publication,
      enabled: bundle.enabled,
      observed,
      randomObserved: variant.scenario === "ev14",
      faults: variant.scenario === "guard" ? variant : null,
    };
    mediatorServer = await startServer("127.0.0.2", mediatorAllow, isolated, journal, mediatorOptions);
    const mediatorOrigin = "http://127.0.0.2:" + mediatorServer.address().port;
    appServer = await startServer("127.0.0.1", appAllow, isolated, journal, {
      frameSrc: mediatorOrigin,
      faults: variant.scenario === "guard" ? { ...variant, app: true } : null,
      boundaryObserved: true,
      nestedControl: variant.nestedControl,
      observeGuest: observed,
      portObserved: variant.scenario === "ev14" || variant.route === "worker" && !["e02", "guard"].includes(variant.scenario),
    });
    const appOrigin = "http://127.0.0.1:" + appServer.address().port;
    mediatorOptions.appOrigin = appOrigin;

    const opened = await productionContext(browser, browserProfile);
    context = opened.context;
    assert.deepEqual(opened.registrations, [TURNS_BROWSER_PROFILE]);
    context.setDefaultTimeout(10_000);
    context.setDefaultNavigationTimeout(30_000);
    const page = await context.newPage();
    const diagnostics = [];
    const ownerBoundaries = [];
    const ownerPort = [];
    const workers = new Map();
    page.on("pageerror", (error) => diagnostics.push(error.message));
    page.on("requestfailed", (request) => diagnostics.push(request.url() + " " + request.failure()?.errorText));
    page.on("console", (message) => {
      if (message.type() === "error") diagnostics.push(message.text());
      if (message.type() !== "debug") return;
      const [tag, ...rest] = message.text().split(" ");
      const path = message.location().url;
      if (tag === "ev-owner-boundary" && path === appOrigin + prefix + "/src/engine/simulation.js") {
        ownerBoundaries.push(JSON.parse(rest.join(" ")));
      }
      if (tag === "ev-owner-port" && path === appOrigin + prefix + "/src/application/event-port.js") {
        ownerPort.push(JSON.parse(rest.join(" ")));
      }
    });
    page.on("worker", (worker) => {
      const entry = { closed: false };
      workers.set(worker.url(), entry);
      worker.once("close", () => { entry.closed = true; });
    });
    const response = await page.goto(appOrigin + prefix + "/test/fixtures/engine-events/event-turns-app.html");
    assert.equal(response.status(), 200);
    const shell = await page.evaluate(() => ({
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
    assert.equal(shell.profile, browserProfile);
    assert.equal(shell.native, true);
    assert.equal(response.headers()["content-security-policy"],
      "frame-src " + mediatorOrigin + "; default-src 'self'");
    const stand = { journal, appOrigin, mediatorOrigin, prefix, isolated, catalogProfile, browserProfile };
    if (variant.scenario === "guard") stand.faults = await createFaultsControl(page);
    if (variant.scenario !== "e02") {
      await attachGuestProbe(browser, page, {
        ...stand, expectedGuest: mediatorOrigin + EVENT_WORKER_SCRIPT,
      }, { ...bundle, variant: { testId: variant.testName, kind: "station", observed, concurrentGuests: variant.scenario === "guard" } });
    }
    if (variant.scenario === "ev14") await installRandomProbe(page, mediatorOrigin + EVENT_WORKER_SCRIPT);
    await page.exposeFunction("ownerBoundaryCursor", () => ownerBoundaries.length);
    await page.exposeFunction("readOwnerBoundary", async ({ runId, version, cursor }) => {
      const snapshot = () => ownerBoundaries.slice(cursor).findLast(
        (entry) => entry.runId === runId && entry.version === version);
      const deadline = Date.now() + 1000;
      while (!snapshot() && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 10));
      const entry = snapshot();
      assert.ok(entry, "TURNS_STAND_BLOCKED: нет снимка загруженного модуля владельца");
      for (const field of ["queue", "error", "lost"]) {
        assert.ok(Object.hasOwn(entry, field), "TURNS_STAND_BLOCKED: в закрытом run владельца нет " + field);
      }
      assert.ok(Array.isArray(entry.queue), "принятая очередь Message[]");
      assert.ok(entry.error === null || typeof entry.error?.code === "string", "текущий Fault");
      assert.equal(typeof entry.lost, "boolean", "признак lost у владельца");
      return entry;
    });
    await page.exposeFunction("readOwnerEventPort", async (scope, expectedCount = 1) => {
      const currentRows = () => ownerPort.filter((row) =>
        row.projectId === scope.projectId && row.sessionId === scope.sessionId);
      const deadline = Date.now() + 1000;
      while (currentRows().length < expectedCount && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      const rows = currentRows();
      assert.ok(rows.length >= expectedCount, "TURNS_STAND_BLOCKED: отсутствуют фактические ответы EventPort SimulationWorker");
      const { epoch, attempt } = rows[0];
      assert.ok(epoch && attempt, "связь журнала с принятой попыткой EventPort");
      assert.equal(new Set(rows.map(({ requestId }) => requestId)).size, rows.length);
      for (const [index, row] of rows.entries()) {
        assert.deepEqual([row.epoch, row.attempt, row.protocol, row.lane, row.seq, row.generation],
          [epoch, attempt, 1, "event", index + 1, 0]);
      }
      return rows;
    });
    let result;
    try {
      result = await limit(
        exercise(page, {
          ...variant,
          catalogProfile,
          browserProfile,
          appOrigin,
          mediatorOrigin,
          prefix,
          labels: bundle.labels,
          observed,
        }, stand),
        60_000,
        variant.testName ?? variant.test,
      );
    } catch (error) {
      const failedRequests = journal.filter((item) => item.status >= 400)
        .map(({ origin, rawUrl, status }) => status + " " + origin + rawUrl);
      throw new Error([error.message, ...failedRequests, ...diagnostics].join("\n"), { cause: error });
    }
    if (variant.scenario === "e02") {
      const observationDeadline = Date.now() + 1000;
      while (ownerBoundaries.length < 2 && Date.now() < observationDeadline) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      const snapshots = ownerBoundaries.map(({ runId, tick, version }) => [runId, tick, version]);
      assert.equal(snapshots.length, 2, "снимки из модуля владельца");
      assert.ok(snapshots[0][0]);
      assert.deepEqual(snapshots, [[snapshots[0][0], 0, 0], [snapshots[0][0], 1, 1]]);
      const clientUrl = appOrigin + prefix + "/test/fixtures/engine-events/event-turns-client.mjs";
      const client = workers.get(clientUrl);
      assert.ok(client, "доверенный Worker " + clientUrl);
      const deadline = Date.now() + 10_000;
      while (!client.closed && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.equal(client.closed, true, "доверенный Worker завершён");
      const roleScripts = journal.filter((row) => row.status === 200 && row.origin === appOrigin &&
        (row.path === "/src/application/simulation-worker.js" || row.path.endsWith("/event-turns-analysis-role.mjs")));
      assert.deepEqual(roleScripts.map(({ rawUrl }) => rawUrl).sort(), variant.route === "worker" ? [
        prefix + "/src/application/simulation-worker.js",
        prefix + "/test/fixtures/engine-events/event-turns-analysis-role.mjs",
      ] : [], "маршрут E02");
    }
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

export async function runTurnsBrowser(t, variants, exercise) {
  const browser = await createPlaywrightChromium().launch({ headless: true, timeout: 30_000 });
  const failures = new Map();
  const terminals = [];
  try {
    for (const variant of variants) {
      const label = [variant.test, variant.route, variant.mode, variant.variant].filter(Boolean).join(" ");
      try {
        const { result } = await contextRun(browser, variant, exercise);
        const detail = JSON.stringify(result)?.slice(0, 200);
        terminals.push(detail ? label + " ok " + detail : label + " ok");
      } catch (error) {
        const message = error.message.split("\n");
        const frames = [...message, ...(error.cause?.stack ?? error.stack ?? "").split("\n")];
        const locations = frames.filter((line) => /^\s+at /.test(line));
        const site = locations.find((line) => /(?:event-turns|turns-|scenarios)\S*:\d+:\d+/.test(line))
          ?? locations[0];
        const stableOrigin = (line) => line.replace(/(http:\/\/127\.0\.0\.[12]):\d+/g, "$1:<порт>");
        const reason = [...message.filter((line) => !/^\s+at /.test(line)), site?.trim()]
          .filter(Boolean).map(stableOrigin).join("\n");
        if (!failures.has(reason)) failures.set(reason, failures.size + 1);
        terminals.push(label + " FAIL #" + failures.get(reason));
      }
    }
    for (const entry of terminals) t.diagnostic(entry);
    for (const [reason, number] of failures) t.diagnostic("#" + number + " " + reason);
    if (failures.size) {
      const summary = [...failures].map(([reason, number]) => "#" + number + " " + reason);
      throw new Error(variants[0].test + ": " + terminals.filter((entry) => entry.includes(" FAIL #")).length +
        " отказов\n" + summary.join("\n"));
    }
  } finally {
    await browser.close();
  }
}
