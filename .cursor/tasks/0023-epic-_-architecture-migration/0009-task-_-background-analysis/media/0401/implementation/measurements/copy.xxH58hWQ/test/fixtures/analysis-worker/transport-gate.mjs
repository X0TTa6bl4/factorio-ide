/** Удержание входящих ответов Worker на границе транспорта (0401 T01/T03). */

export async function installWorkerTransportGate(context) {
  await context.addInitScript(() => {
    const outbound = [];
    const inbound = [];
    const heldDeliveries = [];
    const workerRefs = [];
    let holdInspectProjectResults = false;
    let holdCheckSectionResults = 0;
    let bypassHold = false;
    let lastInspectResult = null;
    let lastInspectRejectedAt = 0;

    function isInspectResult(data) {
      return data?.kind === "result" && data?.inspected != null;
    }

    function isCheckResult(data) {
      return data?.kind === "result" && data?.checked != null;
    }

    const OrigWorker = globalThis.Worker;
    globalThis.Worker = class GatedWorker extends OrigWorker {
      constructor(url, options) {
        super(url, options);
        const workerRef = this;
        workerRefs.push(workerRef);
        const nativePost = OrigWorker.prototype.postMessage;
        workerRef.postMessage = function postMessage(message, transfer) {
          if (message && typeof message === "object") {
            outbound.push({
              at: Date.now(),
              kind: message.kind ?? null,
              id: message.id ?? null,
            });
          }
          return nativePost.call(workerRef, message, transfer);
        };
        const nativeAdd = workerRef.addEventListener.bind(workerRef);
        workerRef.addEventListener = function gatedAdd(type, listener, options) {
          if (type !== "message") return nativeAdd(type, listener, options);
          const wrapped = (event) => {
            const data = event.data;
            if (data && typeof data === "object") {
              inbound.push({
                at: Date.now(),
                kind: data.kind ?? null,
                id: data.id ?? null,
                inspected: Boolean(data.inspected),
                checked: Boolean(data.checked),
              });
            }
            const heavyHeld = !bypassHold
              && holdInspectProjectResults
              && isInspectResult(data);
            const checkHeld = !bypassHold
              && holdCheckSectionResults > 0
              && isCheckResult(data);
            if (heavyHeld || checkHeld) {
              heldDeliveries.push({
                workerRef,
                listener: wrapped,
                event,
                at: Date.now(),
                kind: heavyHeld ? "inspect-project" : "check-section",
                id: data?.id ?? null,
              });
              if (checkHeld) holdCheckSectionResults -= 1;
              return;
            }
            if (isInspectResult(data)) {
              lastInspectResult = structuredClone(data);
            }
            return listener.call(workerRef, event);
          };
          return nativeAdd(type, wrapped, options);
        };
      }
    };

    globalThis.__flWorkerMessageProbe = { outbound, inbound };
    globalThis.__flWorkerTransportGate = {
      setHoldInspectProject(enabled) {
        holdInspectProjectResults = Boolean(enabled);
      },
      setHoldCheckSection(count) {
        holdCheckSectionResults = Number(count) || 0;
      },
      releaseHeld() {
        const batch = heldDeliveries.splice(0);
        bypassHold = true;
        try {
          for (const row of batch) {
            const data = row.event.data;
            if (isInspectResult(data)) {
              lastInspectResult = structuredClone(data);
            }
            row.listener.call(row.workerRef ?? globalThis, row.event);
          }
        } finally {
          bypassHold = false;
        }
        return batch.map((row) => ({ at: row.at, kind: row.kind, id: row.id }));
      },
      heldCount() {
        return heldDeliveries.length;
      },
      heldSnapshot() {
        return heldDeliveries.map((row) => ({ at: row.at, kind: row.kind, id: row.id }));
      },
      lastInspectSnapshot() {
        return lastInspectResult
          ? { id: lastInspectResult.id ?? null, revision: lastInspectResult.revision ?? null }
          : null;
      },
      /** Повторить последний inspect-project result (A) при удержанном B. */
      replayLastInspectResult() {
        if (!lastInspectResult) {
          return { ok: false, reason: "no-captured-inspect" };
        }
        const acceptedBefore = window.__analysisEditorBridge?.readAcceptedRevision?.() ?? null;
        const readyBefore = window.__analysisEditorBridge?.isReady?.() ?? null;
        const journalBefore = window.__analysisEditorBridge?.readJournal?.() ?? null;
        const inboundBefore = inbound.length;
        const payload = structuredClone(lastInspectResult);
        const payloadId = payload.id ?? null;
        bypassHold = true;
        try {
          for (const workerRef of workerRefs) {
            workerRef.dispatchEvent(new MessageEvent("message", { data: payload }));
          }
        } finally {
          bypassHold = false;
        }
        const inboundReplay = inbound.slice(inboundBefore);
        const deliveredNow = inboundReplay.some(
          (row) => row.id === payloadId && row.kind === "result",
        );
        const acceptedAfter = window.__analysisEditorBridge?.readAcceptedRevision?.() ?? null;
        const readyAfter = window.__analysisEditorBridge?.isReady?.() ?? null;
        const journalAfter = window.__analysisEditorBridge?.readJournal?.() ?? null;
        const journalGrew = (journalAfter?.requests?.length ?? 0) > (journalBefore?.requests?.length ?? 0);
        const refused = deliveredNow
          && acceptedAfter === acceptedBefore
          && readyAfter !== true
          && !journalGrew;
        lastInspectRejectedAt = Date.now();
        return {
          ok: true,
          payloadId,
          delivered: deliveredNow,
          inboundBefore,
          inboundAfter: inbound.length,
          inboundReplay,
          refused,
          acceptedBefore,
          acceptedAfter,
          readyBefore,
          readyAfter,
          journalBeforeLen: journalBefore?.requests?.length ?? 0,
          journalAfterLen: journalAfter?.requests?.length ?? 0,
          journalGrew,
          held: heldDeliveries.length,
          heldIds: heldDeliveries.map((row) => row.id),
        };
      },
      readReplayProbe() {
        return {
          held: heldDeliveries.length,
          lastInspectRejectedAt,
          lastInspect: lastInspectResult?.id ?? null,
        };
      },
    };
  });
}

export async function transportGateControls(page) {
  return page.evaluate(() => globalThis.__flWorkerTransportGate ?? null);
}

export async function waitForOutboundKind(page, kind, { sinceMs = 0, timeoutMs = 30_000 } = {}) {
  await page.waitForFunction((args) => {
    const probe = globalThis.__flWorkerMessageProbe;
    return (probe?.outbound ?? []).some((row) => row.kind === args.kind && row.at >= args.since);
  }, { kind, since: sinceMs }, { timeout: timeoutMs });
}

export async function waitHeldInspectDelivery(page, { minCount = 1, timeoutMs = 15_000 } = {}) {
  await page.waitForFunction((min) => (globalThis.__flWorkerTransportGate?.heldCount?.() ?? 0) >= min, minCount, {
    timeout: timeoutMs,
  });
}