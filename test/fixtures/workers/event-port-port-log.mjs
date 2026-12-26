import { on } from "./observe.mjs";
import { isLostNotice } from "./event-port-stand.mjs";

/** Наблюдатель транспорта клиента без подмены postMessage. */
export function observePort(port) {
  const traffic = [];
  let dropOutKind = null;
  let dropInReply = false;

  on.call(port, "message", (event) => {
    const data = event.data;
    if (dropInReply && data?.kind === "reply") {
      dropInReply = false;
      traffic.push({ dir: "in-dropped", data: structuredClone(data) });
      event.stopImmediatePropagation();
      return;
    }
    traffic.push({ dir: "in", data: structuredClone(data) });
  }, true);

  const wrap = {
    postMessage(data, transfer) {
      traffic.push({ dir: "out", data: structuredClone(data) });
      if (dropOutKind === "ack" && data?.kind === "ack") {
        dropOutKind = null;
        return;
      }
      return port.postMessage(data, transfer);
    },
    start() { port.start(); },
    close() { port.close(); },
    addEventListener(type, listener, options) {
      return port.addEventListener(type, listener, options);
    },
    removeEventListener(type, listener, options) {
      return port.removeEventListener(type, listener, options);
    },
    dispatchEvent(event) {
      return port.dispatchEvent(event);
    },
    raw: port,
  };

  return {
    traffic,
    port: wrap,
    dropNextAck() { dropOutKind = "ack"; },
    dropNextReply() { dropInReply = true; },
    seq() {
      return traffic.filter((row) => row.dir === "out" && row.data?.kind === "request")
        .map((row) => row.data.seq);
    },
    operationIds() {
      return traffic.filter((row) => row.dir === "out" && row.data?.kind === "request")
        .map((row) => row.data.operationId).filter(Boolean);
    },
    acks() {
      return traffic.filter((row) => row.dir === "out" && row.data?.kind === "ack");
    },
    replies() {
      return traffic.filter((row) => row.dir === "in" && row.data?.kind === "reply");
    },
    guestPayloads() {
      return traffic.filter((row) => row.dir === "out" && row.data?.kind === "request")
        .map((row) => row.data.payload);
    },
    lostSignals() {
      return traffic.filter((row) => row.dir === "in" && isLostNotice(row.data));
    },
    outRequests() {
      return traffic.filter((row) => row.dir === "out" && row.data?.kind === "request");
    },
    restore() {},
  };
}