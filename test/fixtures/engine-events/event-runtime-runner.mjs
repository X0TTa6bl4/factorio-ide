import { check, wait } from "../workers/observe.mjs";
import { openRuntimeFrame } from "./event-runtime-establish.mjs";

function publicEvidence(value) {
  if (value === null || typeof value !== "object") return true;
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return false;
  return Object.entries(value).every(([key, child]) =>
    !["program", "modules", "entries", "facts", "definition", "payload", "token", "drive"].includes(key)
      && publicEvidence(child));
}

export async function run(setup) {
  const { mediatorOrigin, mode } = setup;
  const client = new Worker("./event-runtime-client.mjs", { type: "module" });
  const frames = new Map();
  const cell = mode === "atomic" ? new Int32Array(new SharedArrayBuffer(4)) : null;
  const { promise, resolve, reject } = Promise.withResolvers();
  async function handle(data, ports) {
    const { command, attempt, action, fields } = data;
    if (command === "connect") {
      const frame = await openRuntimeFrame(mediatorOrigin, attempt, () =>
        client.postMessage({ failed: attempt }));
      frames.set(attempt, frame);
      await wait(window.beginGuest(attempt, data.epoch), "готовность наблюдения");
      return frame.connect(data, ports);
    }
    if (command === "sample") return window.readGuest(attempt, data.requestId);
    if (command === "foreign") {
      const frame = frames.get(attempt);
      if (setup.kind === "foreign-origin") {
        await window.foreignOrigin(attempt, data.epoch, data.scope);
      } else {
        check(ports.length === 1, "чужой порт передан в frame");
        frame.post({ kind: "connect", attempt, epoch: data.epoch, ...data.scope }, ports);
      }
      return;
    }
    if (command === "inspect") {
      const frame = frames.get(attempt);
      const state = await frame.inspect(action, fields);
      check(publicEvidence(state), "служебная проверка раскрыла Program или полномочия");
      if (state.connects.length > 1) {
        // Запись connect-ack ведётся с открытия frame, независимо от журнала попыток.
        check(frame.acks.length === 1, "чужая попытка не получает connect-ack");
      }
      if (state.guestTerminated) {
        check(state.guestWorkerUrl === mediatorOrigin + "/src/application/event-worker.js", "URL отозванного Worker");
        state.verifiedStop = await wait(window.awaitStopped(attempt), "остановка конкретного гостя");
      }
      return state;
    }
    if (command === "dispose") {
      const frame = frames.get(attempt);
      frames.delete(attempt);
      if (frame) await frame.dispose();
      return;
    }
    throw new Error("нет команды " + command);
  }
  client.onerror = (event) => {
    const detail = [event.message, event.filename, event.lineno].filter((part) => part != null && part !== "").join(" ");
    reject(new Error(detail || "RUNTIME_STAND_BROKEN: client Worker"));
  };
  client.onmessage = async ({ data, ports }) => {
    if (!publicEvidence(data)) return reject(new Error("данные клиента на странице"));
    if (data.finished) return data.error ? reject(new Error(data.error)) : resolve(data.value);
    try {
      const value = await handle(data, ports);
      client.postMessage({ id: data.id, value });
    } catch (error) {
      client.postMessage({ id: data.id, error: error.stack });
    }
  };
  try {
    client.postMessage({ setup, cell });
    const result = await promise;
    if (cell) check(Atomics.load(cell, 0) === 1, "общая ячейка Simulation");
    return { ...result, pageUrl: location.href, appOrigin: location.origin, isolated: crossOriginIsolated };
  } finally {
    client.terminate();
    await Promise.all([...frames.values()].map((frame) => frame.dispose()));
  }
}