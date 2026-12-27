import { createChannel } from "../workers/index.js";

const fault = (code) => ({ ok: false, error: { code, retryable: code === "busy" } });
const uuid = (v) => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const natural = (v) => Number.isSafeInteger(v) && v >= 0;
const id = (v) => typeof v === "string" && v.length > 0;
const turnKeys = ["runId", "commandId", "stepId", "tick"];
const limits = ["constructorBudget", "stepBudget", "timeoutMs"];
const decisions = new Set(["commit", "discard", "restore"]);
const lostCodes = new Set(["timeout", "worker-lost", "outcome-unknown"]);
const forbidden = new Set(["token", "project", "drive", "port", "executionProfile"]);
const claimed = new WeakSet();

function fields(value, keys) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Reflect.ownKeys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

// До вызова фабрики доверенная сторона проверяет origin и окно отправителя при connect.
// Подтверждение остаётся локальным и включает именно конец порта SimulationWorker.
function confirmed(scope, channel) {
  if (typeof DedicatedWorkerGlobalScope === "undefined" || !(self instanceof DedicatedWorkerGlobalScope) ||
      !channel || !fields(scope, ["projectId", "sessionId"]) ||
      !uuid(scope.projectId) || !uuid(scope.sessionId)) return false;
  const { port, confirmation, attempt, epoch, appOrigin, mediatorOrigin, signal, failure } = channel;
  return port instanceof MessagePort && !claimed.has(port) &&
    appOrigin === self.location.origin && typeof mediatorOrigin === "string" &&
    URL.canParse(mediatorOrigin) && new URL(mediatorOrigin).origin === mediatorOrigin &&
    mediatorOrigin !== appOrigin && uuid(epoch) && uuid(attempt) &&
    confirmation?.port === port && confirmation.attempt === attempt && confirmation.epoch === epoch &&
    confirmation.projectId === scope.projectId && confirmation.sessionId === scope.sessionId &&
    signal instanceof AbortSignal && !signal.aborted && failure instanceof AbortSignal && !failure.aborted &&
    typeof channel.onLost === "function" && typeof channel.revoke === "function";
}

function programInput({ program, seed }) {
  return id(seed) && fields(program, ["version", "modules", "entries"]) &&
    program.version === 1 && Array.isArray(program.modules) && Array.isArray(program.entries);
}

function validTurn(turn) {
  return fields(turn, turnKeys) && uuid(turn.runId) && uuid(turn.commandId) &&
    uuid(turn.stepId) && natural(turn.tick);
}

function sameTurn(a, b) {
  return a && b && turnKeys.every((key) => a[key] === b[key]);
}

// Workers проверяет обычные записи и массивы, включая запрет портов и общей памяти.
// Дополнительное ограничение действует также внутри вложенных данных.
function permitted(value) {
  return !value || typeof value !== "object" ||
    Object.keys(value).every((key) => !forbidden.has(key) && permitted(value[key]));
}

const operations = Object.fromEntries(["prepare", "evaluate", "commit", "discard", "restore", "close"]
  .map((op) => [op, { type: "change", validate: permitted }]));

function validInput(op, input) {
  if (op === "evaluate") {
    const { turn, inputs } = input;
    return validTurn(turn) && fields(inputs, ["base", "networks", "inbox"]) &&
      natural(inputs.base) && Array.isArray(inputs.networks) && Array.isArray(inputs.inbox);
  }
  if (op === "commit") return validTurn(input.turn) && natural(input.newVersion);
  if (op === "discard") return validTurn(input.turn);
  if (!uuid(input.runId)) return false;
  if (op === "prepare") return programInput(input);
  if (op === "restore") {
    return natural(input.version) && Array.isArray(input.states) && Array.isArray(input.inbox) &&
      (!Object.hasOwn(input, "init") || fields(input.init, ["program", "seed"]) && programInput(input.init));
  }
  return op === "close";
}

function validSuccess(op, value, turn) {
  if (op === "prepare") return Array.isArray(value);
  if (op === "evaluate") {
    return fields(value, [...turnKeys, "changes"]) && sameTurn(turn, value) && Array.isArray(value.changes);
  }
  return value === null;
}

// Профиль допускает pos до MAX_SAFE_INTEGER, браузерный таймер — только int32.
function deadline(timeoutMs, expire) {
  let timer;
  function arm(remaining) {
    const delay = Math.min(remaining, 0x7fffffff);
    timer = setTimeout(remaining === delay ? expire : () => arm(remaining - delay), delay);
  }
  arm(timeoutMs);
  return () => clearTimeout(timer);
}

export function createEventPort(options) {
  const { scope, channel, executionProfile } = options ?? {};
  if (!confirmed(scope, channel)) return fault("event-isolation-unavailable");
  if (!fields(executionProfile, limits) ||
      !limits.every((key) => natural(executionProfile[key]) && executionProfile[key] > 0)) {
    return fault("invalid-input");
  }
  const { timeoutMs } = executionProfile;
  const { port, epoch, signal, failure, onLost, revoke } = channel;
  const address = { projectId: scope.projectId, sessionId: scope.sessionId, epoch, protocol: 1, lane: "event" };
  claimed.add(port);

  let runId;
  let turn;
  let sequence = 0;
  let current;
  let closed;
  let cleanup;

  function stop(code) {
    if (closed) return;
    if (current?.sent && decisions.has(current.op) &&
        (!current.decision || !current.decision.ok && lostCodes.has(current.decision.error.code))) {
      code = "outcome-unknown";
    }
    closed = fault(code);
    current?.cancelTimer?.();
    signal.removeEventListener("abort", release);
    failure.removeEventListener("abort", lost);
    port.removeEventListener("close", lost);
    port.removeEventListener("message", screen);
    transport.close(code);
    // Порт уже закрыт. Ошибка подтверждения отзыва не отменяет принятое решение.
    const revoked = Promise.resolve().then(revoke).catch(() => {});
    // Между запросами ждать некому. Только активному вызову даём на
    // подтверждение отзыва не более половины срока запроса.
    if (current) {
      cleanup = new Promise((resolve) => {
        const cancel = deadline(Math.ceil(timeoutMs / 2), resolve);
        revoked.then(() => {
          cancel();
          resolve();
        });
      });
    }
    if (code !== "stale") onLost(closed.error);
  }
  const release = () => stop("stale");
  const lost = () => stop("worker-lost");

  // Проверка предметного ответа идёт до apply и Ack. При неверном Turn
  // подлинный Reply с тем же Header по-прежнему может завершить запрос.
  function screen(event) {
    const packet = event.data;
    if (packet?.kind !== "reply" || packet.requestId !== current?.requestId) return;
    if (current && packet.result?.ok === true &&
        !validSuccess(current.op, packet.result.value, current.turn)) {
      event.stopImmediatePropagation();
    }
  }

  function apply(result) {
    current.cancelTimer();
    current.decision = result;
    if (current.op === "evaluate") turn = current.turn;
    if (!result.ok) return;
    if (current.op === "prepare" || current.op === "restore") runId = current.runId;
    if (decisions.has(current.op)) turn = undefined;
  }

  // Время считаем от фактической отправки копии, прошедшей проверку Workers.
  // Локальный отказ не занимает номер. Повтор Ack не запускает новый срок.
  const wire = {
    start: () => port.start(),
    close: () => port.close(),
    addEventListener: port.addEventListener.bind(port),
    removeEventListener: port.removeEventListener.bind(port),
    postMessage(packet, transfer) {
      port.postMessage(packet, transfer);
      if (packet.kind !== "request") return;
      sequence = packet.seq;
      current.sent = true;
      current.turn = packet.payload.turn;
      current.cancelTimer = deadline(timeoutMs, () => stop("timeout"));
    },
  };
  port.addEventListener("message", screen);
  port.addEventListener("close", lost);
  const transport = createChannel({ port: wire, scope, epoch, operations, apply, onTransportError: lost });
  signal.addEventListener("abort", release);
  failure.addEventListener("abort", lost);

  async function request(op, payload) {
    if (closed) return closed;
    if (current) return fault("busy");
    if (!validInput(op, payload)) return fault("invalid-input");
    const target = payload.turn?.runId ?? payload.runId;
    if (runId && target !== runId) return fault("stale");
    if (op === "restore" && Object.hasOwn(payload, "init") === Boolean(runId)) return fault("invalid-input");
    if (op === "prepare" && runId) return fault("invalid-input");
    if (!runId && op !== "prepare" && op !== "restore") return fault("stale");
    if (op === "evaluate" && turn) return fault("busy");
    if ((op === "commit" || op === "discard") && !sameTurn(turn, payload.turn)) return fault("stale");

    const requestId = crypto.randomUUID();
    const item = { op, requestId, runId: target };
    current = item;
    try {
      const received = await transport.request({
        ...address, kind: "request", requestId, seq: sequence + 1, generation: 0, op,
        operationId: crypto.randomUUID(), payload,
      });
      // После применения решения потеря транспортного Ack его не отменяет.
      let result = item.decision ?? closed ?? received;
      if (item.sent && !result.ok && lostCodes.has(result.error.code)) {
        stop(result.error.code);
        result = closed;
      }
      if (op === "close" && result.ok) release();
      if (cleanup) await cleanup;
      return result;
    } finally {
      current = undefined;
    }
  }

  return {
    ok: true,
    value: {
      prepare: (runId, program, seed) => request("prepare", { runId, program, seed }),
      evaluate: (turn, inputs) => request("evaluate", { turn, inputs }),
      commit: (turn, newVersion) => request("commit", { turn, newVersion }),
      discard: (turn) => request("discard", { turn }),
      restore: (runId, version, states, inbox, init) => request("restore", {
        runId, version, states, inbox, ...(init === undefined ? {} : { init }),
      }),
      close: (runId) => request("close", { runId }),
    },
  };
}
