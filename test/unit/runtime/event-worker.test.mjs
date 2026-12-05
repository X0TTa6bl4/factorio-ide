import assert from "node:assert/strict";
import test from "node:test";
import { Arithmetic, Circuit, ConfigError, Constant, EventCombinator, RuntimeError, Signal } from "../../../src/index.js";
import { bootEventWorker } from "../../../src/event-worker.js";
import {
  createWorkerExecutor,
  deserializeRequest,
  deserializeResponse,
  handleWorkerMessage,
  installEventWorker,
  serializeRequest,
  serializeResponse,
} from "../../../src/event-host.js";
import { compileBoundSources, formatDiagnostic } from "../../../src/event-script.js";
import { addEdge, proveEdge } from "./named-edge.mjs";
import { throwsCode } from "../signals/support.mjs";

const A = Signal.Signals.signal_A;
const B = Signal.Signals.signal_B;

function echo(data) {
  return {
    kind: "result",
    id: data.id,
    response: {
      runId: data.request.runId,
      revision: data.request.revision,
      stepId: data.request.stepId,
      phase: data.request.phase,
      tick: data.request.tick,
      devices: [],
    },
  };
}

function linkedWorker(importModule) {
  const hostListeners = [];
  const scopeListeners = [];
  const posts = [];
  const worker = {
    terminated: false,
    postMessage(data) {
      queueMicrotask(() => {
        for (const listener of scopeListeners) listener({ data });
      });
    },
    addEventListener(type, listener) {
      if (type === "message") hostListeners.push(listener);
    },
    terminate() {
      this.terminated = true;
    },
  };
  const scope = {
    posts,
    postMessage(data) {
      posts.push(data);
      queueMicrotask(() => {
        for (const listener of hostListeners) listener({ data });
      });
    },
    addEventListener(type, listener) {
      if (type === "message") scopeListeners.push(listener);
    },
  };
  installEventWorker(scope, importModule ? { importModule } : {});
  return { worker, scope, hostListeners };
}

test("точка входа Worker ставит обработчик только в области потока", async () => {
  assert.equal(bootEventWorker(null), false);
  assert.equal(bootEventWorker({}), false);
  assert.equal(bootEventWorker({ addEventListener() {} }), false);
  const events = [];
  assert.equal(bootEventWorker({
    addEventListener(type, listener) {
      events.push(type, typeof listener);
    },
    postMessage() {},
  }), true);
  assert.deepEqual(events, ["message", "function"]);
  throwsCode(() => installEventWorker({}), "invalid-executor");
  let listener;
  const scope = {
    addEventListener(type, fn) {
      listener = fn;
    },
    postMessage() {},
  };
  installEventWorker(scope, { importModule: async () => ({ devices: [] }) });
  listener(null);
  listener({});
  const missingCode = {
    postMessage(data) {
      const reply = data.kind === "bind"
        ? { kind: "bound", id: data.id }
        : data.request.phase === "init"
          ? echo(data)
          : { kind: "error", id: data.id, name: "ConfigError", message: "нет кода" };
      queueMicrotask(() => missingCode.listener({ data: reply }));
    },
    addEventListener(type, fn) {
      this.listener = fn;
    },
  };
  const executor = await createWorkerExecutor(missingCode, { scriptUrl: "x", timeoutMs: 200 });
  const circuit = new Circuit();
  circuit.add(new EventCombinator({}));
  const simulation = await circuit.createSimulation({ executor });
  await assert.rejects(simulation.step(), (error) => error instanceof ConfigError && error.code === "invalid-script");
  const runtimeMissing = {
    postMessage(data) {
      queueMicrotask(() => runtimeMissing.listener({
        data: data.kind === "bind"
          ? { kind: "bound", id: data.id }
          : data.request.phase === "init"
            ? {
              kind: "result",
              id: data.id,
              response: {
                runId: data.request.runId,
                revision: data.request.revision,
                stepId: data.request.stepId,
                phase: data.request.phase,
                tick: data.request.tick,
                devices: [],
              },
            }
            : { kind: "error", id: data.id, name: "RuntimeError", message: "без кода" },
      }));
    },
    addEventListener(type, fn) {
      this.listener = fn;
    },
  };
  const runtimeExecutor = await createWorkerExecutor(runtimeMissing, { scriptUrl: "x", timeoutMs: 200 });
  const second = new Circuit();
  second.add(new EventCombinator({}));
  const secondRun = await second.createSimulation({ executor: runtimeExecutor });
  await assert.rejects(secondRun.step(), (error) => error instanceof RuntimeError && error.code === "script-error");
});

test("обработчик сообщений связывает модуль и отклоняет чужой запрос", async () => {
  const state = { shadows: null };
  assert.equal(await handleWorkerMessage(state, null, async () => ({})), null);
  assert.equal(await handleWorkerMessage(state, [], async () => ({})), null);
  assert.equal(await handleWorkerMessage(state, { kind: "noop", id: 1 }, async () => ({})), null);
  const missing = await handleWorkerMessage(state, { kind: "bind", id: 2, url: "" }, async () => ({}));
  assert.equal(missing.code, "invalid-script");
  const bad = await handleWorkerMessage(state, { kind: "bind", id: 3, url: "x" }, async () => ({ devices: [1] }));
  assert.equal(bad.code, "invalid-script");
  const plain = await handleWorkerMessage(state, { kind: "bind", id: 4, url: "x" }, async () => ({
    devices: [class Plain {}],
  }));
  assert.equal(plain.code, "invalid-script");
  const unbound = await handleWorkerMessage(state, { kind: "prepare", id: 5, profile: "base", request: { devices: [] } }, async () => ({}));
  assert.equal(unbound.code, "script-unbound");
  const boom = await handleWorkerMessage(state, { kind: "bind", url: "x" }, async () => {
    throw "boom";
  });
  const coded = new RuntimeError("script-error", "метка");
  coded.deviceId = "d1";
  coded.tick = 2;
  const marked = await handleWorkerMessage(state, { kind: "bind", id: 6, url: "x" }, async () => {
    throw coded;
  });
  assert.equal(marked.deviceId, "d1");
  assert.equal(marked.tick, 2);
  const nameless = await handleWorkerMessage(state, { kind: "prepare", id: 11 }, async () => ({}));
  assert.equal(nameless.code, "script-unbound");
  assert.equal(boom.name, "Error");
  assert.match(boom.message, /boom/);
  class Bad extends EventCombinator {
    constructor() {
      super({ extra: true });
    }
  }
  const config = await handleWorkerMessage(state, { kind: "bind", id: 7, url: "x" }, async () => ({ devices: [Bad] }));
  assert.equal(config.name, "ConfigError");
  class Box extends EventCombinator {
    init() {
      this.state.n = 1;
    }
  }
  const bound = await handleWorkerMessage(state, { kind: "bind", id: 8, url: "x" }, async () => ({ devices: [Box] }));
  assert.equal(bound.kind, "bound");
  const mismatch = await handleWorkerMessage(state, {
    kind: "prepare",
    id: 9,
    profile: "base",
    request: { devices: [] },
  }, async () => ({}));
  assert.equal(mismatch.code, "script-mismatch");
  const profile = await handleWorkerMessage(state, {
    kind: "prepare",
    id: 10,
    profile: 1,
    request: { devices: [] },
  }, async () => ({}));
  assert.equal(profile.code, "invalid-result");
});

test("запрос и ответ Worker сериализуют сигналы", () => {
  for (const value of [null, { devices: {} }]) {
    assert.throws(() => deserializeRequest(value, "base"), (error) => error instanceof RuntimeError && error.code === "invalid-result");
  }
  for (const value of [null, [], {}]) {
    assert.throws(() => deserializeResponse(value, "base"), (error) => error instanceof RuntimeError && error.code === "invalid-result");
  }
  assert.throws(() => deserializeResponse({
    devices: [{ id: "d1", state: {}, rng: 1, held: { red: null } }],
  }, "base"), (error) => error.code === "invalid-result");
});

test("настоящий обмен с подключённым обработчиком повторяет трассу 2/5/5/2", async () => {
  const { worker } = linkedWorker();
  const executor = await createWorkerExecutor(worker, {
    scriptUrl: new URL("../../browser/event/trace-devices.js", import.meta.url).href,
    timeoutMs: 1000,
  });
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const plain = { participate: true, state: { kept: true } };
  circuit.add(plain);
  const event = circuit.add(new (await import("../../browser/event/trace-devices.js")).HoldPulse({
    red_output: red,
    green_output: circuit.network("green_1"),
    run: { every_tick: false, input_changed: false },
  }));
  const simulation = await circuit.createSimulation({ executor });
  const trace = [simulation.read(red, A)];
  for (let step = 0; step < 3; step += 1) {
    await simulation.step();
    trace.push(simulation.read(red, A));
  }
  assert.deepEqual(trace, [2, 5, 5, 2]);
  assert.equal(simulation.device(plain).state.kept, true);
  const before = simulation.tick;
  await simulation.reset();
  assert.equal(simulation.tick, 0);
  assert.equal(simulation.read(red, A), 2);
  assert.notEqual(simulation.runId, 1);
  assert.equal(before, 3);
  void event;
});

test("ошибка, таймаут и остановка Worker не публикуют тик", async () => {
  let listener;
  const silent = {
    terminated: false,
    postMessage(data) {
      if (data.kind === "bind") queueMicrotask(() => listener({ data: { kind: "bound", id: data.id } }));
      if (data.kind === "prepare" && data.request.phase === "init") {
        queueMicrotask(() => listener({ data: echo(data) }));
      }
    },
    addEventListener(type, fn) {
      listener = fn;
    },
    terminate() {
      this.terminated = true;
    },
  };
  const executor = await createWorkerExecutor(silent, {
    scriptUrl: "fixture",
    timeoutMs: 30,
    profile: "base",
  });
  const circuit = new Circuit();
  circuit.add(new EventCombinator({}));
  const simulation = await circuit.createSimulation({ executor });
  await assert.rejects(simulation.step(), (error) => {
    assert.equal(error.code, "timeout");
    return true;
  });
  assert.equal(silent.terminated, true);
  assert.equal(simulation.tick, 0);
  await assert.rejects(simulation.step(), (error) => error.code === "worker-stopped");
  listener({ data: null });
  listener({ data: { kind: "result", id: 999, response: {} } });
  listener(null);

  const failing = {
    postMessage(data) {
      const reply = data.kind === "bind"
        ? { kind: "bound", id: data.id }
        : data.request.phase === "init"
          ? echo(data)
          : {
            kind: "error",
            id: data.id,
            name: "RuntimeError",
            code: "script-error",
            message: "сбой",
            deviceId: "d1",
            tick: 0,
          };
      queueMicrotask(() => failing.listener({ data: reply }));
    },
    addEventListener(type, fn) {
      this.listener = fn;
    },
  };
  const errorExecutor = await createWorkerExecutor(failing, { scriptUrl: "fixture", timeoutMs: 200 });
  const second = new Circuit();
  second.add(new EventCombinator({}));
  const failed = await second.createSimulation({ executor: errorExecutor });
  await assert.rejects(failed.step(), (error) => {
    assert.equal(error.code, "script-error");
    assert.equal(error.deviceId, "d1");
    assert.equal(error.tick, 0);
    return true;
  });
  assert.equal(failed.tick, 0);

  const generic = {
    postMessage(data) {
      const reply = data.kind === "bind" || data.request.phase === "init"
        ? (data.kind === "bind" ? { kind: "bound", id: data.id } : echo(data))
        : { kind: "error", id: data.id, name: "Error", message: 5 };
      queueMicrotask(() => generic.listener({ data: reply }));
    },
    addEventListener(type, fn) {
      this.listener = fn;
    },
  };
  const genericExecutor = await createWorkerExecutor(generic, { scriptUrl: "fixture" });
  const third = new Circuit();
  third.add(new EventCombinator({}));
  const genericRun = await third.createSimulation({ executor: genericExecutor });
  await assert.rejects(genericRun.step(), (error) => error.message === "Ошибка исполнителя" && error.code === "script-error");

  const config = {
    postMessage(data) {
      const reply = data.kind === "bind" || data.request.phase === "init"
        ? (data.kind === "bind" ? { kind: "bound", id: data.id } : echo(data))
        : { kind: "error", id: data.id, name: "ConfigError", code: "meta-signal", message: "мета" };
      queueMicrotask(() => config.listener({ data: reply }));
    },
    addEventListener(type, fn) {
      this.listener = fn;
    },
  };
  const configExecutor = await createWorkerExecutor(config, { scriptUrl: "fixture" });
  const fourth = new Circuit();
  fourth.add(new EventCombinator({}));
  const configRun = await fourth.createSimulation({ executor: configExecutor });
  await assert.rejects(configRun.step(), (error) => error instanceof ConfigError && error.code === "meta-signal");
});

async function rejectsConfig(promise, code) {
  await assert.rejects(promise, (error) => error instanceof ConfigError && error.code === code);
}

test("настройки и обрыв postMessage отклоняются", async () => {
  const worker = { postMessage() {}, addEventListener() {} };
  await rejectsConfig(createWorkerExecutor(null, { scriptUrl: "x" }), "invalid-executor");
  await rejectsConfig(createWorkerExecutor({ postMessage() {} }, { scriptUrl: "x" }), "invalid-executor");
  await rejectsConfig(createWorkerExecutor(worker, null), "invalid-executor");
  await rejectsConfig(createWorkerExecutor(worker, []), "invalid-executor");
  await rejectsConfig(createWorkerExecutor(worker, { scriptUrl: "x", extra: 1 }), "invalid-executor");
  await rejectsConfig(createWorkerExecutor(worker, { scriptUrl: "" }), "invalid-executor");
  await rejectsConfig(createWorkerExecutor(worker, { scriptUrl: "x", timeoutMs: 0 }), "invalid-executor");
  await rejectsConfig(createWorkerExecutor(worker, { scriptUrl: "x", timeoutMs: 1.5 }), "invalid-executor");
  await rejectsConfig(createWorkerExecutor(worker, { scriptUrl: "x", profile: "mod" }), "invalid-profile");
  const blocked = {
    postMessage() {
      throw new Error("blocked");
    },
    addEventListener() {},
  };
  await assert.rejects(createWorkerExecutor(blocked, { scriptUrl: "x", timeoutMs: 50 }), (error) => error.message === "blocked");
});

test("сообщение и отмена пробуждения проходят границу Worker", async () => {
  class Sender extends EventCombinator {
    init() {
      this.wakeAt(0);
      this.wakeAt(4);
      this.setOutput({
        red: true,
        green: true,
        signals: [{ signal: A, constant: 1 }],
      });
    }

    main() {
      this.clearOutput({ red: false, green: true });
      this.cancelWake(4);
      this.wakeAt(this.tick + 3);
      this.wakeAt(this.tick + 5);
      this.send(globalThis.__fLogicAddresses.self.Inbox, { type: "ping", data: { n: 1, items: [1, { ok: true }] } });
    }
  }
  class Receiver extends EventCombinator {
    main() {
      this.state.got = this.messages.getNew().type;
    }
  }
  const { worker } = linkedWorker(async () => ({ devices: [Sender, Receiver] }));
  const executor = await createWorkerExecutor(worker, { scriptUrl: "memory", timeoutMs: 1000 });
  const circuit = new Circuit();
  const sender = new Sender({ run: { every_tick: false, input_changed: false } });
  const receiver = new Receiver({ run: { every_tick: false, input_changed: false } });
  circuit.add(sender);
  circuit.add(receiver);
  circuit.setEventAddress(sender, { sectionName: "Main", blockName: "Sender", fields: [], publicFields: [] });
  circuit.setEventAddress(receiver, { sectionName: "Main", blockName: "Inbox", fields: [], publicFields: [] });
  const simulation = await circuit.createSimulation({ executor });
  await simulation.step();
  assert.equal(simulation.device(receiver).messages[0].type, "ping");
  assert.deepEqual(simulation.device(sender).wakes, [3, 5]);
  await simulation.step();
  assert.equal(simulation.device(receiver).state.got, "ping");
});

test("остановка отклоняет текущий шаг и поздний ответ", async () => {
  let listener;
  const worker = {
    terminated: false,
    last: null,
    postMessage(data) {
      this.last = data;
      if (data.kind === "bind" || data.request.phase === "init") {
        const reply = data.kind === "bind"
          ? { kind: "bound", id: data.id }
          : echo(data);
        queueMicrotask(() => listener({ data: reply }));
      }
    },
    addEventListener(type, fn) {
      listener = fn;
    },
    terminate() {
      this.terminated = true;
    },
  };
  const executor = await createWorkerExecutor(worker, { scriptUrl: "x", timeoutMs: 1000 });
  const circuit = new Circuit();
  circuit.add(new EventCombinator({}));
  const simulation = await circuit.createSimulation({ executor });
  const pending = simulation.step();
  executor.stop();
  listener({
    data: {
      kind: "result",
      id: worker.last.id,
      response: echo(worker.last).response,
    },
  });
  await assert.rejects(pending, (error) => error.code === "worker-stopped");
  assert.equal(simulation.tick, 0);
  assert.equal(worker.terminated, true);
  executor.stop();
  await assert.rejects(simulation.step(), (error) => error.code === "worker-stopped");
});

test("ответ, пришедший раньше остановки, не публикуется", async () => {
  let listener;
  const worker = {
    last: null,
    postMessage(data) {
      this.last = data;
      if (data.kind === "bind" || data.request.phase === "init") {
        const reply = data.kind === "bind" ? { kind: "bound", id: data.id } : echo(data);
        queueMicrotask(() => listener({ data: reply }));
      }
    },
    addEventListener(type, fn) {
      listener = fn;
    },
    terminate() {},
  };
  const executor = await createWorkerExecutor(worker, { scriptUrl: "x", timeoutMs: 1000 });
  const circuit = new Circuit();
  circuit.add(new EventCombinator({}));
  const simulation = await circuit.createSimulation({ executor });
  const pending = simulation.step();
  listener({ data: echo(worker.last) });
  executor.stop();
  await assert.rejects(pending, (error) => error.code === "worker-stopped");
  assert.equal(simulation.tick, 0);
});

test("таймаут одного обмена отпускает остальные", async () => {
  let listener;
  let inits = 0;
  const worker = {
    terminated: false,
    postMessage(data) {
      if (data.kind === "bind") {
        queueMicrotask(() => listener({ data: { kind: "bound", id: data.id } }));
        return;
      }
      if (data.request.phase === "init") {
        inits += 1;
        if (inits === 1) queueMicrotask(() => listener({ data: echo(data) }));
      }
    },
    addEventListener(type, fn) {
      listener = fn;
    },
    terminate() {
      this.terminated = true;
    },
  };
  const executor = await createWorkerExecutor(worker, { scriptUrl: "x", timeoutMs: 30 });
  const circuit = new Circuit();
  circuit.add(new EventCombinator({}));
  const simulation = await circuit.createSimulation({ executor });
  const stepPromise = simulation.step();
  const resetPromise = simulation.reset();
  await assert.rejects(stepPromise, (error) => error.code === "step-cancelled" || error.code === "timeout");
  await assert.rejects(resetPromise, (error) => error.code === "worker-stopped" || error.code === "timeout");
  assert.equal(worker.terminated, true);
  assert.equal(simulation.tick, 0);
});

test("место в коде проходит границу Worker", async () => {
  const cause = new Error("внутри");
  cause.stack = "Error: внутри\n    at Boom.main (scenario.js:4:2)\n    at runScript (/src/event.js:10:1)";
  const wrapped = new RuntimeError("script-error", "обёртка");
  wrapped.cause = cause;
  wrapped.deviceId = "event-1";
  wrapped.tick = 3;
  const marked = await handleWorkerMessage({ shadows: null }, { kind: "bind", id: 12, url: "x" }, async () => {
    throw wrapped;
  });
  assert.equal(marked.location, "Boom.main (scenario.js:4:2)");
  const onlyEngine = new Error("движок");
  onlyEngine.stack = "Error: движок\n    at runScript (/src/event.js:10:1)";
  const hidden = await handleWorkerMessage({ shadows: null }, { kind: "bind", id: 13, url: "x" }, async () => {
    throw onlyEngine;
  });
  assert.equal(Object.hasOwn(hidden, "location"), false);
  let listener;
  const worker = {
    postMessage(data) {
      const reply = data.kind === "bind"
        ? { kind: "bound", id: data.id }
        : data.request.phase === "init"
          ? echo(data)
          : {
            kind: "error",
            id: data.id,
            name: "RuntimeError",
            code: "script-error",
            message: "сбой",
            deviceId: "d1",
            tick: 0,
            location: "Boom.main (scenario.js:2:1)",
          };
      queueMicrotask(() => listener({ data: reply }));
    },
    addEventListener(type, fn) {
      listener = fn;
    },
  };
  const executor = await createWorkerExecutor(worker, { scriptUrl: "x", timeoutMs: 200 });
  const circuit = new Circuit();
  circuit.add(new EventCombinator({}));
  const simulation = await circuit.createSimulation({ executor });
  await assert.rejects(simulation.step(), (error) => {
    assert.equal(error.location, "Boom.main (scenario.js:2:1)");
    return error.code === "script-error";
  });
  const blank = {
    postMessage(data) {
      const reply = data.kind === "bind" || data.request.phase === "init"
        ? (data.kind === "bind" ? { kind: "bound", id: data.id } : echo(data))
        : { kind: "error", id: data.id, name: "RuntimeError", code: "script-error", message: "пусто", location: "" };
      queueMicrotask(() => blank.listener({ data: reply }));
    },
    addEventListener(type, fn) {
      this.listener = fn;
    },
  };
  const blankExecutor = await createWorkerExecutor(blank, { scriptUrl: "x", timeoutMs: 200 });
  const second = new Circuit();
  second.add(new EventCombinator({}));
  const secondRun = await second.createSimulation({ executor: blankExecutor });
  await assert.rejects(secondRun.step(), (error) => error.location === undefined && error.message === "пусто");
});

test("поздний ответ после таймаута не принимается", async () => {
  let listener;
  const worker = {
    terminated: false,
    last: null,
    postMessage(data) {
      this.last = data;
    },
    addEventListener(type, fn) {
      listener = fn;
    },
    terminate() {
      this.terminated = true;
    },
  };
  const pending = createWorkerExecutor(worker, { scriptUrl: "x", timeoutMs: 20 });
  await assert.rejects(pending, (error) => error.code === "timeout");
  listener({ data: { kind: "bound", id: worker.last.id } });
  listener({ data: { kind: "result", id: worker.last.id, response: { devices: [] } } });
  assert.equal(worker.terminated, true);
});

function holdingWorker() {
  let listener;
  const held = [];
  const worker = {
    postMessage(data) {
      if (data.kind === "bind" || (data.request && data.request.phase === "init" && data.request.runId === 1)) {
        const reply = data.kind === "bind" ? { kind: "bound", id: data.id } : echo(data);
        queueMicrotask(() => listener({ data: reply }));
        return;
      }
      held.push(data);
    },
    addEventListener(type, fn) {
      listener = fn;
    },
    terminate() {},
  };
  return {
    worker,
    held,
    reply(data, devices) {
      listener({
        data: {
          kind: "result",
          id: data.id,
          response: {
            runId: data.request.runId,
            revision: data.request.revision,
            stepId: data.request.stepId,
            phase: data.request.phase,
            tick: data.request.tick,
            devices,
          },
        },
      });
    },
    fail(data, message) {
      listener({ data: { kind: "error", id: data.id, name: "Error", message } });
    },
  };
}

async function heldEventRun() {
  const gate = holdingWorker();
  const block = new EventCombinator({ state: { n: 0 } });
  const circuit = new Circuit();
  circuit.add(block);
  const executor = await createWorkerExecutor(gate.worker, { scriptUrl: "x", timeoutMs: 1000 });
  const simulation = await circuit.createSimulation({ executor, historyLimit: 4 });
  const run = { ...gate, block, id: circuit.deviceId(block), simulation };
  run.patch = (n) => [{ id: run.id, state: { n }, rng: simulation.device(block).rng }];
  return run;
}

test("Worker применяет init последнего reset и не публикует поздний ответ", async () => {
  const run = await heldEventRun();
  const older = run.simulation.reset();
  const newer = run.simulation.reset();
  assert.equal(run.held[0].request.runId, 2);
  assert.equal(run.held[1].request.runId, 3);
  await assert.rejects(run.simulation.step(), (error) => error.code === "step-busy");
  run.reply(run.held[1], run.patch(3));
  await newer;
  assert.equal(run.simulation.device(run.block).state.n, 3);
  assert.deepEqual(run.simulation.historyTicks(), [0]);
  const step = run.simulation.step();
  run.reply(run.held[0], run.patch(2));
  await assert.rejects(older, (error) => error.code === "step-cancelled");
  await assert.rejects(run.simulation.step(), (error) => error.code === "step-busy");
  await assert.rejects(run.simulation.restore(run.simulation.capture()), (error) => error.code === "step-busy");
  assert.equal(run.simulation.device(run.block).state.n, 3);
  assert.equal(run.simulation.tick, 0);
  assert.deepEqual(run.simulation.historyTicks(), [0]);
  run.reply(run.held[2], run.patch(8));
  await step;
  assert.equal(run.simulation.tick, 1);
  assert.equal(run.simulation.device(run.block).state.n, 8);
  assert.deepEqual(run.simulation.historyTicks(), [0, 1]);
});

test("Worker: ошибка старого init не снимает новый reset", async () => {
  const run = await heldEventRun();
  const older = run.simulation.reset();
  const newer = run.simulation.reset();
  run.fail(run.held[0], "old-init");
  await assert.rejects(older, (error) => error.code === "step-cancelled");
  await assert.rejects(run.simulation.step(), (error) => error.code === "step-busy");
  assert.equal(run.simulation.tick, 0);
  run.reply(run.held[1], run.patch(3));
  await newer;
  assert.equal(run.simulation.device(run.block).state.n, 3);
  assert.deepEqual(run.simulation.historyTicks(), [0]);
  assert.equal(run.simulation.runId, 3);
});

test("Worker: успех старого и отказ нового reset оставляют прежнюю границу", async () => {
  const run = await heldEventRun();
  const step = run.simulation.step();
  run.reply(run.held[0], run.patch(1));
  await step;
  assert.equal(run.simulation.tick, 1);
  const kept = run.simulation.capture();
  const older = run.simulation.reset();
  const newer = run.simulation.reset();
  run.reply(run.held[1], run.patch(2));
  await assert.rejects(older, (error) => error.code === "step-cancelled");
  await assert.rejects(run.simulation.restore(kept), (error) => error.code === "step-busy");
  run.fail(run.held[2], "init-broke");
  await assert.rejects(newer, (error) => error.message === "init-broke");
  assert.deepEqual(run.simulation.capture(), kept);
  assert.deepEqual(run.simulation.historyTicks(), [0, 1]);
  const recovered = run.simulation.reset();
  run.reply(run.held[3], run.patch(4));
  await recovered;
  assert.equal(run.simulation.tick, 0);
  assert.equal(run.simulation.device(run.block).state.n, 4);
  assert.deepEqual(run.simulation.historyTicks(), [0]);
});

test("снимки именованных входов и выходов проходят границу Worker", () => {
  const signal = { type: A.type, name: A.name, quality: A.quality };
  const request = {
    runId: 1,
    revision: 1,
    stepId: 4,
    phase: "step",
    tick: 20,
    nextTick: 21,
    devices: [{
      id: "d1",
      state: { level: 0 },
      messages: [],
      wakes: [24],
      held: { red: [], green: [] },
      pulses: [],
      rng: 1,
      run: { every_tick: false, input_changed: true },
      receiverId: null,
      bindings: [
        { id: "in-1", direction: "in", port: "green_1", networkId: "n1", network: "green_1", color: "green" },
        { id: "in-5", direction: "in", port: "green_5", networkId: "n2", network: "green_5", color: "green" },
      ],
      inputs: {
        red: [],
        green: [],
        named: [
          { id: "in-1", port: "green_1", signals: [{ signal: A, constant: 5 }] },
          { id: "in-5", port: "green_5", signals: [{ signal: A, constant: 2 }] },
        ],
      },
      inputChanged: true,
    }],
  };
  const wire = serializeRequest(request);
  const restored = deserializeRequest(wire, "base");
  assert.deepEqual(restored.devices[0].inputs.named.map((item) => [item.id, item.signals[0].constant]), [
    ["in-1", 5],
    ["in-5", 2],
  ]);
  assert.equal(restored.devices[0].inputs.named[0].signals[0].signal, A);
  restored.devices[0].inputs.named[0].signals[0].constant = 9;
  assert.equal(wire.devices[0].inputs.named[0].signals[0].constant, 5);
  assert.equal(wire.devices[0].inputs.named[0].signals[0].signal.type, signal.type);
  const response = {
    runId: 1,
    revision: 1,
    stepId: 4,
    phase: "step",
    tick: 20,
    devices: [{
      id: "d1",
      state: { level: 5 },
      rng: 1,
      clear: { wires: ["out-4"] },
      held: { wires: [{ id: "out-4", signals: [{ signal: A, constant: 4 }] }] },
      pulses: [{ id: "out-4", signals: [{ signal: B, constant: 1 }], duration: 1 }],
    }],
  };
  const back = deserializeResponse(serializeResponse(response), "base");
  assert.deepEqual(back.devices[0].clear.wires, ["out-4"]);
  assert.equal(back.devices[0].held.wires[0].id, "out-4");
  assert.equal(back.devices[0].held.wires[0].signals[0].constant, 4);
  assert.equal(back.devices[0].held.wires[0].signals[0].signal, A);
  assert.equal(back.devices[0].pulses[0].id, "out-4");
  assert.equal(back.devices[0].pulses[0].signals[0].signal, B);
  assert.equal(back.devices[0].pulses[0].signals[0].constant, 1);
});

test("Worker публикует отложенный выход ровно на 25", async () => {
  const { worker } = linkedWorker(async () => {
    const module = await import("./named-edge.mjs");
    return { devices: [module.Feed, module.Edge] };
  });
  const executor = await createWorkerExecutor(worker, { scriptUrl: "named-edge", timeoutMs: 1000 });
  const circuit = new Circuit();
  const { edge, red4 } = addEdge(circuit);
  const simulation = await circuit.createSimulation({ executor });
  await proveEdge(simulation, edge, red4, circuit);
  assert.match(simulation.device(edge).seenInputs, /in-1=/);
});

test("Worker двух блоков указывает сбойный блок и оставляет последнюю границу", async () => {
  const engineHref = new URL("../../../src/index.js", import.meta.url).href;
  const left = "export class Twin extends EventCombinator {\n  init() {\n    this.state.side = \"left\";\n  }\n}\n";
  const right = "export class Twin extends EventCombinator {\n  main() {\n    throw new Error(\"сбой правого\");\n  }\n}\n";
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  circuit.add(new Constant({ enabled: true, red_output: red, signals: [{ signal: A, constant: 1 }] }));
  const first = circuit.add(new EventCombinator({ run: { every_tick: true, input_changed: false } }));
  const second = circuit.add(new EventCombinator({ run: { every_tick: true, input_changed: false } }));
  const compiled = compileBoundSources([
    { id: circuit.deviceId(first), source: left },
    { id: circuit.deviceId(second), source: right },
  ], engineHref);
  const { worker } = linkedWorker();
  const executor = await createWorkerExecutor(worker, {
    scriptUrl: `data:text/javascript,${encodeURIComponent(compiled.moduleSource)}`,
    timeoutMs: 1000,
  });
  const simulation = await circuit.createSimulation({ executor });
  assert.equal(simulation.device(first).state.side, "left");
  assert.equal(simulation.read(red, A), 1);
  await assert.rejects(simulation.step(), (error) => {
    const mapped = formatDiagnostic(error, compiled.blocks);
    assert.equal(error.code, "script-error");
    assert.equal(mapped.deviceId, circuit.deviceId(second));
    assert.equal(mapped.phase, "main");
    assert.equal(mapped.sourceLine, 3);
    return true;
  });
  assert.equal(simulation.tick, 0);
  assert.equal(simulation.device(first).state.side, "left");
  assert.equal(simulation.read(red, A), 1);
  executor.stop();
  await assert.rejects(simulation.step(), (error) => error.code === "worker-stopped");
  assert.equal(simulation.tick, 0);
});

test("Worker вызывает before и after один раз и откладывает запись after", async () => {
  const redMask = { red: true, green: false };
  const { worker } = linkedWorker(async () => ({
    devices: [class Phase extends EventCombinator {
      init() {
        this.state.log = [];
        this.state.beforeB = null;
        this.state.afterB = null;
      }

      before() {
        this.state.log.push(`before:${this.tick}`);
        this.state.beforeB = this.readSignal(B, redMask);
        if (this.tick === 10) {
          this.setOutput({ red: true, green: false, signals: [{ signal: A, constant: 1 }] });
        }
      }

      after() {
        this.state.log.push(`after:${this.tick}`);
        this.state.afterB = this.readSignal(B, redMask);
        if (this.tick === 10) {
          this.setOutput({ red: false, green: true, signals: [{ signal: Signal.Signals.signal_C, constant: 5 }] });
        }
      }
    }],
  }));
  const executor = await createWorkerExecutor(worker, { scriptUrl: "phases", timeoutMs: 1000 });
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const later = circuit.network("green_1");
  const follow = circuit.network("green_2");
  const event = circuit.add(new EventCombinator({ red_input: red, red_output: red, green_output: later }));
  circuit.add(new Arithmetic({
    red_input: red,
    red_output: red,
    left_operand: { red: true, green: false, signal: A },
    right_operand: { constant: 2 },
    operation: Arithmetic.Operation.MUL,
    return: B,
  }));
  circuit.add(new Arithmetic({
    red_input: red,
    green_output: follow,
    left_operand: { red: true, green: false, signal: B },
    right_operand: { constant: 3 },
    operation: Arithmetic.Operation.MUL,
    return: Signal.Signals.signal_C,
  }));
  const simulation = await circuit.createSimulation({ executor });
  for (let step = 0; step < 10; step += 1) await simulation.step();
  const state = simulation.device(event).state;
  assert.deepEqual(state.log.filter((item) => item.endsWith(":10")), ["before:10", "after:10"]);
  assert.equal(state.beforeB, 0);
  assert.equal(state.afterB, 0);
  assert.equal(simulation.read(red, A), 0);
  assert.equal(simulation.read(red, B), 0);
  assert.equal(simulation.read(follow, Signal.Signals.signal_C), 0);
  assert.equal(simulation.read(later, Signal.Signals.signal_C), 0);
  const saved = simulation.capture();
  await simulation.step();
  assert.equal(simulation.read(red, B), 2);
  assert.equal(simulation.read(follow, Signal.Signals.signal_C), 0);
  assert.equal(simulation.read(later, Signal.Signals.signal_C), 5);
  await simulation.restore(saved);
  assert.equal(simulation.tick, 10);
  assert.equal(simulation.read(later, Signal.Signals.signal_C), 0);
  assert.equal(simulation.read(red, B), 0);
  await simulation.step();
  assert.equal(simulation.read(later, Signal.Signals.signal_C), 5);
  assert.equal(simulation.read(red, B), 2);
  assert.equal(simulation.read(follow, Signal.Signals.signal_C), 0);
  executor.stop();
});

test("ошибка before в Worker не публикует тик", async () => {
  const { worker } = linkedWorker(async () => ({
    devices: [class Boom extends EventCombinator {
      before() {
        this.state.n = 1;
        throw new Error("сбой before");
      }
    }],
  }));
  const executor = await createWorkerExecutor(worker, { scriptUrl: "boom", timeoutMs: 1000 });
  const circuit = new Circuit();
  const red = circuit.network("red_1");
  const event = circuit.add(new EventCombinator({ red_output: red }));
  const simulation = await circuit.createSimulation({ executor });
  await assert.rejects(simulation.step(), (error) => {
    assert.equal(error.code, "script-error");
    assert.equal(error.phase, "before");
    assert.equal(error.tick, 1);
    assert.equal(error.deviceId, circuit.deviceId(event));
    return true;
  });
  assert.equal(simulation.tick, 0);
  assert.equal(simulation.device(event).state.n, undefined);
  assert.equal(simulation.read(red, A), 0);
  executor.stop();
});

test("Worker выполняет get, read, set, pulse и clear сети", async () => {
  const engineHref = new URL("../../../src/index.js", import.meta.url).href;
  const source = `export class Feed extends EventCombinator {
  before() {
    const rows = Network.green_1.read();
    this.state.seen = Network.green_1.get(Signal.Signals.signal_A);
    this.state.names = rows.map((row) => row.signal.name);
    if (this.tick === 1) {
      Network.green_1.set(Signal.Signals.signal_A, 1);
      Network.green_1.pulse(Signal.Signals.signal_B, 4, 1);
    }
    if (this.tick === 2) Network.green_1.clear();
  }
}
`;
  const circuit = new Circuit();
  const green = circuit.network("green_1");
  circuit.add(new Constant({
    enabled: true,
    green_output: green,
    signals: [{ signal: A, constant: 3 }],
  }));
  const event = circuit.add(new EventCombinator({}));
  circuit.setEventNetworks(event, [{ name: "green_1", network: green }]);
  const compiled = compileBoundSources([{ id: circuit.deviceId(event), source }], engineHref);
  assert.equal(compiled.ok, true);
  const { worker } = linkedWorker();
  const executor = await createWorkerExecutor(worker, {
    scriptUrl: `data:text/javascript,${encodeURIComponent(compiled.moduleSource)}`,
    timeoutMs: 1000,
  });
  const simulation = await circuit.createSimulation({ executor });
  await simulation.step();
  assert.equal(simulation.device(event).state.seen, 3);
  assert.deepEqual(simulation.device(event).state.names, ["signal-A"]);
  assert.equal(simulation.read(green, A), 3);
  assert.equal(simulation.read(green, B), 0);
  await simulation.step();
  assert.equal(simulation.device(event).state.seen, 4);
  assert.equal(simulation.read(green, A), 4);
  assert.equal(simulation.read(green, B), 4);
  await simulation.step();
  assert.equal(simulation.device(event).state.seen, 3);
  assert.equal(simulation.read(green, A), 3);
  assert.equal(simulation.read(green, B), 0);
  executor.stop();
});
