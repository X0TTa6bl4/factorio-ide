/** Rail edit + inspectProject capture и тайминги публикации (BASE-02.01 / 0300). */

export async function waitForTopologyQuiet(page, timeoutMs = 300_000) {
  await page.waitForFunction(() => {
    const pending = document.__topologyPlanner?.pendingRevision?.() ?? "";
    const kind = document.querySelector("#editor-status")?.dataset.kind;
    return pending === "" && kind === "ok" && Boolean(document.__topologyPlanner?.current);
  }, null, { timeout: timeoutMs });
}

export async function installInspectProjectCapture(page) {
  await page.evaluate(() => {
    if (window.__baselineInspectWrapped) return;
    const host = document.__configAnalysis;
    if (!host?.inspectProject) return;
    const original = host.inspectProject.bind(host);
    window.__baselineInspectLog = [];
    host.inspectProject = async function (request) {
      const inspectStartedAt = performance.now();
      const heavyStartWall = Date.now();
      const entry = {
        requestRevision: request?.revision ?? null,
        inspectStartedAt,
        heavyStartWall,
        inspectEndedAt: null,
        heavyEndWall: null,
        inspectDurationMs: null,
        responseRevision: null,
        revisionMatch: null,
      };
      window.__baselineInspectLog.push(entry);
      const outcome = await original(request);
      entry.inspectEndedAt = performance.now();
      entry.heavyEndWall = Date.now();
      entry.inspectDurationMs = entry.inspectEndedAt - inspectStartedAt;
      entry.responseRevision = outcome?.revision ?? null;
      entry.revisionMatch = outcome?.revision === request?.revision;
      return outcome;
    };
    window.__baselineInspectWrapped = true;
  });
}

export async function readWorkerProfile(page) {
  return page.evaluate(() => {
    const workerCreated = document.__configAnalysis?.active === true && window.__configAnalysisNoWorker !== true;
    return {
      workerCreated,
      noWorkerFlag: window.__configAnalysisNoWorker === true,
      effectiveDebounceMs: typeof window.__topologyDebounceMs === "number"
        ? window.__topologyDebounceMs
        : 1000,
    };
  });
}

export async function waitForPublishedRevision(page, revisionBefore, debounceMs) {
  const timeout = debounceMs + 300_000;
  await page.waitForFunction(({ revBefore }) => {
    const rev = Number(document.querySelector("#editor-status")?.dataset.revision ?? 0);
    const pending = document.__topologyPlanner?.pendingRevision?.() ?? "";
    const kind = document.querySelector("#editor-status")?.dataset.kind;
    return rev > revBefore && pending === "" && kind === "ok";
  }, { revBefore: revisionBefore }, { timeout });
}

export async function pollPublicationTimings(page, revisionBefore) {
  const deadline = Date.now() + 300_000;
  let publishedAt = null;
  while (Date.now() < deadline) {
    const snap = await page.evaluate(() => ({
      rev: Number(document.querySelector("#editor-status")?.dataset.revision ?? 0),
      pending: document.__topologyPlanner?.pendingRevision?.() ?? "",
      kind: document.querySelector("#editor-status")?.dataset.kind ?? "",
    }));
    if (snap.rev > revisionBefore && snap.pending === "" && snap.kind === "ok") {
      publishedAt = Date.now();
      break;
    }
    await page.waitForTimeout(20);
  }
  if (publishedAt == null) {
    await waitForPublishedRevision(page, revisionBefore, 0);
    publishedAt = Date.now();
  }

  const metrics = await page.evaluate((publishedWall) => {
    const inputEndWall = window.__baselineInputEndWall ?? null;
    const log = window.__baselineInspectLog ?? [];
    const first = log[0] ?? null;
    const last = log[log.length - 1] ?? null;
    const heavyStartWall = first?.heavyStartWall ?? null;
    let debounceWaitMs = 0;
    let publicationWaitMs = publishedWall - (inputEndWall ?? publishedWall);
    if (inputEndWall != null && heavyStartWall != null) {
      debounceWaitMs = heavyStartWall - inputEndWall;
      publicationWaitMs = publishedWall - heavyStartWall;
    } else if (inputEndWall != null) {
      debounceWaitMs = 0;
      publicationWaitMs = publishedWall - inputEndWall;
    }
    return {
      debounceWaitMs,
      publicationWaitMs,
      heavyInvoked: log.length > 0,
      inspectProjectCount: log.length,
      inspectProject: last,
      inspectDurationMs: last?.inspectDurationMs ?? null,
      heavyStartWall,
      revisionMatch: last?.revisionMatch ?? null,
      requestRevision: last?.requestRevision ?? null,
      responseRevision: last?.responseRevision ?? null,
    };
  }, publishedAt);

  return metrics;
}

export async function collectRailPortEditEvidence(page) {
  await installInspectProjectCapture(page);
  const edit = await page.evaluate(() => {
    const field = document.querySelector("#document");
    const match = field.value.match(/red_output:\s*(red_[A-Za-z0-9_]+)/u);
    if (!match) return { ok: false, reason: "нет red_output в текущем документе rail" };
    const portBefore = match[1];
    const portAfterEdit = `${portBefore}_probe`;
    const t0 = performance.now();
    const revisionBefore = Number(document.querySelector("#editor-status")?.dataset.revision ?? 0);
    const pattern = new RegExp(`red_output:\\s*${portBefore.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u");
    field.value = field.value.replace(pattern, `red_output: ${portAfterEdit}`);
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    window.__baselineInputEndWall = Date.now();
    return {
      ok: true,
      inputMs: performance.now() - t0,
      portBefore,
      portAfterEdit,
      revisionBefore,
    };
  });
  if (!edit.ok) return edit;
  const timings = await pollPublicationTimings(page, edit.revisionBefore);
  const worker = await readWorkerProfile(page);
  const tail = await page.evaluate(() => ({
    revisionAfter: Number(document.querySelector("#editor-status")?.dataset.revision ?? 0),
    afterSilencePort: document.querySelector("#document")?.value.match(/red_output:\s*(red_[A-Za-z0-9_]+_probe)/u)?.[1] ?? null,
    topologyPlannerBeforeEdit: Boolean(document.__topologyPlanner?.current),
  }));
  return {
    ok: true,
    documentEdited: true,
    usedInspectProject: timings.heavyInvoked,
    usedCheckSection: false,
    inspectProjectAvoided: !timings.heavyInvoked,
    ...edit,
    ...timings,
    ...worker,
    ...tail,
    revisionMatch: timings.revisionMatch,
  };
}