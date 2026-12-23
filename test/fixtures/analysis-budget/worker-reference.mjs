/** vRef,fRef,kRef одного полного обработчика штатного config-analysis-worker.js (0500 CUT-06 H). */

const STAFF_WORKER_URL = "/factorio-ide/src/config-analysis-worker.js";
const SECTION_COMPILE_URL = "/factorio-ide/src/section-compile.js";
const REFERENCE_MARKER = "fl-inspect-reference";

export function draftToInspectSnapshot(draft) {
  return {
    scheme: draft.scheme,
    scenario: draft.scenario,
    active: draft.active,
    tree: draft.tree,
  };
}

async function postWorkerMessage(page, message, timeoutMs = 60_000) {
  return page.evaluate(({ payload, timeoutMs: limit }) => new Promise((resolve, reject) => {
    const worker = window.__flInspectReferenceWorker;
    if (!worker) {
      reject(new Error("эталон: штатный Worker не создан"));
      return;
    }
    const timeout = setTimeout(() => {
      reject(new Error("эталон Worker: тайм-аут"));
    }, limit);
    const onMessage = (event) => {
      if (event.data?.id !== payload.id) return;
      clearTimeout(timeout);
      worker.removeEventListener("message", onMessage);
      resolve(event.data);
    };
    worker.addEventListener("message", onMessage);
    worker.postMessage(payload);
  }), { payload: message, timeoutMs });
}

async function readStaffWorkerCounts(worker) {
  return worker.evaluate(async () => {
    const compile = await import("/factorio-ide/src/section-compile.js");
    const check = await import("/factorio-ide/src/config-check.js");
    return {
      configurationCheck: check.configurationCheckCount(),
      inspectCalls: compile.inspectSectionsCount(),
      fullTreeScans: compile.inspectSectionsWorkCount(),
      topologyBuilds: compile.buildPlanCount(),
    };
  });
}

function sourceLines(source) {
  return String(source ?? "").split(/\r?\n/u);
}

function findLineIndex(lines, predicate, from = 0) {
  for (let index = from; index < lines.length; index += 1) {
    if (predicate(lines[index], index)) return index;
  }
  return -1;
}

function discoverVisitAndScanLines(compileSource) {
  const compileLines = sourceLines(compileSource);
  const probeStart = findLineIndex(compileLines, (line) => line.includes("export function probeSectionBundles"));
  if (probeStart < 0) throw new Error("эталон: не найден probeSectionBundles");
  const visitLoop = findLineIndex(
    compileLines,
    (line) => line.includes("for (const section of sections)"),
    probeStart,
  );
  if (visitLoop < 0) throw new Error("эталон: не найден цикл посещений разделов");
  let visitLine = visitLoop + 1;
  while (visitLine < compileLines.length && compileLines[visitLine].trim() === "") visitLine += 1;
  if (visitLine >= compileLines.length) throw new Error("эталон: пустое тело цикла посещений");

  const implStart = findLineIndex(compileLines, (line) => line.includes("function inspectSectionsImpl"));
  if (implStart < 0) throw new Error("эталон: не найден inspectSectionsImpl");
  const scanLine = findLineIndex(
    compileLines,
    (line) => line.includes("inspectSectionsWork += 1"),
    implStart,
  );
  if (scanLine < 0) throw new Error("эталон: не найден полный обход inspectSectionsImpl");

  return { visitLine, scanLine };
}

function isStaffWorkerProjectUrl(url) {
  const value = String(url ?? "");
  return value.includes("/factorio-ide/src/") || value.includes("/src/");
}

function discoverKeyOperationInSource(source, url) {
  const lines = sourceLines(source);
  const wireLine = findLineIndex(lines, (line) => (
    /\bfunction wireGraphKey\b/u.test(line) || line.includes("export function wireGraphKey")
  ));
  if (wireLine >= 0) {
    return { kind: "wireGraphKey", lineNumber: wireLine, url };
  }
  const namedLine = findLineIndex(lines, (line) => (
    /\bfunction (?:fullGraphKey|assembleFullGraphKey|graphIdentityKey)\b/u.test(line)
  ));
  if (namedLine >= 0) {
    const match = lines[namedLine].match(/\bfunction ((?:fullGraphKey|assembleFullGraphKey|graphIdentityKey))\b/u);
    return { kind: match?.[1] ?? "fullGraphKey", lineNumber: namedLine, url };
  }
  return null;
}

async function fetchWorkerScriptSource(page, url) {
  return page.evaluate(async (scriptUrl) => {
    const response = await fetch(scriptUrl);
    if (!response.ok) throw new Error(`эталон: не прочитан ${scriptUrl}`);
    return response.text();
  }, url);
}

async function discoverBoundKeyOperation(page, parsedUrls) {
  const projectUrls = [...new Set(parsedUrls.filter((url) => isStaffWorkerProjectUrl(url)))];
  for (const url of projectUrls) {
    let source;
    try {
      source = await fetchWorkerScriptSource(page, url);
    } catch {
      continue;
    }
    const found = discoverKeyOperationInSource(source, url);
    if (found) return found;
  }
  const loaded = projectUrls.map((url) => {
    try {
      return new URL(url).pathname;
    } catch {
      return url;
    }
  });
  throw new Error(
    "эталон: операция полного ключа не привязана; штатный inspect-project не исполняет wireGraphKey"
    + ` (загружены: ${loaded.join(", ") || "нет"})`,
  );
}

async function fetchSource(page, path) {
  return page.evaluate(async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`эталон: не прочитан ${url}`);
    return response.text();
  }, path);
}

function createTargetSender(browserCdp, sessionId) {
  return function sendToTarget(method, params = {}) {
    const id = sendToTarget.nextId = (sendToTarget.nextId ?? 100) + 1;
    return new Promise(async (resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`эталон CDP: тайм-аут ${method}`)), 10_000);
      const onMsg = (event) => {
        if (event.sessionId !== sessionId) return;
        let parsed;
        try {
          parsed = JSON.parse(event.message);
        } catch {
          return;
        }
        if (parsed.id !== id) return;
        clearTimeout(timer);
        browserCdp.off("Target.receivedMessageFromTarget", onMsg);
        if (parsed.error) reject(new Error(`эталон CDP ${method}: ${JSON.stringify(parsed.error)}`));
        else resolve(parsed.result);
      };
      browserCdp.on("Target.receivedMessageFromTarget", onMsg);
      try {
        await browserCdp.send("Target.sendMessageToTarget", {
          sessionId,
          message: JSON.stringify({ id, method, params }),
        });
      } catch (error) {
        clearTimeout(timer);
        browserCdp.off("Target.receivedMessageFromTarget", onMsg);
        reject(error);
      }
    });
  };
}

async function attachReferenceWorkerSession(page, worker) {
  const browser = page.context().browser();
  if (!browser) throw new Error("эталон: нет browser CDP");
  const browserCdp = await browser.newBrowserCDPSession();
  const targets = await browserCdp.send("Target.getTargets");
  const workers = (targets.targetInfos ?? []).filter((info) => (
    info.type === "worker" && String(info.url ?? "").includes("config-analysis-worker.js")
  ));
  for (const info of workers) {
    const attached = await browserCdp.send("Target.attachToTarget", {
      targetId: info.targetId,
      flatten: false,
    });
    const sendToTarget = createTargetSender(browserCdp, attached.sessionId);
    await sendToTarget("Runtime.enable");
    const marker = await sendToTarget("Runtime.evaluate", {
      expression: "globalThis.__flInspectReferenceMarker ?? null",
      returnByValue: true,
    });
    if (marker.result?.value === REFERENCE_MARKER) {
      return { browserCdp, sessionId: attached.sessionId, sendToTarget, worker };
    }
  }
  await browserCdp.detach().catch(() => {});
  throw new Error("эталон: не найден CDP-target штатного Worker");
}

async function setSilentBreakpoint(sendToTarget, { lineNumber, url, urlRegex, counter }) {
  const params = {
    lineNumber,
    condition: `(globalThis.${counter} = (globalThis.${counter} || 0) + 1, false)`,
  };
  if (url) params.url = url;
  if (urlRegex) params.urlRegex = urlRegex;
  const placed = await sendToTarget("Debugger.setBreakpointByUrl", params);
  if (!placed?.breakpointId) {
    throw new Error(`эталон: не установлена точка ${counter}`);
  }
  if (!Array.isArray(placed.locations) || placed.locations.length === 0) {
    throw new Error(`эталон: точка ${counter} не привязана`);
  }
  return placed;
}

async function installIndependentObserver(page, worker) {
  await worker.evaluate((marker) => {
    globalThis.__flInspectReferenceMarker = marker;
    globalThis.__flRefVisits = 0;
    globalThis.__flRefScans = 0;
    globalThis.__flRefKeys = 0;
  }, REFERENCE_MARKER);

  const compileSource = await fetchSource(page, SECTION_COMPILE_URL);
  const lines = discoverVisitAndScanLines(compileSource);
  const session = await attachReferenceWorkerSession(page, worker);
  const parsed = [];
  const onParsed = (event) => {
    if (event.sessionId !== session.sessionId) return;
    let message;
    try {
      message = JSON.parse(event.message);
    } catch {
      return;
    }
    if (message.method === "Debugger.scriptParsed") parsed.push(message.params?.url ?? "");
  };
  session.browserCdp.on("Target.receivedMessageFromTarget", onParsed);
  await session.sendToTarget("Debugger.enable");
  await page.waitForTimeout(300);
  const compileUrl = parsed.find((url) => String(url).includes("section-compile.js"));
  if (!compileUrl) {
    session.browserCdp.off("Target.receivedMessageFromTarget", onParsed);
    await session.browserCdp.detach().catch(() => {});
    throw new Error("эталон: section-compile.js не разобран в Worker");
  }
  await setSilentBreakpoint(session.sendToTarget, {
    lineNumber: lines.visitLine,
    url: compileUrl,
    counter: "__flRefVisits",
  });
  await setSilentBreakpoint(session.sendToTarget, {
    lineNumber: lines.scanLine,
    url: compileUrl,
    counter: "__flRefScans",
  });
  let keyOperation;
  try {
    keyOperation = await discoverBoundKeyOperation(page, parsed);
    await setSilentBreakpoint(session.sendToTarget, {
      lineNumber: keyOperation.lineNumber,
      url: keyOperation.url,
      counter: "__flRefKeys",
    });
  } catch (error) {
    session.browserCdp.off("Target.receivedMessageFromTarget", onParsed);
    await session.browserCdp.detach().catch(() => {});
    throw error;
  }

  return {
    keyAccounting: keyOperation.kind,
    keyBound: true,
    async reset() {
      await worker.evaluate(() => {
        globalThis.__flRefVisits = 0;
        globalThis.__flRefScans = 0;
        globalThis.__flRefKeys = 0;
      });
    },
    async read() {
      return worker.evaluate(() => ({
        connected: globalThis.__flInspectReferenceMarker === "fl-inspect-reference",
        sectionVisits: globalThis.__flRefVisits,
        fullTreeScans: globalThis.__flRefScans,
        fullGraphKeys: globalThis.__flRefKeys,
      }));
    },
    async close() {
      session.browserCdp.off("Target.receivedMessageFromTarget", onParsed);
      await session.browserCdp.detach().catch(() => {});
    },
  };
}

function requireObservedInteger(value, label) {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`эталон: ${label} не является наблюдённым целым`);
  }
  return value;
}

function requireColdObservedKey(value) {
  const observed = requireObservedInteger(value, "fullGraphKeys");
  if (observed < 1) {
    throw new Error(`эталон: холодный вход kRef=${observed}, ожидалось ≥1`);
  }
  return observed;
}

async function resolveReferenceWorker(page, beforeWorkers) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const created = page.workers().find((item) => (
      !beforeWorkers.has(item) && item.url().includes("config-analysis-worker.js")
    ));
    if (created) {
      const fresh = await created.evaluate(async () => {
        const compile = await import("/factorio-ide/src/section-compile.js");
        return compile.inspectSectionsCount() === 0 && compile.inspectSectionsWorkCount() === 0;
      });
      if (fresh) return created;
    }
    await page.waitForTimeout(20);
  }
  throw new Error("эталон: штатный Worker не создан");
}

export async function measureWorkerInspectReference(page, draft, options = {}) {
  const snapshot = draftToInspectSnapshot(draft);
  const warmupSnapshot = options.warmupDraft ? draftToInspectSnapshot(options.warmupDraft) : null;
  const checkText = options.checkText ?? null;
  await page.waitForTimeout(100);
  const beforeWorkers = new Set(page.workers());
  const workerWait = page.waitForEvent("worker", { timeout: 30_000 }).catch(() => null);
  await page.evaluate((workerUrl) => {
    window.__flInspectReferenceWorker = new Worker(workerUrl, { type: "module" });
  }, STAFF_WORKER_URL);
  await workerWait;
  const worker = await resolveReferenceWorker(page, beforeWorkers);
  let observer = null;
  try {
    observer = await installIndependentObserver(page, worker);
    let before = {
      configurationCheck: 0,
      fullTreeScans: 0,
      topologyBuilds: 0,
      inspectCalls: 0,
    };
    if (warmupSnapshot) {
      const warmed = await postWorkerMessage(page, {
        kind: "inspect-project",
        id: "ref-warmup-o",
        generation: 1,
        revision: "worker-ref-warmup",
        snapshot: warmupSnapshot,
        profile: "base",
        engineHref: "./index.js",
      });
      if (!warmed?.inspected) {
        throw new Error("эталон: прогрев штатного Worker без inspected");
      }
      before = await readStaffWorkerCounts(worker);
      if (typeof checkText === "string") {
        await postWorkerMessage(page, {
          kind: "check-section",
          id: "ref-warmup-wl",
          generation: 1,
          revision: 1,
          text: checkText,
          profile: "base",
        });
        before = await readStaffWorkerCounts(worker);
      }
    }
    await observer.reset();
    const measured = await postWorkerMessage(page, {
      kind: "inspect-project",
      id: "ref-measure",
      generation: 1,
      revision: "worker-ref",
      snapshot: snapshot,
      profile: "base",
      engineHref: "./index.js",
    });
    if (!measured?.inspected) {
      throw new Error("эталон: штатный config-analysis-worker.js не вернул inspected");
    }
    const after = await readStaffWorkerCounts(worker);
    const observed = await observer.read();
    if (observed?.connected !== true) {
      throw new Error("эталон: независимый наблюдатель Worker не подключён");
    }
    const sectionVisits = requireObservedInteger(observed.sectionVisits, "sectionVisits");
    const observedScans = requireObservedInteger(observed.fullTreeScans, "fullTreeScans");
    const cold = !warmupSnapshot;
    const fullGraphKeys = cold
      ? requireColdObservedKey(observed.fullGraphKeys)
      : requireObservedInteger(observed.fullGraphKeys, "fullGraphKeys");
    const fullTreeScans = Math.max(0, after.fullTreeScans - before.fullTreeScans);
    if (observedScans !== fullTreeScans) {
      throw new Error(
        `эталон: внутренний fullTreeScans=${fullTreeScans} не равен внешнему ${observedScans}`,
      );
    }
    if (sectionVisits < 1) {
      throw new Error("эталон: посещения разделов не наблюдались");
    }
    if (observer.keyBound !== true) {
      throw new Error("эталон: точка полного ключа не привязана");
    }
    return {
      configurationCheck: Math.max(0, after.configurationCheck - before.configurationCheck),
      sectionVisits,
      fullTreeScans,
      fullGraphKeys,
      observedSectionVisits: sectionVisits,
      observedFullTreeScans: observedScans,
      observedFullGraphKeys: fullGraphKeys,
      topologyBuilds: Math.max(0, after.topologyBuilds - before.topologyBuilds),
      staffWorker: worker.url().includes("config-analysis-worker.js"),
      visitAccounting: "probe-section-visits",
      keyAccounting: observer.keyAccounting,
      keyBound: true,
      observerConnected: true,
    };
  } finally {
    await observer?.close();
    await page.evaluate(() => {
      window.__flInspectReferenceWorker?.terminate();
      delete window.__flInspectReferenceWorker;
    });
  }
}

export function assertWorkerHeavyDeltasMatchReference(beforeWorker, afterWorker, reference, label = "H") {
  if (!reference || reference.staffWorker !== true) {
    return { ok: false, reason: "reference-not-staff-worker", label };
  }
  if (reference.observerConnected !== true) {
    return { ok: false, reason: "reference-observer-missing", label };
  }
  if (reference.keyBound !== true) {
    return { ok: false, reason: "reference-key-unbound", label };
  }
  const pairs = [
    ["sectionVisits", reference.sectionVisits],
    ["fullTreeScans", reference.fullTreeScans],
    ["fullGraphKeys", reference.fullGraphKeys],
    ["topologyBuilds", reference.topologyBuilds],
  ];
  for (const [key, expected] of pairs) {
    if (!Number.isInteger(expected) || expected < 0) {
      return { ok: false, key, reason: "reference-not-integer", expected, label };
    }
    if (key === "fullGraphKeys" && expected < 1 && String(label).includes("cold")) {
      return { ok: false, key, reason: "cold-kRef-below-min", expected, label };
    }
    if (key === "topologyBuilds") {
      if (String(label).includes("cold") && expected < 1) {
        return { ok: false, key, reason: "cold-tRef-below-min", expected, label };
      }
      if (expected > 1) {
        return { ok: false, key, reason: "tRef-above-max", expected, label };
      }
    }
    const right = afterWorker?.[key];
    if (right === null || right === undefined) {
      return { ok: false, key, reason: "missing-sensor", label };
    }
    const leftRaw = beforeWorker?.[key];
    const left = leftRaw === null || leftRaw === undefined ? 0 : leftRaw;
    const delta = right - left;
    if (delta !== expected) {
      return {
        ok: false,
        key,
        reason: "delta-mismatch",
        delta,
        expected,
        label,
      };
    }
  }
  return { ok: true };
}

export function assertColdHeavyKeyPositive(workerBag, label = "cold H") {
  const value = workerBag?.fullGraphKeys;
  if (value === null || value === undefined) {
    return { ok: false, reason: "missing-sensor", key: "fullGraphKeys", label };
  }
  if (!Number.isInteger(value) || value < 1) {
    return { ok: false, reason: "cold-key-below-min", value, label };
  }
  return { ok: true };
}
