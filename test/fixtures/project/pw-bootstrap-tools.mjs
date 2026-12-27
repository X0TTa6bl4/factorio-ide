import { check, hold, on, wait } from "../workers/observe.mjs";
import { uuid } from "./pw-product-expectations.mjs";

// Управление стендом идёт через Worker, отдельно от рабочих MessagePort.
export function serveProbe(handle) {
  on.call(self, "message", async (event) => {
    const job = event.data;
    if (job?.fixture !== "pw-probe") return;
    event.stopImmediatePropagation();
    const response = { fixture: "pw-response", id: job.id };
    try {
      response.value = await handle(job.action, job.args);
      postMessage(response);
    } catch (error) {
      postMessage({ ...response, error: error.stack ?? String(error) });
    }
  });
}

export async function probeWorker(worker, action, args) {
  const id = uuid();
  const gate = hold();
  function response({ data }) {
    if (data?.fixture === "pw-response" && data.id === id) gate.resolve(data);
  }
  on.call(worker, "message", response);
  try {
    worker.postMessage({ fixture: "pw-probe", id, action, args });
    const result = await wait(gate.promise, action);
    check(!result.error, result.error);
    return result.value;
  } finally {
    worker.removeEventListener("message", response);
  }
}
