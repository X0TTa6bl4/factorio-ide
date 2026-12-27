import assert from "node:assert/strict";
import { joined, seal } from "./trusted-variant-publication.mjs";
import { EW11_MUTATIONS } from "./program-ew11-tamper.mjs";
import { checkImport } from "./runtime-shared-checks.mjs";
import { trackNative, instrumentGuest } from "./runtime-passive-budget.mjs";
import { freshWorker, verifyEnvironment } from "./runtime-ew12-stand.mjs";
import { importProbe } from "./runtime-ew12-browser.mjs";

export function loading(testId, kind) {
  if (kind === "blocked") return "blocked";
  if (testId === "EW-13" || kind === "byte" || (testId === "EW-11" && EW11_MUTATIONS.includes(kind))) {
    return "rejected";
  }
  return "loaded";
}

function expectedExports(program, kind) {
  const entries = program.entries.map(({ entry, deviceId }) => [entry, deviceId, "function", "function"]);
  if (kind === "swapped") entries.reverse();
  if (kind === "device-mismatch") entries[0][1] = "foreign";
  if (kind === "missing-main") entries[0][3] = "undefined";
  if (kind === "extra") entries.push(entries[1]);
  if (kind === "missing-entry") entries.pop();
  return [{ exports: ["events"], rows: entries }];
}

export async function attachGuestProbe(browser, page, stand, { variant, publication, bootstrap, app }) {
  const { testId, kind, observed } = variant;
  const { mediatorOrigin, expectedGuest } = stand;
  const source = joined(publication.program);
  const sessions = new Map();
  const active = new Set();
  page.on("worker", (worker) => {
    if (worker.url() !== expectedGuest) return;
    active.add(worker);
    worker.once("close", () => active.delete(worker));
  });
  await page.exposeFunction("beginGuest", async (attempt, epoch) => {
    const frame = page.frames().find((item) => new URL(item.url()).searchParams.get("attempt") === attempt);
    assert.equal(new URL(frame.url()).origin, mediatorOrigin);
    // У iframe нет allow="cross-origin-isolated". Ограничение действует в обоих профилях приложения.
    assert.equal(await frame.evaluate(() => crossOriginIsolated), false);
    const candidates = variant.concurrentGuests
      ? [...active].filter((candidate) => ![...sessions.values()].some(({ worker }) => worker === candidate))
      : [...active];
    assert.equal(candidates.length, 1, "у новой попытки ровно один новый исполнитель");
    const [worker] = candidates;
    const state = { worker, frame, attempt, epoch,
      closed: new Promise((done) => worker.once("close", done)) };
    sessions.set(attempt, state);
    assert.deepEqual(await worker.evaluate(() => [location.href, crossOriginIsolated,
      self instanceof DedicatedWorkerGlobalScope, /\[native code\]/.test(String(self.setTimeout))]),
    [expectedGuest, false, true, true]);
    if (!observed) return;
    if (app) stand.violations = await verifyEnvironment(page, frame, stand, app);
    state.handle = await worker.evaluateHandle(instrumentGuest, {
      byte: kind === "byte", source: kind === "byte" ? source : "",
    });
    state.native = await trackNative(browser, expectedGuest, source, /^EW-0[568]$/.test(testId));
  });
  await page.exposeFunction("foreignOrigin", async (attempt, epoch, scope) => {
    const { frame } = sessions.get(attempt);
    // Настоящее сообщение от окна и origin посредника вместо родительского окна.
    await frame.evaluate(async ({ attempt, epoch, scope }) => {
      const { port1, port2 } = new MessageChannel();
      const delivered = Promise.withResolvers();
      function observe(event) {
        if (event.source === window && event.origin === location.origin && event.data?.kind === "connect" &&
            event.data.attempt === attempt && event.data.epoch === epoch) delivered.resolve();
      }
      // Обработчик посредника уже зарегистрирован. Держим конец открытым
      // до доставки window-сообщения. Его решение проверяем отдельно по журналу.
      window.addEventListener("message", observe);
      const timer = setTimeout(() => delivered.reject(new Error("нет доставки чужого connect")), 8000);
      try {
        window.postMessage({ kind: "connect", attempt, epoch, ...scope }, location.origin, [port2]);
        await delivered.promise;
      } finally {
        clearTimeout(timer);
        window.removeEventListener("message", observe);
        port1.close();
        port2.close();
      }
    }, { attempt, epoch, scope });
  });
  await page.exposeFunction("readGuest", async (attempt, requestId) => {
    const session = sessions.get(attempt);
    const { handle, epoch, native, frame } = session;
    const reading = await handle.evaluate((read) => read());
    const { arrivals, posted, calls, creates, revoked, imports, tables, changed, violations } = reading;
    assert.equal(reading.leaks, 0, "контекст без host API");
    assert.equal(reading.dedicated, true);
    assert.equal(reading.href, expectedGuest);
    assert.equal(reading.origin, mediatorOrigin);
    assert.equal(reading.isolated, false);
    if (!session.bootstrapped) {
      const expected = { kind: "connect", epoch, ...bootstrap.labels, executionProfile: bootstrap.executionProfile,
        isolation: bootstrap.confirmed ? { appOrigin: stand.appOrigin, mediatorOrigin, attempt } : null,
        ...(kind === "supplier-off" ? {} : { trusted: publication, source: bootstrap.provenance ? mediatorOrigin : null }) };
      assert.deepEqual(arrivals.shift(), { data: expected, ports: 0 });
      session.bootstrapped = true;
    }
    if (requestId) {
      assert.equal(arrivals.length, 1);
      assert.equal(arrivals[0].ports, 0);
      assert.equal(arrivals[0].data.requestId, requestId);
      assert.equal(posted.length, 1);
      assert.equal(posted[0].count, 0);
      assert.equal(posted[0].packet.requestId, requestId);
    } else {
      assert.deepEqual(arrivals, []);
      assert.deepEqual(posted, []);
    }
    const expected = loading(testId, kind);
    const url = creates[0]?.url;
    if (creates.length) {
      assert.ok(url.startsWith("blob:" + mediatorOrigin + "/"));
      assert.deepEqual(creates[0].bytes, Array.from(Buffer.from(source, "utf8")));
      assert.deepEqual(imports, [url]);
      assert.deepEqual(revoked, [url]);
    }
    if (expected === "blocked" && violations.length === 0) {
      // Дождаться доставки зарегистрированного securitypolicyviolation.
      const deadline = Date.now() + 3000;
      while (!violations.length && Date.now() < deadline) {
        const next = await handle.evaluate((read) => read());
        assert.equal(next.calls.length + next.arrivals.length + next.posted.length, 0);
        violations.push(...next.violations);
      }
    }
    checkImport({ creates: creates.length, imports: imports.length, revokes: revoked.length,
      loaded: tables.length === 1, byteChanged: changed,
      blocked: violations.some(([directive, uri, disposition]) => directive.startsWith("script-src") &&
        uri.startsWith("blob") && disposition === "enforce") }, expected, kind);
    assert.deepEqual(tables, expected === "loaded" ? expectedExports(publication.program, kind) : []);
    const { paid, accessReturned } = await native.counts(url, calls);
    if (app && !session.probedUrl) {
      const result = await freshWorker(page, frame, expectedGuest, (other) => other.evaluate(importProbe, url));
      assert.equal(result, "TypeError", "отзыв именно URL продукта");
      session.probedUrl = true;
    }
    const seals = requestId ? {
      request: await seal(arrivals[0].data), reply: await seal(posted[0].packet),
    } : {};
    // За пределы доверенной проверки выходят только отпечатки, фазы и счётчики.
    return { ...seals, calls: calls.map((row) => row.name), accessReturned, cloneFaults: reading.cloneFaults,
      work: { paid, budget: calls.map((row) => row.budget ?? null) } };
  });
  await page.exposeFunction("awaitStopped", async (attempt) => {
    const state = sessions.get(attempt);
    await state.closed;
    assert.ok(!active.has(state.worker));
    if (!state.stopped) {
      state.stopped = true;
      await state.native?.close();
    }
    return true;
  });
  return sessions;
}
