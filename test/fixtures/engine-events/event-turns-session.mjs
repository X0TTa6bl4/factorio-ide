import { Catalog } from "../../../src/catalog/index.js";
import { Engine } from "../../../src/engine/index.js";
import { createWorkers } from "../../../src/workers/index.js";
import { check, wait } from "../workers/observe.mjs";
import { packet } from "../workers/simulation-inputs.mjs";
import { connect, host, same, uuid } from "../workers/event-port-stand.mjs";
import { observePort } from "../workers/event-port-port-log.mjs";
import { definitionForScenario, tamperClientCopy } from "./turns-definitions.mjs";
import { programForScenario } from "./turns-programs.mjs";
import { STATION_SEED, K16_EXECUTION_PROFILE } from "./runtime-profile.mjs";
import { resolveTurnsCatalogProfile } from "./turns-catalog-profile.mjs";
import { SIGNAL_A, SIGNAL_C } from "./station.mjs";

function value(result, label = "") {
  check(result?.ok === true, [label, result?.error?.code ?? "fail", result?.error?.path].filter(Boolean).join(" "));
  return result.value;
}

async function loadFacts(profile, prefix) {
  const catalog = value(await Catalog.open(profile, async (path) => {
    const response = await fetch(prefix + "/" + path);
    check(response.ok, "catalog " + path);
    return response.json();
  }), "Catalog.open");
  return value(catalog.getEngineData(), "facts");
}

function withOwnerBoundary(client) {
  const requestStep = client.step.bind(client);
  let version = 0;
  return {
    ...client,
    async step(count = 1) {
      const result = await requestStep(count);
      if (result.ok) version = result.value.version;
      return result;
    },
    async observe(base = version) {
      const cursor = await host("owner-boundary-cursor");
      const published = value(await client.getChanges(base), "запрос принятой границы");
      const boundary = await host("owner-boundary", { boundary: { runId: published.runId, version: published.version, cursor } });
      same([boundary.runId, boundary.version, boundary.tick],
        [published.runId, published.version, published.tick], "снимок владельца относится к принятой границе");
      return boundary;
    },
  };
}

function wrapSimulation(simulation, traffic, meta, close, randomInputs) {
  return withOwnerBoundary({
    step: (count = 1) => simulation.step(count),
    read: (networkId, channel) => simulation.read(networkId, channel),
    getDeviceState: (id) => simulation.getDeviceState(id),
    getContributions: (networkId, channel) => simulation.getContributions(networkId, channel),
    getChanges: (version) => simulation.getChanges(version),
    async traffic() { return traffic(); },
    randomInputs,
    meta,
    close,
  });
}

function eventIds(definition) {
  return definition.devices.filter(({ type }) => type === "event").map(({ id }) => id);
}

function observationIds(definition) {
  return { eventIds: eventIds(definition), networkIds: definition.networks.map(({ id }) => id) };
}

function damageClientDefinition(definition, scenario) {
  if (scenario === "ev01") tamperClientCopy(definition, "ep10-program");
  if (scenario === "ev07" || scenario === "station") tamperClientCopy(definition, "ep10-peer");
}

function checkedEventConnection(result, expected, mediatorOrigin) {
  same(result.value, { fixture: "connect-ack", ...expected }, "подтверждение вложенного EventWorker");
  const metadata = result.eventConnection;
  check(metadata && Object.keys(metadata).length === 3, "метаданные доверенного родителя");
  same(metadata.confirmation, expected, "привязка подтверждения EventPort");
  same(metadata.mediatorOrigin, mediatorOrigin, "origin посредника EventPort");
  same(metadata.executionProfile, K16_EXECUTION_PROFILE, "профиль K16 EventPort");
  return metadata;
}

function controlEventConnection(result, expected, mediatorOrigin) {
  const mutations = [
    ...Object.keys(expected).map((key) => ({
      label: "привязка подтверждения EventPort",
      change: (metadata) => { metadata.confirmation[key] = uuid(); },
    })),
    {
      label: "origin посредника EventPort",
      change: (metadata) => { metadata.mediatorOrigin = self.location.origin; },
    },
    ...Object.keys(K16_EXECUTION_PROFILE).map((key) => ({
      label: "профиль K16 EventPort",
      change: (metadata) => { metadata.executionProfile[key]++; },
    })),
  ];
  for (const { label, change } of mutations) {
    const damaged = structuredClone(result);
    change(damaged.eventConnection);
    let rejection;
    try {
      checkedEventConnection(damaged, expected, mediatorOrigin);
    } catch (error) {
      rejection = error.message;
    }
    check(rejection?.startsWith(label + " — "), "принято повреждение: " + label);
  }
}

async function connectNestedEvent(scope, mediatorOrigin) {
  const attempt = uuid();
  const epoch = uuid();
  const id = uuid();
  const expected = { ...scope, attempt, epoch };
  const { port1: port, port2 } = new MessageChannel();
  const response = Promise.withResolvers();
  let acknowledged = false;
  function receive({ data, ports }) {
    if (data?.id !== id) return;
    for (const returned of ports) returned.close();
    if (ports.length !== 0) response.reject(new Error("доверенный родитель вернул рабочий порт"));
    else if (data.error) response.reject(new Error(data.error));
    else response.resolve(data);
  }
  self.addEventListener("message", receive);
  try {
    self.postMessage({ command: "connect", id, scope, attempt, epoch }, [port2]);
    const result = await wait(response.promise, "подтверждение EventWorker через родителя");
    acknowledged = true;
    const eventConnection = checkedEventConnection(result, expected, mediatorOrigin);
    controlEventConnection(result, expected, mediatorOrigin);
    return {
      ...eventConnection, attempt, epoch, port,
      inspect: (action = "diag") => host("inspect", { attempt, action }),
      async dispose() {
        port.close();
        await host("dispose", { attempt });
      },
    };
  } catch (error) {
    port.close();
    port2.close();
    if (acknowledged) await host("dispose", { attempt });
    throw error;
  } finally {
    self.removeEventListener("message", receive);
  }
}

async function controlFaultsPort(action, { op, id, mode }) {
  const { armDomain, releaseDomain, duplicateWire, markFaultsFence } = await import("./faults-port.mjs");
  if (action === "arm") armDomain(op, id);
  if (action === "release") releaseDomain(id);
  if (action === "duplicate") duplicateWire(op, mode);
  if (action === "telemetry-fence") markFaultsFence(id);
  return null;
}

async function openEventExecutor(setup) {
  const { createEventPort } = await import("../../../src/application/event-port.js");
  const { projectId, sessionId } = setup.labels;
  const scope = { projectId, sessionId };
  const nested = self.location.pathname.endsWith("/src/application/simulation-worker.js");
  const connection = nested ? await connectNestedEvent(scope, setup.mediatorOrigin) : await connect(scope);
  const log = observePort(connection.port);
  const samples = new Map();
  const signal = new AbortController();
  const failure = new AbortController();
  const revoked = Promise.withResolvers();
  revoked.promise.catch(() => {});
  let bound = false;
  function lost({ data }) {
    if (data?.failed === connection.attempt) failure.abort();
  }
  self.addEventListener("message", lost);

  async function close() {
    try {
      if (bound) {
        signal.abort();
        const stopped = await wait(revoked.promise, "отзыв EventWorker");
        check(stopped.verifiedStop && stopped.guestTerminated && !stopped.guestAlive, "EventWorker завершён");
      }
    } finally {
      self.removeEventListener("message", lost);
      await connection.dispose();
      check(log.closed(), "порт закрыт");
    }
  }

  try {
    const state = await connection.inspect();
    same(state.connects, [{
      reason: "connected", sender: setup.appOrigin, sourceParent: true, count: 1,
      attempt: connection.attempt, epoch: connection.epoch,
    }], "авторизованный connect");
    check(!state.isolated && state.guestAlive && state.additionalPorts === 0 &&
      new URL(state.frameUrl).origin === setup.mediatorOrigin &&
      state.guestWorkerUrl === setup.mediatorOrigin + "/src/application/event-worker.js", "граница EventWorker");
    const opened = createEventPort({
      scope,
      executionProfile: nested ? connection.executionProfile : K16_EXECUTION_PROFILE,
      channel: {
        port: connection.port,
        epoch: connection.epoch,
        attempt: connection.attempt,
        confirmation: { ...connection.confirmation, port: connection.port },
        appOrigin: setup.appOrigin,
        mediatorOrigin: nested ? connection.mediatorOrigin : setup.mediatorOrigin,
        signal: signal.signal,
        failure: failure.signal,
        onLost: () => {},
        async revoke() {
          try {
            revoked.resolve(await connection.inspect("revoke"));
          } catch (error) {
            revoked.reject(error);
          }
        },
      },
    });
    const api = value(opened, "createEventPort");
    const executor = setup.observed ? Object.fromEntries(Object.entries(api).map(([op, call]) => {
      if (op === "close") return [op, call];
      return [op, async (...args) => {
        const index = log.requests.length;
        const result = await call(...args);
        const packet = log.requests[index];
        check(packet?.op === op && log.requests.length === index + 1, "один запрос " + op);
        const evidence = await host("sample", { attempt: connection.attempt, requestId: packet.requestId });
        samples.set(packet.requestId, evidence.calls);
        return result;
      }];
    })) : api;
    bound = true;
    function traffic() {
      return log.requests.map((packet) => {
        const identity = ["projectId", "sessionId", "protocol", "epoch", "lane", "generation", "seq", "requestId", "op"];
        const correlated = (reply) => identity.every((key) => reply[key] === packet[key]);
        const reply = log.replies.find(correlated);
        const ack = log.acks.find(correlated);
        check(reply && ack, "не подтверждён обмен " + packet.op + " " + packet.requestId);
        const { payload, op } = packet;
        const args = op === "prepare" ? [payload.runId, null, payload.seed]
          : op === "evaluate" ? [payload.turn, payload.inputs]
          : op === "commit" ? [payload.turn, payload.newVersion]
          : op === "discard" ? [payload.turn]
          : op === "restore" ? [payload.runId, payload.version, null, payload.inbox]
          : [payload.runId];
        const calls = samples.get(packet.requestId);
        return { op, args, accepted: reply.result.ok, ...(calls && { calls }) };
      });
    }
    const randomInputs = () => host("random-inputs", { attempt: connection.attempt });
    return { executor, traffic, close, randomInputs, attempt: connection.attempt, epoch: connection.epoch };
  } catch (error) {
    await close();
    throw error;
  }
}

export function createFaultsPeerControl(setup) {
  let peer;
  let runId;
  return async (action) => {
    if (action === "open-peer") {
      check(!peer, "EF один отдельный канал");
      peer = await openEventExecutor(setup);
      runId = uuid();
      const program = programForScenario(setup.scenario, setup.variant);
      try {
        const initialized = value(await peer.executor.prepare(runId, program, STATION_SEED), "EF prepare отдельного канала");
        same(initialized.map(({ deviceId }) => deviceId), ["Sender", "Receiver", "Guard"], "отдельный EventWorker готов");
        return { attempt: peer.attempt, epoch: peer.epoch };
      } catch (error) {
        await peer.close();
        peer = undefined;
        throw error;
      }
    }
    check(action === "close-peer" && peer, "EF закрытие открытого отдельного канала");
    try {
      value(await peer.executor.close(runId), "EF решение close отдельного канала");
    } finally {
      await peer.close();
      peer = undefined;
    }
    return null;
  };
}

async function openDirect(setup) {
  const facts = await loadFacts(resolveTurnsCatalogProfile(setup), setup.prefix ?? "");
  const definition = definitionForScenario({ scenario: setup.scenario, variant: setup.variant, facts });
  const circuit = value(Engine.createCircuit(definition, facts), "createCircuit");
  const hasEvents = definition.devices.some((device) => device.type === "event");
  if (!hasEvents) {
    const simulation = value(await circuit.createSimulation(), "createSimulation");
    return wrapSimulation(simulation, () => [], { route: "direct" }, async () => {});
  }
  damageClientDefinition(definition, setup.scenario);
  const connection = await openEventExecutor(setup);
  try {
    const created = await circuit.createSimulation({ executor: connection.executor, historyLimit: 100 });
    if (!created.ok) {
      const { code, path } = created.error;
      if (code === "unsupported-case" && path === "/executor") {
        throw new Error("PRODUCT_RED: direct createSimulation /executor unsupported-case");
      }
      value(created, "createSimulation");
    }
    const client = wrapSimulation(created.value, connection.traffic, { route: "direct", ...observationIds(definition) }, connection.close,
      connection.randomInputs);
    if (setup.scenario === "guard") {
      const peer = createFaultsPeerControl(setup);
      client.control = (action, args) => action.endsWith("-peer") ? peer(action) : controlFaultsPort(action, args);
      client.attempt = () => connection.attempt;
    }
    return client;
  } catch (error) {
    await connection.close();
    throw error;
  }
}

function createSimulationWorker(setup, url) {
  const worker = new Worker(url, { type: "module" });
  const relay = uuid();
  const attempts = new Set();
  const scope = { projectId: setup.labels.projectId, sessionId: setup.labels.sessionId };
  const allowed = new Set(["connect", "inspect", "dispose", "sample", "random-inputs", "owner-event-port"]);

  if (setup.scenario === "guard") {
    allowed.add("ef-domain");
    allowed.add("ef-replay");
  }

  async function forward({ data, ports }) {
    if (!data?.command) return;
    const { id, command, attempt, ...fields } = data;
    try {
      check(allowed.has(command), "неизвестный запрос наблюдения от SimulationWorker");
      if (command === "connect" || command === "owner-event-port") same(fields.scope, scope, "scope гостя");
      if (command === "connect") {
        check(ports.length === 1 && !attempts.has(attempt), "новая попытка на одном порту");
        attempts.add(attempt);
      } else {
        check(ports.length === 0 && (command === "owner-event-port" || attempts.has(attempt)),
          "попытка SimulationWorker");
      }
      const value = await host(command, { ...fields, attempt, relay }, ports);
      if (command === "connect") {
        // Окно уже проверило origin, source и поля ACK от кадра посредника.
        same(value, { fixture: "connect-ack", ...scope, attempt, epoch: fields.epoch }, "ACK доверенного кадра");
        const { projectId, sessionId, epoch, attempt: confirmedAttempt } = value;
        const eventConnection = {
          confirmation: { projectId, sessionId, epoch, attempt: confirmedAttempt },
          mediatorOrigin: setup.mediatorOrigin,
          executionProfile: K16_EXECUTION_PROFILE,
        };
        worker.postMessage({ id, value, eventConnection });
      } else {
        worker.postMessage({ id, value });
      }
      if (command === "dispose") attempts.delete(attempt);
    } catch (error) {
      for (const port of ports) port.close();
      worker.postMessage({ id, error: error.stack ?? String(error) });
    }
  }

  function notifyFailure({ data }) {
    if (data?.relay === relay && attempts.has(data.failed)) worker.postMessage({ failed: data.failed });
  }

  worker.addEventListener("message", forward);
  self.addEventListener("message", notifyFailure);
  return {
    worker,
    control(action, parameters) {
      const { id = uuid() } = parameters;
      const response = Promise.withResolvers();
      function receive({ data }) {
        if (data?.fixture !== "ef-port-ack" || data.id !== id || data.action !== action) return;
        if (data.error) response.reject(new Error(data.error));
        else response.resolve(data.value ?? null);
      }
      worker.addEventListener("message", receive);
      const fixture = action.endsWith("-peer") ? "ef-peer-control" : "ef-port-control";
      worker.postMessage({ fixture, ...parameters, action, id });
      return wait(response.promise, "EF " + action).finally(() => worker.removeEventListener("message", receive));
    },
    attempt: () => [...attempts].at(-1),
    closeRelay() {
      worker.removeEventListener("message", forward);
      self.removeEventListener("message", notifyFailure);
    },
  };
}

async function openWorker(setup) {
  const facts = await loadFacts(resolveTurnsCatalogProfile(setup), setup.prefix ?? "");
  const definition = definitionForScenario({ scenario: setup.scenario, variant: setup.variant, facts });
  const scope = eventIds(definition).length
    ? { projectId: setup.labels.projectId, sessionId: setup.labels.sessionId }
    : { projectId: uuid(), sessionId: uuid() };
  const prefix = setup.prefix ?? "";
  const log = [];
  let simulationOwner;
  let lastStep;
  let generation = 0;
  const faults = [];
  const guarded = setup.scenario === "guard";
  const nativeSend = MessagePort.prototype.postMessage;
  if (guarded) {
    MessagePort.prototype.postMessage = function (packet, ...other) {
      if (packet?.kind === "request" && packet.op === "step") lastStep = { port: this, packet };
      return nativeSend.call(this, packet, ...other);
    };
  }
  const changeOps = ["createSimulation", "step", "reset", "load"];
  const failure = Promise.withResolvers();
  failure.promise.catch(() => {});
  const transition = (work, label) => wait(Promise.race([work, failure.promise]), label);
  async function release() {
    try {
      value(await wait(manager.release(scope), "release"), "release");
    } finally {
      simulationOwner?.closeRelay();
      if (guarded) MessagePort.prototype.postMessage = nativeSend;
    }
  }
  const manager = createWorkers({
    start({ role, epoch, mode }) {
      check(mode === setup.mode, "режим");
      const path = role === "Simulation"
        ? "../../../src/application/simulation-worker.js"
        : "./event-turns-analysis-role.mjs";
      const url = new URL(path, import.meta.url);
      check(url.origin === setup.appOrigin && url.pathname.startsWith(prefix + "/"), "URL " + role);
      if (role === "Simulation") simulationOwner = createSimulationWorker(setup, url);
      const worker = role === "Simulation" ? simulationOwner.worker : new Worker(url, { type: "module" });
      worker.addEventListener("error", (event) => {
        if (guarded && role === "Simulation" && event.message.includes("EF SimulationWorker crash")) {
          event.preventDefault();
          return;
        }
        const detail = [event.message, event.filename, event.lineno].filter(Boolean).join(" ");
        failure.reject(new Error(role + " " + url.href + " — " + (detail || "ошибка загрузки Worker")));
      });
      worker.addEventListener("messageerror", () => {
        failure.reject(new Error(role + " messageerror " + url.href));
      });
      log.push({ role, epoch });
      return worker;
    },
    onFault(fault) { faults.push(fault); },
  });
  let analysisId = uuid();
  const projectRevision = 7;
  let simulationFacade;
  async function bootstrap({ load, create }) {
    for (const role of ["Analysis", "Simulation"]) {
      const acquired = value(await transition(manager.acquire(role, scope), "acquire " + role), "acquire " + role);
      const { epoch } = log.findLast((item) => item.role === role);
      same(acquired, { role, epoch, mode: setup.mode }, "запуск " + role);
    }
    const peer = { from: "Analysis", to: "Simulation", scope };
    const { port1, port2 } = new MessageChannel();
    try {
      value(await transition(manager.connect("Simulation", peer, port2), "connect Simulation"), "connect Simulation");
      value(await transition(manager.connect("Analysis", peer, port1), "connect Analysis"), "connect Analysis");
    } catch (error) {
      port1.close();
      port2.close();
      throw error;
    }

    async function bindClient(role, names) {
      const operations = Object.fromEntries(names.map((op) => [op, {
        type: changeOps.includes(op) ? "change" : "read",
        validate: () => true,
      }]));
      const observed = new Map();
      const channel = value(await transition(manager.client(role, {
        scope, operations,
        apply(result, header) {
          check(!observed.has(header.requestId), "повторное применение " + role + "/" + header.op);
          observed.set(header.requestId, { result, header });
        },
      }), "client " + role), "client " + role);
      const { epoch } = log.findLast((item) => item.role === role);
      const sequences = new Map();
      const call = async (op, data, lane = op, wireGeneration = role === "Simulation" ? generation : 0) => {
        const seq = (sequences.get(lane) ?? 0) + 1;
        sequences.set(lane, seq);
        const req = packet(scope, epoch, op, data, changeOps.includes(op), lane, seq, wireGeneration);
        const result = await transition(channel.request(req), role + "/" + op);
        const applied = observed.get(req.requestId);
        if (guarded && !applied && !result.ok) return result;
        check(applied, "нет подтверждения применения " + role + "/" + op);
        for (const key of ["projectId", "sessionId", "protocol", "epoch", "requestId", "op", "seq", "generation", "lane"]) {
          same(applied.header[key], req[key], "ответ " + role + "/" + op + " " + key);
        }
        same(applied.result, result, "применённый ответ " + role + "/" + op);
        observed.delete(req.requestId);
        return result;
      };
      return { ...channel, call };
    }

    const analysisClient = await bindClient("Analysis", ["publish"]);
    simulationFacade = await bindClient("Simulation", [
      "createSimulation", "step", "reset", "read", "getChanges", "getDeviceState", "getContributions",
    ]);
    if (!load) return { analysisClient };
    return finishBootstrap(analysisClient, create);
  }
  async function finishBootstrap(analysisClient, create) {
    const receipt = value(await analysisClient.call("publish", {
      analysisId, projectRevision, definition,
    }), "publish");
    same(receipt, { ...scope, analysisId, projectRevision, schemeId: definition.schemeId }, "маркеры load");
    check(typeof simulationFacade.acceptAnalysis === "function", "acceptAnalysis");
    same(value(simulationFacade.acceptAnalysis(receipt), "acceptAnalysis"), null, "готовность Analysis");
    damageClientDefinition(definition, setup.scenario);
    if (!create) return;
    const created = await simulationFacade.call("createSimulation", { analysisId });
    if (!created.ok && created.error.code === "not-ready" &&
        definition.devices.some((device) => device.type === "event")) {
      throw new Error("PRODUCT_RED: SimulationWorker createSimulation not-ready после load и acceptAnalysis");
    }
    value(created, "SimulationWorker createSimulation");
    same(created.value, null, "createSimulation");
  }
  try {
    await bootstrap({ load: true, create: true });
  } catch (error) {
    await release();
    throw error;
  }
  return withOwnerBoundary({
    step(count = 1) { return simulationFacade.call("step", { analysisId, count }); },
    read(networkId, channel) { return simulationFacade.call("read", { analysisId, networkId, channel }); },
    getDeviceState(id) { return simulationFacade.call("getDeviceState", { analysisId, id }); },
    getContributions(networkId, channel) {
      return simulationFacade.call("getContributions", { analysisId, networkId, channel });
    },
    getChanges(base) { return simulationFacade.call("getChanges", { analysisId, base }); },
    async traffic() { return host("owner-event-port", { scope }); },
    async randomInputs() {
      const rows = await host("owner-event-port", { scope });
      return host("random-inputs", { attempt: rows[0].attempt });
    },
    ...(guarded && {
      attempt: () => simulationOwner.attempt(),
      async control(action, args) {
        if (["arm", "release", "duplicate", "open-peer", "close-peer", "telemetry-fence"].includes(action)) {
          return simulationOwner.control(action, action === "open-peer" ? { ...args, setup } : args);
        }
        if (action === "cancel") {
          check(lastStep?.packet.payload.count === 2, "EF Cancel относится к пакету текущего шага");
          const { port, packet: request } = lastStep;
          const { kind, payload, operationId, ...header } = request;
          nativeSend.call(port, { ...header, kind: "cancel" });
          return header;
        }
        if (action === "crash") {
          simulationOwner.worker.postMessage({ fixture: "ef-simulation-crash" });
          return null;
        }
        if (action === "role-state") {
          return { epoch: log.findLast(({ role }) => role === "Simulation").epoch, analysisId, scope,
            fault: faults.at(-1) };
        }
        if (action === "reset") {
          const reset = value(await simulationFacade.call("reset", { analysisId }), "EF reset");
          generation++;
          value(await simulationFacade.call("createSimulation", { analysisId }), "EF новый прогон");
          return reset;
        }
        if (action === "stale-generation-step") {
          const result = await simulationFacade.call("step", { analysisId, count: 1 }, "step", args.generation);
          return { result, requestId: lastStep.packet.requestId };
        }
        if (action === "recover-role") {
          const epoch = log.findLast(({ role }) => role === "Simulation").epoch;
          const lost = { scope, epoch, analysisId };
          const blocked = [];
          for (const wrong of [
            { ...lost, analysisId: null },
            { ...lost, analysisId: uuid() },
            { ...lost, epoch: uuid() },
          ]) {
            blocked.push({ reset: manager.resetSimulation(wrong), acquire: await manager.acquire("Simulation", scope) });
          }
          const reset = manager.resetSimulation(lost);
          const repeated = manager.resetSimulation(lost);
          value(reset, "EF resetSimulation");
          simulationOwner.closeRelay();
          generation = 0;
          analysisId = uuid();
          // Новые порты Analysis и Simulation имеют собственную последовательность.
          const { analysisClient } = await bootstrap({ load: false, create: false });
          const beforeLoad = await simulationFacade.call("step", { analysisId, count: 1 });
          await finishBootstrap(analysisClient, true);
          return { blocked, reset, repeated, beforeLoad };
        }
        throw new Error("EF неизвестное управление " + action);
      },
    }),
    meta: { route: "worker", analysisId, scope, ...observationIds(definition) },
    close: release,
  });
}

export async function openTurnsClient(setup) {
  if (setup.route === "worker") return openWorker(setup);
  return openDirect(setup);
}

async function runE02(client) {
  try {
    const before = value(await client.getChanges(0), "E02 getChanges на границе 0");
    same([before.base, before.version, before.tick], [0, 0, 0], "E02 начальная граница");
    check(typeof before.runId === "string" && before.runId.length, "E02 идентичность прогона");
    const first = value(await client.step(1), "E02 step");
    const after = value(await client.getChanges(0), "E02 getChanges на границе 1");
    same([first.runId, first.completed, first.tick, first.version, first.stop],
      [before.runId, 1, 1, 1, "done"], "E02 решение step");
    same([after.runId, after.base, after.version, after.tick], [before.runId, 0, 1, 1], "E02 принятая граница");
    const a = value(await client.read("n1", SIGNAL_A), "E02 A");
    const b = { type: "virtual", name: "signal-B", quality: "normal" };
    const bVal = value(await client.read("n2", b), "E02 B");
    const cVal = value(await client.read("n3", SIGNAL_C), "E02 C");
    return [first.tick, a, bVal, cVal];
  } finally {
    await client.close();
  }
}

export async function runE02Check(setup) {
  return runE02(await openDirect({ ...setup, scenario: "e02", variant: "default" }));
}

export async function runE02Worker(setup) {
  return runE02(await openWorker({ ...setup, scenario: "e02", variant: "default" }));
}

async function runNestedRandomPortControl(setup) {
  const url = new URL("../../../src/application/simulation-worker.js", import.meta.url);
  check(url.origin === setup.appOrigin && url.pathname.startsWith(setup.prefix + "/"), "URL родительского контроля");
  const { worker, closeRelay } = createSimulationWorker(setup, url);
  const response = Promise.withResolvers();
  const id = uuid();
  worker.addEventListener("error", (event) => response.reject(new Error(event.message || url.href)));
  worker.addEventListener("messageerror", () => response.reject(new Error("messageerror " + url.href)));
  worker.addEventListener("message", ({ data }) => {
    if (data?.fixture !== "turns-random-port-result" || data.id !== id) return;
    if (data.error) response.reject(new Error(data.error));
    else response.resolve(data.result);
  });
  try {
    worker.postMessage({ fixture: "turns-random-port-control", setup, id });
    return await wait(response.promise, "фиксированный seed внутри SimulationWorker");
  } finally {
    closeRelay();
    worker.terminate();
  }
}

export async function runRandomPortControl(setup) {
  if (setup.nestedControl) return runNestedRandomPortControl(setup);
  const port = await openEventExecutor(setup);
  const program = programForScenario("ev14", setup.variant);
  const runId = uuid();
  const commandId = uuid();
  const turn = (tick) => ({ runId, commandId, stepId: uuid(), tick });
  const request = (work, label) => wait(work, "EventPort " + label);
  try {
    const initialized = value(await request(port.executor.prepare(runId, program, STATION_SEED), "prepare"), "prepare");
    const first = turn(0);
    const evaluated = value(await request(port.executor.evaluate(first, { base: 0, networks: [], inbox: [] }),
      "evaluate"), "evaluate");
    value(await request(port.executor.commit(first, 1), "commit"), "commit");
    const second = turn(1);
    const next = value(await request(port.executor.evaluate(second, { base: 1, networks: [], inbox: [] }),
      "evaluate"), "evaluate");
    value(await request(port.executor.discard(second), "discard"), "discard");
    const traffic = port.traffic();
    same(traffic.map(({ op, accepted }) => [op, accepted]),
      ["prepare", "evaluate", "commit", "evaluate", "discard"].map((op) => [op, true]), "обмен EV-14");
    const { projectId, sessionId } = setup.labels;
    const ownerPort = await host("owner-event-port", { scope: { projectId, sessionId }, expectedCount: traffic.length });
    const transport = ({ op, args, accepted }) => ({ op, args, accepted });
    same(ownerPort.map(transport), traffic.map(transport), "запись владельца и журнал настоящего порта");
    if (self.location.pathname.endsWith("/src/application/simulation-worker.js")) {
      same(ownerPort.map(({ calls }) => calls), [
        initialized.map(({ deviceId }) => "init_" + deviceId),
        initialized.map(({ deviceId }) => "main_" + deviceId),
        [],
        initialized.map(({ deviceId }) => "main_" + deviceId),
        [],
      ], "тела гостя по requestId из вложенного SimulationWorker");
    }
    const randomInputs = await port.randomInputs();
    value(await request(port.executor.close(runId), "close"), "close");
    const values = (states) => Object.fromEntries(states.map(({ deviceId, fields }) => [deviceId, fields.buf]));
    return {
      seed: traffic[0].args[2],
      randomInputs,
      order: initialized.map(({ deviceId }) => deviceId),
      constructor: values(initialized),
      first: values(evaluated.changes.map(({ state }) => state)),
      second: values(next.changes.map(({ state }) => state)),
    };
  } finally {
    await port.close();
  }
}
