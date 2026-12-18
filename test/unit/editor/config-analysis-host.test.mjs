import assert from "node:assert/strict";
import test from "node:test";

import { createConfigAnalysisHost } from "../../../src/config-analysis-host.js";
import { checkConfiguration } from "../../../src/config-check.js";

const SAMPLE = `Constant({
\tenabled: true,
\tred_output: red_1,
\tsignals: [{ signal: Signal.Signals.signal_clock, constant: 1 }]
})
`;

function createMockWorker({ delayMs = 0, staleGeneration = null } = {}) {
  const listeners = new Map();
  let terminated = false;
  return {
    terminated: false,
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    postMessage(message) {
      if (terminated) return;
      const deliver = () => {
        if (terminated) return;
        const generation = staleGeneration ?? message.generation;
        listeners.get("message")?.({
          data: {
            kind: "result",
            id: message.id,
            generation,
            revision: message.revision,
            checked: checkConfiguration(message.text, message.profile ?? "base"),
          },
        });
      };
      if (delayMs > 0) setTimeout(deliver, delayMs);
      else queueMicrotask(deliver);
    },
    terminate() {
      terminated = true;
      this.terminated = true;
    },
  };
}

test("host без Worker проверяет раздел на главном потоке", async () => {
  const host = createConfigAnalysisHost({ worker: false });
  const outcome = await host.checkSection({ revision: 1, text: SAMPLE });
  assert.equal(outcome.checked.diagnostics.length, 0);
});

test("mock Worker: reset отклоняет ожидающий ответ", async () => {
  const worker = createMockWorker({ delayMs: 40 });
  const host = createConfigAnalysisHost({ worker });
  const pending = host.checkSection({ revision: 1, text: SAMPLE });
  host.reset();
  await assert.rejects(pending, /analysis-reset/);
  host.dispose();
  worker.terminate();
  assert.equal(worker.terminated, true);
});

test("mock Worker: dispose отклоняет ожидающий ответ", async () => {
  const worker = createMockWorker({ delayMs: 40 });
  const host = createConfigAnalysisHost({ worker });
  const pending = host.checkSection({ revision: 1, text: SAMPLE });
  host.dispose();
  await assert.rejects(pending, /analysis-disposed/);
});

test("mock Worker: запоздавший ответ после reset не вызывает onResult", async () => {
  const worker = createMockWorker({ delayMs: 35 });
  const host = createConfigAnalysisHost({ worker });
  let notified = 0;
  host.setResultListener(() => { notified += 1; });
  const stale = host.checkSection({ revision: 1, text: SAMPLE });
  host.reset();
  await assert.rejects(stale, /analysis-reset/);
  const fresh = await host.checkSection({ revision: 2, text: SAMPLE });
  assert.equal(fresh.revision, 2);
  assert.equal(notified, 1);
  host.dispose();
});

test("checkSection: пропущенная запятая и восстановление", async () => {
  const host = createConfigAnalysisHost({ worker: false });
  const fixed = `Constant({
\tenabled: true,
\tred_output: red_1,
\tsignals: []
})`;
  const broken = fixed.replace("true,\n", "true\n");
  const brokenOutcome = await host.checkSection({ revision: 1, text: broken });
  assert.ok(brokenOutcome.checked.diagnostics.length > 0);
  const fixedOutcome = await host.checkSection({ revision: 2, text: fixed });
  assert.equal(fixedOutcome.checked.diagnostics.length, 0);
});

test("checkSection: удаление скобки и восстановление", async () => {
  const host = createConfigAnalysisHost({ worker: false });
  const ok = SAMPLE;
  const broken = ok.replace("})", "");
  const brokenOutcome = await host.checkSection({ revision: 1, text: broken });
  assert.ok(brokenOutcome.checked.diagnostics.length > 0);
  const fixedOutcome = await host.checkSection({ revision: 2, text: ok });
  assert.equal(fixedOutcome.checked.diagnostics.length, 0);
});