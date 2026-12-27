import { check } from "./observe.mjs";
import { openFrame, rejectConnect } from "./event-port-establish.mjs";

export async function run(setup) {
  const { mediatorOrigin, mode } = setup;
  const client = new Worker("./event-port-client.mjs", { type: "module" });
  const frames = new Map();
  const cell = mode === "atomic" ? new Int32Array(new SharedArrayBuffer(4)) : null;
  const { promise, resolve, reject } = Promise.withResolvers();
  async function handle(data, ports) {
    const { command, attempt, action, fields } = data;
    if (command === "connect") {
      const frame = await openFrame(mediatorOrigin, attempt, () =>
        client.postMessage({ failed: attempt }));
      frames.set(attempt, frame);
      return frame.connect(data, ports);
    }
    if (command === "probe") return rejectConnect(mediatorOrigin, data.reason);
    if (command === "http") return window.probeStandHttp();
    const frame = frames.get(attempt);
    if (command === "page-request") {
      frame.post(data.packet);
      return frame.inspect();
    }
    if (command === "inspect") {
      const state = await frame.inspect(action, fields);
      if (state.guestTerminated) await window.guestStopped(state.guestWorkerUrl);
      return state;
    }
    if (command === "dispose") {
      frames.delete(attempt);
      return frame.dispose();
    }
    throw new Error("нет команды " + command);
  }
  client.onerror = (event) => reject(new Error(event.message));
  client.onmessage = async ({ data, ports }) => {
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
