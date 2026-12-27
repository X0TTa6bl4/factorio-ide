import { Engine } from "../engine/index.js";

const unavailable = "event-isolation-unavailable";
const forbidden = "forbidden-operation";
const fault = (code) => ({ ok: false, error: { code, retryable: false } });
const uuid = (value) => typeof value === "string" && /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
const natural = (value) => Number.isSafeInteger(value) && value >= 0;
const labels = ["projectId", "sessionId", "projectRevision", "analysisId", "schemeId"];
const limits = ["constructorBudget", "stepBudget", "timeoutMs"];
const header = ["projectId", "sessionId", "epoch", "requestId", "operationId",
  "op", "seq", "generation", "lane", "protocol", "payload"];

function fields(data, keys) {
  return data !== null && typeof data === "object" && Object.getPrototypeOf(data) === Object.prototype &&
    Reflect.ownKeys(data).length === keys.length && keys.every((key) => Object.hasOwn(data, key));
}

// Только первое сообщение родителя на собственном канале DedicatedWorker.
// Посредник уже проверил инициатора, окно, origin и единственный порт.
// Ничего из prepare не может изменить эту привязку или профиль.
function authorize(data) {
  if (!fields(data, ["kind", "epoch", ...labels, "isolation", "trusted", "source", "executionProfile"])) {
    return false;
  }
  const { isolation, trusted, executionProfile } = data;
  if (!fields(isolation, ["appOrigin", "mediatorOrigin", "attempt"]) ||
      !fields(executionProfile, limits) || !fields(trusted, [...labels, "program"])) return false;
  const { appOrigin, mediatorOrigin, attempt } = isolation;
  return self.isSecureContext && !self.crossOriginIsolated &&
    self.location.href === import.meta.url && self.origin === self.location.origin &&
    mediatorOrigin === self.origin && data.source === mediatorOrigin &&
    typeof appOrigin === "string" && appOrigin !== mediatorOrigin && URL.canParse(appOrigin) &&
    new URL(appOrigin).origin === appOrigin && /^https?:\/\//.test(appOrigin) &&
    uuid(attempt) && uuid(data.epoch) && uuid(data.projectId) && uuid(data.sessionId) &&
    uuid(data.analysisId) && uuid(data.schemeId) && natural(data.projectRevision) &&
    labels.every((name) => data[name] === trusted[name]) &&
    limits.every((key) => natural(executionProfile[key]) && executionProfile[key] > 0);
}

async function loadGuest(bytes) {
  const blob = new Blob([bytes], { type: "text/javascript" });
  const url = URL.createObjectURL(blob);
  try {
    return await import(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Позиции нативного кадра считаются от начала объединённого модуля.
// За границу гостя уходит только Source из подтверждённой карты.
function diagnosticMap(modules) {
  return (error, sectionId) => {
    const frame = error instanceof Error && typeof error.stack === "string" &&
      error.stack.match(/blob:[^\s)]+:(\d+):(\d+)/);
    if (frame) {
      let line = Number(frame[1]) - 1;
      for (const module of modules) {
        const lines = module.code.split(/\r\n|[\r\n\u2028\u2029]/);
        if (line >= lines.length) {
          line -= lines.length;
          continue;
        }
        let offset = Number(frame[2]) - 1;
        const breaks = module.code.matchAll(/\r\n|[\r\n\u2028\u2029]/g);
        for (let i = 0; i < line; i++) offset += lines[i].length + breaks.next().value[0].length;
        const row = module.map.find(({ generated }) => generated.from <= offset && offset < generated.to);
        if (row) return row.original;
        break;
      }
    }
    const rows = modules.find((module) => module.sectionId === sectionId)?.map;
    if (rows?.length === 1) return rows[0].original;
  };
}

function validTurn(turn) {
  return fields(turn, ["runId", "commandId", "stepId", "tick"]) &&
    uuid(turn.runId) && uuid(turn.commandId) && uuid(turn.stepId) && natural(turn.tick);
}

function connect(binding) {
  const { projectId, sessionId, epoch } = binding;
  const authorized = authorize(binding);
  let runtime;
  let runId;
  let closed = false;
  let busy = false;
  let sequence = 0;

  function end(result) {
    closed = true;
    binding = undefined;
    runtime = undefined;
    return result;
  }

  async function prepare(payload) {
    if (runtime) return fault("invalid-input");
    if (!authorized) return end(fault(unavailable));
    if (!fields(payload, ["runId", "program", "seed"]) || !uuid(payload.runId) ||
        typeof payload.seed !== "string" || !payload.seed) return end(fault("invalid-input"));

    const { program } = binding.trusted;
    const opened = Engine.createEventRuntime(program, payload.program,
      binding.executionProfile, diagnosticMap(program.modules));
    if (!opened.ok) return end(opened);
    const source = program.modules.map((fragment) => fragment.code).join("\n");
    const bytes = new TextEncoder().encode(source);
    // Обратное строгое декодирование сверяет фактический буфер загрузчика
    // с исходным эталоном, в том числе BOM и границы фрагментов.
    try {
      if (new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes) !== source) {
        return end(fault(forbidden));
      }
    } catch {
      return end(fault(forbidden));
    }

    let module;
    try {
      module = await loadGuest(bytes);
    } catch {
      return end(fault(unavailable));
    }
    if (Object.getOwnPropertyNames(module).length !== 1 || !Object.hasOwn(module, "events")) {
      return end(fault(forbidden));
    }
    const result = opened.value.prepare(module.events, payload.runId, payload.seed);
    if (!result.ok) return end(result);
    runId = payload.runId;
    runtime = opened.value;
    binding = undefined;
    return result;
  }

  function handle(op, payload) {
    if (closed) return fault("stale");
    if (op === "prepare") return prepare(payload);
    if (!runtime) return fault("stale");
    if (op === "close" && fields(payload, ["runId"])) {
      if (payload.runId !== runId) return fault("stale");
      return end({ ok: true, value: null });
    }
    if (!validTurn(payload?.turn)) return fault("invalid-input");
    if (payload.turn.runId !== runId) return fault("stale");
    if (op === "evaluate" && fields(payload, ["turn", "inputs"]) &&
        fields(payload.inputs, ["base", "networks", "inbox"]) && natural(payload.inputs.base)) {
      return runtime.evaluate(payload.turn, payload.inputs);
    }
    if (op === "commit" && fields(payload, ["turn", "newVersion"]) && natural(payload.newVersion)) {
      return runtime.commit(payload.turn, payload.newVersion);
    }
    if (op === "discard" && fields(payload, ["turn"])) return runtime.discard(payload.turn);
    return fault("invalid-input");
  }

  // Повтор запроса и выдачу сохранённого решения обрабатывает Workers у
  // посредника. Сюда каждая операция поступает ровно один раз по порядку.
  return async (packet) => {
    if (!fields(packet, header) || !uuid(packet.requestId) || !uuid(packet.operationId) ||
        packet.protocol !== 1 || packet.lane !== "event" || packet.generation !== 0 ||
        packet.projectId !== projectId || packet.sessionId !== sessionId || packet.epoch !== epoch ||
        packet.seq !== sequence + 1 || busy) return;
    busy = true;
    sequence = packet.seq;
    let result;
    try {
      result = await handle(packet.op, packet.payload);
    } catch {
      result = end(fault(unavailable));
    } finally {
      busy = false;
    }
    self.postMessage({ requestId: packet.requestId, result });
  };
}

if (typeof DedicatedWorkerGlobalScope !== "undefined" && self instanceof DedicatedWorkerGlobalScope &&
    self.location.href === import.meta.url) {
  let receive;
  self.addEventListener("message", (event) => {
    if (!event.isTrusted || event.ports.length) return;
    if (!receive && event.data?.kind === "connect") receive = connect(event.data);
    else receive?.(event.data);
  });
  self.postMessage({ kind: "ready", url: self.location.href, isolated: self.crossOriginIsolated });
}
