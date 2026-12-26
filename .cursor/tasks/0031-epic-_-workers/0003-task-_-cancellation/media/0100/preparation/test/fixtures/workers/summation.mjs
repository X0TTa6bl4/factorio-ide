// Синтетическая работа владельца. Коллекции существуют только внутри Worker.
export const N = 65_536;
export const pool = ["analysis:X", "analysis:Y", "analysis:probe"];
export const files = [
  "/test/fixtures/workers/summation.mjs",
  "/test/fixtures/workers/cancellation-probe.mjs",
  "/test/fixtures/workers/cancellation-worker.mjs",
  "/test/fixtures/workers/cancellation-page.mjs",
  "/src/workers/cancellation.js",
];

export function inputs() {
  if (!(self instanceof DedicatedWorkerGlobalScope)) throw new Error("чтение коллекции на странице");
  let nativeMax = 0;
  const arrays = [1, 2, 3].map((first) => {
    const start = performance.now();
    const result = new Uint8Array(N).fill(1);
    nativeMax = Math.max(nativeMax, performance.now() - start);
    result[0] = first;
    return result;
  });
  return { arrays, nativeMax };
}

export function counters() {
  return { reads: 0, blocks: [], writes: 0, stopped: false, observed: null, progress: 0 };
}

// Управляемые часы нужны только для проверки точек разбиения. После паузы
// новый блок начинает собственный интервал, время на барьере не учитывается.
export async function sum(values, task, ctx, meter, event, timed = false) {
  const { size = N, clock, force = false, omit = false } = task;
  let tick = 0;
  const now = clock ? () => clock[Math.min(tick++, clock.length - 1)] : () => performance.now();
  const take = (index) => {
    meter.reads++;
    return values[index];
  };
  function cancelled() {
    if (!ctx.cancelled?.()) return false;
    meter.observed ??= meter.progress;
    if (!force) meter.stopped = true;
    return meter.stopped;
  }
  let total = 0;
  let i = 0;
  while (i < size) {
    if (cancelled()) break;
    const first = i;
    const start = now();
    do {
      if (omit && i === size - 1) total++; // Ответ прежний, чтения нет.
      else total += timed ? values[i] : take(i);
      i++;
    } while (i < size && i - first < 256 && now() - start < 4);
    meter.progress = i;
    if (!timed) meter.blocks.push(i - first);
    if (first === 0) await event("first", i);
    if (i < size) await ctx.yieldTask?.();
  }
  if (!meter.stopped) {
    if (!timed) await event("cache", i);
    if (!cancelled() && !force) {
      meter.writes++;
      await event("publish", total);
    }
  }
  return { ok: true, value: total };
}

export function verifySample(s) {
  const marks = [s.firstA, s.cancel, s.free, s.startedB, s.finishedB];
  if (!marks.every(Number.isFinite)) throw new Error("потеря метки");
  if (marks.some((v, i) => i && v < marks[i - 1])) throw new Error("порядок меток");
  if (s.result !== N + 1 || s.applied !== 1 || s.firstB !== 2) throw new Error("итог B");
  if (![s.before, s.processed, s.observed].every(Number.isInteger) ||
      s.before < 1 || s.before > 256 || s.processed < s.before || s.processed >= N ||
      s.observed < s.before || s.observed > s.processed) throw new Error("нет прерывания A");
  if (s.signals !== 1 || s.sent !== 2 || s.status !== "cancelled") throw new Error("состав попытки");
  return s.free - s.cancel;
}
