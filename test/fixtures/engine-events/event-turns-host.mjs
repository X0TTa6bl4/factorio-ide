import { check, wait } from "../workers/observe.mjs";
import { openRuntimeFrame } from "./event-runtime-establish.mjs";

/** Монтирует интерактивный хост на странице; dispose в finally. */
export async function mountHost(setup) {
  const { appOrigin, mediatorOrigin, mode } = setup;
  const url = new URL("./event-turns-client.mjs", import.meta.url);
  check(url.origin === appOrigin && url.pathname.startsWith(setup.prefix + "/"), "URL клиента");
  const cell = mode === "atomic" ? new Int32Array(new SharedArrayBuffer(4)) : null;
  check(crossOriginIsolated === (mode === "atomic") && Boolean(cell) === crossOriginIsolated, "режим");

  const worker = new Worker(url, { type: "module" });
  const frames = new Map();
  const stoppedAttempts = new Set();
  let revocation;
  const failure = Promise.withResolvers();
  failure.promise.catch(() => {});
  worker.addEventListener("error", (event) => {
    const detail = [event.message, event.filename, event.lineno].filter(Boolean).join(" ");
    failure.reject(new Error("TURNS_STAND_BROKEN: " + url.href + (detail ? " — " + detail : "")));
  });
  worker.addEventListener("messageerror", () => {
    failure.reject(new Error("TURNS_STAND_BROKEN: messageerror " + url.href));
  });

  async function exchange(message, matches, label) {
    const reply = Promise.withResolvers();
    function receive({ data }) {
      if (matches(data)) reply.resolve(data);
    }
    worker.addEventListener("message", receive);
    try {
      worker.postMessage(message);
      const result = await wait(Promise.race([reply.promise, failure.promise]), label);
      if (result.error) throw new Error(result.error);
      return result.result;
    } finally {
      worker.removeEventListener("message", receive);
    }
  }

  async function command(data, ports) {
    const { attempt, relay } = data;
    if (setup.scenario === "guard") {
      if (data.command === "ef-domain") return window.faultsDomain(data.idOfHold, data.result);
      if (data.command === "ef-replay") {
        const entry = frames.get(attempt);
        check(entry, "EF повтор на действующем порту");
        return entry.frame.inspect("ef-replay", { fields: data.fields });
      }
    }
    if (data.command === "ef-arm-revocation") {
      check(setup.scenario === "guard" && frames.has(attempt) && !revocation, "EF отзыв текущей попытки");
      revocation = { attempt, mode: data.mode, gate: Promise.withResolvers() };
      return null;
    }
    if (data.command === "ef-release-revocation") {
      if (revocation?.attempt === attempt) {
        revocation.gate.resolve(null);
        revocation = undefined;
      }
      return null;
    }
    if (data.command === "owner-boundary-cursor") return window.ownerBoundaryCursor();
    if (data.command === "owner-boundary") return window.readOwnerBoundary(data.boundary);
    if (data.command === "owner-event-port") return window.readOwnerEventPort(data.scope, data.expectedCount);
    if (data.command === "connect") {
      check(!frames.has(attempt), "повторная попытка " + attempt);
      const frame = await openRuntimeFrame(mediatorOrigin, attempt, () =>
        worker.postMessage({ failed: attempt, relay }));
      frames.set(attempt, { frame, relay, inspections: new Set() });
      try {
        await wait(window.beginGuest(attempt, data.epoch), "готовность наблюдения EventWorker");
        if (setup.scenario === "ev14") await window.watchTurnRandom(attempt);
        return await frame.connect(data, ports);
      } catch (error) {
        frames.delete(attempt);
        await frame.dispose();
        throw error;
      }
    }
    const entry = frames.get(attempt);
    if (!entry && stoppedAttempts.has(attempt) && ["ef-release-wire", "ef-release-handler"].includes(data.action)) return null;
    check(entry, "неизвестная попытка " + attempt);
    if (relay) check(entry.relay === relay, "чужая попытка " + attempt);
    const { frame } = entry;
    if (data.command === "random-inputs") return window.readTurnRandom(attempt);
    if (data.command === "sample") return window.readGuest(attempt, data.requestId);
    if (data.command === "inspect") {
      const inspection = frame.inspect(data.action, data.fields);
      if (setup.scenario === "guard") entry.inspections.add(inspection);
      try {
        const state = await inspection;
        if (state.guestTerminated) {
          state.verifiedStop = await wait(window.awaitStopped(attempt), "остановка EventWorker");
        }
        return state;
      } finally {
        entry.inspections.delete(inspection);
      }
    }
    if (data.command === "dispose") {
      frames.delete(attempt);
      if (setup.scenario === "guard") {
        stoppedAttempts.add(attempt);
        await Promise.allSettled(entry.inspections);
      }
      const disposed = await frame.dispose();
      if (setup.scenario === "guard") {
        const stopped = await window.awaitStopped(attempt);
        check(stopped, "EF EventWorker закрыт");
        const hold = revocation;
        if (hold?.attempt === attempt) {
          console.debug("ef-revocation " + JSON.stringify({ attempt, mode: hold.mode, stopped }));
          if (hold.mode === "failure") throw new Error("EF отказ подтверждения отзыва");
          if (hold.mode === "hang") await hold.gate.promise;
        }
      }
      return disposed;
    }
    throw new Error("неизвестная команда " + data.command);
  }

  worker.addEventListener("message", async ({ data, ports }) => {
    if (!data?.command) return;
    try {
      const value = await command(data, ports);
      worker.postMessage({ id: data.id, value });
    } catch (error) {
      worker.postMessage({ id: data.id, error: error.stack ?? String(error) });
    }
  });

  async function close() {
    worker.terminate();
    await Promise.all([...frames.values()].map(({ frame }) => frame.dispose()));
  }
  try {
    await exchange({ kind: "host-init", setup, cell }, (data) => data?.kind === "host-ready", "host-init");
    if (cell) check(Atomics.load(cell, 0) === 1, "общая ячейка клиента");
  } catch (error) {
    await close();
    throw error;
  }

  const host = {
    call(op, args = {}) {
      const id = crypto.randomUUID();
      return exchange({ kind: "rpc", id, op, args }, (data) =>
        data?.kind === "rpc-reply" && data.id === id, op);
    },
    async dispose() {
      revocation?.gate.resolve(null);
      revocation = undefined;
      try {
        await host.call("dispose");
      } finally {
        await close();
      }
    },
  };
  return host;
}

export async function installPageHost(setup) {
  if (globalThis.__turnsPageHost) await globalThis.__turnsPageHost.dispose();
  globalThis.__turnsPageHost = await mountHost(setup);
}

export async function disposePageHost() {
  if (globalThis.__turnsPageHost) {
    const host = globalThis.__turnsPageHost;
    delete globalThis.__turnsPageHost;
    await host.dispose();
  }
}
