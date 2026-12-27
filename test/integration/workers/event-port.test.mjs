import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { runEventBrowser } from "../../fixtures/workers/event-port-browser.mjs";
import { assertMediatorJournal, assertWe01Http } from "../../fixtures/workers/event-port-http.mjs";
import { monitor } from "../../fixtures/workers/simulation-monitor.mjs";

const root = new URL("../../../", import.meta.url);
const entry = "/src/application/event-port.js";
const entryPath = entry.slice(1);
const prefix = "/factorio-ide";
const modes = ["atomic", "cooperative"];
const catalogPair = (pfx, catalog = "base") => {
  const data = pfx + "/data/signal-catalog/2.1.24/" + catalog;
  const bare = data.slice(pfx.length);
  return [data + ".json", data + "-qualities.json", bare + ".json", bare + "-qualities.json"];
};
const workerModules = ["index", "protocol", "lifecycle", "cancellation"].map(
  (name) => "/src/workers/" + name + ".js",
);
const simulationExtras = [
  ...catalogPair(prefix, "base"),
  ...workerModules,
  "/src/application/simulation-worker.js",
  ...["simulation-inputs", "simulation-page", "simulation-role", "summation"]
    .map((name) => "/test/fixtures/workers/" + name + ".mjs"),
  ...["index", "channels", "profile"].map((name) => "/src/catalog/" + name + ".js"),
  ...["index", "circuit", "event-program", "event-runtime", "event-context", "event-data", "event-turn", "simulation", "networks", "validation", "arithmetic", "decider", "selector", "random"]
    .map((name) => "/src/engine/" + name + ".js"),
];

async function exercise(page, input) {
  return page.evaluate(async (setup) => {
    const { run } = await import("./event-port-page.mjs");
    return run(setup);
  }, input);
}

async function cases(t, labels, verify, extras = []) {
  const missing = t.name !== "WE-00" && !existsSync(new URL(entryPath, root));
  const variants = modes.map((mode) => ({
    test: t.name, mode, profile: "production", prefix, missing,
    extras: missing || t.name === "WE-00" ? extras : [...extras, entry],
  }));
  await runEventBrowser(t, variants, async (page, variant, stand) => {
    const actual = await exercise(page, variant);
    assert.equal(actual.isolated, variant.mode === "atomic");
    if (t.name === "WE-04") {
      const setup = { test: "WS-02", catalog: "base", shape: "E02", mode: variant.mode, prefix };
      const verifyPage = await monitor(page, setup);
      try {
        const simulation = await page.evaluate(async (input) => {
          const { run } = await import("./simulation-page.mjs");
          return run(input);
        }, setup);
        assert.equal(simulation.outcome[1][2], 5, "обычный E02, C на t1");
      } finally {
        await verifyPage();
      }
    }
    if (t.name === "WE-01") verifyOrigin(actual, stand);
    if (actual.missing) {
      assert.equal(actual.probe.rejected, true, "контроль потери эффекта");
      t.diagnostic(t.name + " " + variant.mode + " контроль " + JSON.stringify(actual.probe));
      assert.fail("отсутствует рабочая точка " + entry + " для проверки " + t.name);
    }
    if (labels) {
      const expected = typeof labels === "function" ? labels(variant.mode) : labels;
      assert.deepEqual(actual.variants.map((row) => row.label), expected);
      t.diagnostic(t.name + " " + variant.mode + " " + JSON.stringify(actual.variants));
    }
    verify?.(actual, stand);
    return actual;
  });
}

function verifyOrigin(actual, stand) {
  const { prefix, appOrigin, mediatorOrigin, journal, isolated, workerScriptCsp } = stand;
  const info = actual.probe ?? actual.variants[0].detail;
  const frame = new URL(info.frame);
  const worker = new URL(info.worker);
  assert.equal(actual.pageUrl, appOrigin + prefix + "/test/fixtures/workers/event-port-app.html");
  assert.equal(frame.origin, mediatorOrigin);
  assert.equal(frame.pathname, "/test/fixtures/workers/event-port-mediator.html");
  assert.equal(worker.href, mediatorOrigin + "/test/fixtures/workers/event-port-inert-worker.mjs");
  assert.notEqual(frame.origin, appOrigin);
  assert.notEqual(frame.port, new URL(appOrigin).port);
  assert.notEqual(frame.hostname, new URL(appOrigin).hostname);
  const http = assertWe01Http(stand.httpProbe, stand);
  assert.ok(http.ok, http.reason);
  const logs = assertMediatorJournal(journal, {});
  assert.ok(logs.ok, logs.reason);
  const loaded = (url, destination) => {
    const rows = journal.filter((r) => r.destination === destination && r.host === url.hostname &&
      r.rawUrl === url.pathname + url.search);
    assert.equal(rows.length, 1, JSON.stringify(journal));
    assert.equal(rows[0].status, 200);
    assert.equal(rows[0].coep, isolated ? "require-corp" : null);
    return rows[0];
  };
  const page = loaded(new URL(actual.pageUrl), "document");
  assert.equal(page.csp, "frame-src " + mediatorOrigin + "; default-src 'self'");
  assert.equal(page.coop, isolated ? "same-origin" : null);
  assert.equal(loaded(frame, "iframe").csp, "frame-ancestors " + appOrigin +
    "; script-src 'self'; worker-src 'self'; connect-src 'none'; default-src 'none'");
  assert.equal(loaded(worker, "worker").csp, workerScriptCsp);
  // Chromium помечает и импорты модульного Worker как Sec-Fetch-Dest: worker.
  const guests = stand.starts.filter((url) => new URL(url).origin === mediatorOrigin);
  assert.deepEqual(guests, [worker.href]);
  for (const row of stand.httpProbe) {
    assert.ok(journal.some((r) => r.host === new URL(row.origin).hostname && r.rawUrl === row.path &&
      r.status === row.status && r.bodyLength === row.bodyLength), "сервер " + row.path);
  }
}

test("WE-00", async (t) => {
  await cases(t, null, (actual, stand) => {
    assert.equal(actual.frameOrigin, stand.mediatorOrigin);
    assert.equal(actual.workerUrl, stand.mediatorOrigin + "/test/fixtures/workers/event-port-inert-worker.mjs");
    assert.equal(actual.guestCalls, 1);
    assert.equal(actual.replyCount, 1);
    assert.equal(actual.guestTerminated, true);
    assert.equal(actual.counter.wrongOrigin, false);
    assert.equal(actual.substituteStandRejects, true);
    assert.equal(actual.phantomWithoutGuest, true);
  });
});

test("WE-01", async (t) => {
  await cases(t, ["origin"], undefined, catalogPair(prefix));
});

test("WE-02", async (t) => {
  await cases(t, ["commit", "phantom"], ({ variants }) => {
    assert.deepEqual(variants[0].detail, ["prepare", "evaluate", "commit", "close"]);
  });
});

test("WE-03", async (t) => {
  await cases(t, ["discard", "init"], ({ variants }) => {
    assert.deepEqual(variants[0].detail, ["prepare", "evaluate", "discard", "restore", "close"]);
    assert.deepEqual(variants[1].detail, ["restore"]);
  });
});

test("WE-04", async (t) => {
  await cases(t, ["genuine", "missing", "stale", "unproved", "foreign-port", "page"], undefined, simulationExtras);
});

test("WE-05", async (t) => {
  const values = [undefined, 0, -1, 0.5, "x", Number.MAX_SAFE_INTEGER + 1, 1, Number.MAX_SAFE_INTEGER];
  await cases(t, ["constructorBudget", "stepBudget", "timeoutMs"].flatMap((field) =>
    values.map((v) => field + "/" + String(v))));
});

test("WE-06", async (t) => {
  await cases(t, (mode) => ["step", "open", "fetch", "token", "project", "drive", "executionProfile", "port",
    ...(mode === "atomic" ? ["sab"] : []), "positive"]);
});

test("WE-07", async (t) => {
  const fields = ["runId", "commandId", "stepId", "tick"];
  await cases(t, [...fields.map((f) => "commit/" + f),
    ...[...fields, "epoch", "sessionId"].map((f) => "reply/" + f)]);
});

test("WE-08", async (t) => {
  await cases(t, ["commit", "restore", "discard"].flatMap((op) =>
    ["ack", "reply", "guest-reply"].map((drop) => op + "/" + drop)));
});

test("WE-09", async (t) => {
  await cases(t, ["timeout", "worker-lost"], ({ variants }) => {
    for (const { label, detail } of variants) {
      assert.equal(detail.guestTerminated, true);
      assert.ok(detail.finished >= detail.record.armed);
      if (label === "timeout") assert.ok(detail.record.fired <= detail.finished);
      else assert.equal(detail.errors.length, 1);
    }
  });
});

test("WE-10", async (t) => {
  await cases(t, ["loss", "loss/reset", "close", "close/reset", "session", "session/reset"]);
});
