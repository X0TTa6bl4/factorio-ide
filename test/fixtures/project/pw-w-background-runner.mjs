import { check, on, wait } from "../workers/observe.mjs";
import { exact, uuid } from "./pw-product-expectations.mjs";

// Каталог и Content, в том числе PT-12, готовятся отдельно от ProjectWorker.
export async function runBackgroundW(prefix, projectId = uuid(), large = false) {
  const url = new URL("./pw-w-background.mjs", import.meta.url);
  const worker = new Worker(url, { type: "module" });
  const cell = crossOriginIsolated ? new Int32Array(new SharedArrayBuffer(4)) : null;
  try {
    const response = new Promise((resolve, reject) => {
      on.call(worker, "error", (event) => reject(new Error("W: " + event.message)));
      on.call(worker, "message", ({ data }) => resolve(data));
      worker.postMessage({ prefix, projectId, large, cell });
    });
    const result = await wait(response, "подготовка W");
    check(!result.error, result.error);
    exact(result.mode, { isolated: crossOriginIsolated, shared: !!cell }, "режим подготовки W");
    if (cell) exact(Atomics.load(cell, 0), 1, "atomic подготовки W");
    return result.content;
  } finally {
    worker.terminate();
  }
}
