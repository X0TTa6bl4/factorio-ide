import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { runEventBrowser } from "../../fixtures/workers/event-port-browser.mjs";
import { runEventRuntimeBrowser } from "../../fixtures/engine-events/event-runtime-browser.mjs";
import { eventWorkerEntryPresent, proveRegisteredEntry404 } from "../../fixtures/engine-events/runtime-entry-state.mjs";
import { assertAllowlistImportClosure } from "../../fixtures/engine-events/runtime-allowlist.mjs";
import { ewNativeSyntaxMatrix, EW_DOCUMENT_SNIPPETS } from "../../fixtures/engine-events/ew-native-catalog.mjs";
import { calibrate } from "../../fixtures/engine-events/runtime-sensitivity.mjs";
import { instrumentGuest } from "../../fixtures/engine-events/runtime-passive-budget.mjs";
import { variantsFor } from "../../fixtures/engine-events/runtime-launch.mjs";

const prefix = "/factorio-ide";
const modes = ["atomic", "cooperative"];

function assertModuleSyntax(label, source) {
  const result = spawnSync(process.execPath, ["--input-type=module", "--check"], {
    input: source,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, label + " — " + (result.stderr || result.stdout));
}

function assertDocumentBlockNotAccepted(label, documentBlock) {
  const result = spawnSync(process.execPath, ["--input-type=module", "--check"], {
    input: documentBlock,
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0, label + " должен быть отклонён");
}

async function exerciseInertConnect(page, setup) {
  return page.evaluate(async (input) => {
    const { run } = await import("./event-port-page.mjs");
    // Пассивно читаем уже полученный снимок WE-00 с доставленным prepare.
    let external;
    function observe({ origin, source, data }) {
      if (origin !== input.mediatorOrigin || data?.fixture !== "inspection" ||
          !Array.from(document.querySelectorAll("iframe")).some((frame) => frame.contentWindow === source)) return;
      const state = data.state;
      if (!external && state?.guestJournal?.[0]?.op === "prepare" && state.guestAlive) {
        external = { frame: state.isolated, worker: state.guestIsolated };
      }
    }
    window.addEventListener("message", observe);
    try {
      const result = await run({ ...input, testId: "WE-00" });
      return { ...result, external };
    } finally {
      window.removeEventListener("message", observe);
    }
  }, setup);
}

async function exerciseRuntime(page, setup) {
  return page.evaluate(async (input) => {
    const { run } = await import("./event-runtime-page.mjs");
    return run({ ...input, testId: input.testId ?? input.test });
  }, setup);
}

async function runRuntimeCase(t, testId) {
  await calibrate(t, testId);
  const variants = variantsFor(testId, modes, prefix);
  await runEventRuntimeBrowser(t, variants, async (page, variant, stand) => {
    try {
      const actual = await exerciseRuntime(page, variant);
      assert.equal(actual.testId, testId);
      assert.equal(actual.kind, variant.kind);
      assert.equal(actual.isolated, stand.isolated);
      assert.equal(actual.appOrigin, stand.appOrigin);
      assert.ok(stand.starts.includes(stand.expectedGuest));
      assert.ok(!stand.journal.some((row) => row.status === 200 && row.path.includes("inert-worker")));
      return actual;
    } catch (error) {
      if (!eventWorkerEntryPresent()) {
        const { proven } = proveRegisteredEntry404(stand.journal, stand);
        const data = stand.journal.filter((row) => row.origin === stand.mediatorOrigin &&
          row.path === stand.dataPath && row.status === 200);
        assert.equal(data.length, stand.enabled ? 1 : 0, "выдача до connect " + error.message);
        if (proven && error.message.includes("guest-error")) {
          assert.fail("Нет src/application/event-worker.js (404), поведение за входом не проверялось");
        }
      }
      throw error;
    }
  });
}

test("EW-00", async (t) => {
  assertAllowlistImportClosure();
  await calibrate(t);
  for (const row of ewNativeSyntaxMatrix()) {
    assertModuleSyntax(row.id, row.code);
    t.diagnostic("Синтаксис модуля без исполнения " + row.id);
  }
  for (const document of EW_DOCUMENT_SNIPPETS) assertDocumentBlockNotAccepted("блок документа", document);

  const variants = modes.map((mode) => ({
    test: t.name,
    mode,
    profile: "production",
    prefix,
    missing: false,
    extras: [],
  }));

  await runEventBrowser(t, variants, async (page, variant, stand) => {
    const controls = await page.evaluate(instrumentGuest, { controls: true });
    const rejected = { n: 1, leak: true };
    assert.deepEqual(controls, {
      clean: { n: 1, leak: false }, inherited: rejected, disguised: rejected, hidden: rejected,
      ...(variant.mode === "atomic" ? { buffer: rejected, view: rejected } : {}),
    }, "контроль унаследованных API и скрытых полномочий");
    const actual = await exerciseInertConnect(page, variant);
    assert.deepEqual(actual.external, { frame: false, worker: false }, "права второго origin");
    assert.equal(actual.isolated, variant.mode === "atomic");
    assert.equal(actual.frameOrigin, stand.mediatorOrigin);
    assert.equal(actual.workerUrl, stand.mediatorOrigin + "/test/fixtures/workers/event-port-inert-worker.mjs");
    assert.equal(actual.guestCalls, 1);
    assert.equal(actual.replyCount, 1);
    assert.equal(actual.guestTerminated, true);
    assert.equal(actual.counter.wrongOrigin, false);
    assert.equal(actual.substituteStandRejects, true);
    assert.equal(actual.phantomWithoutGuest, true);

    t.diagnostic(t.name + " " + variant.mode + " " + JSON.stringify({
      frameOrigin: actual.frameOrigin,
      workerUrl: actual.workerUrl,
      guestCalls: actual.guestCalls,
      isolated: actual.isolated, external: actual.external, controls,
    }));
    return actual;
  });
});

test("EW-01", (t) => runRuntimeCase(t, "EW-01"));
test("EW-02", (t) => runRuntimeCase(t, "EW-02"));
test("EW-03", (t) => runRuntimeCase(t, "EW-03"));
test("EW-04", (t) => runRuntimeCase(t, "EW-04"));
test("EW-05", (t) => runRuntimeCase(t, "EW-05"));
test("EW-06", (t) => runRuntimeCase(t, "EW-06"));
test("EW-07", (t) => runRuntimeCase(t, "EW-07"));
test("EW-08", (t) => runRuntimeCase(t, "EW-08"));
test("EW-09", (t) => runRuntimeCase(t, "EW-09"));
test("EW-10", (t) => runRuntimeCase(t, "EW-10"));
test("EW-11", (t) => runRuntimeCase(t, "EW-11"));
test("EW-12", (t) => runRuntimeCase(t, "EW-12"));
test("EW-13", (t) => runRuntimeCase(t, "EW-13"));
test("EW-14", (t) => runRuntimeCase(t, "EW-14"));
