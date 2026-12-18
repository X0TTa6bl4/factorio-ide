import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";

import {
  assertPostMessageCloneable,
  serializableInspected,
} from "../../../src/config-analysis-transfer.js";
import { createConfigAnalysisHost } from "../../../src/config-analysis-host.js";
import {
  inspectSections,
  inspectSectionsWorkCount,
  resetInspectSectionsMemo,
  resetSectionBundleCache,
} from "../../../src/section-compile.js";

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

test("host: сбой postMessage inspect-project — fallback на главный поток", async () => {
  const snapshot = projectSnapshot();
  const worker = {
    addEventListener() {},
    postMessage(message) {
      if (message.kind === "inspect-project") throw new DOMException("clone failed", "DataCloneError");
    },
    terminate() {},
  };
  const host = createConfigAnalysisHost({ worker });
  const outcome = await host.inspectProject({ revision: "r1", snapshot, profile: "base" });
  assert.ok(outcome.inspected?.plan?.wires?.length > 0);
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

test("host: ошибка Worker — fallback scheduleProjectInspect", async () => {
  const snapshot = projectSnapshot();
  let ready = null;
  const worker = {
    listeners: new Map(),
    addEventListener(type, listener) {
      this.listeners.set(type, listener);
    },
    postMessage(message) {
      queueMicrotask(() => this.listeners.get("error")?.(new Error("worker-boom")));
    },
    terminate() {},
  };
  const host = createConfigAnalysisHost({ worker });
  host.scheduleProjectInspect({
    revision: "r2",
    snapshot,
    profile: "base",
    onReady(outcome) {
      ready = outcome;
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(ready?.inspected?.plan);
  host.dispose();
});