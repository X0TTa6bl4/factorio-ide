import { observe } from "./observe.mjs";

const native = [setTimeout, performance.now].every((fn) => String(fn).includes("[native code]"));
const tracker = observe();
const tick = setInterval(() => {}, 30_000);
let port;

function receive({ data }) {
  if (data === 7) {
    port.postMessage(data + 1);
    port.postMessage(data);
    return;
  }
  if (data !== "finish") return;
  port.removeEventListener("message", receive);
  port.close();
  clearInterval(tick);
  self.removeEventListener("message", connect);
  self.postMessage({ fixture: "closed", resources: tracker.count() });
}

function connect(event) {
  port = event.ports[0];
  port.addEventListener("message", receive);
  port.start();
  const memory = event.data.memory;
  if (memory) Atomics.store(new Int32Array(memory), 0, 1);
  self.postMessage({
    fixture: "connected", isolated: crossOriginIsolated, shared: Boolean(memory),
    resources: tracker.count(), thread: self instanceof DedicatedWorkerGlobalScope,
    native,
  });
}

self.addEventListener("message", connect);
