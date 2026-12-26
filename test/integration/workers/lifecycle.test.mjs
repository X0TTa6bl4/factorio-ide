import assert from "node:assert/strict";
import test from "node:test";
import { runBrowser } from "../../fixtures/workers/browser.mjs";

const modes = ["atomic", "cooperative"];
const none = { workers: 0, ports: 0, subscriptions: 0, timers: 0 };

async function probe(page, { profile, mode }) {
  if (profile === "fast-mock") return { starts: 0 };
  const info = await page.evaluate(async () => {
    const { observe, until, on } = await import("./observe.mjs");
    const trace = observe();
    const { port1, port2 } = new MessageChannel();
    const instance = new Worker("./probe-worker.mjs", { type: "module" });
    trace.worker(instance);
    const events = [];
    const values = [];
    const memory = crossOriginIsolated ? new SharedArrayBuffer(4) : null;
    const heartbeat = setInterval(() => {}, 30_000);
    const receive = (event) => values.push(event.data);
    on.call(instance, "message", (event) => events.push(event.data));
    port1.addEventListener("message", receive);
    port1.start();
    try {
      instance.postMessage({ memory }, [port2]);
      await until(() => events.length === 1, "приём порта Worker");
      const live = trace.count();
      trace.intercept((packet) => packet === 7);
      port1.postMessage(7);
      await until(() => values.length && trace.intercepted.length, "ответы 8 и 7");
      const before = values.slice();
      trace.replay();
      port1.postMessage("finish");
      await until(() => events.length === 2, "освобождение в Worker");
      port1.removeEventListener("message", receive);
      port1.close();
      clearInterval(heartbeat);
      instance.terminate();
      return {
        starts: 1, live, closed: trace.count(), events, before, values,
        cell: memory ? Atomics.load(new Int32Array(memory), 0) : null,
      };
    } finally {
      trace.cleanup();
    }
  });
  assert.deepEqual(info.before, [8]);
  assert.deepEqual(info.values, [8, 7]);
  const checkReply = (value) => assert.equal(value, 8);
  checkReply(info.values[0]);
  assert.throws(() => checkReply(info.values[1]), { code: "ERR_ASSERTION" });
  const [connected, closed] = info.events;
  assert.equal(connected.fixture, "connected");
  assert.ok(connected.native && connected.thread);
  assert.equal(connected.isolated, mode === "atomic");
  assert.equal(connected.shared, mode === "atomic");
  assert.equal(info.cell, mode === "atomic" ? 1 : null);
  for (const live of [info.live, connected.resources]) {
    assert.equal(live.ports, 1);
    assert.ok(live.subscriptions > 0);
    assert.equal(live.timers, 1);
  }
  assert.equal(info.live.workers, 1);
  assert.deepEqual(info.closed, none);
  assert.deepEqual(closed, { fixture: "closed", resources: none });
  return info;
}

test("WL-00", async (t) => {
  const orders = [["fast-mock", "production"], ["production", "fast-mock"]];
  const runs = modes.flatMap((mode) => orders.flatMap((order, i) =>
    order.map((profile) => ({
      mode, profile, name: order.join("→"), prefix: i === 0 ? "/factorio-ide" : "",
    }))));
  await runBrowser(t, runs, probe);
});

async function lifecycle(t, names, criterion, expected, counterexample) {
  const observe = (value) => assert.deepEqual(value, expected);
  observe(expected);
  assert.throws(() => observe(counterexample), { code: "ERR_ASSERTION" });
  t.diagnostic("Контрпример выявлен — " + criterion + " " + JSON.stringify(counterexample));
  const runs = modes.flatMap((mode) => names.map((name) => ({ mode, name, id: t.name })));
  return runBrowser(t, runs, async (page, variant) => {
    const actual = await page.evaluate(async (input) => {
      const workers = await import("../../../src/workers/index.js");
      if (typeof workers.createWorkers !== "function" || typeof workers.bindWorker !== "function") {
        return { missing: true, available: Object.keys(workers) };
      }
      const { exercise } = await import("./lifecycle-page.mjs");
      return exercise(input);
    }, variant);
    assert.ok(!actual.missing, "нет createWorkers/bindWorker, доступны " +
      actual.available?.join(", ") + ", рабочий путь не выполнен — " + criterion);
    observe(actual.observation);
    return actual;
  });
}

async function groups(t, cases) {
  const failures = [];
  for (const args of cases) {
    try { await lifecycle(t, ...args); } catch (error) { failures.push(error); }
  }
  if (failures.length) throw failures[0];
}

test("WL-01", async (t) => {
  await lifecycle(t, ["ленивый запуск"], "один Project при двух acquire", 4, 5);
});

test("WL-02", async (t) => {
  await lifecycle(t, ["прямые связи"], "готовые зеркала, индекс и схема",
    ["AB", "I7", "AB", "D7"], ["AB", null, "AB", "D7"]);
});

test("WL-03", async (t) => {
  await lifecycle(t, ["Editor→Simulation", "Project→Simulation", "Application→Event", "S2", "занятый порт"],
    "запрет до transfer", 0, 1);
});

test("WL-04", async (t) => {
  await lifecycle(t, ["активная S", "до первого Scope"], "текст после трёх решений",
    ["AB", "AB", "EF"], ["AB", "CD", "EF"]);
});

test("WL-05", async (t) => {
  await lifecycle(t, ["повторный release"], "число применений S", 0, 1);
});

test("WL-06", async (t) => {
  await groups(t, [
    [["чтение"], "чтение на рабочем порту", "AB", "main"],
    [["без Worker"], "отсутствующий Worker", "unsupported-browser", "worker-lost"],
  ]);
});

test("WL-07", async (t) => {
  await lifecycle(t, ["два независимых сбоя"], "актуальные повторы после базы", [8, 8], [7, 8]);
});

test("WL-08", async (t) => {
  await groups(t, [
    [["правки сверх префикса"], "зеркало после повторного C", "ABCD", "ABCDC"],
    [["сбой до подтверждения"], "запуски Editor", 2, 3],
  ]);
});

test("WL-09", async (t) => {
  await lifecycle(t, ["потеря повтора"], "один отказ без третьего запуска", [2, 1], [3, 0]);
});

test("WL-10", async (t) => {
  await lifecycle(t, ["база и потеря записи", "ложная синхронизация"], "один снимок и итог записи",
    [1, "outcome-unknown"], [2, "saved"]);
});

test("WL-11", async (t) => {
  const results = await lifecycle(t, ["освобождение", "чистое открытие"], "единственное чтение S2",
    ["AB"], ["AB", "AB"]);
  for (const mode of modes) {
    const [reopened, fresh] = results.filter((item) => item.mode === mode);
    assert.deepEqual(reopened.observation, fresh.observation);
  }
});
