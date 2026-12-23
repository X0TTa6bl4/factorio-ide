/** PAINT-04: fresh→stale через удержание check-section на транспорте. */

const FRESH_UI_BUDGET_MS = 30_000;

export async function armPaint04TransportHold(page) {
  await page.evaluate(() => {
    const gate = globalThis.__flWorkerTransportGate;
    if (!gate) throw new Error("transport gate не установлен");
    gate.setHoldCheckSection(1);
    window.__paint04FreshOkAt = 0;
    window.__paint04RaceLog = [];
  });
}

export async function runPaint04FreshStaleRace(page, { broken, fixed }) {
  await armPaint04TransportHold(page);
  await page.locator("#document").fill(broken);
  const gapStart = Date.now();
  await page.locator("#document").fill(fixed);
  const gapMs = Date.now() - gapStart;
  await page.waitForFunction(
    () => document.querySelector("#document-state")?.textContent === "Код проверен",
    undefined,
    { timeout: FRESH_UI_BUDGET_MS },
  );
  const freshOkAt = await page.evaluate(() => {
    const at = Date.now();
    window.__paint04FreshOkAt = at;
    return at;
  });
  const releaseAt = Date.now();
  const released = await page.evaluate(() => globalThis.__flWorkerTransportGate?.releaseHeld?.() ?? []);
  await page.waitForFunction(
    () => document.querySelector("#editor-status")?.dataset.kind === "ok",
    undefined,
    { timeout: 10_000 },
  );
  await page.waitForTimeout(200);
  const snapshot = await page.locator("#document").evaluate((area, releasedRows) => {
    const paint = area.closest(".fl-editor")?.querySelector(".fl-editor__paint");
    return {
      value: area.value,
      start: area.selectionStart,
      end: area.selectionEnd,
      errs: paint?.querySelectorAll(".err, .err-point, .err-related").length ?? -1,
      kind: document.querySelector("#editor-status")?.dataset.kind ?? "",
      freshOkAt: window.__paint04FreshOkAt ?? 0,
      released: releasedRows,
      probe: globalThis.__flWorkerTransportGate?.heldSnapshot?.() ?? null,
    };
  }, released);
  const logLine = {
    at: Date.now(),
    gapMs,
    freshOkAt,
    releaseAt,
    released,
    snapshot,
  };
  console.log(`@@PAINT04@@${JSON.stringify(logLine)}`);
  return { gapMs, freshOkAt, releaseAt, released, snapshot, logLine };
}

export function assertPaint04FreshBeforeStale({ snapshot, freshOkAt, releaseAt, released }) {
  if (!released.length) {
    throw new Error(`PAINT-04: нечего отпускать на транспорте released=${JSON.stringify(released)}`);
  }
  if (!(releaseAt >= freshOkAt - 50)) {
    throw new Error(
      `PAINT-04: stale до fresh path releaseAt=${releaseAt} freshOkAt=${freshOkAt} released=${JSON.stringify(released)}`,
    );
  }
  if (snapshot.kind !== "ok" || snapshot.errs !== 0) {
    throw new Error(`PAINT-04: UI после stale испорчен snapshot=${JSON.stringify(snapshot)}`);
  }
}