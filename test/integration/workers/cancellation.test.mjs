import assert from "node:assert/strict";
import test from "node:test";
import { runBrowser } from "../../fixtures/workers/browser.mjs";
import { files, N, verifySample } from "../../fixtures/workers/summation.mjs";

const modes = ["atomic", "cooperative"];

function samples() {
  const sample = {
    firstA: 1, cancel: 2, free: 3, startedB: 4, finishedB: 5, firstB: 2,
    before: 256, processed: 256, observed: 256, signals: 1, sent: 2, status: "cancelled",
    result: N + 1, applied: 1,
  };
  assert.equal(verifySample(sample), 1);
  for (const [alteration, reason] of [
    [{ firstA: undefined }, /потеря метки/],
    [{ cancel: 0 }, /порядок меток/],
    [{ cancel: 3.5 }, /порядок меток/],
    [{ result: N }, /итог B/],
    [{ firstB: 1 }, /итог B/],
    [{ processed: N }, /нет прерывания A/],
  ]) assert.throws(() => verifySample({ ...sample, ...alteration }), reason);
}

test("WC-00", async (t) => {
  samples();
  t.diagnostic("WM-01 различены неверный B, потеря старта, преждевременный и поздний сигналы, полный A");
  const variants = modes.map((mode) => ({ mode, name: "счётчик и сигнал", extras: files }));
  await runBrowser(t, variants, async (page, { mode }) => {
    const result = await page.evaluate(async () => {
      const { on, wait } = await import("./observe.mjs");
      const worker = new Worker("./cancellation-probe.mjs", { type: "module" });
      const { port1, port2 } = new MessageChannel();
      const cell = crossOriginIsolated ? new Int32Array(new SharedArrayBuffer(4)) : null;
      function send(data) {
        const response = new Promise((resolve) => {
          on.call(port1, "message", (e) => resolve(e.data), { once: true });
        });
        port1.postMessage(data);
        return wait(response, "контроль Worker");
      }
      try {
        port1.start();
        worker.postMessage({ cell }, [port2]);
        const outcomes = [];
        for (const task of [{ first: 1 }, { first: 2 }, { first: 3 }, { first: 1, omit: true }]) {
          const { meter, result, isolated, shared, nativeMax } = await send(task);
          outcomes.push({ reads: meter.reads, sum: result.value, isolated, shared, nativeMax });
        }
        const held = await send({ first: 1, pause: true });
        if (cell) Atomics.store(cell, 0, 1);
        else port1.postMessage("cancel");
        const { meter } = await send("resume");
        return { starts: 1, outcomes, first: held.count, observed: meter.observed, stopped: meter.reads };
      } finally {
        port1.close();
        worker.terminate();
      }
    });
    const count = (job) => assert.equal(job.reads, N);
    for (const [i, job] of result.outcomes.entries()) {
      assert.equal(job.sum, i === 3 ? N : N + i);
      assert.equal(job.isolated, mode === "atomic");
      assert.equal(job.shared, mode === "atomic");
      if (i === 3) assert.throws(() => count(job), { code: "ERR_ASSERTION" });
      else count(job);
    }
    assert.ok(result.first >= 1 && result.first <= 256);
    assert.equal(result.observed, result.first);
    assert.equal(result.stopped, result.first);
    return result;
  });
});

async function cases(t, names, select, expected, wrong) {
  const verify = (value) => assert.deepEqual(value, expected);
  verify(expected);
  assert.throws(() => verify(wrong), { code: "ERR_ASSERTION" });
  t.diagnostic("Отвергнут контрпример " + JSON.stringify(wrong) + ", ожидается " + JSON.stringify(expected));
  const runs = modes.flatMap((mode) => names.filter((name) =>
    name !== "очередь задач" || mode === "cooperative").map((name) => ({
    test: t.name, name, mode, extras: files,
  })));
  await runBrowser(t, runs, async (page, variant) => {
    const actual = await page.evaluate(async (input) => {
      const { exercise } = await import("./cancellation-page.mjs");
      return exercise(input);
    }, variant);
    verify(select(actual, variant.name));
    return actual;
  });
}

test("WC-01", async (t) => {
  await cases(t, ["вытеснение B"], (r) => [r.sent, r.entries, r.observation.cancelled, r.results],
    [2, 2, 1, [N + 2]], [3, 3, 0, [N + 1, N + 2]]);
});

test("WC-02", async (t) => {
  await cases(t, ["прерывание", "контролируемые часы", "реальные часы", "очередь задач"], (r, name) => {
    if (name === "прерывание") return r.observation.reads < N && r.reads[1] === N;
    if (name === "очередь задач") return r.observation < N;
    return r.observation.every((blocks) => blocks.every((size) => size <= 256));
  }, true, false);
});

test("WC-03", async (t) => {
  await cases(t, ["перед кешем"], (r) => [r.observation.cache, r.observation.writesA, r.results],
    [7, 0, [N + 1]], [N, 1, [N + 1]]);
});

test("WC-04", async (t) => {
  await cases(t, ["поздний A", "введён C"], (r, name) =>
    r.results.length === 1 && r.results[0] === (name === "введён C" ? N + 2 : N + 1), true, false);
});

test("WC-05", async (t) => {
  await cases(t, ["сто замен"], (r) => [r.observation.activeAndWaiting, r.sent, r.entries, r.observation.cancelled],
    [2, 2, 2, 99], [101, 101, 101, 0]);
});

test("WC-06", async (t) => {
  await cases(t, ["два документа", "посторонняя полоса", "двойное имя"], (r, name) =>
    name === "два документа" ? r.results.length === 2 && r.results[1] === N + 1 :
      r.observation === "invalid-input" && r.sent === 0, true, false);
});

test("WC-07", async (t) => {
  await cases(t, ["три изменения"], (r) => [r.observation, r.results], ["ABCD", [N + 1]], ["ABD", [N + 1]]);
});

test("WC-08", async (t) => {
  await cases(t, ["перед передачей", "закрытие"], (r, name) => name === "закрытие" ?
    [r.appliedS, r.sum] : [r.observation.successesA, r.observation.sum], [0, N + 1], [1, N + 1]);
});

test("WC-09", async (t) => {
  await cases(t, ["намеренное дочитывание"], (r) => [r.observation.rejectedFull, r.reads, r.results],
    [true, [N, N], [N + 1]], [false, [N, N], [N + 1]]);
});
