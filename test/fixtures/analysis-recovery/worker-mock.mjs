/** Управляемый Worker для CUT-03. */

export function createControllableWorker() {
  const listeners = new Map();
  let terminated = false;
  let failPostWith = null;
  let failWithError = false;
  let instanceId = 1;

  const api = {
    instanceId,
    get terminated() {
      return terminated;
    },
    setFailPostWith(kind) {
      failPostWith = kind;
    },
    setFailWithError(value = true) {
      failWithError = value;
    },
    deliver(message) {
      if (terminated) return;
      listeners.get("message")?.({ data: message });
    },
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    postMessage(message) {
      if (terminated) return;
      if (failPostWith === "DataCloneError") {
        throw new DOMException("clone failed", "DataCloneError");
      }
      if (failWithError) {
        listeners.get("error")?.(new Error("config-analysis-worker-failed"));
        return;
      }
      // `kind: "result"` после spread: исходный inspect-project не должен перетирать kind (host CUT-03).
      listeners.get("message")?.({
        data: {
          ...message,
          kind: "result",
          inspected: message.inspected ?? { plan: { wires: [{ id: "w1" }] } },
        },
      });
    },
    terminate() {
      terminated = true;
      listeners.clear();
    },
    recreate() {
      terminated = false;
      instanceId += 1;
      api.instanceId = instanceId;
      // Слушатели host не сбрасывать — тест вызывает recreate() между failRecovery и completeRecovery.
    },
  };
  return api;
}