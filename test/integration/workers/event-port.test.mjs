import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { runEventBrowser } from "../../fixtures/workers/event-port-browser.mjs";
import { assertMediatorJournal, assertWe01Http } from "../../fixtures/workers/event-port-http.mjs";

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
  ...["index", "circuit", "simulation", "networks", "validation", "arithmetic", "decider", "selector", "random"]
    .map((name) => "/src/engine/" + name + ".js"),
];

function variants(testId, extras = []) {
  return modes.map((mode) => ({
    test: testId, mode, profile: "production", prefix, extras, name: mode,
  }));
}

function requireEntry(actual, testId) {
  assert.ok(
    !actual?.missing,
    "Analysis готова, отсутствует рабочая точка " + entry + " для проверки " + testId,
  );
}

async function exercise(page, input) {
  return page.evaluate(async (setup) => {
    const { run } = await import("./event-port-page.mjs");
    return run({ ...setup, testId: setup.test });
  }, input);
}

async function runCases(t, testId, extras, assertOutcome) {
  await runEventBrowser(t, variants(testId, extras), async (page, variant, stand) => {
    const actual = await exercise(page, variant);
    requireEntry(actual, testId);
    await assertOutcome(actual, stand, variant, t);
    return actual;
  });
}

test("WE-00", async (t) => {
  for (const mode of modes) {
    const [actual] = await runEventBrowser(t,
      [{ test: "WE-00", mode, profile: "production", name: mode }], exercise);
    assert.equal(actual.frameOrigin.startsWith("http://127.0.0.2:"), true);
    assert.equal(actual.appOrigin.startsWith("http://127.0.0.1:"), true);
    assert.equal(actual.guestCalls, 1);
    assert.equal(actual.replyCount, 1);
    assert.equal(actual.guestTerminated, true);
    assert.equal(actual.counter.wrongOrigin, false);
    assert.equal(actual.substituteStandRejects, true);
    assert.equal(actual.phantomWithoutGuest, true);
    assert.equal(actual.isolated, mode === "atomic");
    assert.ok(actual.workerUrl.includes("event-port-inert-worker.mjs"));
  }
});

test("WE-01", async (t) => {
  const extras = [...catalogPair(prefix), ...(existsSync(new URL(entryPath, root)) ? [entry] : [])];
  await runCases(t, "WE-01", extras, async (actual, stand, variant, testCtx) => {
    const http = assertWe01Http(stand.httpProbe, {
      isolated: variant.mode === "atomic",
      mediatorOrigin: stand.mediatorOrigin,
      workerScriptCsp: stand.workerScriptCsp,
    });
    assert.equal(http.ok, true, http.reason);
    const journal = assertMediatorJournal(stand.journal);
    assert.equal(journal.ok, true, journal.reason);
    assert.ok(actual.workerUrl.startsWith(stand.mediatorOrigin));
    assert.equal(actual.frameOrigin, stand.mediatorOrigin);
    assert.equal(actual.workerOrigin, stand.mediatorOrigin);
    assert.notEqual(actual.frameOrigin, actual.pageOrigin);
    assert.equal(actual.guestStarts, 1);
    assert.equal(actual.guestOp, "prepare");
    assert.equal(actual.prepared, true);
    assert.ok(journal.workerCsp?.includes("connect-src 'none'"));
    testCtx.diagnostic("HTTP стенда " + JSON.stringify(stand.httpProbe.map((row) => [row.path, row.status])));
  });
});

test("WE-02", async (t) => {
  const extras = existsSync(new URL(entryPath, root)) ? [entry] : [];
  await runCases(t, "WE-02", extras, async (actual) => {
    assert.deepEqual(actual.guestOps, ["prepare", "evaluate", "commit", "close"]);
    assert.deepEqual(actual.seq, [1, 2, 3, 4]);
    assert.equal(actual.uniqueRequestIds, true);
    assert.equal(actual.uniqueOperationIds, true);
    assert.equal(actual.commitAppliedBeforeAck, true);
    assert.equal(actual.channelRevoked, true);
    assert.deepEqual(actual.guestPrepare, { version: 1, modules: [], entries: [] });
    assert.equal(actual.guestSeed, "7");
    assert.deepEqual(actual.guestEvaluateTurn, actual.evaluateTurn);
    assert.equal(actual.guestCommitVersion, 1);
    assert.equal(actual.evaluateTurn?.changes?.length, 0);
  });
});

test("WE-03", async (t) => {
  const extras = existsSync(new URL(entryPath, root)) ? [entry] : [];
  await runCases(t, "WE-03", extras, async (actual) => {
    assert.equal(actual.turnSeen, true);
    assert.equal(actual.restoreVersion, true);
    assert.equal(actual.restoreStates, true);
    assert.equal(actual.restoreInbox, true);
    assert.equal(actual.singleDiscard, true);
    assert.equal(actual.singleRestore, true);
    assert.equal(actual.discardNull, true);
    assert.equal(actual.noInit, "invalid-input");
    assert.equal(actual.withInitDelivered, true);
    assert.equal(actual.repeatInit, "invalid-input");
    assert.equal(actual.commits, 0);
    assert.equal(actual.onlyOneRestoreWithInit, true);
  });
});

test("WE-04", async (t) => {
  const extras = [...simulationExtras, ...(existsSync(new URL(entryPath, root)) ? [entry] : [])];
  await runCases(t, "WE-04", extras, async (actual) => {
    assert.equal(actual.noChannel, "event-isolation-unavailable");
    assert.ok(actual.weakChannel === "event-isolation-unavailable" || actual.weakChannel === "invalid-input");
    assert.ok(actual.variants.find((row) => row.case === "origin")?.blocked);
    assert.ok(actual.variants.find((row) => row.case === "source")?.blocked);
    assert.equal(actual.variants.find((row) => row.case === "genuine")?.connected, true);
    const staleEpoch = actual.variants.find((row) => row.case === "stale-epoch");
    assert.notEqual(staleEpoch?.ok, true);
    assert.notEqual(staleEpoch?.ok, "ok");
    assert.equal(actual.guestOpsNoChannel, 0);
    assert.equal(actual.pageNoPort, "event-isolation-unavailable");
    assert.equal(actual.simOutcome?.[1]?.[2], 5);
  });
});

test("WE-05", async (t) => {
  const extras = existsSync(new URL(entryPath, root)) ? [entry] : [];
  await runCases(t, "WE-05", extras, async (actual) => {
    for (const row of actual.rejects) {
      if (row.value === undefined || [0, -1, 0.5, "x", Number.MAX_SAFE_INTEGER + 1].includes(row.value)) {
        assert.equal(row.code, "invalid-input");
        assert.equal(row.beforeSend, true);
      }
    }
    assert.deepEqual(actual.edgesOk, [true, true]);
    assert.equal(actual.maxIntGuestTimerMs, 0);
  });
});

test("WE-06", async (t) => {
  const extras = existsSync(new URL(entryPath, root)) ? [entry] : [];
  await runCases(t, "WE-06", extras, async (actual, _stand, variant) => {
    assert.equal(actual.guestCountMid, actual.guestCountBefore);
    assert.equal(actual.guestCountBefore, 1);
    assert.equal(actual.positiveDelivered, true);
    if (variant.mode === "atomic") {
      assert.equal(actual.sabSerializeError, false);
      assert.equal(actual.sabMediatorRejected, true);
    }
    assert.equal(actual.apiForbiddenHeld, true);
  });
});

test("WE-07", async (t) => {
  const extras = existsSync(new URL(entryPath, root)) ? [entry] : [];
  await runCases(t, "WE-07", extras, async (actual) => {
    assert.equal(actual.evaluateOk, true);
    assert.equal(actual.ignoredEarly, true);
    assert.equal(actual.repliesBeforeReal, true);
    assert.ok(actual.commits.every((code) => code !== "ok"));
    assert.notEqual(actual.badEpoch, "ok");
    assert.notEqual(actual.badSession, "ok");
  });
});

test("WE-08", async (t) => {
  const extras = existsSync(new URL(entryPath, root)) ? [entry] : [];
  await runCases(t, "WE-08", extras, async (actual) => {
    const ackOnly = actual.results.find((row) => row.phase === "commit" && row.drop === "ack");
    assert.equal(ackOnly?.ok, true);
    assert.equal(ackOnly?.lostSignal, false);
    assert.equal(ackOnly?.retried, false);
    for (const row of actual.results.filter((item) => item.drop === "reply")) {
      assert.equal(row.code, "outcome-unknown");
      assert.equal(row.lostSignal, true);
      assert.equal(row.retried, false);
    }
  });
});

test("WE-09", async (t) => {
  const extras = existsSync(new URL(entryPath, root)) ? [entry] : [];
  await runCases(t, "WE-09", extras, async (actual) => {
    const timeout = actual.outcomes.find((row) => row.kind === "timeout");
    const lost = actual.outcomes.find((row) => row.kind === "worker-lost");
    const stale = actual.outcomes.find((row) => row.kind === "stale-success");
    assert.equal(timeout?.code, "timeout");
    assert.equal(timeout?.lostSignal, true);
    assert.equal(timeout?.guestReady, true);
    assert.equal(timeout?.guestAliveAfter, false);
    assert.equal(timeout?.timerArmedMs, 1100);
    assert.ok(timeout.elapsedMs >= 1000);
    assert.equal(lost?.code, "worker-lost");
    assert.equal(lost?.lostSignal, true);
    assert.equal(lost?.guestDestroyed, true);
    assert.equal(stale?.guestTerminated, true);
    assert.equal(stale?.lostSignal, true);
    assert.equal(stale?.staleApplied, false);
    assert.equal(actual.closedRetry?.ok, false);
    assert.equal(actual.closedApiRetry?.ok, false);
  });
});

test("WE-10", async (t) => {
  const extras = existsSync(new URL(entryPath, root)) ? [entry] : [];
  await runCases(t, "WE-10", extras, async (actual) => {
    assert.notEqual(actual.afterClose, "ok");
    assert.equal(actual.sessionChanged, true);
    assert.equal(actual.epochChanged, true);
    assert.equal(actual.run2Ready, true);
    assert.equal(actual.staleDelivered, true);
    assert.equal(actual.staleIgnored, true);
    assert.equal(actual.staleClientApplied, false);
    assert.equal(actual.s2Phase.epochChanged, true);
    assert.equal(actual.s2Phase.singlePrepare, true);
    assert.equal(actual.lossPhase.guestTerminated, true);
    assert.equal(actual.closePhase.guestTerminated, true);
    assert.equal(actual.closePhase.portDead, true);
  });
});