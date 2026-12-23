/** Удержание входящих ответов Worker на границе транспорта (0401 T01/T03). */

export async function installWorkerTransportGate(context) {
  await context.addInitScript(() => {
    const outbound = [];
    const inbound = [];
    const heldDeliveries = [];
    const workerRefs = [];
    let holdInspectProjectResults = false;
    let inspectHoldLatch = false;
    let holdCheckSectionResults = 0;
    let holdDraftPackagingResults = false;
    const packagingRequestIds = new Set();
    let bypassHold = false;
    let lastInspectResult = null;
    let lastInspectRejectedAt = 0;

    function isInspectResult(data) {
      return data?.kind === "result" && data?.inspected != null;
    }

    function isCheckResult(data) {
      return data?.kind === "result" && data?.checked != null && data?.inspected == null;
    }

    function isPackagingOutbound(message) {
      return message?.kind === "pack-draft";
    }

    function isPackagingResult(data) {
      if (data?.kind !== "result" || isInspectResult(data) || isCheckResult(data)) return false;
      const id = data?.id ?? null;
      return id != null && packagingRequestIds.has(id);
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
            const kind = message.kind ?? null;
            const revisionPayload = message.revision;
            const revision = typeof revisionPayload === "object" && revisionPayload !== null
              ? (revisionPayload.sourceRevision ?? revisionPayload.dependencyRevision ?? null)
              : revisionPayload ?? message.envelope?.sourceRevision ?? null;
            if (isPackagingOutbound(message) && message.id != null) {
              packagingRequestIds.add(message.id);
            }
            outbound.push({
              at: Date.now(),
              kind,
              id: message.id ?? null,
              revision,
              generation: message.generation ?? message.envelope?.generation ?? null,
              workerIndex: workerRefs.length - 1,
              text: typeof message.text === "string" ? message.text : null,
              sectionId: message.sectionId ?? message.envelope?.sectionId ?? null,
            });
            const journal = globalThis.__flAnalysisBudgetJournal;
            if (Array.isArray(journal) && (kind === "inspect-project" || kind === "check-section")) {
              const revisionPayload = message.revision;
              const revision = typeof revisionPayload === "object" && revisionPayload !== null
                ? (revisionPayload.sourceRevision ?? revisionPayload.dependencyRevision ?? null)
                : revisionPayload ?? message.envelope?.sourceRevision ?? null;
              journal.push({
                at: Date.now(),
                stream: kind === "inspect-project" ? "main" : "main",
                phase: "dispatch",
                name: kind,
                detail: {
                  id: message.id ?? null,
                  revision,
                  text: typeof message.text === "string" ? message.text : null,
                },
              });
            }
          }
          return nativePost.call(workerRef, message, transfer);
        };
        const nativeAdd = workerRef.addEventListener.bind(workerRef);
        workerRef.addEventListener = function gatedAdd(type, listener, options) {
          if (type !== "message") return nativeAdd(type, listener, options);
          const wrapped = (event) => {
            const data = event.data;
            const heavyHeld = !bypassHold
              && holdInspectProjectResults
              && isInspectResult(data);
            const checkHeld = !bypassHold
              && holdCheckSectionResults > 0
              && isCheckResult(data);
            const packagingHeld = !bypassHold
              && holdDraftPackagingResults
              && isPackagingResult(data);
            if (heavyHeld || checkHeld || packagingHeld) {
              heldDeliveries.push({
                workerRef,
                listener: wrapped,
                event,
                at: Date.now(),
                kind: heavyHeld ? "inspect-project" : (checkHeld ? "check-section" : "draft-packaging"),
                id: data?.id ?? null,
              });
              if (checkHeld) holdCheckSectionResults -= 1;
              if (!heavyHeld && !checkHeld && data && typeof data === "object") {
                inbound.push({
                  at: Date.now(),
                  kind: data.kind ?? null,
                  id: data.id ?? null,
                  inspected: Boolean(data.inspected),
                  checked: Boolean(data.checked),
                  revision: data.revision ?? data.envelope?.sourceRevision ?? null,
                  generation: data.generation ?? data.envelope?.generation ?? null,
                  workerIndex: workerRefs.indexOf(workerRef),
                });
              }
              return;
            }
            if (data && typeof data === "object") {
              inbound.push({
                at: Date.now(),
                kind: data.kind ?? null,
                id: data.id ?? null,
                inspected: Boolean(data.inspected),
                checked: Boolean(data.checked),
                revision: data.revision ?? data.envelope?.sourceRevision ?? null,
                generation: data.generation ?? data.envelope?.generation ?? null,
                workerIndex: workerRefs.indexOf(workerRef),
              });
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
        if (holdInspectProjectResults) inspectHoldLatch = true;
      },
      peekInspectHoldLatch() {
        return inspectHoldLatch;
      },
      consumeInspectHoldLatch() {
        const latched = inspectHoldLatch;
        inspectHoldLatch = false;
        return latched;
      },
      setHoldCheckSection(count) {
        holdCheckSectionResults = Number(count) || 0;
      },
      setHoldDraftPackaging(enabled) {
        holdDraftPackagingResults = Boolean(enabled);
      },
      isHoldDraftPackaging() {
        return holdDraftPackagingResults;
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

/** Исходящий check-section после sinceMs; опционально совпадает id с исходящим запросом. */
export async function waitForOutboundCheckSection(
  page,
  { sinceMs = 0, outboundId = null, timeoutMs = 30_000 } = {},
) {
  await page.waitForFunction((args) => {
    const probe = globalThis.__flWorkerMessageProbe;
    return (probe?.outbound ?? []).some((row) => (
      row.kind === "check-section"
      && row.at >= args.since
      && (args.outboundId == null || row.id === args.outboundId)
    ));
  }, { since: sinceMs, outboundId: outboundId ?? null }, { timeout: timeoutMs });
}

export async function readOutboundSince(page, kind, sinceMs = 0) {
  return page.evaluate(({ wantKind, since }) => (
    (globalThis.__flWorkerMessageProbe?.outbound ?? []).filter((row) => row.kind === wantKind && row.at >= since)
  ), { wantKind: kind, since: sinceMs });
}

export async function waitForInboundChecked(page, { id, sinceMs = 0, timeoutMs = 30_000 } = {}) {
  await page.waitForFunction((args) => {
    const inbound = globalThis.__flWorkerMessageProbe?.inbound ?? [];
    return inbound.some((row) => (
      row.checked
      && row.at >= args.since
      && (args.id == null || row.id === args.id)
    ));
  }, { id: id ?? null, since: sinceMs }, { timeout: timeoutMs });
}

export async function readInboundChecked(page, { id = null, sinceMs = 0 } = {}) {
  return page.evaluate(({ wantId, since }) => (
    (globalThis.__flWorkerMessageProbe?.inbound ?? []).filter((row) => (
      row.checked && row.at >= since && (wantId == null || row.id === wantId)
    ))
  ), { wantId: id, since: sinceMs });
}

export async function waitHeldInspectDelivery(page, { minCount = 1, timeoutMs = 15_000 } = {}) {
  await page.waitForFunction((min) => (globalThis.__flWorkerTransportGate?.heldCount?.() ?? 0) >= min, minCount, {
    timeout: timeoutMs,
  });
}

export async function readLocalCheckApplicationProbe(page) {
  return page.evaluate(() => {
    const journal = globalThis.__flConsumerApplyJournal ?? [];
    const lastFor = (consumer) => {
      for (let index = journal.length - 1; index >= 0; index -= 1) {
        if (journal[index]?.consumer === consumer) return journal[index];
      }
      return null;
    };
    const bridge = window.__analysisEditorBridge;
    return {
      bridgeConsumer: bridge?.readConsumerRevision?.() ?? null,
      bridgeDiagnostics: bridge?.readDiagnosticsRevision?.() ?? null,
      bridgePanel: bridge?.readPanelRevision?.() ?? null,
      bridgeIndex: bridge?.readIndexRevision?.() ?? null,
      diagnosticsJournal: lastFor("diagnostics"),
      panelJournal: lastFor("panel"),
      indexJournal: lastFor("index"),
      documentState: document.querySelector("#document-state")?.textContent ?? "",
    };
  });
}

function editorRevisionFromConsumerSource(sourceRevision) {
  if (sourceRevision == null || sourceRevision === "") return null;
  const text = String(sourceRevision);
  const sep = text.indexOf("\0");
  if (sep > 0 && /^\d+$/u.test(text.slice(0, sep))) {
    return text.slice(0, sep);
  }
  return null;
}

function consumerMatchesLocalCheck(journalRow, requestB, expected) {
  if (!journalRow) return false;
  const sendRevision = requestB?.revision;
  if (sendRevision == null || sendRevision === "") return false;
  const viewRevision = journalRow.content?.viewRevision;
  const sourceRevision = journalRow.sourceRevision;
  if (sourceRevision == null || sourceRevision === "") return false;
  const viewMatches = viewRevision != null && String(viewRevision) === String(sendRevision);
  const tokenEditor = editorRevisionFromConsumerSource(sourceRevision);
  const tokenMatches = tokenEditor != null && tokenEditor === String(sendRevision);
  const sectionKeyMatches = expected?.sectionSourceKey
    && String(sourceRevision) === String(expected.sectionSourceKey);
  return Boolean(viewMatches || tokenMatches || sectionKeyMatches);
}

/**
 * Применение локального checked B: поля отправки (id/generation/revision)
 * и sourceRevision потребителей 0400 одним ключом этой правки. Без includes.
 */
export function localCheckAppliedForRequest(probe, requestB, expected = null) {
  if (!requestB?.id) return false;
  if (requestB.revision == null || requestB.revision === "") return false;
  if (requestB.generation == null) return false;
  const diagnosticsOk = consumerMatchesLocalCheck(probe?.diagnosticsJournal, requestB, expected);
  const indexOk = consumerMatchesLocalCheck(probe?.indexJournal, requestB, expected)
    || (
      probe?.indexJournal?.sourceRevision
      && expected?.sectionSourceKey
      && String(probe.indexJournal.sourceRevision) === String(expected.sectionSourceKey)
    );
  const rangeOk = expected?.rangeShifted === true
    || (expected?.c1Index != null && expected?.schemeIndex === expected.c1Index + 1);
  return diagnosticsOk && (indexOk || rangeOk);
}

/**
 * Доставка и применение локального checked B: транспорт и наблюдатели 0400 той же revision.
 */
export async function readLocalCheckExpectedKeys(page, requestB) {
  return page.evaluate(async ({ text, revision }) => {
    const compile = await import("/factorio-ide/src/section-compile.js");
    const scheme = typeof text === "string" && text.length > 0
      ? text
      : (document.querySelector("#document")?.value ?? "");
    let body = null;
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key?.startsWith("f-logic.draft.v1:")) {
        try {
          body = JSON.parse(String(localStorage.getItem(key)));
        } catch {
          body = null;
        }
        break;
      }
    }
    const tree = Array.isArray(body?.tree)
      ? body.tree.map((node) => (
        node.id === (body.active ?? node.id) ? { ...node, scheme } : node
      ))
      : [];
    const snapshot = {
      scheme,
      scenario: body?.scenario ?? null,
      active: body?.active ?? "s1",
      tree,
    };
    const c1Index = scheme.indexOf("constant c1 ");
    return {
      editorRevision: revision,
      sectionSourceKey: compile.sectionSourceKey(snapshot),
      statusRevision: document.querySelector("#editor-status")?.dataset?.revision ?? "",
      schemeIndex: c1Index,
      c1Index,
    };
  }, { text: requestB?.text ?? null, revision: requestB?.revision ?? null });
}

export async function waitForLocalCheckApplied(
  page,
  {
    requestB,
    dispatchSince = 0,
    timeoutMs = 30_000,
    expected = null,
  },
) {
  if (requestB?.revision == null || requestB.revision === "") {
    throw new Error(`ревизия B отсутствует: ${JSON.stringify(requestB)}`);
  }
  if (requestB?.generation == null) {
    throw new Error(`generation B отсутствует: ${JSON.stringify(requestB)}`);
  }
  await waitForInboundChecked(page, { id: requestB.id, sinceMs: dispatchSince, timeoutMs });
  const inbound = await readInboundChecked(page, { id: requestB.id, sinceMs: dispatchSince });
  assertInboundMatchesRequest(inbound[0], requestB);
  const keys = expected ?? await readLocalCheckExpectedKeys(page, requestB);
  await page.waitForFunction(
    (args) => {
      const journal = globalThis.__flConsumerApplyJournal ?? [];
      const sendRevision = args.revision != null ? String(args.revision) : "";
      if (!sendRevision) return false;
      const lastFor = (consumer) => {
        for (let index = journal.length - 1; index >= 0; index -= 1) {
          if (journal[index]?.consumer === consumer) return journal[index];
        }
        return null;
      };
      const diagnostics = lastFor("diagnostics");
      if (!diagnostics) return false;
      const viewRevision = diagnostics.content?.viewRevision;
      const sourceRevision = diagnostics.sourceRevision;
      if (sourceRevision == null || sourceRevision === "") return false;
      const viewMatches = viewRevision != null && String(viewRevision) === sendRevision;
      const sep = String(sourceRevision).indexOf("\0");
      const tokenEditor = sep > 0 ? String(sourceRevision).slice(0, sep) : "";
      const tokenMatches = /^\d+$/u.test(tokenEditor) && tokenEditor === sendRevision;
      const sectionKeyMatches = args.sectionSourceKey
        && String(sourceRevision) === String(args.sectionSourceKey);
      return Boolean(viewMatches || tokenMatches || sectionKeyMatches);
    },
    { revision: requestB.revision, sectionSourceKey: keys.sectionSourceKey },
    { timeout: timeoutMs },
  );
  const probe = await readLocalCheckApplicationProbe(page);
  const scheme = await page.evaluate(() => document.querySelector("#document")?.value ?? "");
  const appliedExpected = {
    ...keys,
    schemeIndex: scheme.indexOf("constant c1 "),
    rangeShifted: keys.c1Index >= 0 && scheme.indexOf("constant c1 ") === keys.c1Index + 1,
  };
  if (!localCheckAppliedForRequest(probe, requestB, appliedExpected)) {
    throw new Error(`локальный checked B не применён потребителями 0400: ${JSON.stringify({ probe, requestB, keys })}`);
  }
  return { inbound: inbound[0], probe, expected: appliedExpected };
}

function assertInboundMatchesRequest(inboundRow, requestB) {
  if (!inboundRow) {
    throw new Error(`нет inbound checked для id=${requestB?.id ?? "?"}`);
  }
  if (inboundRow.id !== requestB.id) {
    throw new Error(`inbound id ${inboundRow.id} !== исходящего ${requestB.id}`);
  }
  if (requestB.generation != null && inboundRow.generation != null
    && inboundRow.generation !== requestB.generation) {
    throw new Error(`generation inbound ${inboundRow.generation} !== ${requestB.generation}`);
  }
  if (requestB.revision == null || requestB.revision === "") {
    throw new Error("revision исходящего B отсутствует");
  }
  if (inboundRow.revision == null || inboundRow.revision === "") {
    throw new Error("revision ответа B отсутствует");
  }
  if (String(inboundRow.revision) !== String(requestB.revision)) {
    throw new Error(`revision ответа ${inboundRow.revision} !== запроса ${requestB.revision}`);
  }
  if (requestB.generation == null || inboundRow.generation == null) {
    throw new Error("generation B отсутствует");
  }
  if (inboundRow.generation !== requestB.generation) {
    throw new Error(`generation inbound ${inboundRow.generation} !== ${requestB.generation}`);
  }
  if (requestB.workerIndex == null || inboundRow.workerIndex == null) {
    throw new Error("workerIndex B отсутствует");
  }
  if (inboundRow.workerIndex !== requestB.workerIndex) {
    throw new Error(`workerIndex inbound ${inboundRow.workerIndex} !== исходящего ${requestB.workerIndex}`);
  }
}