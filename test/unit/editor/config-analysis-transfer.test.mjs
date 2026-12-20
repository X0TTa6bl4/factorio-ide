import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";

import {
  assertPostMessageCloneable,
  serializableChecked,
  serializableInspected,
} from "../../../src/config-analysis-transfer.js";
import { checkConfiguration } from "../../../src/config-check.js";
import { createConfigAnalysisHost } from "../../../src/config-analysis-host.js";
import {
  inspectSections,
  inspectSectionsWorkCount,
  resetInspectSectionsMemo,
  resetSectionBundleCache,
} from "../../../src/section-compile.js";
import {
  createRecoveryHarness,
  defaultInspectEnvelope,
} from "../../fixtures/analysis-recovery/harness.mjs";

const SCHEME = `Constant(
\tenabled: true,
\tsignals: [{ signal: Signal.Signals.signal_clock, constant: 1 }],
\tred_output: red_1
)

Decider(
\tred_input: red_1,
\tred_output: red_1,
\tconditions: [{
\t\tleft_operand: { red: true, green: false, signal: Signal.Signals.signal_clock },
\t\tright_operand: { constant: 60 },
\t\toperation: Decider.Operation.LTE
\t}],
\twhen_true: [{ red: true, green: false, signal: Signal.Signals.signal_clock }]
)`;

function projectSnapshot() {
  return {
    active: "s1",
    scheme: SCHEME,
    scenario: {
      source: "Block {\n  main() {\n  }\n}\n",
      everyTick: true,
      inputChanged: false,
      stateText: "{}",
      timeoutMs: "1000",
    },
    tree: [{
      id: "s1",
      type: "section",
      name: "Hub",
      scheme: SCHEME,
      children: [],
    }],
  };
}

test("inspected без сериализации содержит contextAt и не клонируется", () => {
  resetSectionBundleCache();
  resetInspectSectionsMemo();
  const inspected = inspectSections(projectSnapshot(), { profile: "base" });
  const bundle = inspected.bundles?.find((item) => item.checked?.structure);
  assert.equal(typeof bundle?.checked?.structure?.contextAt, "function");
  assert.throws(() => structuredClone(inspected), (error) => error?.name === "DataCloneError");
});

test("serializableInspected клонируется structuredClone", () => {
  resetSectionBundleCache();
  resetInspectSectionsMemo();
  const inspected = inspectSections(projectSnapshot(), { profile: "base" });
  const payload = serializableInspected(inspected);
  assert.equal(payload.bundles[0].checked.structure?.contextAt, undefined);
  assertPostMessageCloneable(payload);
  assert.ok(Array.isArray(payload.plan?.wires));
});

test("checked без сериализации содержит contextAt и не клонируется", () => {
  const checked = checkConfiguration(SCHEME, "base");
  assert.equal(typeof checked.structure?.contextAt, "function");
  assert.throws(() => structuredClone(checked), (error) => error?.name === "DataCloneError");
});

test("serializableChecked клонируется structuredClone", () => {
  const checked = checkConfiguration(SCHEME, "base");
  const payload = serializableChecked(checked);
  assert.equal(payload.structure?.contextAt, undefined);
  assertPostMessageCloneable(payload);
  assert.ok(Array.isArray(payload.diagnostics));
});

test("serializableChecked сохраняет referenced как массив имён сетей", () => {
  const checked = checkConfiguration(SCHEME, "base");
  assert.ok(checked.referenced instanceof Set);
  assert.ok(checked.referenced.has("red_1"));
  const payload = serializableChecked(checked);
  assert.ok(Array.isArray(payload.referenced));
  assert.deepEqual([...payload.referenced].sort(), ["red_1"]);
});

test("Worker check-section отдаёт cloneable checked", async () => {
  const workerPath = fileURLToPath(new URL("../../../src/config-analysis-worker.js", import.meta.url));
  const message = await new Promise((resolve, reject) => {
    const worker = new Worker(workerPath, { type: "module" });
    const id = "check-clone";
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new Error("worker-timeout"));
    }, 30_000);
    worker.once("error", reject);
    worker.once("message", (data) => {
      clearTimeout(timer);
      worker.terminate();
      if (data.kind !== "result" || data.id !== id) return;
      resolve(data);
    });
    worker.postMessage({
      kind: "check-section",
      id,
      generation: 0,
      profile: "base",
      revision: "r1",
      text: SCHEME,
    });
  });
  assert.equal(typeof message.checked?.structure?.contextAt, "undefined");
  assertPostMessageCloneable(message.checked);
});

test("Worker inspect-project отдаёт cloneable inspected", async () => {
  resetSectionBundleCache();
  resetInspectSectionsMemo();
  const workerPath = fileURLToPath(new URL("../../../src/config-analysis-worker.js", import.meta.url));
  const snapshot = projectSnapshot();
  const message = await new Promise((resolve, reject) => {
    const worker = new Worker(workerPath, { type: "module" });
    const id = "clone-test";
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new Error("worker-timeout"));
    }, 30_000);
    worker.once("error", reject);
    worker.once("message", (data) => {
      clearTimeout(timer);
      worker.terminate();
      if (data.kind !== "result" || data.id !== id) return;
      resolve(data);
    });
    worker.postMessage({
      kind: "inspect-project",
      id,
      generation: 0,
      profile: "base",
      revision: "r1",
      snapshot,
    });
  });
  assert.equal(typeof message.inspected?.bundles?.[0]?.checked?.structure?.contextAt, "undefined");
  assertPostMessageCloneable(message.inspected);
});

test("CUT-03.01 — DataCloneError при inspect-project: пересоздание без main fallback", async () => {
  const before = inspectSectionsWorkCount();
  const { host, worker } = createRecoveryHarness({ snapshot: projectSnapshot() });
  worker.setFailPostWith("DataCloneError");
  await host.requestInspect(defaultInspectEnvelope({ revision: "r1", snapshot: projectSnapshot() }));
  assert.equal(host.readTelemetry().recreateCount, 1);
  assert.equal(host.readTelemetry().mainFallbackCount, 0);
  await host.completeRecovery(defaultInspectEnvelope({ revision: "r1", snapshot: projectSnapshot() }));
  assert.equal(host.readTelemetry().status, "ready");
  assert.equal(inspectSectionsWorkCount(), before);
  host.dispose();
});

test("host: reset во время inspectProject не вызывает inspect на главном потоке", async () => {
  const snapshot = projectSnapshot();
  const worker = {
    listeners: new Map(),
    addEventListener(type, listener) {
      this.listeners.set(type, listener);
    },
    postMessage() {
      // Ответ намеренно не отправляем — ждём reset.
    },
    terminate() {},
  };
  const host = createConfigAnalysisHost({ worker });
  const before = inspectSectionsWorkCount();
  const pending = host.inspectProject({ revision: "r1", snapshot, profile: "base" });
  host.reset();
  await assert.rejects(pending, /analysis-reset/);
  assert.equal(inspectSectionsWorkCount(), before);
  host.dispose();
});

test("CUT-03.02 — ошибка Worker при schedule: unavailable, main fallback 0", async () => {
  const before = inspectSectionsWorkCount();
  const { host, worker } = createRecoveryHarness({ snapshot: projectSnapshot() });
  worker.setFailWithError(true);
  await host.scheduleInspect({
    revision: "r2",
    snapshot: projectSnapshot(),
    profile: "base",
  });
  await host.failRecovery();
  await host.scheduleInspect({
    revision: "r3",
    snapshot: projectSnapshot(),
    profile: "base",
  });
  await host.failRecovery();
  const telemetry = host.readTelemetry();
  assert.equal(telemetry.status, "unavailable");
  assert.equal(telemetry.mainFallbackCount, 0);
  assert.equal(inspectSectionsWorkCount(), before);
  host.dispose();
});