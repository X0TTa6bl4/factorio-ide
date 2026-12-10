(() => {
  const harness = {
    workers: [],
    stalePrepare: null,
    watchResultId: null,
    observedResultId: null,
    respondNextStep: false,
    listenerWrapInstalled: false,
  };
  globalThis.__flCircuitStaleHarness = harness;

  const NativeWorker = globalThis.Worker;

  function wrapPostMessage(worker) {
    harness.workers.push(worker);
    const nativePost = worker.postMessage.bind(worker);
    worker.postMessage = (message, transfer) => {
      if (message?.kind === "prepare" && message?.request?.phase === "step") {
        harness.stalePrepare = { worker, message };
        if (harness.respondNextStep) {
          harness.respondNextStep = false;
          const request = message.request;
          queueMicrotask(() => {
            worker.dispatchEvent(new MessageEvent("message", {
              data: {
                id: message.id,
                kind: "result",
                response: {
                  tick: request.tick,
                  runId: request.runId,
                  stepId: request.stepId,
                  revision: request.revision,
                  phase: request.phase,
                  devices: [],
                },
              },
            }));
          });
          return;
        }
      }
      return nativePost(message, transfer);
    };
  }

  globalThis.Worker = class extends NativeWorker {
    constructor(url, options) {
      super(url, options);
      wrapPostMessage(this);
    }
  };

  if (!harness.listenerWrapInstalled) {
    harness.listenerWrapInstalled = true;
    const nativeAdd = NativeWorker.prototype.addEventListener;
    NativeWorker.prototype.addEventListener = function addEventListener(type, listener, options) {
      if (type !== "message") {
        return nativeAdd.call(this, type, listener, options);
      }
      const wrapped = (event) => {
        const data = event && event.data;
        if (data && data.kind === "result" && harness.watchResultId === data.id) {
          harness.observedResultId = data.id;
        }
        return listener.call(this, event);
      };
      return nativeAdd.call(this, type, wrapped, options);
    };
  }

  globalThis.__flCircuitStaleDeliver = function deliverStalePrepare() {
    const entry = harness.stalePrepare;
    if (!entry) return { ok: false, reason: "no-stale-prepare" };
    const { worker, message } = entry;
    const request = message.request;
    const events = Array.isArray(request.devices)
      ? request.devices.filter((view) => view && view.event === true)
      : [];
    const devices = events.map((view) => ({
      id: view.id,
      state: { ...(view.state && typeof view.state === "object" ? view.state : {}), staleHarnessMarker: true },
    }));
    harness.watchResultId = message.id;
    harness.observedResultId = null;
    worker.dispatchEvent(new MessageEvent("message", {
      data: {
        id: message.id,
        kind: "result",
        response: {
          tick: request.tick,
          runId: request.runId,
          stepId: request.stepId,
          revision: request.revision,
          phase: request.phase,
          devices,
        },
      },
    }));
    return { ok: true, id: message.id };
  };
})();